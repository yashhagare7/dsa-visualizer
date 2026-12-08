export interface AnimStage {
  durationMs: number;
  evaluate: (t: number) => void;
  statusText?: string;
}

export class StageTimeline {
  private stages: AnimStage[] = [];
  private stageIdx = 0;
  private stageStartMs = 0;
  private running = false;
  private onComplete?: () => void;
  private onStatus?: (text: string) => void;
  private lastStatusSent = "";

  public start(
    stages: AnimStage[],
    nowMs: number,
    opts?: { onComplete?: () => void; onStatus?: (text: string) => void }
  ): void {
    this.stages = stages;
    this.stageIdx = 0;
    this.stageStartMs = nowMs;
    this.running = stages.length > 0;
    this.onComplete = opts?.onComplete;
    this.onStatus = opts?.onStatus;
    this.lastStatusSent = "";
  }

  public cancel(): void {
    this.running = false;
    this.stages = [];
  }

  public isRunning(): boolean {
    return this.running;
  }

  /**
   * Advances timeline based on current RAF timestamp and speed multiplier.
   * Returns true if an active animation frame was evaluated.
   */
  public step(nowMs: number, speedMultiplier = 1): boolean {
    if (!this.running || this.stages.length === 0) return false;

    const speed = Math.max(0.25, speedMultiplier);
    while (this.stageIdx < this.stages.length) {
      const stage = this.stages[this.stageIdx];
      const dur = stage.durationMs / speed;
      const t = dur <= 0 ? 1 : Math.min(1, (nowMs - this.stageStartMs) / dur);

      if (stage.statusText && stage.statusText !== this.lastStatusSent) {
        this.lastStatusSent = stage.statusText;
        this.onStatus?.(stage.statusText);
      }

      if (t >= 1) {
        if (this.stageIdx === this.stages.length - 1) {
          stage.evaluate(1);
        }
        this.stageStartMs = dur > 0 ? this.stageStartMs + dur : nowMs;
        this.stageIdx += 1;
      } else {
        stage.evaluate(t);
        return true;
      }
    }

    this.running = false;
    const done = this.onComplete;
    this.onComplete = undefined;
    done?.();
    return false;
  }
}
