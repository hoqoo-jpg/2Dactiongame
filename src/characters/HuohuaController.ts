import Phaser from 'phaser';
import { CharacterContext } from './CharacterContext';
import { CharacterController, SuperArmorConfig, SwingTrailMode } from './CharacterController';
import { CharacterHudSlice, HeroAnimKey, hexToNumber } from './types';
import { FONT_DISPLAY, FONT_UI } from '../ui/fonts';
import { getScreenSpaceViewport } from '../core/DisplayScale';

interface ActiveCameraTrap {
  x: number;
  y: number;
  remainingMs: number;
  totalMs: number;
  sprite: Phaser.GameObjects.Sprite;
  ringGfx: Phaser.GameObjects.Graphics;
  facing: 1 | -1;
}

export class HuohuaController implements CharacterController {
  public readonly id = 'huohua' as const;
  public readonly hasSkill1HoldAction = true;

  private punchline = 0;
  private sparkPoint = 0;
  /** 【好活當賞】強化普攻（聚光燈火焰光束）可用發數 */
  private bangerShotsLeft = 0;
  /** 【紅紅火火】接下來 N 次技能免資源且超短冷卻（不可用於轉盤） */
  private freeSkillsLeft = 0;
  /** 【恍恍惚惚】歡愉護盾＋減傷霸體截止時間 */
  private dizzyShieldUntil = 0;
  /** 必殺技結束後殘留 7 秒的【狂歡結界】截止時間 */
  private carnivalFieldUntil = 0;
  private carnivalFireworkCd = 0;
  private carnivalFloorGfx: Phaser.GameObjects.Graphics | null = null;
  private holdRouletteContainer: Phaser.GameObjects.Container | null = null;
  private holdRouletteGfx: Phaser.GameObjects.Graphics | null = null;
  private holdRouletteTitle: Phaser.GameObjects.Text | null = null;
  private holdRouletteLeftSlot: Phaser.GameObjects.Text | null = null;
  private holdRouletteRightSlot: Phaser.GameObjects.Text | null = null;
  private currentSwingMode: SwingTrailMode = 'none';
  /** 長按 S1 觸發互動轉盤獨立冷卻（嚴禁被紅紅火火繞過） */
  private rouletteReadyAt = 0;
  private lastRouletteRoll: 'redhot' | 'dizzy' | null = null;
  private rouletteStreak = 0;

  private activeCameraTraps: ActiveCameraTrap[] = [];

  private attackComboStep = 0;
  private attackComboWindowUntil = 0;

  private pendingAirSlam = false;
  private pendingAirSlamDmg = 56;
  private pendingAirSlamTough = 20;

  /** 笑點被動：越高傷害越誇張（最高 +35%） */
  private getPunchlineDmgMult(): number {
    return 1 + this.punchline * 0.0175;
  }

  /** 笑點被動：越高火焰／煙火特效與範圍越誇張（最高 1.22×） */
  private getPunchlineVfxScale(): number {
    return 1 + this.punchline * 0.011;
  }

  public init(_ctx: CharacterContext): void {}

  public onEnterActive(ctx: CharacterContext, _now: number): void {
    ctx.soundMgr.setProfile(ctx.config.soundProfile);
    this.attackComboStep = 0;
    this.pendingAirSlam = false;
  }

  public onExitActive(_ctx: CharacterContext, _now: number): void {
    this.pendingAirSlam = false;
    this.currentSwingMode = 'none';
    this.destroyHoldRoulettePreview();
    this.cleanupCameraTraps();
    if (this.carnivalFloorGfx) {
      this.carnivalFloorGfx.destroy();
      this.carnivalFloorGfx = null;
    }
  }

  public update(ctx: CharacterContext, now: number, delta: number, _onFloor: boolean): void {
    this.updateCameraTraps(ctx, delta);
    this.updateCarnivalField(ctx, now, delta);
    this.updateHoldRoulettePreview(ctx, now);
  }

  public getGravityScale(ctx: CharacterContext, _now: number, onFloor: boolean): number {
    if (onFloor) return 1.0;
    return ctx.config.airPhysics.airGravityScale;
  }

  public getSuperArmorConfig(now: number): SuperArmorConfig {
    const hasShield = now < this.dizzyShieldUntil;
    const inCarnival = now < this.carnivalFieldUntil;
    return {
      active: hasShield || inCarnival,
      damageMultiplier: hasShield ? 0.65 : 0.78,
      flashColor: hasShield ? 0x38bdf8 : 0xfb7185,
    };
  }

  public getHitSparkColors(): { primary: number; secondary: number } {
    return { primary: 0xfacc15, secondary: 0xfb7185 };
  }

  public getDashTint(): number {
    return 0xfb7185;
  }

  public getSwingTrailMode(
    _animKey: HeroAnimKey,
    _now: number
  ): { mode: SwingTrailMode; textureKey?: string } {
    return { mode: this.currentSwingMode };
  }

  public onLand(ctx: CharacterContext, _now: number): void {
    if (this.pendingAirSlam) {
      this.pendingAirSlam = false;
      this.executeAirSlamImpact(ctx);
    }
  }

  public onPerfectDodge(ctx: CharacterContext, _now: number): void {
    ctx.soundMgr.playPerfectDodge();
    for (const enemy of ctx.enemies) {
      if (!enemy.isAlive()) continue;
      if (Math.abs(enemy.sprite.x - ctx.playerX) <= 380) {
        enemy.applyBlocked(2400);
        this.spawnBlockedBubble(ctx, enemy.sprite.x, enemy.sprite.y - 78);
      }
    }
    this.punchline = Math.min(20, this.punchline + 2);
    this.bangerShotsLeft = Math.min(6, this.bangerShotsLeft + 1);
    ctx.emitBanner('極限閃避・好活！笑點 +2 & 獲聚光強化彈');
  }

  /** 長按 S1（>=280ms 觸發一次）：【互動轉盤抽獎】（6s 獨立冷卻，嚴禁被紅紅火火繞過） */
  public onSkill1HoldTick(ctx: CharacterContext, now: number): boolean {
    if (now < this.rouletteReadyAt) {
      const remain = ((this.rouletteReadyAt - now) / 1000).toFixed(1);
      ctx.emitBanner(`🎰 互動轉盤冷卻中 (${remain}s)`);
      return true;
    }
    this.rouletteReadyAt = now + 6000;
    this.triggerRouletteWheel(ctx, now);
    return true;
  }

  public onNormalAttack(ctx: CharacterContext, now: number, onFloor: boolean): void {
    const inCarnival = now < this.carnivalFieldUntil;
    if (onFloor && (inCarnival || this.bangerShotsLeft > 0)) {
      if (!inCarnival) {
        this.bangerShotsLeft = Math.max(0, this.bangerShotsLeft - 1);
      }
      this.performSpotlightLaserAttack(ctx, now, inCarnival);
      return;
    }
    if (!onFloor) {
      this.performAirDiveSlam(ctx, 56, 20);
      return;
    }
    this.performGroundPropCombo(ctx, now);
  }

  /** 地面長按《彩帶禮炮》｜空中《流量下墜・重拍》 */
  public onHeavyAttack(ctx: CharacterContext, _now: number, onFloor: boolean): void {
    if (!onFloor) {
      this.performAirDiveSlam(ctx, 76, 28);
      return;
    }

    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.emitBanner('彩帶禮炮！');

    const vfxScale = this.getPunchlineVfxScale();
    const dmgMult = this.getPunchlineDmgMult();
    ctx.playerBody.setVelocityX(-ctx.facing * 95);
    ctx.playHeroAnim(
      ctx.hasHeroAnim('atk4') ? 'atk4' : 'attack',
      0,
      {
        1: () => {
          ctx.soundMgr.playPopper();
          ctx.soundMgr.playFireworkCrackle();
        },
        2: () => {
          this.spawnClapWaveVfx(ctx, ctx.playerX + ctx.facing * 78, ctx.playerCenterY - 4, 1.35 * vfxScale);
          this.spawnConfettiBurst(ctx, ctx.playerX + ctx.facing * 95, ctx.playerCenterY - 16, 32);
          for (const [idx, dist] of [95, 175, 245].entries()) {
            ctx.scene.time.delayedCall(idx * 45, () => {
              if (!ctx.scene.scene.isActive()) return;
              this.spawnHuohuaFireworkBlast(
                ctx,
                ctx.playerX + ctx.facing * dist,
                ctx.groundY - 56 - idx * 14,
                (0.85 + idx * 0.1) * vfxScale
              );
            });
          }
          const hit = ctx.checkMeleeHit(
            Math.round(265 * Math.min(1.25, vfxScale)),
            Math.round(68 * dmgMult),
            24,
            ctx.facing * 280,
            -120,
            70
          );
          this.punchline = Math.min(20, this.punchline + (hit ? 2 : 1));
        },
      },
      () => {
        ctx.setAttacking(false);
      }
    );
  }

  /** 極限閃避反擊：《反轉劇本》（原地留黑白兔頭替身禮盒炸彈並後撤） */
  public onDodgeCounter(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    this.attackComboStep = 0;
    this.attackComboWindowUntil = now + 700;

    const dropX = ctx.playerX;
    const dropY = ctx.groundY - 6;
    const vfxScale = this.getPunchlineVfxScale();
    const dmgMult = this.getPunchlineDmgMult();

    ctx.soundMgr.playLikeDing();
    ctx.emitBanner('反轉劇本・替身禮盒！');
    ctx.playHeroAnim(ctx.hasHeroAnim('dash') ? 'dash' : 'attack', 0);

    ctx.performDashImpulse((-ctx.facing) as 1 | -1, 215, 700, -110);
    ctx.startAfterimageTrail(215, 42, this.getDashTint(), 0.45);

    const decoy = ctx.scene.add
      .image(dropX, dropY, 'vfx_huohua_gift_box')
      .setOrigin(0.5, 0.85)
      .setScale(0.24)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setDepth(17);

    ctx.scene.tweens.add({
      targets: decoy,
      scale: 0.3,
      yoyo: true,
      duration: 85,
      repeat: 1,
    });

    ctx.scene.time.delayedCall(190, () => {
      decoy.destroy();
      if (!ctx.scene.scene.isActive()) return;
      ctx.soundMgr.playPopper();
      ctx.soundMgr.playFireworkCrackle();
      ctx.scene.cameras.main.shake(150, 0.011);
      this.spawnHuohuaFireworkBlast(ctx, dropX, ctx.groundY - 58, 1.45 * vfxScale);
      this.spawnConfettiBurst(ctx, dropX, ctx.groundY - 64, 22);
      ctx.spawnRingVfx(dropX, ctx.groundY - 40, 0xfb7185);
      this.spawnBlockedBubble(ctx, dropX, ctx.groundY - 96);

      const hit = ctx.checkAoeHitAt(
        dropX,
        ctx.groundY - 40,
        Math.round(215 * Math.min(1.25, vfxScale)),
        160,
        Math.round(78 * dmgMult),
        28,
        ctx.facing * 140,
        -180,
        75
      );
      if (hit) {
        this.punchline = Math.min(20, this.punchline + 2);
        this.sparkPoint = Math.min(4, this.sparkPoint + 1);
        this.bangerShotsLeft = Math.min(6, this.bangerShotsLeft + 1);
      }
    });

    ctx.scene.time.delayedCall(250, () => {
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
      ctx.playerBody.setVelocityX(0);
    });
  }

  /**
   * S1 點按：【滑鏟設陷・全息直播鏡頭】
   * 向前滑鏟留下全息直播幻影（1.5 秒後自爆火傷），本體瞬間無敵瞬移回原位，
   * 並獲得 2 發【好活當賞】聚光燈火焰光束強化普攻！長按 S1 觸發轉盤抽獎。
   */
  public onSkill1(ctx: CharacterContext, now: number, _onFloor: boolean): void {
    if (now < ctx.s1ReadyAt) return;
    const usedFree = this.freeSkillsLeft > 0;
    if (usedFree) {
      this.freeSkillsLeft -= 1;
      ctx.setS1ReadyAt(now + 650);
    } else {
      ctx.setS1ReadyAt(now + 4500);
    }

    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    ctx.grantInvul(300);

    const originX = ctx.playerX;
    const dir = ctx.facing;
    const trapX = Phaser.Math.Clamp(originX + dir * 195, 90, 2310);

    ctx.soundMgr.playDash();
    ctx.soundMgr.playLikeDing();
    ctx.emitBanner(
      usedFree
        ? `👑 紅紅火火免費！全息鏡頭設陷（餘 ${this.freeSkillsLeft} 次）`
        : '● LIVE 全息鏡頭設陷！1.5s 後自爆'
    );

    // Beat 0: 向前滑鏟突進（dash 幀＋紅粉殘影）
    ctx.setHeroStaticFrame('dash', 1);
    ctx.playerBody.setVelocityX(dir * 620);
    ctx.startAfterimageTrail(180, 38, 0xfb7185, 0.5);
    this.spawnConfettiBurst(ctx, originX, ctx.playerCenterY - 24, 12);

    // Beat 1 (155ms): 在前方留下全息鏡頭幻影，並對路徑敵人造成初段擦傷＋瞬移回原位
    ctx.scene.time.delayedCall(155, () => {
      if (!ctx.scene.scene.isActive()) return;
      const dropX = Phaser.Math.Clamp(ctx.playerX, 90, 2310);
      this.spawnCameraTrap(ctx, dropX, ctx.groundY, dir);
      ctx.checkAoeHitAt(
        (originX + dropX) * 0.5,
        ctx.playerCenterY,
        Math.max(110, Math.abs(dropX - originX) * 0.65),
        105,
        Math.round(30 * this.getPunchlineDmgMult()),
        10,
        dir * 90,
        -60,
        28
      );

      // 本體瞬間瞬移回原位拉開身位（紅金閃光殘影）
      ctx.spawnGhostAfterimage(0xfacc15);
      ctx.playerBody.reset(originX, ctx.playerBody.center.y);
      ctx.playerBody.setVelocityX(0);
      ctx.setHeroStaticFrame('skill1', 2);
      ctx.spawnRingVfx(originX, ctx.playerCenterY, 0xfb7185, 1.15);
      this.punchline = Math.min(20, this.punchline + 2);
      this.bangerShotsLeft = Math.min(6, this.bangerShotsLeft + 2);
      void trapX;
    });

    ctx.scene.time.delayedCall(290, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
    });
  }

  /** 長按 S1 觸發：【互動轉盤抽獎】（頭頂霓虹雙格轉盤動態跳格鎖定大獎 ＋ 補笑點 +2） */
  private triggerRouletteWheel(ctx: CharacterContext, _now: number): void {
    this.destroyHoldRoulettePreview();
    this.currentSwingMode = 'none';
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.grantInvul(340);
    ctx.playerBody.setVelocityX(0);
    ctx.playHeroAnim('skill1', 0);
    ctx.soundMgr.playLikeDing();
    this.punchline = Math.min(20, this.punchline + 2);

    let roll: 'redhot' | 'dizzy' = Math.random() < 0.5 ? 'redhot' : 'dizzy';
    if (roll === this.lastRouletteRoll && this.rouletteStreak >= 2) {
      roll = roll === 'redhot' ? 'dizzy' : 'redhot';
    }
    if (roll === this.lastRouletteRoll) {
      this.rouletteStreak += 1;
    } else {
      this.lastRouletteRoll = roll;
      this.rouletteStreak = 1;
    }

    this.spawnOverheadRouletteShowdown(ctx, roll, () => {
      if (!ctx.scene.scene.isActive()) return;
      const hitNow = ctx.scene.time.now;
      ctx.soundMgr.playPopper();
      this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 48, 24);

      if (roll === 'redhot') {
        this.freeSkillsLeft = 2;
        this.sparkPoint = Math.min(4, this.sparkPoint + 1);
        ctx.addEnergy(10);
        ctx.setS1ReadyAt(hitNow);
        ctx.setS2ReadyAt(hitNow);
        ctx.scene.cameras.main.flash(130, 255, 215, 95);
        ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0xfacc15, 1.5);
        ctx.emitBanner('🎰 轉盤鎖定【🔥紅紅火火】：能量+10 & 下 2 次技能免CD連發！');
      } else {
        this.dizzyShieldUntil = hitNow + 5000;
        this.bangerShotsLeft = Math.min(6, this.bangerShotsLeft + 2);
        ctx.scene.cameras.main.flash(130, 120, 220, 255);
        ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0x38bdf8, 1.5);
        for (const enemy of ctx.enemies) {
          if (!enemy.isAlive()) continue;
          if (Math.abs(enemy.sprite.x - ctx.playerX) <= 420) {
            enemy.applyBlocked(2600);
            this.spawnBlockedBubble(ctx, enemy.sprite.x, enemy.sprite.y - 82);
          }
        }
        ctx.emitBanner('🎰 轉盤鎖定【🌀恍恍惚惚】：5s 護盾霸體 ＋ 聚光彈×2 ＋ 敵緩速！');
      }
    });

    ctx.scene.time.delayedCall(310, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setAttacking(false);
    });
  }

  /** S2：《訊號溢出：好戲返場！》（紅紅火火期間免資源且縮短 CD 至 0.65s） */
  public onSkill2(ctx: CharacterContext, now: number): void {
    if (now < ctx.s2ReadyAt) return;
    const usedFree = this.freeSkillsLeft > 0;
    const usedPunchlineBoost = !usedFree && this.punchline >= 10;
    ctx.autoFaceNearestEnemy();
    if (usedFree) {
      this.freeSkillsLeft -= 1;
      ctx.setS2ReadyAt(now + 650);
    } else {
      if (usedPunchlineBoost) {
        this.punchline -= 10;
      }
      ctx.setS2ReadyAt(now + ctx.s2CooldownMs);
    }
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);

    const dmgMult = this.getPunchlineDmgMult() * (usedPunchlineBoost ? 1.18 : 1);
    const vfxScale = this.getPunchlineVfxScale();

    ctx.emitBanner(
      usedFree
        ? `👑 紅紅火火免費！訊號溢出返場（餘 ${this.freeSkillsLeft} 次）`
        : usedPunchlineBoost
          ? '訊號溢出：滿笑點加碼返場！！'
          : '訊號溢出：好戲返場！！'
    );
    this.spawnSignalOverloadBanner(ctx);

    ctx.playHeroAnim(
      'skill2',
      0,
      {
        1: () => {
          ctx.soundMgr.playPopper();
          ctx.soundMgr.playFireworkCrackle();
          this.spawnGlitchEffect(ctx);
          ctx.scene.cameras.main.flash(180, 255, 110, 160);
        },
        2: () => {
          ctx.cameraZoomPunch(1.1, 120);
          ctx.scene.cameras.main.shake(220, 0.014);
          this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 30, 22);
          ctx.checkMeleeHit(
            Math.round(350 * Math.min(1.2, vfxScale)),
            Math.round(54 * dmgMult),
            24,
            ctx.facing * 180,
            -240,
            78
          );
          this.sparkPoint = Math.min(4, this.sparkPoint + 1);
          this.bangerShotsLeft = Math.min(6, this.bangerShotsLeft + 2);

          const fireworkCount = usedPunchlineBoost ? 12 : 10;
          for (let i = 0; i < fireworkCount; i++) {
            ctx.scene.time.delayedCall(i * 45, () => {
              if (!ctx.scene.scene.isActive()) return;
              if (i % 3 === 0) ctx.soundMgr.playFireworkCrackle();
              if (i % 5 === 0) this.spawnGlitchEffect(ctx);
              const airTarget =
                i % 3 === 0
                  ? ctx.enemies.find(
                      (e) =>
                        e.isAlive() &&
                        e.isAerial &&
                        Math.abs(e.sprite.x - ctx.playerX) <= 560
                    ) ?? null
                  : null;
              this.spawnBouncingFirework(
                ctx,
                ctx.playerX + Phaser.Math.Between(-90, 90),
                ctx.playerCenterY - Phaser.Math.Between(35, 130),
                Math.round(18 * dmgMult),
                2,
                airTarget
              );
            });
          }
        },
      },
      () => {
        ctx.setAttacking(false);
        ctx.setInvulnerable(false);
      }
    );
  }

  /** ULT v5：《萬我狂歡，鏡頭不要停》— 純地面主持・錄影紅框＋時停・4分身狂歡轟炸・巨型禮盒砸地・10s狂歡結界 */
  public onUltimate(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy(1400);
    ctx.consumeEnergy(ctx.maxEnergy);
    ctx.setDashing(false);
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    ctx.setUltHoverUntil(0);

    // 消耗全部「笑點」轉化為必殺爆發倍率，並額外補充爆點
    const consumedPunchline = this.punchline;
    this.punchline = 0;
    this.sparkPoint = Math.min(4, this.sparkPoint + 2);

    // Stay grounded on the stage floor; drop cleanly if triggered mid-jump
    ctx.playerBody.setVelocityX(0);
    if (!(ctx.playerBody.blocked.down || ctx.playerBody.touching.down)) {
      ctx.playerBody.setVelocityY(Math.max(ctx.playerBody.velocity.y, 380));
    }

    // Beat 1 (0ms): Cut-in + 時停頓幀 + 全螢幕直播錄影紅框
    ctx.setHeroStaticFrame('ult', 0);
    ctx.soundMgr.playUltimate();
    ctx.emitCutIn({
      title: ctx.config.hud.ultTitle,
      subtitle: ctx.config.hud.ultSubtitle,
      textureKey: 'cutin_huohua_ult',
      theme: ctx.config.cutinTheme,
      videoKey: ctx.config.assets.cutinVideo ? 'cutin_huohua_video' : undefined,
      foregroundKey: ctx.config.assets.cutinForeground ? 'cutin_huohua_fg' : undefined,
    });
    ctx.triggerHitstop(540);
    ctx.scene.cameras.main.flash(260, 255, 140, 180);
    this.spawnUltRecOverlay(ctx, 2750);

    const stageVeil = ctx.scene.add
      .rectangle(
        ctx.scene.scale.width / 2,
        ctx.scene.scale.height / 2,
        ctx.scene.scale.width + 80,
        ctx.scene.scale.height + 80,
        0x260616,
        0.6
      )
      .setDepth(5)
      .setScrollFactor(0);

    const vpSpot = getScreenSpaceViewport(ctx.scene);
    const leftSpot = ctx.scene.add
      .triangle(vpSpot.left, vpSpot.top, 0, 0, 260, 780, -40, 780, 0xfb7185, 0.24)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(6);
    const rightSpot = ctx.scene.add
      .triangle(vpSpot.right, vpSpot.top, 0, 0, 40, 780, -260, 780, 0xfacc15, 0.24)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(6);

    ctx.scene.tweens.add({ targets: leftSpot, angle: -24, yoyo: true, repeat: 2, duration: 550 });
    ctx.scene.tweens.add({ targets: rightSpot, angle: 24, yoyo: true, repeat: 2, duration: 550 });
    ctx.scene.tweens.add({
      targets: [stageVeil, leftSpot, rightSpot],
      alpha: 0,
      delay: 2460,
      duration: 480,
      onComplete: () => {
        stageVeil.destroy();
        leftSpot.destroy();
        rightSpot.destroy();
      },
    });

    const getEnemyTargetX = () => {
      const target = ctx.getPrimaryTarget();
      return target ? target.sprite.x : ctx.playerX + ctx.facing * 260;
    };

    // Beat 2 (540ms): 直播彈幕 ＋ 4 名不同表情／色偏的火花分身從畫面兩側衝進來狂丟煙火！
    ctx.scene.time.delayedCall(540, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setHeroStaticFrame('ult', 1);
      this.spawnLivestreamDanmaku(ctx);
      this.spawnGlitchEffect(ctx);
      this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 60, 24);
      this.spawnUltCloneBarrage(ctx, getEnemyTargetX());
    });

    // Beat 2b (660ms): 10 枚沖天煙火火箭錯落引爆
    ctx.scene.time.delayedCall(660, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.soundMgr.playLikeDing();
      const tx = getEnemyTargetX();
      const launchOffsets = [-340, 220, -145, 360, -260, 95, -80, 290, -310, 155];
      let rocketDelay = 0;

      for (let i = 0; i < launchOffsets.length; i++) {
        if (i > 0) {
          rocketDelay += Phaser.Math.Between(36, 78);
        }
        const offset = launchOffsets[i];
        const idx = i;

        ctx.scene.time.delayedCall(rocketDelay, () => {
          if (!ctx.scene.scene.isActive()) return;
          if (idx % 3 === 0) ctx.soundMgr.playFireworkCrackle();
          const launchX = tx + offset + Phaser.Math.Between(-30, 30);
          const launchY = ctx.groundY - 12;
          const dirToCenter = -Math.sign(offset || 1);
          const aimVx = dirToCenter * Phaser.Math.Between(55, 210) + Phaser.Math.Between(-45, 45);
          const aimVy = -Phaser.Math.Between(900, 1180);

          ctx.spawnProjectile({
            textureKey: 'vfx_huohua_projectile',
            x: launchX,
            y: launchY,
            vx: aimVx,
            vy: aimVy,
            behavior: 'linear',
            damage: 24,
            toughnessDamage: 5,
            hitstopMs: 14,
            scale: 0.25,
            hitRadius: 56,
            lifeMs: Phaser.Math.Between(360, 540),
            destroyOnHit: false,
            impactRingColor: null,
            hitRingColor: 0xfb7185,
            onExpire: (rx, ry) => {
              const burstY = Phaser.Math.Clamp(ry, 85, 290);
              this.spawnHuohuaFireworkBlast(ctx, rx, burstY, Phaser.Math.FloatBetween(0.95, 1.35));
              this.spawnConfettiBurst(ctx, rx, burstY, 6);
            },
          });
        });
      }
    });

    // Beat 3 (1640ms): 拍手砸地架勢 F2 ＋ 正上方砸下巨型兔頭驚喜舞台燈盒
    ctx.scene.time.delayedCall(1640, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setHeroStaticFrame('ult', 2);
      ctx.soundMgr.playClap(4);
      this.spawnGlitchEffect(ctx);
    });

    ctx.scene.time.delayedCall(1800, () => {
      if (!ctx.scene.scene.isActive()) return;
      this.spawnGiantGiftBoxExplosion(ctx, getEnemyTargetX());
    });

    // Climax detonation + 啟動 10 秒【狂歡結界】
    ctx.scene.time.delayedCall(2120, () => {
      if (!ctx.scene.scene.isActive()) return;
      const tx = getEnemyTargetX();
      ctx.soundMgr.playPopper();
      ctx.soundMgr.playBreak();
      ctx.soundMgr.playFireworkCrackle();
      ctx.scene.cameras.main.flash(260, 255, 190, 200);
      ctx.scene.cameras.main.shake(340, 0.022);
      ctx.cameraZoomPunch(1.14, 160);
      ctx.spawnGroundDust(tx, ctx.groundY, 12, 115);
      this.spawnConfettiBurst(ctx, tx, ctx.groundY - 75, 48);

      for (let k = 0; k < 7; k++) {
        ctx.scene.time.delayedCall(k * 45, () => {
          if (!ctx.scene.scene.isActive()) return;
          const bx = tx + Phaser.Math.Between(-210, 210);
          const by = ctx.groundY - Phaser.Math.Between(45, 250);
          this.spawnHuohuaFireworkBlast(ctx, bx, by, Phaser.Math.FloatBetween(1.1, 1.55));
        });
      }

      const elationMult = 1 + consumedPunchline * 0.035;
      ctx.checkAoeHitAt(
        tx,
        ctx.groundY - 60,
        460,
        250,
        Math.round(155 * elationMult),
        54,
        ctx.facing * 260,
        -320,
        130
      );

      // 啟動 7 秒【狂歡結界】：地板持續冒小型煙火燙傷＋普攻強制轉為聚光燈火焰光束！
      this.carnivalFieldUntil = ctx.scene.time.now + 7000;
      this.carnivalFireworkCd = 420;
      ctx.emitBanner(`🎪 狂歡結界展開 (7s)！消耗 ${consumedPunchline} 笑點爆發 · 普攻全強化！`);
    });

    // Beat 4 (2340ms): V-sign curtain call on ground stage
    ctx.scene.time.delayedCall(2340, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setHeroStaticFrame('ult', 3);
      this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 40, 18);
    });

    ctx.scene.time.delayedCall(2640, () => {
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
    });
    void now;
  }

  public onIntro(ctx: CharacterContext, _now: number): void {
    ctx.autoFaceNearestEnemy();
    ctx.playHeroAnim('skill1', 0);
    ctx.soundMgr.playLikeDing();
    ctx.soundMgr.playPopper();
    ctx.emitBanner('變奏・流量變現！');
    this.spawnClapWaveVfx(ctx, ctx.playerX + ctx.facing * 72, ctx.playerCenterY, 1.3);
    this.spawnHuohuaFireworkBlast(ctx, ctx.playerX + ctx.facing * 78, ctx.playerCenterY - 12, 1.05);
    this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 24, 16);
    ctx.checkMeleeHit(210, 56, 20, ctx.facing * 150, -220, 60, (enemy) => {
      enemy.applyBlocked(2200);
      this.spawnBlockedBubble(ctx, enemy.sprite.x, enemy.sprite.y - 78);
    });
    this.punchline = Math.min(20, this.punchline + 2);
    this.bangerShotsLeft = Math.min(6, this.bangerShotsLeft + 1);
    ctx.addEnergy(10);
  }

  public onOutro(ctx: CharacterContext, _now: number): void {
    ctx.soundMgr.playLikeDing();
    this.spawnSpotlightExitRing(ctx, ctx.playerX, ctx.groundY - 6);
    ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0xfb7185);
    this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 20, 14);
    ctx.setOutroBuff(1.22, 8000, '✦ 下播通知：暴傷＋穿透 +22%');
  }

  public buildHudSlice(ctx: CharacterContext, now: number): CharacterHudSlice {
    const themeColor = hexToNumber(ctx.config.hud.themeColor);
    const accentColor = hexToNumber(ctx.config.hud.accentColor);
    const s1RemainMs = Math.max(0, ctx.s1ReadyAt - now);
    const s2RemainMs = Math.max(0, ctx.s2ReadyAt - now);
    const inCarnival = now < this.carnivalFieldUntil;
    const carnivalRemainSec = Math.max(0, (this.carnivalFieldUntil - now) / 1000);
    const hasShield = now < this.dizzyShieldUntil;
    const hasSpotlight = inCarnival || this.bangerShotsLeft > 0;
    const s2Ready = s2RemainMs <= 0;

    let statusVisible = false;
    let statusText = '';
    if (this.freeSkillsLeft > 0) {
      statusVisible = true;
      statusText = `👑 紅紅火火：下 ${this.freeSkillsLeft} 次技能免資源短CD！`;
    } else if (hasShield) {
      statusVisible = true;
      statusText = `🌀 恍恍惚惚護盾 ${Math.max(0, (this.dizzyShieldUntil - now) / 1000).toFixed(1)}s · 減傷霸體`;
    } else if (this.bangerShotsLeft > 0 && !inCarnival) {
      statusVisible = true;
      statusText = `✦ 好活當賞：聚光火焰光束 ×${this.bangerShotsLeft}`;
    }

    return {
      themeColor,
      accentColor,
      ultReadyText: `${ctx.config.hud.ultTitle} READY! (O)`,
      resourceGaugeStyle: 'standard',
      specialBarStyle: 'standard',
      primaryGauge: {
        label: '笑點',
        value: this.punchline,
        max: 20,
        color: 0xfb7185,
        strokeColor: 0xfef08a,
        displayText: `笑點 ${this.punchline}/20 (+${Math.round(this.punchline * 1.75)}%傷)`,
      },
      secondaryGauge: {
        label: '爆點',
        value: this.sparkPoint,
        max: 4,
        color: 0xfacc15,
        strokeColor: 0x5eead4,
        displayText:
          this.freeSkillsLeft > 0
            ? `紅紅火火 ×${this.freeSkillsLeft}`
            : `聚光彈 ${this.bangerShotsLeft}/6`,
      },
      specialBar: {
        visible: inCarnival,
        value: Math.round(carnivalRemainSec * 10),
        max: 70,
        color: 0xfb7185,
        strokeColor: 0xfef08a,
        displayText: `🎪 狂歡結界 ${carnivalRemainSec.toFixed(1)}s  |  地板煙火＋普攻全聚光雷射！`,
      },
      statusBadge: {
        visible: statusVisible,
        text: statusText,
        color: '#fde047',
        backgroundColor: '#3b0724',
      },
      livestreamUi: {
        active: inCarnival || this.activeCameraTraps.length > 0,
        stacks: this.punchline,
        maxStacks: 20,
        popularity: 1200 + this.punchline * 520,
      },
      buttons: {
        attackLabel: hasSpotlight ? '聚光' : ctx.config.hud.attackLabel,
        attackIcon: 'hh_basic',
        attackHighlight: hasSpotlight,
        attackGlowColor: inCarnival ? 0xfacc15 : 0xfb7185,
        dashLabel: ctx.config.hud.dashLabel,
        dashIcon: 'hh_dash',
        jumpLabel: ctx.config.hud.jumpLabel,
        jumpIcon: 'hh_jump',
        skill1Label: this.freeSkillsLeft > 0 ? '免資源' : '設陷',
        skill1SubText:
          s1RemainMs > 0
            ? `${(s1RemainMs / 1000).toFixed(1)}s`
            : this.freeSkillsLeft > 0
              ? `免×${this.freeSkillsLeft}`
              : '長按轉盤',
        skill1Highlight: this.freeSkillsLeft > 0 && s1RemainMs <= 0,
        skill1Icon: 'hh_skill1_live',
        skill1GlowColor: this.freeSkillsLeft > 0 ? 0xfacc15 : 0xfb7185,
        skill2Label: ctx.config.hud.skill2Label,
        skill2SubText:
          s2RemainMs > 0
            ? `${(s2RemainMs / 1000).toFixed(1)}s`
            : this.freeSkillsLeft > 0
              ? '免費!'
              : this.punchline >= 10
                ? '加碼!'
                : '',
        skill2Highlight: s2RemainMs <= 0 && (this.freeSkillsLeft > 0 || this.punchline >= 10),
        skill2Ready: s2Ready,
        skill2Icon: 'hh_skill2_overload',
        skill2GlowColor: 0xfacc15,
        ultLabel: ctx.config.hud.ultLabel,
        ultIcon: 'hh_ult_giftbox',
        ultGlowColor: 0xfb7185,
      },
    };
  }

  // ==================== Private Huohua Prop-Combat Helpers ====================

  /** 常態地面 4 段道具組《啞火了嗎》（完全去刀光：拍手掌波 → 旋轉撲克 → 拋物線笑臉禮盒 → 彈簧禮盒砸地） */
  private performGroundPropCombo(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);

    if (now > this.attackComboWindowUntil) {
      this.attackComboStep = 0;
    }
    this.attackComboStep = (this.attackComboStep % 4) + 1;
    this.attackComboWindowUntil = now + 950;

    const step = this.attackComboStep;
    const animKey = `atk${step}` as HeroAnimKey;

    if (step === 1) {
      ctx.playerBody.setVelocityX(ctx.facing * 35);
    } else if (step === 2) {
      ctx.playerBody.setVelocityX(ctx.facing * 20);
    } else if (step === 3) {
      ctx.playerBody.setVelocityX(-ctx.facing * 45);
    } else {
      ctx.playerBody.setVelocity(ctx.facing * 40, -120);
    }

    ctx.playHeroAnim(
      ctx.hasHeroAnim(animKey) ? animKey : 'attack',
      0,
      {
        1: () => {
          if (step === 1) {
            ctx.soundMgr.playClap(1);
          } else if (step === 2) {
            ctx.soundMgr.playCardThrow();
          } else if (step === 3) {
            ctx.soundMgr.playPopper();
          } else {
            ctx.soundMgr.playPopper();
            ctx.soundMgr.playFireworkCrackle();
          }
        },
        2: () => {
          if (step === 1) {
            this.spawnClapWaveVfx(ctx, ctx.playerX + ctx.facing * 74, ctx.playerCenterY - 6, 1.08);
            ctx.spawnRingVfx(ctx.playerX + ctx.facing * 64, ctx.playerCenterY - 4, 0xfb7185);
            if (ctx.checkMeleeHit(185, 34, 11, ctx.facing * 175, -30, 46)) {
              this.punchline = Math.min(20, this.punchline + 1);
            }
          } else if (step === 2) {
            const target = ctx.getPrimaryTarget(520);
            const aimAir = target !== null && target.sprite.y < ctx.playerCenterY - 65;
            const spawnX = ctx.playerX + ctx.facing * 42;
            const spawnY = ctx.playerCenterY - 12;
            const baseAngle = aimAir
              ? Math.atan2(target.sprite.y - spawnY, target.sprite.x - spawnX)
              : ctx.facing >= 0
                ? 0
                : Math.PI;
            for (const offsetRad of [-0.09, 0.09]) {
              const ang = baseAngle + offsetRad;
              ctx.spawnProjectile({
                textureKey: 'vfx_huohua_poker_card',
                x: spawnX,
                y: spawnY,
                vx: aimAir ? Math.cos(ang) * 780 : ctx.facing * 760,
                vy: aimAir ? Math.sin(ang) * 780 : offsetRad < 0 ? -20 : 25,
                behavior: 'boomerang',
                damage: 22,
                toughnessDamage: 6,
                hitstopMs: 20,
                scale: 0.28,
                spinDegPerSec: 1080,
                returnDelayMs: 400,
                returnSpeed: 820,
                hitRadius: 72,
                lifeMs: 1650,
                knockbackX: 55,
                knockbackY: aimAir ? 260 : -35,
                hitRingColor: 0xfb7185,
                onHit: (hx, hy) => {
                  this.punchline = Math.min(20, this.punchline + 1);
                  this.spawnConfettiBurst(ctx, hx, hy, 6);
                },
              });
            }
          } else if (step === 3) {
            ctx.spawnProjectile({
              textureKey: 'vfx_huohua_gift_box',
              x: ctx.playerX + ctx.facing * 38,
              y: ctx.playerCenterY - 26,
              vx: ctx.facing * 360,
              vy: -440,
              behavior: 'parabolic_bounce',
              gravityY: 1450,
              spinDegPerSec: 540,
              bouncesLeft: 2,
              bounceDamping: 0.62,
              explodeOnHit: false,
              destroyOnHit: false,
              damage: 26,
              toughnessDamage: 8,
              hitstopMs: 25,
              scale: 0.14,
              hitRadius: 68,
              lifeMs: 1850,
              knockbackX: 70,
              knockbackY: -80,
              hitRingColor: 0xfacc15,
              onHit: (hx, hy) => {
                this.punchline = Math.min(20, this.punchline + 1);
                this.spawnConfettiBurst(ctx, hx, hy, 5);
              },
              onBounce: (bx, by) => this.detonateGiftBombPulse(ctx, bx, by, 0.8),
              onExpire: (ex, ey) => this.detonateGiftBombPulse(ctx, ex, ey, 0.95),
            });
          } else {
            this.spawnClapWaveVfx(ctx, ctx.playerX + ctx.facing * 68, ctx.groundY - 40, 1.3);
            this.spawnHuohuaFireworkBlast(ctx, ctx.playerX + ctx.facing * 64, ctx.groundY - 46, 1.2);
            this.spawnConfettiBurst(ctx, ctx.playerX + ctx.facing * 56, ctx.playerCenterY - 10, 18);
            if (ctx.checkMeleeHit(220, 58, 22, ctx.facing * 180, -240, 86)) {
              this.punchline = Math.min(20, this.punchline + 2);
            }

            const speedsX = [190, 310, 430];
            const speedsY = [-360, -450, -390];
            speedsX.forEach((sx, idx) => {
              ctx.spawnProjectile({
                textureKey: 'vfx_huohua_projectile',
                x: ctx.playerX + ctx.facing * 40,
                y: ctx.groundY - 38,
                vx: ctx.facing * sx,
                vy: speedsY[idx],
                behavior: 'parabolic_bounce',
                gravityY: 1350,
                bouncesLeft: 1,
                bounceDamping: 0.52,
                explodeOnHit: true,
                damage: 16,
                toughnessDamage: 5,
                hitstopMs: 15,
                scale: 0.2,
                hitRadius: 62,
                lifeMs: 1200,
                onExpire: (ex, ey) => {
                  this.spawnHuohuaFireworkBlast(ctx, ex, ey - 10, 0.72);
                  this.spawnConfettiBurst(ctx, ex, ey - 14, 5);
                  ctx.checkAoeHitAt(ex, ey - 20, 125, 115, 16, 5, ctx.facing * 50, -70, 15);
                },
              });
            });
          }
        },
        3: () => {
          ctx.setAttackCancelable(true);
        },
      },
      () => {
        ctx.setAttacking(false);
      }
    );
  }

  /** 空中單發爽快砸地：《流量下墜》 */
  private performAirDiveSlam(ctx: CharacterContext, dmg: number, tough: number): void {
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.setLowGravityUntil(0);
    this.pendingAirSlam = true;
    this.pendingAirSlamDmg = dmg;
    this.pendingAirSlamTough = tough;

    ctx.soundMgr.playClap(3);
    this.spawnClapWaveVfx(ctx, ctx.playerX + ctx.facing * 58, ctx.playerCenterY - 12, 1.12);
    this.spawnConfettiBurst(ctx, ctx.playerX + ctx.facing * 42, ctx.playerCenterY - 10, 10);
    const airHit = ctx.checkAoeHitAt(
      ctx.playerX + ctx.facing * 64,
      ctx.playerCenterY - 18,
      180,
      140,
      Math.round(dmg * 0.72),
      Math.round(tough * 0.85),
      ctx.facing * 95,
      420,
      48
    );
    if (airHit) {
      this.punchline = Math.min(20, this.punchline + 1);
    }

    ctx.playerBody.setVelocity(ctx.facing * 110, 760);

    ctx.playHeroAnim(
      ctx.hasHeroAnim('atk4') ? 'atk4' : 'attack',
      0,
      undefined,
      () => {
        ctx.setAttacking(false);
        if (this.pendingAirSlam && (ctx.playerBody.blocked.down || ctx.playerBody.touching.down)) {
          this.pendingAirSlam = false;
          this.executeAirSlamImpact(ctx);
        }
      }
    );
  }

  private executeAirSlamImpact(ctx: CharacterContext): void {
    ctx.soundMgr.playPopper();
    ctx.soundMgr.playFireworkCrackle();
    ctx.scene.cameras.main.shake(120, 0.008);
    this.spawnClapWaveVfx(ctx, ctx.playerX + ctx.facing * 40, ctx.groundY - 34, 1.32);
    this.spawnHuohuaFireworkBlast(ctx, ctx.playerX + ctx.facing * 35, ctx.groundY - 48, 1.15);
    this.spawnConfettiBurst(ctx, ctx.playerX, ctx.groundY - 24, 16);
    ctx.spawnGroundDust(ctx.playerX, ctx.groundY, 8, 72);

    const hit = ctx.checkAoeHitAt(
      ctx.playerX + ctx.facing * 20,
      ctx.groundY - 40,
      210,
      150,
      this.pendingAirSlamDmg,
      this.pendingAirSlamTough,
      ctx.facing * 180,
      -150,
      58
    );
    if (hit) {
      this.punchline = Math.min(20, this.punchline + 1);
    }
  }

  /**
   * 強化普攻（持有【好活當賞】聚光彈或身處 10s【狂歡結界】時）：
   * 遠程「聚光燈火焰光束」— 直線高熱紅金光束貫穿前方 480px，並伴隨中段與末端兩側爆炸！
   */
  private performSpotlightLaserAttack(
    ctx: CharacterContext,
    _now: number,
    inCarnival: boolean
  ): void {
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.playerBody.setVelocityX(-ctx.facing * 55);

    const dir = ctx.facing;
    const dmgMult = this.getPunchlineDmgMult();
    const vfxScale = this.getPunchlineVfxScale();
    const beamLen = Math.round(470 * Math.min(1.22, vfxScale));

    this.currentSwingMode = 'beam';
    ctx.playHeroAnim(
      'atk4',
      0,
      {
        1: () => {
          ctx.soundMgr.playPopper();
          const chargeX = ctx.playerX + dir * 40;
          const chargeY = ctx.playerCenterY - 6;
          const lensG = ctx.scene.add.graphics({ x: chargeX, y: chargeY }).setDepth(18.1);
          lensG.lineStyle(2.6, 0xfacc15, 0.95);
          lensG.strokeCircle(0, 0, 26);
          lensG.lineStyle(1.8, 0xfb7185, 0.9);
          lensG.lineBetween(-32, 0, 32, 0);
          lensG.lineBetween(0, -24, 0, 24);
          lensG.setScale(1.25);
          ctx.scene.tweens.add({
            targets: lensG,
            scale: 0.25,
            alpha: 0.2,
            duration: 70,
            ease: 'Quad.easeIn',
            onComplete: () => lensG.destroy(),
          });
          this.spawnConfettiBurst(ctx, ctx.playerX + dir * 24, ctx.playerCenterY - 18, 8);
        },
        2: () => {
          ctx.soundMgr.playFireworkCrackle();
          ctx.scene.cameras.main.shake(115, 0.009);
          const startX = ctx.playerX + dir * 44;
          const beamY = ctx.playerCenterY - 6;
          const endX = Phaser.Math.Clamp(startX + dir * beamLen, 60, 2340);

          const gOuter = ctx.scene.add.graphics({ x: 0, y: beamY }).setDepth(18).setBlendMode(Phaser.BlendModes.NORMAL);
          const gCore = ctx.scene.add.graphics({ x: 0, y: beamY }).setDepth(18.2).setBlendMode(Phaser.BlendModes.ADD);
          const halfH = Math.round(21 * vfxScale);
          const minX = Math.min(startX, endX);
          const width = Math.max(40, Math.abs(endX - startX));

          gOuter.fillStyle(0xe11d48, 0.84);
          gOuter.fillRoundedRect(minX, -halfH, width, halfH * 2, halfH);
          gOuter.fillStyle(0xf59e0b, 0.94);
          gOuter.fillRoundedRect(minX, -halfH * 0.56, width, halfH * 1.12, halfH * 0.56);

          gOuter.lineStyle(3.2, 0xfef08a, 0.96);
          gOuter.strokeEllipse(startX + dir * 6, 0, 18, halfH * 2.5);
          gOuter.lineStyle(2.2, 0xfb7185, 0.9);
          gOuter.strokeEllipse(startX + dir * 26, 0, 14, halfH * 1.9);

          gCore.fillStyle(0xfffbeb, 0.96);
          gCore.fillRoundedRect(minX, -5, width, 10, 5);

          gCore.lineStyle(2.4, 0xfef08a, 0.92);
          gCore.beginPath();
          const waveSteps = 22;
          for (let s = 0; s <= waveSteps; s++) {
            const u = s / waveSteps;
            const wx = startX + dir * width * u;
            const wy = Math.sin(u * Math.PI * 5.5) * (halfH * 0.78);
            if (s === 0) gCore.moveTo(wx, wy);
            else gCore.lineTo(wx, wy);
          }
          gCore.strokePath();

          ctx.scene.tweens.add({
            targets: [gOuter, gCore],
            scaleY: 0.25,
            alpha: 0,
            duration: 225,
            ease: 'Cubic.easeOut',
            onComplete: () => {
              gOuter.destroy();
              gCore.destroy();
            },
          });

          // 直線光束貫穿傷害
          const midX = (startX + endX) * 0.5;
          const hit = ctx.checkAoeHitAt(
            midX,
            beamY,
            width * 0.52,
            76,
            Math.round((inCarnival ? 38 : 34) * dmgMult),
            14,
            dir * 130,
            -95,
            40
          );
          if (hit) {
            this.punchline = Math.min(20, this.punchline + 1);
          }

          // 光束中段＆末端兩側小範圍火焰爆炸（清雜兵極爽）
          const midBlastX = startX + dir * Math.round(width * 0.48);
          const endBlastX = endX;
          for (const [idx, bx] of [midBlastX, endBlastX].entries()) {
            ctx.scene.time.delayedCall(idx * 55, () => {
              if (!ctx.scene.scene.isActive()) return;
              this.spawnHuohuaFireworkBlast(ctx, bx, beamY + (idx === 0 ? -10 : 8), 0.88 * vfxScale);
              this.spawnConfettiBurst(ctx, bx, beamY, 8);
              ctx.checkAoeHitAt(
                bx,
                beamY,
                Math.round(108 * Math.min(1.22, vfxScale)),
                100,
                Math.round(16 * dmgMult),
                6,
                dir * 80,
                -70,
                14
              );
            });
          }
        },
        3: () => {
          ctx.setAttackCancelable(true);
        },
      },
      () => {
        this.currentSwingMode = 'none';
        ctx.playerBody.setVelocityX(0);
        ctx.setAttacking(false);
      }
    );
    this.currentSwingMode = 'none';
  }

  private updateHoldRoulettePreview(ctx: CharacterContext, now: number): void {
    const progress = ctx.inputManager.getSkill1HoldProgress();
    if (progress <= 0) {
      this.destroyHoldRoulettePreview();
      return;
    }

    const hx = ctx.playerX;
    const hy = ctx.playerCenterY - 102;
    const onCd = now < this.rouletteReadyAt;

    if (!this.holdRouletteContainer || !this.holdRouletteContainer.scene) {
      this.holdRouletteContainer = ctx.scene.add.container(hx, hy).setDepth(26);
      this.holdRouletteGfx = ctx.scene.add.graphics();
      this.holdRouletteTitle = ctx.scene.add
        .text(0, -25, '🎰 歡愉轉盤蓄力中...', {
          fontFamily: FONT_UI,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#fef08a',
          stroke: '#090d16',
          strokeThickness: 3,
        })
        .setOrigin(0.5);
      this.holdRouletteLeftSlot = ctx.scene.add
        .text(-54, 3, '🔥紅紅火火', {
          fontFamily: FONT_UI,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#fef08a',
          stroke: '#090d16',
          strokeThickness: 3,
        })
        .setOrigin(0.5);
      this.holdRouletteRightSlot = ctx.scene.add
        .text(54, 3, '🌀恍恍惚惚', {
          fontFamily: FONT_UI,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#7dd3fc',
          stroke: '#090d16',
          strokeThickness: 3,
        })
        .setOrigin(0.5);

      this.holdRouletteContainer.add([
        this.holdRouletteGfx,
        this.holdRouletteTitle,
        this.holdRouletteLeftSlot,
        this.holdRouletteRightSlot,
      ]);
    }

    this.holdRouletteContainer.setPosition(hx, hy);
    const g = this.holdRouletteGfx!;
    g.clear();

    g.fillStyle(0x16071c, 0.92);
    g.fillRoundedRect(-110, -16, 220, 38, 10);
    g.lineStyle(2, onCd ? 0x64748b : 0xfb7185, 0.95);
    g.strokeRoundedRect(-110, -16, 220, 38, 10);

    if (onCd) {
      const rem = ((this.rouletteReadyAt - now) / 1000).toFixed(1);
      this.holdRouletteTitle!.setText(`⏳ 轉盤冷卻中 (${rem}s)`).setColor('#cbd5e1');
      this.holdRouletteLeftSlot!.setAlpha(0.38);
      this.holdRouletteRightSlot!.setAlpha(0.38);
      return;
    }

    this.holdRouletteTitle!
      .setText(`🎰 轉盤抽獎蓄力 ${Math.round(progress * 100)}%`)
      .setColor('#fef08a');

    const highlightLeft = Math.floor(now / 55) % 2 === 0;
    g.fillStyle(highlightLeft ? 0xd97706 : 0x0284c7, 0.85);
    g.fillRoundedRect(highlightLeft ? -105 : 3, -12, 102, 30, 7);
    g.lineStyle(1.8, 0xfef08a, 0.98);
    g.strokeRoundedRect(highlightLeft ? -105 : 3, -12, 102, 30, 7);

    this.holdRouletteLeftSlot!.setAlpha(highlightLeft ? 1 : 0.48).setScale(highlightLeft ? 1.06 : 0.96);
    this.holdRouletteRightSlot!.setAlpha(!highlightLeft ? 1 : 0.48).setScale(!highlightLeft ? 1.06 : 0.96);

    g.fillStyle(0x090d16, 0.9);
    g.fillRoundedRect(-96, 25, 192, 6, 3);
    g.fillStyle(0xfacc15, 1);
    g.fillRoundedRect(-96, 25, Math.max(8, 192 * progress), 6, 3);
  }

  private destroyHoldRoulettePreview(): void {
    if (this.holdRouletteContainer) {
      if (this.holdRouletteContainer.scene) {
        this.holdRouletteContainer.destroy(true);
      }
      this.holdRouletteContainer = null;
      this.holdRouletteGfx = null;
      this.holdRouletteTitle = null;
      this.holdRouletteLeftSlot = null;
      this.holdRouletteRightSlot = null;
    }
  }

  private spawnOverheadRouletteShowdown(
    ctx: CharacterContext,
    winner: 'redhot' | 'dizzy',
    onLocked: () => void
  ): void {
    const box = ctx.scene.add
      .container(ctx.playerX, ctx.playerCenterY - 104)
      .setDepth(27);
    const g = ctx.scene.add.graphics();
    const header = ctx.scene.add
      .text(0, -26, '🎰 LUCKY ROULETTE · 開獎！', {
        fontFamily: FONT_DISPLAY,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#090d16',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    const leftTxt = ctx.scene.add
      .text(-56, 2, '🔥 紅紅火火', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#090d16',
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);
    const rightTxt = ctx.scene.add
      .text(56, 2, '🌀 恍恍惚惚', {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#bae6fd',
        stroke: '#090d16',
        strokeThickness: 3.5,
      })
      .setOrigin(0.5);
    const subDesc = ctx.scene.add
      .text(0, 29, '', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#be123c',
        padding: { x: 8, y: 2 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    box.add([g, header, leftTxt, rightTxt, subDesc]);

    const drawSlotState = (activeSide: 'left' | 'right', locked: boolean) => {
      if (!g.scene) return;
      g.clear();
      g.fillStyle(0x14061b, 0.95);
      g.fillRoundedRect(-116, -17, 232, 40, 11);
      g.lineStyle(locked ? 2.8 : 2, locked ? 0xfef08a : 0xfb7185, 1);
      g.strokeRoundedRect(-116, -17, 232, 40, 11);

      const isL = activeSide === 'left';
      const fillCol = isL ? 0xd97706 : 0x0284c7;
      g.fillStyle(fillCol, locked ? 0.98 : 0.82);
      g.fillRoundedRect(isL ? -111 : 3, -13, 108, 32, 8);
      g.lineStyle(locked ? 2.5 : 1.6, 0xffffff, 0.96);
      g.strokeRoundedRect(isL ? -111 : 3, -13, 108, 32, 8);

      leftTxt.setAlpha(isL ? 1 : 0.32).setScale(isL && locked ? 1.12 : 1);
      rightTxt.setAlpha(!isL ? 1 : 0.32).setScale(!isL && locked ? 1.12 : 1);
    };

    const winSide: 'left' | 'right' = winner === 'redhot' ? 'left' : 'right';
    const oppSide: 'left' | 'right' = winSide === 'left' ? 'right' : 'left';
    const sequence: Array<{ at: number; side: 'left' | 'right'; lock: boolean }> = [
      { at: 0, side: oppSide, lock: false },
      { at: 55, side: winSide, lock: false },
      { at: 115, side: oppSide, lock: false },
      { at: 185, side: winSide, lock: true },
    ];

    for (const step of sequence) {
      ctx.scene.time.delayedCall(step.at, () => {
        if (!box.scene) return;
        box.setPosition(ctx.playerX, ctx.playerCenterY - 104);
        drawSlotState(step.side, step.lock);
        if (!step.lock) {
          ctx.soundMgr.playUiTap();
        } else {
          header.setText(winner === 'redhot' ? '✦ JACKPOT · 紅紅火火 ✦' : '✦ JACKPOT · 恍恍惚惚 ✦');
          subDesc
            .setText(
              winner === 'redhot'
                ? '下 2 次戰技免資源 & 0.65s 極速連發！'
                : '5s 減傷護盾霸體 ＋ 獲 2 發聚光光線炮！'
            )
            .setBackgroundColor(winner === 'redhot' ? '#b45309' : '#0369a1')
            .setVisible(true);
          ctx.scene.tweens.add({
            targets: box,
            scale: 1.08,
            yoyo: true,
            duration: 110,
            ease: 'Back.easeOut',
          });
          onLocked();
          ctx.scene.tweens.add({
            targets: box,
            y: box.y - 22,
            alpha: 0,
            delay: 980,
            duration: 280,
            ease: 'Cubic.easeIn',
            onComplete: () => {
              if (box.scene) box.destroy(true);
            },
          });
        }
      });
    }
  }

  /** 在前方留下 1.5s 後自爆的【全息直播鏡頭／幻影】 */
  private spawnCameraTrap(
    ctx: CharacterContext,
    x: number,
    groundY: number,
    facing: 1 | -1
  ): void {
    const s1Anim = ctx.scene.anims.get('huohua_skill1');
    const trapFrame = s1Anim?.frames?.[1]?.textureFrame ?? '33';
    const sprite = ctx.scene.add
      .sprite(x, groundY, 'hero_huohua', trapFrame)
      .setOrigin(0.5, ctx.feetOriginY)
      .setScale(ctx.baseScale * 0.96)
      .setFlipX(facing < 0)
      .setTint(0xfb7185)
      .setAlpha(0.76)
      .setDepth(11);

    const ringGfx = ctx.scene.add.graphics().setDepth(11.5);
    this.activeCameraTraps.push({
      x,
      y: groundY,
      remainingMs: 1500,
      totalMs: 1500,
      sprite,
      ringGfx,
      facing,
    });
  }

  private updateCameraTraps(ctx: CharacterContext, delta: number): void {
    if (this.activeCameraTraps.length === 0) return;
    for (let i = this.activeCameraTraps.length - 1; i >= 0; i--) {
      const trap = this.activeCameraTraps[i];
      trap.remainingMs -= delta;
      const progress = Phaser.Math.Clamp(1 - trap.remainingMs / trap.totalMs, 0, 1);

      if (trap.ringGfx.scene) {
        trap.ringGfx.clear();
        const r = 135 * (0.45 + 0.55 * progress);
        // 紅框取景倒數＋閃爍錄影點
        trap.ringGfx.lineStyle(2.4, progress > 0.72 ? 0xfacc15 : 0xfb7185, 0.85);
        trap.ringGfx.strokeEllipse(trap.x, trap.y - 6, r * 2, r * 0.56);
        const blink = Math.floor(trap.remainingMs / 140) % 2 === 0;
        if (blink) {
          trap.ringGfx.fillStyle(0xf43f5e, 0.95);
          trap.ringGfx.fillCircle(trap.x + 26, trap.y - 102, 5);
        }
      }
      if (trap.sprite.scene) {
        trap.sprite.setAlpha(0.55 + 0.3 * Math.sin(progress * Math.PI * 10));
      }

      if (trap.remainingMs <= 0) {
        if (trap.sprite.scene) trap.sprite.destroy();
        if (trap.ringGfx.scene) trap.ringGfx.destroy();
        this.activeCameraTraps.splice(i, 1);

        // 1.5s 自爆火傷爆發！
        const vfxScale = this.getPunchlineVfxScale();
        const dmgMult = this.getPunchlineDmgMult();
        ctx.soundMgr.playPopper();
        ctx.soundMgr.playFireworkCrackle();
        ctx.scene.cameras.main.shake(135, 0.009);
        this.spawnHuohuaFireworkBlast(ctx, trap.x, trap.y - 54, 1.32 * vfxScale);
        this.spawnConfettiBurst(ctx, trap.x, trap.y - 60, 18);
        ctx.spawnRingVfx(trap.x, trap.y - 34, 0xfacc15, 1.28 * vfxScale);

        const hit = ctx.checkAoeHitAt(
          trap.x,
          trap.y - 52,
          Math.round(175 * Math.min(1.22, vfxScale)),
          140,
          Math.round(72 * dmgMult),
          22,
          trap.facing * 150,
          -190,
          55
        );
        if (hit) {
          this.punchline = Math.min(20, this.punchline + 2);
          ctx.addEnergy(4);
        }
      }
    }
  }

  private cleanupCameraTraps(): void {
    for (const trap of this.activeCameraTraps) {
      if (trap.sprite.scene) trap.sprite.destroy();
      if (trap.ringGfx.scene) trap.ringGfx.destroy();
    }
    this.activeCameraTraps = [];
  }

  /** 必殺技後續 10 秒【狂歡結界】：地板持續冒出小型煙火燙傷敵人 */
  private updateCarnivalField(ctx: CharacterContext, now: number, delta: number): void {
    const active = now < this.carnivalFieldUntil;
    if (!active) {
      if (this.carnivalFloorGfx) {
        this.carnivalFloorGfx.destroy();
        this.carnivalFloorGfx = null;
      }
      return;
    }

    if (!this.carnivalFloorGfx || !this.carnivalFloorGfx.scene) {
      this.carnivalFloorGfx = ctx.scene.add
        .graphics()
        .setDepth(3.6)
        .setBlendMode(Phaser.BlendModes.ADD);
    }
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.01);
    const g = this.carnivalFloorGfx;
    g.clear();
    g.fillStyle(0xfb7185, 0.12 + pulse * 0.08);
    g.fillEllipse(ctx.playerX, ctx.groundY - 4, 720, 42);
    g.lineStyle(2.2, 0xfacc15, 0.45 + pulse * 0.35);
    g.strokeEllipse(ctx.playerX, ctx.groundY - 4, 720, 42);

    this.carnivalFireworkCd -= delta;
    if (this.carnivalFireworkCd <= 0) {
      this.carnivalFireworkCd = 760;
      const aliveEnemies = ctx.enemies.filter((e) => e.isAlive());
      const target = aliveEnemies.length > 0
        ? aliveEnemies[Phaser.Math.Between(0, aliveEnemies.length - 1)]
        : null;
      const fx = target
        ? Phaser.Math.Clamp(target.sprite.x + Phaser.Math.Between(-40, 40), 90, 2310)
        : Phaser.Math.Clamp(ctx.playerX + Phaser.Math.Between(-260, 260), 90, 2310);
      const fy = ctx.groundY - 38;
      const vfxScale = this.getPunchlineVfxScale();
      const dmgMult = this.getPunchlineDmgMult();

      ctx.soundMgr.playFireworkCrackle();
      this.spawnHuohuaFireworkBlast(ctx, fx, fy, 0.78 * vfxScale);
      this.spawnConfettiBurst(ctx, fx, fy - 10, 6);
      ctx.checkAoeHitAt(
        fx,
        ctx.groundY - 44,
        125,
        110,
        Math.round(30 * dmgMult),
        8,
        ctx.facing * 50,
        -80,
        14
      );
    }
  }

  /** 必殺技演出：全螢幕直播錄影紅框＋閃爍 ● REC */
  private spawnUltRecOverlay(ctx: CharacterContext, durationMs: number): void {
    const vp = getScreenSpaceViewport(ctx.scene);
    const g = ctx.scene.add.graphics().setScrollFactor(0).setDepth(28);
    const pad = 26;
    const corner = 44;
    const x0 = vp.left + pad;
    const x1 = vp.right - pad;
    const y0 = vp.top + pad;
    const y1 = vp.bottom - pad;
    g.lineStyle(4, 0xf43f5e, 0.92);
    // Top-left
    g.lineBetween(x0, y0, x0 + corner, y0);
    g.lineBetween(x0, y0, x0, y0 + corner);
    // Top-right
    g.lineBetween(x1, y0, x1 - corner, y0);
    g.lineBetween(x1, y0, x1, y0 + corner);
    // Bottom-left
    g.lineBetween(x0, y1, x0 + corner, y1);
    g.lineBetween(x0, y1, x0, y1 - corner);
    // Bottom-right
    g.lineBetween(x1, y1, x1 - corner, y1);
    g.lineBetween(x1, y1, x1, y1 - corner);

    const recTxt = ctx.scene.add
      .text(x1 - 14, y0 + 12, '● REC  LIVE 999K+', {
        fontFamily: FONT_DISPLAY,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#fb7185',
        stroke: '#1f0713',
        strokeThickness: 5,
      })
      .setOrigin(1, 0)
      .setScrollFactor(0)
      .setDepth(28);

    ctx.scene.tweens.add({
      targets: recTxt,
      alpha: 0.25,
      yoyo: true,
      repeat: 5,
      duration: 210,
    });
    ctx.scene.time.delayedCall(durationMs, () => {
      if (g.scene) g.destroy();
      if (recTxt.scene) recTxt.destroy();
    });
  }

  /** 必殺技演出：4 名不同動作幀／色偏的火花分身從畫面兩側衝向中央瘋狂丟煙火 */
  private spawnUltCloneBarrage(ctx: CharacterContext, targetX: number): void {
    const clones: Array<{ side: -1 | 1; frame: number; tint: number; delay: number }> = [
      { side: -1, frame: 13, tint: 0xfb7185, delay: 0 },
      { side: 1, frame: 25, tint: 0xfacc15, delay: 140 },
      { side: -1, frame: 29, tint: 0x38bdf8, delay: 280 },
      { side: 1, frame: 33, tint: 0xf43f5e, delay: 420 },
    ];
    for (const spec of clones) {
      ctx.scene.time.delayedCall(spec.delay, () => {
        if (!ctx.scene.scene.isActive()) return;
        const startX = Phaser.Math.Clamp(targetX + spec.side * 420, 70, 2330);
        const endX = Phaser.Math.Clamp(targetX + spec.side * 75, 90, 2310);
        const sp = ctx.scene.add
          .sprite(startX, ctx.groundY, 'hero_huohua', spec.frame)
          .setOrigin(0.5, ctx.feetOriginY)
          .setScale(ctx.baseScale * 0.96)
          .setFlipX(spec.side > 0)
          .setTint(spec.tint)
          .setAlpha(0.88)
          .setDepth(13);

        ctx.scene.tweens.add({
          targets: sp,
          x: endX,
          duration: 360,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            if (!ctx.scene.scene.isActive()) {
              if (sp.scene) sp.destroy();
              return;
            }
            ctx.soundMgr.playPopper();
            this.spawnHuohuaFireworkBlast(ctx, endX, ctx.groundY - 58, 1.05);
            this.spawnBouncingFirework(ctx, endX, ctx.groundY - 64, 24, 2);
            ctx.scene.tweens.add({
              targets: sp,
              alpha: 0,
              scaleX: ctx.baseScale * 1.12,
              scaleY: ctx.baseScale * 0.86,
              duration: 180,
              onComplete: () => {
                if (sp.scene) sp.destroy();
              },
            });
          },
        });
      });
    }
  }

  private detonateGiftBombPulse(ctx: CharacterContext, bx: number, by: number, blastScale: number): void {
    if (!ctx.scene.scene.isActive()) return;
    ctx.soundMgr.playFireworkCrackle();
    this.spawnHuohuaFireworkBlast(ctx, bx, by - 16, blastScale * this.getPunchlineVfxScale());
    this.spawnConfettiBurst(ctx, bx, by - 18, 7);
    const hit = ctx.checkAoeHitAt(
      bx,
      by - 24,
      145,
      130,
      Math.round(26 * this.getPunchlineDmgMult()),
      8,
      ctx.facing * 90,
      -110,
      25
    );
    if (hit) {
      this.punchline = Math.min(20, this.punchline + 1);
    }
  }

  private spawnClapWaveVfx(
    ctx: CharacterContext,
    x: number,
    y: number,
    scale = 1.0,
    angleDeg = 0
  ): void {
    ctx.spawnSpriteVfx('vfx_huohua_clap_wave', 'vfx_huohua_clap_wave_anim', x, y, {
      scale,
      flipX: ctx.facing < 0,
      angleDeg: ctx.facing * angleDeg,
      depth: 16,
      blendMode: Phaser.BlendModes.NORMAL,
    });
  }

  private spawnHuohuaFireworkBlast(
    ctx: CharacterContext,
    x: number,
    y: number,
    scaleMult = 1
  ): void {
    const jx = x + Phaser.Math.Between(-24, 24);
    const jy = y + Phaser.Math.Between(-24, 24);
    const s = Phaser.Math.FloatBetween(0.65, 1.15) * scaleMult;
    ctx.spawnSpriteVfx('vfx_huohua_firework_blast', 'vfx_huohua_firework_blast_anim', jx, jy, {
      scale: s,
      angleDeg: Phaser.Math.Between(-25, 25),
      depth: 17,
      blendMode: Phaser.BlendModes.NORMAL,
    });
  }

  private spawnBouncingFirework(
    ctx: CharacterContext,
    startX: number,
    startY: number,
    damage: number,
    breakDmg: number,
    overrideTarget: import('../entities/EnemyUnit').EnemyUnit | null = null
  ): void {
    const alive = ctx.enemies.filter((e) => e.isAlive());
    const picked =
      overrideTarget ?? (alive.length > 0 ? alive[Phaser.Math.Between(0, alive.length - 1)] : null);
    const tx = picked
      ? picked.sprite.x + Phaser.Math.Between(-50, 50)
      : ctx.playerX + ctx.facing * Phaser.Math.Between(140, 320);
    const ty = picked
      ? picked.sprite.y + Phaser.Math.Between(-12, 18)
      : ctx.groundY - Phaser.Math.Between(24, 72);

    const bomb = ctx.scene.add
      .image(startX, startY, 'vfx_huohua_projectile')
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setScale(0.22)
      .setDepth(17);

    const midX = (startX + tx) / 2;
    const peakY = Math.min(startY, ty) - Phaser.Math.Between(110, 210);
    const dur = Phaser.Math.Between(260, 380);

    ctx.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: dur,
      onUpdate: (tw) => {
        if (!bomb.active) return;
        const t = tw.getValue() ?? 0;
        const inv = 1 - t;
        const nx = inv * inv * startX + 2 * inv * t * midX + t * t * tx;
        const ny = inv * inv * startY + 2 * inv * t * peakY + t * t * ty;
        bomb.setRotation(Math.atan2(ny - bomb.y, nx - bomb.x));
        bomb.setPosition(nx, ny);
      },
      onComplete: () => {
        if (!bomb.active) return;
        bomb.destroy();
        if (!ctx.scene.scene.isActive()) return;
        ctx.spawnHitSpark(tx, ty, ctx.facing, false, this.getHitSparkColors());
        this.spawnHuohuaFireworkBlast(ctx, tx, ty, 0.85);
        this.spawnConfettiBurst(ctx, tx, ty, 5);
        ctx.checkAoeHitAt(
          tx,
          ty,
          135,
          115,
          damage,
          breakDmg,
          ctx.facing * 45,
          picked?.isAerial ? 300 : -75,
          15
        );
      },
    });
  }

  /** 大招 Beat 3：巨型黑白兔頭驚喜禮物箱 Bounce 砸地後撐爆散開 */
  private spawnGiantGiftBoxExplosion(ctx: CharacterContext, targetX: number): void {
    const box = ctx.scene.add
      .image(targetX, -40, 'vfx_huohua_gift_box')
      .setOrigin(0.5, 0.85)
      .setScale(0.56)
      .setBlendMode(Phaser.BlendModes.NORMAL)
      .setDepth(18);

    ctx.scene.tweens.add({
      targets: box,
      y: ctx.groundY + 12,
      duration: 280,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        if (!box.active) return;
        ctx.scene.tweens.add({
          targets: box,
          scaleX: 0.72,
          scaleY: 0.48,
          duration: 110,
          yoyo: true,
          ease: 'Cubic.easeOut',
          onComplete: () => {
            if (!box.active) return;
            ctx.scene.tweens.add({
              targets: box,
              scaleX: 0.96,
              scaleY: 0.96,
              alpha: 0,
              duration: 260,
              ease: 'Expo.easeOut',
              onComplete: () => box.destroy(),
            });
          },
        });
      },
    });
  }

  private spawnSpotlightExitRing(ctx: CharacterContext, x: number, y: number): void {
    const container = ctx.scene.add
      .container(x, y)
      .setDepth(8)
      .setScale(0.24, 0.065)
      .setAlpha(0.9);

    const ring = ctx.scene.add
      .image(0, 0, 'vfx_huohua_stream_ring')
      .setBlendMode(Phaser.BlendModes.NORMAL);
    container.add(ring);

    ctx.scene.tweens.add({
      targets: ring,
      angle: 140,
      duration: 750,
      ease: 'Linear',
    });

    ctx.scene.tweens.add({
      targets: container,
      scaleX: 0.88,
      scaleY: 0.24,
      duration: 220,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        ctx.scene.tweens.add({
          targets: container,
          alpha: 0,
          scaleX: 1.06,
          scaleY: 0.29,
          delay: 320,
          duration: 360,
          onComplete: () => container.destroy(),
        });
      },
    });
  }

  private spawnLivestreamDanmaku(ctx: CharacterContext): void {
    const msgs = [
      '好活當賞！！',
      '+999 讚！',
      '紅紅火火！！',
      '阿哈時刻降臨！',
      '火花大人看鏡頭～',
      '233333333',
      '百花齊放！勝者獨享！',
      '前方高能煙火預警！',
    ];
    const colors = ['#fef08a', '#fb7185', '#ffffff', '#facc15', '#fda4af'];
    const vpDm = getScreenSpaceViewport(ctx.scene);

    msgs.forEach((text, i) => {
      ctx.scene.time.delayedCall(i * 95, () => {
        if (!ctx.scene.scene.isActive()) return;
        const y = vpDm.top + 110 + (i % 4) * 58 + Phaser.Math.Between(-12, 12);
        const dm = ctx.scene.add
          .text(vpDm.right + 40, y, text, {
            fontFamily: FONT_UI,
            fontSize: `${Phaser.Math.Between(20, 28)}px`,
            fontStyle: 'bold',
            color: colors[i % colors.length],
            stroke: '#18181b',
            strokeThickness: 5,
          })
          .setScrollFactor(0)
          .setDepth(26)
          .setAlpha(0.92);

        ctx.scene.tweens.add({
          targets: dm,
          x: vpDm.left - 260,
          duration: Phaser.Math.Between(1100, 1500),
          ease: 'Linear',
          onComplete: () => dm.destroy(),
        });
      });
    });
  }

  private spawnConfettiBurst(ctx: CharacterContext, x: number, y: number, count = 16): void {
    const colors = [0xef4444, 0xfb7185, 0xfacc15, 0xffffff, 0x38bdf8];
    for (let i = 0; i < count; i++) {
      const c = ctx.scene.add
        .rectangle(
          x + Phaser.Math.Between(-24, 24),
          y + Phaser.Math.Between(-16, 16),
          Phaser.Math.Between(6, 11),
          Phaser.Math.Between(4, 7),
          colors[i % colors.length],
          0.95
        )
        .setDepth(24);
      const angle = Phaser.Math.FloatBetween(-Math.PI, 0);
      const dist = Phaser.Math.Between(65, 190);
      ctx.scene.tweens.add({
        targets: c,
        x: c.x + Math.cos(angle) * dist,
        y: c.y + Math.sin(angle) * dist + Phaser.Math.Between(40, 130),
        angle: Phaser.Math.Between(-360, 360),
        alpha: 0,
        duration: Phaser.Math.Between(520, 880),
        ease: 'Cubic.easeOut',
        onComplete: () => c.destroy(),
      });
    }
  }

  private spawnGlitchEffect(ctx: CharacterContext): void {
    const w = ctx.scene.scale.width;
    const h = ctx.scene.scale.height;
    const colors = [0xfb7185, 0xfacc15, 0x22d3ee, 0xef4444];
    for (let i = 0; i < 6; i++) {
      const bar = ctx.scene.add
        .rectangle(
          Phaser.Math.Between(0, w),
          Phaser.Math.Between(60, h - 60),
          Phaser.Math.Between(140, 420),
          Phaser.Math.Between(3, 10),
          colors[i % colors.length],
          0.65
        )
        .setScrollFactor(0)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(27);
      ctx.scene.tweens.add({
        targets: bar,
        x: bar.x + Phaser.Math.Between(-120, 120),
        alpha: 0,
        duration: Phaser.Math.Between(90, 180),
        onComplete: () => bar.destroy(),
      });
    }
  }

  private spawnPopTag(
    ctx: CharacterContext,
    x: number,
    y: number,
    text: string,
    color: string
  ): void {
    const tag = ctx.scene.add
      .text(x, y, text, {
        fontFamily: FONT_UI,
        fontSize: '16px',
        fontStyle: 'bold',
        color,
        stroke: '#18181b',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(28);
    ctx.scene.tweens.add({
      targets: tag,
      y: y - 48,
      alpha: 0,
      duration: 650,
      ease: 'Cubic.easeOut',
      onComplete: () => tag.destroy(),
    });
  }

  private spawnBlockedBubble(ctx: CharacterContext, x: number, y: number): void {
    const bubble = ctx.scene.add
      .text(x, y, '🚫 已拉黑', {
        fontFamily: FONT_UI,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#dc2626',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5)
      .setScale(0.6)
      .setDepth(24);
    ctx.scene.tweens.add({
      targets: bubble,
      y: y - 42,
      scale: 1.08,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        ctx.scene.tweens.add({
          targets: bubble,
          y: y - 62,
          alpha: 0,
          delay: 750,
          duration: 320,
          onComplete: () => bubble.destroy(),
        });
      },
    });
  }

  private spawnSignalOverloadBanner(ctx: CharacterContext): void {
    const vpSig = getScreenSpaceViewport(ctx.scene);
    const cx = vpSig.centerX;
    const cy = vpSig.top + vpSig.height * 0.28;
    const warn = ctx.scene.add
      .text(cx, cy, '⚡ SIGNAL OVERLOAD! 99999+ ⚡', {
        fontFamily: FONT_DISPLAY,
        fontSize: '26px',
        fontStyle: 'bold italic',
        color: '#fef08a',
        backgroundColor: '#be123c',
        stroke: '#000000',
        strokeThickness: 4,
        padding: { x: 18, y: 6 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(28)
      .setScale(1.35);

    ctx.scene.tweens.add({
      targets: warn,
      scale: 1,
      duration: 140,
      ease: 'Back.easeOut',
      onComplete: () => {
        ctx.scene.tweens.add({
          targets: warn,
          alpha: 0.25,
          yoyo: true,
          repeat: 3,
          duration: 95,
          onComplete: () => {
            ctx.scene.tweens.add({
              targets: warn,
              alpha: 0,
              scaleY: 0.1,
              duration: 180,
              onComplete: () => warn.destroy(),
            });
          },
        });
      },
    });
  }

  public fillTestResources(ctx: CharacterContext, _now: number): void {
    this.punchline = 20;
    this.sparkPoint = 4;
    this.bangerShotsLeft = 6;
    this.freeSkillsLeft = 3;
    ctx.soundMgr.playLikeDing();
    ctx.emitBanner('測試補滿：笑點 20/20 · 聚光彈 6 發 · 紅紅火火 ×3！');
  }
}
