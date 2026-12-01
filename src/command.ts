/**
 * The human-facing `/agent-teams` slash command — enables DeepSeek Harness's
 * native Agent Teams mode on the root session and steers the leader with a
 * concise brief using the built-in subagent and shared task-board tools.
 *
 * @module dsh-team/command
 */

import type { Context } from '@deepseek-ai/cordis'
import type { CommandDefinition } from '@deepseek-ai/dsh-commands'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-agent-team'

const BRIEF =
  'Pursue this request through an Agent Team rather than alone: break the work into clear tasks on the shared '
  + 'task board (team_task_create / team_task_update), launch named subagent teammates (subagent / subagent_fork) '
  + 'with disjoint write scopes and clear roles, coordinate them with send_message and list_agents, wait for '
  + 'required teammates to finish, and synthesize the verified result.'

const ACK = 'Agent Teams mode is ready: the main session will assemble teammates and coordinate the shared task board.'

/**
 * Build the `/agent-teams` slash command definition backed by native
 * `ctx.agentTeams` (when loaded) and native subagent tools.
 * @param ctx - plugin context used to read optional `ctx.agentTeams`.
 * @returns the registrable command definition.
 */
export function teamCommand(ctx?: Context): CommandDefinition {
  return {
    name: 'agent-teams',
    description:
      'Enable Agent Teams mode and hand a goal to a team of subagents coordinated through the shared task board. '
      + 'Everything after the command becomes the team\'s brief.',
    input: { hint: '<what the team should do>', attachments: true },
    async handler({ agent, rawInput, attachments, signal }) {
      if (agent.session.header.origin === 'subagent') {
        return { kind: 'error', text: '/agent-teams works in your main session — a subagent cannot start a team.' }
      }
      const goal = rawInput.trim()
      if (goal.length === 0 && attachments.length === 0) {
        return { kind: 'error', text: 'Tell /agent-teams what the team should do, e.g. "/agent-teams migrate auth to the new SDK".' }
      }
      const agentTeams = ctx?.get('agentTeams')
      if (agentTeams !== undefined && !agentTeams.isEnabled(agent)) {
        try {
          await agentTeams.setEnabled(agent, true, signal)
        } catch (error: unknown) {
          const detail = error instanceof Error ? error.message : String(error)
          return { kind: 'error', text: `Could not enable Agent Teams mode: ${detail}` }
        }
      }
      agent.steer(createUserMessage({
        content: [
          ...attachments,
          {
            type: 'text',
            text: goal.length === 0 ? BRIEF : `${BRIEF}\n\nRequest:\n${goal}`,
          },
        ] satisfies ContentBlock[],
        source: { kind: 'user' },
      }))
      return { kind: 'success', text: ACK }
    },
  }
}

/**
 * Register {@link teamCommand} into the row's context.
 * @param ctx - the row context; must carry `ctx.commands`.
 * @returns the exact disposer unregistering the command.
 */
export function installCommand(ctx: Context): () => void {
  return ctx.commands.register(teamCommand(ctx))
}
