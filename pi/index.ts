/**
 * pi-cc-swarm worker extension.
 *
 * Loaded into each pi worker that the pi-cc-swarm bridge spawns. It adds one
 * tool, `notify_parent`, which appends a short message to the bridge inbox
 * so the orchestrator (Claude Code) can see it and wake up.
 *
 * Outside a pi-cc-swarm worker (no PI_CC_SWARM_INBOX env), the extension is inert.
 */
import { appendFileSync } from "node:fs";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const INBOX = process.env.PI_CC_SWARM_INBOX;
const WORKER_ID = process.env.PI_CC_SWARM_WORKER_ID ?? "unknown";
const WORKER_NAME = process.env.PI_CC_SWARM_WORKER_NAME ?? "worker";

const NotifyParentParams = Type.Object({
	message: Type.String({
		description: "The message for the orchestrator. Keep it short and concrete.",
	}),
	kind: Type.Optional(
		Type.String({
			description: "Optional kind: question, milestone, blocker, info. Default: info.",
		}),
	),
});

export default function (pi: ExtensionAPI) {
	if (!INBOX) return;

	pi.registerTool({
		name: "notify_parent",
		label: "Notify parent",
		description:
			"Send a message to the orchestrator (Claude Code) that launched this pi-cc-swarm worker. " +
			"Use it for questions you need answered, blockers, or major milestones. " +
			"Your final answer is also reported automatically when the run settles.",
		promptSnippet: "Send a message or question to the orchestrator that launched this worker",
		promptGuidelines: [
			"Use notify_parent when you need a decision from the orchestrator, are blocked, or finish a major milestone. Keep the message short and concrete.",
			"Use notify_parent at most once per milestone or question. Do not use it for routine progress chatter.",
		],
		parameters: NotifyParentParams,

		async execute(_toolCallId, params) {
			const entry = {
				ts: Date.now(),
				workerId: WORKER_ID,
				workerName: WORKER_NAME,
				kind: params.kind ?? "info",
				text: String(params.message ?? ""),
				source: "notify_parent",
			};
			try {
				appendFileSync(INBOX, JSON.stringify(entry) + "\n");
			} catch (err) {
				return {
					content: [
						{
							type: "text",
							text: `Could not deliver message to parent: ${(err as Error).message}`,
						},
					],
					details: { delivered: false },
				};
			}
			return {
				content: [{ type: "text", text: "Message delivered to the orchestrator." }],
				details: { delivered: true, kind: entry.kind },
			};
		},
	});
}
