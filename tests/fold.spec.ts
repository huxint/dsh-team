/**
 * Native inter-agent activity fold (`src/fold.ts`): verifies how `teamActivity`
 * derives recent inter-agent messages, delegations, and settlements from
 * `dsh 0.2.2-rc.5` native session events.
 *
 * @module dsh-team/tests/fold
 */

import { describe, expect, it } from 'vitest'
import { EMPTY_TEAM_ACTIVITY } from '../src/contract.ts'
import {
  applyTeamActivityEvent, emptyTeamActivityState, foldTeamActivity, teamActivityView,
} from '../src/fold.ts'
import { codeDispatchEvent, toolCallEvent, toolResultEvent, userMessageEvent } from './harness.ts'

const BOUND = 50

describe('foldTeamActivity', () => {
  it('starts empty for a log with no inter-agent events', () => {
    expect(foldTeamActivity([], BOUND)).toEqual(EMPTY_TEAM_ACTIVITY)
  })

  it('records native inbound agent-message, subagent-settled, and legacy team-message deliveries', () => {
    const events = [
      userMessageEvent(
        { kind: 'agent-message', senderSessionId: 'child-1' } as never,
        'Architecture review complete.',
        1000,
      ),
      userMessageEvent(
        { kind: 'subagent-settled', senderSessionId: 'child-1', summary: 'Atlas finished' } as never,
        '',
        2000,
      ),
      userMessageEvent(
        { kind: 'team-message', senderId: 'child-2', hop: 1 } as never,
        'Migrated endpoint.',
        3000,
      ),
    ]

    const view = foldTeamActivity(events, BOUND)
    expect(view.messages).toEqual([
      { messageId: expect.any(String), from: 'child-1', kind: 'message', text: 'Architecture review complete.', time: 1000 },
      { messageId: expect.any(String), from: 'child-1', kind: 'settled', text: 'Atlas finished', time: 2000 },
      { messageId: expect.any(String), from: 'child-2', kind: 'message', text: 'Migrated endpoint.', time: 3000 },
    ])
  })

  it('records outbound send_message, subagent, and subagent_fork tool calls on successful results', () => {
    const events = [
      toolCallEvent('c1', 'send_message', { agent: 'atlas', message: 'Please inspect the auth layer.' }, { time: 100 }),
      toolResultEvent('c1', { content: 'Queued for atlas.', time: 120 }),
      toolCallEvent('c2', 'subagent', { name: 'nova', description: 'Migrate session bindings.' }, { time: 200 }),
      toolResultEvent('c2', { meta: { name: 'nova' }, content: 'started subagent nova', time: 230 }),
      toolCallEvent('c3', 'subagent_fork', { prompt: 'Run regression checks.' }, { time: 300 }),
      toolResultEvent('c3', { content: 'started background subagent job orion', time: 350 }),
    ]

    const view = foldTeamActivity(events, BOUND)
    expect(view.messages).toEqual([
      { messageId: 'c1', to: 'atlas', kind: 'message', text: 'Please inspect the auth layer.', time: 120 },
      { messageId: 'c2', to: 'nova', kind: 'delegated', text: 'Migrate session bindings.', time: 230 },
      { messageId: 'c3', to: 'orion', kind: 'delegated', text: 'Run regression checks.', time: 350 },
    ])
  })

  it('ignores errored tool calls and unrelated tools', () => {
    const events = [
      toolCallEvent('c-err', 'send_message', { agent: 'atlas', message: 'broken' }),
      toolResultEvent('c-err', { error: { name: 'ToolError', code: 'NOT_FOUND' } }),
      toolCallEvent('c-bash', 'bash', { command: 'ls' }),
      toolResultEvent('c-bash', { content: 'ok' }),
      userMessageEvent({ kind: 'user' } as never, 'ordinary user message'),
    ]
    expect(foldTeamActivity(events, BOUND)).toEqual(EMPTY_TEAM_ACTIVITY)
  })

  it('folds PTC-mode code-dispatch records for send_message and subagent', () => {
    const events = [
      codeDispatchEvent('send_message', { agent: 'nova', message: 'Status check?' }, 'delivered', { time: 500 }),
      codeDispatchEvent('subagent', { name: 'vega', description: 'Sync docs.' }, 'started subagent vega', { time: 600 }),
      codeDispatchEvent('send_message', { agent: 'nova', message: 'failed' }, 'err', { isError: true }),
      codeDispatchEvent('bash', { command: 'pwd' }, '/tmp'),
    ]
    const view = foldTeamActivity(events, BOUND)
    expect(view.messages).toEqual([
      { messageId: expect.stringMatching(/^root-1:ptc:/u), to: 'nova', kind: 'message', text: 'Status check?', time: 500 },
      { messageId: expect.stringMatching(/^root-1:ptc:/u), to: 'vega', kind: 'delegated', text: 'Sync docs.', time: 600 },
    ])
  })

  it('enforces the FIFO maxRecentMessages bound', () => {
    const events = Array.from({ length: 5 }, (_, i) =>
      codeDispatchEvent('send_message', { agent: 'atlas', message: `msg-${i}` }, 'ok', { time: i + 1 }))
    const view = foldTeamActivity(events, 3)
    expect(view.messages.map(m => m.text)).toEqual(['msg-2', 'msg-3', 'msg-4'])
  })

  it('respects inheritedEventCount fork boundaries so forked transcripts skip parent traffic', () => {
    const events = [
      codeDispatchEvent('send_message', { agent: 'atlas', message: 'parent-msg-0' }, 'ok', { seq: 0, time: 1 }),
      codeDispatchEvent('send_message', { agent: 'atlas', message: 'parent-msg-1' }, 'ok', { seq: 1, time: 2 }),
      codeDispatchEvent('send_message', { agent: 'nova', message: 'child-msg-2' }, 'ok', { seq: 2, time: 3 }),
    ]
    const view = foldTeamActivity(events, BOUND, 2)
    expect(view.messages.map(m => m.text)).toEqual(['child-msg-2'])
  })

  it('preserves state and wire-view reference equality across non-owning and pending call events', () => {
    const initial = emptyTeamActivityState(0)
    const afterUser = applyTeamActivityEvent(initial, userMessageEvent({ kind: 'user' } as never, 'hi'), BOUND)
    expect(afterUser).toBe(initial)

    const afterCall = applyTeamActivityEvent(initial, toolCallEvent('c1', 'send_message', { agent: 'atlas', message: 'ping' }), BOUND)
    expect(afterCall).not.toBe(initial)
    // Internal pending entry does not alter the client wire view reference!
    expect(teamActivityView(afterCall)).toBe(teamActivityView(initial))

    const afterResult = applyTeamActivityEvent(afterCall, toolResultEvent('c1', { content: 'ok', time: 99 }), BOUND)
    expect(teamActivityView(afterResult).messages).toHaveLength(1)
    expect(teamActivityView(afterResult)).toBe(teamActivityView(afterResult))
  })
})
