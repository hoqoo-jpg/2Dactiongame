# 千咲（`chisa`）14 排精靈圖、組件貼圖與破框 Cut-in 提示詞手冊（路線三定稿版）

> **核心策略（路線三：常態直繪 ＋ 變形武器組件化）**：
> * **Row 0–5 & Row 11（7 排）**：直接掛載已定案的 [base-source.png](../input/characters/chisa/base-source.png)（`0.910×` 閉合曇切）連人物帶刀直接生成。
> * **Row 6–10 & Row 12–13（7 排）**：人物做出專屬大開合架勢／雙手空握戰柄／`IMG_5819` 單腿側踹姿／踩刃滑翔姿（**不直接把巨大圓盤鋸畫死進 `384×256` 格內**），實戰時由 `ChisaController` 將獨立精修的 **圓盤鋸 3 件組** 與 **雙剪刃 2 件組** 以 `Container` 掛載，突破單格尺寸限制並實現 **60 FPS 高速旋轉與脫手合軸**！

---

## 一、 共用前置鎖定詞（分兩組：直繪閉合刀版 / 空手＆握柄組件架勢版）

### Prefix A：常態直繪閉合曇切版（用於 `idle`, `run`, `jump`, `dash`, `atk1`, `atk2`, `hurt`）
> 請掛載 `input/characters/chisa/base-source.png` 為參考圖：
```text
2D side-scrolling action game sprite sheet strip, 16:9 aspect ratio, strictly 4 evenly spaced horizontal animation frames (1x4 grid) arranged left to right on a pure solid bright chroma-key green background (#00FF00). Maintain exact 100% character consistency with the reference image: 2.5-head Vanillaware painterly chibi anime style, facing strictly right, long straight black hime-cut hair with a small red ribbon tied on her hair side, crimson-red eyes with a tiny beauty mark under her right eye, black choker, white-trimmed sailor collar with crimson ribbon tie over dark charcoal inner shirt, black-to-grey ombre open jacket with shoulder harness straps, black pleated skirt with asymmetrical belt strap, right thigh black ring strap, beige band-aids on left upper thigh and right knee, dark grey mid-calf socks, black loafers. Holding her asymmetrical crimson-black mechanical scissor-sword weapon ("曇切") at balanced 0.91x body-height scale (pointed crimson D-loop handle tail and swept layered silver-black wing-blade guard staying around mid-calf height above the ground, never dragging under her shoes), circular black-and-gold clockwork gear hinge, and tapered crimson-black blade. Clean crisp dark outlines, consistent character scale and flat ground baseline across all 4 frames, generous clear green spacing with zero overlap between frames, NO red threads, NO energy slash trails, NO glowing VFX, NO sparks, NO drop shadows, NO motion blur, NO grid lines, NO text.
```

### Prefix B：路線三組件架勢版（人物與握柄手姿，供程式動態掛載圓盤鋸／大剪刀組件）
> 用於 `atk3`, `atk4`, `skill1`, `skill2`, `ult`, `saw_blitz`, `saw_finisher`（避免 AI 在小格內畫崩大型圓鋸或巨剪）：
```text
2D side-scrolling action game sprite sheet strip, 16:9 aspect ratio, strictly 4 evenly spaced horizontal animation frames (1x4 grid) arranged left to right on a pure solid bright chroma-key green background (#00FF00). Maintain exact 100% character consistency with the reference image: 2.5-head Vanillaware painterly chibi anime style, facing strictly right, long straight black hime-cut hair with red side ribbon, crimson eyes with tiny beauty mark under right eye, black choker, sailor collar with crimson tie, black-to-grey ombre open jacket with harness straps, black pleated skirt, thigh strap, leg band-aids, grey mid-calf socks, black loafers. Draw ONLY Chisa's body and empty/gripping hands in clear dynamic action silhouettes WITHOUT large bulky circular saw discs or giant blades obstructing her silhouette (she wears a slender red-and-black handle grip or keeps gripping hands ready so modular weapon overlays attach cleanly in-engine). Clean crisp dark outlines, consistent character scale and flat ground baseline, generous green spacing with zero overlap between frames, NO VFX, NO sparks, NO shadows, NO motion blur, NO grid lines, NO text.
```

---

## 二、 14 排角色動作逐幀提示詞

### 【組別 A：使用 Prefix A — 常態閉合曇切直繪（7 排）】

1. **`idle`（待機呼吸｜4 幀）**：同 `idle` 穩立呼吸循環，右手扣握赤紅環柄、刀身斜後微舉，左手自然放鬆垂側，尾端離地。
```text
Animation sequence: Calm poised idle breathing loop (4 frames, facing strictly right). Frame 1 (Neutral): Standing composed with feet apart, right hand gripping the pointed crimson D-loop handle of her closed crimson-black scissor-sword tilted gently forward-upward, left hand relaxed. Frame 2 (Inhale): Subtle chest/shoulder rise, hair tips swaying slightly. Frame 3 (Hold): Calm sharp crimson gaze. Frame 4 (Exhale): Seamless return to Frame 1.
```

2. **`run`（疾步前奔｜4 幀）**：武器斜收腰後離地，雙腿清晰交替。
```text
Animation sequence: Agile forward combat run cycle (4 frames, facing strictly right), weapon carried at waist-to-mid-calf clearance angled back so handle tail never touches ground. Frame 1 (Right Stride): Right leg stepping forward, left leg pushing back, hair/coat streaming backward. Frame 2 (Pass Left): Right foot planted under body, left knee driving forward. Frame 3 (Left Stride): Left leg forward full stride, right trailing. Frame 4 (Pass Right): Left foot planted under body, right knee lifting cleanly to loop into Frame 1.
```

3. **`jump`（起跳→升空→斜裁準備→落地｜4 幀）**
```text
Animation sequence: Crisp jump cycle (4 frames, facing strictly right). Frame 1 (Takeoff Crouch): Bending knees deeply gripping weapon back near hip. Frame 2 (Rising): Mid-air ascending with front knee tucked up, hair billowing downward. Frame 3 (Plunge Ready): Tilted forward mid-air angling closed blade diagonally forward-downward. Frame 4 (Land): Touching down firmly with knees cushioned.
```

4. **`dash`（靜默穿刺瞬移｜4 幀）**
```text
Animation sequence: High-speed shadow-step dash (4 frames, facing strictly right). Frame 1 (Launch): Low forward sprint crouch leaning 45 degrees right, blade tucked horizontally back. Frame 2 (Horizontal Blitz): Streamlined aerodynamic glide pose streaking right, hair/coat flat behind. Frame 3 (Brake): Front heel planting low to skid stop. Frame 4 (Reset): Snapping upright facing right.
```

5. **`atk1`（普攻 1 段《俱寂》橫剪｜4 幀）**
```text
Animation sequence: Combo attack 1 - crisp horizontal forward slash (4 frames, facing strictly right). Frame 1 (Windup): Drawing closed scissor-sword horizontally across right hip. Frame 2 (Active Cut): Stepping forward whipping weapon horizontally right. Frame 3 (Follow-through): Arm extended right slicing across center. Frame 4 (Recover): Drawing blade cleanly back to guard.
```

6. **`atk2`（普攻 2 段《俱寂》逆刃挑線｜4 幀）**
```text
Animation sequence: Combo attack 2 - upward diagonal reverse uppercut (4 frames, facing strictly right). Frame 1 (Low Coil): Dropping low on front knee dipping blade safely above ground. Frame 2 (Uppercut): Explosive bottom-left to top-right rising slash. Frame 3 (Apex): High extension facing right, blade raised diagonally up-right. Frame 4 (Settle): Stepping down softly.
```

7. **`hurt`（受擊硬直＆退場倒地｜4 幀）**
```text
Animation sequence: Hitstun knockback and recovery (4 frames, facing strictly right). Frame 1 (Shock): Torso recoil backward, crimson eyes wincing tight. Frame 2 (Stagger): Heavy lean back lifting front loafer, hair whipping forward. Frame 3 (Skid Brace): Low defensive crouch bracing facing right. Frame 4 (Regain Footing): Steady low guard crouch (also cleanly usable as knockdown/defeat frame).
```

---

### 【組別 B：使用 Prefix B — 路線三組件架勢＆電鋸／滑翔專用排（7 排）】

8. **`atk3`（《紛裂貫穿》雙刃組件突進交剪｜4 幀）**：無大刀遮身，專畫弓步前刺拉剪姿勢。
```text
Animation sequence: Combo attack 3 - piercing scissor lunge posture WITHOUT giant weapon blades overlapping the body (4 frames, facing strictly right). Frame 1 (Coil): Low forward crouch twisting shoulders back, both gripping hands positioned near right hip holding only a short red grip handle. Frame 2 (Lunge Thrust): Explosive forward dash lunge extending both arms forward-right in a wide V-open scissor wrench motion. Frame 3 (Snap Clamp): Both hands snapping decisively inward together straight ahead as if shutting giant invisible shears. Frame 4 (Pull Back): Drawing fists smoothly back into poised guard stance.
```

9. **`atk4`（《斷命之鋏》拋出脫手巨剪＋《撤弦》後撤｜4 幀）**
```text
Animation sequence: Finisher combo attack 4 - deploying detached hovering shears and backstep thread pull WITHOUT giant blades (4 frames, facing strictly right). Frame 1 (High Toss): Slight hop lifting both gripping hands high overhead to launch an invisible giant weapon forward. Frame 2 (Point & Command): Landing forward with right arm thrust forward-down and left hand poised by cheek as if suspending giant shears ahead. Frame 3 (Snap Trigger): Quick poised backstep leaning weight backward while snapping both right fingers down. Frame 4 (Thread Pull Recovery): Crisp backstep guard pose pulling an invisible taut thread backward with cool composed expression.
```

10. **`skill1`（《碎面構圖／解弦之眼》指尖狙視聚怪｜4 幀）**
```text
Animation sequence: Skill 1 - Eye of Unraveling sighting lunge WITHOUT weapon obstructing body (4 frames, facing strictly right). Frame 1 (Sighting): Crouched sharp pose lifting left index & middle fingers forming a tiny scissor-sight sign right before her crimson eye, right hand back at waist. Frame 2 (Cross-Grid Lunge): Sprinting violently forward right reaching right hand wide out to clasp enemies. Frame 3 (Snap Closure): Halting abruptly in wide athletic stance clapping both hands/arms horizontally shut toward center-right. Frame 4 (Calm Reset): Straightening smoothly with composed cool expression.
```

11. **`skill2`（《齒軌輪回》雙手合握延伸長柄變形姿｜4 幀）**
```text
Animation sequence: Skill 2 - Clockwork Gear weapon elongation transform stance WITHOUT bulky saw disc blocking character (4 frames, facing strictly right). Frame 1 (Grip Shift): Knees bent bracing waist, right and left hands spaced 30cm apart gripping a slender straight crimson pole handle horizontally across torso. Frame 2 (Gear Lock Twist): Twisting torso firmly clockwise cranking the slender pole handle forward as weight drops low. Frame 3 (Pull-In Anchor): Planted wide stance pulling both hands vigorously toward her center waist as if reeling in a storm with the pole pointed diagonally forward. Frame 4 (Saw Ready Stance): Low forward-leaning combat readiness holding the two-handed grip forward-right ready to rev.
```

12. **`ult`（終結技《即刻·歸無》F0–F3 站地橫向開剪架勢｜4 幀）**：巨剪尺寸超出畫面，本排僅畫人物站立地面雙手張開→合剪動作。
```text
Animation sequence: 4 distinct keyframe poses for Ultimate "Instantaneous Annihilation" (4 frames, facing strictly right, strictly grounded with BOTH feet planted, NO giant weapon blocking body, NO floating). Frame 1 (Beat 1 - Sighting): Three-quarter composed stance raising left index & middle fingers in front of her eye in an Eye of Unraveling scissor gesture, right hand poised gripping small handle by waist. Frame 2 (Beat 2 - Wide Arm Spread): Wide grounded athletic stance stretching both gripping arms FAR apart horizontally left and right as if wrenching open colossal invisible shears across waist level. Frame 3 (Beat 3 - Horizontal Guillotine Snap): Leaning resolutely forward slamming both forearms violently SHUT straight ahead at chest height, hair and coat jacket billowing dramatically back. Frame 4 (Beat 4 - Cold Curtain Call): Upright authoritative finishing stance lowering right hand calmly by her side, cool composed expression.
```

13. **`saw_blitz`（⭐路線三新增 Row 12：《鋸環·疾攻》雙手壓鋸＋`IMG_5819` 單腿側踹甩鋸｜4 幀）**
```text
Animation sequence: Buzzsaw Poleaxe assault combos WITHOUT the giant saw disc obscuring body (4 frames, facing strictly right). Frame 1 (Grind Hold Pose): Low grounded forward brace gripping a slender straight red pole diagonally forward with both hands spaced apart, leaning shoulder weight forward for sustained spinning-saw loop. Frame 2 (Heavy Surge Push): Driving forward with torso leaning low pressing both hands forward-right against recoil. Frame 3 (Roundhouse Saw Kick Windup): Pivoting on left loafer while twisting hips open, lifting right leg up high for a spinning side kick. Frame 4 (High Side Kick Strike): Dynamic signature single-leg kick pose (inspired by Wuthering Waves Chisa) standing firmly on left leg while whipping right leg horizontally high forward-right at chest height to kick-spin the heavy poleaxe forward, skirt and long dark hair flaring dramatically backward.
```

14. **`saw_finisher`（⭐路線三新增 Row 13：《鋸環·終結》重劈落地 ＋ 《命弦·掠行》踩武器滑翔｜4 幀）**
```text
Animation sequence: Two-part special poses WITHOUT giant weapon disc covering character (4 frames, facing strictly right). Frame 1 (Saw Finisher Leap): High dynamic airborne leap holding both hands overhead gripping a slender red pole shaft winding up for an overhead cleave. Frame 2 (Saw Finisher Slam): Deep explosive crouched ground-slam posture bringing both gripping arms crashing straight down in front of her boots. Frame 3 (Weapon Glide Surf): Mid-air cool balanced weapon-surfing glide pose—knees slightly bent balancing upright with both loafers stacked as if riding a narrow horizontal hoverboard/scissor weapon underneath her feet, arms relaxed out for balance, hair streaming cleanly behind. Frame 4 (Plunge Slash Drop): Mid-air tilted forward diving strike dropping downward toward ground.
```

---

## 三、 路線三「獨立武器組件貼圖」提示詞（5 張 RGBA 模組件）

> 以下 5 張採純亮綠幕（`#00FF00`，僅 `saw_core` 用純黑底 `#000000` `ADD`）生成後以 `chroma_key_green` 去背，精準對齊樞紐中心點供 `ChisaController` 60 FPS 旋轉與組合！

### 1. `public/assets/vfx/chisa_saw_shaft.png`（`512×256` RGBA｜圓鋸戰柄＋弧刃外框）
```text
Single 2D anime weapon component isolated centered horizontally on a pure solid bright chroma-key green background (#00FF00), facing strictly right, Vanillaware crisp dark linework matching Chisa's weapon Kumokiri. Design ONLY the elongated crimson-red poleaxe shaft and open crescent outer guard frame WITHOUT any spinning saw disc inside: a long slender crimson-red and dark obsidian-black mechanical shaft extending horizontally from the pointed D-loop grip on the left toward a circular gold-and-black clockwork gear hub on the right, paired with two bold curved crimson-black crescent outer frame prongs arching around an open empty circular space at the right hub where a spinning disc will mount. Clean flat studio lighting, zero motion blur, zero glow halo, no characters, no text.
```

### 2. `public/assets/vfx/chisa_saw_disc.png`（`512×512` RGBA｜`IMG_5819` 星芒旋轉鋸齒圓盤）
```text
Single 2D anime game weapon component isolated and strictly centered at exact dead-center (50%, 50%) inside a 1:1 square on a pure solid bright chroma-key green background (#00FF00), straight-on orthographic top view (perfect circle, NO perspective tilt!). Design Chisa's transformed mechanical rotary buzzsaw disc ("鋸環") matching her crimson-black weapon style: a symmetrical multi-blade rotating circular buzzsaw wheel composed of 8 sharp swept hooked crimson-red and dark obsidian-black metallic scythe-teeth curving radially in clockwise rotation direction around a heavy dark-metallic & gold toothed gear inner ring, leaving a small clean circular hub socket at dead center. Crisp Vanillaware painterly metallic highlights and sharp dark outlines, generous green margin around all outer tooth tips so zero teeth touch edges, zero blur, no glowing fog, no characters, no text.
```

### 3. `public/assets/vfx/chisa_saw_core.png`（`256×256`｜純黑底 `#000000` `ADD` 藍紫電光軸心）
```text
2D anime game VFX glow core strictly centered at exact (50%, 50%) inside a 1:1 square (256x256) on a pure solid pitch-black background (#000000), designed for additive blending (ADD mode). An intense radiant electric indigo-blue and violet-magenta starlight mechanical energy core (#38bdf8 center fading into #8b5cf6 and sharp #e11d48 outer rim lightning arcs) with 4 sharp thin diamond star flares, compact cleanly inside 65% of the frame so zero glow touches image borders. Crisp graphic anime shading, zero grey fog, no text.
```

### 4. `public/assets/vfx/chisa_scissor_blade_top.png`（`512×256` RGBA｜巨剪上半刃＋赤紅環柄）
```text
Single 2D anime weapon half-blade component isolated centered horizontally on a pure solid bright chroma-key green background (#00FF00), facing strictly right, straight-on 2D side profile. Design ONLY the UPPER movable shear blade assembly of Chisa's "Kumokiri" scissor-blade ("曇切"): on the left end is the pointed crimson-red D-loop handle extending right into a circular gold-and-black clockwork gear pivot ring, and extending straight horizontally to the right is a single razor-sharp slender crimson-red and dark-black upper broadblade tip. Sharp dark outlines, cleanly separated so another blade pivots beneath the gold gear ring, zero shadows, zero blur, no characters, no text.
```

### 5. `public/assets/vfx/chisa_scissor_blade_bot.png`（`512×256` RGBA｜巨剪下半刃＋銀黑翼護手）
```text
Single 2D anime weapon half-blade component isolated centered horizontally on a pure solid bright chroma-key green background (#00FF00), facing strictly right, straight-on 2D side profile. Design ONLY the LOWER opposing shear blade assembly of Chisa's "Kumokiri": on the left-lower end is the swept layered silver-black curved feather/wing guard attached to a dark-gold gear pivot mount at center-left, and extending straight horizontally to the right is a sleek razor-sharp obsidian-black metallic lower scissor blade edge highlighted with thin crimson trim. Crisp dark outlines, zero shadows, zero blur, no characters, no text.
```

---

## 四、 終結技 `IMG_5818` 破框動態 Cut-in 提示詞（雙層結構）

> 對應方案二 `HUDScene` 雙層架構：**底層橫幅（暗夜都市紅弦＋右眼星芒）** ＋ **上層無遮罩前景（白色繃帶剪刀手大幅衝出橫幅外緣）**。

### 1. 底層橫幅：`public/assets/cutins/chisa_ult.png`（`1280×360`｜`21:9` 裁為 `1280×360`｜`textSide: 'left'`）
```text
Dramatic anime ultimate skill cut-in horizontal wide banner illustration (21:9 aspect ratio, composition framed cleanly so Chisa sits on the RIGHT-CENTER 55% and the LEFT 40% remains open dark night-city void for UI typography). Inspired by Chisa's iconic Eye of Unraveling closeup in Wuthering Waves (2.5-head Vanillaware painterly chibi-anime aesthetic): Chisa stands poised facing slightly left-forward with her left eye calmly shut and her right eye wide open glowing intensely with a luminous violet-white four-point cross star flare inside her crimson iris, encircled by razor-thin glowing lilac-white concentric geometric reticle rings floating cleanly over her right eye. Her long black hime-cut hair with red side ribbon flows softly behind her, wearing her black choker, sailor collar with crimson tie, and dark grey-black open cardigan. In the bottom-right foreground edge, reveal the opened crimson-and-black scissor blades of Kumokiri angled diagonally. Do NOT cover her face with big hands in this layer. Background shows dark moody deep indigo-purple twilight city silhouettes laced with sleek diagonal glowing crimson fate threads (#e11d48) and subtle electric violet lightning aura, keeping the LEFT 40% deep dark and uncluttered for crisp white/rose UI text. High-contrast painterly lighting, NO text, NO subtitles, NO watermark.
```

### 2. 上層破框前景件：`public/assets/cutins/chisa_ult_fg.png`（`1280×360` RGBA｜純亮綠幕 `#00FF00` 去背，疊於無遮罩 `overflowContainer`）
```text
Isolated dramatic anime foreground hand overlay centered in the middle-right lower foreground on a pure solid bright chroma-key green background (#00FF00). ONLY draw a large dramatic foreshortened left forearm and pale anime hand reaching forward toward the camera in a sharp scissor-peace sign (index and middle fingers spread open cleanly like scissor blades, thumb tucked, ring/pinky curled), with thin white medical bandage strips wrapped neatly around her ring finger and wrist/knuckles, matching Chisa's bandaged hand in Wuthering Waves. Leave the upper face area and entire rest of the canvas 100% pure bright chroma-key green (#00FF00) with generous margins so ONLY the single giant foreshortened bandaged scissor-hand breaks dramatically across the foreground frame without any character body, background, or threads. Crisp painterly shading and dark outlines, NO blur, NO drop shadow, NO text.
```

---

## 五、 4 張純黑底 `#000000` `ADD` 戰鬥 VFX 提示詞

### 1. `public/assets/vfx/chisa_scissor_slash.png`（`1024×256`｜`4×1` 橫條 `ADD`）
```text
2D anime game VFX sprite sheet strip, strictly 4 evenly spaced horizontal animation frames (4x1 grid, 1024x256 total, each frame cleanly centered inside its own 256x256 cell) on a pure solid pitch-black background (#000000), designed for ADD blending. High-contrast razor-sharp crimson-red (#e11d48), dark cherry (#9f1239), and pure white core (#ffffff) crossing scissor slash arcs with taut snapped red fate threads. Frame 1: Open X-shaped crimson-white diagonal blades entering cleanly. Frame 2: Sharp horizontal snapping closure flash clamping straight right with stretched white-red thread lines. Frame 3: Forward piercing thrust crescent and recoiling snapped string shards. Frame 4: Cleanly dissipating crimson thread sparks well inside margins. Zero grey fog, zero blur, no characters, no grid lines, no text.
```

### 2. `public/assets/vfx/chisa_chainsaw_sparks.png`（`1024×256`｜`4×1` 橫條 `ADD`）
```text
2D anime game VFX sprite sheet strip, strictly 4 evenly spaced horizontal animation frames (4x1 grid, 1024x256 total, each frame centered inside 256x256) on a pure solid pitch-black background (#000000), designed for ADD blending. High-speed crimson-violet rotary buzzsaw grinding crescent sparks (#e11d48 crimson, #a855f7 violet-magenta, #38bdf8 cyan-electric sparks, #ffffff core). Frame 1: Tight forward ignition burst cone. Frame 2: Spinning hooked crimson-violet grinding wheel arc throwing sharp sparks. Frame 3: Peak violent electric rotary shred halo filling 75% of cell with crisp jagged sparks. Frame 4: Dispersing curved spark fragments fading cleanly inside borders. Zero fog, zero blur, no text.
```

### 3. `public/assets/vfx/chisa_red_threads.png`（`512×512`｜`1×1` 正方形 `ADD`）
```text
2D anime game VFX texture effect centered cleanly inside a 1:1 square (512x512) on a pure solid pitch-black background (#000000), designed for ADD blending. Intricate geometric cross-target web of glowing razor-thin crimson fate threads (#e11d48), pure white core intersections (#ffffff), and lilac-violet Eye-of-Unraveling circular reticle ticks converging at dead center, tapering cleanly to pure pitch black well before edges. Crisp vector-sharp anime VFX linework, zero blur, no characters, no text.
```

### 4. `public/assets/vfx/chisa_space_cut.png`（`1024×256`｜`4×1` 橫條 `ADD`）
```text
2D anime game VFX sprite sheet strip, strictly 4 evenly spaced horizontal animation frames (4x1 grid, 1024x256 total, each frame centered inside 256x256) on a pure solid pitch-black background (#000000), designed for ADD blending. Chisa ultimate horizontal dimensional space-severing rift in blinding white core (#ffffff), crimson red (#e11d48), and deep havoc violet crackles (#9333ea). Frame 1: Razor-thin white-crimson horizontal laser thread cut. Frame 2: Horizontal spatial tear cracking vertically open with snapped red string tension spikes. Frame 3: Peak geometric crimson-magenta dimensional shard shatter along the horizontal cut line well inside cell margins. Frame 4: Fading hollow crimson rift seam and angular dust sparks. Zero fog, no characters, no text.
```

---

## 六、 14 排初始化與拼表腳本範本（支援 `saw_blitz` / `saw_finisher`）

```bash
# Step A: 初始化千咲 1536x3584 (4x14) 空白圖集與 aseprite.json（含圓鋸與滑翔 2 排擴充）
python3 -c "
import json
from pathlib import Path
from PIL import Image
out = Path('public/assets/characters/chisa')
out.mkdir(parents=True, exist_ok=True)
rows = ['idle','run','jump','dash','atk1','atk2','atk3','atk4','skill1','skill2','ult','hurt','saw_blitz','saw_finisher']
Image.new('RGBA', (1536, 256 * len(rows)), (0, 0, 0, 0)).save(out / 'sprite-sheet-alpha.png')
frames, tags = [], []
for r, name in enumerate(rows):
    start = r * 4
    for c in range(4):
        idx = start + c
        frames.append({
            'filename': str(idx),
            'frame': {'x': c * 384, 'y': r * 256, 'w': 384, 'h': 256},
            'rotated': False, 'trimmed': False,
            'spriteSourceSize': {'x': 0, 'y': 0, 'w': 384, 'h': 256},
            'sourceSize': {'w': 384, 'h': 256},
            'duration': 80,
        })
    tags.append({'name': name, 'from': start, 'to': start + 3, 'direction': 'forward'})
(out / 'aseprite.json').write_text(json.dumps({
    'frames': frames,
    'meta': {'app': 'chisa-pipeline-v3', 'size': {'w': 1536, 'h': 256 * len(rows)}, 'frameTags': tags}
}, ensure_ascii=False, indent=2), encoding='utf-8')
print(f'Initialized chisa 1536x{256 * len(rows)} ({len(rows)} rows) atlas skeleton.')
"

# Step B: 逐排將生成好的綠幕 1x4 橫條拼入圖集
for state in idle run jump dash atk1 atk2 atk3 atk4 skill1 skill2 ult hurt saw_blitz saw_finisher; do
  python3 scripts/splice_banana_strip.py \
    --strip "input/characters/chisa/banana_strips/${state}.jpg" \
    --atlas-dir public/assets/characters/chisa \
    --state "$state" \
    --frames 4 \
    --target-height 206
done
```
