import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export interface NuDiscoveryOptions {
  readonly nuPath?: string
  readonly platform?: NodeJS.Platform
  readonly env?: NodeJS.ProcessEnv
  readonly homeDir?: string
  readonly fileExists?: (path: string) => boolean
}

function normalizeCandidateKey(candidate: string, platform: NodeJS.Platform): string {
  const trimmed = candidate.trim()
  if (platform === 'win32') return trimmed.replaceAll('/', '\\').toLowerCase()
  return trimmed
}

/**
 * Known default install locations for Nushell across platforms, used as a
 * fallback when `nu` is installed locally but not present on `PATH`.
 */
export function knownNuPaths(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string[] {
  if (platform === 'win32') {
    const candidates: string[] = []
    const localAppData = env.LOCALAPPDATA ?? join(home, 'AppData', 'Local')
    const programFiles = env.ProgramFiles ?? 'C:\\Program Files'
    const programData = env.ProgramData ?? 'C:\\ProgramData'
    candidates.push(join(localAppData, 'Programs', 'nu', 'bin', 'nu.exe'))
    candidates.push(join(home, 'scoop', 'shims', 'nu.exe'))
    candidates.push(join(home, '.cargo', 'bin', 'nu.exe'))
    candidates.push(join(programFiles, 'nu', 'bin', 'nu.exe'))
    candidates.push(join(programData, 'chocolatey', 'bin', 'nu.exe'))
    return candidates
  }
  return [
    '/opt/homebrew/bin/nu',
    '/usr/local/bin/nu',
    '/usr/bin/nu',
    join(home, '.cargo', 'bin', 'nu'),
  ]
}

/**
 * Collect ordered Nushell candidates for `terminalController.config.shellCandidates`.
 *
 * Order of precedence:
 * 1. Explicit `nuPath` configured by the user (if any).
 * 2. Bare `"nu"` so both local and remote/SSH sessions resolve via target `PATH`.
 * 3. Existing local installation paths on the host machine.
 */
export function collectNuCandidates(options: NuDiscoveryOptions = {}): string[] {
  const platform = options.platform ?? process.platform
  const env = options.env ?? process.env
  const home = options.homeDir ?? homedir()
  const fileExists = options.fileExists ?? existsSync

  const result: string[] = []
  const seen = new Set<string>()
  const pushUnique = (value: string | undefined): void => {
    const trimmed = value?.trim()
    if (!trimmed) return
    const key = normalizeCandidateKey(trimmed, platform)
    if (seen.has(key)) return
    seen.add(key)
    result.push(trimmed)
  }

  pushUnique(options.nuPath)
  pushUnique('nu')

  for (const path of knownNuPaths(platform, env, home)) {
    if (fileExists(path)) pushUnique(path)
  }

  return result
}

/**
 * Append Nushell candidates into `shellCandidates` without duplicating existing
 * entries, returning a disposer that removes only the entries added by this call.
 */
export function injectNuCandidates(
  shellCandidates: string[],
  additions: readonly string[],
  platform: NodeJS.Platform = process.platform,
): () => void {
  const existing = new Set(shellCandidates.map((item) => normalizeCandidateKey(item, platform)))
  const inserted: string[] = []

  for (const candidate of additions) {
    const key = normalizeCandidateKey(candidate, platform)
    if (existing.has(key)) continue
    existing.add(key)
    shellCandidates.push(candidate)
    inserted.push(candidate)
  }

  return () => {
    for (const candidate of inserted) {
      const index = shellCandidates.lastIndexOf(candidate)
      if (index !== -1) shellCandidates.splice(index, 1)
    }
  }
}
