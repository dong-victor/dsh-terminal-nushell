/**
 * Structural types for the host faces this plugin consumes.
 */

export type WebTerminalId = string

export interface TerminalInfo {
  readonly id: WebTerminalId
  readonly title: string
  readonly cols: number
  readonly rows: number
  readonly state: 'running' | 'exited' | 'failed'
  readonly exitCode: number | null
  readonly error?: string
}

export interface TerminalEnvironment {
  readonly cwd: string
  readonly maxInputBytes: number
  readonly maxCols: number
  readonly maxRows: number
  readonly scrollback: number
}

export type TerminalRenderFrame =
  | { readonly type: 'snapshot'; readonly screen: string; readonly info: TerminalInfo }
  | { readonly type: 'output'; readonly data: string }

export interface TerminalViewState {
  readonly phase:
    | 'idle'
    | 'loading'
    | 'creating'
    | 'connecting'
    | 'connected'
    | 'disconnected'
    | 'closing'
    | 'closed'
    | 'failed'
  readonly environment?: TerminalEnvironment | undefined
  readonly title?: string | undefined
  readonly info?: TerminalInfo | undefined
  readonly writable: boolean
  readonly render?: { readonly revision: number; readonly frame: TerminalRenderFrame } | undefined
  readonly error?: string | undefined
  readonly issue?: string | undefined
}

export interface HostObservable<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export interface TerminalView {
  readonly id: WebTerminalId
  readonly state: HostObservable<TerminalViewState>
  mount(): () => void
  refresh(): Promise<void>
  connect(): void
  acknowledge(revision: number): void
  write(data: string, typed?: boolean): void
  resize(cols: number, rows: number): void
  close(): Promise<void>
}

export interface LaunchShell {
  readonly path: string
  readonly name: string
  readonly args: readonly string[]
}

export interface LaunchShellChoices {
  readonly shells: readonly LaunchShell[]
  readonly selectedShell?: string | undefined
}

export interface WebTerminalsFace {
  view(
    sessionId: string,
    key: string,
    contentId: string,
    terminalId?: WebTerminalId,
    shellPath?: string,
  ): TerminalView
  close(sessionId: string, key: string, contentId: string, terminalId?: WebTerminalId): void
  launchShells(sessionId: string, signal?: AbortSignal): Promise<LaunchShellChoices>
  selectShell(path: string): void
}

export interface ThemeSnapshot {
  readonly fontFamilies: { readonly terminal: string }
  readonly fontSizes: { readonly terminal: number }
}

export interface ShortcutEntry {
  readonly id: string
  readonly keys: readonly string[]
  readonly aria?: string
}

export interface NavigationSnapshot {
  readonly address: string
  readonly params?: unknown
}

export interface TabActions {
  openTab(kind: string, options?: { replaceTab?: boolean; params?: Record<string, unknown> }): void
}

export interface TabInfo {
  readonly tab: {
    readonly id: string
    readonly title: string
    readonly visible: boolean
    readonly actions?: TabActions
  }
}

export interface TabTypeDefinition {
  readonly id: string
  readonly kind: string
  readonly multiple?: boolean
  readonly keepMounted?: boolean
  readonly priority?: 'extension' | 'builtin' | 'fallback'
  readonly title: (address: string) => string
  readonly guide?: readonly {
    readonly id: string
    readonly order: number
    readonly title: () => string
    readonly description?: () => string
  }[]
}

export interface ClientContext {
  effect(body: () => (() => void) | void, label?: string): unknown
  on(event: string, listener: () => void): () => void
  slots: {
    inject(name: string, body: () => unknown): () => void
    register(spec: Record<string, unknown>, component: unknown): () => void
  }
  sidebarRightTabs: { register(definition: TabTypeDefinition): () => void }
  sidebarRight: {
    tabDomain: {
      occurrence(sessionId: string, tab: { id: string }): {
        navigation: { getSnapshot(): NavigationSnapshot }
      }
    }
  }
  webTerminals: WebTerminalsFace
  theme: {
    getTheme(): ThemeSnapshot
  }
  shortcuts?: {
    catalog: HostObservable<readonly ShortcutEntry[]>
  }
}
