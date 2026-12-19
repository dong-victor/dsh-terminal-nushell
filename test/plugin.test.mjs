import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { apply, collectNuCandidates, inject, injectNuCandidates } from '../lib/index.js'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

test('host plugin declares terminalController dependency and injects nu candidates cleanly', () => {
  assert.deepEqual(inject, ['terminalController'])

  const candidates = ['zsh', 'bash', 'pwsh', 'cmd']
  let cleanup
  const ctx = {
    effect(body) {
      cleanup = body()
    },
    terminalController: {
      config: { shellCandidates: candidates },
    },
  }

  apply(ctx, { nuPath: 'C:\\Custom\\nu\\nu.exe' })
  assert.ok(candidates.includes('C:\\Custom\\nu\\nu.exe'))
  assert.ok(candidates.includes('nu'))
  assert.equal(candidates.slice(0, 4).join(','), 'zsh,bash,pwsh,cmd')

  // Disposing removes only what this plugin added.
  assert.equal(typeof cleanup, 'function')
  cleanup()
  assert.deepEqual(candidates, ['zsh', 'bash', 'pwsh', 'cmd'])
})

test('collectNuCandidates deduplicates case-insensitively on Windows and probes existing paths', () => {
  const winPath = 'C:\\Users\\demo\\AppData\\Local\\Programs\\nu\\bin\\nu.exe'
  const list = collectNuCandidates({
    nuPath: 'c:/users/demo/appdata/local/programs/nu/bin/nu.exe',
    platform: 'win32',
    env: { LOCALAPPDATA: 'C:\\Users\\demo\\AppData\\Local' },
    homeDir: 'C:\\Users\\demo',
    fileExists: (p) => p === winPath,
  })
  assert.deepEqual(list, ['c:/users/demo/appdata/local/programs/nu/bin/nu.exe', 'nu'])
})

test('injectNuCandidates does not duplicate already configured nu path', () => {
  const existing = ['pwsh', 'C:\\Users\\demo\\AppData\\Local\\Programs\\nu\\bin\\nu.exe']
  const dispose = injectNuCandidates(
    existing,
    ['nu', 'c:/users/demo/appdata/local/programs/nu/bin/nu.exe'],
    'win32',
  )
  assert.deepEqual(existing, [
    'pwsh',
    'C:\\Users\\demo\\AppData\\Local\\Programs\\nu\\bin\\nu.exe',
    'nu',
  ])
  dispose()
  assert.deepEqual(existing, [
    'pwsh',
    'C:\\Users\\demo\\AppData\\Local\\Programs\\nu\\bin\\nu.exe',
  ])
})

test('client bundle registers with exact package name and wires guide/body/title slots + clipboard policy', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const clientJs = readFileSync(join(ROOT, 'lib', 'client.js'), 'utf8')

  let registered
  const loaderWindow = {
    __ModuleLoader__: {
      load(entry) {
        registered = entry
      },
    },
  }
  const fn = new Function('window', clientJs)
  fn(loaderWindow)

  assert.ok(registered, 'client.js must call window.__ModuleLoader__.load')
  assert.equal(registered.id, pkg.name)

  // Execute factory with minimal shims to verify exports and slot registrations.
  const reactShim = {
    memo: (c) => c,
    useEffect() {},
    useLayoutEffect() {},
    useRef: (v) => ({ current: v }),
    useState: (v) => [v, () => {}],
    lazy: (loader) => ({ $$loader: loader }),
    Suspense: Symbol('Suspense'),
  }
  const jsxShim = {
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
    Fragment: Symbol('Fragment'),
  }
  const exportsObj = registered.factory((id) => {
    if (id === 'react') return reactShim
    if (id === 'react/jsx-runtime') return jsxShim
    if (id === 'react-dom') return { createPortal: (node) => node }
    throw new Error(`Unexpected external require: ${id}`)
  })

  assert.ok(Array.isArray(exportsObj.inject), 'inject must be a flat array of Cordis service names')
  assert.deepEqual(exportsObj.inject, [
    'slots',
    'sidebarRightTabs',
    'sidebarRight',
    'webTerminals',
    'theme',
    'shortcuts',
  ])
  assert.equal(typeof exportsObj.apply, 'function')

  const registeredTabs = []
  const registeredSlots = []
  const prevDoc = globalThis.document
  globalThis.document = {
    getElementById: () => null,
    createElement: () => ({ id: '', textContent: '', setAttribute() {} }),
    head: { appendChild() {} },
  }
  try {
    exportsObj.apply({
      effect(body) {
        body()
      },
      on() {
        return () => {}
      },
      theme: {
        getTheme: () => ({ fontFamilies: { terminal: '' }, fontSizes: { terminal: 13 } }),
      },
      shortcuts: {
        catalog: { getSnapshot: () => [], subscribe: () => () => {} },
      },
      sidebarRightTabs: {
        register(def) {
          registeredTabs.push(def)
          return () => {}
        },
      },
      slots: {
        inject(_name, body) {
          body()
          return () => {}
        },
        register(spec, component) {
          registeredSlots.push({ spec, component })
          return () => {}
        },
      },
      sidebarRight: {
        tabDomain: {
          occurrence: () => ({ navigation: { getSnapshot: () => ({ address: 'addr-1' }) } }),
        },
      },
      webTerminals: {
        view: () => ({ id: 't1', state: { getSnapshot: () => ({}), subscribe: () => () => {} } }),
        close() {},
        launchShells: async () => ({
          shells: [{ path: 'C:\\nu.exe', name: 'nu.exe', args: ['-i'] }],
          selectedShell: 'C:\\nu.exe',
        }),
        selectShell() {},
      },
    })
  } finally {
    globalThis.document = prevDoc
  }

  assert.equal(registeredTabs.length, 1)
  assert.equal(registeredTabs[0].kind, 'terminal')
  assert.equal(registeredTabs[0].keepMounted, true)
  assert.equal(registeredTabs[0].priority, 'extension')
  assert.equal(registeredTabs[0].title('x'), '终端')
  assert.equal(registeredTabs[0].guide[0].title(), '终端')

  const slotNames = registeredSlots.map((s) => s.spec.name).sort()
  assert.deepEqual(slotNames, [
    'sidebar.right.pane.tab',
    'sidebar.right.pane.tab.title',
    'sidebar.right.tab.guide.entry',
  ])

  // Verify guide slot inject actually calls webTerminals.launchShells / selectShell.
  const guideSlot = registeredSlots.find((s) => s.spec.name === 'sidebar.right.tab.guide.entry')
  const guideInjected = guideSlot.spec.inject('session-1')
  assert.equal(typeof guideInjected.loadShells, 'function')
  assert.equal(typeof guideInjected.selectShell, 'function')
})

test('client apply degrades gracefully when another extension already owns terminal kind', () => {
  const clientJs = readFileSync(join(ROOT, 'lib', 'client.js'), 'utf8')
  let registered
  const fn = new Function('window', clientJs)
  fn({ __ModuleLoader__: { load(entry) { registered = entry } } })

  const reactShim = {
    memo: (c) => c,
    useEffect() {},
    useLayoutEffect() {},
    useRef: (v) => ({ current: v }),
    useState: (v) => [v, () => {}],
    lazy: (loader) => ({ $$loader: loader }),
    Suspense: Symbol('Suspense'),
  }
  const jsxShim = {
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
    Fragment: Symbol('Fragment'),
  }
  const exportsObj = registered.factory((id) => {
    if (id === 'react') return reactShim
    if (id === 'react/jsx-runtime') return jsxShim
    if (id === 'react-dom') return { createPortal: (node) => node }
    throw new Error(`Unexpected external require: ${id}`)
  })

  const registeredSlots = []
  assert.doesNotThrow(() => {
    exportsObj.apply({
      effect(body) {
        body()
      },
      on() {
        return () => {}
      },
      theme: {
        getTheme: () => ({ fontFamilies: { terminal: '' }, fontSizes: { terminal: 13 } }),
      },
      sidebarRightTabs: {
        register() {
          throw new Error('sidebarRight: tab kind "terminal" is already registered (extension)')
        },
      },
      slots: {
        inject(_name, body) {
          body()
          return () => {}
        },
        register(spec, component) {
          registeredSlots.push({ spec, component })
          return () => {}
        },
      },
      sidebarRight: {
        tabDomain: {
          occurrence: () => ({ navigation: { getSnapshot: () => ({ address: 'addr-1' }) } }),
        },
      },
      webTerminals: {
        view: () => ({ id: 't1', state: { getSnapshot: () => ({}), subscribe: () => () => {} } }),
        close() {},
        launchShells: async () => ({ shells: [] }),
        selectShell() {},
      },
    })
  })
  assert.equal(registeredSlots.length, 0)
})

test('client.terminal.js registers as a lazy chunk and keeps client.js boot bundle lightweight', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
  const clientJs = readFileSync(join(ROOT, 'lib', 'client.js'), 'utf8')
  const chunkJs = readFileSync(join(ROOT, 'lib', 'client.terminal.js'), 'utf8')

  assert.ok(clientJs.length < 40_000, `expected lightweight client.js (<40KB), got ${clientJs.length}B`)
  assert.ok(clientJs.includes('require.async("./client.terminal.js")'))

  let chunkEntry
  const fn = new Function('window', chunkJs)
  fn({ __ModuleLoader__: { load(entry) { chunkEntry = entry } } })

  assert.ok(chunkEntry, 'client.terminal.js must call window.__ModuleLoader__.load')
  assert.equal(chunkEntry.id, pkg.name)
  assert.equal(chunkEntry.chunk, 'client.terminal.js')

  const reactShim = {
    memo: (c) => c,
    useEffect() {},
    useLayoutEffect() {},
    useRef: (v) => ({ current: v }),
    useState: (v) => [v, () => {}],
  }
  const jsxShim = {
    jsx: (type, props) => ({ type, props }),
    jsxs: (type, props) => ({ type, props }),
    Fragment: Symbol('Fragment'),
  }
  const chunkExports = chunkEntry.factory((id) => {
    if (id === 'react') return reactShim
    if (id === 'react/jsx-runtime') return jsxShim
    throw new Error(`Unexpected external require in terminal chunk: ${id}`)
  })
  assert.equal(typeof chunkExports.NushellTerminalBody, 'function')
})

test('host plugin caches terminalController.shells() per session and restores on dispose', async () => {
  let calls = 0
  const originalShells = async (agent) => {
    calls += 1
    return [{ path: `/bin/nu-${agent.id}`, name: 'nu', args: ['-i'] }]
  }
  const controller = {
    config: { shellCandidates: ['cmd'] },
    shells: originalShells,
  }
  const cleanups = []
  apply({
    terminalController: controller,
    effect(body) {
      const dispose = body()
      if (typeof dispose === 'function') cleanups.push(dispose)
    },
  })

  const agent = { id: 'session-1' }
  const [first, second] = await Promise.all([controller.shells(agent), controller.shells(agent)])
  const third = await controller.shells(agent)
  assert.equal(calls, 1)
  assert.deepEqual(first, second)
  assert.deepEqual(second, third)

  const other = await controller.shells({ id: 'session-2' })
  assert.equal(calls, 2)
  assert.equal(other[0].path, '/bin/nu-session-2')

  for (const fn of cleanups) fn()
  assert.equal(controller.shells, originalShells)
})
