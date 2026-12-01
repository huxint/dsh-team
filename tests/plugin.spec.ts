/**
 * The lightweight host plugin row (`src/index.ts`): metadata, config schema,
 * async `sessionProjections.register`, and soft-injected `/agent-teams` command.
 *
 * @module dsh-team/tests/plugin
 */

import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { apply, Config, inject, name } from '../src/index.ts'
import { FakeCommands } from './harness.ts'

describe('plugin row', () => {
  it('declares its minimal native-integration seam', () => {
    expect(name).toBe('team-world')
    expect(inject).toEqual(['sessionProjections'])
  })

  it('registers teamActivity projection and optional /agent-teams command on apply', async () => {
    const ctx = new Context()
    const commands = new FakeCommands()
    const register = vi.fn(async (_unit: unknown) => await Promise.resolve(() => {}))
    ctx.provide('sessionProjections', { register } as never)
    ctx.provide('commands', commands as never)

    const scope = ctx.plugin({ name, inject, apply }, Config({}))
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(register).toHaveBeenCalledTimes(1)
    expect(register.mock.calls[0]?.[0]).toMatchObject({ key: 'teamActivity', stateVersion: 1 })
    expect(commands.registered.map(c => c.name)).toEqual(['agent-teams'])

    await scope.dispose()
    expect(commands.registered).toHaveLength(0)
  })
})

describe('config', () => {
  it('runs on defaults with zero required knobs', () => {
    expect(Config({})).toEqual({ maxRecentMessages: 50 })
  })

  it('accepts custom bounded values', () => {
    expect(Config({ maxRecentMessages: 120 })).toEqual({ maxRecentMessages: 120 })
  })

  it('rejects out-of-range or non-integer values', () => {
    expect(() => Config({ maxRecentMessages: 0 })).toThrow()
    expect(() => Config({ maxRecentMessages: 1001 })).toThrow()
    expect(() => Config({ maxRecentMessages: 12.5 })).toThrow()
  })
})
