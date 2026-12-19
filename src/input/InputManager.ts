import Phaser from 'phaser';

export type ActionName = 'attack' | 'jump' | 'dash' | 'skill1' | 'skill2' | 'ult' | 'switch';

interface BufferedAction {
  action: ActionName;
  expiresAt: number;
}

export class InputManager {
  private keys: {
    left: Phaser.Input.Keyboard.Key[];
    right: Phaser.Input.Keyboard.Key[];
    down: Phaser.Input.Keyboard.Key[];
    jump: Phaser.Input.Keyboard.Key[];
    attack: Phaser.Input.Keyboard.Key[];
    dash: Phaser.Input.Keyboard.Key[];
    skill1: Phaser.Input.Keyboard.Key[];
    skill2: Phaser.Input.Keyboard.Key[];
    ult: Phaser.Input.Keyboard.Key[];
    switch: Phaser.Input.Keyboard.Key[];
  };

  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private attackHeldVirtual = false;
  private skill1HeldVirtual = false;
  private skill2HeldVirtual = false;
  private dashHeldVirtual = false;
  private skill2WasHeld = false;
  private skill2JustReleasedFlag = false;
  private attackWasHeld = false;
  private attackHoldStartMs = 0;
  private attackHoldTriggered = false;
  private skill1WasHeld = false;
  private skill1HoldStartMs = 0;
  private skill1HoldTriggered = false;
  private skill1TapReleasePendingUntil = 0;
  private buffer: BufferedAction[] = [];
  private readonly BUFFER_WINDOW_MS = 220;

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard;
    if (!kb) {
      throw new Error('Keyboard plugin is not available');
    }

    this.keys = {
      left: [
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      ],
      right: [
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      ],
      down: [
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      ],
      jump: [
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      ],
      attack: [kb.addKey(Phaser.Input.Keyboard.KeyCodes.J)],
      dash: [
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.K),
      ],
      skill1: [kb.addKey(Phaser.Input.Keyboard.KeyCodes.U)],
      skill2: [kb.addKey(Phaser.Input.Keyboard.KeyCodes.I)],
      ult: [kb.addKey(Phaser.Input.Keyboard.KeyCodes.O)],
      switch: [
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
        kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      ],
    };
  }

  public update(now: number): void {
    // Stamp any inter-frame virtual clicks/taps so their buffer starts on the first active gameplay frame
    for (const b of this.buffer) {
      if (b.expiresAt < 0) {
        b.expiresAt = now + this.BUFFER_WINDOW_MS;
      }
    }

    const isAttackHeld =
      this.attackHeldVirtual || this.keys.attack.some((k) => k.isDown);
    if (isAttackHeld) {
      if (!this.attackWasHeld) {
        this.attackWasHeld = true;
        this.attackHoldStartMs = performance.now();
        this.attackHoldTriggered = false;
      }
    } else {
      this.attackWasHeld = false;
      this.attackHoldStartMs = 0;
      this.attackHoldTriggered = false;
    }

    const isS1Held = this.isSkill1Held();
    if (isS1Held) {
      if (!this.skill1WasHeld) {
        this.skill1WasHeld = true;
        this.skill1HoldStartMs = performance.now();
        this.skill1HoldTriggered = false;
      }
    } else if (this.skill1WasHeld) {
      if (!this.skill1HoldTriggered) {
        this.skill1TapReleasePendingUntil = now + this.BUFFER_WINDOW_MS;
      }
      this.skill1WasHeld = false;
      this.skill1HoldStartMs = 0;
      this.skill1HoldTriggered = false;
    }

    const checkJustDown = (list: Phaser.Input.Keyboard.Key[], action: ActionName) => {
      for (const k of list) {
        if (Phaser.Input.Keyboard.JustDown(k)) {
          this.pushAction(action, now);
        }
      }
    };

    checkJustDown(this.keys.jump, 'jump');
    checkJustDown(this.keys.attack, 'attack');
    checkJustDown(this.keys.dash, 'dash');
    checkJustDown(this.keys.skill1, 'skill1');
    checkJustDown(this.keys.skill2, 'skill2');
    checkJustDown(this.keys.ult, 'ult');
    checkJustDown(this.keys.switch, 'switch');

    const isS2Held = this.isSkill2Held();
    if (isS2Held) {
      this.skill2WasHeld = true;
    } else if (this.skill2WasHeld) {
      this.skill2WasHeld = false;
      this.skill2JustReleasedFlag = true;
    }

    // Prune expired buffered inputs
    this.buffer = this.buffer.filter((b) => b.expiresAt >= now);
  }

  public setVirtualMoveX(value: number): void {
    this.virtualMoveX = Phaser.Math.Clamp(value, -1, 1);
  }

  /** Joystick vertical axis (+1 = pushed down); used for 「下＋跳」 platform drop-through */
  public setVirtualMoveY(value: number): void {
    this.virtualMoveY = Phaser.Math.Clamp(value, -1, 1);
  }

  public isDownHeld(): boolean {
    if (this.keys.down.some((k) => k.isDown)) return true;
    return this.virtualMoveY > 0.6;
  }

  public triggerVirtualAction(action: ActionName, _now: number): void {
    this.buffer.push({
      action,
      expiresAt: -1,
    });
    if (action === 'attack') {
      this.attackHeldVirtual = true;
    } else if (action === 'skill1') {
      this.skill1HeldVirtual = true;
    } else if (action === 'skill2') {
      this.skill2HeldVirtual = true;
    } else if (action === 'dash') {
      this.dashHeldVirtual = true;
    }
  }

  public releaseVirtualAttack(): void {
    this.attackHeldVirtual = false;
  }

  public releaseVirtualSkill1(): void {
    this.skill1HeldVirtual = false;
  }

  public releaseVirtualSkill2(): void {
    this.skill2HeldVirtual = false;
  }

  public isSkill2Held(): boolean {
    return this.skill2HeldVirtual || this.keys.skill2.some((k) => k.isDown);
  }

  public consumeSkill2Release(): boolean {
    if (this.skill2JustReleasedFlag) {
      this.skill2JustReleasedFlag = false;
      return true;
    }
    return false;
  }

  /** Continuous held duration (ms) of Attack key/button; returns 0 when not held. */
  public getAttackHoldDurationMs(): number {
    if (!this.isAttackHeld() || !this.attackWasHeld) return 0;
    return Math.max(0, performance.now() - this.attackHoldStartMs);
  }

  public releaseVirtualDash(): void {
    this.dashHeldVirtual = false;
  }

  public isAttackHeld(): boolean {
    return this.attackHeldVirtual || this.keys.attack.some((k) => k.isDown);
  }

  public isDashHeld(): boolean {
    return this.dashHeldVirtual || this.keys.dash.some((k) => k.isDown);
  }

  public isSkill1Held(): boolean {
    return this.skill1HeldVirtual || this.keys.skill1.some((k) => k.isDown);
  }

  /** Fires ONCE per hold once S1 has been held >= 280ms. */
  public isSkill1HoldTriggered(): boolean {
    if (!this.isSkill1Held()) {
      return false;
    }
    const wallNow = performance.now();
    if (!this.skill1WasHeld) {
      this.skill1WasHeld = true;
      this.skill1HoldStartMs = wallNow;
      this.skill1HoldTriggered = false;
    }
    if (!this.skill1HoldTriggered && wallNow - this.skill1HoldStartMs >= 280) {
      this.skill1HoldTriggered = true;
      this.skill1TapReleasePendingUntil = 0;
      return true;
    }
    return false;
  }

  public consumeSkill1TapRelease(now: number): boolean {
    if (this.skill1TapReleasePendingUntil >= now) {
      this.skill1TapReleasePendingUntil = 0;
      return true;
    }
    return false;
  }

  public getMoveX(): number {
    let kbX = 0;
    if (this.keys.left.some((k) => k.isDown)) kbX -= 1;
    if (this.keys.right.some((k) => k.isDown)) kbX += 1;
    if (kbX !== 0) return kbX;
    return Math.abs(this.virtualMoveX) > 0.15 ? this.virtualMoveX : 0;
  }

  public isHeavyAttackTriggered(_now: number): boolean {
    const isHeld =
      this.attackHeldVirtual || this.keys.attack.some((k) => k.isDown);
    if (!isHeld) {
      this.attackWasHeld = false;
      this.attackHoldStartMs = 0;
      this.attackHoldTriggered = false;
      return false;
    }
    const wallNow = performance.now();
    if (!this.attackWasHeld) {
      this.attackWasHeld = true;
      this.attackHoldStartMs = wallNow;
      this.attackHoldTriggered = false;
    }
    if (!this.attackHoldTriggered && wallNow - this.attackHoldStartMs >= 300) {
      this.attackHoldTriggered = true;
      return true;
    }
    return false;
  }

  /** 0..1 progress while holding Skill 1 toward its 280ms hold threshold */
  public getSkill1HoldProgress(): number {
    if (!this.isSkill1Held() || !this.skill1WasHeld || this.skill1HoldTriggered) return 0;
    const elapsed = performance.now() - this.skill1HoldStartMs;
    return elapsed <= 35 ? 0 : Phaser.Math.Clamp(elapsed / 280, 0, 1);
  }

  /** 0..1 progress while holding Attack toward its 300ms heavy-attack threshold */
  public getAttackHoldProgress(): number {
    const isHeld = this.attackHeldVirtual || this.keys.attack.some((k) => k.isDown);
    if (!isHeld || !this.attackWasHeld || this.attackHoldTriggered) return 0;
    const elapsed = performance.now() - this.attackHoldStartMs;
    return elapsed <= 45 ? 0 : Phaser.Math.Clamp(elapsed / 300, 0, 1);
  }

  public consumeAction(action: ActionName, now: number): boolean {
    const idx = this.buffer.findIndex(
      (b) => b.action === action && b.expiresAt >= now
    );
    if (idx >= 0) {
      this.buffer.splice(idx, 1);
      return true;
    }
    return false;
  }

  private pushAction(action: ActionName, now: number): void {
    this.buffer.push({
      action,
      expiresAt: now + this.BUFFER_WINDOW_MS,
    });
  }
}
