---
project_name: "Cross-IP 2D Side-Scrolling Action RPG (Vanillaware Style)"
engine: "Phaser 3.80+ (TypeScript + Vite)"
target_platform: "Mobile Landscape Forced (16:9 - 20:9 Multi-Touch) + PC Keyboard Debug"
ai_dev_agent: "Google Antigravity (Gemini)"
art_pipeline: "Nano Banana (Base Art / VFX / Parallax / Prop Atlas) + GitHub Actions sprite-gen (Aseprite JSON + Atlas)"
art_style: "Vanillaware / ATLUS Painterly Gouache, 2.5-Head Chibi (@vanillaware_chibi_hd)"
---

# 跨界橫向動作遊戲企劃書（Phaser 3 完整開發總規格書）

本文件為新 GitHub Repository 的單一真相來源（Single Source of Truth），供 **Google Antigravity（程式開發）** 與 **Nano Banana + GitHub Actions `sprite-gen`（美術自動化管線）** 直接讀取執行。

## 一、 專案技術底座與 GitHub Repo 架構（Phaser 3 + TypeScript + Vite）

### 1. 技術選型與核心規格

* **框架與建置**：**Phaser 3.80+ / TypeScript / Vite**（開發期享有嚴格型別檢查，打包後為純靜態 HTML+JS，可直接部署至 GitHub Pages 供手機瀏覽器即開即玩）。
* **渲染與解析度**：`Phaser.AUTO`（優先 WebGL）；基準邏輯解析度 `1280×720`（16:9），搭配 `Phaser.Scale.ENVELOP` 或 `FIT` 適配 `20:9` 手機全面屏，所有互動 UI 錨點鎖定於安全區（Safe Area）。
* **手機端強制橫屏鎖定（Landscape Enforcement）**：
  * 僅允許橫屏遊玩。進入全螢幕時嘗試呼叫 `screen.orientation.lock('landscape')`。
  * 針對不支援鎖定 API 的行動瀏覽器（如 iOS Safari），於 `index.html` 透過 CSS `@media (orientation: portrait)` 與 JS `resize / orientationchange` 事件偵測直屏狀態；一旦偵測為直屏，立即顯示全螢幕半透明遮罩提示「請將手機橫置以繼續遊玩」，並自動暫停當前進行中的 Phaser 場景與音效，轉回橫屏後無縫恢復。
* **多點觸控（Mobile-First）**：啟動時強制開啟 `this.input.addPointer(2)`（至少支援 3 點同時觸控），確保左手操作虛擬搖桿時，右手可同時連點普攻、跳躍或閃避。
* **多場景架構（Scene Architecture）**：
  1. `BootScene`：初始化螢幕比例、註冊橫直屏監聽、讀取本地存檔（LocalStorage / IndexedDB）。
  2. `PreloadScene`：載入共用 UI、音效、JSON 設定檔與進度條。
  3. `HubScene`（據點／局外養成）：編隊（選 2 位出戰角色）、角色升級、裝備／料理整備、關卡選擇、**圖鑑（Codex）**與**成就（Achievements）**入口。
  4. `BattleScene`（核心戰場）：多層視差背景＋物件圖集裝飾、角色與敵人精靈圖集（Arcade Physics）、戰鬥狀態機、攻擊判定框（Physics Zone）、鏡頭震動與頓幀。
  5. `HUDScene`（獨立疊加層）：固定繪製血條、能量條、虛擬搖桿、弧形技能按鍵、切人鍵、必殺技 Cut-in 橫幅與即時成就彈窗（Toast）。
  6. `ResultScene`（結算與局內選卡）：通關評價（S/A/B/C）、掉落素材、成就進度結算與返回據點。

### 2. GitHub Repository 標準目錄結構

```text
/project-root
├── /.github/workflows/
│   └── sprite-gen.yml               # 自動化精靈圖集／物件切格生成管線（完整原始碼見第八章）
├── /input/                          # 存放 Nano Banana 生成的底圖（角色、敵人、背景物件網格）
├── /public/assets/
│   ├── /characters/{char_id}/       # sprite-gen 產出：sprite-sheet-alpha.png + aseprite.json
│   ├── /enemies/{enemy_id}/         # 雜兵與 Boss 精靈圖集：sprite-sheet-alpha.png + aseprite.json
│   ├── /vfx/                        # 獨立刀光與屬性特效圖集（純黑底 #000000，Phaser ADD 疊加混合）
│   ├── /cutins/{char_id}_ult.png    # 必殺技橫幅特寫 (1280x360)
│   ├── /parallax/{stage_id}/        # 多層視差底圖 + 靜態／動態「背景物件圖集 (Prop Atlas)」
│   ├── /ui/                         # 頭像、技能圖示、虛擬按鍵、圖鑑／成就徽章
│   └── /audio/                      # BGM、斬擊、彈刀、破韌、UI 與成就解鎖音效
├── /src/
│   ├── /scenes/                     # Boot / Preload / Hub / Battle / HUD / Result / Codex / Achievements
│   ├── /core/                       # CombatManager、ParallaxBuilder、Hitstop、ObjectPool、SaveManager、AchievementManager
│   ├── /input/                      # VirtualJoystick、ActionButtons、InputBuffer (0.15s)
│   ├── /entities/                   # PlayerStateMachine、EnemyAI、BossPhaseController
│   └── /data/
│       ├── characters.json          # 9 位角色數值、冷卻、倍率配置
│       ├── enemies.json             # 敵人與 Boss 數值、AI 行為、精靈圖集鍵值
│       ├── frame_data.json          # 各招式 Hitbox 觸發幀、VFX 生成點與取消窗口
│       ├── stages.json              # 關卡波次、多層視差與物件圖集擺放座標
│       ├── upgrades.json            # 局內祝福卡與局外養成數值表
│       ├── codex.json               # 圖鑑條目（角色、敵人、Boss、祝福、飾品）
│       └── achievements.json        # 成就條件、獎勵與解鎖邏輯
├── index.html                       # 內含手機直屏「請橫置螢幕」遮罩與安全區樣式
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 二、 核心玩法與手機端操作設計

### 1. 三大設計支柱

1. **油畫級橫向動態美學**：2.5 頭身厚塗角色搭配 **5 層視差捲軸 ＋ 動態物件圖集** 與發光刀光 VFX，重現 Vanillaware（《奧丁領域》、《朧村正》）的華麗手繪氛圍。
2. **精簡按鍵、高上限連段**：鎖定「1 套普攻 + 2 技能 + 1 必殺」佈局，透過**長按挑空、二段跳空戰、閃避取消後搖、雙人協奏切人**創造流暢動作體驗。
3. **跨作戰鬥機制融合**：結合《崩鐵》的**韌性條擊破（Break）**與《鳴潮》的**極限閃避（時停）／紅光彈刀（Parry）**。

### 2. 手機橫屏操作規範（兼顧 PC 鍵盤除錯）

* **左手區（移動）**：非固定式**浮動虛擬搖桿**（點擊左半屏任意處生成），支援左右移動與自動奔跑（PC 對應：`A / D`）。
* **右手區（弧形按鍵組）**：
  * **普攻（ATK，最大核心鍵）**：連點打出 4 段地面／3 段空中連擊；**長按 0.35 秒**自動發動挑空技（地面）或下墜重擊（空中）（PC 對應：`J`）。
  * **閃避（Dash）**：短距離無敵位移，成功閃避攻擊觸發 **1.5 秒子彈時間** 並回復 15 點必殺能量（PC 對應：`Shift` / `K`）。
  * **跳躍（Jump）**：支援二段跳與空中衝刺（PC 對應：`Space`）。
  * **技能一（S1，短 CD 5–8s）**：起手、位移突進、聚怪或掛印記，可取消普攻後搖（PC 對應：`U`）。
  * **技能二（S2，中 CD 10–14s）**：核心輸出、召喚物協戰或切換強化形態（PC 對應：`I`）。
  * **必殺技（ULT，滿 100 能量）**：觸發 0.8 秒時停與全屏 Cut-in 橫幅特寫，打出高倍率破韌終結技（PC 對應：`O`）。
  * **雙人切人鍵（Tag，右上角副手頭像）**：2 人小隊無縫切換，切人時副手自動發動一次「入場變奏技」銜接連段（PC 對應：`Q`）。

### 3. 手感反饋參數（Game Feel）

* **智能朝向與緩衝**：攻擊時自動鎖定最近敵人方向；提供 **0.15 秒輸入緩衝（Input Buffering）**，手機連招不卡手。
* **頓幀（Hitstop）**：輕擊 `35ms`、重擊 `75ms`、破韌／彈刀／必殺 `140ms`。
* **視覺反饋**：怪物受擊瞬間套用白色 Tint 閃白 `2 幀`；彈反／危險大招同時在敵人與玩家頭頂出現高對比紅／金十字閃光預警；高速衝刺生成半透明殘影（Ghost Trail）。

## 三、 9 位角色完整技能組（1 普攻 + 2 技能 + 1 必殺）

### 【《崩壞：星穹鐵道》陣營】

| 角色 (ID) | 戰鬥定位 | 一套普攻（連點 / 長按） | 技能一（短 CD / 起手） | 技能二（中 CD / 核心機制） | 必殺技（Cut-in 全屏演出） | 
| ----- | ----- | ----- | ----- | ----- | ----- | 
| **龍丹** (`danheng_il`) | 重裝爆發／中遠程貫穿 | 雲吟水槍 4 段連擊；**長按**消耗「逆鱗」1–3 段蓄力釋放水龍貫穿 | **龍力自在**：快速位移並立刻補充 2 層逆鱗，短暫霸體 | **蒼龍迴旋**：水龍環繞挑空敵人並吸附周圍小怪 | **蒼龍濯世**：巨型青龍破土騰空再俯衝橫掃全場，高額破韌並回滿逆鱗 | 
| **銀狼 Lv.999** (`silverwolf_999`) | 高速彈射／連擊變身 | 像素拳與光束 4 段連擊；空中斜向下傾瀉像素彈幕 | **頭號補給盲盒**：投擲像素盲盒隨機炸出冰凍／雷擊並減防 | **數據駭入·超頻**：瞬移至敵後疊加「隱藏分」，大幅提升攻速移速 | **獎勵關·狼尊時刻**：切換霓虹介面，10 秒內普攻化為高速百段彈射光雨 | 
| **火花** (`sparkle_live`) | 歡愉連攜／範圍轟炸 | 舞台魔術道具與火焰彈 4 段連擊；技能後強化為範圍爆裂焰 | **尖叫！火花花連線中**：架起全息直播框前衝並產生「笑點」 | **信號溢出·好戲返場**：轉動歡愉輪盤向全場拋射追蹤煙火炸彈 | **人設萬花筒**：彈幕刷屏，巨型煙火禮盒炸開，全隊增暴傷並引爆全場笑點 | 
| **星神·阿哈** (`aha`) | 隱藏樂子神／極致整活 | 懸浮笑臉面具輪流砸擊、拍手衝擊波 4 段（卡通彈性） | **歡愉惡作劇**：隨機丟出巨型香蕉皮／假炸彈／鐵砧使敵人滑倒暈眩 | **阿哈時刻**：6 秒內改寫戰場規則（隨機加速／變大／彩帶炸彈），我方無敵盾 | **宇宙級大笑話**：背景巨大化掀翻橫向地面（鏡頭劇烈震動），全屏笑臉流星真傷 | 

### 【《鳴潮》陣營】

| 角色 (ID) | 戰鬥定位 | 一套普攻（連點 / 長按） | 技能一（短 CD / 起手） | 技能二（中 CD / 核心機制） | 必殺技（Cut-in 全屏演出） | 
| ----- | ----- | ----- | ----- | ----- | ----- | 
| **穗穗** (`suisui`) | 雙形態水墨大輔／控場 | 4 段水墨雨刃連擊（第 3 段聚怪、第 4 段「霜漸」減速） | **撥雲見霧**：化作水霧位移並留下「山河水境」增傷領域 | **濯雨時切換**：進入強化形態 10 秒，高抗打斷並將普攻化為大範圍水墨劍雨 | **淥水盈盈·仙游碧落**：水墨山河卷軸展開，傾盆甘霖凍結敵人並全隊回血增傷 | 
| **清宵** (`qingxiao`) | 氣動御劍大C／空戰王者（專武：`雲琅`） | **化弦為劍**：冰藍靈劍 4 段流暢劍舞＋第 4 段貫穿劍氣；**長按**踏劍升空浮空連擊／空中墜劍 | **浮聲一剎・凌霄**：突進拉近身位並放出 3 道追蹤飛劍標記敵人 | **無相心劍・曇體仙身**：進入 8 秒仙身形態（**護體劍光**減傷 60%＋普攻同步發射心劍飛刃） | **天光雲影滄瀾興**：御劍凌空撫琴，0.72 秒時停 Cut-in＋雲海背景＋14 道青金飛劍斜插洗地 | 
| **心** (`xin`) | 導電雙模態／機關爆發 | 音感儀與雷電機關刃 4 段中距離切割，第 4 段留下導電分身 | **機關雷閃**：與分身互換位置並引爆路徑電磁弧光 | **雙模態切換（同奏／電磁）**：「同奏」分身協同攻擊；「電磁」機關刃高頻落雷 | **歲主權能·萬家燈火**：巨大狐影與金色法陣籠罩全場，降下數道超載雷柱 | 
| **千咲** (`chisa`) | 剪刀電鋸雙態／攻輔一體 | 剪刀 4 段交叉斬擊；電鋸形態下長按持續絞殺 | **解弦之眼**：張開巨剪突進聚怪並掛「虛無絞痕」減防，可空中施放 | **齒軌輪回（電鋸開啟）**：巨剪變形電鋸，攻擊附帶吸附、護盾與巨額破韌 | **即刻·歸無**：巨型湮滅剪刀橫貫畫面「喀嚓」剪斷空間，高額傷害並全隊回血 | 
| **椿** (`camellya`) | 高速旋轉／滯空藤蔓壓制 | 迅刀＋紅椿藤蔓 4 段狂舞；空中可藤蔓吊掛持續旋轉斬擊 | **紅椿盛放**：射出緋紅藤蔓拉近敵我，立刻進入「懸空紅椿」狀態 | **一日花·狂舞**：原地或空中高速旋轉成紅黑花瓣龍捲風，多段切割並吸血 | **盛綻的執念**：滿屏荊棘與血紅山茶花綻放，毀滅性湮滅衝擊波撕裂範圍敵人 | 

### 【清宵（`qingxiao`）視覺錨點與技能分鏡定案】

* **視覺錨點（AI 產圖與特效一致基準）**：
  * **外觀**：天藍色長髮隨風飄逸，額前半透明青玉龍角，神情冷靜內斂、藍紫雙眸；白藍相間國風仙俠改良短裙，金色細紋＋半透明青綠色流光飄帶。
  * **武器與手勢**：右手持修長晶瑩青玉迅刀（專武 **「雲琅」**，翡翠雲紋護手＋白玉劍鞘），左手常結道家雙指 **「劍訣」** 手印。
  * **色彩與粒子基調**：青翠綠、琉璃藍、銀白劍氣，搭配水墨暈染雲霧波紋與青金色琴弦光絲。
* **技能分鏡規格**：
  1. **化弦為劍（4 段雙式切換）**：第 1、4 段「藏劍式」（凌空撥弦，半空浮現青金琴弦光絲與透明音波漣漪，第 4 段迸發密集青白劍氣）；第 2、3 段「執劍式」（高速交叉連斬，青翠新月風刃拖尾）。
  2. **浮聲一剎（行罰／凌霄）與御劍飛行**：地面獨立施放為「行罰」（推射琴音氣勁＋水墨聲波環）；連擊第 2/3 段或空中施放自動切換為「凌霄」（騰空挑斬並進入腳踏青玉飛劍的「御劍飛行」姿態）。
  3. **無相心劍・曇體仙身 ＋ 終結技「天鈞蕩煞」**：開啟仙身時青金琴弦向內收束、青白光爆並展開環繞護體飛劍（60% 護體劍光減傷）；仙身期間長按普攻（或再次點擊技能二）施放 **「天鈞蕩煞」**——垂直貫穿地面的巨大青玉琉璃巨劍虛影＋金色符文陣＋水墨氣浪。
  4. **天光雲影滄瀾興（3 節拍 2.5s 大招演出）**：`0.0–0.8s` 意境特寫 Cut-in（台詞：「寒光，渡盡寰塵」）→ `0.8–1.6s` 御劍騰空、空間裂開青玉光紋、天幕整排飛劍列陣蓄勢齊指下方 → `1.6–2.5s` 密集流星劍雨傾盆而下＋超巨型光劍貫穿天地轟然墜落＋滄瀾青白氣浪。

## 四、 關卡循環、局內成長、局外養成、圖鑑與成就系統

### 1. 單局核心循環（Core Loop）

1. **據點整備（Hub）**：選擇 2 名出戰角色（主 C ＋ 副 C/輔助）、裝備飾品、可選擇吃 1 道「營地料理」獲得單局 Buff（致敬 Vanillaware 特色）。
2. **分段式戰場（3–4 個區域）**：進入區域 → 鎖定邊界 → 清理 2 波敵人 → 解鎖前進至下一張視差風景區。
3. **區域間局內成長（三選一祝福）**：每清完一個區域，彈出 **3 張隨機祝福卡**，僅於本局生效（例：「極限閃避時停延長 1 秒並降下雷擊」、「技能一冷卻縮短 30%」、「連擊超過 30 暴擊率 +25%」）。
4. **關卡 Boss 戰**：關卡盡頭迎戰巨型手繪 Boss（2 階段轉換、紅光可彈反大招、破韌倒地輸出窗口）。
5. **結算（Result）**：依通關時間、最高連擊、受傷次數評定 S/A/B/C，發放「星聲結晶」並即時觸發圖鑑與成就更新。

### 2. 局外成長系統（Meta Progression，純單機本地存檔）

* **角色解鎖（無課金里程碑制）**：初始解鎖 **清宵** 與 **龍丹**；「星神·阿哈」透過隱藏歡愉彩蛋成就解鎖；其餘角色透過通關指定關卡或消耗通關貨幣解鎖。
* **角色等級與突破（Lv.1 → Lv.50）**：消耗「星聲結晶」提升基礎 HP、攻擊力與破韌效率。
* **技能天賦強化（Lv.1 → Lv.5）**：分別強化普攻、技能一、技能二、必殺技倍率與冷卻。
* **裝備／聲骸飾品（2 格欄位）**：通關掉落不同詞條飾品（如「攻速+15%」、「開局必殺能量+50%」、「破韌傷害+30%」）。

### 3. 圖鑑系統（Codex / Encyclopedia）

在 `HubScene` 內建圖鑑介面，支援**收集進度百分比**與**首次解鎖領取獎勵（星聲結晶）**：

* **角色圖鑑**：展示已解鎖角色的 2.5 頭身高清立繪、必殺技 Cut-in 鑑賞、技能倍率詳解、跨界設定小傳，以及**動作預覽器**（可直接點擊播放該角色的 `idle / run / attack / ult` 精靈動畫）。
* **敵人與 Boss 圖鑑**：首次擊敗敵人後解鎖，顯示敵人精靈動畫、血量／韌性弱點、紅光彈反時機提示與累計擊殺數。
* **祝福與飾品圖鑑**：記錄曾經在局內選取過的肉鴿祝福卡與掉落飾品，方便玩家研究流派（Build）。

### 4. 成就系統（Achievements）

由 `AchievementManager` 監聽戰鬥與養成事件，達成時在 `HUDScene` 右上方滑出**成就解鎖彈窗（Toast）**，並可於 `HubScene` 領取貨幣、稱號或隱藏角色：

* **戰鬥技巧類**：
  * *「劍舞連綿」*：單場達成 50 / 100 連擊（Combo）。
  * *「子彈時間大師」*：累計觸發 20 次極限閃避。
  * *「滴水不漏」*：單次 Boss 戰成功紅光彈刀（Parry）3 次且無傷通關。
* **角色與流派類**：
  * *「星海雙星」*：在 10 秒內使用「崩鐵＋鳴潮」雙人切人連攜擊破 Boss 韌性。
  * *「歡愉的盡頭」*：單局累積觸發 10 次隨機負面／正面惡搞效果（**解鎖隱藏角色：星神·阿哈**）。
* **收集與探索類**：
  * *「萬象博覽」*：圖鑑總收集率達 50% / 100%。
  * *「美食家」*：在據點品嚐過所有種類的營地料理。

## 五、 多層視差背景、物件圖集與敵人精靈圖集架構

為了兼顧 Vanillaware 級別的景深美感與手機 60 FPS 效能，**場景與敵人全面採用精靈圖集與物件圖集組裝**，不塞入單張超巨大背景圖。

### 1. 多層視差背景（5 Layer Parallax + Object/Prop Atlas）

由 `ParallaxBuilder.ts` 根據 `stages.json` 動態組裝，每一層設定不同的 `setScrollFactor()`：

| 圖層 | 捲動速度 (`scrollFactorX`) | 組成方式與資產規格 | 
| ----- | ----- | ----- | 
| **Layer 0：天空／星海遠景層** | `0.10` | `TileSprite` 無縫橫向循環底圖（天空、雲海、遠方霓虹天際線） | 
| **Layer 1：遠山／巨型建築層** | `0.30` | 遠景剪影圖層＋靜態物件圖集（Prop Atlas）擺放遠處古塔、巨型全息投影 | 
| **Layer 2：中景景觀層** | `0.60` | 透過**物件圖集（Prop Atlas）**與**動態物件精靈圖集**（使用 `sprite-gen` `slice_and_animate` 產出）擺放搖曳的古樹、飄動的燈籠、瀑布、霓虹招牌 | 
| **Layer 3：主戰場地面與平台層** | `1.00` | 地面拼接圖塊（Tile Atlas）＋ 角色與敵人所在平面 ＋ 可破壞裝飾物（箱子、花瓶） | 
| **Layer 4：前景景深遮擋層** | `1.25` | 物件圖集中的微暗草叢、柱子、漂浮光塵（Additive 粒子），快速掠過螢幕前方營造立體景深 | 

* **物件圖集生產管線**：用 Nano Banana 生成 `3×2` 或 `4×2` 的**背景物件網格圖**（綠幕 `#00FF00` 或品紅 `#FF00FF` 底色），再直接用 `sprite-gen.yml` 的：
  * `mode: slice_sheet` → 一鍵去背切出所有靜態裝飾物件打包成 `props_atlas.png` + JSON。
  * `mode: slice_and_animate` → 指定特定格子編號（如燈籠、傳送門、旗幟），自動幫靜態物件生成 4 幀循環動畫！

### 2. 敵人與 Boss 精靈圖集規格

* **全數採用 `sprite-gen`（`direction_mode: single`）生成**：與主角相同，只生成朝右單面並輸出 `sprite-sheet-alpha.png` + `aseprite.json`，Phaser 3 直接用 `this.load.aseprite()` 載入。
* **雜兵動作精簡（省顯存與 API 費）**：`states: idle,walk,attack,hurt`（每隻僅需 4 列，單格 `256x256`）。
* **巨型 Boss 規格**：單格放大至 `384x384` 或 `512x384`，`states: idle,walk,attack,skill1,hurt,death`，紅光彈反預警由程式在 Boss 攻擊前搖幀觸發疊加紅光 VFX。

## 六、 自動化美術管線與 Phaser 3 載入規範

### 1. 標準 3 步驟生產流程

1. **Step 1（Nano Banana 底圖）**：現有 IP 角色**必須上傳官方立繪作為 Image Reference**，套用已鎖定的 **`@vanillaware_chibi_hd`**，成品存入 `input/{char_id}_base.png`。
2. **Step 2（GitHub Actions `sprite-gen.yml`）**：
   * 角色動作：`mode: atlas`（或測試 `video` 模式）、`direction_mode: single`、`cell_preset: 384x256`（防止長劍／巨剪／長槍揮砍時角色縮水 40%）、`states: idle,run,jump,dash,attack,skill1,skill2,ult`、`make_preview_gif: true`。
   * 背景物件：`mode: slice_sheet`（靜態物件）或 `mode: slice_and_animate`（動態環境物件）。
3. **Step 3（Phaser 3 原生零計算載入）**：

```typescript
// preload()
this.load.aseprite(
  'qingxiao',
  'assets/characters/qingxiao/sprite-sheet-alpha.png',
  'assets/characters/qingxiao/aseprite.json'
);

// create()
this.anims.createFromAseprite('qingxiao'); // 自動建立 idle/run/jump/dash/attack/skill1/skill2/ult
const player = this.physics.add.sprite(300, 500, 'qingxiao');
player.play({ key: 'idle', repeat: -1 });
player.setFlipX(true); // 朝左移動直接鏡像翻轉
```

### 2. 完整資產清單（Asset Checklist）

| 資產類別 | 必備項目與規格 | 產出方式 | 
| ----- | ----- | ----- | 
| **主角群（9 位）** | 每位 1 套 `sprite-sheet-alpha.png` + `aseprite.json`（`384x256`）＋ 1 張 `1280×360` 必殺 Cut-in ＋ 1 張 `128×128` 頭像 | Nano Banana 底圖 → `sprite-gen` (`atlas` / `video`) | 
| **敵人與 Boss** | 每關 3 種雜兵（近戰、遠程、飛行/護盾）＋ 1 隻巨型 Boss（各 1 套 Aseprite 圖集） | Nano Banana 底圖 → `sprite-gen` (`single`) | 
| **多層視差與物件圖集** | 2 大主題（A. 仙舟羅浮×夢州雲海、B. 星穹霓虹×黑海岸廢墟）：每主題 1 張遠景天空、1 套地面拼接圖塊、1 套靜態物件圖集、2–3 個動態環境物件 | Nano Banana → `sprite-gen` (`slice_sheet` / `slice_and_animate`) | 
| **獨立戰鬥 VFX** | 弧形刀光（可改色）、命中火花、閃避殘影、紅／金彈反閃光、破韌碎裂波、水龍／劍雨／像素彈幕／紅椿花瓣（純黑底 `#000000`） | Nano Banana (`4×1` 黑底，Phaser `ADD` 混合) | 
| **UI 與圖鑑成就** | 浮動搖桿、弧形按鍵、血條／韌性條、祝福卡底框、圖鑑介面框、成就徽章與彈窗底圖 | Phaser Graphics ＋ Nano Banana 圖示 | 
| **音效與 BGM** | 輕／重斬擊、彈刀、破韌、極限閃避時停音、必殺低音、成就解鎖音效、據點／戰鬥／Boss BGM | 免版稅音效庫（Freesound / Pixabay） | 

## 七、 資料驅動 JSON 規範（供 Antigravity 直接建置）

### 1. `src/data/characters.json`（角色數值範本）

```json
{
  "qingxiao": {
    "name": "清宵",
    "faction": "WuWa",
    "baseStats": { "maxHp": 1000, "atk": 135, "moveSpeed": 340, "jumpForce": 620 },
    "skills": {
      "normal": { "animKey": "attack", "multipliers": [0.9, 1.0, 1.1, 1.6], "breakPower": 12 },
      "skill1": { "name": "劍意縱橫", "animKey": "skill1", "cd": 6.0, "multiplier": 2.4, "breakPower": 25, "vfx": "vfx_cyan_swords" },
      "skill2": { "name": "靈獸協戰", "animKey": "skill2", "cd": 12.0, "duration": 8.0, "multiplier": 1.2, "summon": true },
      "ult":    { "name": "萬劍歸宗", "animKey": "ult", "energyCost": 100, "multiplier": 6.5, "breakPower": 60, "cutin": "qingxiao_ult" }
    }
  }
}
```

### 2. `src/data/frame_data.json`（幀事件與攻擊框範本）

```json
{
  "qingxiao": {
    "attack": {
      "activeFrames": [1, 2],
      "hitbox": { "offsetX": 70, "offsetY": -40, "width": 140, "height": 90 },
      "vfxSpawn": { "frame": 1, "key": "vfx_slash_cyan", "offsetX": 60, "offsetY": -45 },
      "hitstopMs": 45,
      "cancelWindowStartFrame": 2
    }
  }
}
```

### 3. `src/data/achievements.json`（成就設定範本）

```json
[
  {
    "id": "ach_combo_50",
    "title": "劍舞連綿",
    "desc": "單場戰鬥達成 50 連擊",
    "condition": { "type": "max_combo", "target": 50 },
    "reward": { "crystal": 200 }
  },
  {
    "id": "ach_unlock_aha",
    "title": "歡愉的盡頭",
    "desc": "單局觸發 10 次隨機歡愉效果",
    "condition": { "type": "elation_triggers", "target": 10 },
    "reward": { "unlockCharacter": "aha", "crystal": 500 }
  }
]
```

### 4. 本地存檔結構（`SaveManager.ts`）

```json
{
  "version": "1.1.0",
  "currency": { "crystal": 0 },
  "unlockedCharacters": ["qingxiao", "danheng_il"],
  "characterLevels": { "qingxiao": 1, "danheng_il": 1 },
  "clearedStages": [],
  "equippedRelics": { "qingxiao": [], "danheng_il": [] },
  "codex": {
    "characters": ["qingxiao", "danheng_il"],
    "enemies": [],
    "blessings": [],
    "relics": []
  },
  "achievements": {
    "unlocked": [],
    "claimed": [],
    "stats": { "totalParries": 0, "totalPerfectDodges": 0, "maxCombo": 0 }
  }
}
```

## 八、 GitHub Actions 完整工作流（`.github/workflows/sprite-gen.yml`）

直接將以下檔案建立於新 Repo 的 `.github/workflows/sprite-gen.yml`，並於 Repo Settings → Secrets 加入 `XAI_API_KEY` 即可使用：

```yaml
name: Sprite-Gen Side-Scroller Panel

on:
  workflow_dispatch:
    inputs:
      mode:
        description: '1. 執行模式（atlas=角色圖集 / video=影片循環 / slice_and_animate=切格做動畫 / cutout=去背 / slice_sheet=純切格）'
        type: choice
        options:
          - atlas
          - video
          - slice_and_animate
          - cutout
          - slice_sheet
        default: 'atlas'
      image_path:
        description: '2. 圖片路徑（例如 input/qingxiao_base.png）'
        required: true
        default: 'input/base.png'
      character_id:
        description: '3. 角色或素材 ID（全英文小寫，勿含空格，如 qingxiao / chisa）'
        required: true
        default: 'hero'
      direction_mode:
        description: '4. [atlas] 方向模式（single=橫向遊戲首選省錢 / 4dir_mirror=三面鏡像 / 4dir_full=四面全畫）'
        type: choice
        options:
          - single
          - 4dir_mirror
          - 4dir_full
        default: 'single'
      states:
        description: '5. [atlas/video/切格動畫] 動作狀態（逗號分隔；橫向戰鬥推薦: idle,run,jump,dash,attack,skill1,skill2,ult）'
        required: false
        default: 'idle,run,jump,dash,attack,skill1,skill2,ult'
      cell_preset:
        description: '6. [atlas/切格動畫] 單格尺寸（384x256=橫向大武器防縮水首選 / 256x256=標準方格 / default=自動）'
        type: choice
        options:
          - '384x256'
          - '256x256'
          - '192x192'
          - '128x128'
          - default
        default: '384x256'
      chroma_key:
        description: '7. [slice_sheet] 網格圖去背底色'
        type: choice
        options:
          - green
          - magenta
        default: 'green'
      slice_grid:
        description: '8. [slice_sheet/切格動畫] 網格欄x列（例如 3x2 或 4x1）'
        required: false
        default: '3x2'
      slice_indices:
        description: '9. [切格動畫] 要做成動畫的格子編號（由左至右、由上至下，如 2,6 或 13）'
        required: false
        default: '2,6'
      make_preview_gif:
        description: '10. [atlas/切格動畫] 同時產出 GIF 預覽與 Phaser 用 Aseprite JSON'
        type: boolean
        default: true

jobs:
  run-sprite-gen:
    runs-on: ubuntu-latest
    timeout-minutes: 45

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up Python 3.12
        uses: actions/setup-python@v5
        with:
          python-version: '3.12'

      - name: Validate input image
        run: |
          if [ ! -f "${{ inputs.image_path }}" ]; then
            echo "找不到圖片：${{ inputs.image_path }}"
            exit 1
          fi

      - name: Install ffmpeg and webp (for video mode)
        if: inputs.mode == 'video'
        run: |
          sudo apt-get update
          sudo apt-get install -y ffmpeg webp

      - name: Install sprite-gen in venv
        run: |
          git clone --depth 1 https://github.com/aldegad/sprite-gen.git /tmp/sprite-gen
          python3 -m venv /tmp/sprite-gen/.venv
          source /tmp/sprite-gen/.venv/bin/activate
          pip install --upgrade pip
          pip install -e /tmp/sprite-gen

      - name: Execute selected sprite-gen mode
        env:
          XAI_API_KEY: ${{ secrets.XAI_API_KEY }}
          MODE: ${{ inputs.mode }}
          IMG_PATH: ${{ inputs.image_path }}
          CHAR_ID: ${{ inputs.character_id }}
          DIR_MODE: ${{ inputs.direction_mode }}
          STATES_RAW: ${{ inputs.states }}
          CELL_PRESET: ${{ inputs.cell_preset }}
          CHROMA_KEY: ${{ inputs.chroma_key }}
          SLICE_GRID: ${{ inputs.slice_grid }}
          SLICE_INDICES: ${{ inputs.slice_indices }}
          MAKE_GIF: ${{ inputs.make_preview_gif }}
        run: |
          source /tmp/sprite-gen/.venv/bin/activate
          RUN_DIR="output/${CHAR_ID}"
          mkdir -p "$RUN_DIR"

          CELL_FLAGS=()
          if [ "$CELL_PRESET" != "default" ]; then
            CW="${CELL_PRESET%x*}"
            CH="${CELL_PRESET#*x}"
            if [ "$CW" = "$CH" ]; then
              CELL_FLAGS+=(--cell-size "$CW")
            else
              CELL_FLAGS+=(--cell-width "$CW" --cell-height "$CH")
            fi
          fi

          if [ "$MODE" = "cutout" ]; then
            cp "$IMG_PATH" "$RUN_DIR/source.png"
            (cd "$RUN_DIR" && sprite-gen cutout source.png --white-check)

          elif [ "$MODE" = "slice_sheet" ]; then
            cp "$IMG_PATH" "$RUN_DIR/sheet.png"
            (cd "$RUN_DIR" && sprite-gen slice-sheet --sheet sheet.png --chroma-key "$CHROMA_KEY" --grid "$SLICE_GRID")

          elif [ "$MODE" = "video" ]; then
            if [ -z "$XAI_API_KEY" ]; then
              echo "錯誤：尚未設定 XAI_API_KEY Secret。"
              exit 1
            fi
            sprite-gen video-set \
              --base "side=${IMG_PATH}" \
              --facing right \
              --states "${STATES_RAW}" \
              --out-dir "$RUN_DIR"

          elif [ "$MODE" = "slice_and_animate" ]; then
            if [ -z "$XAI_API_KEY" ]; then
              echo "錯誤：尚未設定 XAI_API_KEY Secret。"
              exit 1
            fi

            SLICE_OUT="${RUN_DIR}/sliced_inputs"
            mkdir -p "$SLICE_OUT"
            REQ_FILE="/tmp/request-${CHAR_ID}.json"

            python3 - "$IMG_PATH" "$SLICE_OUT" "$REQ_FILE" <<'EOF'
          import json, os, sys
          from PIL import Image

          img_path, out_dir, req_path = sys.argv[1], sys.argv[2], sys.argv[3]
          grid = os.environ["SLICE_GRID"].lower().strip()
          cols, rows = [int(x) for x in grid.split("x")]
          indices = [int(x.strip()) for x in os.environ["SLICE_INDICES"].split(",") if x.strip()]

          img = Image.open(img_path).convert("RGBA")
          w, h = img.size
          cw, ch = w / cols, h / rows
          total = cols * rows

          for idx in indices:
              if idx < 1 or idx > total:
                  raise SystemExit(f"格子編號 {idx} 超出範圍（總共 {total} 格）")
              r = (idx - 1) // cols
              c = (idx - 1) % cols
              box = (round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))
              cell = img.crop(box)
              cell.save(os.path.join(out_dir, f"cell_{idx}.png"))

          raw_states = [s.strip().lower() for s in os.environ["STATES_RAW"].split(",") if s.strip()]
          if not raw_states:
              raw_states = ["idle"]

          presets = {
              "idle":   {"frames": 4, "fps": 6,  "loop": True},
              "walk":   {"frames": 4, "fps": 8,  "loop": True},
              "run":    {"frames": 6, "fps": 12, "loop": True},
              "jump":   {"frames": 4, "fps": 10, "loop": False},
              "fall":   {"frames": 2, "fps": 8,  "loop": True},
              "dash":   {"frames": 3, "fps": 14, "loop": False},
              "attack": {"frames": 4, "fps": 12, "loop": False},
              "atk1":   {"frames": 4, "fps": 12, "loop": False},
              "atk2":   {"frames": 4, "fps": 12, "loop": False},
              "atk3":   {"frames": 4, "fps": 12, "loop": False},
              "atk4":   {"frames": 5, "fps": 12, "loop": False},
              "skill1": {"frames": 5, "fps": 12, "loop": False},
              "skill2": {"frames": 6, "fps": 12, "loop": False},
              "ult":    {"frames": 6, "fps": 10, "loop": False},
              "hurt":   {"frames": 2, "fps": 10, "loop": False},
              "death":  {"frames": 4, "fps": 8,  "loop": False},
              "wave":   {"frames": 4, "fps": 6,  "loop": True},
          }

          states_dict = {st: dict(presets.get(st, {"frames": 4, "fps": 8, "loop": True})) for st in raw_states}
          with open(req_path, "w", encoding="utf-8") as f:
              json.dump({"states": states_dict}, f, ensure_ascii=False, indent=2)
          EOF

            for CELL_IMG in "$SLICE_OUT"/cell_*.png; do
              CELL_NAME=$(basename "$CELL_IMG" .png)
              SUB_DIR="${RUN_DIR}/${CELL_NAME}"
              mkdir -p "$SUB_DIR"

              echo "=== 正在生成動畫：${CELL_NAME} ==="
              sprite-gen prepare \
                --out-dir "$SUB_DIR" \
                --character-id "${CHAR_ID}_${CELL_NAME}" \
                --base-image "$CELL_IMG" \
                --request "$REQ_FILE" \
                "${CELL_FLAGS[@]}"

              sprite-gen gen-set --run-dir "$SUB_DIR" --provider grok
              sprite-gen extract --run-dir "$SUB_DIR"
              sprite-gen compose-atlas --run-dir "$SUB_DIR"

              if [ "$MAKE_GIF" = "true" ]; then
                sprite-gen export-aseprite --run-dir "$SUB_DIR" || true
                sprite-gen compose-gif --run-dir "$SUB_DIR" --out-dir "$SUB_DIR/previews" || true
              fi
            done

          else
            if [ -z "$XAI_API_KEY" ]; then
              echo "錯誤：尚未設定 XAI_API_KEY Secret。"
              exit 1
            fi

            REQ_FILE="/tmp/request-${CHAR_ID}.json"
            python3 - "$REQ_FILE" <<'EOF'
          import json, os, sys

          out_path = sys.argv[1]
          dir_mode = os.environ["DIR_MODE"]
          raw_states = [s.strip().lower() for s in os.environ["STATES_RAW"].split(",") if s.strip()]
          if not raw_states:
              raw_states = ["idle", "run", "jump", "dash", "attack", "skill1", "skill2", "ult"]

          presets = {
              "idle":   {"frames": 4, "fps": 6,  "loop": True},
              "walk":   {"frames": 4, "fps": 8,  "loop": True},
              "run":    {"frames": 6, "fps": 12, "loop": True},
              "jump":   {"frames": 4, "fps": 10, "loop": False},
              "fall":   {"frames": 2, "fps": 8,  "loop": True},
              "dash":   {"frames": 3, "fps": 14, "loop": False},
              "attack": {"frames": 4, "fps": 12, "loop": False},
              "atk1":   {"frames": 4, "fps": 12, "loop": False},
              "atk2":   {"frames": 4, "fps": 12, "loop": False},
              "atk3":   {"frames": 4, "fps": 12, "loop": False},
              "atk4":   {"frames": 5, "fps": 12, "loop": False},
              "skill1": {"frames": 5, "fps": 12, "loop": False},
              "skill2": {"frames": 6, "fps": 12, "loop": False},
              "ult":    {"frames": 6, "fps": 10, "loop": False},
              "hurt":   {"frames": 2, "fps": 10, "loop": False},
              "death":  {"frames": 4, "fps": 8,  "loop": False},
              "wave":   {"frames": 4, "fps": 6,  "loop": True},
          }

          if dir_mode == "4dir_mirror":
              dirs = ["down", "side", "up"]
          elif dir_mode == "4dir_full":
              dirs = ["down", "up", "left", "right"]
          else:
              dirs = []

          states_dict = {}
          if dirs:
              for d in dirs:
                  for st in raw_states:
                      cfg = presets.get(st, {"frames": 4, "fps": 10, "loop": False})
                      states_dict[f"{d}_{st}"] = dict(cfg)
          else:
              for st in raw_states:
                  cfg = presets.get(st, {"frames": 4, "fps": 10, "loop": False})
                  states_dict[st] = dict(cfg)

          with open(out_path, "w", encoding="utf-8") as f:
              json.dump({"states": states_dict}, f, ensure_ascii=False, indent=2)
          EOF

            EXTRA_FLAGS=("${CELL_FLAGS[@]}")
            if [ "$DIR_MODE" = "4dir_mirror" ]; then
              EXTRA_FLAGS+=(--directions down,side,up --mirror left=side)
            elif [ "$DIR_MODE" = "4dir_full" ]; then
              EXTRA_FLAGS+=(--directions down,up,left,right)
            fi

            sprite-gen prepare \
              --out-dir "$RUN_DIR" \
              --character-id "$CHAR_ID" \
              --base-image "$IMG_PATH" \
              --request "$REQ_FILE" \
              "${EXTRA_FLAGS[@]}"

            if [ "$DIR_MODE" = "4dir_mirror" ] || [ "$DIR_MODE" = "4dir_full" ]; then
              ANCHOR_STATES=$(python3 -c 'import sys; from pathlib import Path; from sprite_gen.curate import anchor as a; req = a.load_request(Path(sys.argv[1])); m = set((req.get("directions") or {}).get("mirror") or {}); print(",".join(s for d in a.directions(req) if d not in m for s in [a.anchor_state(req, d)] if s in req.get("states", {})))' "$RUN_DIR")
              if [ -n "$ANCHOR_STATES" ]; then
                sprite-gen gen-set --run-dir "$RUN_DIR" --provider grok --states "$ANCHOR_STATES"
                sprite-gen extract --run-dir "$RUN_DIR" --states "$ANCHOR_STATES"
              fi
            fi

            sprite-gen gen-set --run-dir "$RUN_DIR" --provider grok
            sprite-gen extract --run-dir "$RUN_DIR"
            sprite-gen compose-atlas --run-dir "$RUN_DIR"

            if [ "$MAKE_GIF" = "true" ]; then
              sprite-gen export-aseprite --run-dir "$RUN_DIR" || true
              sprite-gen compose-gif --run-dir "$RUN_DIR" --out-dir "$RUN_DIR/previews" || true
            fi
          fi

      - name: Upload Sprite Output Artifact
        uses: actions/upload-artifact@v4
        with:
          name: sprite-${{ inputs.mode }}-${{ inputs.character_id }}-${{ github.run_number }}
          path: output/${{ inputs.character_id }}/
          retention-days: 14
```

## 九、 Nano Banana 完整圖像生成提示詞庫（Prompt Library）

### 1. 角色 2.5 頭身基準底圖模板（搭配官方立繪 Image Reference ＋ `@vanillaware_chibi_hd`）

```text
Using the attached official character artwork as strict design reference, convert this character into a 2D side-scrolling action RPG standing sprite for animation rigging.
[Proportions & Pose] 2.5-head-tall chibi proportions, expressive large head, compact body, 3/4 side-facing view facing right, relaxed combat A-pose with arms separated from torso and legs slightly apart, holding signature weapon angled away from the body so nothing overlaps the face or outfit.
[Art Style] Vanillaware painterly digital gouache fused with high-definition modern anime cel-shading (@vanillaware_chibi_hd), delicate colored lineart, luminous translucent materials, warm rim lighting, crisp clean silhouette.
[Technical] Full body in frame including shoes, isolated on a pure flat solid white background (#FFFFFF), zero floor shadow, no background elements, no text, 1:1 aspect ratio.
```

### 2. 獨立技能刀光與屬性 VFX 模板（4×1 純黑底，供 Phaser `ADD` 疊加）

```text
Create a 2D game VFX sprite sheet of a 4-frame weapon slash arc animation for additive blending.
[Art Style] Vanillaware hand-painted painterly VFX style (Odin Sphere / Muramasa). Expressive gouache and ink-wash brushstrokes combined with glowing magical energy trails.
[Layout] Exactly 4 frames in a single horizontal row (4 columns by 1 row, left to right) inside an invisible uniform grid. All slash arcs sweep toward the right with generous black padding around each frame.
[Subject] {替換下方專屬特效描述}.
- Frame 1: Sharp ignition spark and thin crescent brushstroke.
- Frame 2: Massive wide luminous crescent slash arc at peak impact with painterly splatters.
- Frame 3: Main arc fracturing into streaking energy ribbons and embers.
- Frame 4: Faint fading wisps and tiny floating sparks.
[Technical] Pure solid pitch-black background (#000000). NO character, NO hands, NO weapon, NO grid lines, NO text. Aspect ratio 16:9.
```

* **角色專屬 `{Subject}` 替換表**：
  * **清宵**：`ethereal jade-cyan, ivory, and gold calligraphy ink-wash sword wave with swirling wind currents`
  * **龍丹**：`surging turquoise and emerald painterly water dragon wave with foamy white brushstrokes and azure pearls`
  * **千咲**：`razor-sharp crimson and jet-black ink slash arc interlaced with glowing scarlet silk threads`
  * **銀狼 Lv.999**：`stylized neon violet and cyan cyber energy slash combining painterly brushstrokes with glowing pixel-art glitch fragments`
  * **椿**：`whirling crimson and obsidian thorny vine slash bursting with hand-painted red camellia petals`

### 3. 多層視差背景與物件圖集（Prop Atlas）提示詞

* **遠景無縫天空層（Layer 0，16:9）**：

```text
2D side-scrolling action RPG seamless horizontal parallax background layer (far sky only), Vanillaware painterly gouache oil painting style inspired by Muramasa and Odin Sphere, ethereal misty Xianxia cloud sea with distant glowing celestial peaks and warm twilight sky, soft painterly brushstrokes, horizontal seamless tiling on left and right edges, no characters, no foreground ground, aspect ratio 16:9.
```

* **背景物件圖集（Prop Atlas，3×2 網格，供 `sprite-gen` `slice_sheet` / `slice_and_animate` 切格）**：

```text
2D game environment prop sprite sheet arranged in an invisible 3 columns by 2 rows grid, Vanillaware hand-painted gouache and oil painting style, rich fantasy textures, crisp silhouettes.
Contains 6 distinct isolated Xianxia-fantasy props with generous empty padding between them:
Top row: (1) ornate glowing jade palace lantern, (2) ancient moss-covered stone pillar with golden runes, (3) twisting pine tree branch with cyan blossoms.
Bottom row: (4) carved wooden shrine gate post, (5) floating spirit crystal rock, (6) ornate silk banner flag.
Isolated on a completely flat solid chroma-key green background (#00FF00), zero floor shadows, zero grid lines, zero borders, zero text, aspect ratio 3:2.
```

### 4. 敵人與 Boss 基準底圖模板（供 `sprite-gen` `single` 模式）

```text
2D side-scrolling action RPG enemy monster concept art, full body side-view facing right, Vanillaware painterly gouache style matching Odin Sphere and Muramasa, rich dark fantasy shading, crisp silhouette.
Subject: {填入怪物描述，例如：corrupted armored Xianxia stone sentinel wielding a glowing cyan halberd / cybernetic floating drone turret with neon violet core}.
Standing in a clear side-facing combat stance with limbs and weapon separated from the torso, isolated on a pure flat solid chroma-key green background (#00FF00), zero floor cast shadow, no background particles, 1:1 aspect ratio.
```

## 十、 開發里程碑（GitHub Milestones Roadmap）

* **Milestone 0：環境與自動化管線就緒（✅ 已完成）**
  * 已建立 GitHub Repo、Vite + TypeScript + Phaser 3 專案骨架並串接 Cloudflare 自動建置部署。
  * 已部署並強化 `.github/workflows/sprite-gen.yml`（新增 `character_description` 與 `state_actions` 欄位），完成「清宵（`qingxiao`）」`single` + `384x256` 完整 8 動作圖集與雙腿交替 `run` 修正。
* **Milestone 1：Phaser 3 手機白盒戰鬥原型（✅ 已完成）**
  * 已完成 `BattleScene` + `HUDScene` 雙場景架構、iPhone Safari 全螢幕 `EXPAND` 與安全區適配、浮動虛擬搖桿、弧形技能按鍵與 PC 鍵盤除錯。
  * 已完成清宵專屬技能（`化弦為劍`、`浮聲一剎`、`曇體仙身` 護體劍光、`天光雲影滄瀾興` Cut-in 與 14 道飛劍雨）、Nano Banana 4 幀黑底琴弦刀光 VFX、`1280×360` 必殺 Cut-in 橫幅與 Web Audio 合成音效。
* **Milestone 2：雙人垂直切片 MVP（進行中）**
  * 導入第 2 位角色（如 **龍丹** 或 **千咲**）的完整圖集、刀光 VFX 與必殺技 Cut-in 橫幅。
  * 實作 2 人小隊即時切換（Tag-Team 入場變奏技，如清宵 `改韻易調`／`弦歌不絕`）與多波次雜兵精靈圖集 AI。
  * 接入 `ParallaxBuilder`（5 層視差＋物件圖集擺放）。
* **Milestone 3：完整關卡循環、圖鑑與成就系統**
  * 完成第 1 關（3 個分段區域、3 種雜兵精靈圖集、1 隻巨型 Boss 含紅光彈反機制）。
  * 實作區域間「祝福三選一」局內成長、`HubScene` 局外養成（對齊維基專武、突破材料與聲骸／遺器系統）、**圖鑑系統（含精靈動畫預覽器）**、成就系統（含 HUD 解鎖彈窗）與 `SaveManager` 本地存檔。
* **Milestone 4：全 9 位角色量產與打磨（持續擴充）**
  * 依序透過維基資料擷取 ＋ Nano Banana（`@vanillaware_chibi_hd`）＋ GitHub `sprite-gen` 批次導入其餘角色與第 2 大主題關卡。
  * 補齊完整音效、BGM 與多機型安全區微調。

---

## 十一、 實戰踩坑紀錄、工程優化規範與自動化工作流規劃

本章記錄實際開發與 iPhone Safari 真機測試中驗證過的關鍵修正與標準流程，供後續量產角色與系統擴充時直接遵循：

### 1. 手機端（iPhone Safari）顯示與物理實戰規範
* **禁止在 `#app` 套用 `safe-area-inset` padding**：在 iPhone 橫屏（動態島／瀏海）下，對外層容器加 padding 會將整個 Canvas 推向右側並把右側按鍵擠出畫面。正確做法為 `#app { position: fixed; inset: 0; }` 搭配 `Phaser.Scale.EXPAND` 全螢幕鋪滿，再於 `HUDScene` 讀取 CSS 變數 `--safe-left / --safe-right / --safe-top / --safe-bottom`，僅將血條、搖桿與按鍵往內避開安全區。
* **物理碰撞體與視覺精靈必須解耦（防止穿地板下沉）**：禁止在切換動作動畫時動態改變帶物理剛體的精靈 `scale` 或 `body.setSize / setOffset`，否則在靜態地板上切換較矮姿勢（如技能蹲姿）時會造成剛體底部穿入地板並被往下擠出。標準架構為：**固定尺寸隱形剛體（`playerCollider`）**負責物理碰撞，**視覺精靈（`playerSprite`）**鎖定腳底基準點（`originY = 232 / 256`）每幀同步至剛體底部。
* **手機端 HUD 清潔與效能**：於 `(pointer: coarse)` 觸控裝置自動隱藏 PC 鍵盤操作提示；內嵌 SVG `favicon` 消除 Console 404；必殺技 Cut-in 遮罩（`maskGfx`）動畫結束後必須 `destroy()` 避免記憶體洩漏。

### 2. `sprite-gen` 產圖與後製驗收標準
* **不寫原作角色／IP 名稱，改寫「純視覺特徵＋明確動作姿勢」**：Grok 已經透過 Image Reference 鎖定外觀；寫出角色名反而可能拉偏 2.5 頭身比例或觸發內容過濾。透過工作流 `character_description` 與 `state_actions` 指定直立姿勢（`upright`、`levitating`）後，實測清宵 8 組動作身高穩定維持於 `196–208px`（解決原先 `ult` 縮水至 `110px` 的問題）。
* **跑步動作（`run`）必須明確要求雙腿交替**：未指定時 AI 容易畫出「同一隻腳反覆前跨」的單腳跳步。生成 `run` 時應固定加上：`alternating left and right legs clearly swapping front and back each stride, weapon held steady in front hand`。
* **單排重跑與無損縫合**：若 8 組動作中僅有 1 排（例如 `run` 或 `attack`）不滿意，只需用 `states="run"` 單獨重跑該動作，再用腳本水平置中對齊 `idle` 的 `center_x` 後縫合替換回原圖集，省時省 API 費用。
* **黑底 VFX 圖集淨化**：Nano Banana 產出的 `4×1` 黑底刀光圖需將暗部 JPEG 雜訊（RGB `< 14`）壓平至純黑 `#000000` 並標準化為 `1024×256`（4 格 `256×256`），確保 Phaser `BlendModes.ADD` 疊加完全無灰底矩形邊框。

### 3. 維基驅動資料與裝備／武器圖示統一管線
* **資料驅動對齊官方維基**：新增角色或實作升級／裝備／圖鑑系統時，直接讀取官方維基（如 `wuthering.gg`、崩鐵 Wiki）的文字資料，自動寫入 `src/data/characters.json`、`upgrades.json` 與 `codex.json`（確保技能名稱、專武名稱、突破素材與機制高度還原）。
* **禁止外連維基原圖，改採 Vanillaware 批次重繪**：為避免網址失效與 3D/2D 畫風割裂，武器、聲骸／遺器與突破材料圖示一律由 Nano Banana 批次生成 `3×2` 或 `4×2` **Vanillaware 油畫風綠幕（`#00FF00`）圖示網格圖**，再透過 `sprite-gen.yml` 的 `slice_sheet` 一鍵切格存進 `public/assets/ui/`。

### 4. 量產 9+ 角色的標準化生產機制與工作流規劃

為了讓後續 8 位以上角色都能「**一份配方檔、一鍵產圖、一鍵驗收、無縫上線**」，建立以下標準化架構（僅需維持 3 個精簡工作流，不增加維護負擔）：

1. **角色配方檔驅動（`input/characters/{char_id}/recipe.json`）**：
   * 每位角色在 Git 內維護 1 份 `recipe.json`（內含 `base_image`、純視覺錨點 `character_description`、`cell_preset: 384x256` 與所有狀態的 `frames / fps / loop / action` 姿勢描述）。
   * 升級 `sprite-gen.yml` 支援直接讀取 `recipe_path`，日後無論整套產圖或單排縫合（`states_override` + `splice_into_existing`），都不必再手動貼長串提示詞，且所有提示詞皆有 Git 版本紀錄。
2. **橫向動作角色「黃金 11 排」標準（控制在手機 WebGL `4096×4096` 單張安全上限內）**：
   * 基礎 4 排：`idle` (4f)、`run` (6f 雙腿交替)、`jump` (4f)、`dash` (3f)
   * 獨立 4 段普攻：`atk1` (4f)、`atk2` (4f)、`atk3` (4f)、`atk4` (4f) — 讓雙姿態／連段節奏在角色本體動作上真正拉開反差
   * 技能與必殺 3 排：`skill1` (5f)、`skill2` (6f)、`ult` (6f)
   * 合計 11 排（`2304×2816`），單張圖集即可完整承載，手機端零紋理切換開銷。
3. **黑底 VFX 分類自動後製（`asset-normalize.yml`）**：
   * `input/vfx/strips/` → 自動純黑淨化＋標準化 `4×1`（`1024×256`）刀光條。
   * `input/vfx/singles/` → 自動純黑淨化＋保留原比例（供飛劍、巨劍、符文陣等單張 VFX 使用，不被硬切 4 格）。
   * `input/cutins/` → 自動裁切 `1280×360` 必殺技橫幅。
4. **資料驅動角色註冊表（`src/data/characters.json`）**：
   * 將角色面板、雙資源槽規則、按鍵名稱、動畫鍵值與 VFX 路徑全面抽離為 JSON 資料表，新增角色時只需放入資產與設定檔，不需複製貼上 `BattleScene`。

| 優先度 | 工作流檔案 | 狀態 | 核心職責 |
| --- | --- | --- | --- |
| **核心** | `.github/workflows/sprite-gen.yml` | ✅ 已建置（支援 `recipe_path` 與單排縫合） | 讀 `recipe.json` 一鍵產圖 → 自動水平置中＋QA 聯絡表 → 自動寫回／單排縫合至 `public/assets/` |
| **核心** | `.github/workflows/asset-normalize.yml` | ✅ 已建置（支援 `strips/`、`singles/`、`cutins/`） | Push 原圖至 `input/vfx/`、`input/cutins/` 自動壓平純黑背景與標準化輸出 |
| **核心** | `scripts/splice_banana_strip.py` | ✅ 已建置 | 將 Nano Banana 3 產出的 `#00FF00` 4 幀動作條自動去背去綠邊、切格置中並縫合回 `sprite-sheet-alpha.png` |
| **守護** | `.github/workflows/ci-build.yml` | ✅ 已建置 | 每次 Push / PR 自動執行 `npm ci && npm run build` 防止建置失敗 |

### 5. Nano Banana 3 精靈動作條標準化規範（無縫循環 vs 起承轉合收招）
實測證明 Nano Banana 3 在複雜手勢（如道家劍訣）、角色五官一致性與純綠幕去背上顯著優於 Grok。為兼顧流暢度與打擊張力，所有動作條依播放模式分為兩套 Prompt 標準：

* **循環類動作（`idle`、`run`、未來若有「蓄力循環 / 懸浮待機」，遊戲內 `repeat: -1`）**：
  * **強制要求無縫循環（Seamless Loop）**：Prompt 必須明確指定 **Frame 4 順暢銜接回 Frame 1**（`seamless 4-frame animation loop where Frame 4 transitions smoothly back into Frame 1`）。
  * `idle` 範例：4 幀分別對應「自然呼吸呼氣 → 吸氣微抬胸與飄帶上揚 → 最高點飄逸 → 緩和回落接回 Frame 1」，雙腳始終穩踩同一水平線不位移。
  * `run` 範例：4 幀必須構成完整左右步態週期（`F1 左腳前跨右腳後蹬 → F2 換腳過渡 → F3 右腳前跨左腳後蹬 → F4 換腳過渡接回 F1`），徹底杜絕單腳跳步。
* **招式類動作（`atk1~4`、`skill1`、`skill2`、`ult`，遊戲內 `repeat: 0`）**：
  * **不做無限循環，改採「起承轉合＋回正收招（Smooth Return to Neutral）」**：
    * **Frame 1（起手）**：從自然待機重心啟動，避免從 `idle` 切換出招時突兀瞬移。
    * **Frame 2（蓄力／過渡）**：拉開身姿與兵器軌跡。
    * **Frame 3（爆發極致幀）**：揮斬／結印／騰空釋放的最大視覺張力。
    * **Frame 4（餘韻收勢）**：身體回正、飄帶與武器自然收斂回接近 `idle` 的平衡姿態，確保播完切回待機或銜接下一段連招時順滑不硬切。
* **殘餘尾格自動清理**：當以 4 幀 Nano Banana 3 條替換較長的舊排（如 5–6 幀 Grok 排）時，`splice_banana_strip.py` 會自動把超出新範圍的尾格清空為透明 `(0,0,0,0)` 並同步更新 `aseprite.json` 的 `frameTags`。

### 6. 清宵實戰總結與「動作幀驅動技能系統（Frame-Driven Skill Timeline）」規範
完成清宵全套資產與戰鬥驗證後，以下 4 項工程規範定為後續所有新角色（第 2～9 位）的標準範本：

1. **非均勻關鍵幀節奏（`animTimings` 資料驅動）**：
   * 禁止讓戰鬥 4 幀以均勻高速播完，須於 `src/data/characters.json` 的 `animTimings` 為每招設定不等長停留毫秒（短起手 → 蓄力過渡 → 長爆發定格 → 可取消收勢），讓 4 幀精靈動畫呈現出接近 12 幀的打擊張力。
2. **幀事件掛鉤（`ANIMATION_UPDATE` Frame Hooks）**：
   * 普攻與技能的刀光 VFX、法陣展開、飛劍發射與傷害判定統一綁定在 `playHeroAnim(key, 0, frameCallbacks)` 的指定幀（如 `F1` 展開法陣／聚氣、`F2` 爆發揮斬與判定），取代硬寫毫秒 `delayedCall`。若連招被閃避或大招中斷，自動移除舊監聽避免殘留誤觸；進入子彈時間（`timeScale = 0.35`）時動作與特效亦保持 100% 同步。
3. **大招 4 節拍鎖幀控制（Phase-Locked Ultimate Keyframes）**：
   * 總長 2.0–2.8 秒的必殺技演出，不採自動連播，改由 `setHeroStaticFrame('ult', idx)` 依演出節拍精準鎖幀：`F0`（Cut-in 起手結印）→ `F1`（升空結陣蓄力）→ `F2`（揮劍下斬與萬劍／巨劍同幀爆發）→ `F3`（凌空收招定格）。
4. **強化變身視覺與特效節制**：
   * Phaser 3 的 `setTint()` 為相乘染色無法提亮角色；變身白髮／覺醒形態統一採用 **WebGL `postFX.addColorMatrix()`（`saturate -0.58`、`brightness 1.22`）＋ `addGlow(1.6)` ＋ `ADD` 疊加光暈層（`alpha 0.14 ± 0.05`）**（約 75% 溫潤仙光，不爆白、不蓋掉手繪線條）。
   * 場上法陣與特效保持克制（僅保留有明確空間語意的出劍口法陣與落點法陣），避免畫面雜亂。

### 7. 商業 2D 動作遊戲「手繪圖集 ＋ 程式／Canvas／WebGL 後製」黃金分工標準
參考市面上高質感 2D 動作遊戲（《朧村正》、《奧丁領域》、《蒼翼：混沌效應》、《Dead Cells》），單靠精靈圖集不夠立體、全靠 Canvas 繪圖又缺乏油畫筆觸；最佳實踐是**「3 層手繪資產 ＋ 1 層程式／WebGL 動態後製（Juice）」**：

| 層級 | 負責內容 | 實作方式 | 目前進度 |
| --- | --- | --- | --- |
| **第 1 層：人物動作圖集** | 角色姿勢、神態、衣褶與手勢（含 `hurt` 受擊硬直、後續補 `death` 倒地） | Nano Banana 3（`384×256`）＋ 幀驅動時間軸 | ✅ 清宵已完稿（含 `hurt`） |
| **第 2 層：獨立物件／武器 VFX 圖集** | **純淨高對比兵器／法陣本體**（外圍流動劍氣與火焰交由第 4 層動態生成，避免靜態貼圖感） | Nano Banana 3 純黑底單張 `ADD` 疊加 | ✅ 清宵已完稿 |
| **第 3 層：攻擊刀光 VFX 圖集** | 揮斬弧光、水墨劍氣、命中爆花 | Nano Banana 3 `4×1` 純黑底 `ADD` 疊加 | ✅ 已有刀光 |
| **第 4 層：程式／Canvas／WebGL 動態後製（Juice）** | **打擊感與動態氣場（跨角色通用）**：<br>• 命中頓幀（Hitstop）＋ 鏡頭震動／**衝擊微縮放（Camera Zoom Punch）**<br>• 敵人受擊閃白 2 幀 ＋ **受擊方向飛濺火花＋通用十字 Hit-Spark**<br>• **分級暴擊傷害跳字**（一般白字、增幅／暴擊金紅大字彈跳）<br>• **武器外圍動態氣場**（如巨劍落地時螺旋上升劍氣流與迸發火星）<br>• **地面揚塵與碎石**（起跳、落地、衝刺急停、巨劍砸地）<br>• 角色衝刺殘影（Ghost Trail）＋ WebGL `postFX`（變身 ColorMatrix／Glow） | Phaser 3 Graphics / Tweens / WebGL `postFX`（零額外貼圖成本，跨角色全通用） | ✅ 已全面實裝（通用底層） |

> **合規與開源備註**：本專案角色取自《崩壞：星穹鐵道》與《鳴潮》現有 IP，公開展示或發布時請務必定位為**非營利免費同人二創作品**並遵守官方同人創作指引；若未來計畫商業化上架，只需替換 `/public/assets/` 與 `/src/data/` 即可無痛轉為原創 IP。