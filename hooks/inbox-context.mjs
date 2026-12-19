#!/usr/bin/env node
/**
 * UserPromptSubmit hook: drain pending pi-cc-swarm worker messages and print
 * them to stdout. Claude Code adds plain stdout on exit 0 to the model's
 * context, so the orchestrator sees worker messages on the next prompt.
 */
import {
  drainInboxFile,
  formatItems,
  readStdinJson,
  resolveInbox,
} from "./lib.mjs";

const input = await readStdinJson();
const file = resolveInbox(input);
const items = drainInboxFile(file);

if (items.length) {
  process.stdout.write(formatItems(items) + "\n");
}
process.exit(0);
