/**
 * Durable read-only activity fold over native DeepSeek Harness 0.2.2 session
 * events. Extracts inter-agent traffic (`send_message`, `subagent`,
 * `subagent_fork`, `agent-message`, `subagent-settled`, and historical
 * `team-message`) without inventing any session event type or duplicating any
 * built-in tool.
 *
 * @module dsh-team/fold
 */

import type { SessionEvent } from '@deepseek-ai/dsh-session'
import {
  EMPTY_TEAM_ACTIVITY,
  type TeamActivityView,
  type TeamMessageKind,
  type TeamMessageView,
} from './contract.ts'

/** In-flight outbound tool call waiting for its matching `tool/result`. */
export interface PendingActivityCall {
  readonly kind: 'message' | 'delegated'
  readonly to: string
  readonly text: string
}

/** Checkpoint-safe fold state for the `teamActivity` projection unit. */
export interface TeamActivityState {
  /** Fork-inherited prefix length excluded from this session's own activity. */
  readonly inheritedEventCount: number
  /** Bounded chronological feed of inter-agent activity. */
  readonly messages: readonly TeamMessageView[]
  /** Unsettled outbound calls awaiting `tool/result`; never pushed to clients. */
  readonly pending: Readonly<Record<string, PendingActivityCall>>
}

const MAX_PENDING_CALLS = 64
const AGENT_MESSAGE_PREFIX = /^Agent\s+.+?\s+sent a message:\s*$/u
const STARTED_SUBAGENT_PATTERN = /^started (?:background subagent job|subagent) (\S+)$/u

type JsonRecord = Record<string, unknown>

function asRecord(value: unknown): JsonRecord | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as JsonRecord
    : undefined
}

function asText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

function parseJsonObject(raw: unknown): JsonRecord | undefined {
  if (typeof raw !== 'string') return asRecord(raw)
  try {
    return asRecord(JSON.parse(raw))
  } catch {
    return undefined
  }
}

/** Extract readable text from a message or tool-result content array. */
function extractText(content: unknown, skipAgentPrefix = false): string {
  if (!Array.isArray(content)) return ''
  const parts: string[] = []
  for (const block of content) {
    const record = asRecord(block)
    if (record?.['type'] !== 'text') continue
    const raw = typeof record['text'] === 'string' ? record['text'] : ''
    if (skipAgentPrefix && parts.length === 0 && AGENT_MESSAGE_PREFIX.test(raw)) continue
    const trimmed = raw.trim()
    if (trimmed.length > 0) parts.push(trimmed)
  }
  return parts.join('\n')
}

/** Resolve the actual subagent name reported by a settled delegation result. */
function startedSubagentName(meta: unknown, content: unknown): string | undefined {
  const record = asRecord(meta)
  const fromMeta = asText(record?.['name'])
  if (fromMeta !== undefined) return fromMeta
  const text = extractText(content)
  const match = STARTED_SUBAGENT_PATTERN.exec(text)
  return match?.[1]
}

function appendMessage(
  messages: readonly TeamMessageView[],
  row: TeamMessageView,
  bound: number,
): readonly TeamMessageView[] {
  const next = [...messages, row]
  return next.length > bound ? next.slice(next.length - bound) : next
}

function withPending(
  pending: Readonly<Record<string, PendingActivityCall>>,
  callId: string,
  entry: PendingActivityCall,
): Readonly<Record<string, PendingActivityCall>> {
  const keys = Object.keys(pending)
  const next: Record<string, PendingActivityCall> = {}
  const start = keys.length >= MAX_PENDING_CALLS ? keys.length - MAX_PENDING_CALLS + 1 : 0
  for (let index = start; index < keys.length; index += 1) {
    const key = keys[index]!
    next[key] = pending[key]!
  }
  next[callId] = entry
  return next
}

function withoutPending(
  pending: Readonly<Record<string, PendingActivityCall>>,
  callId: string,
): Readonly<Record<string, PendingActivityCall>> {
  if (!(callId in pending)) return pending
  const next: Record<string, PendingActivityCall> = {}
  for (const [key, value] of Object.entries(pending)) {
    if (key !== callId) next[key] = value
  }
  return next
}

/** Build a PendingActivityCall from a native `send_message`, `subagent`, or `subagent_fork` invocation. */
function readOutboundCall(name: unknown, rawArgs: unknown): PendingActivityCall | undefined {
  if (name === 'send_message') {
    const args = parseJsonObject(rawArgs)
    if (args === undefined) return undefined
    const to = asText(args['agent']) ?? asText(args['agent_id'])
    const text = asText(args['message'])
    if (to === undefined || text === undefined) return undefined
    return { kind: 'message', to, text }
  }
  if (name === 'subagent' || name === 'subagent_fork') {
    const args = parseJsonObject(rawArgs)
    if (args === undefined) return undefined
    const to = asText(args['name']) ?? ''
    const text = asText(args['description']) ?? asText(args['prompt'])
    if (text === undefined) return undefined
    return { kind: 'delegated', to, text }
  }
  return undefined
}

/** Parse one inbound `user/message` source emitted by native subagent orchestration. */
function readInboundSource(source: unknown): {
  readonly from: string
  readonly kind: TeamMessageKind
  readonly summary?: string
} | undefined {
  const record = asRecord(source)
  if (record === undefined) return undefined
  const kind = record['kind']
  if (kind === 'agent-message') {
    const from = asText(record['senderSessionId'])
    return from === undefined ? undefined : { from, kind: 'message' }
  }
  if (kind === 'subagent-settled') {
    const from = asText(record['senderSessionId'])
    if (from === undefined) return undefined
    const summary = asText(record['summary'])
    return { from, kind: 'settled', ...(summary === undefined ? {} : { summary }) }
  }
  if (kind === 'team-message') {
    const from = asText(record['senderId']) ?? asText(record['senderSessionId'])
    return from === undefined ? undefined : { from, kind: 'message' }
  }
  return undefined
}

/** Construct the initial empty fold state for one session. */
export function emptyTeamActivityState(inheritedEventCount = 0): TeamActivityState {
  return {
    inheritedEventCount,
    messages: EMPTY_TEAM_ACTIVITY.messages,
    pending: {},
  }
}

/**
 * Fold one committed session event into {@link TeamActivityState}.
 * Returns the exact input reference when the event does not affect team activity.
 * @param state - state covering all prior events.
 * @param event - next committed session event.
 * @param bound - mailbox feed ceiling.
 * @returns updated state, or `state` unchanged.
 */
export function applyTeamActivityEvent(
  state: TeamActivityState,
  event: SessionEvent,
  bound: number,
): TeamActivityState {
  if (event.seq < state.inheritedEventCount) return state

  if (event.type === 'user/message') {
    const inbound = readInboundSource(event.data.source)
    if (inbound === undefined) return state
    const text = inbound.kind === 'settled'
      ? inbound.summary ?? extractText(event.data.content)
      : extractText(event.data.content, true)
    if (text.length === 0) return state
    return {
      ...state,
      messages: appendMessage(state.messages, {
        messageId: event.data.id,
        from: inbound.from,
        kind: inbound.kind,
        text,
        time: event.time,
      }, bound),
    }
  }

  if (event.type === 'tool/call') {
    const outbound = readOutboundCall(event.data.name, event.data.arguments)
    if (outbound === undefined) return state
    return {
      ...state,
      pending: withPending(state.pending, event.data.callId, outbound),
    }
  }

  if (event.type === 'tool/result') {
    const blocks = Array.isArray(event.data.message?.content) ? event.data.message.content : []
    const toolResult = blocks.find(block => asRecord(block)?.['type'] === 'tool_result') as JsonRecord | undefined
    const callId = asText(toolResult?.['callId'])
    if (callId === undefined) return state
    const pending = state.pending[callId]
    if (pending === undefined) return state
    const nextPending = withoutPending(state.pending, callId)
    if (event.data.error !== undefined || toolResult?.['isError'] === true) {
      return { ...state, pending: nextPending }
    }
    const to = pending.kind === 'delegated'
      ? startedSubagentName(event.data.meta, toolResult?.['content']) ?? pending.to
      : pending.to
    if (to.length === 0) return { ...state, pending: nextPending }
    return {
      ...state,
      pending: nextPending,
      messages: appendMessage(state.messages, {
        messageId: callId,
        to,
        kind: pending.kind,
        text: pending.text,
        time: event.time,
      }, bound),
    }
  }

  const rawEvent = event as { readonly type: string; readonly time: number; readonly data?: unknown }
  if (rawEvent.type === 'tool/ptc-dispatch') {
    const data = asRecord(rawEvent.data)
    if (data === undefined || data['isError'] !== false) return state
    const outbound = readOutboundCall(data['name'], data['arguments'])
    if (outbound === undefined) return state
    const messageId = asText(data['subCallId'])
    if (messageId === undefined) return state
    const to = outbound.kind === 'delegated'
      ? startedSubagentName(undefined, data['content']) ?? outbound.to
      : outbound.to
    if (to.length === 0) return state
    return {
      ...state,
      messages: appendMessage(state.messages, {
        messageId,
        to,
        kind: outbound.kind,
        text: outbound.text,
        time: rawEvent.time,
      }, bound),
    }
  }

  return state
}

const cachedViews = new WeakMap<readonly TeamMessageView[], TeamActivityView>()

/**
 * Project host fold state into its client wire view, preserving reference
 * equality across internal `pending` transitions.
 * @param state - current host fold state.
 * @returns client-visible activity view.
 */
export function teamActivityView(state: TeamActivityState): TeamActivityView {
  if (state.messages.length === 0) return EMPTY_TEAM_ACTIVITY
  let view = cachedViews.get(state.messages)
  if (view === undefined) {
    view = { messages: state.messages }
    cachedViews.set(state.messages, view)
  }
  return view
}

/**
 * Fold an entire session log into its client-visible {@link TeamActivityView}.
 * @param events - session events in sequence order.
 * @param bound - mailbox feed ceiling.
 * @param inheritedEventCount - fork-inherited prefix length to skip.
 * @returns folded activity view.
 */
export function foldTeamActivity(
  events: readonly SessionEvent[],
  bound: number,
  inheritedEventCount = 0,
): TeamActivityView {
  let state = emptyTeamActivityState(inheritedEventCount)
  for (const event of events) state = applyTeamActivityEvent(state, event, bound)
  return teamActivityView(state)
}
