import z from "@deepseek-ai/schemastery";
import { Context } from "@deepseek-ai/cordis";
import { CommandDefinition } from "@deepseek-ai/dsh-commands";
import { SessionEvent } from "@deepseek-ai/dsh-session";
import { ProjectionDefinition } from "@deepseek-ai/dsh-session-projection";
//#region src/config.d.ts
/** Validated configuration for the team world plugin. */
interface TeamWorldConfig {
  /** Recent inter-agent messages retained in the durable `teamActivity` projection. */
  readonly maxRecentMessages: number;
}
/** Backward-compatible alias for consumers importing `TeamConfig`. */
type TeamConfig = TeamWorldConfig;
/** Loader schema: every field is defaulted so mounting needs zero config. */
declare const Config: z<Partial<TeamWorldConfig>, TeamWorldConfig>;
//#endregion
//#region src/command.d.ts
/**
 * Build the `/agent-teams` slash command definition backed by native
 * `ctx.agentTeams` (when loaded) and native subagent tools.
 * @param ctx - plugin context used to read optional `ctx.agentTeams`.
 * @returns the registrable command definition.
 */
declare function teamCommand(ctx?: Context): CommandDefinition;
/**
 * Register {@link teamCommand} into the row's context.
 * @param ctx - the row context; must carry `ctx.commands`.
 * @returns the exact disposer unregistering the command.
 */
declare function installCommand(ctx: Context): () => void;
//#endregion
//#region src/contract.d.ts
/**
 * Pure client-safe contracts shared between the lightweight host plugin and
 * the browser voxel world. Aligned directly with DeepSeek Harness 0.2.2's
 * native `@deepseek-ai/dsh-agent-team` and `@deepseek-ai/dsh-subagent` types.
 *
 * @module dsh-team/contract
 */
/** Kind of inter-agent activity captured in the mailbox feed. */
type TeamMessageKind = 'message' | 'settled' | 'delegated';
/** One inter-agent message, delegation, or completion notice in the team feed. */
interface TeamMessageView {
  readonly messageId: string;
  /** Sender session id or agent path; absent means the root session (lead). */
  readonly from?: string;
  /** Recipient session id or agent path; absent means the root session (lead). */
  readonly to?: string;
  readonly kind: TeamMessageKind;
  readonly text: string;
  readonly time: number;
}
/** Durable read-only activity projection served from a root session's log. */
interface TeamActivityView {
  readonly messages: readonly TeamMessageView[];
}
/** Empty activity view before any subagent communication has happened. */
declare const EMPTY_TEAM_ACTIVITY: TeamActivityView;
/** Subagent lifecycle mode as reported by `subagentCatalog`. */
type TeamMemberMode = 'continuable' | 'one-shot' | 'external' | 'unknown';
/** One resident subagent discovered from the native `subagentCatalog` tree. */
interface TeamMemberView {
  readonly memberId: string;
  /** Short local name (e.g. `reviewer`), or fallback id when unnamed. */
  readonly name: string;
  /** Slash-separated agent path from the root (e.g. `reviewer/checker`). */
  readonly fullPath: string;
  /** Creation task label recorded in the parent catalog. */
  readonly label?: string;
  /** Direct creator session id in the subagent tree. */
  readonly parentId: string;
  /** Depth beneath the root session (`1` for direct children). */
  readonly depth: number;
  readonly mode: TeamMemberMode;
  readonly createdAt: number;
  /** True when the latest closed turn completed normally (from `subagentTiming`). */
  readonly completed?: boolean;
  /** Accumulated active milliseconds from `subagentTiming`. */
  readonly durationMs?: number;
}
/** Visible task lifecycle states from native `@deepseek-ai/dsh-agent-team`. */
type TeamTaskStatus = 'pending' | 'in_progress' | 'completed';
/** Client-ready shared task matching native `@deepseek-ai/dsh-agent-team`. */
interface TeamTaskView {
  readonly id: string;
  readonly revision: number;
  readonly subject: string;
  readonly description: string;
  readonly status: TeamTaskStatus;
  readonly ownerId?: string;
  readonly ownerName?: string;
  readonly blockedBy: readonly string[];
  readonly writeScopes: readonly string[];
  readonly ready: boolean;
  readonly writeScopeWarnings: readonly string[];
}
//#endregion
//#region src/fold.d.ts
/** In-flight outbound tool call waiting for its matching `tool/result`. */
interface PendingActivityCall {
  readonly kind: 'message' | 'delegated';
  readonly to: string;
  readonly text: string;
}
/** Checkpoint-safe fold state for the `teamActivity` projection unit. */
interface TeamActivityState {
  /** Fork-inherited prefix length excluded from this session's own activity. */
  readonly inheritedEventCount: number;
  /** Bounded chronological feed of inter-agent activity. */
  readonly messages: readonly TeamMessageView[];
  /** Unsettled outbound calls awaiting `tool/result`; never pushed to clients. */
  readonly pending: Readonly<Record<string, PendingActivityCall>>;
}
/** Construct the initial empty fold state for one session. */
declare function emptyTeamActivityState(inheritedEventCount?: number): TeamActivityState;
/**
 * Fold one committed session event into {@link TeamActivityState}.
 * Returns the exact input reference when the event does not affect team activity.
 * @param state - state covering all prior events.
 * @param event - next committed session event.
 * @param bound - mailbox feed ceiling.
 * @returns updated state, or `state` unchanged.
 */
declare function applyTeamActivityEvent(state: TeamActivityState, event: SessionEvent, bound: number): TeamActivityState;
/**
 * Project host fold state into its client wire view, preserving reference
 * equality across internal `pending` transitions.
 * @param state - current host fold state.
 * @returns client-visible activity view.
 */
declare function teamActivityView(state: TeamActivityState): TeamActivityView;
/**
 * Fold an entire session log into its client-visible {@link TeamActivityView}.
 * @param events - session events in sequence order.
 * @param bound - mailbox feed ceiling.
 * @param inheritedEventCount - fork-inherited prefix length to skip.
 * @returns folded activity view.
 */
declare function foldTeamActivity(events: readonly SessionEvent[], bound: number, inheritedEventCount?: number): TeamActivityView;
//#endregion
//#region src/projection.d.ts
/** Client-visible `teamActivity` projection unit definition. */
type TeamActivityProjectionUnit = Omit<ProjectionDefinition<'teamActivity', TeamActivityState>, 'wire'> & {
  readonly wire: NonNullable<ProjectionDefinition<'teamActivity', TeamActivityState>['wire']>;
};
/**
 * Build the `teamActivity` projection unit for one deployment's feed bound.
 * @param maxRecentMessages - recent inter-agent messages retained per session.
 * @returns the registrable projection unit.
 */
declare function teamActivityProjection(maxRecentMessages: number): TeamActivityProjectionUnit;
//#endregion
//#region src/index.d.ts
declare const name = "team-world";
declare const inject: string[];
/**
 * Mount the lightweight host half: register the `teamActivity` projection and
 * soft-register `/agent-teams` whenever `ctx.commands` is composed.
 * @param ctx - plugin context carrying `sessionProjections`.
 * @param config - validated plugin configuration.
 */
declare function apply(ctx: Context, config: TeamWorldConfig): Promise<void>;
//#endregion
export { Config, EMPTY_TEAM_ACTIVITY, type PendingActivityCall, type TeamActivityProjectionUnit, type TeamActivityState, TeamActivityView, type TeamConfig, TeamMemberMode, TeamMemberView, TeamMessageKind, TeamMessageView, TeamTaskStatus, TeamTaskView, type TeamWorldConfig, apply, applyTeamActivityEvent, emptyTeamActivityState, foldTeamActivity, inject, installCommand, name, teamActivityProjection, teamActivityView, teamCommand };