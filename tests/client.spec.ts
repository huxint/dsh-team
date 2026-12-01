/**
 * Client entry (`src/client/index.ts`): native `agentTeam`, `subagentCatalog`,
 * `subagentTiming`, and `teamActivity` projection aggregation, recursive tree
 * discovery, direct-parent navigation, external-member guards, and slot lifecycles.
 *
 * @module dsh-team/tests/client
 */

import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { TeamProjection } from '@deepseek-ai/dsh-agent-team/client'
import type { SubagentCatalogEntry, SubagentTimingProjection } from '@deepseek-ai/dsh-subagent/client'
import { beforeEach, describe, expect, it } from 'vitest'
import type { TeamActivityView } from '../src/contract.ts'
import { apply, type TeamPanelState } from '../src/client/index.ts'

class Observable<T> {
  private readonly listeners = new Set<() => void>()
  constructor(private value: T) {}
  getSnapshot(): T { return this.value }
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }
  set(next: T): void {
    this.value = next
    for (const fn of [...this.listeners]) fn()
  }
  get watchers(): number { return this.listeners.size }
}

interface SessionProjections {
  readonly agentTeam?: TeamProjection
  readonly subagentCatalog?: readonly SubagentCatalogEntry[]
  readonly subagentTiming?: SubagentTimingProjection
  readonly teamActivity?: TeamActivityView
}

class FakeSessions {
  readonly list = new Observable<SessionListState>({ ids: [], byId: {}, phase: 'ready', projectionsBySession: {} })
  readonly opened: string[] = []
  readonly openedSubagents: Array<{ parentSessionId: string; childSessionId: string; mode: string }> = []
  readonly refreshed: string[] = []
  readonly addresses = new Map<string, { parentSessionId: string; childSessionId: string; mode: string }>()

  publish(id: string, values: SessionProjections | undefined, state: 'ready' | 'loading' | 'idle' = 'ready'): void {
    const snapshot = this.list.getSnapshot()
    this.list.set({
      ...snapshot,
      projectionsBySession: {
        ...snapshot.projectionsBySession,
        [id]: { values: values ?? {}, state, error: null },
      },
    })
  }

  select(id: string | undefined): void {
    const snapshot = this.list.getSnapshot()
    const ids = new Set([...Object.keys(snapshot.byId), ...(id === undefined ? [] : [id])])
    const byId = Object.fromEntries([...ids].map(key => [key, {
      id: key,
      retainedBy: key === id ? { mainView: 1 } : {},
      displayTitle: key,
      running: false,
      blank: false,
      updatedAt: 0,
    }])) as SessionListState['byId']
    this.list.set({ ...snapshot, byId })
  }

  openSession(target: string | { parentSessionId: string; childSessionId: string; mode: string }): void {
    if (typeof target === 'string') this.opened.push(target)
    else this.openedSubagents.push(target)
  }

  subagentAddress(id: string) { return this.addresses.get(id) }
  async refreshProjections(id: string): Promise<void> { this.refreshed.push(id) }
}

interface Injected {
  readonly hooks: { readonly team: { getSnapshot(): TeamPanelState } }
  readonly openMember: (leaderId: string, memberId: string) => void
  readonly openLeader: (leaderId: string) => void
  readonly holdComposer: () => () => void
}

interface Tab {
  readonly id: string
  readonly order: number
  readonly label: () => string
  readonly face: Injected
}

interface Seat {
  readonly priority: number
  readonly select: () => unknown
}

let sessions: FakeSessions
let tabs: Tab[]
let seats: Seat[]
let utilities: Tab[]
let toolViews: string[]
let teardown: () => void

function mount(): void {
  sessions = new FakeSessions()
  tabs = []
  seats = []
  utilities = []
  toolViews = []
  const disposers: Array<() => void> = []
  const ctx = {
    effect: (run: () => unknown) => {
      const disposer = run()
      if (typeof disposer === 'function') disposers.push(disposer as () => void)
    },
    locale: { register: () => () => {}, bind: () => (key: string) => key },
    sessions,
    uiWorkspace: sessions,
    slots: {
      inject: (_name: string, install: () => (() => void) | Array<() => void>) => {
        const effect = install()
        const dispose = typeof effect === 'function' ? effect : () => { for (const release of [...effect].reverse()) release() }
        disposers.push(dispose)
        return dispose
      },
      register: (spec: {
        name: string
        id?: string
        key?: string
        order?: number
        priority?: number
        label?: () => string
        select?: () => unknown
        inject?: () => Injected
      }) => {
        if (spec.name === 'tool.call.toolview') {
          toolViews.push(spec.key ?? '')
          return () => {}
        }
        if (spec.name === 'conversation.composer') {
          const seat: Seat = { priority: spec.priority ?? 0, select: spec.select ?? (() => null) }
          seats.push(seat)
          return () => { const at = seats.indexOf(seat); if (at >= 0) seats.splice(at, 1) }
        }
        const tab: Tab = {
          id: spec.id ?? '',
          order: spec.order ?? 0,
          label: spec.label ?? (() => ''),
          face: spec.inject?.() as Injected,
        }
        const entries = spec.name === 'conversation.session.header.utilities' ? utilities : tabs
        entries.push(tab)
        return () => { const at = entries.indexOf(tab); if (at >= 0) entries.splice(at, 1) }
      },
    },
  } as unknown as ClientContext

  apply(ctx)
  teardown = () => { for (const dispose of disposers.reverse()) dispose() }
}

function tab(): Tab {
  expect(tabs).toHaveLength(1)
  return tabs[0]!
}

function panel(): TeamPanelState {
  return tab().face.hooks.team.getSnapshot()
}

const atlasEntry: SubagentCatalogEntry = {
  id: 'child-1' as never,
  name: 'Atlas',
  label: 'Architecture',
  mode: 'continuable',
  createdAt: 100,
}

const novaEntry: SubagentCatalogEntry = {
  id: 'child-2' as never,
  label: 'Migration',
  mode: 'one-shot',
  createdAt: 200,
}

const externalEntry: SubagentCatalogEntry = {
  id: 'ext-1' as never,
  name: 'Runner',
  label: 'External job',
  mode: 'external',
  createdAt: 300,
}

const teamOn: TeamProjection = {
  enabled: true,
  tasks: [{
    id: '1' as never,
    revision: 1,
    subject: 'Migrate SDK',
    description: 'Upgrade to 0.2.2-rc.5',
    status: 'in_progress',
    ownerId: 'child-1' as never,
    ownerName: 'Atlas',
    blockedBy: [],
    writeScopes: ['src/client/**'],
    ready: true,
    writeScopeWarnings: [],
  }],
}

function seedTeam(): void {
  sessions.publish('leader-1', {
    agentTeam: teamOn,
    subagentCatalog: [atlasEntry],
    teamActivity: { messages: [{ messageId: 'm1', to: 'child-1', kind: 'message', text: 'start', time: 50 }] },
  })
  sessions.publish('child-1', {
    subagentCatalog: [],
    subagentTiming: { settledMs: 12_000, lastTurnCompleted: true },
  })
  sessions.select('leader-1')
}

beforeEach(() => { mount() })

describe('native projection aggregation', () => {
  it('contributes no view tab or toolview overrides while no session has a team or subagents', () => {
    expect(tabs).toEqual([])
    expect(utilities).toEqual([])
    expect(toolViews).toEqual([])
  })

  it('assembles root agentTeam tasks, recursive subagent tree, timing, and teamActivity messages', () => {
    sessions.publish('leader-1', {
      agentTeam: teamOn,
      subagentCatalog: [atlasEntry, externalEntry],
      teamActivity: { messages: [{ messageId: 'm1', to: 'child-1', kind: 'delegated', text: 'check', time: 10 }] },
    })
    sessions.publish('child-1', {
      subagentCatalog: [novaEntry],
      subagentTiming: { settledMs: 4000, lastTurnCompleted: true },
    })
    sessions.publish('child-2', {
      subagentCatalog: [],
      subagentTiming: { settledMs: 1500, active: { since: 1000, through: 3500 }, lastTurnCompleted: false },
    })
    sessions.select('leader-1')

    const state = panel()
    expect(state.leaderId).toBe('leader-1')
    expect(state.teamEnabled).toBe(true)
    expect(state.tasks).toHaveLength(1)
    expect(state.messages).toHaveLength(1)
    expect(state.members).toEqual([
      {
        memberId: 'child-1',
        name: 'Atlas',
        fullPath: 'Atlas',
        label: 'Architecture',
        parentId: 'leader-1',
        depth: 1,
        mode: 'continuable',
        createdAt: 100,
        completed: true,
        durationMs: 4000,
      },
      {
        memberId: 'child-2',
        name: 'child-2',
        fullPath: 'Atlas/child-2',
        label: 'Migration',
        parentId: 'child-1',
        depth: 2,
        mode: 'one-shot',
        createdAt: 200,
        durationMs: 4000,
      },
      {
        memberId: 'ext-1',
        name: 'Runner',
        fullPath: 'Runner',
        label: 'External job',
        parentId: 'leader-1',
        depth: 1,
        mode: 'external',
        createdAt: 300,
      },
    ])
    // Does not refresh projections for external entries
    expect(sessions.refreshed).not.toContain('ext-1')
  })

  it('walks upward to the tree root when opening a nested child directly', () => {
    sessions.addresses.set('child-1', { parentSessionId: 'leader-1', childSessionId: 'child-1', mode: 'continuable' })
    sessions.addresses.set('child-2', { parentSessionId: 'child-1', childSessionId: 'child-2', mode: 'one-shot' })
    sessions.select('child-2')
    expect(sessions.refreshed).toContain('leader-1')

    sessions.publish('leader-1', { agentTeam: teamOn, subagentCatalog: [atlasEntry] })
    sessions.publish('child-1', { subagentCatalog: [novaEntry] })
    sessions.publish('child-2', { subagentCatalog: [] })
    expect(panel()).toMatchObject({ leaderId: 'leader-1', currentId: 'child-2' })
    expect(panel().members.map(m => m.memberId)).toEqual(['child-1', 'child-2'])
  })

  it('filters deleted native tasks and clears when navigating to an unrelated session', () => {
    sessions.publish('leader-1', {
      agentTeam: {
        enabled: true,
        tasks: [
          ...teamOn.tasks,
          { id: '2' as never, revision: 2, subject: 'Dropped', description: '', status: 'deleted', blockedBy: [], writeScopes: [], ready: false, writeScopeWarnings: [] },
        ],
      },
      subagentCatalog: [],
    })
    sessions.select('leader-1')
    expect(panel().tasks.map(t => t.id)).toEqual(['1'])

    sessions.publish('other', { agentTeam: { enabled: false, tasks: [] }, subagentCatalog: [] })
    sessions.select('other')
    expect(tabs).toEqual([])
    expect(utilities).toEqual([])
  })
})

describe('navigation and slot lifecycles', () => {
  beforeEach(() => { seedTeam() })

  it('opens leader, local nested children via direct parent, and ignores external entries', () => {
    sessions.publish('leader-1', { agentTeam: teamOn, subagentCatalog: [atlasEntry, externalEntry] })
    sessions.publish('child-1', { subagentCatalog: [novaEntry] })
    sessions.publish('child-2', { subagentCatalog: [] })

    tab().face.openLeader('leader-1')
    expect(sessions.opened).toEqual(['leader-1'])

    tab().face.openMember('leader-1', 'child-2')
    expect(sessions.openedSubagents).toEqual([
      { parentSessionId: 'child-1', childSessionId: 'child-2', mode: 'one-shot' },
    ])

    tab().face.openMember('leader-1', 'ext-1')
    expect(sessions.openedSubagents).toHaveLength(1)
  })

  it('shows presence utility in chat and hides it while the voxel world holds the composer', () => {
    expect(utilities.map(u => u.id)).toEqual(['team-presence'])
    expect(seats).toEqual([])

    const release = tab().face.holdComposer()
    expect(utilities).toEqual([])
    expect(seats).toHaveLength(1)
    expect(seats[0]!.priority).toBeGreaterThan(0)

    release()
    expect(utilities.map(u => u.id)).toEqual(['team-presence'])
    expect(seats).toEqual([])
  })

  it('cleans up every subscription and slot on unload', () => {
    tab().face.holdComposer()
    teardown()
    expect(sessions.list.watchers).toBe(0)
    expect(tabs).toEqual([])
    expect(utilities).toEqual([])
    expect(seats).toEqual([])
  })
})
