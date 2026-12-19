/**
 * Right-sidebar terminal body matching native `TerminalBody` styling and theme
 * synchronization, with clipboard shortcuts ported from
 * `@dong-victor/dsh-better-sidebar-terminal-plus`, a lightweight singleton
 * Nerd Font symbol subset loaded via the FontFace API, and direct store
 * subscription for output frames so high-frequency ConPTY/Reedline paste
 * chunks never trigger per-chunk React re-renders or serial RAF stalls.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Terminal, type ITheme } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { WebglAddon } from '@xterm/addon-webgl'
import { installClipboardPolicy } from './clipboard.ts'
import { NERD_FONT_WOFF2_BASE64 } from './nerd-font.generated.ts'
import type {
  TerminalEnvironment,
  TerminalInfo,
  TerminalView,
  TerminalViewState,
  TabInfo,
  ThemeSnapshot,
} from './types.ts'

const BUNDLED_NERD_FONT_NAME = 'DSH Pure Nerd Font'
const BUNDLED_NERD_FONT = `"${BUNDLED_NERD_FONT_NAME}"`

/**
 * Exact Unicode ranges included in `assets/nerd-symbols-subset.woff2`.
 * Constraining `unicodeRange` ensures ASCII/CJK glyphs never touch the symbol
 * face while Powerline/Starship PUA icons hit it in one step without probing
 * dozens of missing system fonts on every redraw.
 */
const NERD_FONT_UNICODE_RANGE = [
  'U+E000-E00A',
  'U+E0A0-E0D4',
  'U+E200-E2A9',
  'U+E300-E3E3',
  'U+E5FA-E6B5',
  'U+E700-E7C5',
  'U+EA60-EC1E',
  'U+ED00-EFC1',
  'U+F000-F2E0',
  'U+F300-F372',
  'U+F400-F532',
  'U+F0001-F1AF0',
].join(', ')

const TERMINAL_FONT_STACK = `ui-monospace, SFMono-Regular, Menlo, "Cascadia Mono", "Cascadia Code", Consolas, ${BUNDLED_NERD_FONT}, monospace`
const TYPED_INPUT_WINDOW_MS = 250
/** Above this single-chunk size, wait for xterm's write callback to apply backpressure. */
const BACKPRESSURE_CHUNK_BYTES = 32 * 1024
const INPUT_GESTURES = [
  'keydown',
  'beforeinput',
  'paste',
  'compositionend',
  'drop',
  'mousedown',
  'touchstart',
] as const
const FOCUS_REPORTS = new Set(['\x1b[I', '\x1b[O'])

const ANSI_KEYS = [
  'black',
  'red',
  'green',
  'yellow',
  'blue',
  'magenta',
  'cyan',
  'white',
  'brightBlack',
  'brightRed',
  'brightGreen',
  'brightYellow',
  'brightBlue',
  'brightMagenta',
  'brightCyan',
  'brightWhite',
] as const
const SPECIAL_KEYS = ['foreground', 'background', 'cursor'] as const

let nerdFontLoadPromise: Promise<boolean> | undefined

function ensureNerdFontLoaded(): Promise<boolean> {
  if (nerdFontLoadPromise !== undefined) return nerdFontLoadPromise
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || document.fonts === undefined) {
    nerdFontLoadPromise = Promise.resolve(false)
    return nerdFontLoadPromise
  }
  nerdFontLoadPromise = (async () => {
    try {
      const binary = atob(NERD_FONT_WOFF2_BASE64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      const face = new FontFace(BUNDLED_NERD_FONT_NAME, bytes.buffer, {
        style: 'normal',
        weight: '400',
        display: 'swap',
        unicodeRange: NERD_FONT_UNICODE_RANGE,
      })
      const loaded = await face.load()
      document.fonts.add(loaded)
      return true
    } catch {
      return false
    }
  })()
  return nerdFontLoadPromise
}

/** Decode and register the bundled Nerd Font symbol subset during idle time. */
export function prewarmNerdFont(): void {
  if (nerdFontLoadPromise !== undefined) return
  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(() => {
      void ensureNerdFontLoaded()
    })
  } else if (typeof setTimeout === 'function') {
    setTimeout(() => {
      void ensureNerdFontLoaded()
    }, 0)
  }
}

interface TerminalUiState {
  readonly phase: TerminalViewState['phase'] | undefined
  readonly issue: string | undefined
  readonly error: string | undefined
  readonly writable: boolean
  readonly info: TerminalInfo | undefined
  readonly environment: TerminalEnvironment | undefined
}

function projectUiState(snapshot: TerminalViewState | undefined): TerminalUiState {
  return {
    phase: snapshot?.phase,
    issue: snapshot?.issue,
    error: snapshot?.error,
    writable: snapshot?.writable ?? false,
    info: snapshot?.info,
    environment: snapshot?.environment,
  }
}

function sameUiState(a: TerminalUiState, b: TerminalUiState): boolean {
  return (
    a.phase === b.phase &&
    a.issue === b.issue &&
    a.error === b.error &&
    a.writable === b.writable &&
    a.info === b.info &&
    a.environment === b.environment
  )
}

/**
 * Subscribe directly to `model.state` and ignore output-only `render` patches
 * so keystrokes, arrow-key history scrolling, and pastes cause zero React
 * re-renders regardless of host hook selector behavior.
 */
function useTerminalUiState(model: TerminalView): TerminalUiState {
  const [ui, setUi] = useState<TerminalUiState>(() => projectUiState(model.state.getSnapshot()))

  useEffect(() => {
    const sync = (): void => {
      const next = projectUiState(model.state.getSnapshot())
      setUi((prev) => (sameUiState(prev, next) ? prev : next))
    }
    sync()
    return model.state.subscribe(sync)
  }, [model])

  return ui
}

export interface NushellTerminalBodyProps {
  useTabInfo: () => TabInfo
  useTerminal?: <T = TerminalViewState>(key: string, selector?: (state: TerminalViewState) => T) => T
  useTheme?: <T = ThemeSnapshot>(selector?: (theme: ThemeSnapshot) => T) => T
  view: (key: string) => TerminalView
}

const DEFAULT_THEME: ThemeSnapshot = {
  fontFamilies: { terminal: '' },
  fontSizes: { terminal: 13 },
}

export function NushellTerminalBody({
  useTabInfo,
  useTheme,
  view,
}: NushellTerminalBodyProps): ReactNode {
  const { tab } = useTabInfo()
  const theme = useTheme ? useTheme((value) => value) : DEFAULT_THEME
  const model = view(tab.id)
  const { phase, issue, error: stateError, writable, info, environment } = useTerminalUiState(model)

  useEffect(() => model.mount(), [model])

  if (phase === undefined) return null

  const openNewTerminal = (): void => {
    tab.actions?.openTab('terminal', { replaceTab: true })
  }

  if (issue === 'missingTerminal') {
    return (
      <section className="dsh-tn-root" data-sidebar-terminal="true">
        <div className="dsh-tn-empty">
          <svg width="36" height="36" viewBox="0 0 28 28" fill="none" aria-hidden="true">
            <rect x="3" y="5" width="22" height="19" rx="3" fill="#17191d" />
            <path
              d="m8 10 4 4-4 4M15 18h5"
              stroke="#fff"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <p className="dsh-tn-empty-msg" role="alert">
            该终端已不存在，请新建一个终端
          </p>
          <button type="button" className="dsh-tn-btn" onClick={openNewTerminal}>
            新建终端
          </button>
        </div>
      </section>
    )
  }

  const error = phase === 'disconnected' ? undefined : stateError ?? info?.error

  let status: string | undefined
  if (phase === 'idle' || phase === 'loading') status = '加载中…'
  else if (phase === 'creating') status = '正在创建终端…'
  else if (phase === 'connecting') status = '正在连接终端…'
  else if (phase === 'disconnected') status = '连接已断开'
  else if (info?.state === 'exited') status = `进程已退出（代码 ${info.exitCode ?? '—'}）`
  else if (info?.state === 'failed') status = '终端不可用'
  else if (phase === 'closed') status = '终端已关闭'

  const ended = info?.state === 'exited' || phase === 'closed'
  const retry = !ended && (phase === 'failed' || phase === 'disconnected')
  const readOnly = phase === 'connected' && info?.state === 'running' && !writable

  return (
    <section className="dsh-tn-root" data-sidebar-terminal="true">
      {(status !== undefined || retry || readOnly) && (
        <div className="dsh-tn-status" role="status">
          {status}
          {readOnly && (
            <>
              只读：输入控制在其他窗口{' '}
              <button type="button" className="dsh-tn-btn" onClick={() => { model.connect() }}>
                获取控制权
              </button>
            </>
          )}
          {retry &&
            (info === undefined ? (
              <button
                type="button"
                className="dsh-tn-btn"
                onClick={() => {
                  void model.refresh()
                }}
              >
                {phase === 'disconnected' ? '重新连接' : '重试'}
              </button>
            ) : (
              <button type="button" className="dsh-tn-btn" onClick={() => { model.connect() }}>
                重新连接
              </button>
            ))}
          {ended && (
            <button type="button" className="dsh-tn-btn" onClick={openNewTerminal}>
              新建终端
            </button>
          )}
        </div>
      )}
      {info !== undefined && (
        <TerminalScreen
          info={info}
          environment={environment}
          writable={writable}
          model={model}
          visible={tab.visible}
          theme={theme}
        />
      )}
      {error !== undefined && (
        <p className="dsh-tn-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}

function terminalFontFamily(list: string): string {
  return list === '' ? TERMINAL_FONT_STACK : `${list}, ${TERMINAL_FONT_STACK}`
}

function TerminalScreen({
  info,
  environment,
  writable,
  model,
  visible,
  theme,
}: {
  info: TerminalInfo
  environment: TerminalEnvironment | undefined
  writable: boolean
  model: TerminalView
  visible: boolean
  theme: ThemeSnapshot
}): ReactNode {
  const element = useRef<HTMLDivElement>(null)
  const terminal = useRef<Terminal>()
  const fit = useRef<FitAddon>()
  const colors = useRef<TerminalTheme>()
  const fontFamily = terminalFontFamily(theme?.fontFamilies?.terminal ?? '')
  const fontSize = theme?.fontSizes?.terminal ?? 13
  const current = useRef({ info, environment, writable, visible, fontFamily, fontSize })
  current.current = { info, environment, writable, visible, fontFamily, fontSize }

  useLayoutEffect(() => {
    const node = element.current!
    const xterm = new Terminal({
      cursorBlink: true,
      fontSize: current.current.fontSize,
      fontFamily: current.current.fontFamily,
      scrollback: current.current.environment?.scrollback ?? 0,
    })
    const addon = new FitAddon()
    xterm.loadAddon(addon)
    xterm.open(node)

    let webglAddon: WebglAddon | undefined
    try {
      const webgl = new WebglAddon()
      webgl.onContextLoss(() => {
        if (webglAddon === webgl) webglAddon = undefined
        try {
          webgl.dispose()
        } catch {
          // Ignore teardown errors after GPU context loss.
        }
      })
      xterm.loadAddon(webgl)
      webglAddon = webgl
    } catch {
      // Fall back to xterm's default DOM renderer when WebGL2 is unavailable.
    }

    installClipboardPolicy(xterm)
    const palette = new TerminalTheme(xterm)
    colors.current = palette
    terminal.current = xterm
    fit.current = addon

    let lastRevision = 0
    const pumpRender = (): void => {
      const render = model.state.getSnapshot()?.render
      if (render === undefined || render.revision <= lastRevision) return
      lastRevision = render.revision
      if (render.frame.type === 'snapshot') {
        xterm.reset()
        xterm.resize(render.frame.info.cols, render.frame.info.rows)
        xterm.write(render.frame.screen, () => {
          model.acknowledge(render.revision)
        })
        return
      }
      const data = render.frame.data
      if (data.length > BACKPRESSURE_CHUNK_BYTES) {
        xterm.write(data, () => {
          model.acknowledge(render.revision)
        })
      } else {
        // Feed small/medium output chunks straight into xterm's internal write
        // buffer and ack immediately so multi-chunk paste echoes coalesce into
        // a single animation frame instead of stalling 16ms per chunk.
        xterm.write(data)
        model.acknowledge(render.revision)
      }
    }
    const unsubscribeRender = model.state.subscribe(pumpRender)
    pumpRender()

    let gestureAt = Number.NEGATIVE_INFINITY
    const gesture = (): void => {
      gestureAt = performance.now()
    }
    for (const type of INPUT_GESTURES) {
      node.addEventListener(type, gesture, { capture: true, passive: true })
    }
    const input = xterm.onData((data) => {
      model.write(
        data,
        performance.now() - gestureAt < TYPED_INPUT_WINDOW_MS && !FOCUS_REPORTS.has(data),
      )
    })

    let rafId = 0
    const measure = (): void => {
      if (rafId !== 0) return
      rafId = requestAnimationFrame(() => {
        rafId = 0
        const latest = current.current
        if (!latest.visible || !latest.writable || node.clientWidth === 0 || node.clientHeight === 0) {
          return
        }
        fitScreen(xterm, addon, latest.environment, model)
      })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)

    let disposed = false
    void ensureNerdFontLoaded().then((loaded) => {
      if (loaded && !disposed) {
        xterm.clearTextureAtlas?.()
        xterm.refresh(0, Math.max(0, xterm.rows - 1))
      }
    })

    return () => {
      disposed = true
      unsubscribeRender()
      if (rafId !== 0) cancelAnimationFrame(rafId)
      observer.disconnect()
      for (const type of INPUT_GESTURES) {
        node.removeEventListener(type, gesture, { capture: true })
      }
      input.dispose()
      palette.dispose()
      if (webglAddon !== undefined) {
        try {
          webglAddon.dispose()
        } catch {
          // Ignore WebGL addon dispose errors during unmount.
        }
        webglAddon = undefined
      }
      xterm.dispose()
      terminal.current = undefined
      fit.current = undefined
    }
  }, [model])

  useLayoutEffect(() => {
    const node = element.current
    if (node === null || colors.current === undefined) return
    const style = getComputedStyle(node)
    colors.current.update(style.backgroundColor, style.color)
  }, [theme, model])

  useLayoutEffect(() => {
    const xterm = terminal.current
    if (xterm === undefined) return
    if (xterm.options.fontFamily === fontFamily && xterm.options.fontSize === fontSize) return
    xterm.options.fontFamily = fontFamily
    xterm.options.fontSize = fontSize
    const latest = current.current
    if (latest.visible && latest.writable && element.current?.clientWidth && element.current.clientHeight) {
      fitScreen(xterm, fit.current!, latest.environment, model)
    }
  }, [fontFamily, fontSize, model])

  useLayoutEffect(() => {
    const xterm = terminal.current
    if (xterm === undefined) return
    xterm.options.disableStdin = !writable
    if (visible && writable && element.current?.clientWidth && element.current.clientHeight) {
      fitScreen(xterm, fit.current!, environment, model)
    } else if (!writable) {
      if (xterm.cols !== info.cols || xterm.rows !== info.rows) {
        xterm.resize(info.cols, info.rows)
      }
    }
  }, [visible, writable, info.cols, info.rows, environment, model])

  useEffect(() => {
    if (visible && writable) terminal.current?.focus()
  }, [visible, writable])

  return <div className="dsh-tn-screen" ref={element} />
}

class TerminalTheme {
  private defaults: ITheme = {}
  private indexed = new Map<number, string>()
  private special = new Map<string, string>()
  private subscriptions: { dispose(): void }[]

  constructor(private readonly terminal: Terminal) {
    const observe = (code: number, change: (data: string) => void) =>
      terminal.parser.registerOscHandler(code, (data) => {
        change(data)
        return false
      })
    this.subscriptions = [
      observe(4, (data) => {
        const parts = data.split(';')
        for (let i = 0; i + 1 < parts.length; i += 2) {
          const index = colorIndex(parts[i])
          const color = oscColor(parts[i + 1])
          if (index !== undefined && color !== undefined) this.indexed.set(index, color)
        }
      }),
      observe(104, (data) => {
        if (data === '') this.indexed.clear()
        else {
          for (const part of data.split(';')) {
            const index = colorIndex(part)
            if (index !== undefined) this.indexed.delete(index)
          }
        }
        this.apply()
      }),
      ...SPECIAL_KEYS.flatMap((key, offset) => [
        observe(10 + offset, (data) => {
          for (const [i, part] of data.split(';').entries()) {
            const target = SPECIAL_KEYS[offset + i]
            const color = oscColor(part)
            if (target !== undefined && color !== undefined) this.special.set(target, color)
          }
        }),
        observe(110 + offset, () => {
          this.special.delete(key)
          this.apply()
        }),
      ]),
    ]
  }

  update(background: string, foreground: string): void {
    if (this.defaults.background === background && this.defaults.foreground === foreground) return
    this.defaults = {
      background,
      foreground,
      cursor: foreground,
      cursorAccent: background,
      selectionBackground: foreground,
      selectionForeground: background,
      selectionInactiveBackground: foreground,
    }
    this.apply()
  }

  dispose(): void {
    for (const sub of this.subscriptions) sub.dispose()
  }

  private apply(): void {
    const theme: Record<string, unknown> = {
      ...this.defaults,
      ...Object.fromEntries(this.special),
    }
    for (const [index, color] of this.indexed) {
      if (index < ANSI_KEYS.length) {
        theme[ANSI_KEYS[index]] = color
      } else {
        const ext = (theme.extendedAnsi as string[] | undefined) ?? []
        ext[index - ANSI_KEYS.length] = color
        theme.extendedAnsi = ext
      }
    }
    this.terminal.options.theme = theme as ITheme
  }
}

function colorIndex(value: string): number | undefined {
  return /^\d+$/u.test(value) && Number(value) < 256 ? Number(value) : undefined
}

function oscColor(value: string): string | undefined {
  const rgb = /^rgb:([\da-f]{1,4})\/([\da-f]{1,4})\/([\da-f]{1,4})$/iu.exec(value)
  let channels: string[]
  if (rgb !== null) {
    channels = rgb.slice(1)
    if (!channels.every((c) => c.length === channels[0].length)) return undefined
  } else {
    if (!/^#(?:[\da-f]{3}){1,4}$/iu.test(value)) return undefined
    const width = (value.length - 1) / 3
    channels = [value.slice(1, width + 1), value.slice(width + 1, 2 * width + 1), value.slice(2 * width + 1)]
  }
  return `#${channels
    .map((c) =>
      (c.length === 2
        ? Number.parseInt(c, 16)
        : Math.round((Number.parseInt(c, 16) * 255) / (16 ** c.length - 1))
      )
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

function fitScreen(
  xterm: Terminal,
  fit: FitAddon,
  environment: TerminalEnvironment | undefined,
  model: TerminalView,
): void {
  const dimensions = fit.proposeDimensions()
  if (dimensions === undefined || environment === undefined) return
  const cols = Math.min(dimensions.cols, environment.maxCols)
  const rows = Math.min(dimensions.rows, environment.maxRows)
  if (cols < 2 || rows < 1) return
  if (xterm.cols === cols && xterm.rows === rows) return
  xterm.resize(cols, rows)
  model.resize(cols, rows)
}
