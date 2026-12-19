/**
 * Lazy-loaded terminal chunk (`lib/client.terminal.js`).
 *
 * Keeps `@xterm/xterm`, `@xterm/addon-fit`, xterm CSS, and the bundled Nerd
 * Font subset out of the initial `lib/client.js` boot bundle so app startup
 * and session switching stay fast.
 */
import { NushellTerminalBody } from './body.tsx'
import { XTERM_CSS } from './xterm-css.generated.ts'

const XTERM_STYLE_ID = 'dsh-terminal-nushell-xterm-styles'

if (typeof document !== 'undefined' && document.getElementById(XTERM_STYLE_ID) === null) {
  const tag = document.createElement('style')
  tag.id = XTERM_STYLE_ID
  tag.setAttribute('data-plugin', 'dsh-terminal-nushell')
  tag.textContent = XTERM_CSS
  document.head.appendChild(tag)
}

export { NushellTerminalBody }
