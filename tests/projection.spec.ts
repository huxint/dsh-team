/**
 * The `teamActivity` projection unit: registration key, version, summary flag,
 * fork boundary initialization, wire view caching, and schema validation.
 *
 * @module dsh-team/tests/projection
 */

import { SessionLogOffset } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import { EMPTY_TEAM_ACTIVITY } from '../src/contract.ts'
import { teamActivityProjection } from '../src/projection.ts'
import { codeDispatchEvent, testHeader, toolCallEvent, toolResultEvent, userMessageEvent } from './harness.ts'

const unit = teamActivityProjection(3)

describe('teamActivityProjection', () => {
  it('registers under teamActivity with summary disabled and empty initial wire view', () => {
    expect(unit.key).toBe('teamActivity')
    expect(unit.stateVersion).toBe(1)
    expect(unit.wire.summary).toBe(false)
    const initial = unit.init(testHeader(), SessionLogOffset(0))
    expect(unit.wire.view(initial)).toBe(EMPTY_TEAM_ACTIVITY)
  })

  it('keeps wire view reference equality on pending tool calls and publishes on result', () => {
    const init = unit.init(testHeader(), SessionLogOffset(0))
    const pending = unit.apply(init, toolCallEvent('c1', 'send_message', { agent: 'atlas', message: 'check' }))
    expect(unit.wire.view(pending)).toBe(EMPTY_TEAM_ACTIVITY)

    const settled = unit.apply(pending, toolResultEvent('c1', { content: 'ok', time: 123 }))
    const view = unit.wire.view(settled)
    expect(view.messages).toEqual([
      { messageId: 'c1', to: 'atlas', kind: 'message', text: 'check', time: 123 },
    ])
    expect(unit.stateSchema.parse(settled)).toEqual(settled)
  })

  it('respects inheritedEventCount from forked session init offsets', () => {
    const init = unit.init(testHeader('fork-1'), SessionLogOffset(1))
    const first = unit.apply(init, codeDispatchEvent('send_message', { agent: 'a', message: 'inherited' }, 'ok', { seq: 0, time: 1 }))
    expect(unit.wire.view(first)).toBe(EMPTY_TEAM_ACTIVITY)

    const second = unit.apply(first, codeDispatchEvent('send_message', { agent: 'b', message: 'fresh' }, 'ok', { seq: 1, time: 2 }))
    expect(unit.wire.view(second).messages.map(m => m.text)).toEqual(['fresh'])
  })

  it('enforces the configured message bound and validates all message kinds', () => {
    let state = unit.init(testHeader(), SessionLogOffset(0))
    state = unit.apply(state, codeDispatchEvent('subagent', { name: 'atlas', description: 'start' }, 'started subagent atlas', { time: 1 }))
    state = unit.apply(state, codeDispatchEvent('send_message', { agent: 'atlas', message: 'm1' }, 'ok', { time: 2 }))
    state = unit.apply(state, userMessageEvent({ kind: 'agent-message', senderSessionId: 'child-1' } as never, 'm2', 3))
    state = unit.apply(state, userMessageEvent({ kind: 'subagent-settled', senderSessionId: 'child-1', summary: 'done' } as never, '', 4))

    const view = unit.wire.view(state)
    expect(view.messages.map(m => m.kind)).toEqual(['message', 'message', 'settled'])
    expect(unit.stateSchema.parse(state)).toEqual(state)
  })

  it('rejects malformed cached projection states', () => {
    expect(() => unit.stateSchema.parse({ messages: [{ messageId: 123 }] })).toThrow()
  })
})
