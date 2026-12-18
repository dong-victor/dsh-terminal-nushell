import assert from 'node:assert/strict'
import test from 'node:test'
import { createClipboardKeyHandler } from '../src/client/clipboard.ts'

function makeEvent(overrides = {}) {
  let prevented = false
  let stopped = false
  return {
    type: 'keydown',
    key: 'c',
    ctrlKey: true,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    preventDefault() {
      prevented = true
    },
    stopPropagation() {
      stopped = true
    },
    get prevented() {
      return prevented
    },
    get stopped() {
      return stopped
    },
    ...overrides,
  }
}

test('Ctrl+C without selection passes through to shell (SIGINT)', () => {
  let copied = null
  const handler = createClipboardKeyHandler(
    { hasSelection: () => false, getSelection: () => '' },
    { writeText: async (text) => { copied = text } },
  )
  const ev = makeEvent({ key: 'c', ctrlKey: true, shiftKey: false })
  assert.equal(handler(ev), true)
  assert.equal(ev.prevented, false)
  assert.equal(copied, null)
})

test('Ctrl+C with selection copies and does not send SIGINT', () => {
  let copied = null
  const handler = createClipboardKeyHandler(
    { hasSelection: () => true, getSelection: () => 'hello nu' },
    { writeText: async (text) => { copied = text } },
  )
  const ev = makeEvent({ key: 'c', ctrlKey: true, shiftKey: false })
  assert.equal(handler(ev), false)
  assert.equal(ev.prevented, true)
  assert.equal(ev.stopped, true)
  assert.equal(copied, 'hello nu')
})

test('Ctrl+Shift+C always prevents default even without selection', () => {
  let copied = null
  const handler = createClipboardKeyHandler(
    { hasSelection: () => false, getSelection: () => '' },
    { writeText: async (text) => { copied = text } },
  )
  const ev = makeEvent({ key: 'C', ctrlKey: true, shiftKey: true })
  assert.equal(handler(ev), false)
  assert.equal(ev.prevented, true)
  assert.equal(ev.stopped, true)
  assert.equal(copied, null)
})

test('Ctrl+Shift+C with selection copies via fallback when navigator.clipboard is absent', () => {
  let legacyCalled = 0
  const handler = createClipboardKeyHandler(
    { hasSelection: () => true, getSelection: () => 'fallback text' },
    { writeText: undefined, execCommandCopy: () => { legacyCalled += 1 } },
  )
  const ev = makeEvent({ key: 'C', ctrlKey: true, shiftKey: true })
  assert.equal(handler(ev), false)
  assert.equal(ev.prevented, true)
  assert.equal(legacyCalled, 1)
})

test('Ctrl+V returns false without preventDefault so native browser paste fires', () => {
  const handler = createClipboardKeyHandler(
    { hasSelection: () => false, getSelection: () => '' },
  )
  const ev = makeEvent({ key: 'v', ctrlKey: true })
  assert.equal(handler(ev), false)
  assert.equal(ev.prevented, false)
  assert.equal(ev.stopped, false)
})
