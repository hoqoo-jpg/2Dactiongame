import Phaser from 'phaser';
import { SkillTimelineHandle, runSkillTimeline } from '../combat/SkillTimeline';
import type { EnemyUnit } from '../entities/EnemyUnit';
import { CharacterContext } from './CharacterContext';
import { CharacterController, SuperArmorConfig, SwingTrailMode } from './CharacterController';
import { CharacterHudSlice, HeroAnimKey, hexToNumber } from './types';

interface ActiveVortex {
  sprite: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  vx: number;
  remainingMs: number;
  tickCd: number;
  dmgPerTick: number;
  inImmortal: boolean;
  qinGained: number;
  qinCap: number;
}

const TIAN_XIN_DURATION_MS = 8000;

export class QingxiaoController implements CharacterController {
  public readonly id = 'qingxiao' as const;

  private qinHeart = 0;
  private swordSoul = 0;
  private heartSwordIntent = 0;
  private spiritActiveUntil = 0;
  /** 單次曇體仙身已透過命中延長的毫秒數（上限 2000ms） */
  private spiritExtendedMs = 0;
  /** 追蹤是否正處於曇體仙身中，用於 8s 自然到期時觸發保底天鈞或能量返還 */
  private immortalActiveFlag = false;
  /** 仙身狀態施放必殺技時凍結剩餘秒數，結束後原樣歸還防吞秒數 */
  private ultFrozenSpiritRemainMs = 0;
  /** 「天心空明」雙能量條獲取速度 ×1.5 結束時間 */
  private tianXinUntil = 0;

  private attackComboStep = 0;
  private airComboStep = 0;
  private attackComboWindowUntil = 0;
  /** 地面 A4 起手時間（前 180ms 內按 U 仍寬容取消並觸發凌霄） */
  private a4StartTime = 0;
  private s1LingXiaoReadyAt = 0;
  private s1AirReadyAt = 0;
  /** 常態未滿雙槽時技能二《調律・易弦》獨立冷卻（4.5s） */
  private tuneSkillReadyAt = 0;
  private afterJudgementA4Until = 0;
  private afterAir3A3Until = 0;
  private dodgeCounterWindowUntil = 0;
  private airPlungeActive = false;
  private activeVortices: ActiveVortex[] = [];

  private surfSword: Phaser.GameObjects.Image | null = null;
  private surfTrailGfx: Phaser.GameObjects.Graphics | null = null;
  private surfTrailPoints: Array<{ x: number; y: number }> = [];
  private immortalAuraSprite: Phaser.GameObjects.Sprite | null = null;
  private immortalQiBackGfx: Phaser.GameObjects.Graphics | null = null;
  private immortalQiFrontGfx: Phaser.GameObjects.Graphics | null = null;
  private spiritTrailGfx: Phaser.GameObjects.Graphics | null = null;
  private spiritOrb: Phaser.GameObjects.Container | null = null;
  private spiritRingBack: Phaser.GameObjects.Image | null = null;
  private spiritBlades: Phaser.GameObjects.Image[] = [];
  private spiritBladeTrails: Array<Array<{ x: number; y: number }>> = [[], [], []];
  private spiritBobPhase = 0;
  private immortalMoteTimer = 0;
  private immortalRippleTimer = 0;
  private lastSpiritAnchorX = 0;
  private lastSpiritAnchorY = 0;
  private playingTianJunFinisher = false;
  private pendingImmortalTransform = false;
  private introSkill1Boost = false;
  private gentleHoverUntil = 0;
  private gentleHoverOffsetY = 72;
  private activeSkill1Timeline: SkillTimelineHandle | null = null;
  private activeUltTimeline: SkillTimelineHandle | null = null;

  public init(ctx: CharacterContext): void {
    this.surfTrailGfx = ctx.scene.add
      .graphics()
      .setDepth(8.9)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.surfSword = ctx.scene.add
      .image(ctx.playerX, ctx.groundY, 'vfx_qingxiao_sword')
      .setScale(0.288)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setDepth(9)
      .setVisible(false);

    this.immortalAuraSprite = ctx.scene.add
      .sprite(ctx.playerX, ctx.groundY, 'hero_qingxiao')
      .setOrigin(0.5, ctx.feetOriginY)
      .setScale(ctx.baseScale * 1.055)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x7dd3fc)
      .setAlpha(0.11)
      .setDepth(9.5)
      .setVisible(false);

    this.ensureUprightGiantSwordTexture(ctx);
  }

  public onEnterActive(ctx: CharacterContext, _now: number): void {
    ctx.soundMgr.setProfile(ctx.config.soundProfile);
    this.attackComboStep = 0;
    this.airComboStep = 0;
    this.afterJudgementA4Until = 0;
    this.afterAir3A3Until = 0;
    this.dodgeCounterWindowUntil = 0;
    this.airPlungeActive = false;
    this.surfTrailPoints = [];
    this.surfTrailGfx?.clear();
    this.playingTianJunFinisher = false;
    this.pendingImmortalTransform = false;
    this.introSkill1Boost = false;
    this.gentleHoverUntil = 0;
    this.ultFrozenSpiritRemainMs = 0;
    this.a4StartTime = 0;
  }

  public onExitActive(ctx: CharacterContext, _now: number): void {
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    this.activeUltTimeline?.cancel();
    this.activeUltTimeline = null;
    this.ultFrozenSpiritRemainMs = 0;
    this.immortalActiveFlag = false;
    this.spiritExtendedMs = 0;
    this.a4StartTime = 0;
    this.afterJudgementA4Until = 0;
    this.afterAir3A3Until = 0;
    this.dodgeCounterWindowUntil = 0;
    this.airPlungeActive = false;
    this.cleanupVortices();
    this.surfTrailPoints = [];
    this.surfTrailGfx?.clear();
    this.playingTianJunFinisher = false;
    this.pendingImmortalTransform = false;
    this.introSkill1Boost = false;
    this.gentleHoverUntil = 0;
    ctx.setHeroForm('base');
    this.surfSword?.setVisible(false);
    this.immortalAuraSprite?.setVisible(false);
    this.cleanupSpiritOrb();
  }

  public update(ctx: CharacterContext, now: number, delta: number, onFloor: boolean): void {
    if (this.activeSkill1Timeline && !ctx.isAttacking) {
      this.activeSkill1Timeline.cancel();
      this.activeSkill1Timeline = null;
    }
    if (this.ultFrozenSpiritRemainMs > 0 && this.activeUltTimeline) {
      this.spiritActiveUntil = now + this.ultFrozenSpiritRemainMs;
    }
    if (now < this.gentleHoverUntil) {
      const targetCenterY =
        ctx.groundY -
        (ctx.playerBody.height / 2 + this.gentleHoverOffsetY) +
        Math.sin(now * 0.008) * 5;
      ctx.playerBody.setVelocityX(0);
      ctx.playerBody.setVelocityY((targetCenterY - ctx.playerBody.center.y) * 9);
    }
    this.updateVortices(ctx, now, delta);
    this.updateSurfSword(ctx, now, onFloor);
    this.updateSpiritCompanion(ctx, now, delta);
  }

  public getGravityScale(ctx: CharacterContext, now: number, onFloor: boolean): number {
    if (now < this.gentleHoverUntil) return 0.0;
    if (onFloor) return 1.0;
    const air = ctx.config.airPhysics;
    const vy = ctx.playerBody.velocity.y;
    // Never apply floaty low-gravity while strongly ascending (prevents balloon jumps & updraft overshoot)
    if (now < ctx.lowGravityUntil && vy >= -80) return air.airAttackGravityScale;
    if (now < this.spiritActiveUntil) {
      return vy < -80 ? air.airGravityScale : air.immortalGravityScale;
    }
    return air.airGravityScale;
  }

  public getSuperArmorConfig(now: number): SuperArmorConfig {
    return {
      active: now < this.spiritActiveUntil,
      damageMultiplier: 0.65,
      flashColor: 0x5eead4,
    };
  }

  public getHitSparkColors(): { primary: number; secondary: number } {
    return { primary: 0xfef08a, secondary: 0x5eead4 };
  }

  public getDashTint(): number {
    return 0x5eead4;
  }

  public getSwingTrailMode(
    animKey: HeroAnimKey,
    _now: number
  ): { mode: SwingTrailMode; textureKey?: string } {
    if (animKey === 'atk1' || animKey === 'atk4') {
      return { mode: 'none' };
    }
    return { mode: 'textured_blade', textureKey: 'vfx_qingxiao_slash' };
  }

  public onLand(ctx: CharacterContext, now: number): void {
    this.airComboStep = 0;
    if (this.airPlungeActive) {
      this.airPlungeActive = false;
      const inImmortal = now < this.spiritActiveUntil;
      ctx.setAttacking(false);
      ctx.playerBody.setVelocityX(0);
      ctx.soundMgr.playSlash(4);
      ctx.scene.cameras.main.shake(150, 0.01);
      ctx.spawnRingVfx(ctx.playerX, ctx.playerBottomY - 10, 0x5eead4, 1.45);
      ctx.spawnGroundDust(ctx.playerX, ctx.playerBottomY, 10, 95);
      this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 26, ctx.playerBottomY - 46, 0x7dd3fc, 1.45, 78);
      const hit = ctx.checkAoeHitAt(
        ctx.playerX,
        ctx.playerBottomY - 56,
        165,
        112,
        inImmortal ? 105 : 84,
        34,
        ctx.facing * 170,
        -190,
        80
      );
      if (hit) {
        if (inImmortal) {
          this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 25);
          this.extendImmortalOnHit(now);
        } else {
          this.addSwordSoul(25, now);
        }
      }
      if (ctx.hasHeroAnim('idle')) {
        ctx.playHeroAnim('idle', -1);
      }
    }
    if (now <= this.afterAir3A3Until) {
      this.afterAir3A3Until = Math.max(this.afterAir3A3Until, now + 850);
    }
  }

  public onAirDashJump(ctx: CharacterContext, now: number): boolean {
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    this.airPlungeActive = true;
    ctx.setLowGravityUntil(0);
    ctx.setAttacking(true);
    ctx.grantInvul(220);
    ctx.startAfterimageTrail(260, 42, 0x5eead4, 0.45);
    // Use downward heavy-cleave pose (Row 8 skill1 F2) instead of horizontal thrust
    ctx.setHeroStaticFrame('skill1', 2);
    ctx.soundMgr.playSlash(3);
    ctx.emitBanner('御劍下劈・空中下落攻擊');
    ctx.playerBody.setVelocity(ctx.facing * 65, 860);
    this.spawnJadeInkSlash(ctx, ctx.playerX, ctx.playerCenterY + 26, 0x7dd3fc, 1.35, 90);
    // Safety release if player somehow stays airborne > 700ms
    ctx.scene.time.delayedCall(700, () => {
      if (this.airPlungeActive) {
        this.airPlungeActive = false;
        ctx.setAttacking(false);
      }
    });
    void now;
    return true;
  }

  public onPerfectDodge(ctx: CharacterContext, _now: number): void {
    ctx.soundMgr.playPerfectDodge();
    ctx.emitBanner('極限閃避！按 弦劍 反擊');
  }

  public onSkill1HoldTick(_ctx: CharacterContext, _now: number): boolean {
    return false;
  }

  private addQinHeart(baseAmount: number, now: number): void {
    const mult = now < this.tianXinUntil ? 1.5 : 1;
    this.qinHeart = Math.min(100, this.qinHeart + Math.round(baseAmount * mult));
  }

  private addSwordSoul(baseAmount: number, now: number): void {
    const mult = now < this.tianXinUntil ? 1.5 : 1;
    const gain = Math.round(baseAmount * mult);
    const total = this.swordSoul + gain;
    if (total > 100) {
      const overflow = total - 100;
      this.swordSoul = 100;
      // 劍韻溢位轉化：超過 100 的部分以 50% 比例自動轉化為【琴心】
      const convertedQin = Math.round(overflow * 0.5);
      if (convertedQin > 0 && now >= this.spiritActiveUntil) {
        this.qinHeart = Math.min(100, this.qinHeart + convertedQin);
      }
    } else {
      this.swordSoul = total;
    }
  }

  /** 曇體仙身期間命中延時：每次命中延長 0.2s（單次變身上限 +2.0s） */
  private extendImmortalOnHit(now: number): void {
    if (now >= this.spiritActiveUntil && this.ultFrozenSpiritRemainMs <= 0) return;
    if (this.spiritExtendedMs >= 2000) return;
    const add = Math.min(200, 2000 - this.spiritExtendedMs);
    this.spiritExtendedMs += add;
    if (this.ultFrozenSpiritRemainMs > 0) {
      this.ultFrozenSpiritRemainMs += add;
    } else {
      this.spiritActiveUntil += add;
    }
  }

  /** 滿 5 層【心識鎖定】時由《天鈞蕩煞》或必殺技引爆：額外 +20 真實破韌，每層縮短行罰 CD 0.6s */
  private detonateMaxMindLock(ctx: CharacterContext, enemy: EnemyUnit, now: number): void {
    if (enemy.getMindLockStacks() < 5) return;
    const stacks = enemy.consumeMindLockStacks();
    if (stacks <= 0) return;
    enemy.applyTrueToughnessDamage(20);
    const cdReductionMs = stacks * 600;
    if (ctx.s1ReadyAt > now) {
      ctx.setS1ReadyAt(Math.max(now, ctx.s1ReadyAt - cdReductionMs));
    }
    ctx.spawnRingVfx(enemy.body.center.x, enemy.body.center.y, 0xfef08a, 1.85);
    ctx.spawnRingVfx(enemy.body.center.x, enemy.body.center.y, 0x5eead4, 1.4);
    ctx.emitBanner(
      `✦ 心識 ${stacks} 層引爆！破韌 +20 · 行罰 CD -${(cdReductionMs / 1000).toFixed(1)}s`
    );
  }

  public onNormalAttack(ctx: CharacterContext, now: number, onFloor: boolean): void {
    if (!onFloor) {
      this.performAerialAttack(ctx, now);
    } else {
      this.performGroundAttack(ctx, now);
    }
  }

  public onHeavyAttack(ctx: CharacterContext, now: number, onFloor: boolean): void {
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    const inImmortal = now < this.spiritActiveUntil;
    if (inImmortal) {
      if (this.heartSwordIntent >= 100) {
        this.performTianJunFinisher(ctx);
        return;
      }
    } else if (this.qinHeart >= 100 && this.swordSoul >= 100) {
      this.performSkill2(ctx, now);
      return;
    }

    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.playHeroAnim(ctx.hasHeroAnim('atk2') ? 'atk2' : 'attack', 0);
    ctx.soundMgr.playSlash(4);

    let hit = false;
    if (onFloor) {
      // 踏劍升空
      ctx.playerBody.setVelocityY(-560);
      ctx.setJumpCount(1);
      ctx.setLowGravityUntil(ctx.scene.time.now + 500);
      this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 60, ctx.playerCenterY - 24, 0x22d3ee, 1.35, -30);
      ctx.spawnRingVfx(ctx.playerX, ctx.playerBottomY - 10, 0x5eead4);
      hit = ctx.checkMeleeHit(155, 68, 28, ctx.facing * 85, -450, 75);
    } else {
      // 凌空墜劍
      ctx.setLowGravityUntil(0);
      ctx.playerBody.setVelocityY(820);
      this.spawnJadeInkSlash(ctx, ctx.playerX, ctx.playerCenterY + 24, 0xfef08a, 1.45, 90);
      hit = ctx.checkMeleeHit(165, 82, 34, ctx.facing * 160, 140, 75);
    }

    if (hit && inImmortal) {
      this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 20);
      this.extendImmortalOnHit(now);
    }

    ctx.scene.time.delayedCall(340, () => {
      ctx.setAttacking(false);
    });
  }

  public onDodgeCounter(ctx: CharacterContext, now: number): void {
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    this.attackComboStep = 3; // Next J chains directly into Step 4 藏劍式
    this.attackComboWindowUntil = now + 950;
    this.dodgeCounterWindowUntil = now + 1150;

    ctx.playHeroAnim(ctx.hasHeroAnim('atk3') ? 'atk3' : 'attack', 0);
    ctx.soundMgr.playParry();
    ctx.emitBanner('閃避反擊・弦劍！');

    ctx.performDashImpulse(ctx.facing);
    ctx.startAfterimageTrail(215, 42, this.getDashTint(), 0.45);
    this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 75, ctx.playerCenterY, 0xfef08a, 1.45, 0);
    ctx.spawnRingVfx(ctx.playerX + ctx.facing * 65, ctx.playerCenterY, 0x5eead4);

    const hit = ctx.checkMeleeHit(210, 74, 26, ctx.facing * 180, -120, 75);
    if (hit) {
      if (now < this.spiritActiveUntil) {
        this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 35);
        this.extendImmortalOnHit(now);
      } else {
        this.addSwordSoul(30, now);
      }
    }

    ctx.scene.time.delayedCall(225, () => {
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
      ctx.playerBody.setVelocityX(0);
    });
  }

  public onSkill1(ctx: CharacterContext, now: number, onFloor: boolean): void {
    const inImmortal = now < this.spiritActiveUntil;

    // Variant 3: Mid-air Skill 1 -> 空斬・弦劍三段 (空三, independent 0.8s CD)
    if (!onFloor) {
      if (now < this.s1AirReadyAt) return;
      this.s1AirReadyAt = now + 800;
      this.activeSkill1Timeline?.cancel();
      ctx.autoFaceNearestEnemy();
      ctx.setAttacking(true);
      ctx.setDashing(false);
      this.afterJudgementA4Until = 0;
      this.dodgeCounterWindowUntil = 0;

      this.activeSkill1Timeline = runSkillTimeline(
        ctx.scene,
        [
          {
            atMs: 0,
            label: 'air3_start',
            run: () => {
              ctx.playHeroAnim(ctx.hasHeroAnim('atk3') ? 'atk3' : 'attack', 0);
              ctx.grantInvul(140);
              ctx.setLowGravityUntil(0);
              ctx.startAfterimageTrail(240, 48, inImmortal ? 0x7dd3fc : 0x5eead4, 0.42);
              ctx.playerBody.setVelocity(ctx.facing * 210, 460);
              ctx.soundMgr.playSlash(3);
              ctx.emitBanner('浮聲一剎・空斬三段');
            },
          },
          {
            atMs: 95,
            label: 'air3_hit',
            run: () => {
              this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 64, ctx.playerCenterY + 6, 0x38bdf8, 1.22, -28);
              this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 64, ctx.playerCenterY + 6, 0x5eead4, 1.22, 28);
              const hit = ctx.checkMeleeHit(175, inImmortal ? 72 : 58, 20, ctx.facing * 140, 120, 52);
              if (hit) {
                if (inImmortal) {
                  this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 20);
                  this.extendImmortalOnHit(ctx.scene.time.now);
                } else {
                  this.addSwordSoul(20, ctx.scene.time.now);
                }
              }
              if (inImmortal) {
                this.fireSpiritCompanionSword(ctx);
              }
            },
          },
          {
            atMs: 210,
            label: 'air3_cancel_window',
            run: () => {
              ctx.setAttackCancelable(true);
              this.afterAir3A3Until = ctx.scene.time.now + 950;
              if (ctx.playerBottomY >= ctx.groundY - 40) {
                ctx.spawnGroundDust(ctx.playerX, ctx.groundY, 6, 56);
              }
            },
          },
          {
            atMs: 360,
            label: 'air3_end',
            run: () => {
              if (!ctx.isDashing) ctx.playerBody.setVelocityX(ctx.playerBody.velocity.x * 0.3);
              ctx.setAttacking(false);
              this.activeSkill1Timeline = null;
            },
          },
        ],
        () => {
          ctx.setAttacking(false);
          this.activeSkill1Timeline = null;
        }
      );
      return;
    }

    // Variant 2: 方向鍵覆寫（推左/右 + U 強制凌霄），或無方向時沿用 A2/A3/閃反/A4起手180ms寬容窗
    const moveX = ctx.inputManager.getMoveX();
    const inA4GraceWindow = this.attackComboStep === 4 && now - this.a4StartTime <= 180;
    const inLingXiaoAutoWindow =
      (now <= this.attackComboWindowUntil &&
        (this.attackComboStep === 2 || this.attackComboStep === 3)) ||
      now <= this.dodgeCounterWindowUntil ||
      inA4GraceWindow;
    const wantLingXiao = moveX !== 0 || inLingXiaoAutoWindow;

    if (wantLingXiao) {
      if (now < this.s1LingXiaoReadyAt) return;
      this.s1LingXiaoReadyAt = now + 2500;
      this.dodgeCounterWindowUntil = 0;
      this.afterJudgementA4Until = 0;
      this.afterAir3A3Until = 0;
      this.activeSkill1Timeline?.cancel();
      ctx.autoFaceNearestEnemy();
      ctx.setAttacking(true);
      ctx.setDashing(false);
      let anyHit = false;

      this.activeSkill1Timeline = runSkillTimeline(
        ctx.scene,
        [
          {
            atMs: 0,
            label: 'lingxiao_launch',
            run: () => {
              ctx.playHeroAnim(ctx.hasHeroAnim('atk2') ? 'atk2' : 'attack', 0);
              ctx.grantInvul(160);
              ctx.startAfterimageTrail(280, 48, inImmortal ? 0x7dd3fc : 0x5eead4, 0.45);
              ctx.cameraZoomTo(1.03, 140, 'Cubic.easeOut');
              ctx.playerBody.setVelocity(ctx.facing * 240, -470);
              ctx.setJumpCount(1);
              ctx.setLowGravityUntil(ctx.scene.time.now + 950);
              ctx.soundMgr.playSlash(3);
              ctx.spawnRingVfx(ctx.playerX, ctx.playerBottomY - 12, 0x38bdf8);
              ctx.emitBanner('浮聲一剎・凌霄');
            },
          },
          {
            atMs: 75,
            label: 'lingxiao_hit1',
            run: () => {
              this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 60, ctx.playerCenterY - 10, 0x38bdf8, 1.28, -38);
              if (ctx.checkMeleeHit(180, inImmortal ? 28 : 22, 8, ctx.facing * 120, -260, 28)) {
                anyHit = true;
              }
            },
          },
          {
            atMs: 145,
            label: 'lingxiao_hit2',
            run: () => {
              this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 64, ctx.playerCenterY - 20, 0x7dd3fc, 1.34, -52);
              if (ctx.checkMeleeHit(185, inImmortal ? 30 : 24, 8, ctx.facing * 135, -310, 32)) {
                anyHit = true;
              }
            },
          },
          {
            atMs: 220,
            label: 'lingxiao_hit3',
            run: () => {
              this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 68, ctx.playerCenterY - 26, 0x5eead4, 1.42, -22);
              if (
                ctx.checkMeleeHit(190, inImmortal ? 38 : 30, 10, ctx.facing * 160, -340, 58, (enemy) =>
                  enemy.addMindLock(1)
                )
              ) {
                anyHit = true;
              }
              if (anyHit) {
                if (inImmortal) {
                  this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 20);
                  this.extendImmortalOnHit(ctx.scene.time.now);
                } else {
                  this.addSwordSoul(30, ctx.scene.time.now);
                }
              }
              if (inImmortal) {
                this.spawnSwordQiWave(
                  ctx,
                  ctx.playerX + ctx.facing * 44,
                  ctx.playerCenterY - 8,
                  ctx.facing * 720,
                  42,
                  10,
                  0x5eead4,
                  1.15
                );
              }
            },
          },
          {
            atMs: 285,
            label: 'lingxiao_cancel_window',
            run: () => {
              if (!ctx.isDashing) ctx.playerBody.setVelocityX(ctx.playerBody.velocity.x * 0.3);
              ctx.setAttackCancelable(true);
              ctx.cameraZoomTo(1.0, 180, 'Cubic.easeInOut');
            },
          },
          {
            atMs: 420,
            label: 'lingxiao_end',
            run: () => {
              ctx.setAttacking(false);
              this.activeSkill1Timeline = null;
            },
          },
        ],
        () => {
          ctx.cameraZoomTo(1.0, 120);
          ctx.setAttacking(false);
          this.activeSkill1Timeline = null;
        }
      );
      return;
    }

    // Variant 1: Ground Default -> 浮聲一剎・行罰（原地撥琴釋放向前推進聚怪氣動旋風，施放後接普攻直跳第 4 段）
    if (now < ctx.s1ReadyAt) return;
    ctx.setS1ReadyAt(now + ctx.s1CooldownMs);
    const introBoost = this.introSkill1Boost;
    this.introSkill1Boost = false;
    this.afterAir3A3Until = 0;
    this.activeSkill1Timeline?.cancel();
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.setDashing(false);

    this.activeSkill1Timeline = runSkillTimeline(
      ctx.scene,
      [
        {
          atMs: 0,
          label: 'judgement_guqin_windup',
          run: () => {
            // 原地雙手撫琴起勢（Row 10 ult F0 實體古琴）
            ctx.setHeroStaticFrame('ult', 0);
            ctx.playerBody.setVelocityX(0);
            ctx.grantInvul(160);
            ctx.cameraZoomTo(1.03, 150, 'Cubic.easeOut');
            ctx.soundMgr.playSwordSummon();
            ctx.emitBanner(introBoost ? '金聲玉振・浮聲一剎行罰！' : '浮聲一剎・行罰');
          },
        },
        {
          atMs: 120,
          label: 'judgement_vortex_release',
          run: () => {
            const castNow = ctx.scene.time.now;
            // 撥弦釋放氣動旋風（Row 10 ult F1 撥琴發力）
            ctx.setHeroStaticFrame('ult', 1);
            this.spawnGuqinStringsVfx(ctx, ctx.playerX + ctx.facing * 48, ctx.playerCenterY - 8);
            ctx.spawnRingVfx(ctx.playerX + ctx.facing * 64, ctx.playerBottomY - 14, 0x5eead4, 1.3);
            ctx.soundMgr.playSlash(3);
            this.spawnAeroVortex(
              ctx,
              ctx.playerX + ctx.facing * 78,
              ctx.playerBottomY,
              ctx.facing,
              introBoost,
              inImmortal
            );
            if (!inImmortal) {
              if (introBoost) this.addQinHeart(25, castNow);
              this.afterJudgementA4Until = castNow + 1100;
            } else {
              this.spawnSwordQiWave(
                ctx,
                ctx.playerX + ctx.facing * 52,
                ctx.playerCenterY - 6,
                ctx.facing * 760,
                46,
                12,
                0x5eead4,
                1.2
              );
            }
          },
        },
        {
          atMs: 280,
          label: 'judgement_cancel_window',
          run: () => {
            ctx.setHeroStaticFrame('atk1', 3);
            ctx.setAttackCancelable(true);
            ctx.cameraZoomTo(1.0, 160, 'Cubic.easeInOut');
          },
        },
        {
          atMs: 420,
          label: 'judgement_end',
          run: () => {
            ctx.setAttacking(false);
            this.activeSkill1Timeline = null;
          },
        },
      ],
      () => {
        if (!ctx.isDashing) {
          ctx.playerBody.setVelocityX(0);
        }
        ctx.cameraZoomTo(1.0, 120);
        ctx.setAttacking(false);
        this.activeSkill1Timeline = null;
      }
    );
  }

  public onSkill2(ctx: CharacterContext, now: number): void {
    if (now < this.spiritActiveUntil) {
      if (this.heartSwordIntent >= 100) {
        this.performTianJunFinisher(ctx);
      } else {
        ctx.emitBanner(`心劍意未滿（${this.heartSwordIntent}/100，普攻／閃避反擊積蓄）`);
      }
      return;
    }
    if (this.qinHeart >= 100 && this.swordSoul >= 100) {
      this.performSkill2(ctx, now);
    } else {
      this.performTuneSkill(ctx, now);
    }
  }

  /**
   * 技能二常態小招《調律・易弦》（獨立 CD 4.5s）：
   * 僅雙槽未滿時可用。撥弦震出防身環形音波（42 傷、小幅擊退），並將 25 點較高資源轉化為較低資源。
   */
  private performTuneSkill(ctx: CharacterContext, now: number): void {
    if (now < this.tuneSkillReadyAt) {
      const rem = ((this.tuneSkillReadyAt - now) / 1000).toFixed(1);
      ctx.emitBanner(`調律・易弦 冷卻中（${rem}s）`);
      return;
    }
    this.tuneSkillReadyAt = now + 4500;
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.grantInvul(160);
    ctx.lockTagSwitchUntil(now + 320);
    ctx.playerBody.setVelocityX(0);

    // 撥弦防身音波
    ctx.setHeroStaticFrame('ult', 1);
    ctx.soundMgr.playSwordSummon();
    this.spawnGuqinStringsVfx(ctx, ctx.playerX, ctx.playerCenterY - 6);
    ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0x5eead4, 1.55);
    ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0xfef08a, 1.15);
    ctx.checkAoeHitAt(
      ctx.playerX,
      ctx.playerCenterY,
      210,
      140,
      42,
      16,
      ctx.facing * 220,
      -110,
      42
    );

    // 將 25 點較高資源轉化為較低資源（若相等則補 +10 琴心起手）
    if (this.swordSoul > this.qinHeart) {
      const shift = Math.min(25, this.swordSoul);
      this.swordSoul -= shift;
      this.qinHeart = Math.min(100, this.qinHeart + shift);
      ctx.emitBanner(`調律・易弦！劍韻 → 琴心 +${shift}`);
    } else if (this.qinHeart > this.swordSoul) {
      const shift = Math.min(25, this.qinHeart);
      this.qinHeart -= shift;
      this.swordSoul = Math.min(100, this.swordSoul + shift);
      ctx.emitBanner(`調律・易弦！琴心 → 劍韻 +${shift}`);
    } else {
      this.addQinHeart(10, now);
      ctx.emitBanner('調律・易弦！環形音波防身 · 琴心 +10');
    }

    ctx.scheduleActiveBeat(220, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setAttackCancelable(true);
    });
    ctx.scheduleActiveBeat(320, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setAttacking(false);
    });
  }

  public onUltimate(ctx: CharacterContext, now: number): void {
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    this.activeUltTimeline?.cancel();
    ctx.autoFaceNearestEnemy(1400);
    ctx.consumeEnergy(ctx.maxEnergy);
    ctx.setDashing(false);
    const startedInImmortal = now < this.spiritActiveUntil;
    const ultDmgMult = startedInImmortal ? 1.2 : 1.0;
    if (startedInImmortal) {
      // 仙身施放：凍結剩餘仙身倒數，防演出期間吞秒數
      this.ultFrozenSpiritRemainMs = Math.max(200, this.spiritActiveUntil - now);
      ctx.setHeroForm('alt');
    } else {
      // 常態施放：8s【天心空明】（雙資源 ×1.5）＋ 直接補 +20 琴心
      this.ultFrozenSpiritRemainMs = 0;
      this.qinHeart = Math.min(100, this.qinHeart + 20);
      this.tianXinUntil = now + TIAN_XIN_DURATION_MS;
    }

    const accentColor = startedInImmortal ? 0x5eead4 : 0x38bdf8;
    const getEnemyTargetX = () => {
      const target = ctx.getPrimaryTarget(1400);
      return target ? target.sprite.x : ctx.playerX + ctx.facing * 280;
    };

    let originX = ctx.playerX - ctx.facing * 72;
    let originY = Math.max(150, ctx.groundY - 360);
    let lockedImpactX = Phaser.Math.Clamp(getEnemyTargetX(), 90, 2310);
    const arrayedSwords: Array<{
      obj: Phaser.GameObjects.Image;
      glow?: Phaser.GameObjects.Image;
      x: number;
      y: number;
      gold: boolean;
      scale: number;
    }> = [];
    let inkVeil: Phaser.GameObjects.Rectangle | null = null;
    let immortalArrayHalo: Phaser.GameObjects.Image | null = null;

    this.activeUltTimeline = runSkillTimeline(
      ctx.scene,
      [
        {
          atMs: 0,
          label: 'cinematic_rise_guqin',
          run: () => {
            ctx.autoFaceNearestEnemy(1400);
            ctx.setAttacking(true);
            ctx.setInvulnerable(true);
            ctx.grantInvul(3380);
            ctx.setHover(3000, 145, 7);
            ctx.startAfterimageTrail(460, 58, accentColor, 0.48);
            ctx.setCinematicLetterbox(true, 220, accentColor);
            ctx.cameraZoomTo(1.1, 360, 'Cubic.easeOut');
            ctx.setHeroStaticFrame('ult', 0);
            ctx.soundMgr.playDash();
            ctx.soundMgr.playSwordSummon();
            ctx.emitBanner(
              startedInImmortal
                ? '仙身滄瀾！倒數暫停 · 最終傷害 +20%'
                : '天心空明！雙能量 ×1.5 (8s) · 琴心 +20'
            );
            this.spawnGuqinStringsVfx(ctx, ctx.playerX, ctx.playerCenterY - 8);
            ctx.spawnRingVfx(ctx.playerX, ctx.groundY - 12, 0x5eead4);
            ctx.spawnHitSpark(ctx.playerX, ctx.playerCenterY + 24, ctx.facing, false, {
              primary: 0x5eead4,
              secondary: 0xfef08a,
            });
          },
        },
        {
          atMs: 220,
          label: 'hover_peak_resonance',
          run: () => {
            ctx.setHover(2780, 195, 5);
            this.spawnGuqinStringsVfx(ctx, ctx.playerX + ctx.facing * 22, ctx.playerCenterY - 12);
            ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0xfef08a, 1.35);
          },
        },
        {
          atMs: 420,
          label: 'cutin_ink_timestop',
          run: () => {
            ctx.setHeroStaticFrame('ult', 0);
            ctx.soundMgr.playUltimate(ctx.config.voice?.ultLine ?? ctx.config.hud.ultSubtitle, ctx.config.id);
            const useImmortalCutin =
              startedInImmortal && ctx.scene.textures.exists('cutin_qingxiao_alt');
            const immortalPhase2Key =
              useImmortalCutin && ctx.scene.textures.exists('cutin_qingxiao_alt_phase2')
                ? 'cutin_qingxiao_alt_phase2'
                : undefined;
            ctx.emitCutIn({
              title: ctx.config.hud.ultTitle,
              subtitle: ctx.config.hud.ultSubtitle,
              textureKey: useImmortalCutin ? 'cutin_qingxiao_alt' : 'cutin_qingxiao_ult',
              phase2TextureKey: immortalPhase2Key,
              phase2DelayMs: 420,
              theme: ctx.config.cutinTheme,
              videoKey: ctx.config.assets.cutinVideo ? 'cutin_qingxiao_video' : undefined,
              foregroundKey: ctx.config.assets.cutinForeground ? 'cutin_qingxiao_fg' : undefined,
            });
            ctx.triggerHitstop(520);
            ctx.scene.cameras.main.flash(220, 215, 245, 248);

            // 背景水墨化暗幕（置中且加大 +80 防螢幕邊緣露縫，已移除舊版斜線）
            const sw = ctx.scene.scale.width;
            const sh = ctx.scene.scale.height;
            inkVeil = ctx.scene.add
              .rectangle(
                sw / 2,
                sh / 2,
                sw + 80,
                sh + 80,
                startedInImmortal ? 0x06101b : 0x09131c,
                startedInImmortal ? 0.72 : 0.66
              )
              .setDepth(5)
              .setScrollFactor(0);

            ctx.scene.tweens.add({
              targets: inkVeil,
              alpha: 0,
              delay: 2260,
              duration: 420,
              onComplete: () => {
                inkVeil?.destroy();
                inkVeil = null;
              },
            });
          },
        },
        {
          atMs: 920,
          label: 'summon_pose',
          run: () => {
            ctx.setHeroStaticFrame('ult', 1);
            ctx.cameraZoomTo(1.04, 340, 'Sine.easeInOut');
          },
        },
        {
          atMs: 960,
          label: 'constellation_array',
          run: () => {
            ctx.autoFaceNearestEnemy(1400);
            originX = ctx.playerX - ctx.facing * 72;
            originY = Math.max(140, ctx.playerCenterY - 175);
            const tx = getEnemyTargetX();
            const ty = ctx.groundY - 36;

            ctx.soundMgr.playSwordSummon();
            this.spawnGoldenRuneCircle(ctx, originX, originY + 26, 1.05, false, 1300, 7, 0.78);

            // 仙身施放：疊加金色逆轉外層仙環，讓列陣拍就一眼分出青金仙身大招
            if (startedInImmortal && ctx.scene.textures.exists('vfx_qingxiao_rune_ring')) {
              immortalArrayHalo = ctx.scene.add
                .image(originX, originY + 26, 'vfx_qingxiao_rune_ring')
                .setBlendMode(Phaser.BlendModes.ADD)
                .setTint(0xfef08a)
                .setAlpha(0)
                .setScale(0.35)
                .setDepth(7.15);
              ctx.scene.tweens.add({
                targets: immortalArrayHalo,
                alpha: 0.44,
                scale: 1.04,
                angle: -140,
                duration: 1320,
                ease: 'Cubic.easeOut',
                onComplete: () => {
                  if (!immortalArrayHalo?.scene) return;
                  ctx.scene.tweens.add({
                    targets: immortalArrayHalo,
                    alpha: 0,
                    scale: 1.18,
                    duration: 360,
                    onComplete: () => {
                      immortalArrayHalo?.destroy();
                      immortalArrayHalo = null;
                    },
                  });
                },
              });
            }

            // 斜上方 18 柄氣動飛劍陣列（萬劍垂霄・分波暴雨斜貫全屏）
            const starPattern: Array<{ dx: number; dy: number; gold: boolean; s: number }> = [
              { dx: -260, dy: -96, gold: true, s: 0.42 },
              { dx: -210, dy: -56, gold: false, s: 0.34 },
              { dx: -165, dy: -108, gold: false, s: 0.36 },
              { dx: -120, dy: -46, gold: true, s: 0.4 },
              { dx: -75, dy: -102, gold: false, s: 0.33 },
              { dx: -30, dy: -68, gold: true, s: 0.43 },
              { dx: 18, dy: -112, gold: false, s: 0.32 },
              { dx: 64, dy: -74, gold: true, s: 0.4 },
              { dx: 112, dy: -104, gold: false, s: 0.35 },
              { dx: 162, dy: -58, gold: false, s: 0.34 },
              { dx: 215, dy: -92, gold: true, s: 0.41 },
              { dx: 265, dy: -48, gold: false, s: 0.32 },
              { dx: -225, dy: 8, gold: false, s: 0.31 },
              { dx: -135, dy: 24, gold: true, s: 0.38 },
              { dx: -48, dy: 12, gold: false, s: 0.33 },
              { dx: 42, dy: 22, gold: false, s: 0.35 },
              { dx: 132, dy: 14, gold: true, s: 0.39 },
              { dx: 220, dy: 28, gold: false, s: 0.32 },
            ];
            const spawnOrder = [5, 11, 2, 16, 0, 8, 13, 3, 17, 7, 1, 14, 9, 4, 15, 10, 6, 12];

            let accDelay = 0;
            spawnOrder.forEach((slotIdx, orderStep) => {
              if (orderStep > 0) {
                accDelay += Phaser.Math.Between(24, 48);
              }
              const slot = starPattern[slotIdx];
              const t = ctx.scene.time.delayedCall(accDelay, () => {
                if (!ctx.scene.scene.isActive() || this.activeUltTimeline?.isCanceled) return;
                const sx = originX + slot.dx * ctx.facing + Phaser.Math.Between(-16, 16);
                const sy = Math.max(66, originY + slot.dy + Phaser.Math.Between(-12, 12));
                const aimAngle = Math.atan2(ty - sy, tx - sx);
                const pullBackX = Math.cos(aimAngle) * 26;
                const pullBackY = Math.sin(aimAngle) * 26;

                if (orderStep % 4 === 0) {
                  ctx.soundMgr.playSwordSummon();
                }
                ctx.spawnHitSpark(sx, sy, ctx.facing, slot.gold || startedInImmortal, {
                  primary: startedInImmortal ? 0xfef08a : 0x5eead4,
                  secondary: startedInImmortal ? 0x5eead4 : 0xfef08a,
                });

                const previewScale = slot.s * 0.9;
                const preview = ctx.scene.add
                  .image(sx - pullBackX, sy - pullBackY, 'vfx_qingxiao_sword')
                  .setBlendMode(Phaser.BlendModes.NORMAL)
                  .setDepth(8)
                  .setAlpha(0)
                  .setScale(previewScale * 0.35)
                  .setRotation(aimAngle);

                let glow: Phaser.GameObjects.Image | undefined;
                if (startedInImmortal) {
                  glow = ctx.scene.add
                    .image(sx - pullBackX * 1.15, sy - pullBackY * 1.15, 'vfx_qingxiao_sword')
                    .setBlendMode(Phaser.BlendModes.ADD)
                    .setTint(slot.gold ? 0xfef08a : 0x5eead4)
                    .setDepth(7.9)
                    .setAlpha(0)
                    .setScale(previewScale * 0.42)
                    .setRotation(aimAngle);
                  ctx.scene.tweens.add({
                    targets: glow,
                    alpha: slot.gold ? 0.56 : 0.36,
                    scale: previewScale * 1.14,
                    x: sx - Math.cos(aimAngle) * 7,
                    y: sy - Math.sin(aimAngle) * 7,
                    duration: 165,
                    ease: 'Back.easeOut',
                  });
                }

                ctx.scene.tweens.add({
                  targets: preview,
                  alpha: 1,
                  scale: previewScale,
                  x: sx,
                  y: sy,
                  duration: 150,
                  ease: 'Back.easeOut',
                });
                arrayedSwords.push({
                  obj: preview,
                  glow,
                  x: sx,
                  y: sy,
                  gold: slot.gold,
                  scale: slot.s,
                });
              });
              this.activeUltTimeline?.addTimer(t);
            });
          },
        },
        {
          atMs: 1760,
          label: 'salvo_launch',
          run: () => {
            ctx.setHeroStaticFrame('ult', 2);
            const tx = getEnemyTargetX();
            const ty = ctx.groundY - 36;
            let fireDelay = 0;
            arrayedSwords.forEach((entry, idx) => {
              if (idx > 0) {
                fireDelay += Phaser.Math.Between(18, 32);
              }
              const t = ctx.scene.time.delayedCall(fireDelay, () => {
                if (entry.obj.scene) entry.obj.destroy();
                if (entry.glow?.scene) entry.glow.destroy();
                if (!ctx.scene.scene.isActive() || this.activeUltTimeline?.isCanceled) return;
                if (idx % 3 === 0) ctx.soundMgr.playSlash(3);
                // Fan diagonal spread across full arena width while focusing primary target
                const spreadX = (idx % 3 === 0 ? 0 : Phaser.Math.Between(-210, 210));
                const dx = tx + spreadX - entry.x;
                const dy = ty - entry.y;
                const len = Math.hypot(dx, dy) || 1;
                this.spawnFlyingSword(
                  ctx,
                  entry.x,
                  entry.y,
                  (dx / len) * 1160,
                  (dy / len) * 1160,
                  false,
                  Math.round(28 * ultDmgMult),
                  7,
                  14,
                  0xffffff,
                  entry.scale,
                  undefined,
                  startedInImmortal
                );
              });
              this.activeUltTimeline?.addTimer(t);
            });
          },
        },
        {
          atMs: 2240,
          label: 'colossal_sword_drop',
          run: () => {
            ctx.autoFaceNearestEnemy(1400);
            lockedImpactX = Phaser.Math.Clamp(getEnemyTargetX(), 90, 2310);
            this.spawnColossalUltimateSword(
              ctx,
              originX - ctx.facing * 20,
              originY - 35,
              lockedImpactX,
              startedInImmortal
            );
          },
        },
        {
          atMs: 2420,
          label: 'colossal_impact',
          run: () => {
            ctx.soundMgr.playBreak();
            ctx.scene.cameras.main.flash(240, 200, 248, 255);
            ctx.scene.cameras.main.shake(340, 0.022);
            ctx.cameraZoomPunch(1.14, 160);
            this.spawnGoldenRuneCircle(ctx, lockedImpactX, ctx.groundY - 6, 1.35);
            this.spawnGiantSwordQiAura(ctx, lockedImpactX, ctx.groundY, 920);
            ctx.spawnGroundDust(lockedImpactX, ctx.groundY, 12, 115);
            ctx.spawnRingVfx(lockedImpactX, ctx.groundY - 36, 0x7dd3fc);
            const lockTarget = ctx.getPrimaryTarget(1400);
            const ultDmg = Math.round(
              175 * ultDmgMult * (lockTarget ? lockTarget.getMindLockMultiplier() : 1)
            );
            ctx.checkAoeHitAt(
              lockedImpactX,
              ctx.groundY - 130,
              360,
              280,
              ultDmg,
              58,
              ctx.facing * 260,
              -320,
              140,
              (enemy) => this.detonateMaxMindLock(ctx, enemy, ctx.scene.time.now)
            );
          },
        },
        {
          atMs: 2680,
          label: 'closing_pose_letterbox_out',
          run: () => {
            ctx.setHeroStaticFrame('ult', 3);
            ctx.setCinematicLetterbox(false, 280);
            ctx.cameraZoomTo(1.0, 260, 'Cubic.easeInOut');
          },
        },
        {
          atMs: 3000,
          label: 'finish',
          run: () => {
            if (this.ultFrozenSpiritRemainMs > 0) {
              this.spiritActiveUntil = ctx.scene.time.now + this.ultFrozenSpiritRemainMs;
              this.ultFrozenSpiritRemainMs = 0;
            }
            if (startedInImmortal) {
              this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 35);
              ctx.emitBanner(
                this.heartSwordIntent >= 100
                  ? '心劍意已滿！按 天鈞 / 長按斬 引爆《天鈞蕩煞》'
                  : `仙身滄瀾・心劍意 +35（${this.heartSwordIntent}/100）`
              );
            }
            ctx.setAttacking(false);
            ctx.setInvulnerable(false);
            this.activeUltTimeline = null;
          },
        },
      ],
      () => {
        if (this.ultFrozenSpiritRemainMs > 0) {
          this.spiritActiveUntil = ctx.scene.time.now + this.ultFrozenSpiritRemainMs;
          this.ultFrozenSpiritRemainMs = 0;
        }
        for (const entry of arrayedSwords) {
          if (entry.obj.scene) entry.obj.destroy();
          if (entry.glow?.scene) entry.glow.destroy();
        }
        arrayedSwords.length = 0;
        inkVeil?.destroy();
        inkVeil = null;
        immortalArrayHalo?.destroy();
        immortalArrayHalo = null;
        ctx.setCinematicLetterbox(false, 120);
        ctx.cameraZoomTo(1.0, 160);
        ctx.setAttacking(false);
        ctx.setInvulnerable(false);
        this.activeUltTimeline = null;
      }
    );
  }

  public onIntro(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy(1400);
    this.introSkill1Boost = true;
    ctx.playHeroAnim('skill1', 0);
    ctx.soundMgr.playSwordSummon();
    ctx.emitBanner('變奏・改韻易調（琴心 +25 · 劍韻 +15）');
    this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 70, ctx.playerCenterY, 0x5eead4, 1.35, -15);
    ctx.checkMeleeHit(190, 56, 20, ctx.facing * 160, -240, 56);
    this.addQinHeart(25, now);
    this.addSwordSoul(15, now);
    ctx.addEnergy(10);
  }

  public onOutro(ctx: CharacterContext, _now: number): void {
    this.pendingImmortalTransform = false;
    this.spiritActiveUntil = 0;
    this.immortalActiveFlag = false;
    this.spiritExtendedMs = 0;
    this.ultFrozenSpiritRemainMs = 0;
    this.heartSwordIntent = 0;
    this.introSkill1Boost = false;
    ctx.autoFaceNearestEnemy(1400);
    ctx.soundMgr.playSwordSummon();
    ctx.emitBanner('延奏・弦歌不絕');
    this.spawnGuqinStringsVfx(ctx, ctx.playerX + ctx.facing * 50, ctx.playerCenterY);
    this.spawnGoldenRuneCircle(ctx, ctx.playerX + ctx.facing * 80, ctx.groundY - 6, 0.85);
    ctx.checkMeleeHit(220, 85, 24, ctx.facing * 120, -100, 65);
    ctx.setOutroBuff(1.15, 10000, '✦ 弦歌不絕：全傷害 +15%');
  }

  public buildHudSlice(ctx: CharacterContext, now: number): CharacterHudSlice {
    const themeColor = hexToNumber(ctx.config.hud.themeColor);
    const accentColor = hexToNumber(ctx.config.hud.accentColor);
    const s1RemainMs = Math.max(0, ctx.s1ReadyAt - now);
    const s1LingXiaoRemainMs = Math.max(0, this.s1LingXiaoReadyAt - now);
    const s1AirRemainMs = Math.max(0, this.s1AirReadyAt - now);
    const tuneRemainMs = Math.max(0, this.tuneSkillReadyAt - now);
    const spiritRemainMs = Math.max(0, this.spiritActiveUntil - now);
    const inImmortal = spiritRemainMs > 0;
    const dualReady = this.qinHeart >= 100 && this.swordSoul >= 100;
    const onFloor = ctx.playerBody.blocked.down || ctx.playerBody.touching.down;
    const moveX = ctx.inputManager.getMoveX();
    const inA4GraceWindow = this.attackComboStep === 4 && now - this.a4StartTime <= 180;
    const inLingXiaoWindow =
      onFloor &&
      (moveX !== 0 ||
        (now <= this.attackComboWindowUntil &&
          (this.attackComboStep === 2 || this.attackComboStep === 3)) ||
        now <= this.dodgeCounterWindowUntil ||
        inA4GraceWindow);

    let skill1Label = '行罰';
    let skill1SubText =
      s1RemainMs > 0 ? `${(s1RemainMs / 1000).toFixed(1)}s` : this.introSkill1Boost ? '金聲!' : '';
    let skill1Highlight = this.introSkill1Boost && s1RemainMs <= 0;
    let skill1Icon: CharacterHudSlice['buttons']['skill1Icon'] = this.introSkill1Boost
      ? 'qx_skill1_judgement'
      : 'qx_skill1_base';
    let skill1GlowColor = this.introSkill1Boost ? 0xfacc15 : 0x10b981;

    if (!onFloor) {
      skill1Label = '空三';
      skill1SubText = s1AirRemainMs > 0 ? `${(s1AirRemainMs / 1000).toFixed(1)}s` : '下斬';
      skill1Highlight = s1AirRemainMs <= 0;
      skill1Icon = 'qx_skill1_judgement';
      skill1GlowColor = 0x38bdf8;
    } else if (inLingXiaoWindow) {
      skill1Label = '凌霄';
      skill1SubText =
        s1LingXiaoRemainMs > 0 ? `${(s1LingXiaoRemainMs / 1000).toFixed(1)}s` : '升空';
      skill1Highlight = s1LingXiaoRemainMs <= 0;
      skill1Icon = 'qx_skill1_judgement';
      skill1GlowColor = 0x22d3ee;
    }

    return {
      themeColor,
      accentColor,
      ultReadyText: `${ctx.config.hud.ultTitle} READY! (O)`,
      resourceGaugeStyle: 'qin_sword_wave',
      specialBarStyle: 'jade_sword',
      primaryGauge: {
        label: '琴心',
        value: this.qinHeart,
        max: 100,
        color: 0x5eead4,
        strokeColor: 0x2dd4bf,
        displayText: `琴心 ${this.qinHeart}`,
      },
      secondaryGauge: {
        label: '劍韻',
        value: this.swordSoul,
        max: 100,
        color: 0x38bdf8,
        strokeColor: 0x60a5fa,
        displayText: dualReady ? '劍韻 100 (長按變身!)' : `劍韻 ${this.swordSoul}`,
      },
      specialBar: {
        visible: inImmortal,
        value: this.heartSwordIntent,
        max: 100,
        color: 0x38bdf8,
        strokeColor: 0x99f6e4,
        displayText:
          this.heartSwordIntent >= 100
            ? '心劍意滿！按 天鈞 / 長按斬 施放弦音碎玉'
            : `曇體仙身 ${(spiritRemainMs / 1000).toFixed(1)}s  |  心劍意 ${this.heartSwordIntent}/100`,
      },
      statusBadge: {
        visible: now < this.tianXinUntil,
        text: `✦ 天心空明 ${Math.max(0, (this.tianXinUntil - now) / 1000).toFixed(1)}s · 琴心／劍韻獲取 ×1.5`,
        color: '#7dd3fc',
        backgroundColor: '#0c233a',
      },
      livestreamUi: {
        active: false,
        stacks: 0,
        maxStacks: 20,
        popularity: 1200,
      },
      buttons: {
        attackLabel: ctx.config.hud.attackLabel,
        attackIcon:
          inImmortal && this.heartSwordIntent >= 100
            ? 'qx_heavy2_eruption'
            : !inImmortal && dualReady
              ? 'qx_forte_immortal'
              : 'qx_basic',
        attackHighlight: inImmortal ? this.heartSwordIntent >= 100 : dualReady,
        attackGlowColor: 0x2dd4bf,
        dashLabel: ctx.config.hud.dashLabel,
        dashIcon: 'qx_dash',
        jumpLabel: ctx.config.hud.jumpLabel,
        jumpIcon: 'qx_jump',
        skill1Label,
        skill1SubText,
        skill1Highlight,
        skill1Icon,
        skill1GlowColor,
        skill2Label: inImmortal
          ? ctx.config.hud.skill2ActiveLabel
          : dualReady
            ? ctx.config.hud.skill2Label
            : '調律',
        skill2SubText: inImmortal
          ? this.heartSwordIntent >= 100
            ? '天鈞!'
            : `心意${this.heartSwordIntent}`
          : dualReady
            ? '變身!'
            : tuneRemainMs > 0
              ? `${(tuneRemainMs / 1000).toFixed(1)}s`
              : '易弦',
        skill2Highlight: inImmortal ? this.heartSwordIntent >= 100 : dualReady,
        skill2Ready: inImmortal
          ? this.heartSwordIntent >= 100
          : dualReady || tuneRemainMs <= 0,
        skill2Icon: inImmortal
          ? 'qx_heavy2_eruption'
          : dualReady
            ? 'qx_forte_immortal'
            : 'qx_tune_strings',
        skill2GlowColor: 0x2dd4bf,
        ultLabel: ctx.config.hud.ultLabel,
        ultIcon: 'qx_ult_swords',
        ultGlowColor: 0xfacc15,
      },
    };
  }

  // ==================== Private Qingxiao Combat Helpers ====================

  private performGroundAttack(ctx: CharacterContext, now: number): void {
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);

    const inImmortal = now < this.spiritActiveUntil;
    this.dodgeCounterWindowUntil = 0;
    if (!inImmortal && now <= this.afterJudgementA4Until) {
      this.afterJudgementA4Until = 0;
      this.attackComboStep = 4;
    } else if (now <= this.afterAir3A3Until) {
      this.afterAir3A3Until = 0;
      this.attackComboStep = 3;
    } else {
      if (now > this.attackComboWindowUntil) {
        this.attackComboStep = 0;
      }
      this.attackComboStep = (this.attackComboStep % 4) + 1;
    }
    this.attackComboWindowUntil = now + 950;

    const step = this.attackComboStep;
    const isHiddenSword = step === 1 || step === 4;
    const isFinisher = step === 4;
    if (isFinisher) {
      this.a4StartTime = now;
    }

    if (step === 1) {
      ctx.playerBody.setVelocityX(ctx.facing * 45);
    } else if (step === 2) {
      ctx.playerBody.setVelocityX(ctx.facing * 210);
    } else if (step === 3) {
      // Keep Step 3 strictly grounded so Step 4 chains cleanly on floor without drifting airborne
      ctx.playerBody.setVelocityX(ctx.facing * 150);
    } else {
      ctx.playerBody.setVelocityX(-ctx.facing * 105);
    }

    const animKey = `atk${step}` as HeroAnimKey;
    const baseDmg = step === 1 ? 34 : step === 2 ? 38 : step === 3 ? 42 : 58;
    const dmg = inImmortal ? Math.round(baseDmg * 1.2) : baseDmg;
    const toughDmg = isFinisher ? 24 : 11;

    ctx.playHeroAnim(
      ctx.hasHeroAnim(animKey) ? animKey : 'attack',
      0,
      {
        1: () => {
          if (isHiddenSword) {
            ctx.soundMgr.playSwordSummon();
          } else {
            ctx.soundMgr.playSlash(step);
          }
        },
        2: () => {
          if (!ctx.isDashing) {
            ctx.playerBody.setVelocityX(ctx.playerBody.velocity.x * 0.25);
          }
          if (step === 1) {
            // 藏劍式 1 段：撥弦發出中距離「月牙風刃音波」（使用專屬風刃圖集，與實體飛劍區隔）
            this.spawnGuqinStringsVfx(ctx, ctx.playerX + ctx.facing * 52, ctx.playerCenterY - 8);
            ctx.spawnRingVfx(ctx.playerX + ctx.facing * 58, ctx.playerCenterY - 4, 0x5eead4);
            this.spawnSwordQiWave(
              ctx,
              ctx.playerX + ctx.facing * 42,
              ctx.playerCenterY - 6,
              ctx.facing * 720,
              20,
              7,
              0x5eead4,
              inImmortal ? 1.25 : 0.96
            );
          } else if (step === 2) {
            this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 68, ctx.playerCenterY, 0x5eead4, 1.05, -14);
          } else if (step === 3) {
            this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 70, ctx.playerCenterY - 4, 0x5eead4, 1.12, -22);
          } else {
            // 藏劍式 4 段：撥弦炸開「五線譜琴弦＋青玉劍陣」8 幀專屬特效 ＋ 3 道扇形月牙風刃
            this.spawnGuqinBurstVfx(ctx, ctx.playerX + ctx.facing * 78, ctx.playerCenterY - 8, inImmortal ? 1.2 : 1.0);
            ctx.spawnRingVfx(ctx.playerX + ctx.facing * 62, ctx.playerCenterY - 4, 0xfef08a);
            for (const a of [-0.22, 0, 0.22]) {
              this.spawnSwordQiWave(
                ctx,
                ctx.playerX + ctx.facing * 48,
                ctx.playerCenterY - 8,
                Math.cos(a) * ctx.facing * 760,
                22,
                8,
                a === 0 ? 0xfef08a : 0xffffff,
                inImmortal ? 1.28 : 1.02,
                Math.sin(a) * 320
              );
            }
          }

          const primary = ctx.getPrimaryTarget();
          const finalDmg =
            inImmortal && primary ? Math.round(dmg * primary.getMindLockMultiplier()) : dmg;
          const meleeRange = inImmortal ? 198 : 155;
          // 執劍式 3 段採「突刺＋旋身斬」近戰二連多段判定
          const firstHitDmg = step === 3 ? Math.round(finalDmg * 0.52) : finalDmg;
          const firstHitTough = step === 3 ? Math.max(6, Math.round(toughDmg * 0.55)) : toughDmg;
          const hit = ctx.checkMeleeHit(
            meleeRange,
            firstHitDmg,
            firstHitTough,
            ctx.facing * (isFinisher ? 200 : step === 3 ? 65 : 95),
            step === 2 ? -120 : isFinisher ? -150 : -35,
            isFinisher ? 90 : step === 3 ? 34 : 50,
            isFinisher ? (enemy) => enemy.addMindLock(1) : undefined
          );

          if (step === 3) {
            ctx.scene.time.delayedCall(92, () => {
              if (!ctx.scene.scene.isActive()) return;
              ctx.soundMgr.playSlash(4);
              this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 72, ctx.playerCenterY + 6, 0xfef08a, 1.18, 24);
              const hit2 = ctx.checkMeleeHit(
                meleeRange + 12,
                Math.round(finalDmg * 0.58),
                Math.max(6, Math.round(toughDmg * 0.6)),
                ctx.facing * 125,
                -80,
                48
              );
              if (hit2 && !hit) {
                const hitNow2 = ctx.scene.time.now;
                if (inImmortal) {
                  this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 20);
                  this.extendImmortalOnHit(hitNow2);
                } else {
                  this.addSwordSoul(25, hitNow2);
                }
              }
            });
          }

          if (hit) {
            const hitNow = ctx.scene.time.now;
            if (inImmortal) {
              this.heartSwordIntent = Math.min(
                100,
                this.heartSwordIntent + (isFinisher ? 30 : 20)
              );
              this.extendImmortalOnHit(hitNow);
            } else if (isHiddenSword) {
              this.addQinHeart(isFinisher ? 35 : 25, hitNow);
            } else {
              this.addSwordSoul(25, hitNow);
            }
          }

          // 曇體仙身：執劍式 2/3 段亦額外揮出大範圍青藍「氣動劍氣波」（1/4 段本身已強化為大月牙風刃）
          if (inImmortal && !isHiddenSword) {
            this.spawnSwordQiWave(
              ctx,
              ctx.playerX + ctx.facing * 56,
              ctx.playerCenterY - 4,
              ctx.facing * 740,
              24,
              8,
              0x5eead4,
              1.15
            );
          }
        },
        3: () => {
          ctx.setAttackCancelable(true);
        },
      },
      () => {
        if (!ctx.isDashing) ctx.playerBody.setVelocityX(0);
        ctx.setAttacking(false);
      }
    );
  }

  private performAerialAttack(ctx: CharacterContext, now: number): void {
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.setLowGravityUntil(now + 460);
    const steerX = ctx.inputManager.getMoveX();
    ctx.playerBody.setVelocityX(steerX !== 0 ? steerX * 135 : ctx.playerBody.velocity.x * 0.25);
    const inImmortal = now < this.spiritActiveUntil;
    const targetFall = inImmortal
      ? Math.round(ctx.config.airPhysics.airAttackFallSpeed * 0.45)
      : ctx.config.airPhysics.airAttackFallSpeed;
    ctx.playerBody.setVelocityY(Math.max(ctx.playerBody.velocity.y * 0.25, targetFall));

    this.airComboStep = (this.airComboStep % 3) + 1;
    const step = this.airComboStep;

    // 空中 1–3 段皆為執劍式揮斬：第 1 段改播 atk2（揮劍）而非 atk1（撥弦）
    const animKey: HeroAnimKey = step === 1 ? 'atk2' : step === 2 ? 'atk3' : 'atk2';
    const baseDmg = step === 1 ? 36 : step === 2 ? 42 : 54;
    const dmg = inImmortal ? Math.round(baseDmg * 1.2) : baseDmg;
    const tough = step === 1 ? 10 : step === 2 ? 12 : 16;

    ctx.playHeroAnim(
      ctx.hasHeroAnim(animKey) ? animKey : 'attack',
      0,
      {
        1: () => {
          ctx.soundMgr.playSlash(step + 1);
        },
        2: () => {
          // 空中三段皆為「執劍式」滯空斬擊，全段累積「劍韻」；第 3 段落地後接普攻直跳地面第 3 段
          if (step === 1) {
            this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 58, ctx.playerCenterY - 6, 0x5eead4, 1.12, -18);
          } else if (step === 2) {
            this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 64, ctx.playerCenterY, 0x5eead4, 1.2, 6);
          } else {
            this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 64, ctx.playerCenterY, 0x5eead4, 1.25, -25);
            this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 64, ctx.playerCenterY, 0xfef08a, 1.25, 25);
            this.afterAir3A3Until = ctx.scene.time.now + 950;
          }
          const hit = ctx.checkMeleeHit(inImmortal ? 195 : 160, dmg, tough, ctx.facing * 85, -140, 48);
          if (hit) {
            const hitNow = ctx.scene.time.now;
            if (inImmortal) {
              this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 20);
              this.extendImmortalOnHit(hitNow);
            } else {
              this.addSwordSoul(20, hitNow);
            }
          }
          if (inImmortal) {
            this.spawnSwordQiWave(
              ctx,
              ctx.playerX + ctx.facing * 52,
              ctx.playerCenterY,
              ctx.facing * 700,
              22,
              7,
              0x5eead4,
              1.08
            );
          }
        },
        3: () => {
          ctx.setAttackCancelable(true);
        },
      },
      () => {
        if (!ctx.isDashing) ctx.playerBody.setVelocityX(ctx.playerBody.velocity.x * 0.25);
        ctx.setAttacking(false);
      }
    );
  }

  private performSkill2(ctx: CharacterContext, now: number): void {
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    ctx.autoFaceNearestEnemy(1400);
    this.qinHeart = 0;
    this.swordSoul = 0;
    this.heartSwordIntent = 0;
    this.playingTianJunFinisher = false;
    this.pendingImmortalTransform = true;
    ctx.setS2ReadyAt(now + ctx.s2CooldownMs);
    const immortalMs = ctx.config.skills.immortalDurationMs || 10000;
    ctx.setHeroForm('base');
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    ctx.grantInvul(540);
    ctx.lockTagSwitchUntil(now + 490);
    ctx.startAfterimageTrail(240, 42, 0x5eead4, 0.5);

    ctx.emitBanner('重擊・突進居合弦劍 → 曇體仙身！');

    let unlocked = false;
    const releaseSkill2 = () => {
      if (unlocked) return;
      unlocked = true;
      this.pendingImmortalTransform = false;
      if (!this.playingTianJunFinisher) {
        this.gentleHoverUntil = 0;
        ctx.setAttacking(false);
        ctx.setInvulnerable(false);
      }
    };

    // Beat 0 (0ms): 高速突進（dash F1 前傾疾衝）→ 75ms 居合斬劈開（skill1 F2）
    ctx.setHeroStaticFrame('dash', 1);
    ctx.playerBody.setVelocity(ctx.facing * 580, -35);
    ctx.soundMgr.playDash();
    ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0x34d399, 1.2);

    ctx.scheduleActiveBeat(75, () => {
      if (!ctx.scene.scene.isActive() || this.playingTianJunFinisher || !this.pendingImmortalTransform) return;
      ctx.setHeroStaticFrame('skill1', 2);
      ctx.soundMgr.playSlash(4);
      this.spawnJadeInkSlash(ctx, ctx.playerX + ctx.facing * 88, ctx.playerCenterY - 4, 0x5eead4, 1.68, -8);
      ctx.checkMeleeHit(245, 88, 28, ctx.facing * 180, -210, 72, (enemy) =>
        enemy.addMindLock(3)
      );
    });

    // Beat 1 (180ms): 煞停破境切換銀白髮【曇體仙身】
    ctx.scheduleActiveBeat(180, () => {
      if (!ctx.scene.scene.isActive() || this.playingTianJunFinisher || !this.pendingImmortalTransform) return;
      this.pendingImmortalTransform = false;
      ctx.playerBody.setVelocityX(0);
      this.gentleHoverOffsetY = 48;
      this.gentleHoverUntil = ctx.scene.time.now + 300;
      this.spiritExtendedMs = 0;
      this.immortalActiveFlag = true;
      this.spiritActiveUntil = ctx.scene.time.now + immortalMs;
      ctx.setHeroForm('alt');
      ctx.setHeroStaticFrame('skill2', 2);
      ctx.soundMgr.playSwordSummon();
      ctx.scene.cameras.main.flash(110, 140, 235, 225);
      ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0xfef08a, 1.45);
      ctx.scene.cameras.main.shake(120, 0.006);
      this.ensureSpiritOrb(ctx);
    });

    ctx.scheduleActiveBeat(340, () => {
      if (!ctx.scene.scene.isActive() || this.playingTianJunFinisher) return;
      ctx.setHeroStaticFrame('skill2', 3);
    });

    ctx.scheduleActiveBeat(490, () => {
      if (!ctx.scene.scene.isActive() || this.playingTianJunFinisher) return;
      releaseSkill2();
      if (ctx.hasHeroAnim('idle')) {
        ctx.playHeroAnim('idle', -1);
      }
    });
  }

  private performTianJunFinisher(ctx: CharacterContext, isPityAuto = false): void {
    if (this.playingTianJunFinisher) return;
    this.activeSkill1Timeline?.cancel();
    this.activeSkill1Timeline = null;
    ctx.autoFaceNearestEnemy(1400);
    const now = ctx.scene.time.now;
    this.spiritActiveUntil = 0;
    this.immortalActiveFlag = false;
    this.spiritExtendedMs = 0;
    this.heartSwordIntent = 0;
    this.playingTianJunFinisher = true;
    this.gentleHoverOffsetY = 74;
    this.gentleHoverUntil = now + 1140;
    ctx.setHeroForm('alt');
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);

    ctx.emitBanner(
      isPityAuto ? '保底終結！天鈞蕩煞・劍起坤輿！' : '天鈞蕩煞・弦音碎玉，劍起坤輿！'
    );

    const getTargetX = () => {
      const target = ctx.getPrimaryTarget();
      return target ? target.sprite.x : ctx.playerX + ctx.facing * 200;
    };

    // Beat 1 (0-480ms): Light mid-air hover + physical dark-wood Guqin F0/F1 + ground resonance array
    ctx.setHeroStaticFrame('skill2', 0);
    ctx.soundMgr.playSwordSummon();
    this.spawnGuqinStringsVfx(ctx, ctx.playerX + ctx.facing * 28, ctx.playerCenterY - 6);
    ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY + 26, 0x5eead4, 1.35);
    this.spawnGoldenRuneCircle(
      ctx,
      Phaser.Math.Clamp(getTargetX(), 90, 2310),
      ctx.groundY - 6,
      1.15,
      true,
      640,
      8,
      0.72
    );

    ctx.scene.time.delayedCall(140, () => {
      if (!ctx.scene.scene.isActive() || !this.playingTianJunFinisher) return;
      ctx.setHeroStaticFrame('skill2', 1);
      ctx.soundMgr.playSwordSummon();
      this.spawnGuqinStringsVfx(ctx, ctx.playerX + ctx.facing * 32, ctx.playerCenterY - 12);
      ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY - 6, 0x7dd3fc, 1.45);
    });

    // 5 homing flying swords fanning out in a sweeping curve around floating Qingxiao
    const homingBarrage: Array<{
      delay: number;
      ox: number;
      oy: number;
      vx: number;
      vy: number;
    }> = [
      { delay: 110, ox: -36, oy: -42, vx: -180, vy: -320 },
      { delay: 185, ox: -8, oy: -64, vx: 220, vy: -380 },
      { delay: 260, ox: 28, oy: -48, vx: 420, vy: -240 },
      { delay: 335, ox: 42, oy: -18, vx: 480, vy: -110 },
      { delay: 410, ox: 18, oy: 10, vx: 380, vy: -60 },
    ];
    for (const swordSpec of homingBarrage) {
      ctx.scene.time.delayedCall(swordSpec.delay, () => {
        if (!ctx.scene.scene.isActive() || !this.playingTianJunFinisher) return;
        ctx.soundMgr.playSlash(2);
        this.spawnFlyingSword(
          ctx,
          ctx.playerX + swordSpec.ox * ctx.facing,
          ctx.playerCenterY + swordSpec.oy,
          swordSpec.vx * ctx.facing,
          swordSpec.vy,
          true,
          24,
          7,
          18,
          0xffffff,
          0.32
        );
      });
    }

    ctx.scene.time.delayedCall(340, () => {
      if (!ctx.scene.scene.isActive() || !this.playingTianJunFinisher) return;
      const tx = Phaser.Math.Clamp(getTargetX(), 90, 2310);
      ctx.spawnHitSpark(tx, ctx.groundY - 12, ctx.facing, true, {
        primary: 0x5eead4,
        secondary: 0xfef08a,
      });
    });

    // Beat 2 (520ms): Skyward Yunlang raise F2 + earth-piercing giant crystal sword beneath enemy feet
    ctx.scene.time.delayedCall(520, () => {
      if (!ctx.scene.scene.isActive() || !this.playingTianJunFinisher) return;
      ctx.autoFaceNearestEnemy(1400);
      const eruptX = Phaser.Math.Clamp(getTargetX(), 90, 2310);
      ctx.setHeroStaticFrame('skill2', 2);
      ctx.soundMgr.playUltimate(ctx.config.voice?.ultLine ?? ctx.config.hud.ultSubtitle, ctx.config.id);
      this.spawnUpwardKunYuSword(ctx, eruptX);

      ctx.scene.time.delayedCall(45, () => {
        if (!ctx.scene.scene.isActive() || !this.playingTianJunFinisher) return;
        ctx.soundMgr.playBreak();
        ctx.scene.cameras.main.flash(220, 185, 250, 255);
        ctx.scene.cameras.main.shake(280, 0.018);
        ctx.cameraZoomPunch(1.13, 150);
        this.spawnGoldenRuneCircle(ctx, eruptX, ctx.groundY - 6, 1.4, true, 780, 8, 0.95);
        this.spawnGiantSwordQiAura(ctx, eruptX, ctx.groundY, 880);
        ctx.spawnGroundDust(eruptX, ctx.groundY, 14, 125);
        ctx.spawnRingVfx(eruptX, ctx.groundY - 36, 0x5eead4, 2.2);
        ctx.spawnRingVfx(eruptX, ctx.groundY - 18, 0x7dd3fc, 1.65);

        const lockTarget = ctx.getPrimaryTarget();
        const amplified = Math.round(
          135 * (lockTarget ? lockTarget.getMindLockMultiplier() : 1)
        );
        ctx.checkAoeHitAt(
          eruptX,
          ctx.groundY - 130,
          210,
          240,
          amplified,
          50,
          ctx.facing * 90,
          -440,
          110,
          (enemy) => this.detonateMaxMindLock(ctx, enemy, ctx.scene.time.now)
        );
      });
    });

    // Beat 3 (840-1120ms): Calm recovery pose F3 -> release hover, restore base form, refund +25 QinHeart
    ctx.scene.time.delayedCall(840, () => {
      if (!ctx.scene.scene.isActive() || !this.playingTianJunFinisher) return;
      ctx.setHeroStaticFrame('skill2', 3);
    });

    ctx.scene.time.delayedCall(1120, () => {
      this.playingTianJunFinisher = false;
      this.gentleHoverUntil = 0;
      if (ctx.scene.scene.isActive()) {
        ctx.setHeroForm('base');
        // 縮短第二輪暖機時間：終結技結束後返還 25 點琴心
        this.qinHeart = Math.min(100, this.qinHeart + 25);
        ctx.addEnergy(25);
      }
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
    });
  }

  /**
   * 浮聲一剎・行罰：向前緩慢推進的氣動旋風（使用 4 幀水墨氣動旋風圖集，多段傷害＋小幅聚怪＋打斷詠唱）
   */
  private spawnAeroVortex(
    ctx: CharacterContext,
    startX: number,
    floorY: number,
    facing: 1 | -1,
    introBoost: boolean,
    inImmortal: boolean
  ): void {
    const texKey = ctx.scene.textures.exists('vfx_qingxiao_vortex')
      ? 'vfx_qingxiao_vortex'
      : 'vfx_qingxiao_slash';
    const sprite = ctx.scene.add
      .sprite(startX, floorY + 4, texKey, 0)
      .setOrigin(0.5, 1)
      .setScale(introBoost ? 1.05 : 0.92)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setAlpha(0.96)
      .setDepth(13);

    const animKey = 'vfx_qingxiao_vortex_anim';
    if (ctx.scene.anims.exists(animKey)) {
      sprite.play({ key: animKey, repeat: -1 });
    }

    this.activeVortices.push({
      sprite,
      x: startX,
      y: floorY,
      vx: facing * 335,
      remainingMs: 1350,
      tickCd: 40,
      dmgPerTick: introBoost ? 26 : 20,
      inImmortal,
      qinGained: 0,
      qinCap: introBoost ? 45 : 35,
    });
  }

  private updateVortices(ctx: CharacterContext, now: number, delta: number): void {
    if (this.activeVortices.length === 0) return;
    const dt = delta * 0.001;
    for (let i = this.activeVortices.length - 1; i >= 0; i--) {
      const v = this.activeVortices[i];
      v.remainingMs -= delta;
      v.x = Phaser.Math.Clamp(v.x + v.vx * dt, 70, 2330);
      if (v.sprite.scene) {
        v.sprite.setPosition(v.x, v.y + 4);
        if (v.remainingMs < 240) {
          v.sprite.setAlpha(Math.max(0, v.remainingMs / 240) * 0.95);
        }
      }

      v.tickCd -= delta;
      if (v.tickCd <= 0 && v.remainingMs > 60) {
        v.tickCd = 180;
        const dir = Math.sign(v.vx) || 1;
        let hitAny = false;
        ctx.checkAoeHitAt(
          v.x,
          v.y - 96,
          88,
          122,
          v.dmgPerTick,
          8,
          dir * 45,
          -40,
          18,
          (enemy) => {
            hitAny = true;
            // 小幅聚怪牽引（非 Boss 輕微拉向旋風中心，打斷後排詠唱）
            if (!enemy.isBoss()) {
              const pull = Phaser.Math.Clamp((v.x - enemy.body.center.x) * 0.28, -34, 34);
              enemy.body.x = Phaser.Math.Clamp(enemy.body.x + pull, 40, 2320);
              enemy.syncVisualFromBody();
            }
            enemy.addMindLock(1);
          }
        );
        if (hitAny) {
          if (v.inImmortal) {
            this.heartSwordIntent = Math.min(100, this.heartSwordIntent + 10);
          } else if (v.qinGained < v.qinCap) {
            const stepGain = Math.min(14, v.qinCap - v.qinGained);
            v.qinGained += stepGain;
            this.addQinHeart(stepGain, now);
          }
        }
      }

      if (v.remainingMs <= 0) {
        if (v.sprite.scene) v.sprite.destroy();
        this.activeVortices.splice(i, 1);
      }
    }
  }

  private cleanupVortices(): void {
    for (const v of this.activeVortices) {
      if (v.sprite.scene) v.sprite.destroy();
    }
    this.activeVortices = [];
  }

  /**
   * 藏劍式 1/4 段＆曇體仙身專屬「月牙風刃／氣動劍氣波」：
   * 播放 8 幀水墨破風月牙動態圖集（ADD 混合，純手繪螺旋尾流、關閉程式尾拖避免疊線）
   */
  private spawnSwordQiWave(
    ctx: CharacterContext,
    x: number,
    y: number,
    vx: number,
    damage: number,
    toughnessDamage: number,
    tint: number,
    scale = 1.15,
    vy = 0
  ): void {
    const hasCrescent = ctx.scene.textures.exists('vfx_qingxiao_wind_crescent');
    const texKey = hasCrescent ? 'vfx_qingxiao_wind_crescent' : 'vfx_qingxiao_slash';
    const animKey = hasCrescent ? 'vfx_qingxiao_wind_crescent_anim' : undefined;
    // Preserve native ice-cyan painted gradient unless a gold accent tint is requested
    const effectiveTint = tint === 0x5eead4 ? 0xffffff : tint;
    ctx.spawnProjectile({
      textureKey: texKey,
      animKey,
      animRepeat: -1,
      x,
      y,
      vx,
      vy,
      behavior: 'linear',
      damage,
      toughnessDamage,
      hitstopMs: 26,
      tint: effectiveTint,
      blendMode: Phaser.BlendModes.NORMAL,
      scale: scale * 0.72,
      lifeMs: 620,
      impactRingColor: tint === 0xffffff ? 0x5eead4 : tint,
      onHit: () => {
        const hitNow = ctx.scene.time.now;
        if (hitNow < this.spiritActiveUntil) {
          this.extendImmortalOnHit(hitNow);
        }
      },
    });
  }

  /**
   * 藏劍式第 4 段終結「化弦為劍」專屬 8 幀琴弦五線譜＋青玉劍陣爆發特效
   */
  private spawnGuqinBurstVfx(
    ctx: CharacterContext,
    x: number,
    y: number,
    scale = 1.0
  ): void {
    const texKey = 'vfx_qingxiao_guqin_burst';
    const animKey = 'vfx_qingxiao_guqin_burst_anim';
    if (!ctx.scene.textures.exists(texKey) || !ctx.scene.anims.exists(animKey)) {
      this.spawnGuqinStringsVfx(ctx, x, y);
      return;
    }
    const sp = ctx.scene.add
      .sprite(x, y, texKey, 0)
      .setScale(scale * 0.96)
      .setFlipX(ctx.facing < 0)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setDepth(17);
    sp.play({ key: animKey, repeat: 0 });
    sp.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (sp.scene) sp.destroy();
    });
  }

  private updateSurfSword(ctx: CharacterContext, now: number, onFloor: boolean): void {
    if (!this.surfSword) return;
    // Show underfoot sword during airborne sword-dash (御劍疾行), low-gravity air combat,
    // Immortal form, or Ult hover — not on ordinary ground dashes or simple hops.
    const active =
      now < this.spiritActiveUntil ||
      now < ctx.ultHoverUntil ||
      now < this.gentleHoverUntil ||
      (!onFloor && (ctx.isDashing || now < ctx.lowGravityUntil));
    this.surfSword.setVisible(active);
    if (!active) {
      this.surfTrailPoints = [];
      this.surfTrailGfx?.clear();
      return;
    }

    this.surfSword.setPosition(ctx.playerBody.center.x, ctx.playerBody.bottom - 2);
    this.surfSword.setFlipX(ctx.facing < 0);
    const tilt = Phaser.Math.Clamp(ctx.playerBody.velocity.y * 0.015, -10, 12);
    this.surfSword.setAngle(ctx.facing * tilt);

    if (this.surfTrailGfx) {
      const tx = ctx.playerBody.center.x - ctx.facing * 30;
      const ty = ctx.playerBody.bottom - 2;
      const prev = this.surfTrailPoints[this.surfTrailPoints.length - 1];
      if (prev && Math.hypot(tx - prev.x, ty - prev.y) > 150) {
        this.surfTrailPoints = [];
      }
      const speed = Math.hypot(ctx.playerBody.velocity.x, ctx.playerBody.velocity.y);
      if (speed > 45 || ctx.isDashing) {
        this.surfTrailPoints.push({ x: tx, y: ty });
        while (this.surfTrailPoints.length > 9) {
          this.surfTrailPoints.shift();
        }
      } else if (this.surfTrailPoints.length > 0) {
        this.surfTrailPoints.shift();
      }
      this.surfTrailGfx.clear();
      this.drawTaperedSilkRibbon(this.surfTrailGfx, this.surfTrailPoints, 0x38bdf8, 0xe0f2fe, 3.4, 0.42, 0.55);
    }
  }

  private ensureSpiritOrb(ctx: CharacterContext): void {
    if (this.spiritOrb) return;
    this.spiritRingBack = ctx.scene.add
      .image(ctx.playerX, ctx.playerCenterY, 'vfx_qingxiao_rune_ring')
      .setScale(0.34)
      .setAlpha(0.46)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setDepth(8.8);

    this.immortalQiBackGfx = ctx.scene.add
      .graphics()
      .setDepth(9.4)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.immortalQiFrontGfx = ctx.scene.add
      .graphics()
      .setDepth(10.6)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.spiritTrailGfx = ctx.scene.add
      .graphics()
      .setDepth(11.6)
      .setBlendMode(Phaser.BlendModes.ADD);

    this.spiritBladeTrails = [[], [], []];
    this.immortalRippleTimer = 0;
    this.lastSpiritAnchorX = ctx.playerX;
    this.lastSpiritAnchorY = ctx.playerCenterY;

    const container = ctx.scene.add.container(ctx.playerX, ctx.playerCenterY);
    container.setDepth(12);

    this.spiritBlades = [];
    for (let i = 0; i < 3; i++) {
      const blade = ctx.scene.add
        .image(0, 0, 'vfx_qingxiao_sword')
        .setScale(0.162)
        .setAlpha(0.92)
        .setBlendMode(Phaser.BlendModes.NORMAL);
      container.add(blade);
      this.spiritBlades.push(blade);
    }

    this.spiritOrb = container;
  }

  private cleanupSpiritOrb(): void {
    if (this.spiritOrb) {
      this.spiritOrb.destroy();
      this.spiritOrb = null;
      this.spiritBlades = [];
    }
    if (this.spiritRingBack) {
      this.spiritRingBack.destroy();
      this.spiritRingBack = null;
    }
    if (this.immortalQiBackGfx) {
      this.immortalQiBackGfx.destroy();
      this.immortalQiBackGfx = null;
    }
    if (this.immortalQiFrontGfx) {
      this.immortalQiFrontGfx.destroy();
      this.immortalQiFrontGfx = null;
    }
    if (this.spiritTrailGfx) {
      this.spiritTrailGfx.destroy();
      this.spiritTrailGfx = null;
    }
    this.spiritBladeTrails = [[], [], []];
  }

  private updateSpiritCompanion(ctx: CharacterContext, now: number, delta: number): void {
    if (now >= this.spiritActiveUntil) {
      if (this.immortalActiveFlag && !this.playingTianJunFinisher) {
        this.immortalActiveFlag = false;
        this.spiritExtendedMs = 0;
        if (this.heartSwordIntent >= 80) {
          // 退場保底：心劍意達 80 以上時自動施放一次標準倍率《天鈞蕩煞》再切回藍髮
          this.cleanupSpiritOrb();
          if (this.immortalAuraSprite?.visible) {
            this.immortalAuraSprite.setVisible(false);
          }
          this.performTianJunFinisher(ctx, true);
          return;
        }
        const energyRefund = Math.floor(this.heartSwordIntent / 10) * 2;
        this.heartSwordIntent = 0;
        if (energyRefund > 0) {
          ctx.addEnergy(energyRefund);
          ctx.emitBanner(`曇體仙身結束 · 返還能量 +${energyRefund}`);
        }
      }
      if (!this.playingTianJunFinisher && ctx.heroForm !== 'base') {
        ctx.setHeroForm('base');
      }
      this.cleanupSpiritOrb();
      if (this.immortalAuraSprite?.visible) {
        this.immortalAuraSprite.setVisible(false);
      }
      return;
    }

    if (ctx.heroForm !== 'alt') {
      ctx.setHeroForm('alt');
    }

    this.ensureSpiritOrb(ctx);
    if (!this.spiritOrb) return;

    this.spiritBobPhase += delta * 0.0045;

    if (this.immortalAuraSprite) {
      this.immortalAuraSprite
        .setVisible(true)
        .setPosition(ctx.playerSprite.x, ctx.playerSprite.y)
        .setFlipX(ctx.playerSprite.flipX)
        .setTexture(ctx.playerSprite.texture.key, ctx.playerSprite.frame.name)
        .setAlpha(0.1 + Math.sin(this.spiritBobPhase * 1.5) * 0.035);
    }

    if (
      Math.hypot(ctx.playerX - this.lastSpiritAnchorX, ctx.playerCenterY - this.lastSpiritAnchorY) >
      160
    ) {
      this.spiritBladeTrails = [[], [], []];
    }
    this.lastSpiritAnchorX = ctx.playerX;
    this.lastSpiritAnchorY = ctx.playerCenterY;

    this.renderImmortalQiRibbons(ctx);

    this.immortalRippleTimer -= delta;
    if (this.immortalRippleTimer <= 0) {
      this.immortalRippleTimer = 380;
      const rippleCol = Math.random() > 0.4 ? 0x5eead4 : 0x7dd3fc;
      const ripple = ctx.scene.add
        .ellipse(ctx.playerX, ctx.playerBottomY - 8, 72, 18, rippleCol, 0)
        .setStrokeStyle(1.5, rippleCol, 0.34)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9.3);
      ctx.scene.tweens.add({
        targets: ripple,
        y: ctx.playerBottomY - 74,
        scaleX: 1.42,
        scaleY: 1.15,
        alpha: 0,
        duration: 520,
        ease: 'Cubic.easeOut',
        onComplete: () => ripple.destroy(),
      });
    }

    this.immortalMoteTimer -= delta;
    if (this.immortalMoteTimer <= 0) {
      this.immortalMoteTimer = 175;
      const side = Math.random() < 0.5 ? -1 : 1;
      const mx = ctx.playerX + side * Phaser.Math.Between(18, 46);
      const my = ctx.playerBottomY - Phaser.Math.Between(12, 110);
      const mote = ctx.scene.add
        .circle(
          mx,
          my,
          Phaser.Math.FloatBetween(1.6, 3.0),
          Math.random() > 0.35 ? 0x5eead4 : 0xfef08a,
          0.52
        )
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(9.6);
      ctx.scene.tweens.add({
        targets: mote,
        y: my - Phaser.Math.Between(36, 68),
        x: mx + Phaser.Math.Between(-14, 14),
        alpha: 0,
        scale: 0.2,
        duration: 480,
        ease: 'Cubic.easeOut',
        onComplete: () => mote.destroy(),
      });
    }

    if (this.spiritRingBack) {
      this.spiritRingBack
        .setPosition(ctx.playerX, ctx.playerCenterY - 4)
        .setAngle(this.spiritRingBack.angle + delta * 0.055)
        .setAlpha(0.42 + Math.sin(this.spiritBobPhase * 1.4) * 0.08);
    }

    const orbY = ctx.playerCenterY - 6;
    this.spiritOrb.setPosition(ctx.playerX, orbY);
    this.spiritBlades.forEach((blade, idx) => {
      const a = this.spiritBobPhase * 1.45 + (idx * Math.PI * 2) / 3;
      const rx = Math.cos(a) * 60;
      const ry = Math.sin(a) * 28;
      blade.setPosition(rx, ry);
      blade.setRotation(a + Math.PI / 2);
      blade.setScale(0.14 + (Math.sin(a) + 1) * 0.022);
      blade.setAlpha(0.6 + (Math.sin(a) + 1) * 0.18);

      const trail = this.spiritBladeTrails[idx];
      trail.push({ x: ctx.playerX + rx, y: orbY + ry });
      while (trail.length > 10) {
        trail.shift();
      }
    });

    if (this.spiritTrailGfx) {
      this.spiritTrailGfx.clear();
      for (const trail of this.spiritBladeTrails) {
        this.drawTaperedSilkRibbon(this.spiritTrailGfx, trail, 0x7dd3fc, 0xe0f2fe, 3.2, 0.36, 0.52);
      }
    }
  }

  private drawTaperedSilkRibbon(
    gfx: Phaser.GameObjects.Graphics,
    pts: readonly { x: number; y: number }[],
    outerColor: number,
    coreColor: number,
    maxWidth: number,
    outerAlpha: number,
    coreAlpha: number
  ): void {
    if (pts.length < 2) return;
    for (let k = 1; k < pts.length; k++) {
      const t = k / (pts.length - 1);
      const p0 = pts[k - 1];
      const p1 = pts[k];
      gfx.lineStyle(
        Math.max(0.5, maxWidth * Math.pow(t, 1.35)),
        outerColor,
        outerAlpha * Math.pow(t, 1.45)
      );
      gfx.lineBetween(p0.x, p0.y, p1.x, p1.y);
      gfx.lineStyle(
        Math.max(0.4, maxWidth * 0.34 * Math.pow(t, 1.15)),
        coreColor,
        coreAlpha * Math.pow(t, 1.25)
      );
      gfx.lineBetween(p0.x, p0.y, p1.x, p1.y);
    }
  }

  private renderImmortalQiRibbons(ctx: CharacterContext): void {
    if (!this.immortalQiBackGfx || !this.immortalQiFrontGfx) return;
    this.immortalQiBackGfx.clear();
    this.immortalQiFrontGfx.clear();

    const cx = ctx.playerX;
    const baseY = ctx.playerBottomY - 6;
    const steps = 24;

    const strands: Array<{
      outerColor: number;
      coreColor: number;
      turns: number;
      height: number;
      radius: number;
      baseWidth: number;
      baseAlpha: number;
      speed: number;
      phaseOffset: number;
    }> = [
      {
        outerColor: 0x5eead4,
        coreColor: 0xe0f2fe,
        turns: 1.85,
        height: 118,
        radius: 44,
        baseWidth: 4.8,
        baseAlpha: 0.18,
        speed: 1.0,
        phaseOffset: 0,
      },
      {
        outerColor: 0x38bdf8,
        coreColor: 0xbae6fd,
        turns: 1.65,
        height: 108,
        radius: 38,
        baseWidth: 4.2,
        baseAlpha: 0.17,
        speed: -0.82,
        phaseOffset: Math.PI * 0.92,
      },
      {
        outerColor: 0xfef08a,
        coreColor: 0xffffff,
        turns: 1.45,
        height: 102,
        radius: 48,
        baseWidth: 2.1,
        baseAlpha: 0.14,
        speed: 1.25,
        phaseOffset: Math.PI * 1.48,
      },
    ];

    for (const strand of strands) {
      const phase = this.spiritBobPhase * 1.35 * strand.speed + strand.phaseOffset;
      let prevX = 0;
      let prevY = 0;
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const env = Math.sin(s * Math.PI);
        const ang = phase + s * Math.PI * 2 * strand.turns;
        const r = strand.radius * (0.45 + env * 0.6);
        const px = cx + Math.cos(ang) * r;
        const py = baseY - s * strand.height;
        if (i > 0) {
          const z = Math.sin(ang);
          const targetGfx = z >= 0 ? this.immortalQiFrontGfx : this.immortalQiBackGfx;
          const faceGuard = z >= 0 && s > 0.62 ? 0.38 : 1.0;
          const alpha = strand.baseAlpha * env * faceGuard;
          const w = Math.max(0.6, strand.baseWidth * env);
          if (alpha > 0.01) {
            targetGfx.lineStyle(w, strand.outerColor, alpha);
            targetGfx.lineBetween(prevX, prevY, px, py);
            targetGfx.lineStyle(Math.max(0.4, w * 0.36), strand.coreColor, Math.min(0.42, alpha * 1.45));
            targetGfx.lineBetween(prevX, prevY, px, py);
          }
        }
        prevX = px;
        prevY = py;
      }
    }
  }

  private fireSpiritCompanionSword(ctx: CharacterContext): void {
    if (!this.spiritOrb) return;
    ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0x38bdf8);
    const yOffsets = [-22, 18];
    yOffsets.forEach((yo, idx) => {
      ctx.scene.time.delayedCall(idx * 65, () => {
        if (!ctx.scene.scene.isActive() || !this.spiritOrb) return;
        this.spawnFlyingSword(
          ctx,
          ctx.playerX + ctx.facing * 26,
          ctx.playerCenterY + yo,
          ctx.facing * 680,
          yo * 2.5,
          true,
          26,
          8,
          20,
          0xffffff,
          0.3
        );
      });
    });
  }

  private spawnFlyingSword(
    ctx: CharacterContext,
    x: number,
    y: number,
    vx: number,
    vy: number,
    homing: boolean,
    damage: number,
    toughnessDamage: number,
    hitstopMs: number,
    tint: number,
    scale: number,
    onHit?: Parameters<CharacterContext['spawnProjectile']>[0]['onHit'],
    cyanGoldAfterimage = false
  ): void {
    const scaled = scale * 0.9;
    if (cyanGoldAfterimage) {
      const ghost = ctx.scene.add
        .image(x, y, 'vfx_qingxiao_sword')
        .setBlendMode(Phaser.BlendModes.ADD)
        .setTint(0xfef08a)
        .setAlpha(0.55)
        .setScale(scaled * 1.08)
        .setRotation(Math.atan2(vy, vx))
        .setDepth(11.5);
      ctx.scene.tweens.add({
        targets: ghost,
        x: x + vx * 0.045,
        y: y + vy * 0.045,
        alpha: 0,
        scale: scaled * 1.24,
        duration: 180,
        ease: 'Cubic.easeOut',
        onComplete: () => ghost.destroy(),
      });
    }
    ctx.spawnProjectile({
      textureKey: 'vfx_qingxiao_sword',
      x,
      y,
      vx,
      vy,
      behavior: homing ? 'homing' : 'linear',
      damage,
      toughnessDamage,
      hitstopMs,
      tint,
      blendMode: Phaser.BlendModes.NORMAL,
      trail: {
        color: cyanGoldAfterimage ? 0x5eead4 : homing ? 0x5eead4 : 0x38bdf8,
        coreColor: cyanGoldAfterimage ? 0xfef08a : 0xe0f2fe,
        maxPoints: cyanGoldAfterimage ? 15 : homing ? 14 : 11,
        width: Math.max(5, Math.round(scaled * (cyanGoldAfterimage ? 31 : 26))),
        alpha: cyanGoldAfterimage ? 0.86 : 0.74,
        tailOffset: Math.round(scaled * 80),
        blendMode: Phaser.BlendModes.ADD,
        fadeOutMs: cyanGoldAfterimage ? 175 : 130,
      },
      scale: scaled,
      lifeMs: 1100,
      impactRingColor: cyanGoldAfterimage ? 0xfef08a : 0x38bdf8,
      hitRingColor: cyanGoldAfterimage ? 0x5eead4 : 0x7dd3fc,
      onHit,
    });
  }

  private spawnJadeInkSlash(
    ctx: CharacterContext,
    x: number,
    y: number,
    color: number,
    scale: number,
    angleDeg = 0
  ): void {
    ctx.spawnHybridSlashArc(x - ctx.facing * 26, y, {
      angleDeg,
      scale,
      primaryColor: color,
      secondaryColor: color === 0xfef08a ? 0x5eead4 : 0xfef08a,
      sweepDir: angleDeg > 10 ? -1 : 1,
      textureKey: 'vfx_qingxiao_slash',
    });
    ctx.spawnSpriteVfx('vfx_qingxiao_slash', 'vfx_qingxiao_slash_anim', x, y, {
      scale: 0.96 * scale,
      angleDeg: ctx.facing * angleDeg,
      flipX: ctx.facing < 0,
      tint: color === 0xfef08a ? 0xfff3b0 : undefined,
      depth: 16.1,
      blendMode: Phaser.BlendModes.NORMAL,
    });
  }

  private spawnGuqinStringsVfx(ctx: CharacterContext, x: number, y: number): void {
    const g = ctx.scene.add.graphics({ x, y }).setDepth(16).setBlendMode(Phaser.BlendModes.ADD);
    for (let i = -2; i <= 2; i++) {
      const yOff = i * 9;
      g.lineStyle(i === 0 ? 3 : 1.8, i % 2 === 0 ? 0xfef08a : 0x5eead4, 0.92);
      g.beginPath();
      g.moveTo(-72, yOff - 10);
      g.lineTo(72, yOff + 10);
      g.strokePath();
    }
    ctx.scene.tweens.add({
      targets: g,
      alpha: 0,
      scaleY: 1.35,
      duration: 320,
      ease: 'Cubic.easeOut',
      onComplete: () => g.destroy(),
    });
  }

  private ensureUprightGiantSwordTexture(ctx: CharacterContext): string {
    const upKey = 'vfx_qingxiao_giant_sword_up';
    if (!ctx.scene.textures.exists(upKey) && ctx.scene.textures.exists('vfx_qingxiao_giant_sword')) {
      const tex = ctx.scene.textures.get('vfx_qingxiao_giant_sword');
      const srcImg = tex.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
      if (srcImg) {
        const w = srcImg.width || 447;
        const h = srcImg.height || 1024;
        const canvasTex = ctx.scene.textures.createCanvas(upKey, w, h);
        if (canvasTex) {
          const c2d = canvasTex.getContext();
          c2d.save();
          c2d.translate(0, h);
          c2d.scale(1, -1);
          c2d.drawImage(srcImg, 0, 0, w, h);
          c2d.restore();
          canvasTex.refresh();
        }
      }
    }
    return ctx.scene.textures.exists(upKey) ? upKey : 'vfx_qingxiao_giant_sword';
  }

  private spawnUpwardKunYuSword(ctx: CharacterContext, eruptX: number): void {
    const texKey = this.ensureUprightGiantSwordTexture(ctx);
    const floorClipY = ctx.groundY + 12;
    const sword = ctx.scene.add
      .image(eruptX, ctx.groundY + 10, texKey)
      .setOrigin(0.5, 0.0)
      .setScale(0.78, 0.88)
      .setAlpha(0.75)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setDepth(18);
    const swordSheen = ctx.scene.add
      .image(eruptX, ctx.groundY + 10, texKey)
      .setOrigin(0.5, 0.0)
      .setScale(0.78, 0.88)
      .setAlpha(0.16)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(18.1);

    const updateGroundCrop = () => {
      if (!sword.scene) return;
      const visibleH = Math.max(
        2,
        Math.min(sword.height, Math.floor((floorClipY - sword.y) / sword.scaleY))
      );
      sword.setCrop(0, 0, sword.width, visibleH);
      if (swordSheen.scene) {
        swordSheen.setCrop(0, 0, swordSheen.width, visibleH);
      }
    };
    updateGroundCrop();

    // 4 sky-piercing cyan-white vertical light beams matching reference screenshot
    const beamOffsets = [-30, -9, 11, 32];
    beamOffsets.forEach((bx, idx) => {
      const beam = ctx.scene.add
        .rectangle(eruptX + bx, ctx.groundY, idx === 1 || idx === 2 ? 8 : 4, 720, 0xbae6fd, 0.52)
        .setOrigin(0.5, 1.0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(17)
        .setScale(1, 0.15);
      ctx.scene.tweens.add({
        targets: beam,
        scaleY: 1.05,
        alpha: 0,
        duration: 560,
        delay: idx * 24,
        ease: 'Cubic.easeOut',
        onComplete: () => beam.destroy(),
      });
    });

    // 2 hair-thin helical celestial ribbon arcs wrapping the erupting sapphire blade
    const arcGfx = ctx.scene.add
      .graphics({ x: eruptX, y: ctx.groundY })
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(19);
    for (let s = 0; s < 2; s++) {
      const dir = s === 0 ? 1 : -1;
      arcGfx.lineStyle(1.8, s === 0 ? 0xfef08a : 0x7dd3fc, 0.88);
      arcGfx.beginPath();
      arcGfx.moveTo(-110 * dir, 0);
      for (let i = 1; i <= 12; i++) {
        const t = i / 12;
        const ax = Math.sin(t * Math.PI * 1.65) * 96 * dir;
        const ay = -t * 450;
        arcGfx.lineTo(ax, ay);
      }
      arcGfx.strokePath();
    }
    ctx.scene.tweens.add({
      targets: arcGfx,
      scaleY: 1.12,
      alpha: 0,
      duration: 520,
      ease: 'Cubic.easeOut',
      onComplete: () => arcGfx.destroy(),
    });

    ctx.scene.tweens.add({
      targets: [sword, swordSheen],
      y: ctx.groundY - 500,
      scaleX: 0.88,
      scaleY: 0.9,
      duration: 150,
      ease: 'Expo.easeOut',
      onUpdate: updateGroundCrop,
      onComplete: () => {
        updateGroundCrop();
        ctx.scene.tweens.add({
          targets: sword,
          alpha: 0.82,
          yoyo: true,
          duration: 150,
          repeat: 1,
        });
        ctx.scene.tweens.add({
          targets: [sword, swordSheen],
          scaleX: 0.93,
          scaleY: 0.87,
          yoyo: true,
          duration: 120,
          repeat: 2,
          onUpdate: updateGroundCrop,
          onComplete: () => {
            ctx.scene.tweens.add({
              targets: [sword, swordSheen],
              alpha: 0,
              scaleX: 1.06,
              delay: 240,
              duration: 460,
              ease: 'Cubic.easeOut',
              onUpdate: updateGroundCrop,
              onComplete: () => {
                sword.destroy();
                swordSheen.destroy();
              },
            });
          },
        });
      },
    });
  }

  private spawnColossalUltimateSword(
    ctx: CharacterContext,
    startX: number,
    startY: number,
    targetX: number,
    cyanGoldAfterimage = false
  ): void {
    const endX = targetX;
    const endY = ctx.groundY + 14;

    const sword = ctx.scene.add
      .image(startX, startY, 'vfx_qingxiao_giant_sword')
      .setOrigin(0.5, 1.0)
      .setScale(0.9)
      .setAlpha(0.75)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setDepth(18);
    const swordSheen = ctx.scene.add
      .image(startX, startY, 'vfx_qingxiao_giant_sword')
      .setOrigin(0.5, 1.0)
      .setScale(0.9)
      .setAlpha(cyanGoldAfterimage ? 0.24 : 0.16)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(18.1);
    if (cyanGoldAfterimage) {
      swordSheen.setTint(0xfef08a);
    }

    const angle = Math.atan2(endY - startY, endX - startX) - Math.PI / 2;
    sword.setRotation(angle);
    swordSheen.setRotation(angle);

    // 仙身施放：附加青金雙層殘影隨巨劍斜貫墜落
    if (cyanGoldAfterimage) {
      const ghostSpecs: Array<{ tint: number; delay: number; alpha: number; scale: number }> = [
        { tint: 0x5eead4, delay: 32, alpha: 0.42, scale: 0.96 },
        { tint: 0xfef08a, delay: 68, alpha: 0.34, scale: 1.02 },
      ];
      for (const gs of ghostSpecs) {
        const ghost = ctx.scene.add
          .image(startX, startY, 'vfx_qingxiao_giant_sword')
          .setOrigin(0.5, 1.0)
          .setScale(gs.scale)
          .setAlpha(gs.alpha)
          .setTint(gs.tint)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setRotation(angle)
          .setDepth(17.8);
        ctx.scene.tweens.add({
          targets: ghost,
          x: endX,
          y: endY,
          delay: gs.delay,
          duration: 190,
          ease: 'Expo.easeIn',
          onComplete: () => {
            ctx.scene.tweens.add({
              targets: ghost,
              alpha: 0,
              scaleX: gs.scale * 1.18,
              duration: 320,
              ease: 'Cubic.easeOut',
              onComplete: () => ghost.destroy(),
            });
          },
        });
      }
    }

    // Diagonal velocity streak speed-lines parallel to the plunging sword trajectory
    const dx = endX - startX;
    const dy = endY - startY;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;
    const plungeGfx = ctx.scene.add
      .graphics()
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(17.5);
    const lineSpecs: Array<{ off: number; width: number; color: number; alpha: number }> = [
      { off: -44, width: 2.2, color: 0xe0f2fe, alpha: 0.72 },
      { off: -16, width: 3.4, color: 0x7dd3fc, alpha: 0.82 },
      { off: 18, width: 3.0, color: 0x38bdf8, alpha: 0.78 },
      { off: 46, width: 1.5, color: 0xfef08a, alpha: 0.65 },
      ...(cyanGoldAfterimage
        ? [
            { off: -64, width: 2.4, color: 0xfef08a, alpha: 0.8 },
            { off: 64, width: 2.6, color: 0x5eead4, alpha: 0.82 },
          ]
        : []),
    ];
    for (const ls of lineSpecs) {
      plungeGfx.lineStyle(ls.width, ls.color, ls.alpha);
      plungeGfx.lineBetween(
        startX - ux * 160 + px * ls.off,
        startY - uy * 160 + py * ls.off,
        endX - ux * 18 + px * ls.off,
        endY - uy * 18 + py * ls.off
      );
    }
    ctx.scene.tweens.add({
      targets: plungeGfx,
      alpha: 0,
      duration: 360,
      ease: 'Cubic.easeOut',
      onComplete: () => plungeGfx.destroy(),
    });

    ctx.scene.tweens.add({
      targets: [sword, swordSheen],
      x: endX,
      y: endY,
      duration: 180,
      ease: 'Expo.easeIn',
      onComplete: () => {
        ctx.scene.tweens.add({
          targets: sword,
          alpha: 0.82,
          yoyo: true,
          duration: 150,
          repeat: 1,
        });
        ctx.scene.tweens.add({
          targets: [sword, swordSheen],
          scaleX: 0.98,
          scaleY: 0.88,
          yoyo: true,
          duration: 140,
          repeat: 2,
          onComplete: () => {
            ctx.scene.tweens.add({
              targets: [sword, swordSheen],
              alpha: 0,
              scaleX: 1.15,
              delay: 300,
              duration: 580,
              ease: 'Cubic.easeOut',
              onComplete: () => {
                sword.destroy();
                swordSheen.destroy();
              },
            });
          },
        });
      },
    });
  }

  private spawnGoldenRuneCircle(
    ctx: CharacterContext,
    x: number,
    y: number,
    scale = 1.0,
    squashed = true,
    holdMs = 480,
    depth?: number,
    peakAlpha = 0.92
  ): void {
    const resolvedDepth = depth ?? (squashed ? 8 : 15);
    const container = ctx.scene.add
      .container(x, y)
      .setDepth(resolvedDepth)
      .setScale(0.2 * scale, squashed ? 0.055 * scale : 0.2 * scale)
      .setAlpha(peakAlpha);

    const ring = ctx.scene.add
      .image(0, 0, 'vfx_qingxiao_rune_ring')
      .setBlendMode(Phaser.BlendModes.NORMAL);
    const ringGlow = ctx.scene.add
      .image(0, 0, 'vfx_qingxiao_rune_ring')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.22);
    container.add([ring, ringGlow]);

    ctx.scene.tweens.add({
      targets: [ring, ringGlow],
      angle: 110,
      duration: Math.max(660, holdMs + 420),
      ease: 'Linear',
    });

    ctx.scene.tweens.add({
      targets: container,
      scaleX: 0.85 * scale,
      scaleY: (squashed ? 0.23 : 0.85) * scale,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        ctx.scene.tweens.add({
          targets: container,
          alpha: 0,
          scaleX: 1.05 * scale,
          scaleY: (squashed ? 0.28 : 1.02) * scale,
          delay: Math.max(0, holdMs - 240),
          duration: 420,
          onComplete: () => container.destroy(),
        });
      },
    });
  }

  private spawnGiantSwordQiAura(
    ctx: CharacterContext,
    x: number,
    groundY: number,
    durationMs = 900
  ): void {
    const waves = Math.max(4, Math.floor(durationMs / 130));
    for (let w = 0; w < waves; w++) {
      ctx.scene.time.delayedCall(w * 125, () => {
        if (!ctx.scene.scene.isActive()) return;
        for (let i = 0; i < 5; i++) {
          const xOff = Phaser.Math.Between(-88, 88);
          const color = i === 0 ? 0xfef08a : i % 2 === 0 ? 0x38bdf8 : 0x7dd3fc;
          const len = Phaser.Math.Between(42, 78);
          const wid = Phaser.Math.Between(3, 6);
          const needle = ctx.scene.add
            .graphics({ x: x + xOff, y: groundY - 14 })
            .setDepth(20)
            .setBlendMode(Phaser.BlendModes.ADD);
          needle.fillStyle(color, 0.88);
          needle.fillPoints(
            [
              new Phaser.Geom.Point(0, -len / 2),
              new Phaser.Geom.Point(wid, 0),
              new Phaser.Geom.Point(0, len / 2),
              new Phaser.Geom.Point(-wid, 0),
            ],
            true
          );
          needle.setAngle(Phaser.Math.Between(-16, 16));

          ctx.scene.tweens.add({
            targets: needle,
            x: x - xOff * 0.45,
            y: groundY - Phaser.Math.Between(220, 380),
            scaleY: 1.4,
            scaleX: 0.45,
            alpha: 0,
            duration: Phaser.Math.Between(340, 480),
            ease: 'Cubic.easeOut',
            onComplete: () => needle.destroy(),
          });
        }

        for (let e = 0; e < 4; e++) {
          const ex = x + Phaser.Math.Between(-95, 95);
          const ember = ctx.scene.add
            .circle(
              ex,
              groundY - Phaser.Math.Between(8, 26),
              Phaser.Math.Between(2.5, 5),
              e % 2 === 0 ? 0xffffff : 0x7dd3fc,
              0.92
            )
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(20);
          ctx.scene.tweens.add({
            targets: ember,
            x: ex + Phaser.Math.Between(-35, 35),
            y: groundY - Phaser.Math.Between(180, 340),
            scale: 0.2,
            alpha: 0,
            duration: Phaser.Math.Between(380, 560),
            ease: 'Cubic.easeOut',
            onComplete: () => ember.destroy(),
          });
        }

        const windRing = ctx.scene.add
          .ellipse(x, groundY - 18, 175, 34, 0x38bdf8, 0)
          .setStrokeStyle(3, w % 2 === 0 ? 0x38bdf8 : 0x7dd3fc, 0.85)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(20);

        ctx.scene.tweens.add({
          targets: windRing,
          y: groundY - Phaser.Math.Between(180, 290),
          scaleX: 1.75,
          scaleY: 1.2,
          alpha: 0,
          duration: 400,
          ease: 'Cubic.easeOut',
          onComplete: () => windRing.destroy(),
        });
      });
    }
  }

  public fillTestResources(ctx: CharacterContext, now: number): void {
    this.qinHeart = 100;
    this.swordSoul = 100;
    this.tianXinUntil = now + TIAN_XIN_DURATION_MS;
    if (now < this.spiritActiveUntil) {
      this.heartSwordIntent = 100;
    }
    ctx.soundMgr.playLikeDing();
    ctx.emitBanner('測試補滿：琴心＆劍韻全滿＋天心空明！');
  }
}
