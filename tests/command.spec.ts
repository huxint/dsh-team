/**
 * The `/agent-teams` slash command: turns on native `agentTeams` mode (when
 * available) and steers the leader with the goal and native tool brief.
 *
 * @module dsh-team/tests/command
 */

import { Context } from '@deepseek-ai/cordis'
import type { CommandInvocation, CommandResult } from '@deepseek-ai/dsh-commands'
import { describe, expect, it } from 'vitest'
import { installCommand, teamCommand } from '../src/command.ts'
import { FakeAgentTeams, FakeCommands, fakeAgent, type FakeAgent } from './harness.ts'

const signal = new AbortController().signal

async function invoke(
  ctx: Context,
  agent: FakeAgent,
  rawInput: string,
  attachments: readonly unknown[] = [],
): Promise<CommandResult> {
  return await teamCommand(ctx).handler({
    commandId: 'cmd-1',
    agent: agent.agent,
    rawInput,
    attachments,
    signal,
  } as CommandInvocation)
}

describe('registration', () => {
  it('installs exactly one command under `agent-teams` and disposes cleanly', () => {
    const ctx = new Context()
    const commands = new FakeCommands()
    ctx.provide('commands', commands)
    const dispose = installCommand(ctx)
    expect(commands.registered).toHaveLength(1)
    expect(commands.registered[0]?.name).toBe('agent-teams')
    dispose()
    expect(commands.registered).toHaveLength(0)
  })
})

describe('handler', () => {
  it('enables native agentTeams mode and steers the leader with native tool instructions', async () => {
    const ctx = new Context()
    const teams = new FakeAgentTeams()
    ctx.provide('agentTeams', teams as never)
    const leader = fakeAgent('leader-1')

    const result = await invoke(ctx, leader, '  migrate auth to the new SDK  ')
    expect(result.kind).toBe('success')
    expect(teams.calls).toEqual([{ agentId: 'leader-1', enabled: true }])
    expect(leader.steered).toHaveLength(1)
    const text = leader.steered[0]!.content.find(block => block.type === 'text') as { text: string } | undefined
    expect(text?.text).toContain('subagent')
    expect(text?.text).toContain('team_task_create')
    expect(text?.text).toContain('migrate auth to the new SDK')
  })

  it('skips setEnabled when native agentTeams mode is already active', async () => {
    const ctx = new Context()
    const teams = new FakeAgentTeams()
    teams.enabled.add('leader-1')
    ctx.provide('agentTeams', teams as never)
    const leader = fakeAgent('leader-1')

    const result = await invoke(ctx, leader, 'ship it')
    expect(result.kind).toBe('success')
    expect(teams.calls).toEqual([])
    expect(leader.steered).toHaveLength(1)
  })

  it('returns an error without steering if enabling agentTeams fails', async () => {
    const ctx = new Context()
    const teams = new FakeAgentTeams()
    teams.failSetEnabled = new Error('team mode blocked')
    ctx.provide('agentTeams', teams as never)
    const leader = fakeAgent('leader-1')

    const result = await invoke(ctx, leader, 'ship it')
    expect(result).toEqual({ kind: 'error', text: expect.stringContaining('team mode blocked') })
    expect(leader.steered).toHaveLength(0)
  })

  it('still steers when agentTeams service is not mounted', async () => {
    const ctx = new Context()
    const leader = fakeAgent('leader-1')
    const result = await invoke(ctx, leader, 'refactor world')
    expect(result.kind).toBe('success')
    expect(leader.steered).toHaveLength(1)
  })

  it('refuses a bare invocation without steering anything', async () => {
    const ctx = new Context()
    const leader = fakeAgent('leader-1')
    const result = await invoke(ctx, leader, '   ')
    expect(result.kind).toBe('error')
    expect(leader.steered).toHaveLength(0)
  })

  it('refuses on a subagent transcript', async () => {
    const ctx = new Context()
    const member = fakeAgent('child-1', { parent: 'leader-1' })
    const result = await invoke(ctx, member, 'do something')
    expect(result.kind).toBe('error')
    expect(member.steered).toHaveLength(0)
  })

  it('lets a whitespace-only goal ride on accompanying attachments alone', async () => {
    const ctx = new Context()
    const leader = fakeAgent('leader-1')
    const image = { type: 'image' }
    const result = await invoke(ctx, leader, '  ', [image])
    expect(result.kind).toBe('success')
    expect(leader.steered).toHaveLength(1)
    expect(leader.steered[0]!.content[0]).toEqual(image)
  })
})
