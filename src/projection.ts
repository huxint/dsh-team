/**
 * The `teamActivity` session-projection unit: folds native subagent messages,
 * delegations, and settlement notices on the host so the browser voxel world
 * can render live inter-agent communication without folding session events in
 * the browser.
 *
 * @module dsh-team/projection
 */

import { z } from 'zod'
import type { ProjectionDefinition } from '@deepseek-ai/dsh-session-projection'
import type { TeamActivityView } from './contract.ts'
import {
  applyTeamActivityEvent,
  emptyTeamActivityState,
  teamActivityView,
  type TeamActivityState,
} from './fold.ts'

const nonNegativeSafeInteger = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)

const messageSchema = z.object({
  messageId: z.string(),
  from: z.string().optional(),
  to: z.string().optional(),
  kind: z.union([z.literal('message'), z.literal('settled'), z.literal('delegated')]),
  text: z.string(),
  time: z.number(),
})

const pendingCallSchema = z.object({
  kind: z.union([z.literal('message'), z.literal('delegated')]),
  to: z.string(),
  text: z.string(),
})

const teamActivityViewSchema = z.object({
  messages: z.array(messageSchema),
}) as unknown as z.ZodType<TeamActivityView>

const teamActivityStateSchema = z.object({
  inheritedEventCount: nonNegativeSafeInteger,
  messages: z.array(messageSchema),
  pending: z.record(z.string(), pendingCallSchema),
}) as unknown as z.ZodType<TeamActivityState>

/** Client-visible `teamActivity` projection unit definition. */
export type TeamActivityProjectionUnit =
  Omit<ProjectionDefinition<'teamActivity', TeamActivityState>, 'wire'>
  & { readonly wire: NonNullable<ProjectionDefinition<'teamActivity', TeamActivityState>['wire']> }

/**
 * Build the `teamActivity` projection unit for one deployment's feed bound.
 * @param maxRecentMessages - recent inter-agent messages retained per session.
 * @returns the registrable projection unit.
 */
export function teamActivityProjection(maxRecentMessages: number): TeamActivityProjectionUnit {
  return {
    key: 'teamActivity',
    stateSchema: teamActivityStateSchema,
    init: (_header, inheritedEventCount) => emptyTeamActivityState(inheritedEventCount),
    apply: (state, event) => applyTeamActivityEvent(state, event, maxRecentMessages),
    wire: {
      viewSchema: teamActivityViewSchema,
      view: teamActivityView,
      summary: false,
    },
    stateVersion: 1,
  }
}
