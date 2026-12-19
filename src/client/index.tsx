/**
 * Client half of `@dong-victor/dsh-terminal-nushell`.
 *
 * Preserves native right-sidebar terminal styling, guide card layout, and theme
 * synchronization while adding:
 * 1. Shell dropdown selector (including `nu` registered by the host half).
 * 2. WezTerm-style clipboard shortcuts ported from `dsh-better-sidebar-terminal-plus`.
 * 3. Bundled Nerd Font symbol subset for Powerline/Starship prompts.
 * 4. Graceful degradation if another plugin already holds the `terminal` extension slot.
 */
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react'
import { NushellTerminalGuide } from './guide.tsx'
import { PANEL_CSS } from './styles.ts'
import type { NushellTerminalBodyProps } from './body.tsx'
import type { ClientContext, TabInfo, TerminalView, TerminalViewState } from './types.ts'

declare const require: {
  async: (specifier: string) => Promise<{ NushellTerminalBody: ComponentType<NushellTerminalBodyProps> }>
}

const LoadedTerminalBody = lazy(async () => ({
  default: (await require.async('./client.terminal.js')).NushellTerminalBody,
}))

function LazyTerminalBody(props: NushellTerminalBodyProps): ReactNode {
  return (
    <Suspense fallback={null}>
      <LoadedTerminalBody {...props} />
    </Suspense>
  )
}

export const inject = ['slots', 'sidebarRightTabs', 'sidebarRight', 'webTerminals', 'theme', 'shortcuts']

const PLUGIN_ID = 'dsh-terminal-nushell'
const STYLE_ID = 'dsh-terminal-nushell-styles'

function isTerminalExtensionConflict(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.includes('tab kind "terminal"') &&
    error.message.includes('already registered')
  )
}

export function apply(ctx: ClientContext): void {
  let registered = false

  ctx.effect(() => {
    try {
      const dispose = ctx.sidebarRightTabs.register({
        id: PLUGIN_ID,
        kind: 'terminal',
        multiple: true,
        keepMounted: true,
        priority: 'extension',
        title: () => '终端',
        guide: [
          {
            id: 'new',
            order: 20,
            title: () => '终端',
            description: () => '打开一个新的 shell',
          },
        ],
      })
      registered = true
      return dispose
    } catch (error) {
      if (isTerminalExtensionConflict(error)) {
        // Another plugin (e.g. dsh-better-sidebar or terminal-plus) already owns
        // the `terminal` extension slot. Keep the host Nushell discovery active
        // without failing client plugin synchronization.
        console.warn(
          '[dsh-terminal-nushell] Skipping client terminal takeover because another extension already owns kind "terminal".',
        )
        return
      }
      throw error
    }
  }, 'terminal-nushell: tab type')

  if (!registered) return

  installStyles(ctx)

  const viewOf = (sessionId: string, key: string): TerminalView => {
    const navigation = ctx.sidebarRight.tabDomain
      .occurrence(sessionId, { id: key })
      .navigation.getSnapshot()
    const params = navigation.params as { terminalId?: string; shellPath?: string } | undefined
    return ctx.webTerminals.view(
      sessionId,
      key,
      navigation.address,
      params?.terminalId,
      params?.shellPath,
    )
  }

  const theme = {
    getSnapshot: () => ctx.theme.getTheme(),
    subscribe: (listener: () => void) => ctx.on('theme/change', listener),
  }

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.tab.guide.entry', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.tab.guide.entry',
            key: PLUGIN_ID,
            inject: (sessionId: string) => ({
              ...(ctx.shortcuts !== undefined ? { hooks: { shortcuts: ctx.shortcuts.catalog } } : {}),
              loadShells: (signal?: AbortSignal) => ctx.webTerminals.launchShells(sessionId, signal),
              selectShell: (path: string) => {
                ctx.webTerminals.selectShell(path)
              },
            }),
          },
          NushellTerminalGuide,
        ),
      ),
    'terminal-nushell: guide',
  )

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab',
            key: PLUGIN_ID,
            inject: (sessionId: string) => ({
              view: (key: string) => viewOf(sessionId, key),
              hooks: { theme },
            }),
          },
          LazyTerminalBody,
        ),
      ),
    'terminal-nushell: body',
  )

  ctx.effect(
    () =>
      ctx.slots.inject('sidebar.right.pane.tab.title', () =>
        ctx.slots.register(
          {
            name: 'sidebar.right.pane.tab.title',
            key: PLUGIN_ID,
            inject: (sessionId: string) => ({
              keyedHooks: { terminal: (key: string) => viewOf(sessionId, key).state },
            }),
          },
          NushellTerminalTitle,
        ),
      ),
    'terminal-nushell: title',
  )
}

function NushellTerminalTitle({
  useTabInfo,
  useTerminal,
}: {
  useTabInfo: () => TabInfo
  useTerminal: <T = TerminalViewState>(key: string, selector?: (state: TerminalViewState) => T) => T
}): ReactNode {
  const { tab } = useTabInfo()
  const title = useTerminal<string | undefined>(tab.id, (state) => state?.info?.title ?? state?.title)
  return <>{title ?? tab.title}</>
}

function installStyles(ctx: ClientContext): void {
  ctx.effect(() => {
    document.getElementById(STYLE_ID)?.remove()
    const tag = document.createElement('style')
    tag.id = STYLE_ID
    tag.setAttribute('data-plugin', PLUGIN_ID)
    tag.textContent = PANEL_CSS
    document.head.appendChild(tag)
    return () => {
      document.getElementById(STYLE_ID)?.remove()
    }
  }, 'terminal-nushell: styles')
}
