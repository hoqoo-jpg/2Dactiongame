import Phaser from 'phaser';
import { CharacterContext } from './CharacterContext';
import { CharacterController, SuperArmorConfig, SwingTrailMode } from './CharacterController';
import { CharacterHudSlice, HeroAnimKey } from './types';
import { getScreenSpaceViewport } from '../core/DisplayScale';

type WeaponStance = 'SCISSOR' | 'CHAINSAW';
type ActionState =
  | 'IDLE_MOVE'
  | 'SCISSOR_COMBO'
  | 'DEATH_SNIP_CLAMP'
  | 'TRANSFORM_VORTEX'
  | 'SAWING_STARTUP'
  | 'SAWING_LOOP'
  | 'SAW_FINISHER'
  | 'AIR_GLIDE'
  | 'AIR_DIVE'
  | 'ULTIMATE';

interface HeldDeathSnipState {
  rig: Phaser.GameObjects.Container;
  topBlade: Phaser.GameObjects.Image;
  botBlade: Phaser.GameObjects.Image;
  ringGfx: Phaser.GameObjects.Graphics;
  focalX: number;
  focalY: number;
  facing: 1 | -1;
  remainMs: number;
  bonusCutCount: number;
  snapped: boolean;
}

/**
 * 千咲（Chisa）—《鳴潮》2.8 湮滅長刃「命理崩毀之弦（曇切）」
 * 雙層狀態機（Hierarchical State Machine）實戰定案版：
 *
 * 【外層狀態機 WeaponStance】
 *  1. SCISSOR（常態閉合長刃 ＋ 關鍵招式展開 110° 雙刃大鉸剪）
 *     - 快速跳段軸：施放 S1《解弦之眼》或閃反後，下一擊直接跳 A3《紛裂貫穿》→ 再按出 A4《斷命之鋏》；空中《垂落終焉》落地後按攻直跳 A4！
 *     - A4《斷命之鋏》（親手握持大鉸剪兩段式判定）：
 *       ① 前搖後撤 -20px 張開 110° 巨剪霸體蓄力 + 250px 寬扇形強制夾聚敵群至交會點（離牆 >= 60px 防卡死）；
 *          張剪期間連點普攻：第 1 下追加紅弦切割，第 2 下立即提前「喀嚓」合剪（不按則 0.42s 自動合剪）；
 *          若於張剪期間按 Q 切人，由場上千咲合軸幻影握持巨剪完成合剪與全隊回血！
 *       ② 零 FBO 三層空間剪斷演出：75ms 背景壓暗 25%＋受擊怪 1 幀反白／黑紅剪影 → X 型黑芯猩紅空間裂縫＆繃斷命理白絲 → 貝茲曲線生命光點飛回＋全隊回血 12%！
 *       ③ 合剪後按普攻派生 S 型後撤步 A5《撤弦》（附 220ms 無敵閃避幀＋可無縫接空中滑翔）。
 *
 *  2. CHAINSAW（長柄旋轉圓盤電鋸「鋸環」爆發形態）
 *     - 進入方式：鋸環殘響滿 100 時按 S2(I)《齒軌輪回》——按住 I 不放可持續擴大紅弦漩渦全場吸怪，鬆手瞬間咬合變形圓盤電鋸！
 *     - 一鍵長按狂鋸到底（攔截全域 0.3s 重擊打斷）：
 *       按住普攻 >= 0.15s 無縫進入 Sawing_Loop（每 0.10s 高頻跳傷＋吸怪＋局部 28ms 幀定格卡肉抖動），由壓鋸推進自動升級至單腿側踹甩鋸，
 *       燒乾 100 點鋸環瞬間自動轟出《鋸環・終結》重砸賦予全隊 25% 護盾並退回剪刀態！
 *       中途鬆手則揮出《折鳴》小收招並保留剩餘鋸環；閃避期間暫停扣除 3.5s 電鋸熱力（Heat_Timer），S1(U) 在電鋸態亦可隨時定怪補標記並刷新熱力！
 */
export class ChisaController implements CharacterController {
  public readonly id = 'chisa' as const;

  private stance: WeaponStance = 'SCISSOR';
  private actionState: ActionState = 'IDLE_MOVE';

  private threadFlow = 100; // 【命弦・本流】0..100
  private sawRing = 40; // 【鋸環殘響 / 電鋸能量】0..100
  private heatRemainMs = 0; // 電鋸熱力維持計時（3500ms，閃避期間暫停倒數！）
  private readonly MAX_HEAT_MS = 3500;
  private sawConsumed = 0;
  private myriadEndUntil = 0; // 必殺技後 15s【萬縷・匯終】電鋸倍率翻倍

  // Scissor combo & skip-combo flags
  private scissorStep = 0;
  private comboWindowUntil = 0;
  private skipToA3Until = 0;
  private skipToA4Until = 0;
  private retreatWindowUntil = 0;
  private lastBrandResetAt = 0;

  // Held A4 Death Snip active clamp state
  private activeClamp: HeldDeathSnipState | null = null;

  // Skill 2 Hold Gear-Vortex state
  private vortexActive = false;
  private vortexElapsedMs = 0;
  private vortexGfx: Phaser.GameObjects.Graphics | null = null;

  // Chainsaw 60 FPS rig & Sawing_Loop state
  private sawRig: Phaser.GameObjects.Container | null = null;
  private sawShaftImg: Phaser.GameObjects.Image | null = null;
  private sawDiscImg: Phaser.GameObjects.Image | null = null;
  private sawCoreImg: Phaser.GameObjects.Image | null = null;
  private sawTickAccumMs = 0;
  private sawAnimFreezeMs = 0;
  private sawWasHoldingAttack = false;
  private sawPhaseKick = false;

  // Lifethread Aerial Scissor-Surf Glide & Dive state
  private glideRemainMs = 0;
  private glideBoard: Phaser.GameObjects.Container | null = null;
  private pendingDiveImpact = false;

  public init(_ctx: CharacterContext): void {
    this.stance = 'SCISSOR';
    this.actionState = 'IDLE_MOVE';
    this.threadFlow = 100;
    this.sawRing = 40;
    this.heatRemainMs = 0;
    this.sawConsumed = 0;
    this.myriadEndUntil = 0;
    this.scissorStep = 0;
    this.skipToA3Until = 0;
    this.skipToA4Until = 0;
    this.retreatWindowUntil = 0;
    this.vortexActive = false;
    this.glideRemainMs = 0;
    this.pendingDiveImpact = false;
  }

  public onEnterActive(ctx: CharacterContext, _now: number): void {
    ctx.soundMgr.setProfile('scissor_chainsaw');
    if (this.stance === 'CHAINSAW') {
      this.ensureSawRig(ctx);
    }
  }

  /**
   * Pillar-3 True Quick-Swap (切人合軸):
   * If player tags out (`Q`) while Chisa is holding open the A4 110-deg Giant Shears or leaping for Saw Finisher,
   * spawn a self-contained Chisa Phantom at her exact position to finish the Space-Sever Snap + 12% Party Heal!
   */
  public onPreTagOut(ctx: CharacterContext, now: number): boolean {
    if (this.activeClamp && !this.activeClamp.snapped) {
      const clamp = this.activeClamp;
      this.activeClamp = null;
      this.actionState = 'IDLE_MOVE';

      const phantom = ctx.scene.add
        .sprite(ctx.playerSprite.x, ctx.playerSprite.y, ctx.playerSprite.texture.key, ctx.playerSprite.frame.name)
        .setOrigin(0.5, ctx.feetOriginY)
        .setScale(ctx.baseScale)
        .setFlipX(ctx.playerSprite.flipX)
        .setAlpha(0.94)
        .setDepth(9.7);

      const waitMs = Math.max(70, Math.min(240, clamp.remainMs));
      ctx.scene.time.delayedCall(waitMs, () => {
        this.executeDeathSnipSnap(ctx, clamp, false);
        if (phantom.scene) {
          ctx.scene.tweens.add({
            targets: phantom,
            alpha: 0,
            x: phantom.x - clamp.facing * 32,
            duration: 220,
            onComplete: () => phantom.destroy(),
          });
        }
      });
      void now;
      return true;
    }
    return false;
  }

  public onExitActive(_ctx: CharacterContext, _now: number): void {
    this.pendingDiveImpact = false;
    this.sawWasHoldingAttack = false;
    this.sawAnimFreezeMs = 0;
    this.cleanupVortex();
    this.stopGlide();
    this.destroySawRig();
    if (this.activeClamp) {
      if (this.activeClamp.rig.scene) this.activeClamp.rig.destroy(true);
      this.activeClamp = null;
    }
    if (this.actionState !== 'ULTIMATE') {
      this.actionState = 'IDLE_MOVE';
    }
  }

  public getMoveSpeedMultiplier(_now: number): number {
    if (this.vortexActive || this.actionState === 'DEATH_SNIP_CLAMP') return 0.15;
    if (this.stance === 'CHAINSAW') {
      return this.actionState === 'SAWING_LOOP' ? 0.38 : 0.88;
    }
    return 1.0;
  }

  public suppressHeavyAttack(_now: number): boolean {
    // Prevent 0.30s single heavy-attack from interrupting Chainsaw continuous Sawing_Loop or A4 clamp!
    return (
      this.stance === 'CHAINSAW' ||
      this.actionState === 'DEATH_SNIP_CLAMP' ||
      this.vortexActive
    );
  }

  public getGravityScale(ctx: CharacterContext, _now: number, onFloor: boolean): number {
    if (onFloor) return 1.0;
    if (this.glideRemainMs > 0) return 0.16;
    if (this.actionState === 'AIR_DIVE') return 1.15;
    if (ctx.isAttacking) return ctx.config.airPhysics.airAttackGravityScale;
    return ctx.config.airPhysics.airGravityScale;
  }

  public getSuperArmorConfig(now: number): SuperArmorConfig {
    const inSaw = this.stance === 'CHAINSAW';
    const inClamp = this.actionState === 'DEATH_SNIP_CLAMP';
    const inVortex = this.vortexActive;
    const inMyriad = now < this.myriadEndUntil;
    return {
      active: inSaw || inClamp || inVortex || inMyriad,
      damageMultiplier: inVortex ? 0.5 : inSaw ? 0.65 : 0.78,
      flashColor: 0xe11d48,
    };
  }

  public getHitSparkColors(): { primary: number; secondary: number } {
    return { primary: 0xc084fc, secondary: 0xe11d48 };
  }

  public getDashTint(): number {
    return 0xe11d48;
  }

  public getSwingTrailMode(
    animKey: HeroAnimKey,
    _now: number
  ): { mode: SwingTrailMode; textureKey?: string } {
    if (animKey === 'saw_blitz' || animKey === 'saw_finisher') {
      return { mode: 'ribbon' };
    }
    if (animKey === 'atk4' || animKey === 'ult') {
      return { mode: 'none' };
    }
    return { mode: 'textured_blade', textureKey: 'vfx_chisa_scissor_slash' };
  }

  public update(ctx: CharacterContext, now: number, delta: number, onFloor: boolean): void {
    // 1) Passive Thread Flow regen in Scissor Stance
    if (this.stance === 'SCISSOR' && this.threadFlow < 100) {
      this.threadFlow = Math.min(100, this.threadFlow + delta * 0.014);
    }

    // 2) Local 28ms Animator micro-freeze decay for Chainsaw meat-grinding hitstop (never locks input!)
    if (this.sawAnimFreezeMs > 0) {
      this.sawAnimFreezeMs -= delta;
      if (this.sawAnimFreezeMs <= 0 && ctx.playerSprite.anims.isPaused) {
        ctx.playerSprite.anims.resume();
      }
    }

    // 3) Active A4 《斷命之鋏》 Held Giant Scissor Clamp countdown & continuous Stage-1 inward pull
    if (this.activeClamp && !this.activeClamp.snapped) {
      const c = this.activeClamp;
      c.remainMs -= delta;
      // Keep held shears anchored right to Chisa's hands while she braces!
      const handX = ctx.playerX + c.facing * 26;
      const handY = ctx.playerCenterY - 6;
      c.rig.setPosition(handX, handY);
      c.focalX = Phaser.Math.Clamp(ctx.playerX + c.facing * 120, 60, 2340);
      c.focalY = handY;

      const p = 1 - Phaser.Math.Clamp(c.remainMs / 400, 0, 1);
      // Smoothly close jaws from 55 deg (110 deg total opening) toward 16 deg just before the violent snap!
      const halfAngle = Phaser.Math.Linear(55, 16, p);
      c.topBlade.setAngle(-c.facing * halfAngle);
      c.botBlade.setAngle(c.facing * halfAngle);

      c.ringGfx.clear();
      c.ringGfx.lineStyle(2.0, 0xf43f5e, 0.72);
      c.ringGfx.lineBetween(0, 0, c.focalX - handX, 0);
      c.ringGfx.strokeCircle(c.focalX - handX, 0, 44 * (1 - p * 0.45));

      // Stage-1 Funnel Clamp Pull: pull all enemies within 250px in front (and slightly floating) toward focalX!
      for (const e of ctx.enemies) {
        if (!e.isAlive()) continue;
        const relX = (e.sprite.x - ctx.playerX) * c.facing;
        const relY = Math.abs(e.body.center.y - handY);
        if (relX >= -25 && relX <= 255 && relY <= 115) {
          const pullTargetBodyX = Phaser.Math.Clamp(c.focalX - e.body.width * 0.5, 60, 2340 - e.body.width);
          e.body.x = Phaser.Math.Linear(e.body.x, pullTargetBodyX, Math.min(1, delta * 0.018));
          if (e.isAerial && e.body.y < handY - 30) {
            e.body.y = Phaser.Math.Linear(e.body.y, handY - 24, Math.min(1, delta * 0.01));
          }
          e.syncVisualFromBody();
        }
      }

      if (c.remainMs <= 0) {
        const finished = this.activeClamp;
        this.activeClamp = null;
        this.executeDeathSnipSnap(ctx, finished, false);
      }
    }

    // 4) Skill 2 Hold 《齒軌輪回》 Expanding Magnetic Vortex -> transforms on release or 720ms max!
    if (this.vortexActive) {
      this.vortexElapsedMs += delta;
      const vp = Phaser.Math.Clamp(this.vortexElapsedMs / 720, 0, 1);
      const radius = Phaser.Math.Linear(190, 450, vp);
      const pullX = Phaser.Math.Clamp(ctx.playerX + ctx.facing * 88, 70, 2330);

      if (!this.vortexGfx || !this.vortexGfx.scene) {
        this.vortexGfx = ctx.scene.add.graphics().setDepth(16.5);
      }
      this.vortexGfx.clear();
      this.vortexGfx.lineStyle(3, 0xe11d48, 0.85);
      this.vortexGfx.strokeEllipse(pullX, ctx.groundY - 14, radius * 1.45, 52);
      this.vortexGfx.lineStyle(2, 0xc084fc, 0.9);
      this.vortexGfx.strokeEllipse(pullX, ctx.groundY - 14, radius * 0.85, 32);

      for (const e of ctx.enemies) {
        if (!e.isAlive()) continue;
        const dist = Math.abs(e.sprite.x - pullX);
        if (dist <= radius || e.hasVoidBrand(now)) {
          const targetBx = Phaser.Math.Clamp(pullX - e.body.width * 0.5, 60, 2340 - e.body.width);
          e.body.x = Phaser.Math.Linear(e.body.x, targetBx, Math.min(1, delta * 0.014));
          e.syncVisualFromBody();
        }
      }

      if (!ctx.inputManager.isSkill2Held() || this.vortexElapsedMs >= 720) {
        this.completeChainsawTransform(ctx, now);
      }
    }

    // 5) Lifethread Aerial Scissor-Surf Glide (`命弦・掠行`)
    if (this.glideRemainMs > 0) {
      this.glideRemainMs -= delta;
      if (onFloor || this.glideRemainMs <= 0) {
        this.stopGlide();
      } else {
        ctx.playerBody.setVelocityX(ctx.facing * 535);
        ctx.playerBody.setVelocityY(Math.min(ctx.playerBody.velocity.y, 38));
        this.syncGlideBoard(ctx);
        for (const e of ctx.enemies) {
          if (e.isAlive() && e.hasVoidBrand(now) && Math.abs(e.sprite.x - ctx.playerX) < 300) {
            e.body.x += Math.sign(ctx.playerX - e.sprite.x) * delta * 0.16;
            e.syncVisualFromBody();
          }
        }
      }
    } else if (this.glideBoard) {
      this.stopGlide();
    }

    // 6) Mid-air Dash key triggers Lifethread Glide smoothly in Scissor Stance!
    if (
      !onFloor &&
      this.stance === 'SCISSOR' &&
      this.glideRemainMs <= 0 &&
      this.actionState !== 'AIR_DIVE' &&
      ctx.isDashing &&
      this.threadFlow >= 50
    ) {
      ctx.setDashing(false);
      this.startLifethreadGlide(ctx);
    }

    // 7) Outer Stance == CHAINSAW: Heat_Timer (paused during Dodge!) + 0.15s Seamless Sawing_Loop!
    if (this.stance === 'CHAINSAW' && this.actionState !== 'SAW_FINISHER') {
      if (!ctx.isDashing) {
        this.heatRemainMs -= delta;
      }
      if (this.heatRemainMs <= 0) {
        ctx.emitBanner('⚙ 電鋸熱力熄火 — 退回剪刀形態');
        this.exitChainsawStance(true);
        ctx.setAttacking(false);
        return;
      }

      this.ensureSawRig(ctx);
      const holdMs = onFloor && !ctx.isDashing ? ctx.inputManager.getAttackHoldDurationMs() : 0;
      const isHoldingAtk = holdMs > 0;

      // Seamless transition into Sawing_Loop once Attack is held >= 150ms!
      if (isHoldingAtk && holdMs >= 150 && this.actionState !== 'SAW_FINISHER') {
        if (this.actionState !== 'SAWING_LOOP') {
          this.actionState = 'SAWING_LOOP';
          this.sawPhaseKick = false;
          ctx.setAttacking(true);
          ctx.setHeroStaticFrame('saw_blitz', 1);
        }
        this.sawWasHoldingAttack = true;
        this.sawTickAccumMs += delta;

        // Escalate visual pose from Two-Handed Press Grind (sawRing > 42) -> High Side-Kick Buzzsaw (sawRing <= 42)!
        if (this.sawRing <= 42 && !this.sawPhaseKick) {
          this.sawPhaseKick = true;
          ctx.setHeroStaticFrame('saw_blitz', 2);
          ctx.emitBanner('⚙ 鋸環三段・側踹狂鋸！');
        }

        if (this.sawTickAccumMs >= 100) {
          this.sawTickAccumMs -= 100;
          this.tickSawingLoopHit(ctx, now);
        }
      } else if (this.sawWasHoldingAttack && !isHoldingAtk) {
        // Player released Attack mid-burn while sawRing > 0 -> crisp 《折鳴》 release slash & keep remaining sawRing!
        this.sawWasHoldingAttack = false;
        this.sawTickAccumMs = 0;
        if (this.sawRing > 0 && this.actionState === 'SAWING_LOOP') {
          this.performZhemingReleaseSlash(ctx, now);
        }
      }

      this.syncSawRig(ctx, now, delta, this.actionState === 'SAWING_LOOP');
    }
  }

  public onLand(ctx: CharacterContext, now: number): void {
    this.stopGlide();
    if (this.pendingDiveImpact) {
      this.pendingDiveImpact = false;
      this.executeDiveImpact(ctx, now);
    }
  }

  public onAirDashJump(ctx: CharacterContext, _now: number): boolean {
    if (this.stance === 'SCISSOR' && this.threadFlow >= 50) {
      this.startLifethreadGlide(ctx);
      return true;
    }
    return false;
  }

  public onPerfectDodge(ctx: CharacterContext, now: number): void {
    this.threadFlow = 100;
    if (this.stance === 'SCISSOR') {
      this.sawRing = Math.min(100, this.sawRing + 30);
      this.skipToA3Until = now + 2500;
    } else {
      this.heatRemainMs = this.MAX_HEAT_MS;
    }
    for (const enemy of ctx.enemies) {
      if (enemy.isAlive() && Math.abs(enemy.sprite.x - ctx.playerX) <= 310) {
        enemy.applyVoidBrand(30000);
      }
    }
    ctx.emitBanner(
      this.stance === 'CHAINSAW'
        ? '極限滑步！電鋸熱力回滿 & 掛載【虛無絞痕】'
        : '極限收弦！鋸環 +30 & 按攻直跳第 3→4 段巨剪！'
    );
  }

  public onDodgeCounter(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy(520);
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    ctx.performDashImpulse(ctx.facing);
    ctx.startAfterimageTrail(215, 40, 0xe11d48, 0.48);

    if (this.stance === 'CHAINSAW') {
      this.heatRemainMs = this.MAX_HEAT_MS;
      ctx.soundMgr.playBuzzsawTick(true);
      ctx.emitBanner('電鋸突襲反擊！（按住普攻無縫續鋸）');
      ctx.playHeroAnim('saw_blitz', 0);
      ctx.checkMeleeHit(220, 86, 28, ctx.facing * 120, -90, 62, (e) => {
        e.applyVoidBrand(30000);
        this.checkBrandedKillReset(ctx, e, now);
      });
    } else {
      ctx.soundMgr.playScissorSnip(true);
      ctx.emitBanner('閃反・剪刀瞬斬！（再按攻直出《斷命之鋏》）');
      ctx.playHeroAnim('atk3', 0);
      this.spawnScissorSlashVfx(ctx, ctx.playerX + ctx.facing * 76, ctx.playerCenterY - 6, 1.32, -10);
      if (
        ctx.checkMeleeHit(215, 82, 28, -ctx.facing * 95, -110, 68, (e) => {
          e.applyVoidBrand(30000);
          this.checkBrandedKillReset(ctx, e, now);
        })
      ) {
        this.sawRing = Math.min(100, this.sawRing + 22);
      }
      // Canonical: Dodge counter jumps combo directly so next tap is A4 《斷命之鋏》!
      this.skipToA4Until = now + 1800;
    }

    ctx.scene.time.delayedCall(220, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
      ctx.playerBody.setVelocityX(0);
    });
  }

  public onNormalAttack(ctx: CharacterContext, now: number, onFloor: boolean): void {
    // 1) Interactive tap during A4 《斷命之鋏》 open clamp:
    //    1st tap = bonus thread slice (+26 dmg); 2nd tap (or late tap) = instant early Space-Sever Snap!
    if (this.activeClamp && !this.activeClamp.snapped) {
      this.activeClamp.bonusCutCount += 1;
      if (this.activeClamp.bonusCutCount === 1 && this.activeClamp.remainMs > 150) {
        ctx.soundMgr.playScissorSnip(false);
        this.spawnScissorSlashVfx(ctx, this.activeClamp.focalX, this.activeClamp.focalY, 0.95, 18);
        ctx.checkAoeHitAt(this.activeClamp.focalX, this.activeClamp.focalY, 130, 86, 26, 8, 0, -25, 18);
      } else {
        const finished = this.activeClamp;
        this.activeClamp = null;
        this.executeDeathSnipSnap(ctx, finished, true);
      }
      return;
    }

    // 2) Mid-air or Scissor-Surf Gliding -> Diving Scissor Clamp 《垂落終焉》
    if (!onFloor || this.glideRemainMs > 0) {
      this.stopGlide();
      this.performAerialDiveCleave(ctx, now);
      return;
    }

    // 3) Outer Stance == CHAINSAW: instant startup bite (holding >= 0.15s seamlessly enters Sawing_Loop!)
    if (this.stance === 'CHAINSAW') {
      this.performChainsawStartupBite(ctx, now);
      return;
    }

    // 4) Post-A4 S-Curve Backstep Slash A5 《撤弦》 (with 220ms Dodge I-Frames!)
    if (now < this.retreatWindowUntil) {
      this.retreatWindowUntil = 0;
      this.performChexianBackstep(ctx, now);
      return;
    }

    // 5) Canonical Fast-Skip Shortcuts:
    //    - Landing from aerial dive cleave -> straight to A4 《斷命之鋏》!
    if (now < this.skipToA4Until) {
      this.skipToA4Until = 0;
      this.performDeathSnipA4(ctx, now);
      return;
    }
    //    - Post-S1 《解弦之眼》 -> gap-closing A3 《紛裂貫穿》 (whose next tap is A4)!
    if (now < this.skipToA3Until) {
      this.skipToA3Until = 0;
      this.performRendingLungeA3(ctx, now, true);
      return;
    }

    // 6) Standard Scissor Combo: A1 -> A2 -> A3 -> A4 (斷命之鋏)
    if (now > this.comboWindowUntil) {
      this.scissorStep = 0;
    }
    this.scissorStep = (this.scissorStep % 4) + 1;
    this.comboWindowUntil = now + 1100;

    if (this.scissorStep === 1 || this.scissorStep === 2) {
      this.performClosedBladeSlash(ctx, this.scissorStep);
    } else if (this.scissorStep === 3) {
      this.performRendingLungeA3(ctx, now, false);
    } else {
      this.performDeathSnipA4(ctx, now);
    }
  }

  public onHeavyAttack(ctx: CharacterContext, now: number, onFloor: boolean): void {
    if (!onFloor) {
      this.performAerialDiveCleave(ctx, now);
      return;
    }
    if (this.stance === 'CHAINSAW') {
      return;
    }
    // Scissor Ground Heavy: Rising Uppercut Launch -> sets up mid-air Lifethread Glide or Aerial Scissor Dive!
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.soundMgr.playScissorSnip(true);
    ctx.emitBanner('挑空斷弦！（空中按閃避滑翔 · 按攻下劈接巨剪）');

    ctx.playerBody.setVelocity(ctx.facing * 115, -510);
    ctx.setJumpCount(1);
    ctx.playHeroAnim('atk2', 0, undefined, () => ctx.setAttacking(false));
    this.spawnScissorSlashVfx(ctx, ctx.playerX + ctx.facing * 72, ctx.playerCenterY - 18, 1.28, -36);

    if (
      ctx.checkMeleeHit(185, 66, 22, ctx.facing * 90, -430, 62, (e) => {
        e.applyVoidBrand(30000);
        this.checkBrandedKillReset(ctx, e, now);
      })
    ) {
      this.sawRing = Math.min(100, this.sawRing + 18);
    }
  }

  /**
   * U Key (`Skill 1`): Always 《解弦之眼》 in BOTH Scissor and Chainsaw Stances!
   * - Immobilizes & pulls front targets, applies 30s 【虛無絞痕】 (18% DEF ignore + kill resets CD).
   * - Scissor Stance: +30 sawRing & primes Fast-Skip to A3 -> A4!
   * - Chainsaw Stance: Refreshes 3.5s Heat_Timer & pulls scattered enemies back onto the buzzsaw!
   */
  public onSkill1(ctx: CharacterContext, now: number, _onFloor: boolean): void {
    if (now < ctx.s1ReadyAt) return;
    ctx.setS1ReadyAt(now + ctx.s1CooldownMs);

    ctx.autoFaceNearestEnemy(640);
    ctx.setAttacking(true);
    ctx.grantInvul(240);
    ctx.soundMgr.playScissorSnip(true);

    const inSaw = this.stance === 'CHAINSAW';
    if (inSaw) {
      this.heatRemainMs = this.MAX_HEAT_MS;
      ctx.emitBanner('解弦鎖定！熱力刷新 & 敵群牽引至鋸刃（按住普攻狂鋸）');
    } else {
      this.sawRing = Math.min(100, this.sawRing + 30);
      this.skipToA3Until = now + 2800;
      ctx.emitBanner('解弦之眼・虛無絞痕！（連點普攻直跳 A3 → A4 巨剪）');
    }

    const animKey: HeroAnimKey = inSaw ? 'saw_blitz' : 'skill1';
    ctx.playHeroAnim(
      animKey,
      0,
      {
        1: () => {
          const cx = Phaser.Math.Clamp(ctx.playerX + ctx.facing * (inSaw ? 135 : 175), 75, 2325);
          const cy = ctx.playerCenterY - 8;
          if (ctx.scene.textures.exists('vfx_chisa_red_threads')) {
            const net = ctx.scene.add
              .image(cx, cy, 'vfx_chisa_red_threads')
              .setScale(0.8)
              .setDepth(17.5);
            ctx.scene.tweens.add({
              targets: net,
              scaleX: 1.08,
              scaleY: 0.84,
              alpha: 0,
              duration: 340,
              ease: 'Cubic.easeOut',
              onComplete: () => net.destroy(),
            });
          }

          const pullDest = Phaser.Math.Clamp(ctx.playerX + ctx.facing * 112, 70, 2330);
          ctx.checkAoeHitAt(cx, cy, 225, 125, 64, 22, 0, -65, 52, (enemy) => {
            enemy.applyVoidBrand(30000);
            enemy.applyBlocked(1100);
            enemy.body.x = Phaser.Math.Linear(enemy.body.x, pullDest - enemy.body.width * 0.5, 0.58);
            enemy.syncVisualFromBody();
            this.checkBrandedKillReset(ctx, enemy, ctx.scene.time.now);
          });
        },
        2: () => ctx.setAttackCancelable(true),
      },
      () => {
        ctx.setAttacking(false);
        if (this.actionState !== 'SAWING_LOOP') {
          this.actionState = 'IDLE_MOVE';
        }
      }
    );
  }

  public onSkill1HoldTick(_ctx: CharacterContext, _now: number): boolean {
    return false;
  }

  /**
   * I Key (`Skill 2`): Dedicated 《齒軌輪回》
   * - Scissor & sawRing < 100: Gear-Ratchet Charge (+42 sawRing fast buildup, 4.5s CD)
   * - Scissor & sawRing >= 100: Hold I to expand screen-wide Crimson Vortex pulling enemies in; release I to engage Chainsaw Stance!
   * - Chainsaw Stance: Manual early cash-out of 《鋸環・終結》 (25% Team Shield slam)!
   */
  public onSkill2(ctx: CharacterContext, now: number): void {
    if (this.stance === 'CHAINSAW') {
      this.performSawFinisher(ctx, now);
      return;
    }

    if (this.sawRing >= 100) {
      this.startTransformVortex(ctx);
      return;
    }

    if (now < ctx.s2ReadyAt) return;
    ctx.setS2ReadyAt(now + 4500);
    ctx.autoFaceNearestEnemy(480);
    ctx.setAttacking(true);
    ctx.soundMgr.playScissorSnip(true);
    this.sawRing = Math.min(100, this.sawRing + 42);
    ctx.emitBanner(
      this.sawRing >= 100
        ? '⚙ 鋸環滿載 100%！按住【齒軌(I)】全場吸怪變形電鋸！'
        : `⚙ 齒軌蓄壓（鋸環殘響 ${Math.round(this.sawRing)}/100）`
    );

    ctx.playHeroAnim(
      'skill2',
      0,
      {
        1: () => {
          this.spawnScissorSlashVfx(ctx, ctx.playerX + ctx.facing * 78, ctx.playerCenterY - 8, 1.25, 16);
          ctx.spawnRingVfx(ctx.playerX + ctx.facing * 64, ctx.playerCenterY, 0xc084fc, 1.4);
          ctx.checkMeleeHit(205, 72, 24, -ctx.facing * 120, -95, 58, (e) => {
            e.applyVoidBrand(30000);
            this.checkBrandedKillReset(ctx, e, ctx.scene.time.now);
          });
        },
        2: () => ctx.setAttackCancelable(true),
      },
      () => ctx.setAttacking(false)
    );
  }

  public onSkill2Release(ctx: CharacterContext, now: number): void {
    if (this.vortexActive) {
      this.completeChainsawTransform(ctx, now);
    }
  }

  public onUltimate(ctx: CharacterContext, _now: number): void {
    if (!ctx.consumeEnergy(ctx.maxEnergy)) return;
    this.cleanupVortex();
    this.stopGlide();
    this.actionState = 'ULTIMATE';
    ctx.autoFaceNearestEnemy(900);
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    ctx.playerBody.setVelocity(0, 0);

    ctx.setHeroStaticFrame('ult', 0);
    ctx.soundMgr.playUltimate();
    ctx.emitCutIn({
      title: ctx.config.hud.ultTitle,
      subtitle: ctx.config.hud.ultSubtitle,
      textureKey: 'cutin_chisa_ult',
      foregroundKey: 'cutin_chisa_fg',
      theme: ctx.config.cutinTheme,
    });
    ctx.triggerHitstop(520);
    ctx.setCinematicLetterbox(true, 180, 0xe11d48);

    const vp = getScreenSpaceViewport(ctx.scene);
    const veil = ctx.scene.add
      .rectangle(vp.centerX, vp.centerY, vp.width + 120, vp.height + 120, 0x07030a, 0.8)
      .setScrollFactor(0)
      .setDepth(5.5);

    const threadGfx = ctx.scene.add.graphics().setScrollFactor(0).setDepth(19);
    for (let i = 0; i < 9; i++) {
      const yL = vp.top + 48 + i * ((vp.height - 96) / 8);
      const yR = vp.bottom - 48 - i * ((vp.height - 96) / 8);
      threadGfx.lineStyle(i % 2 === 0 ? 2.4 : 1.4, i % 3 === 0 ? 0xffffff : 0xf43f5e, 0.82);
      threadGfx.lineBetween(vp.left - 20, yL, vp.right + 20, yR);
    }

    ctx.scene.time.delayedCall(620, () => {
      if (!ctx.scene.scene.isActive()) {
        veil.destroy();
        threadGfx.destroy();
        return;
      }
      ctx.setHeroStaticFrame('ult', 2);
      ctx.soundMgr.playScissorSnip(true);
      ctx.cameraZoomPunch(1.14, 180);
      ctx.scene.cameras.main.flash(160, 255, 45, 95);
      ctx.scene.cameras.main.shake(300, 0.02);

      const centerX = Phaser.Math.Clamp(ctx.playerX + ctx.facing * 180, 220, 2180);
      const centerY = ctx.groundY - 92;
      this.spawnColossalUltShears(ctx, centerX, centerY);
      this.playZeroFboSpaceSeverVfx(ctx, centerX, centerY, 1.65, true);

      ctx.checkAoeHitAt(centerX, centerY, 560, 260, 235, 68, ctx.facing * 220, -200, 105, (enemy) => {
        enemy.applyVoidBrand(30000);
        if (!enemy.isBoss()) {
          enemy.applyTrueToughnessDamage(enemy.maxToughness);
        }
        this.checkBrandedKillReset(ctx, enemy, ctx.scene.time.now);
      });

      ctx.healParty(0.2);
      this.sawRing = Math.min(100, this.sawRing + 60);
      this.myriadEndUntil = ctx.scene.time.now + 15000;
      ctx.emitBanner('✂ 即刻・歸無！全隊回血 20% & 15s【萬縷・匯終】電鋸增幅！');

      ctx.scene.tweens.add({
        targets: [veil, threadGfx],
        alpha: 0,
        delay: 260,
        duration: 340,
        onComplete: () => {
          veil.destroy();
          threadGfx.destroy();
        },
      });
    });

    ctx.scene.time.delayedCall(1060, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setCinematicLetterbox(false, 220);
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
      this.actionState = 'IDLE_MOVE';
    });
  }

  public onIntro(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy(700);
    ctx.playHeroAnim('atk3', 0);
    ctx.soundMgr.playScissorSnip(true);
    ctx.emitBanner('變奏・鳴響再臨（鋸環 +25 · 按攻直跳《斷命之鋏》）');
    this.spawnScissorSlashVfx(ctx, ctx.playerX + ctx.facing * 76, ctx.playerCenterY - 8, 1.28, -12);
    ctx.checkMeleeHit(205, 72, 24, -ctx.facing * 95, -150, 56, (enemy) => {
      enemy.applyVoidBrand(30000);
      this.checkBrandedKillReset(ctx, enemy, now);
    });
    this.sawRing = Math.min(100, this.sawRing + 25);
    this.skipToA4Until = now + 2000;
    ctx.addEnergy(10);
  }

  public onOutro(ctx: CharacterContext, _now: number): void {
    ctx.setOutroBuff(1.22, 16000, '延奏・解弦零定律 +22%');
  }

  public fillTestResources(_ctx: CharacterContext, now: number): void {
    this.threadFlow = 100;
    this.sawRing = 100;
    if (this.stance === 'CHAINSAW') {
      this.heatRemainMs = this.MAX_HEAT_MS;
    }
    this.myriadEndUntil = now + 15000;
  }

  public buildHudSlice(ctx: CharacterContext, now: number): CharacterHudSlice {
    const inSaw = this.stance === 'CHAINSAW';
    const inClamp = this.actionState === 'DEATH_SNIP_CLAMP';
    const inMyriad = now < this.myriadEndUntil;
    const s1Rem = Math.max(0, ctx.s1ReadyAt - now);
    const s2Rem = Math.max(0, ctx.s2ReadyAt - now);
    const heatSec = (Math.max(0, this.heatRemainMs) / 1000).toFixed(1);

    const atkLabel = inClamp
      ? '剪斷!'
      : inSaw
        ? '長按鋸'
        : now < this.retreatWindowUntil
          ? '撤弦'
          : now < this.skipToA4Until
            ? '斷鋏!'
            : now < this.skipToA3Until
              ? '貫穿!'
              : ctx.config.hud.attackLabel;

    return {
      themeColor: 0xe11d48,
      accentColor: 0xc084fc,
      ultReadyText: '歸無就緒 (O)',
      primaryGauge: {
        label: '命弦',
        value: Math.round(this.threadFlow),
        max: 100,
        color: 0xf43f5e,
        strokeColor: 0xfda4af,
        displayText: `命弦 ${Math.round(this.threadFlow)}`,
      },
      secondaryGauge: {
        label: '鋸環',
        value: Math.round(this.sawRing),
        max: 100,
        color: 0xc084fc,
        strokeColor: 0xe9d5ff,
        displayText: `鋸環 ${Math.round(this.sawRing)}%`,
      },
      specialBar: {
        visible: inSaw,
        value: Math.round(this.sawRing),
        max: 100,
        color: 0xe11d48,
        strokeColor: 0xfacc15,
        displayText: `⚙ 電鋸能量 ${Math.round(this.sawRing)}%（按住普攻一鍵狂鋸到底 · 熱力 ${heatSec}s）`,
      },
      statusBadge: {
        visible: inMyriad || now < this.skipToA4Until || now < this.skipToA3Until,
        text: inMyriad
          ? `✂ 萬縷・匯終 (${((this.myriadEndUntil - now) / 1000).toFixed(1)}s)`
          : now < this.skipToA4Until
            ? '✂ 按攻直出《斷命之鋏》巨剪'
            : '✂ 按攻直跳《紛裂貫穿 → 斷命之鋏》',
        color: '#ffe4e6',
        backgroundColor: 'rgba(76, 5, 25, 0.88)',
      },
      livestreamUi: {
        active: false,
        stacks: 0,
        maxStacks: 1,
        popularity: 0,
      },
      buttons: {
        attackLabel: atkLabel,
        attackIcon: inSaw ? 'cs_basic_saw' : 'cs_basic_scissor',
        attackHighlight:
          inSaw || inClamp || now < this.skipToA4Until || now < this.skipToA3Until,
        attackGlowColor: inSaw ? 0xc084fc : 0xf43f5e,
        dashLabel: ctx.config.hud.dashLabel,
        dashIcon: 'cs_dash_thread',
        jumpLabel: ctx.config.hud.jumpLabel,
        jumpIcon: 'cs_jump_glide',
        skill1Label: ctx.config.hud.skill1Label,
        skill1SubText: s1Rem > 0 ? `${(s1Rem / 1000).toFixed(1)}s` : '',
        skill1Highlight: s1Rem <= 0,
        skill1Icon: 'cs_skill1_eye',
        skill1GlowColor: 0xf43f5e,
        skill2Label: inSaw
          ? '終結!'
          : this.sawRing >= 100
            ? ctx.config.hud.skill2ActiveLabel
            : ctx.config.hud.skill2Label,
        skill2SubText: inSaw
          ? '套盾!'
          : this.sawRing >= 100
            ? '長按吸怪'
            : s2Rem > 0
              ? `${(s2Rem / 1000).toFixed(1)}s`
              : '+鋸環',
        skill2Highlight: inSaw || this.sawRing >= 100,
        skill2Ready: inSaw || this.sawRing >= 100 || s2Rem <= 0,
        skill2Icon: 'cs_skill2_gear',
        skill2GlowColor: 0xc084fc,
        ultLabel: ctx.config.hud.ultLabel,
        ultIcon: 'cs_ult_sever',
        ultGlowColor: 0xe11d48,
      },
    };
  }

  // ==================== Inner Action States (Scissor Stance) ====================

  private performClosedBladeSlash(ctx: CharacterContext, step: 1 | 2): void {
    this.actionState = 'SCISSOR_COMBO';
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.playerBody.setVelocityX(ctx.facing * 78);

    const animKey: HeroAnimKey = step === 1 ? 'atk1' : 'atk2';
    ctx.playHeroAnim(
      animKey,
      0,
      {
        1: () => ctx.soundMgr.playSlash(step),
        2: () => {
          const dmg = step === 1 ? 36 : 44;
          const tough = step === 1 ? 12 : 15;
          this.spawnScissorSlashVfx(
            ctx,
            ctx.playerX + ctx.facing * 72,
            ctx.playerCenterY - 6,
            step === 1 ? 1.04 : 1.15,
            step === 1 ? -14 : 24
          );
          if (
            ctx.checkMeleeHit(175, dmg, tough, ctx.facing * 92, -35, 36, (e) =>
              this.checkBrandedKillReset(ctx, e, ctx.scene.time.now)
            )
          ) {
            this.sawRing = Math.min(100, this.sawRing + (step === 1 ? 12 : 14));
          }
        },
        3: () => ctx.setAttackCancelable(true),
      },
      () => {
        ctx.setAttacking(false);
        if (this.actionState === 'SCISSOR_COMBO') this.actionState = 'IDLE_MOVE';
      }
    );
  }

  private performRendingLungeA3(ctx: CharacterContext, now: number, gapClose: boolean): void {
    this.actionState = 'SCISSOR_COMBO';
    this.scissorStep = 3;
    this.comboWindowUntil = now + 1250;

    ctx.autoFaceNearestEnemy(560);
    ctx.setAttacking(true);

    if (gapClose) {
      const target = ctx.getPrimaryTarget(520);
      if (target && Math.abs(target.sprite.x - ctx.playerX) > 130) {
        const dir: 1 | -1 = target.sprite.x >= ctx.playerX ? 1 : -1;
        ctx.setFacing(dir);
        ctx.spawnGhostAfterimage(0xe11d48);
        const destX = Phaser.Math.Clamp(target.sprite.x - dir * 68, 65, 2335);
        const threadG = ctx.scene.add.graphics().setDepth(18);
        threadG.lineStyle(2.8, 0xf43f5e, 0.95);
        threadG.lineBetween(ctx.playerX, ctx.playerCenterY - 8, destX, ctx.playerCenterY - 8);
        ctx.scene.tweens.add({
          targets: threadG,
          alpha: 0,
          duration: 190,
          onComplete: () => threadG.destroy(),
        });
        ctx.playerBody.reset(destX, ctx.playerBody.center.y);
      } else {
        ctx.playerBody.setVelocityX(ctx.facing * 230);
      }
    } else {
      ctx.playerBody.setVelocityX(ctx.facing * 210);
    }

    ctx.playHeroAnim(
      'atk3',
      0,
      {
        1: () => ctx.soundMgr.playSlash(2),
        2: () => {
          this.spawnScissorSlashVfx(ctx, ctx.playerX + ctx.facing * 80, ctx.playerCenterY - 6, 1.24, -6);
          if (
            ctx.checkMeleeHit(205, 56, 19, -ctx.facing * 75, -70, 44, (e) => {
              e.applyVoidBrand(30000);
              this.checkBrandedKillReset(ctx, e, ctx.scene.time.now);
            })
          ) {
            this.sawRing = Math.min(100, this.sawRing + 20);
          }
          // Next tap immediately unleashes A4 《斷命之鋏》!
          this.skipToA4Until = ctx.scene.time.now + 1350;
        },
        3: () => ctx.setAttackCancelable(true),
      },
      () => {
        ctx.setAttacking(false);
        if (this.actionState === 'SCISSOR_COMBO') this.actionState = 'IDLE_MOVE';
      }
    );
  }

  /**
   * Signature A4 《斷命之鋏》:
   * Chisa steps back -20px, grips the giant painted 110-deg open Tailor Shears directly in her hands,
   * funnels all enemies within 250px into the focal point (+120px, wall-clamped >= 60px), then violently SNAPS shut!
   */
  private performDeathSnipA4(ctx: CharacterContext, now: number): void {
    if (this.activeClamp) {
      if (this.activeClamp.rig.scene) this.activeClamp.rig.destroy(true);
      this.activeClamp = null;
    }

    this.actionState = 'DEATH_SNIP_CLAMP';
    this.scissorStep = 0;
    this.comboWindowUntil = 0;

    ctx.autoFaceNearestEnemy(480);
    ctx.setAttacking(true);
    ctx.soundMgr.playScissorSnip(false);

    // Subtle -20px coil-back step before clamping shut
    const dir = ctx.facing;
    const retreatX = Phaser.Math.Clamp(ctx.playerX - dir * 20, 60, 2340);
    ctx.playerBody.reset(retreatX, ctx.playerBody.center.y);
    ctx.playerBody.setVelocityX(0);
    ctx.setHeroStaticFrame('atk4', 1);

    const handX = ctx.playerX + dir * 26;
    const handY = ctx.playerCenterY - 6;
    const focalX = Phaser.Math.Clamp(ctx.playerX + dir * 120, 60, 2340);

    const rig = ctx.scene.add.container(handX, handY).setDepth(17.6);
    const ringGfx = ctx.scene.add.graphics();
    const topKey = ctx.scene.textures.exists('vfx_chisa_scissor_blade_top')
      ? 'vfx_chisa_scissor_blade_top'
      : '__WHITE';
    const botKey = ctx.scene.textures.exists('vfx_chisa_scissor_blade_bot')
      ? 'vfx_chisa_scissor_blade_bot'
      : '__WHITE';

    const topBlade = ctx.scene.add
      .image(0, 0, topKey)
      .setOrigin(0.24, 0.5)
      .setScale(dir * 0.68, 0.68)
      .setAngle(-dir * 55);
    const botBlade = ctx.scene.add
      .image(0, 0, botKey)
      .setOrigin(0.24, 0.5)
      .setScale(dir * 0.68, 0.68)
      .setAngle(dir * 55);

    rig.add([ringGfx, topBlade, botBlade]);

    this.activeClamp = {
      rig,
      topBlade,
      botBlade,
      ringGfx,
      focalX,
      focalY: handY,
      facing: dir,
      remainMs: 390,
      bonusCutCount: 0,
      snapped: false,
    };
    void now;
  }

  private executeDeathSnipSnap(
    ctx: CharacterContext,
    c: HeldDeathSnipState,
    earlyPrecision: boolean
  ): void {
    if (c.snapped) return;
    c.snapped = true;
    c.ringGfx.clear();
    ctx.soundMgr.playScissorSnip(true);

    const isStillChisaActive = ctx.config.id === 'chisa';
    if (isStillChisaActive) {
      ctx.setHeroStaticFrame('atk4', 2);
      ctx.playerBody.setVelocityX(c.facing * 95);
    }

    // Slam twin blades shut to 0 deg!
    ctx.scene.tweens.add({
      targets: [c.topBlade, c.botBlade],
      angle: 0,
      duration: 55,
      ease: 'Back.easeIn',
      onComplete: () => {
        if (!ctx.scene.scene.isActive()) {
          if (c.rig.scene) c.rig.destroy(true);
          return;
        }

        // Stage-2 Space-Sever X-Explosion at clamped focal point!
        const baseDmg = earlyPrecision ? 98 : 84;
        const hitEnemies: Array<import('../entities/EnemyUnit').EnemyUnit> = [];
        ctx.checkAoeHitAt(
          c.focalX,
          c.focalY,
          135,
          108,
          baseDmg,
          28,
          c.facing * 60,
          -195,
          68,
          (enemy) => {
            hitEnemies.push(enemy);
            enemy.applyVoidBrand(30000);
            this.checkBrandedKillReset(ctx, enemy, ctx.scene.time.now);
          }
        );

        // 1-Frame High-Contrast Silhouette Flash on clamped enemies!
        for (const e of hitEnemies) {
          if (e.isAlive() && e.sprite.active) {
            e.sprite.setTintFill(0xffffff);
            ctx.scene.time.delayedCall(65, () => {
              if (e.isAlive() && e.sprite.active) e.sprite.clearTint();
            });
          }
        }

        this.playZeroFboSpaceSeverVfx(ctx, c.focalX, c.focalY, 1.18, true);
        ctx.healParty(0.12);
        this.sawRing = Math.min(100, this.sawRing + 22);

        if (earlyPrecision) {
          ctx.emitBanner('✂ 斷命之鋏・精準剪斷！空間爆裂 & 全隊回血 12%！');
        }

        if (isStillChisaActive) {
          this.retreatWindowUntil = ctx.scene.time.now + 900;
          ctx.setAttackCancelable(true);
          ctx.scene.time.delayedCall(180, () => {
            if (!ctx.scene.scene.isActive()) return;
            if (this.actionState === 'DEATH_SNIP_CLAMP') {
              this.actionState = 'IDLE_MOVE';
              ctx.setAttacking(false);
            }
          });
        }

        ctx.scene.tweens.add({
          targets: c.rig,
          alpha: 0,
          scale: 1.08,
          delay: 75,
          duration: 150,
          onComplete: () => {
            if (c.rig.scene) c.rig.destroy(true);
          },
        });
      },
    });
  }

  /**
   * Canonical A5 《撤弦》: Graceful S-curve backstep with 220ms Dodge Invulnerability + taut fate-string snap!
   */
  private performChexianBackstep(ctx: CharacterContext, now: number): void {
    this.actionState = 'SCISSOR_COMBO';
    ctx.setAttacking(true);
    ctx.grantInvul(240);
    ctx.soundMgr.playDash();
    ctx.soundMgr.playScissorSnip(false);
    ctx.emitBanner('撤弦・無敵後撤！（可無縫接閃避滑翔）');

    const originX = ctx.playerX;
    ctx.performDashImpulse((-ctx.facing) as 1 | -1, 185, 620);
    ctx.startAfterimageTrail(190, 42, 0xc084fc, 0.44);

    ctx.playHeroAnim(
      'atk2',
      0,
      {
        1: () => {
          const snapX = originX + ctx.facing * 48;
          this.spawnScissorSlashVfx(ctx, snapX, ctx.playerCenterY - 6, 1.15, 22);
          if (
            ctx.checkAoeHitAt(snapX, ctx.playerCenterY - 6, 140, 90, 52, 17, ctx.facing * 110, -80, 42, (e) =>
              this.checkBrandedKillReset(ctx, e, now)
            )
          ) {
            this.sawRing = Math.min(100, this.sawRing + 20);
          }
        },
        2: () => ctx.setAttackCancelable(true),
      },
      () => {
        ctx.setAttacking(false);
        if (this.actionState === 'SCISSOR_COMBO') this.actionState = 'IDLE_MOVE';
      }
    );
  }

  // ==================== Inner Action States (Chainsaw Stance) ====================

  private startTransformVortex(ctx: CharacterContext): void {
    this.vortexActive = true;
    this.vortexElapsedMs = 0;
    this.actionState = 'TRANSFORM_VORTEX';
    ctx.autoFaceNearestEnemy(600);
    ctx.setAttacking(true);
    ctx.grantInvul(780);
    ctx.playerBody.setVelocityX(0);
    ctx.soundMgr.playBuzzsawTick(false);
    ctx.setHeroStaticFrame('skill2', 1);
    ctx.emitBanner('⚙ 齒軌聚怪漩渦中……鬆開按鍵啟動【鋸環電鋸】！');
  }

  private completeChainsawTransform(ctx: CharacterContext, now: number): void {
    if (!this.vortexActive) return;
    this.cleanupVortex();

    this.stance = 'CHAINSAW';
    this.actionState = 'IDLE_MOVE';
    this.sawRing = 100;
    this.sawConsumed = 0;
    this.heatRemainMs = this.MAX_HEAT_MS;
    this.sawWasHoldingAttack = false;
    this.sawPhaseKick = false;
    this.ensureSawRig(ctx);

    ctx.grantInvul(360);
    ctx.soundMgr.playBuzzsawTick(true);
    ctx.cameraZoomPunch(1.1, 120);
    ctx.emitBanner('⚙ 鋸環啟動！按住【普攻】一鍵狂鋸到底自動接護盾終結！');

    const burstX = ctx.playerX + ctx.facing * 90;
    ctx.spawnRingVfx(burstX, ctx.playerCenterY, 0xc084fc, 1.8);
    ctx.checkAoeHitAt(burstX, ctx.playerCenterY, 190, 125, 68, 24, 0, -95, 54, (e) => {
      e.applyVoidBrand(30000);
      this.checkBrandedKillReset(ctx, e, now);
    });

    ctx.playHeroAnim('skill2', 0, undefined, () => {
      if (this.actionState !== 'SAWING_LOOP') {
        ctx.setAttacking(false);
      }
    });
  }

  private cleanupVortex(): void {
    this.vortexActive = false;
    this.vortexElapsedMs = 0;
    if (this.vortexGfx) {
      if (this.vortexGfx.scene) this.vortexGfx.destroy();
      this.vortexGfx = null;
    }
  }

  private performChainsawStartupBite(ctx: CharacterContext, now: number): void {
    this.actionState = 'SAWING_STARTUP';
    this.heatRemainMs = this.MAX_HEAT_MS;
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.soundMgr.playBuzzsawTick(false);
    ctx.playerBody.setVelocityX(ctx.facing * 105);

    this.sawRing = Math.max(0, this.sawRing - 8);
    this.sawConsumed = Math.min(100, this.sawConsumed + 8);
    const mult = now < this.myriadEndUntil ? 2.1 : 1.0;

    const sx = ctx.playerX + ctx.facing * 124;
    const sy = ctx.playerCenterY - 4;
    ctx.spawnSpriteVfx('vfx_chisa_chainsaw_sparks', 'vfx_chisa_chainsaw_sparks_anim', sx, sy, {
      scale: 0.9,
      flipX: ctx.facing < 0,
      depth: 18,
    });
    ctx.checkAoeHitAt(sx, sy, 130, 88, Math.round(42 * mult), 14, -ctx.facing * 35, -35, 24, (e) =>
      this.checkBrandedKillReset(ctx, e, now)
    );

    if (this.sawRing <= 0) {
      this.performSawFinisher(ctx, now);
      return;
    }

    ctx.playHeroAnim('saw_blitz', 0, undefined, () => {
      if (this.actionState === 'SAWING_STARTUP') {
        this.actionState = 'IDLE_MOVE';
        ctx.setAttacking(false);
      }
    });
  }

  /**
   * Core 100ms Tick of `Sawing_Loop` while holding Attack in Chainsaw Stance:
   * - Local 28ms sprite-only freeze + ±3px buzzsaw vibration (visceral meat-grinding resistance without freezing controls!)
   * - Magnetic enemy suction into the spinning teeth
   * - Automatically triggers 《鋸環・終結》 the instant `sawRing` burns down to 0!
   */
  private tickSawingLoopHit(ctx: CharacterContext, now: number): void {
    this.sawRing = Math.max(0, this.sawRing - 6.25);
    this.sawConsumed = Math.min(100, this.sawConsumed + 6.25);
    this.heatRemainMs = this.MAX_HEAT_MS;
    ctx.soundMgr.playBuzzsawTick(false);

    const sawX = Phaser.Math.Clamp(ctx.playerX + ctx.facing * 126, 65, 2335);
    const sawY = ctx.playerCenterY - 5;
    const myriadMult = now < this.myriadEndUntil ? 2.15 : 1.0;
    const tickDmg = Math.round((this.sawPhaseKick ? 26 : 21) * myriadMult);

    ctx.spawnSpriteVfx('vfx_chisa_chainsaw_sparks', 'vfx_chisa_chainsaw_sparks_anim', sawX, sawY, {
      scale: this.sawPhaseKick ? 1.05 : 0.82,
      flipX: ctx.facing < 0,
      depth: 18,
    });

    const hit = ctx.checkAoeHitAt(sawX, sawY, 118, 86, tickDmg, 7, 0, -20, 0, (enemy) => {
      const pinX = Phaser.Math.Clamp(sawX - enemy.body.width * 0.5, 60, 2340 - enemy.body.width);
      enemy.body.x = Phaser.Math.Linear(enemy.body.x, pinX, 0.38);
      enemy.syncVisualFromBody();
      this.checkBrandedKillReset(ctx, enemy, now);
    });

    if (hit) {
      this.sawAnimFreezeMs = 28;
      if (ctx.playerSprite.anims.isPlaying) {
        ctx.playerSprite.anims.pause();
      }
      ctx.scene.cameras.main.shake(45, 0.0035);
    }

    if (this.sawRing <= 0) {
      this.sawWasHoldingAttack = false;
      this.performSawFinisher(ctx, now);
    }
  }

  private performZhemingReleaseSlash(ctx: CharacterContext, now: number): void {
    this.actionState = 'IDLE_MOVE';
    this.heatRemainMs = this.MAX_HEAT_MS;
    ctx.soundMgr.playScissorSnip(false);
    const sx = ctx.playerX + ctx.facing * 116;
    const sy = ctx.playerCenterY - 6;
    this.spawnScissorSlashVfx(ctx, sx, sy, 1.12, -16);
    ctx.checkAoeHitAt(sx, sy, 135, 90, 44, 14, ctx.facing * 95, -60, 32, (e) =>
      this.checkBrandedKillReset(ctx, e, now)
    );
    ctx.setAttackCancelable(true);
    ctx.scene.time.delayedCall(120, () => {
      if (this.actionState === 'IDLE_MOVE') ctx.setAttacking(false);
    });
  }

  private performSawFinisher(ctx: CharacterContext, now: number): void {
    this.actionState = 'SAW_FINISHER';
    this.sawWasHoldingAttack = false;
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.grantInvul(340);
    ctx.soundMgr.playBuzzsawTick(true);

    const consumedBonus = 1 + (this.sawConsumed / 100) * 0.95;
    const myriadMult = now < this.myriadEndUntil ? 2.2 : 1.0;
    const finalDmg = Math.round(122 * consumedBonus * myriadMult);
    this.myriadEndUntil = 0;

    ctx.emitBanner('⚙ 鋸環・終結！全隊獲得 25% 湮滅護盾！');
    ctx.playerBody.setVelocity(ctx.facing * 125, -175);

    ctx.playHeroAnim(
      'saw_finisher',
      0,
      {
        1: () => {
          const ix = Phaser.Math.Clamp(ctx.playerX + ctx.facing * 118, 70, 2330);
          const iy = ctx.groundY - 44;
          ctx.cameraZoomPunch(1.12, 135);
          ctx.scene.cameras.main.shake(220, 0.016);
          this.playZeroFboSpaceSeverVfx(ctx, ix, iy, 1.35, false);
          ctx.spawnRingVfx(ix, ctx.groundY - 10, 0xc084fc, 1.9);
          ctx.checkAoeHitAt(ix, iy, 220, 135, finalDmg, 38, ctx.facing * 210, -210, 84, (e) => {
            e.applyVoidBrand(30000);
            this.checkBrandedKillReset(ctx, e, ctx.scene.time.now);
          });
          ctx.grantPartyShield(0.25, 30000);
          this.exitChainsawStance(true);
        },
      },
      () => {
        this.actionState = 'IDLE_MOVE';
        ctx.setAttacking(false);
      }
    );
  }

  private exitChainsawStance(clearEnergy: boolean): void {
    this.stance = 'SCISSOR';
    this.heatRemainMs = 0;
    this.threadFlow = 100;
    if (clearEnergy) {
      this.sawRing = 0;
    }
    this.sawWasHoldingAttack = false;
    this.destroySawRig();
  }

  private ensureSawRig(ctx: CharacterContext): void {
    if (this.sawRig && this.sawRig.scene) return;
    const rig = ctx.scene.add.container(ctx.playerX, ctx.playerCenterY).setDepth(11.3);
    const shaft = ctx.scene.add
      .image(0, 0, ctx.scene.textures.exists('vfx_chisa_saw_shaft') ? 'vfx_chisa_saw_shaft' : '__WHITE')
      .setOrigin(0.16, 0.5)
      .setScale(0.45);
    const disc = ctx.scene.add
      .image(118, 0, ctx.scene.textures.exists('vfx_chisa_saw_disc') ? 'vfx_chisa_saw_disc' : '__WHITE')
      .setScale(0.35);
    const core = ctx.scene.add
      .image(118, 0, ctx.scene.textures.exists('vfx_chisa_saw_core') ? 'vfx_chisa_saw_core' : '__WHITE')
      .setScale(0.36)
      .setBlendMode(Phaser.BlendModes.ADD);

    rig.add([shaft, disc, core]);
    this.sawRig = rig;
    this.sawShaftImg = shaft;
    this.sawDiscImg = disc;
    this.sawCoreImg = core;
  }

  private syncSawRig(
    ctx: CharacterContext,
    now: number,
    delta: number,
    isGrinding: boolean
  ): void {
    if (!this.sawRig || !this.sawDiscImg || !this.sawCoreImg || !this.sawShaftImg) return;
    const jitterX = isGrinding ? Phaser.Math.Between(-3, 3) : Phaser.Math.Between(-1, 1);
    const jitterY = isGrinding ? Phaser.Math.Between(-3, 3) : 0;
    const dir = ctx.facing;
    const tilt = this.sawPhaseKick && isGrinding ? -dir * 14 : dir * 4;

    this.sawRig
      .setPosition(ctx.playerX + dir * 10 + jitterX, ctx.playerCenterY - 4 + jitterY)
      .setScale(dir, 1)
      .setAngle(tilt);

    this.sawDiscImg.angle += delta * (isGrinding ? 1.85 : 1.05);
    const pulse = 0.34 + 0.06 * Math.sin(now * 0.026);
    this.sawCoreImg.setScale(isGrinding ? pulse * 1.28 : pulse);
  }

  private destroySawRig(): void {
    if (this.sawRig) {
      if (this.sawRig.scene) this.sawRig.destroy(true);
      this.sawRig = null;
      this.sawShaftImg = null;
      this.sawDiscImg = null;
      this.sawCoreImg = null;
    }
  }

  // ==================== Aerial Lifethread Glide & Dive ====================

  private startLifethreadGlide(ctx: CharacterContext): void {
    this.threadFlow = Math.max(0, this.threadFlow - 50);
    this.glideRemainMs = 920;
    this.actionState = 'AIR_GLIDE';
    ctx.setAttacking(false);
    ctx.soundMgr.playDash();
    ctx.emitBanner('命弦・掠行！（滑翔中按攻施放《垂落終焉》）');
    ctx.setHeroStaticFrame('saw_finisher', 2);
    ctx.startAfterimageTrail(880, 55, 0xe11d48, 0.4);
    this.syncGlideBoard(ctx);
  }

  private syncGlideBoard(ctx: CharacterContext): void {
    if (!this.glideBoard || !this.glideBoard.scene) {
      this.glideBoard = ctx.scene.add.container(ctx.playerX, ctx.playerBottomY).setDepth(9.8);
      const bKey = ctx.scene.textures.exists('vfx_chisa_scissor_blade_top')
        ? 'vfx_chisa_scissor_blade_top'
        : '__WHITE';
      const b1 = ctx.scene.add.image(0, 0, bKey).setScale(0.38, 0.3).setAngle(6);
      const b2 = ctx.scene.add.image(0, 4, bKey).setScale(0.38, -0.3).setAngle(-6);
      this.glideBoard.add([b1, b2]);
    }
    this.glideBoard
      .setPosition(ctx.playerX + ctx.facing * 6, ctx.playerBottomY - 4)
      .setScale(ctx.facing, 1);
  }

  private stopGlide(): void {
    this.glideRemainMs = 0;
    if (this.glideBoard) {
      if (this.glideBoard.scene) this.glideBoard.destroy(true);
      this.glideBoard = null;
    }
    if (this.actionState === 'AIR_GLIDE') {
      this.actionState = 'IDLE_MOVE';
    }
  }

  private performAerialDiveCleave(ctx: CharacterContext, now: number): void {
    this.actionState = 'AIR_DIVE';
    this.pendingDiveImpact = true;
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.soundMgr.playScissorSnip(true);

    // Mid-air open-scissor flash before plunging!
    this.spawnColossalUltShears(ctx, ctx.playerX + ctx.facing * 54, ctx.playerCenterY, 0.62);
    ctx.playerBody.setVelocity(ctx.facing * 150, 740);
    ctx.playHeroAnim('saw_finisher', 0, undefined, () => {
      ctx.setAttacking(false);
      if (this.pendingDiveImpact && (ctx.playerBody.blocked.down || ctx.playerBody.touching.down)) {
        this.pendingDiveImpact = false;
        this.executeDiveImpact(ctx, now);
      }
    });
  }

  private executeDiveImpact(ctx: CharacterContext, now: number): void {
    this.actionState = 'IDLE_MOVE';
    ctx.soundMgr.playScissorSnip(true);
    ctx.scene.cameras.main.shake(125, 0.009);
    const ix = Phaser.Math.Clamp(ctx.playerX + ctx.facing * 56, 65, 2335);
    const iy = ctx.groundY - 36;
    this.spawnScissorSlashVfx(ctx, ix, iy, 1.25, 28);
    ctx.spawnRingVfx(ix, ctx.groundY - 10, 0xe11d48, 1.35);
    if (
      ctx.checkAoeHitAt(ix, iy, 165, 115, 68, 22, ctx.facing * 110, -160, 52, (e) => {
        e.applyVoidBrand(30000);
        this.checkBrandedKillReset(ctx, e, now);
      })
    ) {
      this.sawRing = Math.min(100, this.sawRing + 18);
    }
    // Canonical: Landing from 《垂落終焉》 primes instant skip to A4 《斷命之鋏》!
    this.skipToA4Until = ctx.scene.time.now + 1800;
  }

  // ==================== Zero-FBO 3-Layer Space-Sever VFX Helpers ====================

  /**
   * Safe Zero-FBO Space-Sever Presentation (iOS WebGL memory safe — no GrabPass / RenderTexture):
   * 1) 75ms 25% screen contrast dim
   * 2) Obsidian-core crimson X-dimensional rift + snapping white/crimson fate filaments
   * 3) Quadratic Bézier crimson life-orbs flying back into active hero's chest on heal!
   */
  private playZeroFboSpaceSeverVfx(
    ctx: CharacterContext,
    fx: number,
    fy: number,
    scale: number,
    spawnHealOrbs: boolean
  ): void {
    const vp = getScreenSpaceViewport(ctx.scene);
    const dim = ctx.scene.add
      .rectangle(vp.centerX, vp.centerY, vp.width + 80, vp.height + 80, 0x050208, 0.26)
      .setScrollFactor(0)
      .setDepth(15.2);
    ctx.scene.tweens.add({
      targets: dim,
      alpha: 0,
      duration: 95,
      onComplete: () => dim.destroy(),
    });

    ctx.spawnSpriteVfx('vfx_chisa_space_cut', 'vfx_chisa_space_cut_anim', fx, fy, {
      scale: 1.25 * scale,
      depth: 19.2,
    });

    // Crisp X-shaped black-core crimson dimensional rift + snapping white fate threads
    const riftG = ctx.scene.add.graphics({ x: fx, y: fy }).setDepth(19.4);
    const arm = 96 * scale;
    riftG.lineStyle(9 * scale, 0xe11d48, 0.92);
    riftG.lineBetween(-arm, -arm * 0.42, arm, arm * 0.42);
    riftG.lineBetween(-arm, arm * 0.42, arm, -arm * 0.42);
    riftG.lineStyle(4 * scale, 0x09040c, 0.98);
    riftG.lineBetween(-arm * 0.92, -arm * 0.38, arm * 0.92, arm * 0.38);
    riftG.lineBetween(-arm * 0.92, arm * 0.38, arm * 0.92, -arm * 0.38);
    riftG.lineStyle(1.6, 0xffffff, 0.95);
    for (let i = 0; i < 5; i++) {
      const ang = -0.55 + i * 0.28;
      const len = arm * (1.2 + (i % 2) * 0.35);
      riftG.lineBetween(
        -Math.cos(ang) * len,
        -Math.sin(ang) * len,
        Math.cos(ang) * len,
        Math.sin(ang) * len
      );
    }

    ctx.scene.tweens.add({
      targets: riftG,
      scaleX: 1.18,
      scaleY: 0.78,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => riftG.destroy(),
    });

    if (spawnHealOrbs) {
      for (let i = 0; i < 5; i++) {
        const orb = ctx.scene.add
          .circle(fx, fy, 4.5, i % 2 === 0 ? 0xfb7185 : 0x34d399, 0.95)
          .setDepth(20);
        const ctrlOffsetY = (i % 2 === 0 ? -1 : 1) * (45 + i * 16);
        const startX = fx + Phaser.Math.Between(-24, 24);
        const startY = fy + Phaser.Math.Between(-18, 18);
        const proxy = { t: 0 };
        ctx.scene.tweens.add({
          targets: proxy,
          t: 1,
          delay: i * 35,
          duration: 340,
          ease: 'Cubic.easeIn',
          onUpdate: () => {
            if (!orb.scene) return;
            const u = proxy.t;
            const inv = 1 - u;
            const endX = ctx.playerX;
            const endY = ctx.playerCenterY - 8;
            const midX = (startX + endX) * 0.5;
            const midY = Math.min(startY, endY) + ctrlOffsetY;
            orb.x = inv * inv * startX + 2 * inv * u * midX + u * u * endX;
            orb.y = inv * inv * startY + 2 * inv * u * midY + u * u * endY;
          },
          onComplete: () => orb.destroy(),
        });
      }
    }
  }

  private spawnColossalUltShears(
    ctx: CharacterContext,
    x: number,
    y: number,
    scale = 1.75
  ): void {
    if (!ctx.scene.textures.exists('vfx_chisa_scissor_blade_top')) return;
    const c = ctx.scene.add.container(x, y).setDepth(18.6);
    const dir = ctx.facing;
    const top = ctx.scene.add
      .image(0, 0, 'vfx_chisa_scissor_blade_top')
      .setOrigin(0.24, 0.5)
      .setScale(dir * scale, scale)
      .setAngle(-dir * 46);
    const bot = ctx.scene.add
      .image(0, 0, 'vfx_chisa_scissor_blade_bot')
      .setOrigin(0.24, 0.5)
      .setScale(dir * scale, scale)
      .setAngle(dir * 46);
    c.add([top, bot]);
    ctx.scene.tweens.add({
      targets: [top, bot],
      angle: 0,
      duration: 90,
      ease: 'Back.easeIn',
      onComplete: () => {
        ctx.scene.tweens.add({
          targets: c,
          alpha: 0,
          scale: 1.08,
          duration: 140,
          onComplete: () => c.destroy(true),
        });
      },
    });
  }

  private spawnScissorSlashVfx(
    ctx: CharacterContext,
    x: number,
    y: number,
    scale: number,
    angleDeg: number
  ): void {
    ctx.spawnSpriteVfx('vfx_chisa_scissor_slash', 'vfx_chisa_scissor_slash_anim', x, y, {
      scale,
      angleDeg: ctx.facing * angleDeg,
      flipX: ctx.facing < 0,
      depth: 16.5,
    });
  }

  private checkBrandedKillReset(
    ctx: CharacterContext,
    enemy: import('../entities/EnemyUnit').EnemyUnit,
    now: number
  ): void {
    if (!enemy.isAlive()) {
      this.threadFlow = 100;
      if (now - this.lastBrandResetAt >= 3000) {
        this.lastBrandResetAt = now;
        ctx.setS1ReadyAt(now);
        ctx.emitBanner('✂ 絞痕斷命！重置《解弦之眼》冷卻！');
      }
    }
  }
}
