import z from "@deepseek-ai/schemastery";
import { createUserMessage } from "@deepseek-ai/dsh-llm";
import { z as z$1 } from "zod";
//#region src/config.ts
/**
* Deployment configuration for the lightweight `dsh-team` plugin row.
*
* @module dsh-team/config
*/
/** Loader schema: every field is defaulted so mounting needs zero config. */
const Config = z.object({ maxRecentMessages: z.number().step(1).min(1).max(1e3).default(50) });
//#endregion
//#region src/command.ts
const BRIEF = "Pursue this request through an Agent Team rather than alone: break the work into clear tasks on the shared task board (team_task_create / team_task_update), launch named subagent teammates (subagent / subagent_fork) with disjoint write scopes and clear roles, coordinate them with send_message and list_agents, wait for required teammates to finish, and synthesize the verified result.";
const ACK = "Agent Teams mode is ready: the main session will assemble teammates and coordinate the shared task board.";
/**
* Build the `/agent-teams` slash command definition backed by native
* `ctx.agentTeams` (when loaded) and native subagent tools.
* @param ctx - plugin context used to read optional `ctx.agentTeams`.
* @returns the registrable command definition.
*/
function teamCommand(ctx) {
	return {
		name: "agent-teams",
		description: "Enable Agent Teams mode and hand a goal to a team of subagents coordinated through the shared task board. Everything after the command becomes the team's brief.",
		input: {
			hint: "<what the team should do>",
			attachments: true
		},
		async handler({ agent, rawInput, attachments, signal }) {
			if (agent.session.header.origin === "subagent") return {
				kind: "error",
				text: "/agent-teams works in your main session — a subagent cannot start a team."
			};
			const goal = rawInput.trim();
			if (goal.length === 0 && attachments.length === 0) return {
				kind: "error",
				text: "Tell /agent-teams what the team should do, e.g. \"/agent-teams migrate auth to the new SDK\"."
			};
			const agentTeams = ctx?.get("agentTeams");
			if (agentTeams !== void 0 && !agentTeams.isEnabled(agent)) try {
				await agentTeams.setEnabled(agent, true, signal);
			} catch (error) {
				return {
					kind: "error",
					text: `Could not enable Agent Teams mode: ${error instanceof Error ? error.message : String(error)}`
				};
			}
			agent.steer(createUserMessage({
				content: [...attachments, {
					type: "text",
					text: goal.length === 0 ? BRIEF : `${BRIEF}\n\nRequest:\n${goal}`
				}],
				source: { kind: "user" }
			}));
			return {
				kind: "success",
				text: ACK
			};
		}
	};
}
/**
* Register {@link teamCommand} into the row's context.
* @param ctx - the row context; must carry `ctx.commands`.
* @returns the exact disposer unregistering the command.
*/
function installCommand(ctx) {
	return ctx.commands.register(teamCommand(ctx));
}
//#endregion
//#region src/contract.ts
/** Empty activity view before any subagent communication has happened. */
const EMPTY_TEAM_ACTIVITY = { messages: [] };
//#endregion
//#region src/fold.ts
const MAX_PENDING_CALLS = 64;
const AGENT_MESSAGE_PREFIX = /^Agent\s+.+?\s+sent a message:\s*$/u;
const STARTED_SUBAGENT_PATTERN = /^started (?:background subagent job|subagent) (\S+)$/u;
function asRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function asText(value) {
	return typeof value === "string" && value.trim().length > 0 ? value.trim() : void 0;
}
function parseJsonObject(raw) {
	if (typeof raw !== "string") return asRecord(raw);
	try {
		return asRecord(JSON.parse(raw));
	} catch {
		return;
	}
}
/** Extract readable text from a message or tool-result content array. */
function extractText(content, skipAgentPrefix = false) {
	if (!Array.isArray(content)) return "";
	const parts = [];
	for (const block of content) {
		const record = asRecord(block);
		if (record?.["type"] !== "text") continue;
		const raw = typeof record["text"] === "string" ? record["text"] : "";
		if (skipAgentPrefix && parts.length === 0 && AGENT_MESSAGE_PREFIX.test(raw)) continue;
		const trimmed = raw.trim();
		if (trimmed.length > 0) parts.push(trimmed);
	}
	return parts.join("\n");
}
/** Resolve the actual subagent name reported by a settled delegation result. */
function startedSubagentName(meta, content) {
	const fromMeta = asText(asRecord(meta)?.["name"]);
	if (fromMeta !== void 0) return fromMeta;
	const text = extractText(content);
	return STARTED_SUBAGENT_PATTERN.exec(text)?.[1];
}
function appendMessage(messages, row, bound) {
	const next = [...messages, row];
	return next.length > bound ? next.slice(next.length - bound) : next;
}
function withPending(pending, callId, entry) {
	const keys = Object.keys(pending);
	const next = {};
	const start = keys.length >= MAX_PENDING_CALLS ? keys.length - MAX_PENDING_CALLS + 1 : 0;
	for (let index = start; index < keys.length; index += 1) {
		const key = keys[index];
		next[key] = pending[key];
	}
	next[callId] = entry;
	return next;
}
function withoutPending(pending, callId) {
	if (!(callId in pending)) return pending;
	const next = {};
	for (const [key, value] of Object.entries(pending)) if (key !== callId) next[key] = value;
	return next;
}
/** Build a PendingActivityCall from a native `send_message`, `subagent`, or `subagent_fork` invocation. */
function readOutboundCall(name, rawArgs) {
	if (name === "send_message") {
		const args = parseJsonObject(rawArgs);
		if (args === void 0) return void 0;
		const to = asText(args["agent"]) ?? asText(args["agent_id"]);
		const text = asText(args["message"]);
		if (to === void 0 || text === void 0) return void 0;
		return {
			kind: "message",
			to,
			text
		};
	}
	if (name === "subagent" || name === "subagent_fork") {
		const args = parseJsonObject(rawArgs);
		if (args === void 0) return void 0;
		const to = asText(args["name"]) ?? "";
		const text = asText(args["description"]) ?? asText(args["prompt"]);
		if (text === void 0) return void 0;
		return {
			kind: "delegated",
			to,
			text
		};
	}
}
/** Parse one inbound `user/message` source emitted by native subagent orchestration. */
function readInboundSource(source) {
	const record = asRecord(source);
	if (record === void 0) return void 0;
	const kind = record["kind"];
	if (kind === "agent-message") {
		const from = asText(record["senderSessionId"]);
		return from === void 0 ? void 0 : {
			from,
			kind: "message"
		};
	}
	if (kind === "subagent-settled") {
		const from = asText(record["senderSessionId"]);
		if (from === void 0) return void 0;
		const summary = asText(record["summary"]);
		return {
			from,
			kind: "settled",
			...summary === void 0 ? {} : { summary }
		};
	}
	if (kind === "team-message") {
		const from = asText(record["senderId"]) ?? asText(record["senderSessionId"]);
		return from === void 0 ? void 0 : {
			from,
			kind: "message"
		};
	}
}
/** Construct the initial empty fold state for one session. */
function emptyTeamActivityState(inheritedEventCount = 0) {
	return {
		inheritedEventCount,
		messages: EMPTY_TEAM_ACTIVITY.messages,
		pending: {}
	};
}
/**
* Fold one committed session event into {@link TeamActivityState}.
* Returns the exact input reference when the event does not affect team activity.
* @param state - state covering all prior events.
* @param event - next committed session event.
* @param bound - mailbox feed ceiling.
* @returns updated state, or `state` unchanged.
*/
function applyTeamActivityEvent(state, event, bound) {
	if (event.seq < state.inheritedEventCount) return state;
	if (event.type === "user/message") {
		const inbound = readInboundSource(event.data.source);
		if (inbound === void 0) return state;
		const text = inbound.kind === "settled" ? inbound.summary ?? extractText(event.data.content) : extractText(event.data.content, true);
		if (text.length === 0) return state;
		return {
			...state,
			messages: appendMessage(state.messages, {
				messageId: event.data.id,
				from: inbound.from,
				kind: inbound.kind,
				text,
				time: event.time
			}, bound)
		};
	}
	if (event.type === "tool/call") {
		const outbound = readOutboundCall(event.data.name, event.data.arguments);
		if (outbound === void 0) return state;
		return {
			...state,
			pending: withPending(state.pending, event.data.callId, outbound)
		};
	}
	if (event.type === "tool/result") {
		const toolResult = (Array.isArray(event.data.message?.content) ? event.data.message.content : []).find((block) => asRecord(block)?.["type"] === "tool_result");
		const callId = asText(toolResult?.["callId"]);
		if (callId === void 0) return state;
		const pending = state.pending[callId];
		if (pending === void 0) return state;
		const nextPending = withoutPending(state.pending, callId);
		if (event.data.error !== void 0 || toolResult?.["isError"] === true) return {
			...state,
			pending: nextPending
		};
		const to = pending.kind === "delegated" ? startedSubagentName(event.data.meta, toolResult?.["content"]) ?? pending.to : pending.to;
		if (to.length === 0) return {
			...state,
			pending: nextPending
		};
		return {
			...state,
			pending: nextPending,
			messages: appendMessage(state.messages, {
				messageId: callId,
				to,
				kind: pending.kind,
				text: pending.text,
				time: event.time
			}, bound)
		};
	}
	const rawEvent = event;
	if (rawEvent.type === "tool/ptc-dispatch") {
		const data = asRecord(rawEvent.data);
		if (data === void 0 || data["isError"] !== false) return state;
		const outbound = readOutboundCall(data["name"], data["arguments"]);
		if (outbound === void 0) return state;
		const messageId = asText(data["subCallId"]);
		if (messageId === void 0) return state;
		const to = outbound.kind === "delegated" ? startedSubagentName(void 0, data["content"]) ?? outbound.to : outbound.to;
		if (to.length === 0) return state;
		return {
			...state,
			messages: appendMessage(state.messages, {
				messageId,
				to,
				kind: outbound.kind,
				text: outbound.text,
				time: rawEvent.time
			}, bound)
		};
	}
	return state;
}
const cachedViews = /* @__PURE__ */ new WeakMap();
/**
* Project host fold state into its client wire view, preserving reference
* equality across internal `pending` transitions.
* @param state - current host fold state.
* @returns client-visible activity view.
*/
function teamActivityView(state) {
	if (state.messages.length === 0) return EMPTY_TEAM_ACTIVITY;
	let view = cachedViews.get(state.messages);
	if (view === void 0) {
		view = { messages: state.messages };
		cachedViews.set(state.messages, view);
	}
	return view;
}
/**
* Fold an entire session log into its client-visible {@link TeamActivityView}.
* @param events - session events in sequence order.
* @param bound - mailbox feed ceiling.
* @param inheritedEventCount - fork-inherited prefix length to skip.
* @returns folded activity view.
*/
function foldTeamActivity(events, bound, inheritedEventCount = 0) {
	let state = emptyTeamActivityState(inheritedEventCount);
	for (const event of events) state = applyTeamActivityEvent(state, event, bound);
	return teamActivityView(state);
}
//#endregion
//#region src/projection.ts
/**
* The `teamActivity` session-projection unit: folds native subagent messages,
* delegations, and settlement notices on the host so the browser voxel world
* can render live inter-agent communication without folding session events in
* the browser.
*
* @module dsh-team/projection
*/
const nonNegativeSafeInteger = z$1.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const messageSchema = z$1.object({
	messageId: z$1.string(),
	from: z$1.string().optional(),
	to: z$1.string().optional(),
	kind: z$1.union([
		z$1.literal("message"),
		z$1.literal("settled"),
		z$1.literal("delegated")
	]),
	text: z$1.string(),
	time: z$1.number()
});
const pendingCallSchema = z$1.object({
	kind: z$1.union([z$1.literal("message"), z$1.literal("delegated")]),
	to: z$1.string(),
	text: z$1.string()
});
const teamActivityViewSchema = z$1.object({ messages: z$1.array(messageSchema) });
const teamActivityStateSchema = z$1.object({
	inheritedEventCount: nonNegativeSafeInteger,
	messages: z$1.array(messageSchema),
	pending: z$1.record(z$1.string(), pendingCallSchema)
});
/**
* Build the `teamActivity` projection unit for one deployment's feed bound.
* @param maxRecentMessages - recent inter-agent messages retained per session.
* @returns the registrable projection unit.
*/
function teamActivityProjection(maxRecentMessages) {
	return {
		key: "teamActivity",
		stateSchema: teamActivityStateSchema,
		init: (_header, inheritedEventCount) => emptyTeamActivityState(inheritedEventCount),
		apply: (state, event) => applyTeamActivityEvent(state, event, maxRecentMessages),
		wire: {
			viewSchema: teamActivityViewSchema,
			view: teamActivityView,
			summary: false
		},
		stateVersion: 1
	};
}
//#endregion
//#region src/index.ts
const name = "team-world";
const inject = ["sessionProjections"];
/**
* Mount the lightweight host half: register the `teamActivity` projection and
* soft-register `/agent-teams` whenever `ctx.commands` is composed.
* @param ctx - plugin context carrying `sessionProjections`.
* @param config - validated plugin configuration.
*/
async function apply(ctx, config) {
	ctx.inject(["commands"], (commandCtx) => {
		commandCtx.effect(() => installCommand(commandCtx), "dsh-team: /agent-teams command");
	});
	await ctx.sessionProjections.register(teamActivityProjection(config.maxRecentMessages));
}
//#endregion
export { Config, EMPTY_TEAM_ACTIVITY, apply, applyTeamActivityEvent, emptyTeamActivityState, foldTeamActivity, inject, installCommand, name, teamActivityProjection, teamActivityView, teamCommand };
