import { describe, expect, it } from "vitest";
import type { RunSpec } from "../../core/spec.js";
import { brief } from "../../workflows/compose/workflow.js";

const spec = {
  name: "Cloud incident",
  prompt: "Investigate suspicious cloud activity.",
  objectives: ["Find the affected resources."],
  narrative: "Long operator documentation that is not execution guidance.".repeat(40),
  digest: { phase_window: 4 },
} as unknown as RunSpec;

describe("the context sent to a compose phase", () => {
  it("does not repeat the operator narrative on every model call", () => {
    const context = brief(spec, []);

    expect(context).toContain(spec.prompt);
    expect(context).not.toContain(spec.narrative);
    expect(context).not.toContain(spec.objectives[0]);
  });
});
