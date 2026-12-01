/**
 * Pure client-safe contracts shared between the lightweight host plugin and
 * the browser voxel world. Aligned directly with DeepSeek Harness 0.2.2's
 * native `@deepseek-ai/dsh-agent-team` and `@deepseek-ai/dsh-subagent` types.
 *
 * @module dsh-team/contract
 */

/** Kind of inter-agent activity captured in the mailbox feed. */
export type TeamMessageKind = 'message' | 'settled' | 'delegated'

/** One inter-agent message, delegation, or completion notice in the team feed. */
export interface TeamMessageView {
  readonly messageId: string
  /** Sender session id or agent path; absent means the root session (lead). */
  readonly from?: string
  /** Recipient session id or agent path; absent means the root session (lead). */
  readonly to?: string
  readonly kind: TeamMessageKind
  readonly text: string
  readonly time: number
}

/** Durable read-only activity projection served from a root session's log. */
export interface TeamActivityView {
  readonly messages: readonly TeamMessageView[]
}

/** Empty activity view before any subagent communication has happened. */
export const EMPTY_TEAM_ACTIVITY: TeamActivityView = {
  messages: [],
}

/** Subagent lifecycle mode as reported by `subagentCatalog`. */
export type TeamMemberMode = 'continuable' | 'one-shot' | 'external' | 'unknown'

/** One resident subagent discovered from the native `subagentCatalog` tree. */
export interface TeamMemberView {
  readonly memberId: string
  /** Short local name (e.g. `reviewer`), or fallback id when unnamed. */
  readonly name: string
  /** Slash-separated agent path from the root (e.g. `reviewer/checker`). */
  readonly fullPath: string
  /** Creation task label recorded in the parent catalog. */
  readonly label?: string
  /** Direct creator session id in the subagent tree. */
  readonly parentId: string
  /** Depth beneath the root session (`1` for direct children). */
  readonly depth: number
  readonly mode: TeamMemberMode
  readonly createdAt: number
  /** True when the latest closed turn completed normally (from `subagentTiming`). */
  readonly completed?: boolean
  /** Accumulated active milliseconds from `subagentTiming`. */
  readonly durationMs?: number
}

/** Visible task lifecycle states from native `@deepseek-ai/dsh-agent-team`. */
export type TeamTaskStatus = 'pending' | 'in_progress' | 'completed'

/** Client-ready shared task matching native `@deepseek-ai/dsh-agent-team`. */
export interface TeamTaskView {
  readonly id: string
  readonly revision: number
  readonly subject: string
  readonly description: string
  readonly status: TeamTaskStatus
  readonly ownerId?: string
  readonly ownerName?: string
  readonly blockedBy: readonly string[]
  readonly writeScopes: readonly string[]
  readonly ready: boolean
  readonly writeScopeWarnings: readonly string[]
}
