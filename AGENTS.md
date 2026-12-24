# `hoqoo-jpg/2Dactiongame` — 專案協作鐵律與開發脈絡（AGENTS）

本專案為 **Phaser 3.88 + TypeScript (strict) + Vite** 開發的《鳴潮》×《崩壞：星穹鐵道》2.5 頭身香草社厚塗風 2D 橫版雙人輪切動作 RPG。與使用者互動預設使用**繁體中文**，並優先啟用 `2dactiongame-project-guide` 技能掌握完整脈絡。

## 1. 必讀設計文件（Single Source of Truth）
* [docs/game_design_blueprint.md](docs/game_design_blueprint.md)：9 位角色（2026 原作考據）、4 大實機關卡、6 套敵人 AI 原型、雙陣營分流與路線圖唯一總藍圖。
* [phaser_3_sprite_gen.md](phaser_3_sprite_gen.md)：Phaser 3 引擎技術規格、養成／圖鑑／成就與資產管線。
* [docs/qingxiao_skills.md](docs/qingxiao_skills.md) / [docs/huohua_skills.md](docs/huohua_skills.md)：已實裝角色逐幀規格；[docs/chisa_skills.md](docs/chisa_skills.md) / [docs/chisa_sprite_vfx_prompts.md](docs/chisa_sprite_vfx_prompts.md)：千咲待實裝規格與 12 排精靈／VFX 提示詞定稿。
* [docs/references/](docs/references/)：`title_cover_fusion_v2.jpg`、`hub_roster_fusion_v3.jpg`、`stage1_battle_design_v3.jpg`、`result_relay_fusion_v2.jpg`：已核准之《鳴潮》×《崩鐵》2026 旗艦統一視覺基準（2.5D 活畫標題封面／星穹觀景廳選角大廳／夢州玄方戰場＆清宵官方 UI／星軌中繼站）。

## 2. 核心防同質化鐵律
1. **雙陣營分工**：
   * 《鳴潮》（清宵、穗穗、心、千咲、椿）＝ **動作身法派**（制空、彈刀派生、變奏入場／延奏退場協奏）。
   * 《崩鐵》（火花、丹恆·飲月、銀狼 LV.999、星神☆阿哈）＝ **命途規則派**（純地面舞台／蓄階穿甲／街機彈射／4.x 歡愉規則＆全隊光環，不硬做統一空戰浮空）。
2. **嚴禁共用招式與模板化大招**：巨劍貫穿＋八卦符文陣為清宵獨家。每位角色必須各自透過 `CharacterController` 實作普攻、重擊、空戰、閃避反擊與絕招。
3. **非空戰角重力不浮空**：`src/data/characters.json` 中非制空角色（如火花）維持 `airGravityScale: 1.0`。
4. **角色開工前雙門檻鎖定（防返工鐵律）**：任何新角色在開始生成精靈圖／VFX 或撰寫 `*Controller.ts` 前，必須先完成「**原作深度考據 → 全招式與同鍵派生規格討論定案（Gate 1）**」，經使用者明確確認後始得進入生圖與程式實裝（Gate 2）：
   * **《鳴潮》角色（動作身法派・高派生複雜度）** 必交 4 項前置定稿：① 原作 Wiki／實機招式與觸發條件查證（嚴禁憑印象猜效果）；② **「鍵位 × 形態／資源／空地狀態」同鍵派生矩陣**（寫死普攻各段、長按重擊、空中、閃反、S1/S2 在未滿條／滿條／變身態的每一種段數變化與切換門檻）；③ **精靈排數與逐格（`F0–F3`）動作分鏡表**（先對齊每一排與實機發招時機，搭配香草社節奏／第 3 幀取消窗與高光姿勢，避免 0 作用廢排或事後補畫）；④ **`SkillTimeline` 電影分鏡拍表**（起手浮空高度／`grantInvul` 無敵時段／殘影拖尾／鏡頭推近與黑邊／Cut-in／VFX 生成與落地方向）。
   * **《崩鐵》角色（命途規則派・固定動畫演出為主）** 必交 3 項前置定稿：① 命途機制與資源強化階梯（蓄珠／笑點／爆傷光環／彈射條件）；② 普攻／戰技／各階強化固定動作差異表；③ 終結技固定 3–4 拍 `SkillTimeline` 電影分鏡表與 Cut-in 銜接。

## 3. 程式碼架構規範
* **策略模式、彈道系統與電影分鏡導演層**：
  * 核心引擎位於 `src/scenes/BattleScene.ts`（物理、鏡頭、Hitstop、子彈時間、通用 VFX、切人調度、電影導演原語 `setHover`／`grantInvul`／`startAfterimageTrail`／`cameraZoomTo`／`setCinematicLetterbox`）與 `src/combat/ProjectileSystem.ts`（`linear` / `homing` / `boomerang` / `parabolic_bounce`）及 `src/combat/SkillTimeline.ts`（`runSkillTimeline` 確定性取消分鏡排程）。
  * 角色邏輯完全隔離於 `src/characters/*Controller.ts` 並透過 `CharacterContext` 與引擎互動。
  * **禁止**在 `BattleScene.ts` 與 `HUDScene.ts` 中撰寫 `activeCharId === '...'` 的角色特判分支；UI 顏色、Cut-in 排版（`textSide: 'left' | 'right'`）、技能鈕與資源條一律由 `CharacterHudSlice` 與 `characters.json` 資料驅動。
  * **禁止**硬編碼 `vfxSlash/vfxSword/vfxGiantSword/vfxRuneRing` 四槽結構；所有角色 VFX 一律登記於 `characters.json -> assets.vfx` 彈性字典。
* **避坑檢查**：
  * 檢查動畫是否存在必須呼叫 `ctx.hasHeroAnim(key)`（前綴 `${charId}_${tag}`），切勿直接查無前綴名稱；`BattleScene` 移動與待機迴圈切動畫須使用 `resolveHeroAnimKey('idle' | 'run')`，嚴禁寫死 `${activeCharId}_idle`/`_run` 導致 `alt` 雙形態角色每幀重播第 0 幀。
  * 任何透過 `ctx.setHeroStaticFrame(...)` 中斷動畫的連打流程，必須顯式呼叫 `ctx.setAttacking(false)`，避免卡住後續攻擊輸入。
  * 動畫採**香草社分層節奏**：`idle` 採 `yoyo: true` 慢呼吸（1.3–1.7s，且精靈格本體頭身比例須按頭腳高＋水平重心校準，勿只依頭頂飄帶外框縮放）；普攻／戰技採「快起手 → 命中定格（Hitstop）→ 慢第 3 幀收招搭配 `ctx.setAttackCancelable(true)` 開取消窗」；VFX 精靈動畫維持 `14–15 fps`；變身角光暈／微塵禁止使用 `postFX.addGlow` 模糊濾鏡或高透明度白光覆蓋臉部，殘影光暈應置於本體後方（`depth < 10`）並以主題色滾邊。
  * 全屏過場暗幕或漸層遮罩必須置中 `(scale.width / 2, scale.height / 2)` 並加大寬高（`+ 80`）或改採平滑水平 `CanvasTexture` 漸層，禁止以多塊相鄰矩形拼湊（會出現垂直斷層線）。
  * 新增音效優先擴充 `SoundManager.ts` 的對應 `soundProfile`（`xianxia_guqin`、`carnival_pop` 等），勿混用他陣營音色。
  * 角色控制器中任何會擺角色姿勢或切換 `isAttacking`/`isInvulnerable` 的延遲節拍，一律使用 `ctx.scheduleActiveBeat`（切人／場景關閉自動取消）；不可被切斷的演出段（大招、變身）以 `ctx.lockTagSwitchUntil(now + ms)` 鎖切人。音效台詞、Cut-in 徽紋、遺物倍率、循環／往復動畫標籤一律由 `characters.json`（`voice`／`cutinTheme.emblemKey`／`animLoopTags`／`animYoyoTags`）與 `EXCLUSIVE_RELICS` 資料驅動。

## 4. 資產與環境指令
* **原畫 `base-source.png` 嚴禁純白底 `#FFFFFF`**：所有未來新生成之角色原畫／立繪與精靈橫條一律禁止使用白底！藍／青／綠／金／白／黑系角色（如清宵、飲月、穗穗、心）一律使用 **`#FF00FF` 純洋紅幕**；紅／粉／紫／黑／白系角色（如火花、千咲、銀狼 LV.999、椿、阿哈）一律使用 **`#00FF00` 純綠幕**（`scripts/build_ui_portraits.py` 已支援自動辨識洋紅／綠幕／舊白底）。
* **精靈圖與 VFX**：角色表維持 `1536×3072`（或依招式擴充列數 × `256`）RGBA 搭配 `aseprite.json`；**為防姿勢重疊斷劍／斷手，新角生成禁止再擠進 `16:9` `1×4` 單張橫條**——常規 4 幀改採 **`3:2` `2×2` 四宮格**（`--layout 2x2`），超寬武器／踢擊／雙持排拆為兩張 **`16:9` `1×2` 雙幀橫條**以 `--strips a.png b.png --layout 1xN --frames 4` 同比例拼合，並一律加上 **`--strict-no-overlap`** 黏連即警告並輸出紅框預覽中止。純能量刀光／爆破類 VFX 使用純黑底 `#000000` RGB PNG（邊緣像素必須為純黑 `0`，4 幀橫條 `1024×256`）配合 `BlendModes.ADD`；**實體雕花武器物件與繁複法陣**（如清宵冰玉飛劍／湛藍琉璃巨劍／弦音劍陣、千咲雙刃剪／鋸刃等）一律以 `#FF00FF`／`#00FF00` 幕去背產出**透明 RGBA PNG** 並於程式中採 **`Phaser.BlendModes.NORMAL`** 渲染，嚴禁外圍濃霧或 Daytime `ADD` 過曝發白。本機 Python 圖像腳本使用 **Pillow**（環境未裝 `numpy`）。
* **技能圖鈕與 UI 圖集路線**：目前先由 `src/ui/SkillIcons.ts` Canvas 向量生成 `SkillIconId` 進行手感與位置驗證；未來統一以單張 **UI 精靈圖集**（`skill_icons_atlas`）平替高還原精細徽章，僅須改寫 `HUDScene.syncButtonVisual()` 優先讀圖集並對尚未完稿角色自動 Fallback 回 Canvas。
* **建置驗證**：若缺 `node_modules` 先執行 `npm install`，提交前務必通過 `npm run build`（`tsc --noEmit && vite build`，遵守 `strict` 與 `noUnusedLocals` / `noUnusedParameters`）。
* **測試分工原則（使用者優先實機測試）**：每次修改完成後預設僅執行 `npm run build` 與架構衛生檢查（確保無編譯／型別報錯）即可提交交付，**預設不主動啟動瀏覽器子代理進行實機測試**，統一交由使用者實機遊玩回報；僅於使用者明確要求時才協助啟動瀏覽器測試，以最大化開發效率。
* **跨 Skill 優先權與禁區**：通用模板實戰精華（紅白預警、零 Blur VFX、Boss 三拍進場、7 層視差與平台手感）已改寫並整合進 `2dactiongame-project-guide` 第 9 章；本專案**嚴禁**套用 16-bit 像素風提示詞、`pixelArt: true`、`Scale.FIT`／`640×360`、或額外掛載 DOM `nipplejs`（維持原生 Canvas `createFloatingJoystick`）。
* **目前進度（2026-12）**：✅ Phase 1–3 全段（5 原型白盒 AI、手機優先橫屏 HUD、`MobileTestDrawer`）＋ **融合 UI 骨架＆【優先批次 1】打磨**（`HubScene` 雙人實戰待機底座＆滿版卡面、`ResultScene` 漸層遮罩＆左上八芒星印記、`HUDScene` 技能圓鈕圖示與雙波形槽）＋ **清宵 Option B 雙形態、香草社節奏＆電影導演層**（常態／白髮待機頭身比例鎖定、`SkillTimeline`＋浮空／無敵／殘影／黑邊／鏡頭原語實裝並完成實機驗證）＋ **定案參考圖入庫**（`docs/references/*_v2.jpg`），並已備妥 [銀狼 LV.999 原畫](input/characters/silverwolf_999/base-source.png) 與 [千咲原畫](input/characters/chisa/base-source.png)／[千咲規劃書](docs/chisa_skills.md)；⏳ 下一步為 Phase 4（千咲／飲月／銀狼精靈動畫與 VFX 產出實裝 ＋ Stage 1 夢州視差地圖＆Boss 戰）。

## 5. 上線／對外試玩前安全防護門檻（Pre-Release Security Gate）
* **開發期原則（不提前過度防護）**：在本專案維持 Private 倉庫且僅供開發者自測期間，**不提前加入重度混淆、防 F12 斷點陷阱或過早架設後端**，並保留 `MobileTestDrawer` 方便手機實機驗收與高速建置查錯。
* **對外分享試玩前必做（方案 A・前端防護強化）**：首次將線上網址分享給外部玩家或朋友試玩前，必須先完成以下 4 項處理並通過 `npm run build`：
  1. **建置防洩漏**：於 `vite.config.ts` 顯式鎖定 `sourcemap: false`、正式版剝離 `console.*`，並套用**不拖慢 Phaser 60fps 戰鬥效能的輕～中度 JS 混淆**。
  2. **正式版隱藏／剝離測試台**：以環境變數（如 `VITE_ENABLE_TEST_DRAWER` 或 `import.meta.env.DEV`）控制 `MobileTestDrawer` 與 `HUDScene` 測試按鈕，正式對外版預設不顯示且不殘留無門檻後門。
  3. **僅正式版啟用防檢視模組**：新增獨立 `src/core/antiInspect.ts`（僅於 production build 啟用，防右鍵選單、攔截 `F12`／常見 DevTools 快捷鍵與桌面端偵測暫停；`npm run dev` 完全不干擾）。
  4. **存檔防竄改校驗**：為 `src/core/GameState.ts` 的 `localStorage`（`cross_arpg_save_v1`）加上編碼與校驗簽章，防止一般玩家直接以明文 JSON 修改貨幣與最高評級。
* **正式公開上線／跨裝置存檔階段（方案 B・前後端升級）**：待核心養成、角色解鎖（如 Stage 4 解鎖星神☆阿哈）、圖鑑與關卡存檔資料結構定型後，若需防改分、雲端存檔或排行榜，優先以 **Cloudflare Workers + D1**（同站 `/api/*`）承接後端驗證與存檔，60fps Phaser 戰鬥循環維持在前端。
