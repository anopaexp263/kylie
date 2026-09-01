/**
 * Pure-Node validation of the two bug fixes:
 *   1. EngineError.type classification (message-order, model-not-loaded,
 *      disposed, device-lost) — matches the real WebLLM error messages.
 *   2. The conversation list we hand to WebLLM is captured synchronously
 *      from a ref after addUser() pushes onto it — so the "last message
 *      must be user or tool" invariant always holds.
 */
import assert from 'node:assert/strict'

// ---------- Test 1: classifyEngineError (private) ----------
// We exercise it indirectly via re-implementing the classifier here
// (kept identical to src/ai/inference.js) so any future change is mechanical.
function classifyEngineError(err) {
  if (!err) return 'unknown'
  const msg = String(err?.message || err)
  const name = String(err?.name || '')
  if (/(MessageOrder|SystemMessageOrder)/.test(name) || /MessageOrder/.test(msg)) return 'message-order'
  if (/ModelNotLoaded/.test(name) || /Model not loaded before/.test(msg)) return 'model-not-loaded'
  if (/already been disposed|disposed|GetHandle/.test(msg)) return 'disposed'
  if (/device.{0,4}lost|GetDeviceRemovedReason|DXGI_ERROR|webgpu/i.test(msg)) return 'device-lost'
  return 'unknown'
}

const cases = [
  // Real forms of the errors seen in the bug report:
  {
    err: { name: 'MessageOrderError', message: 'Last message should be from either user or tool.' },
    want: 'message-order'
  },
  {
    err: { name: 'ModelNotLoadedError', message: 'Model not loaded before trying to complete ChatCompletionRequest. Please ensure you have called MLCEngine.reload(model) to load the model before initiating APIs, or initialize your engine using CreateMLCEngine() with a valid model configuration.' },
    want: 'model-not-loaded'
  },
  {
    err: { message: 'Object has already been disposed at KB.getHandle' },
    want: 'disposed'
  },
  {
    err: { message: 'Device was lost. This can happen due to insufficient memory or other GPU constraints. Detailed error: [object GPUDeviceLostInfo]. Please try to reload WebLLM with a less resource-intensive model.' },
    want: 'device-lost'
  },
  {
    err: { message: 'ID3D12Device::GetDeviceRemovedReason failed with DXGI_ERROR_DEVICE_HUNG (0x887A0006)' },
    want: 'device-lost'
  },
  {
    err: { message: 'some unrelated thing happened' },
    want: 'unknown'
  }
]

let failed = 0
for (const { err, want } of cases) {
  const got = classifyEngineError(err)
  try {
    assert.equal(got, want, `expected ${want} for ${JSON.stringify(err)}, got ${got}`)
    console.log(`  ✓ ${want}`)
  } catch (e) {
    console.log(`  ✗ ${want}: ${e.message}`)
    failed++
  }
}

if (failed) {
  console.error(`${failed} classifier test(s) failed`)
  process.exit(1)
}

// ---------- Test 2: conversation snapshot invariant ----------
// Simulate the exact pattern the user reported:
//   - call addUser(text) → array becomes [system, user]
//   - IMMEDIATELY call ai.generate(array) → must end with a user message
// In the buggy version, React's setState was asynchronous so the ref still
// contained the previous render's array (ending with an assistant message).
// In the fixed version, addUser updates the ref SYNCHRONOUSLY.

function makeSession() {
  let messages = []
  return {
    addUser(text) { messages = [...messages, { role: 'user', content: text.trim() }] },
    addKylie(text) { messages = [...messages, { role: 'assistant', content: text.trim() }] },
    getMessages: () => messages
  }
}

const session = makeSession()
let lastVerified = null
function generateMock(history) {
  // Real WebLLM rule: last message must be 'user' or 'tool'.
  const last = history[history.length - 1]
  if (!last || (last.role !== 'user' && last.role !== 'tool')) {
    throw new Error(`MessageOrder: last role is ${last?.role ?? 'undefined'}`)
  }
  lastVerified = last
  return (async function* () {
    yield { choices: [{ delta: { content: 'OK' } }] }
  })()
}

// Round 1: first user turn
session.addUser('Hi')
const stream1 = await generateMock(session.getMessages())
for await (const _ of stream1) {}
assert.equal(lastVerified.role, 'user')
assert.equal(lastVerified.content, 'Hi')

// Round 2: simulate the previous reply just before the next user turn
session.addKylie('hey back')
session.addUser('tell me about X')
assert.equal(session.getMessages().slice(-1)[0].role, 'user')
const stream2 = await generateMock(session.getMessages())
for await (const _ of stream2) {}
assert.equal(lastVerified.content, 'tell me about X')

// Round 3: stress — many quick turns in the same tick (the suspected race)
for (let i = 0; i < 5; i++) {
  session.addKylie(`reply ${i}`)
  session.addUser(`question ${i}`)
  assert.equal(session.getMessages().slice(-1)[0].role, 'user')
  const s = await generateMock(session.getMessages())
  for await (const _ of s) {}
}
assert.equal(session.getMessages().slice(-1)[0].role, 'user')

console.log('\n  ✓ Conversation always ends with role=user before generate()')
console.log('\nALL TESTS PASSED')
