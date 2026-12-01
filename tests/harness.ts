/**
 * Narrow test doubles for the `dsh 0.2.2-rc.5` seams `dsh-team` consumes.
 *
 * @module dsh-team/tests/harness
 */

import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import type { ContentBlock, MessageSource, UserMessage } from '@deepseek-ai/dsh-llm'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { SessionEvent, SessionHeader, SessionId as SessionIdType } from '@deepseek-ai/dsh-session'

/** A minimal live-agent double: identity, header lineage, log, and steer inbox. */
export interface FakeAgent {
  readonly id: SessionIdType
  status: 'idle' | 'running'
  readonly session: {
    header: Record<string, unknown>
    events: SessionEvent[]
    snapshotEvents(): readonly SessionEvent[]
  }
  readonly ctx: Context
  readonly steered: UserMessage[]
  steer(message: UserMessage): void
  readonly agent: Agent
}

export function fakeAgent(id: string, options: {
  readonly parent?: string
  readonly status?: 'idle' | 'running'
  readonly events?: SessionEvent[]
} = {}): FakeAgent {
  const self: FakeAgent = {
    id: SessionId(id),
    status: options.status ?? 'idle',
    session: {
      header: options.parent === undefined
        ? { origin: 'user', isSeeded: false }
        : { origin: 'subagent', parentSession: SessionId(options.parent), isSeeded: false },
      events: options.events ?? [],
      snapshotEvents() { return this.events },
    },
    ctx: new Context(),
    steered: [],
    steer(message) {
      this.steered.push(message)
    },
    get agent(): Agent {
      return self as unknown as Agent
    },
  }
  self.ctx.provide('agent', self.agent)
  return self
}

/** The `ctx.commands` double: keeps every registered definition with exact disposers. */
export class FakeCommands {
  readonly registered: CommandDefinition[] = []

  register(definition: CommandDefinition): () => void {
    this.registered.push(definition)
    return () => {
      const index = this.registered.indexOf(definition)
      if (index >= 0) this.registered.splice(index, 1)
    }
  }
}

/** The `ctx.agentTeams` double matching native `@deepseek-ai/dsh-agent-team`. */
export class FakeAgentTeams {
  readonly enabled = new Set<string>()
  readonly calls: Array<{ readonly agentId: string; readonly enabled: boolean }> = []
  failSetEnabled: Error | undefined

  isEnabled(agent: Agent): boolean {
    return this.enabled.has(agent.id)
  }

  async setEnabled(agent: Agent, next: boolean): Promise<boolean> {
    this.calls.push({ agentId: agent.id, enabled: next })
    if (this.failSetEnabled !== undefined) throw this.failSetEnabled
    if (next) this.enabled.add(agent.id)
    else this.enabled.delete(agent.id)
    return await Promise.resolve(next)
  }
}

let seq = 0

/** Reset synthetic sequence numbers for tests that assert exact fork boundaries. */
export function resetSeq(start = 0): void {
  seq = start
}

/** Build one `tool/call` event for a native subagent/message tool invocation. */
export function toolCallEvent(
  callId: string,
  name: string,
  args: Record<string, unknown>,
  options: { readonly time?: number; readonly seq?: number } = {},
): SessionEvent {
  const n = options.seq ?? ++seq
  return {
    type: 'tool/call',
    seq: n,
    time: options.time ?? 1_700_000_000_000 + n,
    data: {
      turn: 1,
      step: 1,
      callId,
      name,
      arguments: args,
    },
  } as unknown as SessionEvent
}

/** Build one `tool/result` event carrying callId, content, meta, and optional error. */
export function toolResultEvent(
  callId: string,
  options: {
    readonly content?: string | readonly ContentBlock[]
    readonly meta?: unknown
    readonly error?: { name: string; code: string }
    readonly time?: number
    readonly seq?: number
  } = {},
): SessionEvent {
  const n = options.seq ?? ++seq
  const blocks: readonly ContentBlock[] = options.content === undefined
    ? []
    : typeof options.content === 'string'
      ? [{ type: 'text', text: options.content }]
      : options.content
  return {
    type: 'tool/result',
    seq: n,
    time: options.time ?? 1_700_000_000_000 + n,
    data: {
      turn: 1,
      step: 1,
      message: { id: `r${n}`, role: 'user', content: [{ type: 'tool_result', callId, content: blocks }] },
      ...(options.error !== undefined ? { error: options.error } : {}),
      ...(options.meta !== undefined ? { meta: options.meta } : {}),
    },
  } as unknown as SessionEvent
}

/** Build one `user/message` event with an arbitrary durable `MessageSource`. */
export function userMessageEvent(source: MessageSource, text: string, time?: number, explicitSeq?: number): SessionEvent {
  const n = explicitSeq ?? ++seq
  const message = createUserMessage({ content: [{ type: 'text', text }], source })
  return {
    type: 'user/message',
    seq: n,
    time: time ?? 1_700_000_000_000 + n,
    data: message,
  } as unknown as SessionEvent
}

/** Build one `tool/ptc-dispatch` event (PTC-mode nested tool call record). */
export function codeDispatchEvent(
  name: string,
  args: Record<string, unknown>,
  content: string | readonly ContentBlock[],
  options: {
    readonly isError?: boolean
    readonly time?: number
    readonly seq?: number
  } = {},
): SessionEvent {
  const n = options.seq ?? ++seq
  return {
    type: 'tool/ptc-dispatch',
    seq: n,
    time: options.time ?? 1_700_000_000_000 + n,
    data: {
      rootCallId: 'root-1',
      parentCallId: 'root-1',
      subCallId: `root-1:ptc:${n}`,
      name,
      arguments: args,
      isError: options.isError === true,
      content: typeof content === 'string' ? (content === '' ? [] : [{ type: 'text', text: content }]) : content,
    },
  } as unknown as SessionEvent
}

/** Minimal session header handed to a projection unit's `init`. */
export function testHeader(id = 'session-1', extra: Record<string, unknown> = {}): SessionHeader {
  return { version: 4, id: SessionId(id), createdAt: 1_700_000_000_000, isSeeded: false, ...extra } as SessionHeader
}
