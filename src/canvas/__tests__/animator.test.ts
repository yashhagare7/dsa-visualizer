import { describe, expect, it, vi } from "vitest";
import { AnimStage, StageTimeline, TimelineState } from "../animator";

function makeStages(count: number, durationMs = 200): {
  stages: AnimStage[];
  evals: Array<{ idx: number; t: number }>;
} {
  const evals: Array<{ idx: number; t: number }> = [];
  const stages: AnimStage[] = Array.from({ length: count }, (_, idx) => ({
    durationMs,
    statusText: `Step ${idx + 1} status`,
    evaluate: (t) => {
      evals.push({ idx, t });
    },
  }));
  return { stages, evals };
}

describe("StageTimeline (Pause, Step Forward/Backward, Step Count)", () => {
  it("reports 0/0 steps when idle", () => {
    const timeline = new StageTimeline();
    expect(timeline.getState()).toEqual({
      currentStep: 0,
      totalSteps: 0,
      isRunning: false,
      isPaused: false,
      isCompleted: false,
      canStepBackward: false,
      canStepForward: false,
    });
  });

  it("tracks currentStep and totalSteps through continuous completion", () => {
    const timeline = new StageTimeline();
    const states: TimelineState[] = [];
    timeline.setStateListener((s) => states.push(s));

    const { stages } = makeStages(3, 200);
    const onComplete = vi.fn();
    const onStatus = vi.fn();

    timeline.start(stages, 1000, { onComplete, onStatus });
    expect(timeline.getState().currentStep).toBe(1);
    expect(timeline.getState().totalSteps).toBe(3);

    expect(timeline.step(1100, 1)).toBe(true); // stage 0, t=0.5
    expect(timeline.getState().currentStep).toBe(1);

    expect(timeline.step(1250, 1)).toBe(true); // stage 1, t=0.25
    expect(timeline.getState().currentStep).toBe(2);

    expect(timeline.step(1450, 1)).toBe(true); // stage 2, t=0.25
    expect(timeline.getState().currentStep).toBe(3);

    expect(timeline.step(1700, 1)).toBe(false); // finished
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onStatus).toHaveBeenCalledTimes(3);

    const endState = timeline.getState();
    expect(endState.currentStep).toBe(3);
    expect(endState.totalSteps).toBe(3);
    expect(endState.isCompleted).toBe(true);
    expect(endState.canStepBackward).toBe(true);
    expect(endState.canStepForward).toBe(false);
    expect(states.length).toBeGreaterThanOrEqual(4);
  });

  it("pauses mid-stage and resumes from exact progress without jumping on speed change", () => {
    const timeline = new StageTimeline();
    const { stages, evals } = makeStages(2, 400);

    timeline.start(stages, 1000);
    timeline.step(1200, 1); // t = 0.5
    expect(evals[evals.length - 1]).toEqual({ idx: 0, t: 0.5 });

    timeline.togglePause();
    expect(timeline.isPaused()).toBe(true);
    expect(timeline.isHoldingFrame()).toBe(true);
    expect(timeline.step(5000, 2)).toBe(false);

    // Resume at 2x speed: should start from t = 0.5, not jump
    timeline.togglePause();
    expect(timeline.isPaused()).toBe(false);
    timeline.step(5000, 2);
    expect(evals[evals.length - 1]).toEqual({ idx: 0, t: 0.5 });

    // +50ms at 2x = +100ms virtual -> 300/400 = 0.75
    timeline.step(5050, 2);
    expect(evals[evals.length - 1]).toEqual({ idx: 0, t: 0.75 });
  });

  it("steps backward and forward 1 step at a time and pauses at each step end", () => {
    const timeline = new StageTimeline();
    const { stages, evals } = makeStages(3, 200);
    const onComplete = vi.fn();
    const onStatus = vi.fn();

    timeline.start(stages, 1000, { onComplete, onStatus });
    timeline.step(1700, 1); // complete all 3 steps
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(timeline.getState().currentStep).toBe(3);

    // Step backward from 3/3 -> 2/3
    expect(timeline.stepBackward()).toBe(true);
    expect(timeline.getState().currentStep).toBe(2);
    expect(onStatus).toHaveBeenLastCalledWith("Step 2 status");

    timeline.step(2000, 1);
    timeline.step(2250, 1); // reaches t=1 of stage 1 and pauses
    expect(evals[evals.length - 1]).toEqual({ idx: 1, t: 1 });
    expect(timeline.isPaused()).toBe(true);
    expect(timeline.getState().currentStep).toBe(2);

    // Step backward from 2/3 -> 1/3
    expect(timeline.stepBackward()).toBe(true);
    expect(timeline.getState().currentStep).toBe(1);
    expect(timeline.getState().canStepBackward).toBe(false);
    expect(timeline.stepBackward()).toBe(false);

    // Finish step 1 animation and pause
    timeline.step(2300, 1);
    timeline.step(2550, 1);
    expect(timeline.isPaused()).toBe(true);
    expect(timeline.getState().currentStep).toBe(1);

    // Step forward 1/3 -> 2/3
    expect(timeline.stepForward()).toBe(true);
    expect(timeline.getState().currentStep).toBe(2);
    timeline.step(2600, 1);
    timeline.step(2850, 1);
    expect(timeline.isPaused()).toBe(true);
    expect(timeline.getState().currentStep).toBe(2);

    // Step forward 2/3 -> 3/3
    expect(timeline.stepForward()).toBe(true);
    expect(timeline.getState().currentStep).toBe(3);
    timeline.step(2900, 1);
    timeline.step(3150, 1);
    expect(timeline.isPaused()).toBe(true);
    expect(timeline.getState().canStepForward).toBe(false);
    expect(timeline.stepForward()).toBe(false);
  });

  it("arms step-by-step pause when toggled while idle and resets on cancel({ clearPaused: true })", () => {
    const timeline = new StageTimeline();
    timeline.togglePause(); // arm step mode
    expect(timeline.isPaused()).toBe(true);
    expect(timeline.isHoldingFrame()).toBe(false);

    const { stages } = makeStages(2, 200);
    timeline.start(stages, 1000);
    expect(timeline.getState().currentStep).toBe(1);
    expect(timeline.getState().totalSteps).toBe(2);

    // Plays step 1 and pauses automatically at end of step 1
    timeline.step(1250, 1);
    expect(timeline.isPaused()).toBe(true);
    expect(timeline.getState().currentStep).toBe(1);
    expect(timeline.getState().canStepForward).toBe(true);

    timeline.cancel({ clearPaused: true });
    expect(timeline.isPaused()).toBe(false);
    expect(timeline.getState().totalSteps).toBe(0);
  });
});
