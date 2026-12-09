export interface AnimStage {
  durationMs: number;
  evaluate: (t: number) => void;
  statusText?: string;
}

export interface TimelineState {
  currentStep: number;
  totalSteps: number;
  isRunning: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  canStepBackward: boolean;
  canStepForward: boolean;
}

export class StageTimeline {
  private stages: AnimStage[] = [];
  private stageIdx = 0;
  private stageElapsedMs = 0;
  private lastNowMs: number | null = null;
  private running = false;
  private paused = false;
  private completed = false;
  private singleStepTarget: number | null = null;
  private onComplete?: () => void;
  private onStatus?: (text: string) => void;
  private onStateChange?: (state: TimelineState) => void;
  private lastStatusSent = "";

  public setStateListener(listener?: (state: TimelineState) => void): void {
    this.onStateChange = listener;
  }

  public getState(): TimelineState {
    const totalSteps = this.stages.length;
    const currentStep = totalSteps > 0 ? Math.min(totalSteps, this.stageIdx + 1) : 0;
    const lastIdx = totalSteps - 1;
    const lastStageDur = totalSteps > 0 ? this.stages[lastIdx].durationMs : 0;
    const atEndOfLastStage =
      totalSteps > 0 &&
      this.stageIdx >= lastIdx &&
      (this.completed || (this.paused && this.stageElapsedMs >= lastStageDur));

    return {
      currentStep,
      totalSteps,
      isRunning: this.running,
      isPaused: this.paused,
      isCompleted: this.completed,
      canStepBackward: totalSteps > 0 && this.stageIdx > 0,
      canStepForward: totalSteps > 0 && !atEndOfLastStage,
    };
  }

  private emitState(): void {
    this.onStateChange?.(this.getState());
  }

  public start(
    stages: AnimStage[],
    nowMs: number,
    opts?: { onComplete?: () => void; onStatus?: (text: string) => void }
  ): void {
    const startPaused = this.paused;
    this.stages = stages;
    this.stageIdx = 0;
    this.stageElapsedMs = 0;
    this.lastNowMs = nowMs;
    this.completed = false;
    this.onComplete = opts?.onComplete;
    this.onStatus = opts?.onStatus;
    this.lastStatusSent = "";

    if (stages.length === 0) {
      this.running = false;
      this.singleStepTarget = null;
      this.emitState();
      return;
    }

    if (startPaused) {
      this.paused = false;
      this.running = true;
      this.singleStepTarget = 0;
      const first = stages[0];
      if (first.statusText) {
        this.lastStatusSent = first.statusText;
        this.onStatus?.(first.statusText);
      }
      first.evaluate(0);
    } else {
      this.paused = false;
      this.running = true;
      this.singleStepTarget = null;
    }
    this.emitState();
  }

  public cancel(opts?: { clearPaused?: boolean }): void {
    this.running = false;
    this.stages = [];
    this.stageIdx = 0;
    this.stageElapsedMs = 0;
    this.lastNowMs = null;
    this.completed = false;
    this.singleStepTarget = null;
    this.lastStatusSent = "";
    if (opts?.clearPaused) {
      this.paused = false;
    }
    this.emitState();
  }

  public isRunning(): boolean {
    return this.running;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  /**
   * True when a timeline frame is paused and should stay frozen instead of falling back to idle pulse.
   */
  public isHoldingFrame(): boolean {
    return this.paused && this.stages.length > 0;
  }

  public togglePause(): void {
    if (this.running && !this.paused) {
      this.paused = true;
      this.running = false;
      this.lastNowMs = null;
      this.singleStepTarget = null;
      this.emitState();
      return;
    }

    if (this.paused) {
      if (this.stages.length === 0) {
        this.paused = false;
        this.emitState();
        return;
      }
      const curStage = this.stages[this.stageIdx];
      const atStageEnd = curStage ? this.stageElapsedMs >= curStage.durationMs : true;
      if (atStageEnd && this.stageIdx >= this.stages.length - 1) {
        this.replay();
        return;
      }
      if (atStageEnd && this.stageIdx < this.stages.length - 1) {
        this.stageIdx += 1;
        this.stageElapsedMs = 0;
      }
      this.paused = false;
      this.running = true;
      this.lastNowMs = null;
      this.singleStepTarget = null;
      this.emitState();
      return;
    }

    if (this.stages.length === 0) {
      this.paused = true;
      this.emitState();
      return;
    }

    if (this.completed) {
      this.replay();
    }
  }

  public replay(): void {
    if (this.stages.length === 0) return;
    this.stageIdx = 0;
    this.stageElapsedMs = 0;
    this.lastNowMs = null;
    this.paused = false;
    this.completed = false;
    this.running = true;
    this.singleStepTarget = null;
    this.lastStatusSent = "";
    this.emitState();
  }

  public stepForward(): boolean {
    if (this.stages.length === 0) return false;
    const lastIdx = this.stages.length - 1;

    if (this.stageIdx < lastIdx) {
      this.stageIdx += 1;
      this.stageElapsedMs = 0;
      this.lastNowMs = null;
      this.completed = false;
      this.paused = false;
      this.running = true;
      this.singleStepTarget = this.stageIdx;
      this.lastStatusSent = "";
      const stage = this.stages[this.stageIdx];
      if (stage.statusText) {
        this.lastStatusSent = stage.statusText;
        this.onStatus?.(stage.statusText);
      }
      stage.evaluate(0);
      this.emitState();
      return true;
    }

    const stage = this.stages[lastIdx];
    if (!this.completed && (!this.paused || this.stageElapsedMs < stage.durationMs)) {
      if (stage.statusText && stage.statusText !== this.lastStatusSent) {
        this.lastStatusSent = stage.statusText;
        this.onStatus?.(stage.statusText);
      }
      stage.evaluate(1);
      this.stageElapsedMs = stage.durationMs;
      this.running = false;
      this.paused = true;
      this.lastNowMs = null;
      this.singleStepTarget = null;
      this.emitState();
      return true;
    }

    return false;
  }

  public stepBackward(): boolean {
    if (this.stages.length === 0 || this.stageIdx <= 0) return false;

    this.stageIdx -= 1;
    this.stageElapsedMs = 0;
    this.lastNowMs = null;
    this.completed = false;
    this.paused = false;
    this.running = true;
    this.singleStepTarget = this.stageIdx;
    this.lastStatusSent = "";
    const stage = this.stages[this.stageIdx];
    if (stage.statusText) {
      this.lastStatusSent = stage.statusText;
      this.onStatus?.(stage.statusText);
    }
    stage.evaluate(0);
    this.emitState();
    return true;
  }

  /**
   * Advances timeline based on current RAF timestamp and speed multiplier.
   * Returns true if an active animation frame was evaluated.
   */
  public step(nowMs: number, speedMultiplier = 1): boolean {
    if (!this.running || this.paused || this.stages.length === 0) return false;

    const speed = Math.max(0.25, speedMultiplier);
    if (this.lastNowMs === null) {
      this.lastNowMs = nowMs;
    }
    const dt = Math.max(0, nowMs - this.lastNowMs) * speed;
    this.lastNowMs = nowMs;
    this.stageElapsedMs += dt;

    while (this.stageIdx < this.stages.length) {
      const stage = this.stages[this.stageIdx];
      const t = stage.durationMs <= 0 ? 1 : Math.min(1, this.stageElapsedMs / stage.durationMs);

      if (stage.statusText && stage.statusText !== this.lastStatusSent) {
        this.lastStatusSent = stage.statusText;
        this.onStatus?.(stage.statusText);
      }

      if (t >= 1) {
        if (this.singleStepTarget !== null && this.stageIdx >= this.singleStepTarget) {
          stage.evaluate(1);
          this.stageElapsedMs = stage.durationMs;
          this.running = false;
          this.paused = true;
          this.lastNowMs = null;
          this.singleStepTarget = null;
          this.emitState();
          return true;
        }

        if (this.stageIdx === this.stages.length - 1) {
          stage.evaluate(1);
        }
        this.stageElapsedMs = Math.max(0, this.stageElapsedMs - stage.durationMs);
        this.stageIdx += 1;
        if (this.stageIdx < this.stages.length) {
          this.emitState();
        }
      } else {
        stage.evaluate(t);
        return true;
      }
    }

    this.stageIdx = Math.max(0, this.stages.length - 1);
    this.stageElapsedMs = this.stages[this.stageIdx]?.durationMs ?? 0;
    this.running = false;
    this.paused = false;
    this.completed = true;
    this.lastNowMs = null;
    this.singleStepTarget = null;
    this.emitState();
    this.onComplete?.();
    return false;
  }
}
