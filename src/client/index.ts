/**
 * Client entry for `dsh-team`: drives the voxel world and live team presence
 * directly from DeepSeek Harness 0.2.2's native `subagentCatalog`,
 * `subagentTiming`, and `agentTeam` projections, enriched by the optional
 * `teamActivity` mailbox projection.
 *
 * @module dsh-team/client
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { ISessions, SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { TeamProjection } from '@deepseek-ai/dsh-agent-team/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SubagentAddress, SubagentCatalogEntry, SubagentTimingProjection } from '@deepseek-ai/dsh-subagent/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type {} from '../types.ts'
import type { TeamActivityView, TeamMemberView, TeamMessageView, TeamTaskView } from '../contract.ts'
import { TeamStage, type TeamInjected, type TeamPanelState } from './TeamStage.tsx'
import { ComposerAway } from './composer.tsx'
import { TeamPresence } from './TeamPresence.tsx'
import { en, NS, zh, type TeamKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Agent-team voxel world and presence copy. */
    team: TeamKey
  }
}

/** Required browser services: slots, sessions, locale, and UI workspace navigation. */
export const inject = ['slots', 'sessions', 'locale', 'uiWorkspace']

/** No session in view, or a standalone session with no team/subagents. */
const EMPTY: TeamPanelState = {
  teamEnabled: false,
  members: [],
  tasks: [],
  messages: [],
}

/** View-ring position: right after the built-in Chat and Trajectory tabs. */
const VIEW_ORDER = 20

/**
 * Chain position of the empty composer: tried after approval/question takeovers
 * so pending interactions remain answerable while the world tab is open.
 */
const COMPOSER_LAST = 100

/** Read one session's projection value from either explicit reads or summary hints. */
function readProjection<K extends 'agentTeam' | 'subagentCatalog' | 'subagentTiming' | 'teamActivity'>(
  list: SessionListState,
  id: SessionId,
  key: K,
): unknown {
  const snapshot = list.projectionsBySession[id]
  if (snapshot !== undefined && key in snapshot.values) return snapshot.values[key]
  return list.byId[id]?.projectionValues?.[key]
}

/** Resolve the direct creator of one session without mutating subscriptions. */
function findDirectParent(
  sessions: ISessions,
  list: SessionListState,
  held: TeamPanelState,
  id: SessionId,
): SessionId | undefined {
  const addressed = sessions.subagentAddress(id)?.parentSessionId
  if (addressed !== undefined) return addressed
  for (const [parentId, snapshot] of Object.entries(list.projectionsBySession)) {
    const entries = snapshot.values.subagentCatalog
    if (entries?.some(entry => entry.id === id)) return parentId as SessionId
  }
  const summary = list.byId[id]
  if (summary?.origin === 'subagent' && summary.parentId !== undefined) return summary.parentId
  const cached = held.members.find(member => member.memberId === id)
  return cached?.parentId as SessionId | undefined
}

/** Walk upward from `sessionId` to its subagent tree root, guarding against cycles. */
function findTreeRoot(
  sessions: ISessions,
  list: SessionListState,
  held: TeamPanelState,
  sessionId: SessionId,
): SessionId {
  let cursor = sessionId
  const visited = new Set<SessionId>([cursor])
  while (true) {
    const parent = findDirectParent(sessions, list, held, cursor)
    if (parent === undefined || visited.has(parent)) return cursor
    visited.add(parent)
    cursor = parent
  }
}

/** Local name of one catalog entry. */
function catalogLocalName(entry: SubagentCatalogEntry): string {
  return entry.mode === 'continuable' || entry.mode === 'external'
    ? entry.name ?? entry.id
    : entry.id
}

/** Elapsed active time from a child's `subagentTiming` projection. */
function timingDurationMs(timing: SubagentTimingProjection | undefined): number | undefined {
  if (timing === undefined) return undefined
  if (timing.active === undefined) return timing.settledMs
  return timing.settledMs + Math.max(0, timing.active.through - timing.active.since)
}

/** Collect every reachable descendant in pre-order from `rootId`. */
function collectTree(
  list: SessionListState,
  rootId: SessionId,
  onNeedRefresh: (id: SessionId) => void,
): readonly TeamMemberView[] {
  const members: TeamMemberView[] = []
  const visited = new Set<SessionId>([rootId])
  const visit = (parentId: SessionId, prefix: string, depth: number): void => {
    const entries = readProjection(list, parentId, 'subagentCatalog') as readonly SubagentCatalogEntry[] | undefined
    if (entries === undefined) {
      onNeedRefresh(parentId)
      return
    }
    for (const entry of entries) {
      if (visited.has(entry.id)) continue
      visited.add(entry.id)
      const localName = catalogLocalName(entry)
      const fullPath = prefix === '' ? localName : `${prefix}/${localName}`
      const timing = readProjection(list, entry.id, 'subagentTiming') as SubagentTimingProjection | undefined
      const completed = entry.mode !== 'external' && timing?.lastTurnCompleted === true
      const durationMs = timingDurationMs(timing)
      members.push({
        memberId: entry.id,
        name: localName,
        fullPath,
        ...(entry.label === undefined ? {} : { label: entry.label }),
        parentId,
        depth,
        mode: entry.mode,
        createdAt: entry.createdAt,
        ...(completed ? { completed: true } : {}),
        ...(durationMs === undefined ? {} : { durationMs }),
      })
      if (entry.mode !== 'external') {
        const summary = list.byId[entry.id]
        const snapshot = list.projectionsBySession[entry.id]
        if (summary?.formatStatus !== 'migration-required'
          && snapshot?.state !== 'migration-required'
          && snapshot?.state !== 'error') {
          if (snapshot === undefined || snapshot.state === 'idle') onNeedRefresh(entry.id)
          visit(entry.id, fullPath, depth + 1)
        }
      }
    }
  }
  visit(rootId, '', 1)
  return members
}

/** Whether the current tree warrants the voxel world tab and header presence. */
function present(state: TeamPanelState): boolean {
  return state.leaderId !== undefined
    && (state.teamEnabled || state.members.length > 0 || state.tasks.length > 0)
}

/** Shallow structural equality so idle list ticks never trigger world re-renders. */
function sameMembers(left: readonly TeamMemberView[], right: readonly TeamMemberView[]): boolean {
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i]!
    const b = right[i]!
    if (a.memberId !== b.memberId || a.name !== b.name || a.fullPath !== b.fullPath
      || a.label !== b.label || a.parentId !== b.parentId || a.depth !== b.depth
      || a.mode !== b.mode || a.completed !== b.completed || a.durationMs !== b.durationMs) return false
  }
  return true
}

function sameTasks(left: readonly TeamTaskView[], right: readonly TeamTaskView[]): boolean {
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i]!
    const b = right[i]!
    if (a.id !== b.id || a.revision !== b.revision || a.status !== b.status
      || a.ownerId !== b.ownerId || a.ownerName !== b.ownerName || a.ready !== b.ready
      || a.subject !== b.subject || a.writeScopeWarnings.length !== b.writeScopeWarnings.length) return false
  }
  return true
}

function sameMessages(left: readonly TeamMessageView[], right: readonly TeamMessageView[]): boolean {
  if (left === right) return true
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i]!
    const b = right[i]!
    if (a.messageId !== b.messageId || a.time !== b.time || a.kind !== b.kind
      || a.from !== b.from || a.to !== b.to || a.text !== b.text) return false
  }
  return true
}

/**
 * Register the locale dictionary, voxel world view tab, live presence utility,
 * and composer takeover seat over native dsh 0.2.2 projections.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-team: dictionaries')
  const t = ctx.locale.bind(NS)

  const sessions = ctx.sessions as unknown as ISessions
  const store = createSnapshotStore<TeamPanelState>(EMPTY)

  let followed: SessionId | undefined
  let active = true
  const requested = new Set<SessionId>()

  const requestProjections = (id: SessionId): void => {
    if (requested.has(id)) return
    const snapshot = sessions.list.getSnapshot().projectionsBySession[id]
    if (snapshot?.state === 'ready' || snapshot?.state === 'loading' || snapshot?.state === 'migration-required') return
    requested.add(id)
    void sessions.refreshProjections(id).then(() => { if (active) follow() }, () => {})
  }

  const follow = (): void => {
    const list = sessions.list.getSnapshot()
    const current = followed !== undefined && (list.byId[followed]?.retainedBy.mainView ?? 0) > 0
      ? followed
      : Object.values(list.byId).find(row => (row.retainedBy.mainView ?? 0) > 0)?.id
    if (followed !== current) requested.clear()
    followed = current
    if (current === undefined) {
      if (store.getSnapshot() !== EMPTY) store.set(EMPTY)
      return
    }
    const held = store.getSnapshot()
    const rootId = findTreeRoot(sessions, list, held, current)
    requestProjections(rootId)
    if (current !== rootId) requestProjections(current)

    const rootSnapshot = list.projectionsBySession[rootId]
    const agentTeam = readProjection(list, rootId, 'agentTeam') as TeamProjection | undefined
    const activity = readProjection(list, rootId, 'teamActivity') as TeamActivityView | undefined
    const members = collectTree(list, rootId, requestProjections)
    const tasks: readonly TeamTaskView[] = (agentTeam?.tasks ?? [])
      .filter((task): task is typeof task & { status: TeamTaskView['status'] } => task.status !== 'deleted')
      .map(task => ({
        id: task.id,
        revision: task.revision,
        subject: task.subject,
        description: task.description,
        status: task.status,
        ...(task.ownerId === undefined ? {} : { ownerId: task.ownerId }),
        ...(task.ownerName === undefined ? {} : { ownerName: task.ownerName }),
        blockedBy: task.blockedBy,
        writeScopes: task.writeScopes,
        ready: task.ready,
        writeScopeWarnings: task.writeScopeWarnings,
      }))
    const messages = activity?.messages ?? []
    const teamEnabled = agentTeam?.enabled === true
    const teamFailure = agentTeam?.failure

    // While the root's projections are still loading after navigating into a
    // descendant, retain the previous roster so the tab doesn't flicker away.
    if (rootId === held.leaderId && rootSnapshot?.state !== 'ready'
      && !teamEnabled && members.length === 0 && tasks.length === 0 && present(held)) {
      if (held.currentId !== current) store.set({ ...held, currentId: current })
      return
    }

    const next: TeamPanelState = {
      leaderId: rootId,
      currentId: current,
      teamEnabled,
      members,
      tasks,
      messages,
      ...(teamFailure === undefined ? {} : { teamFailure }),
    }
    if (!present(next)) {
      if (held !== EMPTY) store.set(EMPTY)
      return
    }
    if (held.leaderId === next.leaderId
      && held.currentId === next.currentId
      && held.teamEnabled === next.teamEnabled
      && held.teamFailure === next.teamFailure
      && sameMembers(held.members, next.members)
      && sameTasks(held.tasks, next.tasks)
      && sameMessages(held.messages, next.messages)) return
    store.set(next)
  }

  const disposeList = sessions.list.subscribe(follow)
  follow()
  ctx.effect(() => () => {
    active = false
    disposeList()
    requested.clear()
    store.set(EMPTY)
  }, 'dsh-team: session follower')

  /** Navigate to a local subagent using its exact direct-parent address. */
  const openMember = (leaderId: string, memberId: string): void => {
    const member = store.getSnapshot().members.find(row => row.memberId === memberId)
    if (member?.mode === 'external') return
    const parentSessionId = (member?.parentId ?? leaderId) as SessionId
    const mode = member?.mode === 'one-shot' ? 'one-shot' : member?.mode === 'unknown' ? 'unknown' : 'continuable'
    const address: SubagentAddress = sessions.subagentAddress(memberId as SessionId)
      ?? { parentSessionId, childSessionId: memberId as SessionId, mode }
    ctx.uiWorkspace.openSession(address)
  }

  const worlds = createSnapshotStore<number>(0)

  const holdComposer = (): (() => void) => {
    worlds.set(worlds.getSnapshot() + 1)
    let held = true
    return () => {
      if (!held) return
      held = false
      worlds.set(Math.max(0, worlds.getSnapshot() - 1))
    }
  }

  const injectFace = (): TeamInjected & { readonly hooks: { readonly team: typeof store } } => ({
    hooks: { team: store },
    openMember,
    openLeader: (leaderId: string) => { ctx.uiWorkspace.openSession(leaderId as SessionId) },
    holdComposer,
  })

  ctx.slots.inject('conversation.session.header.utilities', () => {
    let disposePresence: (() => void) | null = null
    const sync = (): void => {
      const wanted = present(store.getSnapshot()) && worlds.getSnapshot() === 0
      if (wanted === (disposePresence !== null)) return
      disposePresence?.()
      disposePresence = wanted ? ctx.slots.register({
        name: 'conversation.session.header.utilities',
        id: 'team-presence',
        order: VIEW_ORDER,
        locale: NS,
        inject: injectFace,
      }, TeamPresence) : null
    }
    sync()
    const disposeTeam = store.subscribe(sync)
    const disposeWorlds = worlds.subscribe(sync)
    return () => {
      disposeTeam()
      disposeWorlds()
      disposePresence?.()
    }
  })

  ctx.slots.inject('conversation.composer', () => {
    let disposeSeat: (() => void) | null = null
    const sync = (): void => {
      const wanted = worlds.getSnapshot() > 0
      if (wanted === (disposeSeat !== null)) return
      if (!wanted) {
        disposeSeat?.()
        disposeSeat = null
        return
      }
      disposeSeat = ctx.slots.register({
        name: 'conversation.composer',
        priority: COMPOSER_LAST,
        select: () => ({}),
      }, ComposerAway)
    }
    sync()
    const disposeStore = worlds.subscribe(sync)
    return () => {
      disposeStore()
      disposeSeat?.()
      disposeSeat = null
    }
  })

  ctx.slots.inject('conversation.view', () => {
    let disposeTab: (() => void) | null = null
    const sync = (): void => {
      const wanted = present(store.getSnapshot())
      if (wanted === (disposeTab !== null)) return
      if (!wanted) {
        disposeTab?.()
        disposeTab = null
        return
      }
      disposeTab = ctx.slots.register({
        name: 'conversation.view',
        id: 'agent-team',
        order: VIEW_ORDER,
        locale: NS,
        label: () => t('view.title'),
        inject: injectFace,
      }, TeamStage)
    }
    sync()
    const disposeStore = store.subscribe(sync)
    return () => {
      disposeStore()
      disposeTab?.()
      disposeTab = null
    }
  })
}

export type { TeamPanelState }
