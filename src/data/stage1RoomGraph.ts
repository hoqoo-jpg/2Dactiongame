import { CharacterId } from '../characters/types';
import { WaveDefinition } from '../entities/EnemyTypes';

export type RoomKind = 'scenic' | 'ambush' | 'vertical' | 'sanctuary' | 'trial_den' | 'boss';

export type BarrierKind = 'none' | 'white_qi' | 'chisa_scissor' | 'huohua_beam';

export interface RoomPlatformSpec {
  x: number;
  heightAboveGround: number;
  width: number;
  /** Keep solid & physically enabled at all times (e.g., platform supporting an elevated portal) */
  alwaysActive?: boolean;
}

export interface RoomExitSpec {
  id: string;
  side: 'left' | 'right' | 'top' | 'bottom' | 'portal';
  /** Trigger center X (and heightAboveGround if vertical/elevated) */
  x: number;
  heightAboveGround?: number;
  label: string;
  targetRoomId: string;
  targetSpawnX: number;
  targetSpawnHeight?: number;
  targetFacing: 1 | -1;
  barrier: BarrierKind;
  /** Unique barrier save key so once severed/broken, it stays permanently open! */
  barrierKey?: string;
}

export interface RoomLoreTabletSpec {
  x: number;
  title: string;
  lines: [string, string];
}

export interface ExclusiveRelicSpec {
  id: string;
  ownerId: CharacterId;
  name: string;
  effectSummary: string;
  accentColor: number;
  ownerDamageMult?: number;
  parryEnergyGain?: number;
}

export interface RoomNodeSpec {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  kind: RoomKind;
  width: number;
  /** Extra vertical camera headroom above standard 720px ceiling (e.g. 420 for vertical shaft R03) */
  extraTopHeight?: number;
  skyMood: 'dawn' | 'dusk';
  /** 2D Mini-map grid coordinates (col 0..5, row 0..2) */
  mapCol: number;
  mapRow: number;
  updraftXs: number[];
  platforms: RoomPlatformSpec[];
  jadeStoneXs: number[];
  loreTablet?: RoomLoreTabletSpec;
  /** Ambush / Trial Den / Boss waves (auto-locked inside barrier until cleared!) */
  waves: WaveDefinition[];
  /** Reward currency on first room clear */
  firstClearBonus?: number;
  /** Exclusive relic awarded upon clearing Trial Den / Secret Vault / Defense Courtyard */
  relicRewardId?: string;
  exits: RoomExitSpec[];
}

export const EXCLUSIVE_RELICS: Record<string, ExclusiveRelicSpec> = {
  chisa_crimson_spool: {
    id: 'chisa_crimson_spool',
    ownerId: 'chisa',
    name: '專屬遺物・斷命紅弦軸',
    effectSummary: '千咲《斷命之鋏》空間爆裂範圍 +25%，且開啟鋸環電鋸時立即額外獲得 15% 湮滅護盾與 +18% 暴傷！',
    accentColor: 0xe11d48,
    ownerDamageMult: 1.18,
  },
  huohua_aha_lens: {
    id: 'huohua_aha_lens',
    ownerId: 'huohua',
    name: '專屬遺物・愚戲黃金廣角鏡',
    effectSummary: '火花發射「聚光燈火焰光束」傷害 +22%，且開局自帶 2 發強化聚光彈與 6 點笑點！',
    accentColor: 0xfb7185,
    ownerDamageMult: 1.22,
  },
  qingxiao_cloud_tassel: {
    id: 'qingxiao_cloud_tassel',
    ownerId: 'qingxiao',
    name: '專屬遺物・雲琅青玉劍穗',
    effectSummary: '清宵彈刀成功額外回復 +12 共鳴能量，且【曇體仙身】期間劍氣傷害 +18%！',
    accentColor: 0x38f2d1,
    ownerDamageMult: 1.18,
    parryEnergyGain: 26,
  },
};

const JIEYAN_TINT = 0xffb08a;

export const STAGE1_MENGZHOU_ROOMS: readonly RoomNodeSpec[] = [
  {
    id: 'r01_bridge',
    code: 'R01',
    name: '雲海棧橋',
    subtitle: '夢州外廓・竹林前哨戰（肅清斥候並斬破右側素白氣障推進）',
    kind: 'ambush',
    width: 1680,
    skyMood: 'dawn',
    mapCol: 0,
    mapRow: 1,
    updraftXs: [],
    platforms: [{ x: 840, heightAboveGround: 135, width: 240 }],
    jadeStoneXs: [1120],
    firstClearBonus: 80,
    loreTablet: {
      x: 640,
      title: '玄方劍碑・殘響',
      lines: [
        '「星軌裂隙貫穿夢州雲海，天工機傀盡染異界弦音。」',
        '提示：擊碎青玉共鳴石可啟動浮空雲台；重擊或戰技可擊破右側【素白氣障】。',
      ],
    },
    waves: [
      {
        id: 1,
        waveLabel: '1/1',
        title: '雲海前哨 · 失控斥候',
        subtitle: '外廓斥候機傀攔路！肅清前哨後斬破右側素白氣障',
        tip: '抓準劍傀金光閃爍瞬間攻擊可觸發「彈刀破韌」，擊碎右側陣石可啟動浮空台',
        spawns: [
          { archetype: 'swarm', offsetX: -220 },
          { archetype: 'swarm', offsetX: 200 },
          { archetype: 'duelist', offsetX: 320 },
        ],
      },
    ],
    exits: [
      {
        id: 'r01_to_r02',
        side: 'right',
        x: 1595,
        label: '玄方外城 ▸',
        targetRoomId: 'r02_outer',
        targetSpawnX: 150,
        targetFacing: 1,
        barrier: 'white_qi',
        barrierKey: 's1_bar_white_r01',
      },
    ],
  },
  {
    id: 'r02_outer',
    code: 'R02',
    name: '玄方外城',
    subtitle: '遭遇戰結界・殲滅兩波機傀解除青玉封鎖',
    kind: 'ambush',
    width: 2100,
    skyMood: 'dawn',
    mapCol: 1,
    mapRow: 1,
    updraftXs: [1050],
    platforms: [
      { x: 640, heightAboveGround: 145, width: 230 },
      { x: 1460, heightAboveGround: 145, width: 230 },
    ],
    jadeStoneXs: [1050],
    firstClearBonus: 120,
    waves: [
      {
        id: 1,
        waveLabel: '1/2',
        title: '遭遇結界 · 解形煞包夾',
        subtitle: '左右出口已封鎖！全滅敵群以瓦解玄方結界',
        tip: '擊碎中央青玉共鳴石可引發爆波並喚醒浮空雲台與上升氣流',
        spawns: [
          { archetype: 'swarm', offsetX: -320 },
          { archetype: 'swarm', offsetX: -190 },
          { archetype: 'swarm', offsetX: 210 },
          { archetype: 'swarm', offsetX: 340 },
        ],
      },
      {
        id: 2,
        waveLabel: '2/2',
        title: '遭遇結界 · 巡宵立體陣',
        subtitle: '高空巡宵槍衛進場支援！',
        tip: '利用浮空雲台或對空招式擊落巡宵槍衛',
        spawns: [
          { archetype: 'aerial', offsetX: -180, hoverAltitude: 215 },
          { archetype: 'aerial', offsetX: 200, hoverAltitude: 235 },
          { archetype: 'duelist', offsetX: 280 },
        ],
      },
    ],
    exits: [
      {
        id: 'r02_to_r01',
        side: 'left',
        x: 75,
        label: '◂ 雲海棧橋',
        targetRoomId: 'r01_bridge',
        targetSpawnX: 1490,
        targetFacing: -1,
        barrier: 'none',
      },
      {
        id: 'r02_to_r03',
        side: 'right',
        x: 2025,
        label: '巡霄豎井 ▸',
        targetRoomId: 'r03_shaft',
        targetSpawnX: 160,
        targetFacing: 1,
        barrier: 'none',
      },
    ],
  },
  {
    id: 'r03_shaft',
    code: 'R03',
    name: '巡霄豎井',
    subtitle: '立體風塔守衛戰・擊碎陣石喚醒上升氣流直達上方【魔窟封印】',
    kind: 'vertical',
    width: 1640,
    extraTopHeight: 420,
    skyMood: 'dawn',
    mapCol: 2,
    mapRow: 1,
    updraftXs: [520, 1120],
    platforms: [
      { x: 360, heightAboveGround: 140, width: 220 },
      { x: 820, heightAboveGround: 245, width: 250 },
      { x: 1280, heightAboveGround: 155, width: 220 },
      { x: 540, heightAboveGround: 375, width: 240 },
      { x: 960, heightAboveGround: 495, width: 320, alwaysActive: true },
    ],
    jadeStoneXs: [820],
    firstClearBonus: 110,
    waves: [
      {
        id: 1,
        waveLabel: '1/1',
        title: '巡霄風塔 · 制空封鎖陣',
        subtitle: '重盾機樞與巡宵空衛鎮守風塔底層！',
        tip: '擊碎中央共鳴石即可喚醒全塔階梯浮空台與巡霄氣流柱，攀上頂層魔窟門',
        spawns: [
          { archetype: 'shield', offsetX: 210 },
          { archetype: 'aerial', offsetX: -190, hoverAltitude: 205 },
          { archetype: 'aerial', offsetX: 260, hoverAltitude: 230 },
        ],
      },
    ],
    exits: [
      {
        id: 'r03_to_r02',
        side: 'left',
        x: 75,
        label: '◂ 玄方外城',
        targetRoomId: 'r02_outer',
        targetSpawnX: 1920,
        targetFacing: -1,
        barrier: 'none',
      },
      {
        id: 'r03_to_r04',
        side: 'right',
        x: 1565,
        label: '雙界茶寮 ▸',
        targetRoomId: 'r04_sanctuary',
        targetSpawnX: 165,
        targetFacing: 1,
        barrier: 'none',
      },
      {
        id: 'r03_to_den',
        side: 'portal',
        x: 960,
        heightAboveGround: 495,
        label: '▲ 夢樞百傀魔窟',
        targetRoomId: 'r05_den',
        targetSpawnX: 220,
        targetFacing: 1,
        barrier: 'chisa_scissor',
        barrierKey: 's1_bar_chisa_den',
      },
    ],
  },
  {
    id: 'r05_den',
    code: '魔窟',
    name: '夢樞魔窟・百傀夜行',
    subtitle: '高濃度劫炎裂隙・連戰 3 波狂暴精銳奪取【千咲專屬遺物】！',
    kind: 'trial_den',
    width: 1960,
    skyMood: 'dusk',
    mapCol: 2,
    mapRow: 0,
    updraftXs: [980],
    platforms: [
      { x: 540, heightAboveGround: 155, width: 230 },
      { x: 1420, heightAboveGround: 155, width: 230 },
    ],
    jadeStoneXs: [980],
    firstClearBonus: 320,
    relicRewardId: 'chisa_crimson_spool',
    waves: [
      {
        id: 1,
        waveLabel: '魔窟 1/3',
        skyMood: 'dusk',
        title: '百傀夜行 · 劫炎狂潮',
        subtitle: '高壓魔窟封鎖！敵方血量與攻速大幅強化',
        tip: '千咲 S1 掛【虛無絞痕】＋電鋸長按吸怪可瞬間絞碎群怪！',
        modifiers: { hpMult: 1.25, atkSpeedMult: 1.15, tint: JIEYAN_TINT },
        spawns: [
          { archetype: 'swarm', offsetX: -360 },
          { archetype: 'swarm', offsetX: -220 },
          { archetype: 'duelist', offsetX: 240 },
          { archetype: 'swarm', offsetX: 360 },
        ],
      },
      {
        id: 2,
        waveLabel: '魔窟 2/3',
        skyMood: 'dusk',
        title: '百傀夜行 · 鐵壁狙殺陣',
        subtitle: '雙重裝遊鱗機樞掩護後排奇綻傀！',
        tip: '虛無絞痕可穿透正面重盾減傷，或雙閃避繞背破防！',
        modifiers: { hpMult: 1.25, atkSpeedMult: 1.15, tint: JIEYAN_TINT },
        spawns: [
          { archetype: 'shield', offsetX: -210 },
          { archetype: 'shield', offsetX: 210 },
          { archetype: 'backline', offsetX: 410 },
          { archetype: 'aerial', offsetX: -260, hoverAltitude: 225 },
        ],
      },
      {
        id: 3,
        waveLabel: '魔窟 3/3',
        skyMood: 'dusk',
        title: '百傀夜行 · 雙劍傀決死戰',
        subtitle: '兩尊劫炎「玄樞劍傀」同場紅光突襲！撐過即獲千咲專屬遺物！',
        tip: '抓準金色「✦可彈刀」瞬間彈反破韌，或開大招全場裁斷回血！',
        modifiers: { hpMult: 1.35, atkSpeedMult: 1.18, tint: JIEYAN_TINT },
        spawns: [
          { archetype: 'duelist', offsetX: -270 },
          { archetype: 'duelist', offsetX: 270 },
          { archetype: 'backline', offsetX: -430 },
        ],
      },
    ],
    exits: [
      {
        id: 'den_to_r03',
        side: 'left',
        x: 90,
        label: '▾ 返回巡霄豎井',
        targetRoomId: 'r03_shaft',
        targetSpawnX: 960,
        targetSpawnHeight: 505,
        targetFacing: 1,
        barrier: 'none',
      },
    ],
  },
  {
    id: 'r04_sanctuary',
    code: '茶寮',
    name: '雙界茶寮・共鳴信標',
    subtitle: '安全休憩區・免費品茗回滿狀態 ＆ 開啟信標瞬間傳送網',
    kind: 'sanctuary',
    width: 1520,
    skyMood: 'dawn',
    mapCol: 3,
    mapRow: 1,
    updraftXs: [],
    platforms: [],
    jadeStoneXs: [],
    loreTablet: {
      x: 520,
      title: '星軌茶寮・掌櫃留言',
      lines: [
        '「走累了就喝杯雲霧清茶吧！已記錄此處共鳴信標，可由右上地圖一鍵傳送至已探索房間。」',
        '提示：靠近中央【茶歇亭】自動回滿全隊生命與能量，並獲得茶歇攻防增益！',
      ],
    },
    waves: [],
    exits: [
      {
        id: 'r04_to_r03',
        side: 'left',
        x: 75,
        label: '◂ 巡霄豎井',
        targetRoomId: 'r03_shaft',
        targetSpawnX: 1460,
        targetFacing: -1,
        barrier: 'none',
      },
      {
        id: 'r04_to_r06',
        side: 'right',
        x: 1445,
        label: '鏡影長廊 ▸',
        targetRoomId: 'r06_corridor',
        targetSpawnX: 155,
        targetFacing: 1,
        barrier: 'none',
      },
    ],
  },
  {
    id: 'r06_corridor',
    code: 'R06',
    name: '鏡影長廊',
    subtitle: '重盾玄壇遭遇戰・高台常駐承托【歡愉霓虹封條（火花暗室）】',
    kind: 'ambush',
    width: 2240,
    skyMood: 'dawn',
    mapCol: 4,
    mapRow: 1,
    updraftXs: [760, 1520],
    platforms: [
      { x: 560, heightAboveGround: 150, width: 230 },
      { x: 1140, heightAboveGround: 245, width: 280, alwaysActive: true },
      { x: 1720, heightAboveGround: 150, width: 230 },
    ],
    jadeStoneXs: [920, 1420],
    firstClearBonus: 150,
    waves: [
      {
        id: 1,
        waveLabel: '1/2',
        title: '鏡影結界 · 遊鱗鐵陣',
        subtitle: '正面 70% 減傷重盾衛士與遠程奇綻傀聯防',
        tip: '繞背攻擊或切出千咲掛【虛無絞痕】直接貫穿重盾！',
        spawns: [
          { archetype: 'shield', offsetX: -195 },
          { archetype: 'shield', offsetX: 195 },
          { archetype: 'backline', offsetX: 410 },
        ],
      },
      {
        id: 2,
        waveLabel: '2/2',
        title: '鏡影結界 · 劍傀督戰',
        subtitle: '玄樞劍傀率領巡宵空衛壓境！',
        tip: '彈反劍傀紅光突進可瞬間打崩大半韌性條',
        spawns: [
          { archetype: 'duelist', offsetX: 250 },
          { archetype: 'aerial', offsetX: -180, hoverAltitude: 225 },
          { archetype: 'swarm', offsetX: -280 },
          { archetype: 'swarm', offsetX: 330 },
        ],
      },
    ],
    exits: [
      {
        id: 'r06_to_r04',
        side: 'left',
        x: 75,
        label: '◂ 雙界茶寮',
        targetRoomId: 'r04_sanctuary',
        targetSpawnX: 1340,
        targetFacing: -1,
        barrier: 'none',
      },
      {
        id: 'r06_to_secret',
        side: 'portal',
        x: 1140,
        heightAboveGround: 245,
        label: '★ 阿哈歡愉暗室',
        targetRoomId: 'r06b_aha_vault',
        targetSpawnX: 200,
        targetFacing: 1,
        barrier: 'huohua_beam',
        barrierKey: 's1_bar_huohua_vault',
      },
      {
        id: 'r06_to_r07',
        side: 'right',
        x: 2165,
        label: '匣林前庭 ▸',
        targetRoomId: 'r07_courtyard',
        targetSpawnX: 160,
        targetFacing: 1,
        barrier: 'none',
      },
    ],
  },
  {
    id: 'r06b_aha_vault',
    code: '暗室',
    name: '阿哈暗室・世界盡頭分店',
    subtitle: '歡愉後台彩蛋戰・擊退驚喜派對機傀奪取【火花專屬遺物】！',
    kind: 'ambush',
    width: 1480,
    skyMood: 'dusk',
    mapCol: 4,
    mapRow: 2,
    updraftXs: [],
    platforms: [{ x: 740, heightAboveGround: 130, width: 260 }],
    jadeStoneXs: [960],
    relicRewardId: 'huohua_aha_lens',
    firstClearBonus: 220,
    loreTablet: {
      x: 520,
      title: '阿哈導演的場刊批註',
      lines: [
        '「恭喜炸開後台彩蛋房！先收下這波驚喜派對熱場禮炮吧，這很歡愉！」',
        '清場即授予秘寶：【愚戲黃金廣角鏡】（火花聚光光線炮傷害 +22%＆開局滿強化彈）！',
      ],
    },
    waves: [
      {
        id: 1,
        waveLabel: '彩蛋 1/1',
        skyMood: 'dusk',
        title: '世界盡頭分店 · 歡愉驚喜派對',
        subtitle: '阿哈安排的後台慶典機傀登場！清場即奪火花專屬遺物',
        tip: '切換火花施放煙火與聚光光束可瞬間橫掃整排派對機傀！',
        spawns: [
          { archetype: 'swarm', offsetX: -220 },
          { archetype: 'swarm', offsetX: 180 },
          { archetype: 'backline', offsetX: -320 },
          { archetype: 'backline', offsetX: 310 },
          { archetype: 'duelist', offsetX: 240 },
        ],
      },
    ],
    exits: [
      {
        id: 'vault_to_r06',
        side: 'left',
        x: 85,
        label: '◂ 返回鏡影長廊',
        targetRoomId: 'r06_corridor',
        targetSpawnX: 1140,
        targetSpawnHeight: 255,
        targetFacing: 1,
        barrier: 'none',
      },
    ],
  },
  {
    id: 'r07_courtyard',
    code: 'R07',
    name: '匣林前庭',
    subtitle: '決戰前哨・24 秒天工陣眼守護檢定（守住立得【清宵專屬遺物】）',
    kind: 'ambush',
    width: 2100,
    skyMood: 'dusk',
    mapCol: 5,
    mapRow: 1,
    updraftXs: [680, 1420],
    platforms: [
      { x: 520, heightAboveGround: 150, width: 220 },
      { x: 1580, heightAboveGround: 150, width: 220 },
    ],
    jadeStoneXs: [1050],
    firstClearBonus: 180,
    relicRewardId: 'qingxiao_cloud_tassel',
    waves: [
      {
        id: 1,
        waveLabel: '守點',
        skyMood: 'dusk',
        title: '匣林前庭 · 天工陣眼防衛',
        subtitle: '機傀群正撲向中央「天工陣眼」，守住 24 秒直通首領決戰房！',
        tip: '陣眼完好過關將額外授予【雲琅青玉劍穗】並回滿全隊大招能量！',
        modifiers: { hpMult: 1.1, tint: JIEYAN_TINT },
        objective: {
          kind: 'defend',
          durationMs: 24000,
          coreMaxHp: 1400,
          coreName: '天工陣眼',
          batches: [
            {
              atMs: 0,
              spawns: [
                { archetype: 'swarm', offsetX: -390, targetCore: true },
                { archetype: 'swarm', offsetX: 390, targetCore: true },
                { archetype: 'backline', offsetX: 460 },
              ],
            },
            {
              atMs: 9000,
              spawns: [
                { archetype: 'swarm', offsetX: -410, targetCore: true },
                { archetype: 'duelist', offsetX: 360 },
                { archetype: 'aerial', offsetX: -200, hoverAltitude: 225 },
              ],
            },
          ],
        },
        spawns: [],
      },
    ],
    exits: [
      {
        id: 'r07_to_r06',
        side: 'left',
        x: 75,
        label: '◂ 鏡影長廊',
        targetRoomId: 'r06_corridor',
        targetSpawnX: 2060,
        targetFacing: -1,
        barrier: 'none',
      },
      {
        id: 'r07_to_boss',
        side: 'right',
        x: 2025,
        label: '⚔ 夢樞天羅(BOSS) ▸',
        targetRoomId: 'r08_boss',
        targetSpawnX: 280,
        targetFacing: 1,
        barrier: 'none',
      },
    ],
  },
  {
    id: 'r08_boss',
    code: 'BOSS',
    name: '夢樞天羅・匣林中樞',
    subtitle: '章節壓軸決戰・怒濤級機關劍傀【天傀劫煞】',
    kind: 'boss',
    width: 2200,
    skyMood: 'dusk',
    mapCol: 5,
    mapRow: 0,
    updraftXs: [640, 1560],
    platforms: [
      { x: 520, heightAboveGround: 155, width: 230 },
      { x: 1100, heightAboveGround: 245, width: 250 },
      { x: 1680, heightAboveGround: 155, width: 230 },
    ],
    jadeStoneXs: [880, 1360],
    firstClearBonus: 360,
    waves: [
      {
        id: 1,
        waveLabel: 'BOSS',
        skyMood: 'dusk',
        title: '夢樞天羅 · 天傀劫煞',
        subtitle: '怒濤級鎮守【天傀劫煞・無瑕的末途】降臨！',
        tip: '若已攻克【百傀魔窟】，天傀劫煞將覺醒為 1.5 倍獎勵的「劫炎異變」真形態！',
        isBossWave: true,
        bossEyebrow: 'CHAPTER 1 FINALE · BOSS',
        bossTitle: '天傀劫煞 · 無瑕的末途',
        bossSubtitle: '夢州匣林中樞 · 怒濤級古風機關劍傀',
        spawns: [{ archetype: 'boss', offsetX: 380 }],
      },
    ],
    exits: [
      {
        id: 'boss_to_r07',
        side: 'left',
        x: 80,
        label: '◂ 撤回匣林前庭',
        targetRoomId: 'r07_courtyard',
        targetSpawnX: 1900,
        targetFacing: -1,
        barrier: 'none',
      },
    ],
  },
];

export function getRoomSpec(roomId: string): RoomNodeSpec {
  return STAGE1_MENGZHOU_ROOMS.find((r) => r.id === roomId) ?? STAGE1_MENGZHOU_ROOMS[0];
}
