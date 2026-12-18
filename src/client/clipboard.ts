/**
 * WezTerm-style clipboard key policy ported from
 * `@dong-victor/dsh-better-sidebar-terminal-plus`.
 *
 * - Ctrl/Cmd+C with a selection copies it and never reaches the shell.
 * - Ctrl/Cmd+C without a selection is left alone so the shell receives 0x03 (SIGINT).
 * - Ctrl/Cmd+Shift+C always copies (or does nothing) and is swallowed so the
 *   browser does not open DevTools' element picker.
 * - Ctrl/Cmd+V returns `false` so xterm does not emit 0x16, allowing the
 *   browser's native paste event to reach xterm's textarea listener with
 *   bracketed paste (`\x1b[200~…\x1b[201~`) intact even on plain-HTTP origins.
 */

export interface ClipboardTerminalLike {
  attachCustomKeyEventHandler(handler: (event: KeyboardEvent) => boolean): void
  hasSelection(): boolean
  getSelection(): string
}

export interface ClipboardRuntime {
  writeText?: (text: string) => Promise<void>
  execCommandCopy?: () => void
}

function defaultRuntime(): ClipboardRuntime {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  const doc = typeof document !== 'undefined' ? document : undefined
  const clipboard = nav?.clipboard
  return {
    writeText:
      clipboard !== undefined && typeof clipboard.writeText === 'function'
        ? (text: string) => clipboard.writeText(text)
        : undefined,
    execCommandCopy:
      doc !== undefined && typeof doc.execCommand === 'function'
        ? () => {
            doc.execCommand('copy')
          }
        : undefined,
  }
}

export function copySelection(
  xterm: Pick<ClipboardTerminalLike, 'getSelection'>,
  runtime: ClipboardRuntime = defaultRuntime(),
): void {
  const text = xterm.getSelection()
  if (text === '') return
  if (runtime.writeText !== undefined) {
    void runtime.writeText(text).catch(() => {
      legacyCopy(runtime)
    })
    return
  }
  legacyCopy(runtime)
}

function legacyCopy(runtime: ClipboardRuntime): void {
  try {
    runtime.execCommandCopy?.()
  } catch {
    // Nothing else to try: the browser refused both clipboard paths.
  }
}

export function createClipboardKeyHandler(
  xterm: Pick<ClipboardTerminalLike, 'hasSelection' | 'getSelection'>,
  runtime?: ClipboardRuntime,
): (event: KeyboardEvent) => boolean {
  return (event: KeyboardEvent): boolean => {
    if (event.type !== 'keydown') return true
    if (event.altKey) return true
    if (!event.ctrlKey && !event.metaKey) return true
    const key = event.key.toLowerCase()
    if (key === 'c') {
      const selected = xterm.hasSelection()
      if (!selected && !event.shiftKey) return true
      event.preventDefault()
      event.stopPropagation()
      if (selected) copySelection(xterm, runtime)
      return false
    }
    if (key === 'v') {
      return false
    }
    return true
  }
}

export function installClipboardPolicy(
  xterm: ClipboardTerminalLike,
  runtime?: ClipboardRuntime,
): void {
  xterm.attachCustomKeyEventHandler(createClipboardKeyHandler(xterm, runtime))
}
