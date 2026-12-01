import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { PropsLocale, PropsRuntime, SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { TeamMemberView, TeamMessageView, TeamTaskStatus, TeamTaskView } from '../contract.ts'
import { IconTeam16, IconTeamMailbox16, IconTeamMessage16, IconTeamSend16, IconTeamTask16 } from './icons.tsx'
import { MemberAvatar } from './MemberAvatar.tsx'
import { WorldScene } from './world/WorldScene.tsx'
import type { WorldMember } from './world/simulation.ts'
import css from './TeamStage.module.css'

/** Native team and subagent-tree state projected for the voxel world and presence UI. */
export interface TeamPanelState {
  readonly leaderId?: string
  readonly currentId?: string
  /** Whether native `@deepseek-ai/dsh-agent-team` mode is enabled on the root session. */
  readonly teamEnabled: boolean
  readonly members: readonly TeamMemberView[]
  readonly tasks: readonly TeamTaskView[]
  readonly messages: readonly TeamMessageView[]
  /** Optional native projection error reported by `agentTeam`. */
  readonly teamFailure?: string
}

export interface TeamInjected {
  readonly openMember: (leaderId: string, memberId: string) => void
  readonly openLeader: (leaderId: string) => void
  /** Returns a disposer that restores the composer when this view unmounts. */
  readonly holdComposer?: () => () => void
}

export type TeamStageProps =
  PropsRuntime<'conversation.view'>
  & PropsLocale<'team'>
  & TeamInjected
  & { readonly useTeam: SnapshotSelectorHook<TeamPanelState> }

type Translate = PropsLocale<'team'>['t']

const LOG_CHARS = 110
const CREW_CHARS = 40
const SHORT_ID = 6
const COLUMNS: readonly TeamTaskStatus[] = ['pending', 'in_progress', 'completed']
export type PanelId = 'feed' | 'crew' | 'tasks'

function clock(time: number): string {
  return new Date(time).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function short(text: string, limit: number): string {
  const line = text.replace(/\s+/gu, ' ').trim()
  return [...line].length <= limit ? line : `${[...line].slice(0, limit).join('')}…`
}

function formatDuration(ms: number | undefined): string {
  if (ms === undefined || ms < 1000) return ''
  const totalSec = Math.floor(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return min > 0 ? `${min}m${String(sec).padStart(2, '0')}s` : `${sec}s`
}

/** Resolve an address (session id, full agent path, local name, or `lead`) to a roster id. */
function resolveMemberId(
  ref: string | undefined,
  leaderId: string,
  members: readonly TeamMemberView[],
): string | undefined {
  if (ref === undefined || ref === 'lead' || ref === 'leader' || ref === leaderId) return leaderId
  const exact = members.find(member => member.memberId === ref || member.fullPath === ref || member.name === ref)
  return exact?.memberId
}

export function TeamStage(props: TeamStageProps) {
  const state = props.useTeam(snapshot => snapshot)
  const { leaderId, teamEnabled, members, tasks } = state
  const { t, holdComposer } = props
  useEffect(() => holdComposer?.(), [holdComposer])
  if (leaderId === undefined || (!teamEnabled && members.length === 0 && tasks.length === 0)) {
    return (
      <div className={`${css.theme} ${css.stage}`} data-agent-team-stage>
        <p className={css.blankTitle}>{t('stage.noTeam')}</p>
        <p className={css.blankHint}>{t('stage.noTeamHint')}</p>
      </div>
    )
  }
  return <TeamWorld key={leaderId} {...props} state={{ ...state, leaderId }} />
}

function TeamWorld(props: TeamStageProps & { readonly state: TeamPanelState & { leaderId: string } }) {
  const { state, useSessions, useSessionStatus, openMember, openLeader, t } = props
  const { leaderId, currentId, teamEnabled, members, tasks, messages, teamFailure } = state
  const drawerId = useId()
  const dock = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const sessionsById = useSessions((snapshot: SessionListState) => snapshot.byId)
  const statuses = useSessionStatus ? useSessionStatus(snapshot => snapshot) : undefined
  const [focus, setFocus] = useState<string>()
  const [panel, setPanel] = useState<PanelId>()
  const lastId = messages.at(-1)?.messageId
  const seen = useRef<{ leader: string | undefined; id: string | undefined }>({ leader: undefined, id: undefined })
  useEffect(() => {
    if (seen.current.leader !== leaderId || panel === 'feed') seen.current = { leader: leaderId, id: lastId }
  }, [panel, leaderId, lastId])
  const freshMail = panel !== 'feed' && seen.current.leader === leaderId && lastId !== undefined && lastId !== seen.current.id

  const plan = useMemo(() => {
    const names = new Map<string, string>([[leaderId, t('member.leader')]])
    const seats = new Map<string, number>([[leaderId, -1]])
    members.forEach((member, index) => {
      names.set(member.memberId, member.name)
      names.set(member.fullPath, member.name)
      seats.set(member.memberId, index)
      seats.set(member.fullPath, index)
    })
    const roster = [leaderId, ...members.map(member => member.memberId)]
    const isRunning = (id: string): boolean => (statuses?.get(id as SessionId)?.running ?? sessionsById[id as SessionId]?.running) === true
    const running = new Set(roster.filter(isRunning))
    const openCounts = new Map<string, number>()
    for (const task of tasks) {
      if (task.status !== 'completed' && task.ownerId) openCounts.set(task.ownerId, (openCounts.get(task.ownerId) ?? 0) + 1)
    }
    const openOf = (id: string): number => openCounts.get(id) ?? 0

    const resolvedMessages: TeamMessageView[] = messages.map(msg => ({
      ...msg,
      ...(msg.from === undefined ? {} : { from: resolveMemberId(msg.from, leaderId, members) ?? msg.from }),
      ...(msg.to === undefined ? {} : { to: resolveMemberId(msg.to, leaderId, members) ?? msg.to }),
    }))

    const worldMembers: WorldMember[] = roster.map((id, index) => {
      const member = members[index - 1]
      const task = tasks.find(item => item.ownerId === id && item.status === 'in_progress')
        ?? tasks.find(item => item.ownerId === id && item.status === 'pending')
      const request = resolvedMessages.findLast(msg => msg.to === id)
      const modeLabel = member === undefined
        ? t('mode.leader')
        : t(`mode.${member.mode}`)
      const duration = formatDuration(member?.durationMs)
      return {
        id,
        name: names.get(id)!,
        fullPath: member?.fullPath ?? 'lead',
        seat: index - 1,
        running: running.has(id),
        ...(member?.completed ? { completed: true } : {}),
        task: task?.subject ?? member?.label ?? request?.text ?? t(running.has(id) ? 'screen.working' : 'world.freeTime'),
        role: member === undefined
          ? [t('member.leader'), t(teamEnabled ? 'stage.teamModeOn' : 'stage.teamModeOff')].join(' · ')
          : [member.label, modeLabel, duration].filter(Boolean).join(' · '),
        depth: member?.depth ?? 0,
        mode: member?.mode ?? 'leader',
      }
    })
    return { names, seats, roster, running, openOf, worldMembers, resolvedMessages }
  }, [leaderId, teamEnabled, members, tasks, messages, sessionsById, statuses, t])

  const { names, seats, roster, running, openOf, worldMembers, resolvedMessages } = plan
  const openTasks = tasks.filter(task => task.status !== 'completed').length
  const closePanel = (): void => {
    dock.current?.querySelector<HTMLButtonElement>(`[data-panel-id="${panel}"]`)?.focus()
    setFocus(undefined)
    setPanel(undefined)
  }
  const toggle = (id: PanelId): void => { setFocus(undefined); setPanel(current => current === id ? undefined : id) }
  const openPanel = useCallback((id: PanelId): void => { setFocus(undefined); setPanel(id) }, [])
  useEffect(() => { if (panel !== undefined) closeButton.current?.focus({ preventScroll: true }) }, [panel])
  const titleOf = (id: PanelId): string => t(id === 'feed' ? 'stage.feed' : id === 'crew' ? 'stage.crew' : 'stage.board')
  const open = useCallback((id: string): void => {
    if (id === leaderId) openLeader(leaderId)
    else openMember(leaderId, id)
  }, [leaderId, openLeader, openMember])

  return (
    <div
      className={`${css.theme} ${css.stage}`}
      data-agent-team-stage
      onKeyDown={event => { if (event.key === 'Escape' && panel !== undefined) closePanel() }}
    >
      <div className={css.scene}>
        <WorldScene
          members={worldMembers}
          tasks={tasks}
          currentId={currentId}
          leaderId={leaderId}
          focus={focus}
          message={resolvedMessages.at(-1)}
          onOpen={open}
          onFocus={setFocus}
          onOpenPanel={openPanel}
          t={t}
          controls={
            <nav ref={dock} className={css.dock} aria-label={t('stage.dock')}>
              <DockButton controls={drawerId} id="feed" label={t('stage.feed')} count={resolvedMessages.length} active={panel === 'feed'} fresh={freshMail} onToggle={toggle}>
                <IconTeamMailbox16 size={15} />
              </DockButton>
              <DockButton controls={drawerId} id="crew" label={t('stage.crew')} count={roster.length} active={panel === 'crew'} fresh={false} onToggle={toggle}>
                <IconTeam16 size={15} />
              </DockButton>
              <DockButton controls={drawerId} id="tasks" label={t('stage.board')} count={openTasks} active={panel === 'tasks'} fresh={false} onToggle={toggle}>
                <IconTeamTask16 size={15} />
              </DockButton>
            </nav>
          }
        />

        {panel !== undefined && (
          <aside id={drawerId} className={css.drawer} data-panel={panel} aria-label={titleOf(panel)}>
            <header className={css.drawerHead}>
              <div className={css.drawerHeading}>
                <h3 className={css.paneTitle}>
                  {panel === 'feed' && <IconTeamMailbox16 size={13} />}
                  {panel === 'crew' && <IconTeam16 size={13} />}
                  {panel === 'tasks' && <IconTeamTask16 size={13} />}
                  {titleOf(panel)}
                  {panel === 'crew' && (
                    <span className={css.paneBadge} data-enabled={teamEnabled ? 'true' : undefined}>
                      {t(teamEnabled ? 'stage.teamModeOn' : 'stage.teamModeOff')}
                    </span>
                  )}
                </h3>
                <p className={css.paneHint}>
                  {t(panel === 'feed' ? 'drawer.feedHint' : panel === 'crew' ? 'drawer.crewHint' : 'drawer.tasksHint')}
                </p>
              </div>
              <button
                ref={closeButton}
                type="button"
                className={css.drawerClose}
                onClick={closePanel}
                aria-label={t('drawer.close')}
              >
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                  <path d="m4 4 8 8M12 4l-8 8" />
                </svg>
              </button>
            </header>

            <div className={css.drawerBody}>
              {panel === 'feed' && (
                <MessageFeed
                  roster={worldMembers.map(member => ({
                    id: member.id,
                    name: member.name,
                    seat: member.seat,
                    running: member.running,
                    open: openOf(member.id),
                  }))}
                  messages={resolvedMessages}
                  names={names}
                  seats={seats}
                  leaderLabel={t('member.leader')}
                  focus={focus}
                  onFocus={setFocus}
                  t={t}
                />
              )}

              {panel === 'crew' && (
                <CrewTreePanel
                  members={worldMembers}
                  tasks={tasks}
                  names={names}
                  seats={seats}
                  currentId={currentId}
                  focus={focus}
                  onFocus={setFocus}
                  onOpen={open}
                  t={t}
                />
              )}

              {panel === 'tasks' && (
                <>
                  {teamFailure !== undefined && (
                    <p className={css.failureBanner} role="alert">{t('task.failure', { message: teamFailure })}</p>
                  )}
                  {tasks.length === 0 ? (
                    <>
                      <p className={css.empty}>{t('stage.noTasks')}</p>
                      <p className={css.emptyHint}>{t('stage.noTasksHint')}</p>
                    </>
                  ) : (
                    <div className={css.columns}>
                      {COLUMNS.map(status => (
                        <TaskColumn
                          key={status}
                          status={status}
                          tasks={tasks.filter(task => task.status === status)}
                          names={names}
                          seats={seats}
                          focus={focus}
                          onFocus={setFocus}
                          t={t}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  )
}

function DockButton(props: {
  readonly id: PanelId
  readonly controls: string
  readonly label: string
  readonly count: number
  readonly active: boolean
  readonly fresh: boolean
  readonly onToggle: (id: PanelId) => void
  readonly children: ReactNode
}) {
  const { id, controls, label, count, active, fresh, onToggle, children } = props
  return (
    <button
      type="button"
      className={css.dockButton}
      aria-label={label}
      aria-pressed={active}
      aria-expanded={active}
      aria-controls={active ? controls : undefined}
      data-panel-id={id}
      data-fresh={fresh ? 'true' : undefined}
      onClick={() => { onToggle(id) }}
    >
      <span className={css.dockIcon}>{children}</span>
      <span className={css.dockLabel}>{label}</span>
      {count > 0 && <span className={css.dockCount}>{count > 99 ? '99+' : count}</span>}
    </button>
  )
}

interface CrewRow {
  readonly id: string
  readonly name: string
  readonly seat: number
  readonly running: boolean
  readonly open: number
}

function MessageFeed(props: {
  readonly roster: readonly CrewRow[]
  readonly messages: readonly TeamMessageView[]
  readonly names: ReadonlyMap<string, string>
  readonly seats: ReadonlyMap<string, number>
  readonly leaderLabel: string
  readonly focus: string | undefined
  readonly onFocus: (memberId: string | undefined) => void
  readonly t: Translate
}) {
  const { roster, messages, names, seats, leaderLabel, focus, onFocus, t } = props
  const scroller = useRef<HTMLDivElement>(null)
  const lastId = messages.length > 0 ? messages[messages.length - 1]!.messageId : undefined

  const latestOf = useMemo(() => {
    const out = new Map<string, { readonly text: string; readonly way: 'got' | 'sent' }>()
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index]
      if (message === undefined) continue
      if (message.from !== undefined && !out.has(message.from)) {
        out.set(message.from, { text: message.text, way: 'sent' })
      }
      if (message.to !== undefined && !out.has(message.to)) {
        out.set(message.to, { text: message.text, way: 'got' })
      }
    }
    return out
  }, [messages])

  useEffect(() => {
    const node = scroller.current
    if (node !== null) node.scrollTop = node.scrollHeight
  }, [lastId])

  return (
    <div className={css.feed}>
      <h4 className={css.feedTitle}>{t('feed.crew')}<span>{roster.length}</span></h4>
      <div className={css.crewList} aria-label={t('feed.crew')}>
        {roster.map(row => {
          const latest = latestOf.get(row.id)
          return (
            <div
              key={row.id}
              className={css.crewRow}
              data-crew-row={row.id}
              data-focus={focus === row.id ? 'true' : undefined}
              onMouseEnter={() => { onFocus(row.id) }}
              onMouseLeave={() => { onFocus(undefined) }}
            >
              <span className={css.cameoDot} aria-hidden>
                <MemberAvatar seat={row.seat} name={row.name} />
              </span>
              <span className={css.crewName}>{row.name}</span>
              <span className={css.crewState} data-state={row.running ? 'running' : 'idle'}>
                {t(row.running ? 'status.running' : 'status.idle')}
              </span>
              {row.open > 0 && <span className={css.crewOpen}>{t('feed.open', { count: row.open })}</span>}
              <span className={css.crewLine} title={latest?.text}>
                {latest === undefined
                  ? t('feed.quiet')
                  : `${latest.way === 'got' ? '←' : '→'} ${short(latest.text, CREW_CHARS)}`}
              </span>
            </div>
          )
        })}
      </div>

      <h4 className={css.feedTitle}>{t('feed.log')}</h4>
      {messages.length === 0
        ? <p className={css.empty}>{t('stage.noMessages')}</p>
        : (
          <div className={css.log} ref={scroller}>
            {messages.map(message => {
              const partner = message.from ?? message.to
              return (
                <LogRow
                  key={message.messageId}
                  message={message}
                  names={names}
                  seats={seats}
                  leaderLabel={leaderLabel}
                  focused={partner !== undefined && focus === partner}
                  onFocus={onFocus}
                  t={t}
                />
              )
            })}
          </div>
        )}
    </div>
  )
}

const LogRow = memo(function LogRow(props: {
  readonly message: TeamMessageView
  readonly names: ReadonlyMap<string, string>
  readonly seats: ReadonlyMap<string, number>
  readonly leaderLabel: string
  readonly focused: boolean
  readonly onFocus: (memberId: string | undefined) => void
  readonly t: Translate
}) {
  const { message, names, seats, leaderLabel, focused, onFocus, t } = props
  const label = (id: string | undefined): string =>
    id === undefined ? leaderLabel : names.get(id) ?? id.slice(0, SHORT_ID)
  const partner = message.from ?? message.to
  const author = label(message.from)
  return (
    <div
      className={css.logRow}
      data-message-kind={message.kind}
      data-focus={focused ? 'true' : undefined}
      onMouseEnter={() => { onFocus(partner) }}
      onMouseLeave={() => { onFocus(undefined) }}
    >
      <span className={css.logAvatar} aria-hidden>
        <MemberAvatar seat={message.from === undefined ? -1 : seats.get(message.from)} name={author} />
      </span>
      <div className={css.logBody}>
        <span className={css.logHead}>
          <span className={css.logAuthor}>{author}</span>
          <span className={css.logArrow}>→</span>
          <span className={css.logTo}>{label(message.to)}</span>
          {message.kind !== 'message' && (
            <span className={css.logKind}>
              {message.kind === 'delegated' ? t('message.delegated') : t('message.settled')}
            </span>
          )}
          <span className={css.logTime}>{clock(message.time)}</span>
        </span>
        <span className={css.logText} title={message.text}>{short(message.text, LOG_CHARS)}</span>
      </div>
      <span className={css.logTail} aria-hidden>
        {message.from === undefined ? <IconTeamSend16 size={12} /> : <IconTeamMessage16 size={12} />}
      </span>
    </div>
  )
})

function CrewTreePanel(props: {
  readonly members: readonly WorldMember[]
  readonly tasks: readonly TeamTaskView[]
  readonly names: ReadonlyMap<string, string>
  readonly seats: ReadonlyMap<string, number>
  readonly currentId: string | undefined
  readonly focus: string | undefined
  readonly onFocus: (memberId: string | undefined) => void
  readonly onOpen: (memberId: string) => void
  readonly t: Translate
}) {
  const { members, tasks, names, seats, currentId, focus, onFocus, onOpen, t } = props
  const scopedTasks = tasks.filter(task => task.status !== 'completed' && task.writeScopes.length > 0)

  return (
    <div className={css.treeWrap}>
      <h4 className={css.sectionHeading}>{t('crew.tree')}<span>{members.length}</span></h4>
      <div className={css.treeList}>
        {members.map(member => {
          const canOpen = member.mode !== 'external'
          return (
            <div
              key={member.id}
              className={css.treeRow}
              data-crew-node={member.id}
              data-focus={focus === member.id ? 'true' : undefined}
              data-current={currentId === member.id ? 'true' : undefined}
              style={{ paddingLeft: `${10 + Math.min(member.depth ?? 0, 3) * 16}px` }}
              onMouseEnter={() => { onFocus(member.id) }}
              onMouseLeave={() => { onFocus(undefined) }}
            >
              <span className={css.cameoDot} aria-hidden>
                <MemberAvatar seat={member.seat} name={member.name} />
              </span>
              <div className={css.treeCopy}>
                <div className={css.treeHead}>
                  <strong>{member.name}</strong>
                  <span className={css.treeMode}>{t(`mode.${member.mode ?? 'unknown'}`)}</span>
                  <span className={css.crewState} data-state={member.running ? 'running' : member.completed ? 'completed' : 'idle'}>
                    {t(member.running ? 'status.running' : member.completed ? 'status.completed' : 'status.idle')}
                  </span>
                </div>
                <span className={css.treeTask} title={member.task}>{member.task}</span>
              </div>
              {canOpen && (
                <button
                  type="button"
                  className={css.treeOpen}
                  aria-label={member.seat < 0 ? t('member.openLeader') : t('member.open', { name: member.name })}
                  onClick={() => { onOpen(member.id) }}
                >
                  {t('crew.open')} ↗
                </button>
              )}
            </div>
          )
        })}
      </div>

      <h4 className={css.sectionHeading}>{t('crew.scopes')}<span>{scopedTasks.length}</span></h4>
      {scopedTasks.length === 0 ? (
        <>
          <p className={css.empty}>{t('stage.noScopes')}</p>
          <p className={css.emptyHint}>{t('stage.noScopesHint')}</p>
        </>
      ) : (
        <div className={css.scopeList}>
          {scopedTasks.map(task => {
            const owner = task.ownerName ?? (task.ownerId ? names.get(task.ownerId) ?? task.ownerId.slice(0, SHORT_ID) : t('task.unassigned'))
            const seat = task.ownerId ? seats.get(task.ownerId) : undefined
            return (
              <div
                key={task.id}
                className={css.scopeCard}
                data-scope-task={task.id}
                data-overlap={task.writeScopeWarnings.length > 0 ? 'true' : undefined}
                data-focus={task.ownerId !== undefined && focus === task.ownerId ? 'true' : undefined}
                onMouseEnter={() => { onFocus(task.ownerId) }}
                onMouseLeave={() => { onFocus(undefined) }}
              >
                <div className={css.scopeHead}>
                  <span className={css.scopeSubject}>{task.subject}</span>
                  {task.writeScopeWarnings.length > 0 && (
                    <span className={css.warnTag}>{t('crew.scopeOverlap')}</span>
                  )}
                </div>
                <div className={css.scopePills}>
                  {task.writeScopes.map(scope => <code key={scope} className={css.scopePill}>{scope}</code>)}
                </div>
                <div className={css.scopeFoot}>
                  {seat !== undefined && <span className={css.cameoDot} aria-hidden><MemberAvatar seat={seat} name={owner} /></span>}
                  <span>{owner}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function TaskColumn(props: {
  readonly status: TeamTaskStatus
  readonly tasks: readonly TeamTaskView[]
  readonly names: ReadonlyMap<string, string>
  readonly seats: ReadonlyMap<string, number>
  readonly focus: string | undefined
  readonly onFocus: (memberId: string | undefined) => void
  readonly t: Translate
}) {
  const { status, tasks, names, seats, focus, onFocus, t } = props
  const title = t(`task.${status}`)
  return (
    <div className={css.column} data-column={status}>
      <h4 className={css.columnTitle}>
        {title}
        <span className={css.columnCount}>{tasks.length}</span>
      </h4>
      {tasks.map(task => {
        const owner = task.ownerName
          ?? (task.ownerId === undefined ? t('task.unassigned') : names.get(task.ownerId) ?? task.ownerId.slice(0, SHORT_ID))
        const blocked = task.status === 'pending' && !task.ready
        return (
          <div
            key={task.id}
            className={css.card}
            data-task-status={task.status}
            data-blocked={blocked ? 'true' : undefined}
            data-focus={task.ownerId !== undefined && focus === task.ownerId ? 'true' : undefined}
            onMouseEnter={() => { onFocus(task.ownerId) }}
            onMouseLeave={() => { onFocus(undefined) }}
          >
            <span className={css.cardTitle} title={task.subject}>{task.subject}</span>
            {task.description && <p className={css.cardDesc} title={task.description}>{task.description}</p>}
            {(blocked || task.writeScopeWarnings.length > 0 || task.writeScopes.length > 0) && (
              <div className={css.cardTags}>
                {blocked && <span className={css.blockedTag}>{t('task.blocked')}</span>}
                {task.writeScopeWarnings.length > 0 && <span className={css.warnTag}>{t('task.overlap')}</span>}
                {task.writeScopes.slice(0, 2).map(scope => <code key={scope} className={css.scopePill}>{scope}</code>)}
              </div>
            )}
            <span className={css.cardFoot}>
              <span className={css.cardWho}>
                {task.ownerId !== undefined && (
                  <span className={css.cameoDot} aria-hidden>
                    <MemberAvatar seat={seats.get(task.ownerId)} name={owner} />
                  </span>
                )}
                {owner}
              </span>
            </span>
          </div>
        )
      })}
    </div>
  )
}
