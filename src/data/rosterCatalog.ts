import { CharacterId, Faction } from '../characters/types';

export type RosterCharacterId =
  | CharacterId
  | 'chisa'
  | 'suisui'
  | 'xin'
  | 'camellya'
  | 'silverwolf_999'
  | 'danheng_il'
  | 'aha';

export interface SkillPreviewItem {
  slot: string;
  name: string;
  desc: string;
}

export interface RosterCharacterEntry {
  id: RosterCharacterId;
  name: string;
  faction: Faction;
  factionLabel: string;
  element: string;
  weapon: string;
  roleTag: string;
  playable: boolean;
  previewOnly: boolean;
  portraitKey?: string;
  cardKey?: string;
  standKey?: string;
  themeColor: number;
  accentColor: number;
  summary: string;
  mechanicsGuide: string[];
  skillsPreview: SkillPreviewItem[];
}

export interface StageCatalogEntry {
  id: string;
  title: string;
  shortTitle: string;
  factionTheme: string;
  wavesCount: number;
  playable: boolean;
  bossName: string;
  summary: string;
  accentColor: number;
}

export interface RelayBrewSpec {
  id: string;
  name: string;
  icon: string;
  factionTag: string;
  shortBadge: string;
  desc: string;
  accentColor: number;
  healRatio: number;
  startEnergyBonus: number;
  damageMult: number;
  breakMult: number;
  dashRechargeMult: number;
  perfectDodgeEnergyBonus: number;
}

export interface ManualItemSpec {
  badge: string;
  title: string;
  detail: string;
  accentColor: number;
}

export const ROSTER_CATALOG: readonly RosterCharacterEntry[] = [
  // WuWa 5 slots
  {
    id: 'qingxiao',
    name: '清宵',
    faction: 'WuWa',
    factionLabel: '《鳴潮》動作身法派',
    element: '氣動',
    weapon: '迅刀「雲琅」',
    roleTag: '制空御劍／彈刀主C',
    playable: true,
    previewOnly: false,
    portraitKey: 'portrait_qingxiao',
    cardKey: 'card_qingxiao',
    standKey: 'stand_qingxiao',
    themeColor: 0x38f2d1,
    accentColor: 0xe8c77b,
    summary: '琴劍雙姿態輪轉＋空中 3 段滯空連斬主 C，擅長旋風聚怪、御劍空戰與大招「天心空明」加速雙槽變身爆發。',
    mechanicsGuide: [
      '雙能量【琴心／劍韻】：地 1/4 撥弦風刃與「行罰」旋風集琴心；地 2/3、空 1–3 與「凌霄」集劍韻；雙滿長按 J 或按 I 突進居合進【曇體仙身】（8s 霸體減傷＋大範圍劍氣），集滿心劍意再按放《天鈞蕩煞》。',
      '推薦循環①【旋風起手】行罰(U)撥琴聚怪 → 直接按 J 跳第 4 段三道風刃；②【升空連段】A2/A3 → 凌霄(U)升空 → 空中 3 連斬 → 落地按 J 直跳地 3；③【御劍下劈】空中按閃避(K)御劍疾行 → 途中按跳躍(Space)垂直下劈。',
      '爆發循環④【天心空明】開大(O)萬劍垂霄＋巨劍插地，獲 8s 雙能量獲取 ×1.5 → 快速集滿雙槽 → 居合變身仙身連斬 → 心劍意滿放《天鈞蕩煞》！',
    ],
    skillsPreview: [
      { slot: '普攻', name: '化弦為劍', desc: '地 1/4 撥弦月牙風刃(集琴心) ⇄ 地 2/3 執劍突刺二連(集劍韻)；空 3 落地直跳地 3' },
      { slot: 'S1', name: '浮聲一剎', desc: '常態「行罰」撥琴推進聚怪旋風(後接 J 直跳地 4)；A2/A3 派生「凌霄」升空；空中為「空三」' },
      { slot: 'S2', name: '曇體仙身', desc: '雙滿長按 J/按 I 突進居合變身(8s 大劍氣＋霸體減傷)；心劍意滿放《天鈞蕩煞》破土巨劍' },
      { slot: '絕招', name: '滄瀾萬劍', desc: '地空強制取消後搖，水墨時停＋18 劍暴雨＋巨劍從天插下，賦予 8s「天心空明」雙能量 ×1.5' },
    ],
  },
  {
    id: 'chisa',
    name: '千咲',
    faction: 'WuWa',
    factionLabel: '《鳴潮》動作身法派',
    element: '湮滅',
    weapon: '曇切（剪刃⇄圓盤鋸）',
    roleTag: '巨剪脫手合軸＆電鋸破防',
    playable: true,
    previewOnly: false,
    portraitKey: 'portrait_chisa',
    cardKey: 'card_chisa',
    standKey: 'stand_chisa',
    themeColor: 0xe11d48,
    accentColor: 0xc084fc,
    summary: '常態閉合長刃跳段接 A4《斷命之鋏》張開 110° 巨剪夾聚爆裂＋全隊回血 ⇄ 滿鋸環長按 I 聚怪變形圓盤電鋸，按住普攻一鍵狂鋸到底自動終結套盾！',
    mechanicsGuide: [
      '剪刀態【快速跳段 → A4 斷命之鋏】：施放 S1《解弦》或閃反後按攻直接跳 A3 → A4！A4 後撤張開 110° 巨剪把前方 250px 敵群強制夾向中心（連點可追加切割並提前「喀嚓」剪開空間＋全隊回血 12%，張剪時按 Q 切人會留場合軸剪完！），剪後再按攻派生無敵後撤《撤弦》。',
      '雙技能分工【U 解弦標記 ⇄ I 長按吸怪變電鋸】：U 鍵常駐《解弦之眼》定怪掛 30s「虛無絞痕」（全隊無視 18% 防禦＋殺怪重置 CD）；滿 100 鋸環時按住 I 鍵持續擴大漩渦吸怪、鬆手變形【鋸環電鋸】！',
      '電鋸態【一鍵長按狂鋸到底】：電鋸態按住普攻不放即無縫持續壓鋸吸怪 → 側踹甩鋸 → 耗盡自動轟出《鋸環・終結》賦予全隊 25% 護盾（中途鬆手出《折鳴》保留能量，閃避期間暫停扣熱力不熄火）！',
    ],
    skillsPreview: [
      { slot: '普攻', name: '斷命之鋏 ⇄ 狂鋸', desc: '常態 A4 張開 110° 巨剪夾聚空間爆裂＋回血；電鋸態按住一鍵狂鋸到底自動終結套盾' },
      { slot: 'S1(U)', name: '解弦之眼', desc: '雙形態皆可施放！紅弦定怪掛 30s 虛無絞痕（無視 18% 防禦），剪刀態後接 A3→A4' },
      { slot: 'S2(I)', name: '齒軌輪回', desc: '未滿蓄壓補鋸環；滿 100 長按擴大漩渦全場吸怪、鬆手變電鋸（電鋸態按 I 提前終結）' },
      { slot: '絕招', name: '即刻・歸無', desc: '破框解弦特寫＋超巨剪橫跨戰場剪碎韌性，全隊回血 20% 並獲 15s 萬縷匯終電鋸翻倍' },
    ],
  },
  {
    id: 'suisui',
    cardKey: 'card_suisui',
    name: '穗穗',
    faction: 'WuWa',
    factionLabel: '《鳴潮》動作身法派',
    element: '冷凝',
    weapon: '音感儀「折枝水扇」',
    roleTag: '水墨領域＆後台治療',
    playable: false,
    previewOnly: false,
    themeColor: 0x38bdf8,
    accentColor: 0x7dd3fc,
    summary: '揮扇展開 30 秒水墨《山河水境》領域，延奏切人後化入背景畫卷持續協助隊友回血與掛霜。',
    mechanicsGuide: ['水雲息積滿變身《醒春潮》，切換後台時仍於背景畫卷持續釋放水波治療。'],
    skillsPreview: [
      { slot: '普攻', name: '解春風', desc: '水扇 4 段水波微聚怪，第 4 段回復水雲息' },
      { slot: 'S1', name: '翠落畫屏', desc: '輕盈突刺掛霜漸；滿槽變身進入大範圍《濯雨時》' },
      { slot: '絕招', name: '康衢之謠', desc: '展開 30 秒水墨領域並開啟延奏《淥水盈盈》背景協戰' },
    ],
  },
  {
    id: 'xin',
    cardKey: 'card_xin',
    name: '心',
    faction: 'WuWa',
    factionLabel: '《鳴潮》動作身法派',
    element: '導電',
    weapon: '音感儀「玉闕玄華」',
    roleTag: '心狐穿梭＆雙階段解放',
    playable: false,
    previewOnly: false,
    themeColor: 0xa78bfa,
    accentColor: 0xfde047,
    summary: '兩段共鳴解放角色：一段展開《萬象神宮》進入啟明狀態，二段化萬千雷火核爆全場並繞後點名後排。',
    mechanicsGuide: ['「心狐」高速繞後穿梭脫敏回血，專屬破解躲在後方遠程狙擊的後排敵人。'],
    skillsPreview: [
      { slot: '普攻', name: '萬象生輝', desc: '操縱玄機方陣引爆「活字心鎖」產生全場導電波紋' },
      { slot: 'S1', name: '步月回心', desc: '化為心狐高速繞後回血，滿照臨之心放《萬障連衡》' },
      { slot: '絕招', name: '萬象神宮', desc: '一段展開神宮結界，二段《萬火懸天》傾瀉全屏雷火' },
    ],
  },
  {
    id: 'camellya',
    cardKey: 'card_camellya',
    name: '椿',
    faction: 'WuWa',
    factionLabel: '《鳴潮》動作身法派',
    element: '湮滅',
    weapon: '迅刀「白椿 / 紅椿」',
    roleTag: '藤蔓懸空陀螺狂戰',
    playable: false,
    previewOnly: false,
    themeColor: 0xe11d48,
    accentColor: 0xfb7185,
    summary: '白椿地面突刺 ⇄ 紅椿藤蔓吊掛 360° 懸空旋轉絞殺，高風險高頻切碎地面與中空敵群。',
    mechanicsGuide: ['長按普攻在紅椿態維持高速陀螺花瓣旋斬，集滿紅椿・蕾高躍施放《一日花》。'],
    skillsPreview: [
      { slot: '普攻', name: '育種 ⇄ 紅椿', desc: '突刺連擊與藤蔓懸空 360° 花瓣旋斬無縫切換' },
      { slot: 'S1', name: '輪舞', desc: '射出緋紅藤蔓貼近目標並切換白／紅雙姿態' },
      { slot: '絕招', name: '芳華綻燼', desc: '滿屏荊棘藤蔓綑綁中心引爆黑紅血色山茶花核爆' },
    ],
  },

  // HSR 4 slots
  {
    id: 'huohua',
    name: '火花',
    faction: 'HSR',
    factionLabel: '《崩鐵》命途規則派',
    element: '火・歡愉',
    weapon: '拍手器自拍手杖',
    roleTag: '純地面煙火＆隊伍爆傷輔',
    playable: true,
    previewOnly: false,
    portraitKey: 'portrait_huohua',
    cardKey: 'card_huohua',
    standKey: 'stand_huohua',
    themeColor: 0xfb7185,
    accentColor: 0xfacc15,
    summary: '純地面歡愉舞台主場！短按滑鏟留下全息直播鏡頭瞬移拉扯，長按轉盤賭出【紅紅火火】連放技能，笑點越疊越強，開大展開 7 秒聚光燈狂歡結界！',
    mechanicsGuide: [
      '被動【笑點越瘋越強】：極限閃避（「好活！」）與技能命中疊笑點（上限 20），傷害最高 +35%、爆炸特效與範圍即時膨脹至 1.22×！',
      '【S1 短按設陷／長按轉盤】：短按 S1 滑鏟留下 1.5s 自爆全息鏡頭並瞬移回原位＋獲 2 發聚光火焰光束；長按 S1 抽轉盤（獨立 6s CD）賭【紅紅火火】（下 2 次技能免資源短 CD）或【恍恍惚惚】（5s 護盾霸體＋全場緩速干擾）！',
      '【必殺技 → 7s 狂歡結界】：錄影紅框時停 → 4 分身衝場丟煙火 → 巨型兔頭驚喜盒砸地，消耗全笑點爆發後留下 7 秒「狂歡結界」（地板持續冒煙火＋所有普攻強制轉為遠程聚光燈火焰光束）！',
    ],
    skillsPreview: [
      { slot: '普攻', name: '聚光／道具組', desc: '常態 4 段歡愉道具組；持【好活當賞】或狂歡結界內強制化為遠程「聚光燈火焰光束」＋兩側爆炸' },
      { slot: 'S1', name: '設陷／轉盤', desc: '短按滑鏟留 1.5s 自爆全息鏡頭並瞬移回位；長按抽轉盤賭【紅紅火火 2 次連發】或【恍恍惚惚 5s 護盾】' },
      { slot: 'S2', name: '好戲返場', desc: '觸發 SIGNAL OVERLOAD 轟出 10 連彈跳煙火（滿 10 笑點加碼 12 連＋增傷）並獲 2 發聚光彈' },
      { slot: '絕招', name: '萬我狂歡', desc: '錄影紅框時停＋4 分身衝場轟炸＋巨型禮盒砸地，消耗全笑點後展開 7s 地板煙火「狂歡結界」' },
    ],
  },
  {
    id: 'silverwolf_999',
    name: '銀狼 LV.999',
    faction: 'HSR',
    factionLabel: '《崩鐵》命途規則派',
    element: '虛數・歡愉',
    weapon: '雙像素光刃＆街機',
    roleTag: '街機百段彈射對單主C',
    playable: false,
    previewOnly: true,
    portraitKey: 'portrait_silverwolf_999',
    cardKey: 'card_silverwolf_999',
    themeColor: 0x818cf8,
    accentColor: 0x22d3ee,
    summary: '滿級形態原畫已入庫！累積隱藏分開啟復古 8-bit 電玩結界，普攻變為跨波次保留的 100 段折返彈射與盲盒抽獎。',
    mechanicsGuide: [
      '隱藏分系統：全隊產笑點時等量轉化，達 60 點開啟《獎勵關：狼尊時刻》並全場跳字像素化。',
      '跨波次彈射不浪費：若當前波次清空仍有剩餘彈射段數，將保留至下一波繼續打出！',
    ],
    skillsPreview: [
      { slot: '普攻', name: 'Shoot屬性', desc: '雙像素光刃＋數位彈丸；長按擲怪味豆產笑點，空中斜射拉扯' },
      { slot: 'S1', name: '大爆發', desc: '全屏數位掃描波一口氣為全隊產出 5 點笑點暖機' },
      { slot: 'S2', name: '操作回放', desc: '常態急疊 +15 隱藏分；結界態升級為 6 段崩壞級數位彈射' },
      { slot: '絕招', name: '狼尊時刻', desc: '戰場切換霓虹電玩網格結界，打出百段彈射與頭號補給盲盒' },
    ],
  },
  {
    id: 'danheng_il',
    cardKey: 'card_danheng_il',
    name: '丹恆·飲月',
    faction: 'HSR',
    factionLabel: '《崩鐵》命途規則派',
    element: '虛數・毀滅',
    weapon: '雲吟水槍',
    roleTag: '站樁 3 珠全屏蒼龍穿甲',
    playable: false,
    previewOnly: false,
    themeColor: 0x2dd4bf,
    accentColor: 0xfacc15,
    summary: '消耗 1–3 顆「逆鱗」龍珠將普攻蓄階至全屏 7 段貫穿《盤拏耀躍》，無視重盾減傷並禁錮破韌目標。',
    mechanicsGuide: ['S1 每點一次亮起 1 顆龍珠（最多 3 珠），蓄滿轟出全遊戲最強直線穿甲水炮。'],
    skillsPreview: [
      { slot: '普攻', name: '澤芝 / 盤拏', desc: '依龍珠數依序升級瞬華、天矢陰與 7 段蒼龍穿甲炮' },
      { slot: 'S1', name: '龍力自在', desc: '點亮懸浮龍珠改寫下次普攻，提供短暫蓄階霸體' },
      { slot: '絕招', name: '劫水濯世', desc: '水平巨型青玉蒼龍貫穿全場 3 段破韌並補滿 2 層逆鱗' },
    ],
  },
  {
    id: 'aha',
    cardKey: 'card_aha',
    name: '星神☆阿哈',
    faction: 'HSR',
    factionLabel: '《崩鐵》命途規則派',
    element: '量子・歡愉',
    weapon: '星神舞台權杖',
    roleTag: '歡愉升格＆滿月真傷核輔',
    playable: false,
    previewOnly: false,
    themeColor: 0xf472b6,
    accentColor: 0xfef08a,
    summary: 'Stage 4 終局隱藏解鎖角色！標記搭檔為「歡愉令使」、記帳 25%「歡愉負債」並開啟《歡愉萬相》讓全隊升格。',
    mechanicsGuide: ['集滿 8 點願力升起巨型微笑滿月舞台，使火花與銀狼 LV.999 觸發超規格原作連動！'],
    skillsPreview: [
      { slot: 'S1', name: '阿哈認證™', desc: '召喚後台搭檔幻影全體追擊並賦予【歡愉令使】增幅' },
      { slot: 'S2', name: '微笑滿月', desc: '清算敵人頭頂 20% 累積總傷真實傷害與歡愉負債' },
      { slot: '絕招', name: '宇宙笑點爆炸', desc: '展開世紀末魔術劇院舞台，啟動 12s 全隊【歡愉萬相】升格' },
    ],
  },
];

export const PLAYABLE_CHARACTER_IDS: readonly CharacterId[] = ['qingxiao', 'huohua', 'chisa'];

export const STAGE_CATALOG: readonly StageCatalogEntry[] = [
  {
    id: 'stage1_mengzhou',
    title: 'Stage 1｜瑝瓏・夢州：玄方城 → 夢樞天羅',
    shortTitle: 'Stage 1 · 玄方城',
    factionTheme: '《朧村正》式 9 房連通箱庭（含茶寮信標・百傀魔窟・阿哈暗室）',
    wavesCount: 5,
    playable: true,
    bossName: '天傀劫煞・無瑕的末途',
    summary: '連通雲海棧橋、巡霄垂直豎井、雙界茶寮信標與【百傀夜行魔窟】的立體箱庭；以千咲巨剪裁開命弦封印、火花轟開塗鴉暗牆奪取專屬遺物！',
    accentColor: 0x38f2d1,
  },
  {
    id: 'stage2_duomension',
    title: 'Stage 2｜二相樂園：二維市 → 慶典列車頂',
    shortTitle: 'Stage 2 · 二維市',
    factionTheme: '《崩鐵》波普霓虹純境',
    wavesCount: 4,
    playable: false,
    bossName: '合金機鎧・帕姆王',
    summary: '海原電視塔、塗鴉波普街與慶典列車車頂高速奔襲戰（預定 Phase 5 實裝）。',
    accentColor: 0xfb7185,
  },
  {
    id: 'stage3_rift',
    title: 'Stage 3｜雙界時隙：穗波市 × 鱗淵境',
    shortTitle: 'Stage 3 · 雙界時隙',
    factionTheme: '鳴潮 × 崩鐵跨界重疊區',
    wavesCount: 4,
    playable: false,
    bossName: '無歸的謬誤（建木侵蝕形態）',
    summary: '琥珀櫻花廢都穗波市與仙舟建木根系交匯，千咲、椿與飲月聯合迎戰高防金人與殘象。',
    accentColor: 0xc084fc,
  },
  {
    id: 'stage4_starship',
    title: 'Stage 4｜點星船「瞬息歡愉」・星海大劇院',
    shortTitle: 'Stage 4 · 星海大劇院',
    factionTheme: '終局高難／隱藏星神解鎖關',
    wavesCount: 4,
    playable: false,
    bossName: '耽溺神顱 ＆ 火花大會@Official',
    summary: '全 9 人流派終極考驗舞台，首次通關解鎖隱藏終局角色【星神☆阿哈】。',
    accentColor: 0xe8c77b,
  },
];

export const RELAY_BREW_CATALOG: readonly RelayBrewSpec[] = [
  {
    id: 'mengzhou_cloud_tea',
    name: '夢州玉露雲霧清茶',
    icon: '🍵',
    factionTag: '鳴潮共鳴特調',
    shortBadge: '🍵 雲霧清茶',
    desc: '全隊立即回復 35% 生命；極限閃避額外再補 +15 共鳴能量，且閃避回充加快 25%。',
    accentColor: 0x38f2d1,
    healRatio: 0.35,
    startEnergyBonus: 15,
    damageMult: 1.08,
    breakMult: 1.12,
    dashRechargeMult: 1.25,
    perfectDodgeEnergyBonus: 15,
  },
  {
    id: 'elation_fizz_soda',
    name: '二相歡愉跳跳蘇打',
    icon: '🍹',
    factionTag: '崩鐵歡愉特調',
    shortBadge: '🍹 歡愉蘇打',
    desc: '下場戰鬥開局直充 +40 共鳴能量；全隊攻擊傷害 +18% 且對敵人削韌效率 +20%。',
    accentColor: 0xfb7185,
    healRatio: 0.15,
    startEnergyBonus: 40,
    damageMult: 1.18,
    breakMult: 1.2,
    dashRechargeMult: 1.0,
    perfectDodgeEnergyBonus: 5,
  },
  {
    id: 'jade_resonance_brew',
    name: '玄方天工破甲冰萃',
    icon: '💠',
    factionTag: '雙界調和配方',
    shortBadge: '💠 天工冰萃',
    desc: '重構武器破韌效率大增 +35%，閃避充能加快 20% 並於開局回復 25% 隊伍生命。',
    accentColor: 0xe8c77b,
    healRatio: 0.25,
    startEnergyBonus: 20,
    damageMult: 1.12,
    breakMult: 1.35,
    dashRechargeMult: 1.2,
    perfectDodgeEnergyBonus: 8,
  },
  {
    id: 'star_rail_espresso',
    name: '星穹列車濃縮特飲',
    icon: '☕',
    factionTag: '星海躍遷配方',
    shortBadge: '☕ 列車特飲',
    desc: '爆發流專屬！全隊總傷害 +24%，開局獲得 +30 共鳴能量，快速開啟雙人大招輪轉。',
    accentColor: 0xc084fc,
    healRatio: 0.2,
    startEnergyBonus: 30,
    damageMult: 1.24,
    breakMult: 1.1,
    dashRechargeMult: 1.1,
    perfectDodgeEnergyBonus: 6,
  },
];

export const MANUAL_BASIC_ITEMS: readonly ManualItemSpec[] = [
  {
    badge: '搖桿 / A·D',
    title: '浮動虛擬搖桿移動',
    detail: '點擊左半螢幕任意位置即可生成浮動搖桿控制左右奔跑與轉向；單手滑動即可貼近或拉開身位。',
    accentColor: 0x38f2d1,
  },
  {
    badge: '攻 / 長按 J',
    title: '連段普攻與長按重擊',
    detail: '連點普攻打出角色專屬 4 段連招；長按 0.35s 觸發特殊重擊（清宵踏劍挑空／火花彩帶禮炮），空中亦可下拍擊落。',
    accentColor: 0x38bdf8,
  },
  {
    badge: '閃避 2 層 / K',
    title: '雙充能閃避 ＋ ⚡反擊! 視窗',
    detail: '擁有 2 層閃避充能（約 1.1s 回充 1 層）；在敵方紅白預警瞬間閃避觸發子彈時間並立即返還 1 層充能，同時主攻擊鈕化為金紅「⚡反擊!」，點擊立即發動高傷突襲反擊。',
    accentColor: 0xe8c77b,
  },
  {
    badge: '⇄ 切換 / Q',
    title: '變奏入場 ⇄ 延奏離場協奏',
    detail: '點擊右緣「⇄ 切人卡」立即讓副手施放變奏入場技銜接連段，退場角色同步給予全隊短時間延奏增傷 Buff。',
    accentColor: 0xfb7185,
  },
];

export const MANUAL_ENEMY_ITEMS: readonly ManualItemSpec[] = [
  {
    badge: '紅白預警 < < <',
    title: '普通危險前搖（推薦極限閃避）',
    detail: '出現紅白方向箭頭或紅圈時代表敵人即將重擊或突進，看準起手按閃避即可觸發極限閃避＋「⚡反擊!」窗口。',
    accentColor: 0xf43f5e,
  },
  {
    badge: '金光 ✦可彈刀',
    title: '紅光決鬥者必殺連斬（推薦正面迎擊彈刀）',
    detail: '當敵人紅白箭頭中閃出金色「✦可彈刀」瞬間按下普攻或技能即可觸發 PARRY 彈刀：巨額削韌、時間頓幀與回滿大量共鳴能量！',
    accentColor: 0xfacc15,
  },
  {
    badge: '高空盤旋・空裔',
    title: '空中機動單位（擊落墜地對策）',
    detail: '使用清宵二段跳／浮聲凌霄，或以火花「空中拍掌下拍波 / 普攻 2 段斜飛撲克 / S2 返場」擊中皆可出現金色「擊落!」墜地並延長 3 秒破韌倒地。',
    accentColor: 0x38bdf8,
  },
  {
    badge: '正面重盾 / 後排狙擊',
    title: '減傷重盾衛士 ＆ 治療狙擊師',
    detail: '重盾衛士正面減傷 70%，建議雙閃避繞背背刺或積攢破韌條；後排狙擊師躲在角落蓄力狙擊並替友軍補血，請優先拉黑或切入打斷。',
    accentColor: 0xc084fc,
  },
];

export function getRosterEntry(id: RosterCharacterId): RosterCharacterEntry {
  return ROSTER_CATALOG.find((c) => c.id === id) ?? ROSTER_CATALOG[0];
}

export function getStageEntry(id: string): StageCatalogEntry {
  return STAGE_CATALOG.find((s) => s.id === id) ?? STAGE_CATALOG[0];
}

export function getDuoSynergyText(leadId: RosterCharacterId, subId: RosterCharacterId): string {
  const pair = [leadId, subId].sort().join('+');
  if (pair === 'huohua+qingxiao') {
    return '跨界連攜：清宵制空彈刀破韌 ⇄ 火花笑點全隊暴傷・煙火清群（協奏增傷 +20%）';
  }
  if (pair === 'chisa+huohua') {
    return '跨界連攜：千咲紅弦聚怪＋虛無絞痕無視 18% 防禦 ⇄ 火花聚光光線炮＆脫手巨剪合軸回血！';
  }
  if (pair === 'chisa+qingxiao') {
    return '雙劍刃合軸：千咲脫手巨剪回血＋無視 18% 防禦破盾 ⇄ 清宵仙身萬劍制空收割！';
  }
  const lead = getRosterEntry(leadId);
  const sub = getRosterEntry(subId);
  return `跨界連攜：${lead.name}（${lead.roleTag}） ⇄ ${sub.name}（${sub.roleTag}）`;
}
