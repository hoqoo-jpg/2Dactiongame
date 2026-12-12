# 千咲（`chisa`）12 排精靈圖、VFX 與 Cut-in 資產生成提示詞手冊

> **前置必鎖參考原畫**：生成以下任何一排動作精靈圖或 Cut-in 時，務必僅掛載已定案的 [base-source.png](../input/characters/chisa/base-source.png)（`1024×1024`，`0.910×` 曇切武器比例版）作為唯一外觀參考，確保人物髮色、服飾細節與「曇切」構造零漂移。
> **生成規格標準**：
> * **角色動作排（12 排）**：比例 `16:9`（推薦 `1344×756` 或同級寬圖），純亮綠幕 `#00FF00`、`1×4` 水平四幀嚴格朝右。
> * **VFX 資產（4 張）**：純實黑底 `#000000`（四角像素全為 `0`），用於 Phaser `BlendModes.ADD`，禁止雜光與灰底。
> * **終結技 Cut-in（1 張）**：`1280×360` 超寬橫幅（人物偏右，左側保留純暗空間供 `textSide: 'left'` 排版）。

---

## 一、 全 12 排共用前置鎖定詞（Global Prefix）

生成每一排角色動畫時，請將以下整段英文直接貼在該排 `Animation sequence` 的最前面：

```text
2D side-scrolling action game sprite sheet strip, 16:9 aspect ratio, strictly 4 evenly spaced horizontal animation frames (1x4 grid) arranged left to right on a pure solid bright chroma-key green background (#00FF00). Maintain exact 100% character consistency with the reference image: 2.5-head Vanillaware painterly chibi anime style, facing strictly right, long straight black hime-cut hair with a small red ribbon tied on her hair side, crimson-red eyes with a tiny beauty mark under her right eye, black choker, white-trimmed sailor collar with crimson ribbon tie over dark charcoal inner shirt, black-to-grey ombre open jacket with shoulder harness straps, black pleated skirt with asymmetrical belt strap, right thigh black ring strap, beige band-aids on left upper thigh and right knee, dark grey mid-calf socks, black loafers. Holding her asymmetrical crimson-black mechanical scissor-sword weapon ("曇切") at balanced 0.91x body-height scale (NOT towering excessively above her head; pointed crimson D-loop handle tail and swept layered silver-black wing-blade guard staying around mid-calf height above the ground, never dragging under her shoes), circular black-and-gold clockwork gear hinge, and tapered crimson-black blade. Clean crisp dark outlines, consistent character scale and flat ground baseline across all 4 frames, generous clear green spacing with zero overlap between frames, NO red threads, NO energy slash trails, NO glowing VFX, NO sparks, NO drop shadows, NO motion blur, NO grid lines, NO text.
```

---

## 二、 黃金 12 排精靈圖逐幀英文提示詞

### Row 0：`idle`（待機呼吸｜4 幀｜`[150, 150, 150, 150]`）
```text
Animation sequence: Calm poised idle breathing loop (4 frames, facing strictly right). Frame 1 (Neutral): Standing composed with feet shoulder-width apart, right hand gripping the pointed crimson D-loop handle of her closed crimson-black scissor-sword tilted gently forward-upward across her side, free left hand relaxed with poised fingers. Frame 2 (Inhale): Subtle gentle chest and shoulder rise, long black hair tips and jacket hem swaying softly 1-2px backward. Frame 3 (Hold): Calm sharp crimson gaze, weapon tip dipping smoothly a tiny amount in balanced breathing rhythm. Frame 4 (Exhale): Returning seamlessly to Frame 1 neutral stance for a smooth infinite loop.
```

### Row 1：`run`（疾步前奔｜4 幀｜`[85, 85, 85, 85]`）
```text
Animation sequence: Agile rhythmic forward combat run cycle (4 frames, facing strictly right). Weapon carried cleanly at waist-to-mid-calf clearance with blade angled slightly back so the crimson D-loop tail never touches the ground. Frame 1 (Right Stride): Leaning briskly forward, right leg stepping far ahead heel-first, left leg pushing off behind, jacket coattails and long hair streaming back. Frame 2 (Pass Left): Right foot planted under center of gravity, left knee driving forward, hair flowing smoothly behind shoulders. Frame 3 (Left Stride): Left leg extending ahead at full stride, right leg trailing behind, crimson-black scissor-sword held steady behind hip. Frame 4 (Pass Right): Left foot planted under center, right knee lifting forward to connect seamlessly back to Frame 1.
```

### Row 2：`jump`（起跳→滯空→斜劈準備→落地｜4 幀｜`[80, 110, 110, 90]`）
```text
Animation sequence: Crisp airborne jump and landing cycle (4 frames, facing strictly right). Frame 1 (Takeoff Crouch): Bending knees deeply on the ground, gripping the crimson D-loop handle tightly back near hip, ready to spring upward. Frame 2 (Rising Ascent): Mid-air ascending pose with front knee tucked up and rear leg extended down, long dark hair and open cardigan billowing downward. Frame 3 (Air Dive Ready): Mid-air tilted forward diving posture angling the closed scissor-sword diagonally forward-downward to slice down. Frame 4 (Clean Landing): Touching down firmly on both loafers with knees cushioned, coat tails and hair settling softly.
```

### Row 3：`dash`（靜默穿刺瞬移｜4 幀｜`[45, 70, 65, 55]`）
```text
Animation sequence: High-speed forward shadow-step dash (4 frames, facing strictly right). Frame 1 (Burst Crouch): Explosive low forward sprint launch, torso leaning 45 degrees forward, scissor-sword tucked horizontally behind right hip with handle clear above ground. Frame 2 (Horizontal Blitz): Streamlined aerodynamic horizontal glide pose streaking right, hair and coat jacket flared straight behind her, blade trailing parallel behind. Frame 3 (Heel Brake): Planting front heel low to skid to a sudden crisp stop, leaning slightly back to absorb momentum. Frame 4 (Snap Stance): Snapping upright into composed combat readiness facing right.
```

### Row 4：`atk1`（普攻 1 段《俱寂》橫剪斷弦｜4 幀｜`[50, 60, 110, 130]`）
```text
Animation sequence: Combo attack 1 - crisp horizontal forward scissor-blade slash (4 frames, facing strictly right). Frame 1 (Windup): Rotating shoulders slightly back, drawing the closed crimson-black scissor-sword horizontally across her right hip. Frame 2 (Active Cut): Stepping cleanly forward with right foot while whipping the weapon horizontally forward to the right in a sharp cutting arc. Frame 3 (Extended Follow-through): Arm fully extended right with weapon tip slicing past center-right, long black hair whipped behind from momentum. Frame 4 (Recover): Smoothly drawing the blade back to balanced guard stance.
```

### Row 5：`atk2`（普攻 2 段《俱寂》逆刃挑線｜4 幀｜`[50, 60, 110, 135]`）
```text
Animation sequence: Combo attack 2 - swift upward diagonal reverse-edge uppercut slash (4 frames, facing strictly right). Frame 1 (Low Coil): Dropping low onto bent front knee, dipping the crimson-black scissor-sword downward behind her front shin without touching the ground. Frame 2 (Active Uppercut): Driving upward in an explosive bottom-left to top-right diagonal rising slash, lifting the blade cleanly above shoulder height. Frame 3 (Apex Extension): High poised apex pose facing right, blade raised diagonally up-right, coat skirts flaring cleanly. Frame 4 (Settle): Stepping down softly back to steady footing.
```

### Row 6：`atk3`（普攻 3 段《俱寂》雙刃張開成剪刀→合攏夾斬｜4 幀｜`[60, 75, 135, 145]`）
```text
Animation sequence: Combo attack 3 - wide V-opening giant tailor shears snap-shut clamp cut (4 frames, facing strictly right). Weapon blades mechanically open apart at the circular gold clockwork gear hinge! Frame 1 (Open Wide): Lunging forward while pulling the weapon wide open from its central gold gear into giant V-shaped separated crimson and black scissor blades facing forward-right. Frame 2 (Snap Clamp Strike): Whipping both open scissor blades violently shut horizontally toward center-right, snapping the blades closed together in a decisive cutting crush. Frame 3 (Closed Clamp Hold): Locked horizontal closed-blade strike stance holding the pinch point forward, hair flaring dynamically. Frame 4 (Withdraw): Lifting the closed scissor-sword smoothly back to ready posture.
```

### Row 7：`atk4`（普攻 4 段《俱寂》終點重劈｜4 幀｜`[70, 90, 150, 165]`）
```text
Animation sequence: Combo finisher attack 4 - high overhead crimson shear cleave slam (4 frames, facing strictly right). Frame 1 (High Lift): Rising onto toes / slight micro-hop while raising the slightly parted crimson-black scissor-sword high above her right shoulder with both hands. Frame 2 (Crushing Downward Cleave): Bringing the heavy scissor-sword crashing powerfully downward-right in a full-body vertical cleave, knee bending sharply into the slam while blade snaps shut just above ground level. Frame 3 (Impact Hold): Deep weighted low follow-through pose after the heavy cleave, long black hair whipping forward around her shoulders. Frame 4 (Poised Recovery): Rising smoothly upright with weapon held calmly by her right side, cool composed expression.
```

### Row 8：`skill1`（戰技一《碎面構圖／解弦之眼》大張巨剪突進聚怪｜4 幀｜`[65, 95, 155, 120]`）
```text
Animation sequence: Skill 1 - Eye of Unraveling forward dash with wide open giant shears snap-close (4 frames, facing strictly right). Frame 1 (Eye Glint Prepare): Sharp focused forward crouch holding the scissor-sword with left fingertips near her cheek/eye in a subtle scissor-sighting gesture while the weapon hinge begins opening into two blades. Frame 2 (Open-Blade Lunge): Sprinting violently forward right holding the weapon blades split wide open like giant V-shaped crimson-black tailor scissors sweeping forward to gather enemies. Frame 3 (Decisive Shear Close): Stopping sharply in a powerful wide stance and slamming both giant scissor blades together horizontally in front of her to sever space cleanly. Frame 4 (Calm Reset): Lowering the closed crimson-black scissor-sword gracefully to her right side.
```

### Row 9：`skill2`（戰技二《齒軌輪回》齒輪咬合變形電鋸→前推絞殺｜4 幀｜`[80, 130, 195, 135]`）
```text
Animation sequence: Skill 2 - Clockwork Gear Transformation into roaring chainsaw surge (4 frames, facing strictly right). The weapon visibly shifts into heavy mechanical chainsaw mode! Frame 1 (Gear Lock): Gripping the pointed crimson D-loop handle with right hand and bracing the central gold clockwork gear with left hand as mechanical saw-teeth ridges extend cleanly along the upper red-black blade edge. Frame 2 (Rev & Brace): Leaning weight low and bracing the heavy saw-toothed crimson chainsaw diagonally across her torso ready to rev forward. Frame 3 (Chainsaw Thrust Grind): Driving forward-right in a low forceful two-handed thrust pressing the mechanical saw-toothed blade straight ahead horizontally. Frame 4 (Recoil Control): Pulling the grinding blade slightly back into a balanced armored combat stance.
```

### Row 10：`ult`（終結技《即刻·歸無》F0–F3 嚴格對應 4 節拍｜4 幀）
```text
Animation sequence: 4 distinct keyframe poses for Chisa Ultimate "Instantaneous Annihilation" (4 frames, facing strictly right, strictly grounded with BOTH feet planted near ground level, NO floating or falling giant swords). Frame 1 (Beat 1 - Eye of Unraveling Stance): Composed front-facing three-quarter stance raising the crimson scissor-sword diagonally across her chest while holding her left index and middle fingers near her glowing crimson eye in a thread-cutting sight pose. Frame 2 (Beat 2 - Grounded Wide Shear Spread): Standing firmly grounded with wide athletic footing, holding the weapon horizontally across center body with both hands wrenching the gold clockwork gear WIDE OPEN into two huge opposing V-shaped crimson-black shear blades spanning left and right. Frame 3 (Beat 3 - Full-Screen Horizontal Snap Shut): Leaning resolutely forward and slamming the giant horizontal scissor blades cleanly SHUT in one razor-sharp horizontal guillotine snap right across waist-to-chest height, coat and hair billowing dramatically backward. Frame 4 (Beat 4 - Cold Curtain Call): Calm authoritative closing pose standing upright, briskly flicking the closed crimson-black scissor-sword downward at her right side with cool composed glare.
```

### Row 11：`hurt`（受擊退格＆敗陣倒地定格｜4 幀｜`[65, 85, 65, 55]`）
```text
Animation sequence: Hitstun knockback recoil and recovery (4 frames, facing strictly right). Frame 1 (Impact Shock): Sharp torso recoil backward from a frontal blow, crimson eyes narrowed tightly in wince, weapon knocked slightly back out of guard. Frame 2 (Peak Stagger): Heavy backward stagger leaning back with front loafer lifting off the floor, coat lapels and long black hair whipping forward from inertia. Frame 3 (Skid Brace): Sliding backward into a crouched defensive brace keeping weapon held low in front with handle safely clear of floor. Frame 4 (Regain Footing): Replanting both feet steadily, lowering into a resilient ready crouch with eyes sharp and composed.
```

---

## 三、 純黑底 `ADD` VFX 資產提示詞（4 張）

> **生成鐵則**：所有 VFX 必須輸出於 **純實黑底（`#000000`）**，嚴禁出現人物本體、地面影子、灰色邊框或網格線；實機載入將使用 `Phaser.BlendModes.ADD` 疊加，因此邊緣外圍像素亮度必須徹底歸零。

### 1. `public/assets/vfx/chisa_scissor_slash.png`（`1024×256`｜`4×1` 橫條 `spritesheet`）
```text
2D anime game VFX sprite sheet strip, 4:1 wide banner or 4 evenly spaced horizontal animation frames (4x1 grid, 1024x256 total, each frame cleanly centered inside its own 256x256 cell) on a pure solid pitch-black background (#000000). High-contrast razor-sharp crimson-red (#e11d48), dark cherry (#9f1239), pure white core (#ffffff), and thin obsidian-black accent slash arcs designed for additive blending (ADD mode) representing two tailor scissor blades crossing and snapping shut with fine crimson fate threads. Frame 1: Two opposing tilted diagonal bright crimson-white razor arcs entering from top-left and bottom-left forming an open X-scissor windup. Frame 2: Sharp snapping scissor-closure flash—two brilliant white-crimson curved blades slamming tightly together horizontally toward the right with taut glowing red thread filaments stretching across the cut line. Frame 3: Post-snap shockwave burst—tapered crimson-white forward thrust crescent plus 3-4 razor-thin snapped red string fragments recoiling outward. Frame 4: Cleanly dissipating embers of crimson-pink thread sparks vanishing well inside the cell margin. Zero blur halo, crisp sharp anime VFX vector-like edge, no characters, no floor, no grid lines, no text.
```

### 2. `public/assets/vfx/chisa_chainsaw_sparks.png`（`1024×256`｜`4×1` 橫條 `spritesheet`）
```text
2D anime game VFX sprite sheet strip, strictly 4 evenly spaced horizontal animation frames (4x1 grid, 1024x256 total, each frame centered inside its own 256x256 cell) on a pure solid pitch-black background (#000000). Designed for additive blending (ADD mode): ferocious high-speed mechanical chainsaw sawtooth grinding arc and violet-crimson electric sparks in crimson red (#e11d48), havoc magenta-violet (#c026d3), gold gear sparks (#eab308), and blinding white core (#ffffff). Frame 1: Ignition spark cluster erupting in a tight forward cone with small rotating sawtooth notches. Frame 2: Rapidly spinning glowing sawtooth grinding ellipse shooting jagged crimson-gold sparks backward and forward. Frame 3: Peak violent multi-teeth tearing vortex with sharp electric magenta streaks, gold metallic sparks, and intense white friction core filling 75% of the cell safely away from edges. Frame 4: Fading trailing arcs of spinning spark droplets and severed dark-red energy shards. Crisp high-contrast anime linework, zero soft grey fog, no characters, no floor, no grid lines, no text.
```

### 3. `public/assets/vfx/chisa_red_threads.png`（`512×512`｜`1×1` 單張正方形貼圖）
```text
2D anime game VFX texture effect centered cleanly inside a 1:1 square (512x512) on a pure solid pitch-black background (#000000), designed for additive blending (ADD mode). An intricate geometric cross-target web of glowing razor-thin crimson-red fate threads (#e11d48), bright cherry-white core knots (#ffffff), and subtle golden needle-eye crosshair ticks (#eab308) converging toward a crisp central diamond crosshair lock-on reticle. Sharp taut thread lines cross cleanly over the center like tailor cutting guidelines, tapering cleanly to pure pitch black well before reaching the image borders so zero lines clip at the edges. Ultra crisp luminous anime VFX linework, zero cloudy blur, no characters, no grid lines, no text.
```

### 4. `public/assets/vfx/chisa_space_cut.png`（`1024×256`｜`4×1` 橫條 `spritesheet`）
```text
2D anime game VFX sprite sheet strip, strictly 4 evenly spaced horizontal animation frames (4x1 grid, 1024x256 total, each frame centered inside its own 256x256 cell) on a pure solid pitch-black background (#000000). Designed for additive blending (ADD mode): Chisa ultimate skill "Instantaneous Annihilation" horizontal dimensional space-severing rift in pure white core (#ffffff), vibrant crimson red (#e11d48), and deep violet-crimson edge crackles (#9f1239). Frame 1: Razor-thin blinding white-crimson horizontal laser-cut thread slicing straight across the middle with tiny inward tension spikes. Frame 2: The horizontal spatial cut tearing violently open vertically—jagged geometric crimson-white rift fissure cracking outward with snapping red thread strings. Frame 3: Peak delayed spatial shatter explosion—dense horizontal crimson-magenta geometric glass-like dimension shards bursting up and down along the rift axis while outer boundary fades safely inside cell bounds. Frame 4: Collapsing hollow crimson rift seam and drifting sharp triangular spark fragments dissipating cleanly. Zero grey background fog, crisp graphic anime shading, no characters, no floor, no text.
```

---

## 四、 終結技 Cut-in 橫幅提示詞

### `public/assets/cutins/chisa_ult.png`（`1280×360`｜`21:9` 裁為 `1280×360`｜HUD `textSide: 'left'`）
```text
Dramatic anime ultimate skill cut-in horizontal wide banner illustration (21:9 aspect ratio, composition framed cleanly so the character sits on the RIGHT 55% and the LEFT 40% remains open dark ink-black void for UI text). Vanillaware painterly anime close-up portrait of Chisa (same 2.5-head painterly style and exact design as the reference: long straight black hime-cut hair with red side ribbon, sharp focused crimson eyes glowing subtly with faint rainbow-prismatic Eye of Unraveling glint and tiny beauty mark under her right eye, black choker, white-trimmed sailor collar with crimson tie, dark charcoal-grey ombre open jacket). She is framed dynamically on the right side glancing intensely left toward the viewer while raising the giant crimson-black tailor scissor-sword "曇切" horizontally across the foreground with its circular gold clockwork gear hinge gleaming and razor blade blades parting open slightly. The left 40% background is deep obsidian ink-black (#09090b) laced with thin taut glowing crimson fate threads (#e11d48) and tiny sharp red crystal shards converging toward the right—dark and uncluttered on the left so bright white/rose typography stays super legible. Crisp painterly highlights, dramatic rim lighting, NO text, NO logos, NO watermark.
```

---

## 五、 產圖驗收 QA 與拼表指令範本

### 1. 產圖逐項驗收清單（過關才可入圖集）
1. **武器比例與不拖地鎖死**：確認 12 排每格中「曇切」長度始終維持約 `0.90×` 身高（**勿回彈成超過頭頂的高塔巨刃**），且 `idle`/`run`/`dash` 中尖尾赤紅環柄不刺入地面基準線。
2. **剪刀開合 vs 電鋸結構區分**：
   * `atk3`、`skill1`、`ult F1` 必須能一眼看出「中央金齒輪打開、黑紅雙刃分開成大剪刀」；
   * `skill2` 必須呈現「齒輪咬合轉成鋸齒條的電鋸絞殺姿」，不可畫成普通長刀平砍。
3. **純綠幕無雜染與四邊不連黏**：確保相鄰 4 個動作之間有清楚 `#00FF00` 綠幕間隔，且不得夾帶紅線、火花或地上陰影；若有銀灰襪緣沾綠邊，交由 `chroma_key_green` 雙層 despill 處理。
4. **VFX 邊界全黑驗證**：4 張 `public/assets/vfx/chisa_*.png` 產出後以 Pillow 檢查四邊邊界像素最大值需為 `0`（或壓暗截斷 `< 10` 為純 `0`），防止實機 `ADD` 疊加出現方框髒邊。

### 2. 初始化空圖集並使用 2D 連通域腳本拼表
> 注意：`scripts/splice_banana_strip.py` 會讀取目標資料夾既有的 `sprite-sheet-alpha.png` 與 `aseprite.json`。開始拼接千咲第 1 排前，先初始化空白畫布與 `frameTags` 骨架，再逐排執行拼表（單腳本即自動完成去綠幕、2D 8-連通域姿勢分離、等比對齊腳底 `y = 232` 與水平重心 `x = 198`）。

```bash
# Step A: 初始化 1536x0 骨架（每執行一次 splice_banana_strip.py 自動擴展一排並寫入 frameTags）或直接建立 4x12 標準空白圖集與 aseprite.json
python3 -c "
import json
from pathlib import Path
from PIL import Image
out = Path('public/assets/characters/chisa')
out.mkdir(parents=True, exist_ok=True)
rows = ['idle','run','jump','dash','atk1','atk2','atk3','atk4','skill1','skill2','ult','hurt']
Image.new('RGBA', (1536, 3072), (0, 0, 0, 0)).save(out / 'sprite-sheet-alpha.png')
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
    'meta': {'app': 'chisa-pipeline', 'size': {'w': 1536, 'h': 3072}, 'frameTags': tags}
}, ensure_ascii=False, indent=2), encoding='utf-8')
print('Initialized empty chisa 1536x3072 atlas skeleton.')
"

# Step B: 逐排將生成好的綠幕 1x4 橫條拼入圖集（依序對 idle..hurt 執行）
for state in idle run jump dash atk1 atk2 atk3 atk4 skill1 skill2 ult hurt; do
  python3 scripts/splice_banana_strip.py \
    --strip "input/characters/chisa/banana_strips/${state}.jpg" \
    --atlas-dir public/assets/characters/chisa \
    --state "$state" \
    --frames 4 \
    --target-height 206
done
```
