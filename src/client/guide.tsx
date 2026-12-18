/**
 * Right-sidebar guide entry matching native `TerminalGuide`, preserving the
 * shell dropdown selector (including `nu` registered by the host half).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { LaunchShellChoices, ShortcutEntry, TabInfo } from './types.ts'

export interface NushellTerminalGuideProps {
  title: string
  description?: string
  kind: string
  useTabInfo: () => TabInfo
  useShortcuts?: <T = readonly ShortcutEntry[]>(selector?: (entries: readonly ShortcutEntry[]) => T) => T
  loadShells: (signal?: AbortSignal) => Promise<LaunchShellChoices>
  selectShell: (path: string) => void
}

type ShellLoadState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'ready'; readonly choices: LaunchShellChoices }
  | { readonly phase: 'failed'; readonly message: string }

interface MenuPosition {
  readonly top: number
  readonly left: number
}

export function NushellTerminalGuide({
  title,
  description,
  kind,
  useTabInfo,
  useShortcuts,
  loadShells,
  selectShell,
}: NushellTerminalGuideProps): ReactNode {
  const { tab } = useTabInfo()
  const shortcut = useShortcuts
    ? useShortcuts((entries) => entries.find((entry) => entry.id === 'terminal.new'))
    : undefined
  const [open, setOpen] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<ShellLoadState>({ phase: 'loading' })
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    loadShells(controller.signal).then(
      (choices) => {
        if (!controller.signal.aborted) setState({ phase: 'ready', choices })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({
            phase: 'failed',
            message: error instanceof Error ? error.message : String(error),
          })
        }
      },
    )
    return () => {
      controller.abort()
    }
  }, [open, attempt, loadShells])

  useEffect(() => {
    if (!open) return
    const updatePosition = (): void => {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (rect === undefined) return
      const menuWidth = 176
      const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8))
      setMenuPos({ top: rect.bottom + 4, left })
    }
    updatePosition()

    const onPointerDown = (event: MouseEvent): void => {
      const target = event.target as Node | null
      if (target !== null && (triggerRef.current?.contains(target) || menuRef.current?.contains(target))) {
        return
      }
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  const openTerminal = (shellPath?: string): void => {
    tab.actions?.openTab('terminal', {
      replaceTab: true,
      ...(shellPath === undefined ? {} : { params: { shellPath } }),
    })
  }

  const iconSize = description === undefined ? 22 : 26

  const menuNode =
    open && menuPos !== null && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            className="dsh-tn-shell-menu"
            role="menu"
            aria-label="Shell 列表"
            style={{ top: menuPos.top, left: menuPos.left }}
          >
            {state.phase === 'loading' && (
              <div className="dsh-tn-shell-item is-disabled" role="menuitem" aria-disabled="true">
                正在检测 Shell…
              </div>
            )}
            {state.phase === 'failed' && (
              <>
                <div className="dsh-tn-shell-item is-disabled" role="menuitem" aria-disabled="true">
                  加载失败：{state.message}
                </div>
                <button
                  type="button"
                  className="dsh-tn-shell-item"
                  role="menuitem"
                  onClick={() => {
                    setState({ phase: 'loading' })
                    setAttempt((value) => value + 1)
                  }}
                >
                  重试
                </button>
              </>
            )}
            {state.phase === 'ready' && state.choices.shells.length === 0 && (
              <div className="dsh-tn-shell-item is-disabled" role="menuitem" aria-disabled="true">
                未检测到可用 Shell
              </div>
            )}
            {state.phase === 'ready' &&
              state.choices.shells.map((shell) => {
                const selected = state.choices.selectedShell === shell.path
                return (
                  <button
                    key={shell.path}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    title={shell.path}
                    className={`dsh-tn-shell-item${selected ? ' is-selected' : ''}`}
                    onClick={() => {
                      selectShell(shell.path)
                      setOpen(false)
                      openTerminal(shell.path)
                    }}
                  >
                    <span className="dsh-tn-shell-name">{shell.name}</span>
                    {selected && (
                      <span className="dsh-tn-shell-check" aria-hidden="true">
                        ✓
                      </span>
                    )}
                  </button>
                )
              })}
          </div>,
          document.body,
        )
      : null

  return (
    <div className="dsh-tn-guide" data-sidebar-right-guide-entry={kind}>
      <button
        type="button"
        className="dsh-tn-guide-main"
        aria-label={description === undefined ? title : `${title} ${description}`}
        onClick={() => {
          openTerminal()
        }}
      />
      <span className="dsh-tn-guide-icon" aria-hidden="true">
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none">
          <rect
            x="2.5"
            y="4"
            width="19"
            height="16"
            rx="3"
            stroke="currentColor"
            strokeWidth="1.75"
          />
          <path
            d="M7 9.5L10.5 12.5L7 15.5"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12.5 15.5H17"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="dsh-tn-guide-text">
        <span className="dsh-tn-guide-title-row">
          <span className="dsh-tn-guide-title" aria-hidden="true">
            {title}
          </span>
          <span className="dsh-tn-guide-menu-wrap">
            <button
              ref={triggerRef}
              type="button"
              className="dsh-tn-guide-trigger"
              aria-label="选择 Shell"
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={(event) => {
                event.stopPropagation()
                setState({ phase: 'loading' })
                setOpen((prev) => !prev)
              }}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M4 6L8 10L12 6"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </span>
        </span>
        {description !== undefined && (
          <span className="dsh-tn-guide-desc" aria-hidden="true">
            {description}
          </span>
        )}
      </span>
      {shortcut !== undefined && shortcut.keys.length > 0 && (
        <span className="dsh-tn-guide-shortcut" aria-hidden="true">
          {shortcut.keys.join(' + ')}
        </span>
      )}
      {menuNode}
    </div>
  )
}
