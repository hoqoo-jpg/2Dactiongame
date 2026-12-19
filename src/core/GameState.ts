import { CharacterId } from '../characters/types';
import {
  RELAY_BREW_CATALOG,
  RelayBrewSpec,
  RosterCharacterId,
  getRosterEntry,
  getStageEntry,
} from '../data/rosterCatalog';

export interface BattleTelemetry {
  stageId: string;
  victory: boolean;
  durationMs: number;
  totalDamage: number;
  maxCombo: number;
  breakCount: number;
  parryCount: number;
  perfectDodgeCount: number;
  tagSwitchCount: number;
  damageTaken: number;
  wavesCleared: number;
  totalWaves: number;
  /** 中段分歧所選路線（A 玄方正道／B 夢樞異變） */
  routeId?: 'A' | 'B';
  /** B 線守點成功並通關時為 1.5，否則 1 */
  routeBonusMult?: number;
}

export interface BattleDropItem {
  name: string;
  tag: string;
  icon: string;
  accentColor: number;
}

export interface BattleReport {
  stageId: string;
  stageTitle: string;
  victory: boolean;
  rank: 'S' | 'A' | 'B' | 'C';
  radarScores: [number, number, number, number, number, number]; // [輸出, 連擊, 破韌, 閃避, 協奏, 生存]
  telemetry: BattleTelemetry;
  streakMultiplier: number;
  currencyEarned: number;
  drops: BattleDropItem[];
  /** B 線通關專屬結算標記（例如「劫炎」） */
  routeMark?: string;
}

export interface BattleLaunchData {
  stageId?: string;
}

interface PersistedSave {
  currency: number;
  bestRanks: Record<string, string>;
  stage1BRouteCleared?: boolean;
  party?: [CharacterId, CharacterId];
  visitedRooms?: string[];
  clearedRooms?: string[];
  unlockedBarriers?: string[];
  unlockedRelics?: string[];
}

const SAVE_KEY = 'cross_arpg_save_v1';

class GameStateManager {
  public party: [CharacterId, CharacterId] = ['qingxiao', 'huohua'];
  public selectedStageId = 'stage1_mengzhou';
  public currency = 1280;
  public bestRanks: Record<string, string> = {};
  public stage1BRouteCleared = false;
  public visitedRooms: Set<string> = new Set(['r01_bridge']);
  public clearedRooms: Set<string> = new Set();
  public unlockedBarriers: Set<string> = new Set();
  public unlockedRelics: Set<string> = new Set();
  public streakCount = 0;
  public activeRelayBuff: RelayBrewSpec | null = null;
  public lastBattleReport: BattleReport | null = null;

  constructor() {
    this.loadSave();
  }

  private loadSave(): void {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedSave>;
      if (typeof parsed.currency === 'number' && Number.isFinite(parsed.currency)) {
        this.currency = Math.max(0, Math.round(parsed.currency));
      }
      if (parsed.bestRanks && typeof parsed.bestRanks === 'object') {
        this.bestRanks = { ...parsed.bestRanks };
      }
      if (parsed.stage1BRouteCleared === true) {
        this.stage1BRouteCleared = true;
      }
      const validIds: CharacterId[] = ['qingxiao', 'huohua', 'chisa'];
      if (
        Array.isArray(parsed.party) &&
        parsed.party.length === 2 &&
        validIds.includes(parsed.party[0]) &&
        validIds.includes(parsed.party[1]) &&
        parsed.party[0] !== parsed.party[1]
      ) {
        this.party = [parsed.party[0], parsed.party[1]];
      }
      if (Array.isArray(parsed.visitedRooms)) {
        for (const r of parsed.visitedRooms) {
          if (typeof r === 'string') this.visitedRooms.add(r);
        }
      }
      if (Array.isArray(parsed.clearedRooms)) {
        for (const r of parsed.clearedRooms) {
          if (typeof r === 'string') this.clearedRooms.add(r);
        }
      }
      if (Array.isArray(parsed.unlockedBarriers)) {
        for (const b of parsed.unlockedBarriers) {
          if (typeof b === 'string') this.unlockedBarriers.add(b);
        }
      }
      if (Array.isArray(parsed.unlockedRelics)) {
        for (const rel of parsed.unlockedRelics) {
          if (typeof rel === 'string') this.unlockedRelics.add(rel);
        }
      }
    } catch {
      // Ignore storage read issues on restricted webviews
    }
  }

  private persistSave(): void {
    try {
      const payload: PersistedSave = {
        currency: this.currency,
        bestRanks: this.bestRanks,
        stage1BRouteCleared: this.stage1BRouteCleared,
        party: this.party,
        visitedRooms: Array.from(this.visitedRooms),
        clearedRooms: Array.from(this.clearedRooms),
        unlockedBarriers: Array.from(this.unlockedBarriers),
        unlockedRelics: Array.from(this.unlockedRelics),
      };
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write issues on restricted webviews
    }
  }

  public markRoomVisited(roomId: string): void {
    if (!this.visitedRooms.has(roomId)) {
      this.visitedRooms.add(roomId);
      this.persistSave();
    }
  }

  public markRoomCleared(roomId: string, bonusCurrency = 0): boolean {
    const firstTime = !this.clearedRooms.has(roomId);
    if (firstTime) {
      this.clearedRooms.add(roomId);
      if (bonusCurrency > 0) {
        this.currency += bonusCurrency;
      }
      if (roomId === 'r05_den') {
        this.stage1BRouteCleared = true;
      }
      this.persistSave();
    }
    return firstTime;
  }

  public unlockBarrier(barrierKey: string): boolean {
    if (this.unlockedBarriers.has(barrierKey)) return false;
    this.unlockedBarriers.add(barrierKey);
    this.persistSave();
    return true;
  }

  public unlockRelic(relicId: string): boolean {
    if (this.unlockedRelics.has(relicId)) return false;
    this.unlockedRelics.add(relicId);
    this.persistSave();
    return true;
  }

  public hasRelic(relicId: string): boolean {
    return this.unlockedRelics.has(relicId);
  }

  public resetStage1Exploration(): void {
    this.visitedRooms = new Set(['r01_bridge']);
    this.clearedRooms.clear();
    this.unlockedBarriers.clear();
    this.persistSave();
  }

  public swapPartyOrder(): void {
    this.party = [this.party[1], this.party[0]];
    this.persistSave();
  }

  /**
   * 3+ Playable Roster Team Builder:
   * - Tapping current 2P swaps 1P ⇄ 2P;
   * - Tapping an off-team playable hero assigns them as 1P while keeping previous 1P as 2P!
   */
  public setPartyLead(id: CharacterId): void {
    if (this.party[0] === id) return;
    if (this.party[1] === id) {
      this.party = [id, this.party[0]];
    } else {
      this.party = [id, this.party[0]];
    }
    this.persistSave();
  }

  public getStreakMultiplier(): number {
    if (this.streakCount <= 0) return 1.0;
    if (this.streakCount === 1) return 1.25;
    if (this.streakCount === 2) return 1.5;
    return 2.0;
  }

  public pickTwoRelayBrews(leadId: RosterCharacterId, subId: RosterCharacterId): [RelayBrewSpec, RelayBrewSpec] {
    const leadFaction = getRosterEntry(leadId).faction;
    const subFaction = getRosterEntry(subId).faction;
    if (leadFaction !== subFaction) {
      return [RELAY_BREW_CATALOG[0], RELAY_BREW_CATALOG[1]];
    }
    const offset = this.streakCount % 2 === 0 ? 0 : 2;
    return [RELAY_BREW_CATALOG[offset], RELAY_BREW_CATALOG[(offset + 1) % RELAY_BREW_CATALOG.length]];
  }

  public buildAndStoreReport(telemetry: BattleTelemetry): BattleReport {
    const stage = getStageEntry(telemetry.stageId);
    const dmgScore = Math.min(100, Math.round(35 + telemetry.totalDamage / 120));
    const comboScore = Math.min(100, Math.round(30 + telemetry.maxCombo * 1.4));
    const breakScore = Math.min(100, Math.round(35 + (telemetry.breakCount * 15 + telemetry.parryCount * 18)));
    const dodgeScore = Math.min(100, Math.round(35 + (telemetry.perfectDodgeCount * 18 + telemetry.parryCount * 12)));
    const coopScore = Math.min(100, Math.round(32 + telemetry.tagSwitchCount * 16 + telemetry.wavesCleared * 10));
    const survScore = Math.max(25, Math.min(100, Math.round(100 - telemetry.damageTaken / 18)));

    const avg = (dmgScore + comboScore + breakScore + dodgeScore + coopScore + survScore) / 6;
    const bonusAvg = avg + (telemetry.victory ? 8 : 0);
    const rank: 'S' | 'A' | 'B' | 'C' =
      bonusAvg >= 78 ? 'S' : bonusAvg >= 62 ? 'A' : bonusAvg >= 46 ? 'B' : 'C';

    const mult = this.getStreakMultiplier();
    const routeBonus = telemetry.victory ? telemetry.routeBonusMult ?? 1 : 1;
    const hasRouteMark = routeBonus > 1 && telemetry.routeId === 'B';
    const baseReward = 140 + telemetry.wavesCleared * 55 + (telemetry.victory ? 160 : 40);
    const currencyEarned = Math.round(baseReward * mult * routeBonus);

    const drops: BattleDropItem[] = [
      hasRouteMark
        ? {
            name: '劫炎異變殘核',
            tag: `B 線專屬 ×${routeBonus.toFixed(1)}`,
            icon: '🔥',
            accentColor: 0xff7a3d,
          }
        : {
            name: telemetry.victory ? '青玉殘響核心' : '微光聲骸碎片',
            tag: '專屬遺物材料',
            icon: '💠',
            accentColor: 0x38f2d1,
          },
      {
        name: rank === 'S' || rank === 'A' ? '雙詞條戰術印記' : '基礎共振印記',
        tag: rank === 'S' ? '暴傷＋破韌' : '充能＋攻速',
        icon: '🔶',
        accentColor: 0xe8c77b,
      },
      {
        name: '星軌茶歇特調萃',
        tag: `倍率 ×${mult.toFixed(mult % 1 === 0 ? 1 : 2)}`,
        icon: '🧋',
        accentColor: 0xfb7185,
      },
    ];

    const report: BattleReport = {
      stageId: telemetry.stageId,
      stageTitle: stage.shortTitle,
      victory: telemetry.victory,
      rank,
      radarScores: [dmgScore, comboScore, breakScore, dodgeScore, coopScore, survScore],
      telemetry,
      streakMultiplier: mult,
      currencyEarned,
      drops,
      routeMark: hasRouteMark ? '劫炎' : undefined,
    };

    let dirty = false;
    if (telemetry.victory && telemetry.routeId === 'B' && !this.stage1BRouteCleared) {
      this.stage1BRouteCleared = true;
      dirty = true;
    }
    const prevBest = this.bestRanks[telemetry.stageId];
    const rankWeight: Record<string, number> = { S: 4, A: 3, B: 2, C: 1 };
    if (!prevBest || rankWeight[rank] > (rankWeight[prevBest] ?? 0)) {
      this.bestRanks[telemetry.stageId] = rank;
      dirty = true;
    }
    if (dirty) this.persistSave();

    this.lastBattleReport = report;
    return report;
  }

  public bankAndResetRun(): number {
    const earned = this.lastBattleReport?.currencyEarned ?? 0;
    this.currency += earned;
    this.streakCount = 0;
    this.activeRelayBuff = null;
    this.persistSave();
    return earned;
  }

  public advanceStreakWithBuff(brew: RelayBrewSpec): void {
    const earned = this.lastBattleReport?.currencyEarned ?? 0;
    this.currency += earned;
    this.streakCount += 1;
    this.activeRelayBuff = brew;
    this.persistSave();
  }
}

export const gameState = new GameStateManager();
