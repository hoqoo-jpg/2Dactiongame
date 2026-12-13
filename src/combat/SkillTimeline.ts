import Phaser from 'phaser';

export interface SkillBeat {
  atMs: number;
  label?: string;
  run: () => void;
}

export class SkillTimelineHandle {
  private timers: Phaser.Time.TimerEvent[] = [];
  private cleanups: Array<() => void> = [];
  private canceled = false;

  public get isCanceled(): boolean {
    return this.canceled;
  }

  public addTimer(timer: Phaser.Time.TimerEvent): void {
    if (this.canceled) {
      timer.remove(false);
      return;
    }
    this.timers.push(timer);
  }

  public onCancel(fn: () => void): void {
    if (this.canceled) return;
    this.cleanups.push(fn);
  }

  public cancel(): void {
    if (this.canceled) return;
    this.canceled = true;
    for (const timer of this.timers) {
      timer.remove(false);
    }
    this.timers = [];
    for (const fn of this.cleanups) {
      fn();
    }
    this.cleanups = [];
  }
}

export function runSkillTimeline(
  scene: Phaser.Scene,
  beats: readonly SkillBeat[],
  onCancel?: () => void
): SkillTimelineHandle {
  const handle = new SkillTimelineHandle();
  if (onCancel) {
    handle.onCancel(onCancel);
  }

  for (const beat of beats) {
    if (beat.atMs <= 0) {
      if (!handle.isCanceled && scene.scene.isActive()) {
        beat.run();
      }
      continue;
    }
    const timer = scene.time.delayedCall(beat.atMs, () => {
      if (handle.isCanceled || !scene.scene.isActive()) return;
      beat.run();
    });
    handle.addTimer(timer);
  }

  return handle;
}
