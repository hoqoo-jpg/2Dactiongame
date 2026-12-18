import Phaser from 'phaser';
import { CharacterContext } from './CharacterContext';
import { CharacterController, SuperArmorConfig, SwingTrailMode } from './CharacterController';
import { CharacterHudSlice, HeroAnimKey } from './types';
import { getScreenSpaceViewport } from '../core/DisplayScale';

interface OffhandDeathSnip {
  container: Phaser.GameObjects.Container;
  topBlade: Phaser.GameObjects.Image;
  botBlade: Phaser.GameObjects.Image;
  ringGfx: Phaser.GameObjects.Graphics;
  x: number;
  y: number;
  facing: 1 | -1;
  remainMs: number;
  snapped: boolean;
}

/**
 * 千咲（Chisa）—《鳴潮》湮滅・長刃「命理崩毀之弦（曇切）」
 * 路線三混合組件化控制器：
 * - 常態剪刀 4 段《俱寂》（第 4 段《斷命之鋏》拋出雙刃巨剪懸停 0.55s 延遲合剪爆破＋全隊回血 12%，切人退場仍完整結算！）
 * - S1《碎面構圖／解弦之眼》：紅弦十字聚怪＋掛 30s【虛無絞痕】（全隊無視 18% 防禦＋擊殺重置 S1 CD）＋短時間按 J 順弦瞬移《紛裂貫穿》
 * - S2《齒軌輪回》：集滿 100【鋸環殘響】變形長柄 60FPS 高速旋轉圓盤電鋸（STATE_CHAINSAW），支援長按 J 持續吸附絞殺與單腿側踹甩鋸，終結下劈賦予全隊 25% 護盾！
 * - 空中／長按閃避《命弦・掠行》：踩踏雙刃巨剪滑翔突進，途中按 J 施放《垂落終焉》下落劈剪
 * - 必殺技《即刻・歸無》：三層破框解弦 Cut-in ＋ 黑白紅剪紙線稿空間 ＋ 超巨型雙刃橫跨戰場「喀嚓」合剪空間斷裂（全隊回血 20%＋50 鋸環＋15s 萬縷匯終）
 */
export class ChisaController implements CharacterController {
  public readonly id = 'chisa' as const;

  private mode: 'scissor' | 'chainsaw' = 'scissor';
  private threadFlow = 100; // 【命弦・本流】0..100
  private sawRing = 0; // 【鋸環殘響】0..100
  private chainsawHeatUntil = 0;
  private sawConsumed = 0;
  private myriadEndUntil = 0; // 【萬縷・匯終】15s buff after Ultimate

  private attackComboStep = 0;
  private attackComboWindowUntil = 0;
  private threadBlinkUntil = 0;
  private lastBrandResetAt = 0;

  // Chainsaw continuous grind state
  private sawComboStep = 0;
  private sawGrindTickAccum = 0;
  private sawRig: Phaser.GameObjects.Container | null = null;
  private sawShaftImg: Phaser.GameObjects.Image | null = null;
  private sawDiscImg: Phaser.GameObjects.Image | null = null;
  private sawCoreImg: Phaser.GameObjects.Image | null = null;

  // Aerial scissor-board glide state
  private glideUntil = 0;
  private glideBoard: Phaser.GameObjects.Container | null = null;
  private pendingDiveCleave = false;

  // Persistent off-hand Death Snip scissors (survive tag-out!)
  private activeDeathSnips: OffhandDeathSnip[] = [];

  public init(_ctx: CharacterContext): void {
    this.mode = 'scissor';
    this.threadFlow = 100;
    this.sawRing = 35;
    this.chainsawHeatUntil = 0;
    this.sawConsumed = 0;
    this.myriadEndUntil = 0;
    this.attackComboStep = 0;
    this.threadBlinkUntil = 0;
    this.glideUntil = 0;
    this.pendingDiveCleave = false;
  }

  public onEnterActive(ctx: CharacterContext, _now: number): void {
    ctx.soundMgr.setProfile('scissor_chainsaw');
    if (this.mode === 'chainsaw') {
      this.ensureSawRig(ctx);
    }
  }

  public onExitActive(_ctx: CharacterContext, _now: number): void {
    this.pendingDiveCleave = false;
    this.stopGlide();
    this.destroySawRig();
    // Intentionally DO NOT destroy `activeDeathSnips` on tag-out!
    // Off-hand Death Snip scissors stay on field and snap shut to heal the incoming teammate!
  }

  public update(ctx: CharacterContext, now: number, delta: number, onFloor: boolean): void {
    // Passive Thread Flow regeneration in scissor mode
    if (this.mode === 'scissor' && this.threadFlow < 100) {
      this.threadFlow = Math.min(100, this.threadFlow + delta * 0.012);
    }

    // Update persistent off-hand Death Snip traps
    this.updateDeathSnips(ctx, delta);

    // Update Lifethread Aerial Scissor-Surf Glide
    if (now < this.glideUntil) {
      if (onFloor) {
        this.stopGlide();
      } else {
        ctx.playerBody.setVelocityX(ctx.facing * 520);
        ctx.playerBody.setVelocityY(Math.min(ctx.playerBody.velocity.y, 45));
        this.syncGlideBoard(ctx);
        // Pull Void-Branded enemies gently toward glide path
        for (const e of ctx.enemies) {
          if (e.isAlive() && e.hasVoidBrand(now) && Math.abs(e.sprite.x - ctx.playerX) < 280) {
            e.body.x += Math.sign(ctx.playerX - e.sprite.x) * delta * 0.14;
            e.syncVisualFromBody();
          }
        }
      }
    } else if (this.glideBoard) {
      this.stopGlide();
    }

    // Update 60 FPS Spinning Circular Buzzsaw Rig & Long-Press Continuous Grind!
    if (this.mode === 'chainsaw') {
      if (now >= this.chainsawHeatUntil || this.sawRing <= 0) {
        this.exitChainsawMode(ctx, false);
      } else {
        this.ensureSawRig(ctx);
        this.syncSawRig(ctx, now, delta);

        // Long-press J while in chainsaw mode continuously grinds & vacuums enemies into the buzzsaw!
        if (onFloor && ctx.inputManager.isAttackHeld() && !ctx.isDashing) {
          this.chainsawHeatUntil = Math.max(this.chainsawHeatUntil, now + 2200);
          this.sawGrindTickAccum += delta;
          if (this.sawGrindTickAccum >= 115) {
            this.sawGrindTickAccum -= 115;
            this.tickChainsawGrind(ctx, now);
          }
        } else {
          this.sawGrindTickAccum = 0;
        }
      }
    }
  }

  public getGravityScale(ctx: CharacterContext, now: number, onFloor: boolean): number {
    if (onFloor) return 1.0;
    if (now < this.glideUntil) return 0.18;
    if (ctx.isAttacking) return ctx.config.airPhysics.airAttackGravityScale;
    return ctx.config.airPhysics.airGravityScale;
  }

  public getSuperArmorConfig(now: number): SuperArmorConfig {
    const inSaw = this.mode === 'chainsaw';
    const inMyriad = now < this.myriadEndUntil;
    return {
      active: inSaw || inMyriad,
      damageMultiplier: inSaw ? 0.68 : 0.8,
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
    return { mode: 'textured_blade', textureKey: 'vfx_chisa_scissor_slash' };
  }

  public onLand(ctx: CharacterContext, now: number): void {
    this.stopGlide();
    if (this.pendingDiveCleave) {
      this.pendingDiveCleave = false;
      this.executeDiveCleaveImpact(ctx, now);
    }
  }

  public onAirDashJump(ctx: CharacterContext, now: number): boolean {
    if (this.mode === 'scissor' && this.threadFlow >= 40) {
      this.startLifethreadGlide(ctx, now);
      return true;
    }
    return false;
  }

  public onPerfectDodge(ctx: CharacterContext, now: number): void {
    this.threadFlow = 100;
    this.sawRing = Math.min(100, this.sawRing + 18);
    for (const enemy of ctx.enemies) {
      if (enemy.isAlive() && Math.abs(enemy.sprite.x - ctx.playerX) <= 300) {
        enemy.applyVoidBrand(30000);
      }
    }
    this.threadBlinkUntil = now + 2200;
    ctx.emitBanner('極限收弦！命弦回滿 & 敵群掛載【虛無絞痕】');
  }

  public onDodgeCounter(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy(520);
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    ctx.soundMgr.playScissorSnip(true);
    ctx.emitBanner('閃避反擊・斷弦裁切！');

    // Exact 150.5px friction-exempt dash lunge matching normal dash!
    ctx.performDashImpulse(ctx.facing);
    ctx.startAfterimageTrail(215, 40, 0xe11d48, 0.48);

    ctx.playHeroAnim('atk3', 0);
    this.spawnScissorSlashVfx(ctx, ctx.playerX + ctx.facing * 76, ctx.playerCenterY - 6, 1.35, -12);
    this.spawnQuickScissorSnap(ctx, ctx.playerX + ctx.facing * 86, ctx.playerCenterY - 6, 0.72);

    const hit = ctx.checkMeleeHit(215, 82, 28, ctx.facing * 190, -130, 72, (enemy) => {
      enemy.applyVoidBrand(30000);
      this.checkBrandedKillReset(ctx, enemy, now);
    });
    if (hit) {
      this.sawRing = Math.min(100, this.sawRing + 22);
    }

    ctx.scene.time.delayedCall(225, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
      ctx.playerBody.setVelocityX(0);
    });
  }

  public onNormalAttack(ctx: CharacterContext, now: number, onFloor: boolean): void {
    // 1) If an off-hand Death Snip scissor is hovering, pressing J triggers instant early Precision Snap!
    const activeSnip = this.activeDeathSnips.find((s) => !s.snapped && s.remainMs < 460);
    if (activeSnip) {
      this.detonateDeathSnip(ctx, activeSnip, true);
      return;
    }

    // 2) Mid-air or Gliding -> Diving Scissor Cleave 《垂落終焉》
    if (!onFloor || now < this.glideUntil) {
      this.stopGlide();
      this.performAerialDiveCleave(ctx, now);
      return;
    }

    // 3) Chainsaw Mode -> 《鋸環・疾攻》 1-3 + 《鋸環・終結》
    if (this.mode === 'chainsaw') {
      this.performChainsawCombo(ctx, now);
      return;
    }

    // 4) Post-S1 Thread-Blink Gap Closer -> instant 《紛裂貫穿》 across half screen!
    if (now < this.threadBlinkUntil) {
      const target = ctx.getPrimaryTarget(560);
      this.threadBlinkUntil = 0;
      if (target) {
        this.performThreadBlinkStrike(ctx, target.sprite.x, now);
        return;
      }
    }

    // 5) Standard 4-step Scissor Combo 《俱寂》
    this.performScissorCombo(ctx, now);
  }

  public onHeavyAttack(ctx: CharacterContext, now: number, onFloor: boolean): void {
    if (!onFloor) {
      this.performAerialDiveCleave(ctx, now);
      return;
    }
    if (this.mode === 'chainsaw') {
      this.performSawFinisher(ctx, now);
      return;
    }
    // Scissor Heavy: upward scissor launch + optional Lifethread Glide follow-up
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.soundMgr.playScissorSnip(true);
    ctx.emitBanner('重剪挑空・命弦掠行預備！');

    ctx.playerBody.setVelocity(ctx.facing * 120, -490);
    ctx.setJumpCount(1);
    ctx.playHeroAnim('atk2', 0, undefined, () => ctx.setAttacking(false));
    this.spawnQuickScissorSnap(ctx, ctx.playerX + ctx.facing * 78, ctx.playerCenterY - 22, 0.78);
    this.spawnScissorSlashVfx(ctx, ctx.playerX + ctx.facing * 74, ctx.playerCenterY - 18, 1.3, -34);

    if (
      ctx.checkMeleeHit(185, 68, 24, ctx.facing * 95, -420, 68, (e) => {
        e.applyVoidBrand(30000);
        this.checkBrandedKillReset(ctx, e, now);
      })
    ) {
      this.sawRing = Math.min(100, this.sawRing + 18);
    }
  }

  public onSkill1(ctx: CharacterContext, now: number, onFloor: boolean): void {
    if (!onFloor && this.mode === 'scissor' && this.threadFlow >= 45) {
      this.startLifethreadGlide(ctx, now);
      return;
    }
    if (now < ctx.s1ReadyAt) return;
    ctx.setS1ReadyAt(now + ctx.s1CooldownMs);

    ctx.autoFaceNearestEnemy(620);
    ctx.setAttacking(true);
    ctx.grantInvul(240);
    ctx.soundMgr.playScissorSnip(true);
    ctx.emitBanner('解弦之眼・虛無絞痕！（再按攻瞬移貫穿）');

    this.sawRing = Math.min(100, this.sawRing + 32);
    this.threadBlinkUntil = now + 2600;

    ctx.playHeroAnim(
      'skill1',
      0,
      {
        1: () => {
          const cx = ctx.playerX + ctx.facing * 175;
          const cy = ctx.playerCenterY - 8;
          if (ctx.scene.textures.exists('vfx_chisa_red_threads')) {
            const net = ctx.scene.add
              .image(cx, cy, 'vfx_chisa_red_threads')
              .setScale(0.76)
              .setDepth(17);
            ctx.scene.tweens.add({
              targets: net,
              scaleX: 1.05,
              scaleY: 0.85,
              alpha: 0,
              duration: 360,
              ease: 'Cubic.easeOut',
              onComplete: () => net.destroy(),
            });
          }

          // Vacuum enemies inward along the crimson threads + brand with 30s Void Brand
          ctx.checkAoeHitAt(cx, cy, 210, 120, 62, 22, -ctx.facing * 165, -90, 56, (enemy) => {
            enemy.applyVoidBrand(30000);
            this.checkBrandedKillReset(ctx, enemy, ctx.scene.time.now);
          });
        },
        2: () => ctx.setAttackCancelable(true),
      },
      () => ctx.setAttacking(false)
    );
  }

  public onSkill1HoldTick(_ctx: CharacterContext, _now: number): boolean {
    return false;
  }

  public onSkill2(ctx: CharacterContext, now: number): void {
    // Ready to engage Chainsaw Mode whenever sawRing >= 100 (or trigger Saw Finisher if already in Chainsaw Mode!)
    if (this.mode === 'chainsaw') {
      this.performSawFinisher(ctx, now);
      return;
    }

    if (this.sawRing >= 100) {
      this.enterChainsawMode(ctx, now);
      return;
    }

    if (now < ctx.s2ReadyAt) return;
    ctx.setS2ReadyAt(now + 4500);
    ctx.autoFaceNearestEnemy(480);
    ctx.setAttacking(true);
    ctx.soundMgr.playScissorSnip(true);
    this.sawRing = Math.min(100, this.sawRing + 45);
    ctx.emitBanner(
      this.sawRing >= 100
        ? '⚙ 齒軌滿載 100%！再按戰技二啟動【鋸環電鋸】！'
        : `⚙ 齒軌蓄壓（鋸環殘響 ${Math.round(this.sawRing)}/100）`
    );

    ctx.playHeroAnim(
      'skill2',
      0,
      {
        1: () => {
          this.spawnQuickScissorSnap(ctx, ctx.playerX + ctx.facing * 82, ctx.playerCenterY - 8, 0.85);
          ctx.spawnRingVfx(ctx.playerX + ctx.facing * 64, ctx.playerCenterY, 0xc084fc, 1.45);
          ctx.checkMeleeHit(210, 74, 24, -ctx.facing * 140, -110, 62, (e) => {
            e.applyVoidBrand(30000);
            this.checkBrandedKillReset(ctx, e, ctx.scene.time.now);
          });
        },
        2: () => ctx.setAttackCancelable(true),
      },
      () => ctx.setAttacking(false)
    );
  }

  public onUltimate(ctx: CharacterContext, _now: number): void {
    if (!ctx.consumeEnergy(ctx.maxEnergy)) return;
    this.stopGlide();
    ctx.autoFaceNearestEnemy(900);
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    ctx.playerBody.setVelocity(0, 0);

    // Beat 1: 3-Layer Unmasked Crimson-Unravel Cut-in + Monochrome/Crimson Thread Dimension Veil!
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
      .rectangle(vp.centerX, vp.centerY, vp.width + 120, vp.height + 120, 0x09040c, 0.78)
      .setScrollFactor(0)
      .setDepth(5.5);

    const threadGfx = ctx.scene.add.graphics().setScrollFactor(0).setDepth(19);
    for (let i = 0; i < 9; i++) {
      const yL = vp.top + 50 + i * ((vp.height - 100) / 8);
      const yR = vp.bottom - 50 - i * ((vp.height - 100) / 8);
      threadGfx.lineStyle(i % 2 === 0 ? 2.4 : 1.4, i % 3 === 0 ? 0xffffff : 0xf43f5e, 0.78);
      threadGfx.lineBetween(vp.left - 20, yL, vp.right + 20, yR);
    }

    // Beat 2 (620ms): Colossal Twin Scissor Blades open wide across the battlefield & SNAP SHUT!
    ctx.scene.time.delayedCall(620, () => {
      if (!ctx.scene.scene.isActive()) {
        veil.destroy();
        threadGfx.destroy();
        return;
      }
      ctx.setHeroStaticFrame('ult', 2);
      ctx.soundMgr.playScissorSnip(true);
      ctx.cameraZoomPunch(1.14, 180);
      ctx.scene.cameras.main.flash(180, 255, 45, 95);
      ctx.scene.cameras.main.shake(300, 0.02);

      const centerX = Phaser.Math.Clamp(ctx.playerX + ctx.facing * 180, 220, 2180);
      const centerY = ctx.groundY - 92;
      this.spawnQuickScissorSnap(ctx, centerX, centerY, 1.85);
      ctx.spawnSpriteVfx('vfx_chisa_space_cut', 'vfx_chisa_space_cut_anim', centerX, centerY, {
        scale: 2.4,
        depth: 20,
      });

      // Screen-wide space-severing Havoc nuke + instant minor-mob poise break + 20% Party Heal!
      ctx.checkAoeHitAt(centerX, centerY, 560, 260, 235, 68, ctx.facing * 240, -210, 110, (enemy) => {
        enemy.applyVoidBrand(30000);
        if (!enemy.isBoss()) {
          enemy.applyTrueToughnessDamage(enemy.maxToughness);
        }
        this.checkBrandedKillReset(ctx, enemy, ctx.scene.time.now);
      });

      ctx.healParty(0.2);
      this.sawRing = Math.min(100, this.sawRing + 55);
      this.myriadEndUntil = ctx.scene.time.now + 15000;
      ctx.emitBanner('✂ 即刻・歸無！全隊回血 20% & 啟動 15s【萬縷・匯終】！');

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

    ctx.scene.time.delayedCall(1080, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setCinematicLetterbox(false, 220);
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
      if (this.sawRing >= 100 && this.mode === 'scissor') {
        this.enterChainsawMode(ctx, ctx.scene.time.now);
      }
    });
  }

  public onIntro(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy(700);
    ctx.playHeroAnim('atk3', 0);
    ctx.soundMgr.playScissorSnip(true);
    ctx.emitBanner('變奏・鳴響再臨（鋸環 +25 · 掛載虛無絞痕）');
    this.spawnQuickScissorSnap(ctx, ctx.playerX + ctx.facing * 76, ctx.playerCenterY - 8, 0.78);
    ctx.checkMeleeHit(205, 72, 24, ctx.facing * 165, -180, 58, (enemy) => {
      enemy.applyVoidBrand(30000);
      this.checkBrandedKillReset(ctx, enemy, now);
    });
    this.sawRing = Math.min(100, this.sawRing + 25);
    this.attackComboStep = 1;
    this.attackComboWindowUntil = now + 1100;
    ctx.addEnergy(10);
  }

  public onOutro(ctx: CharacterContext, _now: number): void {
    ctx.setOutroBuff(1.22, 16000, '延奏・解弦零定律 +22%');
  }

  public fillTestResources(_ctx: CharacterContext, now: number): void {
    this.threadFlow = 100;
    this.sawRing = 100;
    this.myriadEndUntil = now + 15000;
  }

  public buildHudSlice(ctx: CharacterContext, now: number): CharacterHudSlice {
    const inSaw = this.mode === 'chainsaw';
    const inMyriad = now < this.myriadEndUntil;
    const s1Rem = Math.max(0, ctx.s1ReadyAt - now);
    const s2Rem = Math.max(0, ctx.s2ReadyAt - now);
    const heatRatio = inSaw
      ? Phaser.Math.Clamp((this.chainsawHeatUntil - now) / 2600, 0, 1) * 100
      : 0;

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
        displayText: `⚙ 鋸環狂鋸 ${Math.round(this.sawRing)}%（長按攻研磨 · 戰技二終結護盾 | 熱力 ${Math.round(heatRatio)}%）`,
      },
      statusBadge: {
        visible: inMyriad || now < this.threadBlinkUntil,
        text: inMyriad
          ? `✂ 萬縷・匯終 (${((this.myriadEndUntil - now) / 1000).toFixed(1)}s)`
          : '✂ 順弦瞬移就緒 (按攻)',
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
        attackLabel: inSaw ? '狂鋸' : now < this.threadBlinkUntil ? '貫穿!' : ctx.config.hud.attackLabel,
        attackIcon: inSaw ? 'cs_basic_saw' : 'cs_basic_scissor',
        attackHighlight: inSaw || now < this.threadBlinkUntil,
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
        skill2SubText:
          inSaw
            ? '護盾!'
            : this.sawRing >= 100
              ? '變形!'
              : s2Rem > 0
                ? `${(s2Rem / 1000).toFixed(1)}s`
                : '',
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

  // ==================== Private Route-3 Modular Mechanics ====================

  private performScissorCombo(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);

    if (now > this.attackComboWindowUntil) {
      this.attackComboStep = 0;
    }
    this.attackComboStep = (this.attackComboStep % 4) + 1;
    this.attackComboWindowUntil = now + 1050;

    const step = this.attackComboStep;
    const animKey = `atk${step}` as HeroAnimKey;
    ctx.playerBody.setVelocityX(ctx.facing * (step === 3 ? 195 : step === 4 ? -45 : 75));

    ctx.playHeroAnim(
      animKey,
      0,
      {
        1: () => {
          ctx.soundMgr.playScissorSnip(step >= 3);
        },
        2: () => {
          if (step === 1 || step === 2) {
            const dmg = step === 1 ? 36 : 44;
            const tough = step === 1 ? 12 : 15;
            this.spawnScissorSlashVfx(
              ctx,
              ctx.playerX + ctx.facing * 72,
              ctx.playerCenterY - 6,
              step === 1 ? 1.05 : 1.16,
              step === 1 ? -14 : 24
            );
            if (
              ctx.checkMeleeHit(175, dmg, tough, ctx.facing * 95, -40, 38, (e) =>
                this.checkBrandedKillReset(ctx, e, ctx.scene.time.now)
              )
            ) {
              this.sawRing = Math.min(100, this.sawRing + (step === 1 ? 14 : 16));
            }
          } else if (step === 3) {
            // 《紛裂貫穿》: Open twin-scissor lunge with subtle inward pull
            this.spawnQuickScissorSnap(ctx, ctx.playerX + ctx.facing * 86, ctx.playerCenterY - 6, 0.72);
            this.spawnScissorSlashVfx(ctx, ctx.playerX + ctx.facing * 82, ctx.playerCenterY - 6, 1.26, -6);
            if (
              ctx.checkMeleeHit(205, 56, 19, -ctx.facing * 85, -80, 48, (e) => {
                e.applyVoidBrand(30000);
                this.checkBrandedKillReset(ctx, e, ctx.scene.time.now);
              })
            ) {
              this.sawRing = Math.min(100, this.sawRing + 22);
            }
          } else {
            // Step 4: 《斷命之鋏》 Off-hand hovering twin-scissor trap (0.55s delayed snap + 12% party heal!)
            const dropX = Phaser.Math.Clamp(ctx.playerX + ctx.facing * 108, 70, 2330);
            const dropY = ctx.playerCenterY - 6;
            this.spawnOffhandDeathSnip(ctx, dropX, dropY, ctx.facing);
            ctx.checkAoeHitAt(dropX, dropY, 115, 84, 34, 11, 0, -50, 34);
            this.sawRing = Math.min(100, this.sawRing + 20);
          }
        },
        3: () => ctx.setAttackCancelable(true),
      },
      () => ctx.setAttacking(false)
    );
  }

  private performThreadBlinkStrike(ctx: CharacterContext, targetX: number, now: number): void {
    ctx.setAttacking(true);
    ctx.grantInvul(220);
    ctx.soundMgr.playDash();
    ctx.soundMgr.playScissorSnip(true);

    const dir: 1 | -1 = targetX >= ctx.playerX ? 1 : -1;
    ctx.setFacing(dir);
    ctx.spawnGhostAfterimage(0xe11d48);

    const destX = Phaser.Math.Clamp(targetX - dir * 56, 65, 2335);
    const threadLine = ctx.scene.add.graphics().setDepth(18);
    threadLine.lineStyle(3, 0xf43f5e, 0.95);
    threadLine.lineBetween(ctx.playerX, ctx.playerCenterY - 8, targetX, ctx.playerCenterY - 8);
    ctx.scene.tweens.add({
      targets: threadLine,
      alpha: 0,
      duration: 210,
      onComplete: () => threadLine.destroy(),
    });

    ctx.playerBody.reset(destX, ctx.playerBody.center.y);
    this.attackComboStep = 3;
    this.attackComboWindowUntil = now + 1050;

    ctx.emitBanner('順弦瞬移・紛裂貫穿！');
    ctx.playHeroAnim('atk3', 0, undefined, () => ctx.setAttacking(false));
    this.spawnQuickScissorSnap(ctx, destX + dir * 74, ctx.playerCenterY - 6, 0.78);
    if (
      ctx.checkMeleeHit(195, 68, 22, dir * 80, -110, 54, (e) => {
        e.applyVoidBrand(30000);
        this.checkBrandedKillReset(ctx, e, now);
      })
    ) {
      this.sawRing = Math.min(100, this.sawRing + 22);
    }
  }

  private spawnOffhandDeathSnip(
    ctx: CharacterContext,
    x: number,
    y: number,
    facing: 1 | -1
  ): void {
    const container = ctx.scene.add.container(x, y).setDepth(17.4);
    const ringGfx = ctx.scene.add.graphics();
    const topKey = ctx.scene.textures.exists('vfx_chisa_scissor_blade_top')
      ? 'vfx_chisa_scissor_blade_top'
      : '__WHITE';
    const botKey = ctx.scene.textures.exists('vfx_chisa_scissor_blade_bot')
      ? 'vfx_chisa_scissor_blade_bot'
      : '__WHITE';

    const topBlade = ctx.scene.add
      .image(0, 0, topKey)
      .setOrigin(0.27, 0.5)
      .setScale(facing * 0.52, 0.52)
      .setAngle(-facing * 32);
    const botBlade = ctx.scene.add
      .image(0, 0, botKey)
      .setOrigin(0.27, 0.5)
      .setScale(facing * 0.52, 0.52)
      .setAngle(facing * 32);

    container.add([ringGfx, topBlade, botBlade]);
    this.activeDeathSnips.push({
      container,
      topBlade,
      botBlade,
      ringGfx,
      x,
      y,
      facing,
      remainMs: 550,
      snapped: false,
    });
  }

  private updateDeathSnips(ctx: CharacterContext, delta: number): void {
    for (let i = this.activeDeathSnips.length - 1; i >= 0; i--) {
      const s = this.activeDeathSnips[i];
      if (s.snapped) {
        this.activeDeathSnips.splice(i, 1);
        continue;
      }
      s.remainMs -= delta;
      const p = 1 - Phaser.Math.Clamp(s.remainMs / 550, 0, 1);
      s.ringGfx.clear();
      s.ringGfx.lineStyle(2.2, 0xf43f5e, 0.75);
      s.ringGfx.strokeCircle(0, 0, 56 * (1 - p * 0.45));
      // Pull nearby enemies slightly into the scissor jaws before it snaps!
      for (const e of ctx.enemies) {
        if (e.isAlive() && Math.abs(e.sprite.x - s.x) <= 145) {
          e.body.x += Math.sign(s.x - e.sprite.x) * delta * 0.09;
          e.syncVisualFromBody();
        }
      }
      if (s.remainMs <= 0) {
        this.detonateDeathSnip(ctx, s, false);
        this.activeDeathSnips.splice(i, 1);
      }
    }
  }

  private detonateDeathSnip(
    ctx: CharacterContext,
    s: OffhandDeathSnip,
    precisionEarly: boolean
  ): void {
    if (s.snapped) return;
    s.snapped = true;
    ctx.soundMgr.playScissorSnip(true);

    // Snap twin scissor blades shut to 0 deg!
    ctx.scene.tweens.add({
      targets: [s.topBlade, s.botBlade],
      angle: 0,
      duration: 65,
      ease: 'Back.easeIn',
      onComplete: () => {
        if (!ctx.scene.scene.isActive()) {
          if (s.container.scene) s.container.destroy(true);
          return;
        }
        const dmg = precisionEarly ? 96 : 78;
        ctx.spawnSpriteVfx('vfx_chisa_space_cut', 'vfx_chisa_space_cut_anim', s.x, s.y, {
          scale: precisionEarly ? 1.32 : 1.12,
          depth: 18.5,
        });
        ctx.spawnRingVfx(s.x, s.y, 0xe11d48, 1.55);
        ctx.checkAoeHitAt(s.x, s.y, 155, 110, dmg, 26, -s.facing * 90, -140, 64, (enemy) => {
          enemy.applyVoidBrand(30000);
          this.checkBrandedKillReset(ctx, enemy, ctx.scene.time.now);
        });
        // Signature Route-3 Team Support: heals whole party by 12% HP even if Chisa already tagged out!
        ctx.healParty(0.12);
        if (precisionEarly) {
          ctx.emitBanner('✂ 精準剪斷！破防拉扯 & 全隊回血 12%！');
        }
        ctx.scene.tweens.add({
          targets: s.container,
          alpha: 0,
          scale: 1.16,
          duration: 160,
          onComplete: () => {
            if (s.container.scene) s.container.destroy(true);
          },
        });
      },
    });
  }

  private enterChainsawMode(ctx: CharacterContext, now: number): void {
    this.mode = 'chainsaw';
    this.sawConsumed = 0;
    this.sawComboStep = 0;
    this.chainsawHeatUntil = now + 2600;
    this.ensureSawRig(ctx);

    ctx.autoFaceNearestEnemy(560);
    ctx.setAttacking(true);
    ctx.grantInvul(260);
    ctx.soundMgr.playBuzzsawTick(true);
    ctx.cameraZoomPunch(1.09, 110);
    ctx.emitBanner('⚙ 齒軌輪回・鋸環啟動！（長按普攻持續吸附狂鋸）');

    // Transform wind-pressure vortex pulls nearby enemies right in front of the buzzsaw!
    const pullCenter = ctx.playerX + ctx.facing * 92;
    for (const e of ctx.enemies) {
      if (e.isAlive() && Math.abs(e.sprite.x - ctx.playerX) <= 380) {
        e.body.x = Phaser.Math.Linear(e.body.x, pullCenter - e.body.width * 0.5, 0.55);
        e.syncVisualFromBody();
        e.applyVoidBrand(30000);
      }
    }
    ctx.spawnRingVfx(pullCenter, ctx.playerCenterY, 0xc084fc, 1.75);
    ctx.checkAoeHitAt(pullCenter, ctx.playerCenterY, 180, 120, 64, 22, 0, -90, 52);

    ctx.playHeroAnim('skill2', 0, undefined, () => ctx.setAttacking(false));
  }

  private exitChainsawMode(_ctx: CharacterContext, fromFinisher: boolean): void {
    this.mode = 'scissor';
    this.chainsawHeatUntil = 0;
    this.threadFlow = 100;
    if (fromFinisher) {
      this.sawRing = 0;
    }
    this.destroySawRig();
  }

  private ensureSawRig(ctx: CharacterContext): void {
    if (this.sawRig && this.sawRig.scene) return;
    const rig = ctx.scene.add.container(ctx.playerX, ctx.playerCenterY).setDepth(11.2);
    const shaft = ctx.scene.add
      .image(0, 0, ctx.scene.textures.exists('vfx_chisa_saw_shaft') ? 'vfx_chisa_saw_shaft' : '__WHITE')
      .setOrigin(0.18, 0.5)
      .setScale(0.42);
    const disc = ctx.scene.add
      .image(112, 0, ctx.scene.textures.exists('vfx_chisa_saw_disc') ? 'vfx_chisa_saw_disc' : '__WHITE')
      .setScale(0.32);
    const core = ctx.scene.add
      .image(112, 0, ctx.scene.textures.exists('vfx_chisa_saw_core') ? 'vfx_chisa_saw_core' : '__WHITE')
      .setScale(0.34)
      .setBlendMode(Phaser.BlendModes.ADD);

    rig.add([shaft, disc, core]);
    this.sawRig = rig;
    this.sawShaftImg = shaft;
    this.sawDiscImg = disc;
    this.sawCoreImg = core;
  }

  private syncSawRig(ctx: CharacterContext, now: number, delta: number): void {
    if (!this.sawRig || !this.sawDiscImg || !this.sawCoreImg || !this.sawShaftImg) return;
    const grinding = ctx.inputManager.isAttackHeld();
    const jitterX = grinding ? Phaser.Math.Between(-3, 3) : 0;
    const jitterY = grinding ? Phaser.Math.Between(-3, 3) : 0;
    const dir = ctx.facing;

    this.sawRig.setPosition(ctx.playerX + dir * 12 + jitterX, ctx.playerCenterY - 4 + jitterY);
    this.sawRig.setScale(dir, 1);
    // 60 FPS ultra-fast buzzsaw rotation!
    this.sawDiscImg.angle += delta * (grinding ? 1.65 : 0.95);
    const pulse = 0.32 + 0.06 * Math.sin(now * 0.025);
    this.sawCoreImg.setScale(grinding ? pulse * 1.25 : pulse);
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

  private tickChainsawGrind(ctx: CharacterContext, now: number): void {
    this.sawRing = Math.max(0, this.sawRing - 7);
    this.sawConsumed = Math.min(100, this.sawConsumed + 7);
    ctx.soundMgr.playBuzzsawTick(false);

    const sawX = ctx.playerX + ctx.facing * 124;
    const sawY = ctx.playerCenterY - 4;
    const myriadMult = now < this.myriadEndUntil ? 1.85 : 1.0;

    ctx.spawnSpriteVfx('vfx_chisa_chainsaw_sparks', 'vfx_chisa_chainsaw_sparks_anim', sawX, sawY, {
      scale: 0.78,
      flipX: ctx.facing < 0,
      depth: 18,
    });

    ctx.checkAoeHitAt(
      sawX,
      sawY,
      105,
      82,
      Math.round(22 * myriadMult),
      7,
      -ctx.facing * 35,
      -25,
      16,
      (enemy) => {
        // Magnetic buzzsaw suction keeps enemies pinned against the grinding disc!
        enemy.body.x = Phaser.Math.Linear(enemy.body.x, sawX - enemy.body.width * 0.5, 0.35);
        enemy.syncVisualFromBody();
        this.checkBrandedKillReset(ctx, enemy, now);
      }
    );

    if (this.sawRing <= 0) {
      this.performSawFinisher(ctx, now);
    }
  }

  private performChainsawCombo(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    this.chainsawHeatUntil = now + 2500;
    this.sawComboStep = (this.sawComboStep % 3) + 1;

    if (this.sawComboStep === 3 || this.sawRing <= 14) {
      // Step 3: Signature High Side-Kick Spinning Saw Sweep -> chains into Finisher on next press!
      this.sawRing = Math.max(0, this.sawRing - 16);
      this.sawConsumed = Math.min(100, this.sawConsumed + 16);
      const mult = now < this.myriadEndUntil ? 1.9 : 1.0;

      ctx.soundMgr.playBuzzsawTick(true);
      ctx.playerBody.setVelocityX(ctx.facing * 150);
      ctx.playHeroAnim(
        'saw_blitz',
        0,
        {
          2: () => {
            const sx = ctx.playerX + ctx.facing * 128;
            const sy = ctx.playerCenterY - 8;
            ctx.spawnSpriteVfx('vfx_chisa_chainsaw_sparks', 'vfx_chisa_chainsaw_sparks_anim', sx, sy, {
              scale: 1.15,
              flipX: ctx.facing < 0,
              depth: 18,
            });
            ctx.checkAoeHitAt(sx, sy, 150, 100, Math.round(78 * mult), 24, ctx.facing * 140, -120, 48, (e) =>
              this.checkBrandedKillReset(ctx, e, ctx.scene.time.now)
            );
          },
          3: () => ctx.setAttackCancelable(true),
        },
        () => {
          ctx.setAttacking(false);
          if (this.sawRing <= 0 && this.mode === 'chainsaw') {
            this.performSawFinisher(ctx, ctx.scene.time.now);
          }
        }
      );
      return;
    }

    // Steps 1-2: Press-forward Buzzsaw Grind + magnetic pull
    this.sawRing = Math.max(0, this.sawRing - 12);
    this.sawConsumed = Math.min(100, this.sawConsumed + 12);
    const mult = now < this.myriadEndUntil ? 1.85 : 1.0;
    ctx.playerBody.setVelocityX(ctx.facing * 95);
    ctx.soundMgr.playBuzzsawTick(false);

    ctx.playHeroAnim(
      'saw_blitz',
      0,
      {
        1: () => {
          const sx = ctx.playerX + ctx.facing * 122;
          const sy = ctx.playerCenterY - 4;
          ctx.spawnSpriteVfx('vfx_chisa_chainsaw_sparks', 'vfx_chisa_chainsaw_sparks_anim', sx, sy, {
            scale: 0.92,
            flipX: ctx.facing < 0,
            depth: 18,
          });
          ctx.checkAoeHitAt(sx, sy, 125, 88, Math.round(46 * mult), 15, -ctx.facing * 40, -40, 26, (e) =>
            this.checkBrandedKillReset(ctx, e, ctx.scene.time.now)
          );
        },
        2: () => ctx.setAttackCancelable(true),
      },
      () => ctx.setAttacking(false)
    );
  }

  private performSawFinisher(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.grantInvul(300);
    ctx.soundMgr.playBuzzsawTick(true);

    const consumedRatio = this.sawConsumed / 100;
    const myriadMult = now < this.myriadEndUntil ? 2.0 : 1.0;
    const finalDmg = Math.round(115 * (1 + consumedRatio * 0.85) * myriadMult);
    this.myriadEndUntil = 0;

    ctx.emitBanner('⚙ 鋸環・終結！全隊獲得 25% 湮滅護盾！');
    ctx.playerBody.setVelocity(ctx.facing * 130, -180);

    ctx.playHeroAnim(
      'saw_finisher',
      0,
      {
        1: () => {
          const ix = ctx.playerX + ctx.facing * 116;
          const iy = ctx.groundY - 42;
          ctx.cameraZoomPunch(1.11, 130);
          ctx.scene.cameras.main.shake(210, 0.015);
          ctx.spawnSpriteVfx('vfx_chisa_space_cut', 'vfx_chisa_space_cut_anim', ix, iy, {
            scale: 1.45,
            depth: 19,
          });
          ctx.spawnRingVfx(ix, ctx.groundY - 12, 0xe11d48, 1.85);
          ctx.checkAoeHitAt(ix, iy, 210, 130, finalDmg, 36, ctx.facing * 210, -200, 82, (e) => {
            e.applyVoidBrand(30000);
            this.checkBrandedKillReset(ctx, e, ctx.scene.time.now);
          });
          ctx.grantPartyShield(0.25, 30000);
          this.exitChainsawMode(ctx, true);
        },
      },
      () => ctx.setAttacking(false)
    );
  }

  private startLifethreadGlide(ctx: CharacterContext, now: number): void {
    this.threadFlow = Math.max(0, this.threadFlow - 45);
    this.glideUntil = now + 950;
    ctx.setAttacking(false);
    ctx.soundMgr.playDash();
    ctx.emitBanner('命弦・掠行！（滑翔中按攻施放《垂落終焉》）');
    ctx.setHeroStaticFrame('saw_finisher', 2);
    ctx.startAfterimageTrail(900, 55, 0xe11d48, 0.4);
    this.syncGlideBoard(ctx);
  }

  private syncGlideBoard(ctx: CharacterContext): void {
    if (!this.glideBoard || !this.glideBoard.scene) {
      this.glideBoard = ctx.scene.add.container(ctx.playerX, ctx.playerBottomY).setDepth(9.8);
      const bKey = ctx.scene.textures.exists('vfx_chisa_scissor_blade_top')
        ? 'vfx_chisa_scissor_blade_top'
        : '__WHITE';
      const b1 = ctx.scene.add.image(0, 0, bKey).setScale(0.36, 0.28).setAngle(6);
      const b2 = ctx.scene.add.image(0, 4, bKey).setScale(0.36, -0.28).setAngle(-6);
      this.glideBoard.add([b1, b2]);
    }
    this.glideBoard
      .setPosition(ctx.playerX + ctx.facing * 6, ctx.playerBottomY - 4)
      .setScale(ctx.facing, 1);
  }

  private stopGlide(): void {
    this.glideUntil = 0;
    if (this.glideBoard) {
      if (this.glideBoard.scene) this.glideBoard.destroy(true);
      this.glideBoard = null;
    }
  }

  private performAerialDiveCleave(ctx: CharacterContext, now: number): void {
    this.pendingDiveCleave = true;
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.soundMgr.playScissorSnip(true);
    ctx.playerBody.setVelocity(ctx.facing * 145, 720);
    ctx.playHeroAnim('saw_finisher', 0, undefined, () => {
      ctx.setAttacking(false);
      if (this.pendingDiveCleave && (ctx.playerBody.blocked.down || ctx.playerBody.touching.down)) {
        this.pendingDiveCleave = false;
        this.executeDiveCleaveImpact(ctx, now);
      }
    });
  }

  private executeDiveCleaveImpact(ctx: CharacterContext, now: number): void {
    ctx.soundMgr.playScissorSnip(true);
    ctx.scene.cameras.main.shake(125, 0.009);
    const ix = ctx.playerX + ctx.facing * 56;
    const iy = ctx.groundY - 36;
    this.spawnQuickScissorSnap(ctx, ix, iy, 0.82);
    ctx.spawnRingVfx(ix, ctx.groundY - 10, 0xe11d48, 1.35);
    if (
      ctx.checkAoeHitAt(ix, iy, 165, 115, 68, 22, ctx.facing * 130, -160, 52, (e) => {
        e.applyVoidBrand(30000);
        this.checkBrandedKillReset(ctx, e, now);
      })
    ) {
      this.sawRing = Math.min(100, this.sawRing + 18);
    }
  }

  private spawnQuickScissorSnap(
    ctx: CharacterContext,
    x: number,
    y: number,
    scale: number
  ): void {
    if (!ctx.scene.textures.exists('vfx_chisa_scissor_blade_top')) return;
    const c = ctx.scene.add.container(x, y).setDepth(18.2);
    const dir = ctx.facing;
    const top = ctx.scene.add
      .image(0, 0, 'vfx_chisa_scissor_blade_top')
      .setOrigin(0.27, 0.5)
      .setScale(dir * scale, scale)
      .setAngle(-dir * 38);
    const bot = ctx.scene.add
      .image(0, 0, 'vfx_chisa_scissor_blade_bot')
      .setOrigin(0.27, 0.5)
      .setScale(dir * scale, scale)
      .setAngle(dir * 38);
    c.add([top, bot]);
    ctx.scene.tweens.add({
      targets: [top, bot],
      angle: 0,
      duration: 95,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        ctx.scene.tweens.add({
          targets: c,
          alpha: 0,
          scale: 1.08,
          duration: 120,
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
