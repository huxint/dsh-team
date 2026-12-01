/**
 * Deployment configuration for the lightweight `dsh-team` plugin row.
 *
 * @module dsh-team/config
 */

import z from '@deepseek-ai/schemastery'

/** Validated configuration for the team world plugin. */
export interface TeamWorldConfig {
  /** Recent inter-agent messages retained in the durable `teamActivity` projection. */
  readonly maxRecentMessages: number
}

/** Backward-compatible alias for consumers importing `TeamConfig`. */
export type TeamConfig = TeamWorldConfig

/** Loader schema: every field is defaulted so mounting needs zero config. */
export const Config: z<Partial<TeamWorldConfig>, TeamWorldConfig> = z.object({
  maxRecentMessages: z.number().step(1).min(1).max(1000).default(50),
})
