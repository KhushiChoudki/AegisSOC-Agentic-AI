import type {
  AgentEvent,
  CheckpointPayload,
  OpenCheckpoint,
  ResolutionPayload,
  RunOutcome,
  TerminalPayload,
} from "../../contracts/events.js";
import type { SpendPayload } from "../../contracts/budget.js";
import { openCheckpoint } from "../../contracts/events.js";
import type { ComposeKinds, PhasePayload } from "./vocabulary.js";

export interface ComposeProjection {
  run_id: string;
  status: "running" | "waiting_approval" | "terminal";
  outcome: RunOutcome | null;
  reason: string;
  iterations: number;
  completed: number;
  total: number | null;
  cost_usd: number | null;
  last_activity_at: string | null;
  phases: PhasePayload[];
  open_checkpoint: OpenCheckpoint | null;
}

// A compose run is a sequence of authored phases. The daemon needs this fold to
// distinguish an active phase from a finished run and to keep its stale timer
// fresh while work is progressing.
export function composeProjection(
  runId: string,
  events: readonly AgentEvent<ComposeKinds>[],
): ComposeProjection {
  const phases: PhasePayload[] = [];
  const checkpoints: CheckpointPayload[] = [];
  const resolutions = new Set<string>();
  let terminal: TerminalPayload | null = null;
  let cost: number | null = null;
  let total: number | null = null;

  for (const event of events) {
    switch (event.kind) {
      case "run": {
        const spec = event.payload.spec as { phases?: unknown[] } | undefined;
        total = Array.isArray(spec?.phases) ? spec.phases.length : null;
        break;
      }
      case "phase":
        phases.push(event.payload as PhasePayload);
        break;
      case "spend": {
        const spent = (event.payload as SpendPayload).cost_usd;
        if (spent !== null) cost = (cost ?? 0) + spent;
        break;
      }
      case "checkpoint":
        checkpoints.push(event.payload as CheckpointPayload);
        break;
      case "resolution":
        resolutions.add((event.payload as ResolutionPayload).checkpoint_id);
        break;
      case "terminal":
        terminal = event.payload as TerminalPayload;
        break;
    }
  }

  const checkpoint = checkpoints.find((item) => !resolutions.has(item.checkpoint_id)) ?? null;
  return {
    run_id: runId,
    status: terminal !== null ? "terminal" : checkpoint !== null ? "waiting_approval" : "running",
    outcome: terminal?.outcome ?? null,
    reason: terminal?.reason ?? "",
    iterations: phases.length,
    completed: phases.length,
    total,
    cost_usd: cost,
    last_activity_at: events.at(-1)?.ts ?? null,
    phases,
    open_checkpoint: checkpoint === null ? null : openCheckpoint(checkpoint),
  };
}
