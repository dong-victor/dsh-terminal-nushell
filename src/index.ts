import { collectNuCandidates, injectNuCandidates } from './nushell.ts'

export interface TerminalNushellConfig {
  /** Optional explicit path to the `nu` / `nu.exe` executable. */
  readonly nuPath?: string
}

export interface TerminalControllerLike {
  config: {
    shellCandidates: string[]
  }
  shells?: (agent: unknown, signal?: AbortSignal) => Promise<unknown>
}

export interface HostContext {
  effect(body: () => (() => void) | void, label?: string): unknown
  terminalController?: TerminalControllerLike
  logger?: {
    info?(message: string, ...args: unknown[]): void
  }
}

export const name = 'terminal-nushell'

export const inject = ['terminalController']

const SHELLS_CACHE_TTL_MS = 30_000

/**
 * Cache `terminalController.shells()` per session/candidates snapshot for a
 * short TTL and coalesce concurrent calls. On Windows with a long PATH, a
 * single `discoverShells()` call runs hundreds of serial `fs.stat` probes, and
 * opening a terminal otherwise triggers it twice in a row (dropdown + launch).
 */
function installShellsCache(controller: TerminalControllerLike): () => void {
  if (typeof controller.shells !== 'function') return () => {}
  const original = controller.shells
  const cached = new Map<string, { value: unknown; expiresAt: number }>()
  const inflight = new Map<string, Promise<unknown>>()

  const cacheKey = (agent: unknown): string => {
    const id =
      typeof agent === 'object' && agent !== null && 'id' in agent && typeof (agent as { id?: unknown }).id === 'string'
        ? (agent as { id: string }).id
        : 'default'
    return `${id}::${controller.config.shellCandidates.join('\0')}`
  }

  const wrapped = function (this: TerminalControllerLike, agent: unknown, signal?: AbortSignal): Promise<unknown> {
    if (signal?.aborted) {
      return Promise.reject(signal.reason ?? new Error('Aborted'))
    }
    const key = cacheKey(agent)
    const now = Date.now()
    const hit = cached.get(key)
    if (hit !== undefined && hit.expiresAt > now) {
      return Promise.resolve(hit.value)
    }
    const pending = inflight.get(key)
    if (pending !== undefined) return pending

    const request = Promise.resolve(original.call(this, agent, signal)).then(
      (result) => {
        cached.set(key, { value: result, expiresAt: Date.now() + SHELLS_CACHE_TTL_MS })
        inflight.delete(key)
        return result
      },
      (error) => {
        inflight.delete(key)
        throw error
      },
    )
    inflight.set(key, request)
    return request
  }

  controller.shells = wrapped
  return () => {
    cached.clear()
    inflight.clear()
    if (controller.shells === wrapped) {
      controller.shells = original
    }
  }
}

export function apply(ctx: HostContext, config: TerminalNushellConfig = {}): void {
  ctx.effect(() => {
    const controller = ctx.terminalController
    if (controller === undefined) return
    if (!Array.isArray(controller.config.shellCandidates)) {
      controller.config.shellCandidates = []
    }
    const additions = collectNuCandidates({ nuPath: config.nuPath })
    const disposeCandidates = injectNuCandidates(controller.config.shellCandidates, additions)
    const disposeCache = installShellsCache(controller)
    ctx.logger?.info?.('Registered Nushell candidates: %o', additions)
    return () => {
      disposeCache()
      disposeCandidates()
    }
  }, 'terminal-nushell: shell candidates')
}

export { collectNuCandidates, injectNuCandidates, knownNuPaths } from './nushell.ts'
