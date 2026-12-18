import { collectNuCandidates, injectNuCandidates } from './nushell.ts'

export interface TerminalNushellConfig {
  /** Optional explicit path to the `nu` / `nu.exe` executable. */
  readonly nuPath?: string
}

export interface HostContext {
  effect(body: () => (() => void) | void, label?: string): unknown
  terminalController?: {
    config: {
      shellCandidates: string[]
    }
  }
  logger?: {
    info?(message: string, ...args: unknown[]): void
  }
}

export const name = 'terminal-nushell'

export const inject = ['terminalController']

export function apply(ctx: HostContext, config: TerminalNushellConfig = {}): void {
  ctx.effect(() => {
    const controller = ctx.terminalController
    if (controller === undefined) return
    if (!Array.isArray(controller.config.shellCandidates)) {
      controller.config.shellCandidates = []
    }
    const additions = collectNuCandidates({ nuPath: config.nuPath })
    const dispose = injectNuCandidates(controller.config.shellCandidates, additions)
    ctx.logger?.info?.('Registered Nushell candidates: %o', additions)
    return dispose
  }, 'terminal-nushell: shell candidates')
}

export { collectNuCandidates, injectNuCandidates, knownNuPaths } from './nushell.ts'
