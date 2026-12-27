import { describe, expect, it } from "vitest";
import type { AgentEvent, CheckpointPayload } from "../../contracts/events.js";
import type { ComposeKinds } from "../../workflows/compose/vocabulary.js";
import { composeProjection } from "../../workflows/compose/projection.js";

const RUN = "8f9529a8-2451-4e6a-87fb-ac4803b11d17";

function event<K extends AgentEvent<ComposeKinds>["kind"]>(
  seq: number,
  kind: K,
  payload: Extract<AgentEvent<ComposeKinds>, { kind: K }>["payload"],
): AgentEvent<ComposeKinds> {
  return {
    run_id: RUN,
    run_kind: "compose",
    seq,
    ts: `2026-12-27T00:00:0${seq}Z`,
    kind,
    payload,
    schema_version: 1,
  } as AgentEvent<ComposeKinds>;
}

describe("compose run projection", () => {
  it("reports in progress while a workflow has remaining phases", () => {
    const projection = composeProjection(RUN, [
      event(0, "run", {
        run_kind: "compose",
        spec: { phases: [{ id: "evidence" }, { id: "report" }] },
        budgets: { max_calls: 20, max_cost_usd: 5, max_wall_ms: 60_000, max_park_ms: 60_000 },
        seed: RUN,
        tenant_id: null,
        started_by: "test",
      }),
      event(1, "phase", { phase_id: "evidence", agent: "investigator", name: "Evidence", answer: { summary: "Found evidence", handoff: "Report it" } }),
    ]);

    expect(projection).toMatchObject({
      status: "running",
      outcome: null,
      completed: 1,
      total: 2,
      iterations: 1,
      last_activity_at: "2026-12-27T00:00:01Z",
    });
  });

  it("reports a terminal outcome and reason", () => {
    const projection = composeProjection(RUN, [
      event(0, "terminal", { outcome: "completed", reason: "all phases ran" }),
    ]);

    expect(projection).toMatchObject({ status: "terminal", outcome: "completed", reason: "all phases ran" });
  });

  it("keeps an unanswered phase approval visible", () => {
    const checkpoint: CheckpointPayload = {
      checkpoint_id: "chk-containment",
      checkpoint_class: "phase_approval",
      question: "Approve containment?",
      raised_at: "2026-12-27T00:00:00Z",
    };
    const projection = composeProjection(RUN, [event(0, "checkpoint", checkpoint)]);

    expect(projection.status).toBe("waiting_approval");
    expect(projection.open_checkpoint).toMatchObject({ checkpoint_id: "chk-containment", question: "Approve containment?" });
  });
});
