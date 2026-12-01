/**
 * dsh-team: an interactive voxel island world and live team presence layer
 * built directly over DeepSeek Harness 0.2.2's native `@deepseek-ai/dsh-agent-team`
 * and `@deepseek-ai/dsh-subagent` runtime.
 *
 * Host responsibilities are intentionally minimal and collision-free:
 * 1. Register the read-only `teamActivity` projection so the browser receives
 *    inter-agent mailbox traffic (`send_message`, `subagent`, `agent-message`,
 *    `subagent-settled`) without client-side event folding.
 * 2. Soft-register the `/agent-teams <goal>` shortcut command that turns on
 *    native Agent Teams mode and steers the main session.
 *
 * @module dsh-team
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-session-projection'
import type {} from '@deepseek-ai/dsh-commands'
import type {} from '@deepseek-ai/dsh-agent-team'
import type {} from './types.ts'
import { Config, type TeamWorldConfig } from './config.ts'
import { installCommand } from './command.ts'
import { teamActivityProjection } from './projection.ts'

export const name = 'team-world'
export const inject = ['sessionProjections']

export { Config }
export type { TeamConfig, TeamWorldConfig } from './config.ts'
export { installCommand, teamCommand } from './command.ts'
export {
  applyTeamActivityEvent,
  emptyTeamActivityState,
  foldTeamActivity,
  teamActivityView,
  type PendingActivityCall,
  type TeamActivityState,
} from './fold.ts'
export { teamActivityProjection, type TeamActivityProjectionUnit } from './projection.ts'
export * from './contract.ts'

/**
 * Mount the lightweight host half: register the `teamActivity` projection and
 * soft-register `/agent-teams` whenever `ctx.commands` is composed.
 * @param ctx - plugin context carrying `sessionProjections`.
 * @param config - validated plugin configuration.
 */
export async function apply(ctx: Context, config: TeamWorldConfig): Promise<void> {
  ctx.inject(['commands'], (commandCtx: Context) => {
    commandCtx.effect(() => installCommand(commandCtx), 'dsh-team: /agent-teams command')
  })
  await ctx.sessionProjections.register(teamActivityProjection(config.maxRecentMessages))
}
