# `hoqoo-jpg/2Dactiongame` — 專案協作鐵律與開發脈絡（AGENTS）

本專案為 **Phaser 3.88 + TypeScript (strict) + Vite** 開發的《鳴潮》×《崩壞：星穹鐵道》2.5 頭身香草社厚塗風 2D 橫版雙人輪切動作 RPG。與使用者互動預設使用**繁體中文**，並優先啟用 `2dactiongame-project-guide` 技能掌握完整脈絡。

## 1. 必讀設計文件（Single Source of Truth）
* [docs/game_design_blueprint.md](docs/game_design_blueprint.md)：9 位角色（2026 原作考據）、4 大實機關卡、6 套敵人 AI 原型、雙陣營分流與路線圖唯一總藍圖。
* [phaser_3_sprite_gen.md](phaser_3_sprite_gen.md)：Phaser 3 引擎技術規格、養成／圖鑑／成就與資產管線。
* [docs/qingxiao_skills.md](docs/qingxiao_skills.md) / [docs/huohua_skills.md](docs/huohua_skills.md)：已實裝角色逐幀規格；[docs/chisa_skills.md](docs/chisa_skills.md) / [docs/chisa_sprite_vfx_prompts.md](docs/chisa_sprite_vfx_prompts.md)：千咲待實裝規格與 12 排精靈／VFX 提示詞定稿。
* [docs/references/](docs/references/)：`hub_roster_fusion_v2.jpg`、`result_relay_fusion_v2.jpg`、`stage1_battle_design_v2.jpg`：已核准之《鳴潮》×《崩鐵》融合選角／星軌中繼站／Stage 1 夢州戰場視覺構圖基準。

## 2. 核心防同質化鐵律
1. **雙陣營分工**：
   * 《鳴潮》（清宵、穗穗、心、千咲、椿）＝ **動作身法派**（制空、彈刀派生、變奏入場／延奏退場協奏）。
   * 《崩鐵》（火花、丹恆·飲月、銀狼 LV.999、星神☆阿哈）＝ **命途規則派**（純地面舞台／蓄階穿甲／街機彈射／4.x 歡愉規則＆全隊光環，不硬做統一空戰浮空）。
2. **嚴禁共用招式與模板化大招**：巨劍貫穿＋八卦符文陣為清宵獨家。每位角色必須各自透過 `CharacterController` 實作普攻、重擊、空戰、閃避反擊與絕招。
3. **非空戰角重力不浮空**：`src/data/characters.json` 中非制空角色（如火花）維持 `airGravityScale: 1.0`。

## 3. 程式碼架構規範
* **策略模式與彈道系統**：
  * 核心引擎位於 `src/scenes/BattleScene.ts`（物理、鏡頭、Hitstop、子彈時間、通用 VFX、切人調度）與 `src/combat/ProjectileSystem.ts`（`linear` / `homing` / `boomerang` / `parabolic_bounce`）。
  * 角色邏輯完全隔離於 `src/characters/*Controller.ts` 並透過 `CharacterContext` 與引擎互動。
  * **禁止**在 `BattleScene.ts` 與 `HUDScene.ts` 中撰寫 `activeCharId === '...'` 的角色特判分支；UI 顏色、Cut-in 排版（`textSide: 'left' | 'right'`）、技能鈕與資源條一律由 `CharacterHudSlice` 與 `characters.json` 資料驅動。
  * **禁止**硬編碼 `vfxSlash/vfxSword/vfxGiantSword/vfxRuneRing` 四槽結構；所有角色 VFX 一律登記於 `characters.json -> assets.vfx` 彈性字典。
* **避坑檢查**：
  * 檢查動畫是否存在必須呼叫 `ctx.hasHeroAnim(key)`（前綴 `${charId}_${tag}`），切勿直接查無前綴名稱。
  * 任何透過 `ctx.setHeroStaticFrame(...)` 中斷動畫的連打流程，必須顯式呼叫 `ctx.setAttacking(false)`，避免卡住後續攻擊輸入。
  * 新增音效優先擴充 `SoundManager.ts` 的對應 `soundProfile`（`xianxia_guqin`、`carnival_pop` 等），勿混用他陣營音色。

## 4. 資產與環境指令
* **原畫 `base-source.png` 嚴禁純白底 `#FFFFFF`**：所有未來新生成之角色原畫／立繪與精靈橫條一律禁止使用白底！藍／青／綠／金／白／黑系角色（如清宵、飲月、穗穗、心）一律使用 **`#FF00FF` 純洋紅幕**；紅／粉／紫／黑／白系角色（如火花、千咲、銀狼 LV.999、椿、阿哈）一律使用 **`#00FF00` 純綠幕**（`scripts/build_ui_portraits.py` 已支援自動辨識洋紅／綠幕／舊白底）。
* **精靈圖與 VFX**：角色表維持 `1536×3072`（或依招式擴充列數 × `256`）RGBA 搭配 `aseprite.json`；**為防姿勢重疊斷劍／斷手，新角生成禁止再擠進 `16:9` `1×4` 單張橫條**——常規 4 幀改採 **`3:2` `2×2` 四宮格**（`--layout 2x2`），超寬武器／踢擊／雙持排拆為兩張 **`16:9` `1×2` 雙幀橫條**以 `--strips a.png b.png --layout 1xN --frames 4` 同比例拼合，並一律加上 **`--strict-no-overlap`** 黏連即警告並輸出紅框預覽中止。VFX 使用純黑底 `#000000` RGB PNG（邊緣像素必須為純黑 `0`，4 幀橫條 `1024×256`）配合 `BlendModes.ADD`。本機 Python 圖像腳本使用 **Pillow**（環境未裝 `numpy`）。
* **建置驗證**：若缺 `node_modules` 先執行 `npm install`，提交前務必通過 `npm run build`（`tsc --noEmit && vite build`，遵守 `strict` 與 `noUnusedLocals` / `noUnusedParameters`）。
* **測試分工原則（使用者優先實機測試）**：每次修改完成後預設僅執行 `npm run build` 與架構衛生檢查（確保無編譯／型別報錯）即可提交交付，**預設不主動啟動瀏覽器子代理進行實機測試**，統一交由使用者實機遊玩回報；僅於使用者明確要求時才協助啟動瀏覽器測試，以最大化開發效率。
* **跨 Skill 優先權與禁區**：通用模板實戰精華（紅白預警、零 Blur VFX、Boss 三拍進場、7 層視差與平台手感）已改寫並整合進 `2dactiongame-project-guide` 第 9 章；本專案**嚴禁**套用 16-bit 像素風提示詞、`pixelArt: true`、`Scale.FIT`／`640×360`、或額外掛載 DOM `nipplejs`（維持原生 Canvas `createFloatingJoystick`）。
* **目前進度（2026-12）**：✅ Phase 1–3 全段（5 原型白盒 AI、手機優先橫屏 HUD、`MobileTestDrawer`）＋ **融合 UI 骨架全流程**（`PreloadScene → TitleScene → HubScene ⇄ BattleScene → ResultScene`、2 層閃避 HUD、星軌中繼站共鳴茶歇 2 選 1）＋ **清宵 Option B 雙形態升級**（洋紅幕重製 12 排不斷裂飄帶＆雲琅＋分位數色彩遷移白髮仙身圖集＋雙節拍閉目結劍訣印→睜眼星芒瞳仙身 Cut-in）＋ **定案參考圖入庫**（`docs/references/*_v2.jpg`），並已備妥 [銀狼 LV.999 原畫](input/characters/silverwolf_999/base-source.png) 與 [千咲原畫](input/characters/chisa/base-source.png)／[千咲規劃書](docs/chisa_skills.md)；⏳ 下一步為 Phase 4（千咲／飲月／銀狼精靈動畫與 VFX 產出實裝 ＋ Stage 1 夢州視差地圖＆Boss 戰）。

