/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TeamMemberView, TeamMessageView, TeamTaskView } from '../src/contract.ts'
import { TeamPresence, type TeamPresenceProps } from '../src/client/TeamPresence.tsx'
import { TeamStage, type TeamPanelState, type TeamStageProps } from '../src/client/TeamStage.tsx'
import { en, type TeamKey } from '../src/client/locales.ts'

afterEach(cleanup)

function translate(key: TeamKey, params?: Record<string, string | number>): string {
  const text = en[key]
  return params === undefined
    ? text
    : Object.entries(params).reduce((line, [name, value]) => line.replaceAll(`{${name}}`, String(value)), text)
}

function sessions(running: readonly string[] = []): SessionListState {
  const byId = Object.fromEntries(running.map(id => [id, { id, running: true }]))
  return { ids: Object.keys(byId), byId, phase: 'ready', projectionsBySession: {} } as unknown as SessionListState
}

const alice: TeamMemberView = {
  memberId: 'child-1',
  name: 'Atlas',
  fullPath: 'Atlas',
  label: 'Architecture',
  parentId: 'leader-1',
  depth: 1,
  mode: 'continuable',
  createdAt: 1,
}

const bob: TeamMemberView = {
  memberId: 'child-2',
  name: 'Nova',
  fullPath: 'Atlas/Nova',
  label: 'Migration',
  parentId: 'child-1',
  depth: 2,
  mode: 'one-shot',
  createdAt: 2,
}

const externalMember: TeamMemberView = {
  memberId: 'ext-1',
  name: 'Runner',
  fullPath: 'Runner',
  label: 'CI worker',
  parentId: 'leader-1',
  depth: 1,
  mode: 'external',
  createdAt: 3,
}

interface MountOptions {
  readonly running?: readonly string[]
  readonly openMember?: (leaderId: string, memberId: string) => void
  readonly openLeader?: (leaderId: string) => void
  readonly holdComposer?: () => () => void
}

function element(state: Partial<TeamPanelState>, options: MountOptions = {}) {
  const panel: TeamPanelState = {
    teamEnabled: false,
    members: [],
    tasks: [],
    messages: [],
    ...state,
  }
  const props = {
    useTeam: (select: (snapshot: TeamPanelState) => unknown) => select(panel),
    useSessions: (select: (snapshot: SessionListState) => unknown) => select(sessions(options.running)),
    openMember: options.openMember ?? (() => {}),
    openLeader: options.openLeader ?? (() => {}),
    ...(options.holdComposer === undefined ? {} : { holdComposer: options.holdComposer }),
    t: translate,
  } as unknown as TeamStageProps
  return <TeamStage {...props} />
}

function mount(state: Partial<TeamPanelState>, options: MountOptions = {}) {
  return render(element(state, options))
}

function stage(state: Partial<TeamPanelState> = {}, options: MountOptions = {}) {
  return mount({
    leaderId: 'leader-1',
    currentId: 'leader-1',
    teamEnabled: true,
    members: [alice, bob],
    ...state,
  }, options)
}

function openPanel(name: string): void {
  fireEvent.click(screen.getByRole('button', { name }))
}

function person(container: HTMLElement, memberId: string): HTMLElement | null {
  return container.querySelector(`[data-member="${memberId}"]`)
}

describe('presence & composer seat', () => {
  it('shows empty state when no team or subagents exist', () => {
    mount({})
    expect(screen.getByText(en['stage.noTeam'])).toBeTruthy()
    mount({ leaderId: 'leader-1', teamEnabled: false, members: [], tasks: [] })
    expect(screen.getAllByText(en['stage.noTeam']).length).toBeGreaterThanOrEqual(1)
  })

  it('holds the composer while mounted and releases on unmount', () => {
    const release = vi.fn()
    const holdComposer = vi.fn(() => release)
    const view = stage({}, { holdComposer })
    expect(holdComposer).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(release).toHaveBeenCalledTimes(1)
  })
})

describe('miniature world fallback & interaction', () => {
  it('renders accessible resident controls when WebGL2 is unavailable', () => {
    const { container } = stage()
    expect(container.querySelector('[data-renderer="fallback"]')).toBeTruthy()
    expect(container.querySelectorAll('[data-member]')).toHaveLength(3)
    expect(screen.getByText(en['world.fallback'])).toBeTruthy()
  })

  it('opens local member sessions and returns to the leader', () => {
    const openMember = vi.fn()
    const openLeader = vi.fn()
    stage({}, { openMember, openLeader })
    fireEvent.click(screen.getByRole('button', { name: 'Open the session of Atlas' }))
    expect(openMember).toHaveBeenCalledWith('leader-1', 'child-1')
    fireEvent.click(screen.getByRole('button', { name: en['member.openLeader'] }))
    expect(openLeader).toHaveBeenCalledWith('leader-1')
  })

  it('blocks leisure commands while a resident is running', () => {
    stage({}, { running: ['child-1'] })
    fireEvent.click(screen.getByRole('button', { name: 'See what Atlas is doing' }))
    const details = screen.getByLabelText(en['world.memberDetails'])
    expect(details.textContent).toContain(en['world.workingHint'])
    expect(details.querySelector('[data-activity-command="pool"]')?.hasAttribute('disabled')).toBe(true)
  })
})

describe('drawers: feed, crew tree & scopes, native task board', () => {
  const messages: readonly TeamMessageView[] = [
    { messageId: 'm1', to: 'child-1', kind: 'delegated', text: 'inspect auth', time: 1_700_000_000_000 },
    { messageId: 'm2', from: 'child-1', kind: 'message', text: 'auth checked', time: 1_700_000_060_000 },
    { messageId: 'm3', from: 'child-2', kind: 'settled', text: 'Nova finished', time: 1_700_000_120_000 },
  ]
  const tasks: readonly TeamTaskView[] = [
    {
      id: '1',
      revision: 1,
      subject: 'Refactor auth',
      description: 'Split token provider',
      status: 'in_progress',
      ownerId: 'child-1',
      ownerName: 'Atlas',
      blockedBy: [],
      writeScopes: ['src/auth/**'],
      ready: true,
      writeScopeWarnings: ['Overlaps with task #2 on src/auth/**'],
    },
    {
      id: '2',
      revision: 1,
      subject: 'Ship release',
      description: 'Blocked until auth lands',
      status: 'pending',
      ownerId: 'child-2',
      blockedBy: ['1'],
      writeScopes: ['src/auth/index.ts'],
      ready: false,
      writeScopeWarnings: [],
    },
    {
      id: '3',
      revision: 2,
      subject: 'Update manifest',
      description: 'Bump version to 0.3.0',
      status: 'completed',
      blockedBy: [],
      writeScopes: [],
      ready: true,
      writeScopeWarnings: [],
    },
  ]

  it('switches between feed, crew, and tasks drawers and restores focus on Escape', () => {
    const { container } = stage({ messages, tasks })
    const feedBtn = screen.getByRole('button', { name: en['stage.feed'] })
    fireEvent.click(feedBtn)
    expect(container.querySelectorAll('[data-message-kind]')).toHaveLength(3)

    openPanel(en['stage.crew'])
    expect(container.querySelector('[data-message-kind]')).toBeNull()
    expect(container.querySelectorAll('[data-crew-node]')).toHaveLength(3)
    expect(container.querySelectorAll('[data-scope-task]')).toHaveLength(2)
    expect(container.querySelector('[data-scope-task="1"]')?.getAttribute('data-overlap')).toBe('true')

    const tasksBtn = screen.getByRole('button', { name: en['stage.board'] })
    fireEvent.click(tasksBtn)
    expect(container.querySelector('[data-column="pending"]')?.textContent).toContain('Ship release')
    expect(container.querySelector('[data-column="in_progress"]')?.textContent).toContain('Refactor auth')
    expect(container.querySelector('[data-column="completed"]')?.textContent).toContain('Update manifest')
    expect(container.querySelector('[data-blocked="true"]')).toBeTruthy()
    expect(screen.getByText(en['task.blocked'])).toBeTruthy()
    expect(screen.getByText(en['task.overlap'])).toBeTruthy()

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(container.querySelector('[data-panel]')).toBeNull()
    expect(document.activeElement).toBe(tasksBtn)
  })

  it('renders native teamFailure banner when present', () => {
    stage({ tasks: [], teamFailure: 'corrupt team ledger' })
    openPanel(en['stage.board'])
    expect(screen.getByRole('alert').textContent).toContain('corrupt team ledger')
  })

  it('links mailbox rows to residents on hover', () => {
    const { container } = stage({ messages })
    openPanel(en['stage.feed'])
    const row = container.querySelector('[data-message-kind="delegated"]')!
    fireEvent.mouseEnter(row)
    expect(person(container, 'child-1')?.getAttribute('data-focus')).toBe('true')
    fireEvent.mouseLeave(row)
    expect(person(container, 'child-1')?.getAttribute('data-focus')).toBeNull()
  })

  it('flags fresh mail even when the feed is full and rotates oldest messages out', () => {
    const full: TeamMessageView[] = Array.from({ length: 50 }, (_, i) => ({
      messageId: `m${i}`, to: 'child-1', kind: 'message', text: `note ${i}`, time: i,
    }))
    const view = mount({ leaderId: 'leader-1', currentId: 'leader-1', teamEnabled: true, members: [alice], messages: full })
    const door = () => screen.getByRole('button', { name: en['stage.feed'] })
    expect(door().getAttribute('data-fresh')).toBeNull()
    view.rerender(element({
      leaderId: 'leader-1',
      currentId: 'leader-1',
      teamEnabled: true,
      members: [alice],
      messages: [...full.slice(1), { messageId: 'm50', to: 'child-1', kind: 'message', text: 'new', time: 50 }],
    }))
    expect(door().getAttribute('data-fresh')).toBe('true')
    fireEvent.click(door())
    expect(door().getAttribute('data-fresh')).toBeNull()
  })
})

describe('TeamPresence header utility', () => {
  it('renders avatar stack, opens popover roster, and disables opening external members', () => {
    const openMember = vi.fn()
    const openLeader = vi.fn()
    const panel: TeamPanelState = {
      leaderId: 'leader-1',
      currentId: 'leader-1',
      teamEnabled: true,
      members: [alice, externalMember],
      tasks: [{
        id: '1', revision: 1, subject: 'Done', description: '', status: 'completed',
        blockedBy: [], writeScopes: [], ready: true, writeScopeWarnings: [],
      }],
      messages: [],
    }
    const props = {
      sessionId: 'leader-1',
      useTeam: (select: (s: TeamPanelState) => unknown) => select(panel),
      useSessions: (select: (s: SessionListState) => unknown) => select(sessions(['child-1'])),
      openMember,
      openLeader,
      t: translate,
    } as unknown as TeamPresenceProps

    const { container } = render(<TeamPresence {...props} />)
    expect(container.querySelectorAll('[data-team-avatar]')).toHaveLength(3)
    fireEvent.click(container.querySelector('[data-team-avatar="child-1"]')!)
    expect(openMember).toHaveBeenCalledWith('leader-1', 'child-1')

    fireEvent.click(container.querySelector('[data-team-presence] > button')!)
    const dialog = screen.getByRole('dialog')
    expect(dialog.querySelectorAll('[data-team-member]')).toHaveLength(3)
    const extBtn = dialog.querySelector<HTMLButtonElement>('[data-team-member="ext-1"]')!
    expect(extBtn.disabled).toBe(true)
  })
})
