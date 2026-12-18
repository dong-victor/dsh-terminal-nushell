import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const xtermCssPath = join(here, '..', 'node_modules', '@xterm', 'xterm', 'css', 'xterm.css')
const nerdFontPath = join(here, '..', 'assets', 'nerd-symbols-subset.woff2')
const cssTarget = join(here, '..', 'src', 'client', 'xterm-css.generated.ts')
const fontTarget = join(here, '..', 'src', 'client', 'nerd-font.generated.ts')

const xtermCss = readFileSync(xtermCssPath, 'utf8')
const nerdFontBase64 = readFileSync(nerdFontPath).toString('base64')

mkdirSync(dirname(cssTarget), { recursive: true })
writeFileSync(
  cssTarget,
  `/** Generated from @xterm/xterm/css/xterm.css by scripts/emit-xterm-css.mjs — do not edit. */\nexport const XTERM_CSS = ${JSON.stringify(xtermCss)}\n`,
)
writeFileSync(
  fontTarget,
  `/** Generated from assets/nerd-symbols-subset.woff2 by scripts/emit-xterm-css.mjs — do not edit. */\nexport const NERD_FONT_WOFF2_BASE64 = ${JSON.stringify(nerdFontBase64)}\n`,
)
console.log(
  `emit-xterm-css: xterm=${xtermCss.length}B, nerd-subset=${nerdFontBase64.length}B(b64)`,
)
