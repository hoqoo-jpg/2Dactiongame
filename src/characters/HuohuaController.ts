import Phaser from 'phaser';
import { CharacterContext } from './CharacterContext';
import { CharacterController, SuperArmorConfig } from './CharacterController';
import { CharacterHudSlice, HeroAnimKey, hexToNumber } from './types';
import { FONT_DISPLAY, FONT_UI } from '../ui/fonts';

export class HuohuaController implements CharacterController {
  public readonly id = 'huohua' as const;

  private punchline = 0;
  private sparkPoint = 0;
  private livestreamActive = false;
  private nextAutoTrapAt = 0;
  private trapStacks = 0;
  private certifiedBanger = false;
  private trapAnimToggle = false;

  private attackComboStep = 0;
  private attackComboWindowUntil = 0;

  private pendingAirSlam = false;
  private pendingAirSlamDmg = 56;
  private pendingAirSlamTough = 20;

  public init(_ctx: CharacterContext): void {}

  public onEnterActive(ctx: CharacterContext, _now: number): void {
    ctx.soundMgr.setProfile(ctx.config.soundProfile);
    this.attackComboStep = 0;
    this.pendingAirSlam = false;
  }

  public onExitActive(_ctx: CharacterContext, _now: number): void {
    this.pendingAirSlam = false;
  }

  public update(_ctx: CharacterContext, _now: number, _delta: number, _onFloor: boolean): void {}

  public getGravityScale(ctx: CharacterContext, _now: number, onFloor: boolean): number {
    if (onFloor) return 1.0;
    return ctx.config.airPhysics.airGravityScale;
  }

  public getSuperArmorConfig(_now: number): SuperArmorConfig {
    return {
      active: this.livestreamActive,
      damageMultiplier: 0.6,
      flashColor: 0xfb7185,
    };
  }

  public getHitSparkColors(): { primary: number; secondary: number } {
    return { primary: 0xfacc15, secondary: 0xfb7185 };
  }

  public getDashTint(): number {
    return 0xfb7185;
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
    this.punchline = Math.min(20, this.punchline + 1);
    ctx.emitBanner('極限閃避・拉黑！按 拍手 反轉劇本');
  }

  public onSkill1HoldTick(ctx: CharacterContext, now: number): boolean {
    if (this.livestreamActive && now >= this.nextAutoTrapAt) {
      this.nextAutoTrapAt = now + 120;
      this.onSkill1(ctx, now, true);
      return true;
    }
    return false;
  }

  public onNormalAttack(ctx: CharacterContext, now: number, onFloor: boolean): void {
    if (this.livestreamActive) {
      this.performEnhancedAttack(ctx, now);
      return;
    }
    if (!onFloor) {
      this.performAirDiveSlam(ctx, 56, 20);
      return;
    }
    this.performGroundPropCombo(ctx, now);
  }

  /** 地面長按《彩帶禮炮》｜空中《流量下墜・重拍》（徹底移除清宵踏劍升空／墜劍） */
  public onHeavyAttack(ctx: CharacterContext, _now: number, onFloor: boolean): void {
    if (!onFloor) {
      this.performAirDiveSlam(ctx, 76, 28);
      return;
    }

    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    ctx.emitBanner('彩帶禮炮！');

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
          this.spawnClapWaveVfx(ctx, ctx.playerX + ctx.facing * 78, ctx.playerCenterY - 4, 1.35);
          this.spawnConfettiBurst(ctx, ctx.playerX + ctx.facing * 95, ctx.playerCenterY - 16, 32);
          for (const [idx, dist] of [95, 175, 245].entries()) {
            ctx.scene.time.delayedCall(idx * 45, () => {
              if (!ctx.scene.scene.isActive()) return;
              this.spawnHuohuaFireworkBlast(
                ctx,
                ctx.playerX + ctx.facing * dist,
                ctx.groundY - 56 - idx * 14,
                0.85 + idx * 0.1
              );
            });
          }
          const hit = ctx.checkMeleeHit(265, 68, 24, ctx.facing * 280, -120, 70);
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

    ctx.soundMgr.playLikeDing();
    ctx.emitBanner('反轉劇本・替身禮盒！');
    ctx.playHeroAnim(ctx.hasHeroAnim('dash') ? 'dash' : 'attack', 0);

    // Leap backward safely while leaving decoy gift box
    ctx.playerBody.setVelocity(-ctx.facing * 420, -120);
    ctx.spawnGhostAfterimage(this.getDashTint());

    const decoy = ctx.scene.add
      .image(dropX, dropY, 'vfx_huohua_gift_box')
      .setOrigin(0.5, 0.85)
      .setScale(0.24)
      .setBlendMode(Phaser.BlendModes.ADD)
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
      this.spawnHuohuaFireworkBlast(ctx, dropX, ctx.groundY - 58, 1.45);
      this.spawnConfettiBurst(ctx, dropX, ctx.groundY - 64, 22);
      ctx.spawnRingVfx(dropX, ctx.groundY - 40, 0xfb7185);
      this.spawnBlockedBubble(ctx, dropX, ctx.groundY - 96);

      const hit = ctx.checkAoeHitAt(
        dropX,
        ctx.groundY - 40,
        215,
        160,
        78,
        28,
        ctx.facing * 140,
        -180,
        75
      );
      if (hit) {
        this.punchline = Math.min(20, this.punchline + 2);
        this.sparkPoint = Math.min(4, this.sparkPoint + 1);
      }
    });

    ctx.scene.time.delayedCall(250, () => {
      ctx.setAttacking(false);
      ctx.setInvulnerable(false);
      ctx.playerBody.setVelocityX(0);
    });
  }

  /** S1：《尖叫！火星花連線中》＆《互動陷阱》 */
  public onSkill1(ctx: CharacterContext, now: number, _onFloor: boolean): void {
    const inStream = this.livestreamActive;
    if (!inStream && now < ctx.s1ReadyAt) return;
    this.nextAutoTrapAt = now + 120;
    ctx.autoFaceNearestEnemy();

    if (!this.livestreamActive) {
      this.livestreamActive = true;
      this.certifiedBanger = true;
      this.trapStacks = 1;
      this.trapAnimToggle = false;
      ctx.setAttacking(true);
      ctx.emitBanner('● LIVE 尖叫！火星花連線中！');

      ctx.playHeroAnim(
        'skill1',
        0,
        {
          1: () => {
            ctx.soundMgr.playLikeDing();
            ctx.soundMgr.playPopper();
            this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 36, 16);
          },
          2: () => {
            this.spawnClapWaveVfx(ctx, ctx.playerX + ctx.facing * 60, ctx.playerCenterY - 6, 1.25);
            this.spawnHuohuaFireworkBlast(ctx, ctx.playerX + ctx.facing * 75, ctx.playerCenterY - 12, 0.95);
            ctx.checkMeleeHit(220, 48, 18, ctx.facing * 140, -100, 50);
            this.punchline = Math.min(20, this.punchline + 2);
            this.triggerHuohuaTrapEffect(ctx);
          },
        },
        () => {
          ctx.setAttacking(false);
        }
      );
      return;
    }

    ctx.setAttacking(false);

    if (this.trapStacks >= 20) {
      ctx.emitBanner('互動滿 20 層！按 百花 結算爆發！');
      return;
    }
    if (this.sparkPoint > 0) {
      this.sparkPoint -= 1;
    } else if (ctx.consumeEnergy(12)) {
      // Consumed 12 energy cleanly
    } else {
      ctx.emitBanner('爆點 / 能量不足，按 百花 結算！');
      return;
    }

    this.trapStacks += 1;
    ctx.setHeroStaticFrame('skill1', this.trapAnimToggle ? 1 : 2);
    this.trapAnimToggle = !this.trapAnimToggle;
    ctx.soundMgr.playClap(2);
    this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 45, 8);
    this.triggerHuohuaTrapEffect(ctx);
  }

  /** S2：《訊號溢出：好戲返場！》 */
  public onSkill2(ctx: CharacterContext, now: number): void {
    if (this.punchline < 10 && now < ctx.s2ReadyAt) return;
    ctx.autoFaceNearestEnemy();
    if (this.punchline >= 10) {
      this.punchline -= 10;
    }
    ctx.setS2ReadyAt(now + ctx.s2CooldownMs);
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);

    ctx.emitBanner('訊號溢出：好戲返場！！');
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
          ctx.scene.cameras.main.shake(240, 0.015);
          this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 30, 24);
          ctx.checkMeleeHit(380, 65, 28, ctx.facing * 180, -240, 85);
          this.sparkPoint = Math.min(4, this.sparkPoint + 2);

          for (let i = 0; i < 20; i++) {
            ctx.scene.time.delayedCall(i * 38, () => {
              if (!ctx.scene.scene.isActive()) return;
              if (i % 3 === 0) ctx.soundMgr.playFireworkCrackle();
              if (i % 6 === 0) this.spawnGlitchEffect(ctx);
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
                22,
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

  /** ULT v4：《萬我狂歡，鏡頭不要停》— 純地面主持不浮空・由下往上沖天煙火・巨型兔頭驚喜盒撐爆・零符文與劍氣 */
  public onUltimate(ctx: CharacterContext, _now: number): void {
    ctx.autoFaceNearestEnemy(1400);
    ctx.consumeEnergy(ctx.maxEnergy);
    ctx.setDashing(false);
    ctx.setAttacking(true);
    ctx.setInvulnerable(true);
    ctx.setUltHoverUntil(0);
    this.punchline = Math.min(20, this.punchline + 2);
    this.sparkPoint = Math.min(4, this.sparkPoint + 2);

    // Stay grounded on the stage floor; drop cleanly if triggered mid-jump
    ctx.playerBody.setVelocityX(0);
    if (!(ctx.playerBody.blocked.down || ctx.playerBody.touching.down)) {
      ctx.playerBody.setVelocityY(Math.max(ctx.playerBody.velocity.y, 380));
    }

    // Beat 1 (0ms): Clean Cut-in (text on LEFT leaving Huohua's right-side face & V-sign 100% clear!)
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

    const leftSpot = ctx.scene.add
      .triangle(0, 0, 0, 0, 260, 780, -40, 780, 0xfb7185, 0.24)
      .setOrigin(0, 0)
      .setScrollFactor(0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(6);
    const rightSpot = ctx.scene.add
      .triangle(ctx.scene.scale.width, 0, 0, 0, 40, 780, -260, 780, 0xfacc15, 0.24)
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

    // Beat 2 (540ms): Physics resumes before Cut-in cross-fade (740-1120ms) -> real ground host F1
    ctx.scene.time.delayedCall(540, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.setHeroStaticFrame('ult', 1);
      this.spawnLivestreamDanmaku(ctx);
      this.spawnGlitchEffect(ctx);
      this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 60, 24);
    });

    // Beat 2b (620ms): 12 higher skyward firework rockets launching ONE BY ONE at irregular positions & delays!
    ctx.scene.time.delayedCall(620, () => {
      if (!ctx.scene.scene.isActive()) return;
      ctx.soundMgr.playLikeDing();
      const tx = getEnemyTargetX();
      const launchOffsets = [-340, 220, -145, 360, -260, 95, -80, 290, -310, 155, -205, 330];
      let rocketDelay = 0;

      for (let i = 0; i < launchOffsets.length; i++) {
        if (i > 0) {
          rocketDelay += Phaser.Math.Between(34, 82);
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

    // Beat 3 (1640ms): Clapper smash frame F2 + drop colossal Bunny Surprise Gift Box (Bounce.easeOut)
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

    // Climax detonation as Gift Box bursts open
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

      // Multi-heart firework cascade filling the stage (zero rune rings / sword needles!)
      for (let k = 0; k < 7; k++) {
        ctx.scene.time.delayedCall(k * 45, () => {
          if (!ctx.scene.scene.isActive()) return;
          const bx = tx + Phaser.Math.Between(-210, 210);
          const by = ctx.groundY - Phaser.Math.Between(45, 250);
          this.spawnHuohuaFireworkBlast(ctx, bx, by, Phaser.Math.FloatBetween(1.1, 1.55));
        });
      }

      const effectivePunchline = Math.min(10, this.punchline);
      const elationMult = 1 + effectivePunchline * 0.08;
      ctx.checkAoeHitAt(
        tx,
        ctx.groundY - 60,
        460,
        260,
        Math.round(175 * elationMult),
        58,
        ctx.facing * 260,
        -320,
        140
      );

      // 天賦《幕後花手》追加歡愉煙火追擊
      if (this.certifiedBanger) {
        for (let b = 0; b < 5; b++) {
          ctx.scene.time.delayedCall(b * 60, () => {
            if (!ctx.scene.scene.isActive()) return;
            const bx = tx + Phaser.Math.Between(-85, 85);
            const by = ctx.groundY - Phaser.Math.Between(35, 120);
            ctx.spawnHitSpark(bx, by, ctx.facing, true, this.getHitSparkColors());
            this.spawnHuohuaFireworkBlast(ctx, bx, by, 1.0);
            this.spawnConfettiBurst(ctx, bx, ctx.groundY - 70, 7);
            ctx.checkAoeHitAt(tx, ctx.groundY - 60, 460, 240, 18, 6, ctx.facing * 60, -80, 15);
          });
        }
      }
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
    ctx.checkMeleeHit(210, 68, 22, ctx.facing * 150, -220, 65, (enemy) => {
      enemy.applyBlocked(2200);
      this.spawnBlockedBubble(ctx, enemy.sprite.x, enemy.sprite.y - 78);
    });
    this.punchline = Math.min(20, this.punchline + 2);
    ctx.addEnergy(20);
  }

  public onOutro(ctx: CharacterContext, _now: number): void {
    this.livestreamActive = false;
    this.trapStacks = 0;
    ctx.soundMgr.playLikeDing();
    this.spawnSpotlightExitRing(ctx, ctx.playerX, ctx.groundY - 6);
    ctx.spawnRingVfx(ctx.playerX, ctx.playerCenterY, 0xfb7185);
    this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 20, 14);
    ctx.setOutroBuff(1.3, 8000, '✦ 下播通知：暴傷＋穿透 +30%');
  }

  public buildHudSlice(ctx: CharacterContext, now: number): CharacterHudSlice {
    const themeColor = hexToNumber(ctx.config.hud.themeColor);
    const accentColor = hexToNumber(ctx.config.hud.accentColor);
    const s1RemainMs = Math.max(0, ctx.s1ReadyAt - now);
    const s2RemainMs = Math.max(0, ctx.s2ReadyAt - now);
    const inStream = this.livestreamActive;
    const s2Ready = this.punchline >= 10 || s2RemainMs <= 0;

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
        displayText: `笑點 ${this.punchline}/20`,
      },
      secondaryGauge: {
        label: '爆點',
        value: this.sparkPoint,
        max: 4,
        color: 0xfacc15,
        strokeColor: 0x5eead4,
        displayText: `爆點 ${this.sparkPoint}/4`,
      },
      specialBar: {
        visible: inStream,
        value: this.trapStacks,
        max: 20,
        color: 0xfb7185,
        strokeColor: 0xfef08a,
        displayText: `火星花連線中  |  互動 ${this.trapStacks}/20  爆點 ${this.sparkPoint}  (按百花結算)`,
      },
      statusBadge: {
        visible: this.certifiedBanger,
        text: '✦ 好活當賞：百花齊放＆大招追加幕後花手煙火',
        color: '#fde047',
        backgroundColor: '#3b0724',
      },
      livestreamUi: {
        active: inStream,
        stacks: this.trapStacks,
        maxStacks: 20,
        popularity: 1200 + this.trapStacks * 460,
      },
      buttons: {
        attackLabel: inStream ? '百花' : ctx.config.hud.attackLabel,
        attackIcon: 'hh_basic',
        attackHighlight: inStream,
        attackGlowColor: 0xfb7185,
        dashLabel: ctx.config.hud.dashLabel,
        dashIcon: 'hh_dash',
        jumpLabel: ctx.config.hud.jumpLabel,
        jumpIcon: 'hh_jump',
        skill1Label: inStream ? '互動' : ctx.config.hud.skill1Label,
        skill1SubText: inStream
          ? `${this.trapStacks}/20`
          : s1RemainMs > 0
            ? `${(s1RemainMs / 1000).toFixed(1)}s`
            : '',
        skill1Highlight: inStream,
        skill1Icon: 'hh_skill1_live',
        skill1GlowColor: 0xfb7185,
        skill2Label: ctx.config.hud.skill2Label,
        skill2SubText:
          this.punchline >= 10
            ? '返場!'
            : s2RemainMs > 0
              ? `${(s2RemainMs / 1000).toFixed(1)}s`
              : '',
        skill2Highlight: this.punchline >= 10,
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

  /** 直播結界內強化結算：《百花齊放，勝者獨享！》 */
  private performEnhancedAttack(ctx: CharacterContext, now: number): void {
    ctx.autoFaceNearestEnemy();
    ctx.setAttacking(true);
    const stacks = this.trapStacks;
    this.trapStacks = 0;
    this.livestreamActive = false;
    ctx.setS1ReadyAt(now + ctx.s1CooldownMs);
    ctx.addEnergy(15);

    const mult = 1 + stacks * 0.12;
    ctx.emitBanner(`百花齊放，勝者獨享！(${stacks}層結算 +15能)`);

    ctx.playHeroAnim(
      'atk4',
      0,
      {
        1: () => {
          ctx.soundMgr.playPopper();
          this.spawnConfettiBurst(ctx, ctx.playerX, ctx.playerCenterY - 25, 14);
        },
        2: () => {
          ctx.soundMgr.playBreak();
          ctx.soundMgr.playFireworkCrackle();
          ctx.cameraZoomPunch(1.1, 120);
          ctx.scene.cameras.main.shake(200, 0.013);
          this.spawnClapWaveVfx(ctx, ctx.playerX + ctx.facing * 78, ctx.playerCenterY - 4, 1.48);
          this.spawnHuohuaFireworkBlast(ctx, ctx.playerX + ctx.facing * 90, ctx.groundY - 58, 1.45);
          this.spawnConfettiBurst(ctx, ctx.playerX + ctx.facing * 90, ctx.playerCenterY - 20, 24);
          ctx.checkMeleeHit(260, Math.round(95 * mult), 32, ctx.facing * 220, -220, 95);

          const bounces = this.certifiedBanger ? Math.min(22, 2 + stacks) : 2;
          for (let i = 0; i < bounces; i++) {
            ctx.scene.time.delayedCall(i * 42, () => {
              if (!ctx.scene.scene.isActive()) return;
              this.spawnBouncingFirework(
                ctx,
                ctx.playerX + ctx.facing * 32,
                ctx.playerCenterY - 35,
                18,
                6
              );
            });
          }
        },
      },
      () => {
        ctx.setAttacking(false);
      }
    );
  }

  private detonateGiftBombPulse(ctx: CharacterContext, bx: number, by: number, blastScale: number): void {
    if (!ctx.scene.scene.isActive()) return;
    ctx.soundMgr.playFireworkCrackle();
    this.spawnHuohuaFireworkBlast(ctx, bx, by - 16, blastScale);
    this.spawnConfettiBurst(ctx, bx, by - 18, 7);
    const hit = ctx.checkAoeHitAt(bx, by - 24, 145, 130, 26, 8, ctx.facing * 90, -110, 25);
    if (hit) {
      this.punchline = Math.min(20, this.punchline + 1);
    }
  }

  private triggerHuohuaTrapEffect(ctx: CharacterContext): void {
    const isRedHot = Math.random() < 0.17;
    if (isRedHot) {
      this.punchline = Math.min(20, this.punchline + 2);
      ctx.addEnergy(20);
      this.spawnPopTag(ctx, ctx.playerX, ctx.playerCenterY - 95, '👑 紅紅火火 +20能!', '#facc15');
    } else {
      this.punchline = Math.min(20, this.punchline + 1);
      this.spawnPopTag(
        ctx,
        ctx.playerX,
        ctx.playerCenterY - 95,
        `🐰 恍恍惚惚 (${this.trapStacks}/20)`,
        '#fb7185'
      );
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
      .setBlendMode(Phaser.BlendModes.ADD)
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
      .setBlendMode(Phaser.BlendModes.ADD)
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
      .setBlendMode(Phaser.BlendModes.ADD);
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
    const w = ctx.scene.scale.width;

    msgs.forEach((text, i) => {
      ctx.scene.time.delayedCall(i * 95, () => {
        if (!ctx.scene.scene.isActive()) return;
        const y = 110 + (i % 4) * 58 + Phaser.Math.Between(-12, 12);
        const dm = ctx.scene.add
          .text(w + 40, y, text, {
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
          x: -260,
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
    const cx = ctx.scene.scale.width / 2;
    const cy = ctx.scene.scale.height * 0.28;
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
    this.certifiedBanger = true;
    ctx.soundMgr.playLikeDing();
    ctx.emitBanner('測試補滿：笑點 20/20 · 爆點 4/4！');
  }
}
