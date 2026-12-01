/**
 * Type table augmentation for the read-only `teamActivity` session projection.
 * Intentionally does NOT declare custom message sources or session events so it
 * never collides with `@deepseek-ai/dsh-agent-team` or `@deepseek-ai/dsh-subagent`.
 *
 * @module dsh-team/types
 */

import type { TeamActivityView } from './contract.ts'
import type { TeamActivityState } from './fold.ts'

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    /**
     * Bounded inter-agent mailbox & delegation activity folded from native
     * `send_message`, `subagent`, `subagent_fork`, `agent-message`, and
     * `subagent-settled` records on a session log.
     */
    teamActivity: TeamActivityView
  }

  interface SessionProjectionStateMap {
    /** Host-side checkpoint state for the `teamActivity` projection unit. */
    teamActivity: TeamActivityState
  }
}

export type {}
