# 火花（`huohua`）精靈圖補齊與 VFX 資產 Banana 3 提示詞手冊

> **前置參考原畫**：生成所有角色動作排時，務必將 `input/characters/huohua/base-source.png` 設為參考圖。
> **圖集現況**：✅ **12/12 排角色動作（`idle`、`run`、`jump`、`dash`、`atk1`–`atk4`、`skill1`、`skill2`、`ult`、`hurt`）與 `huohua_firework_blast.png` 已全數由 Banana 3 生成並拼接定稿**；以下提示詞保留作為歸檔與微調重生成參考。

---

## 一、 全排共用前置鎖定詞（Global Prefix）

每排生成時，請將以下整段文字貼在該排英文動作詞最前面：

```text
2D side-scrolling action game sprite sheet strip, strictly 4 evenly spaced horizontal animation frames (1x4 grid) arranged left to right on a pure solid bright chroma-key green background (#00FF00). Maintain exact 100% character consistency with the reference image: 2.5-head chibi thick-painted anime style, facing strictly right, silver-white twintails with soft pink tips and two thin front braids, mini black top hat with white bunny ears and gold watch emblem, pink-purple eyes with red diamond under right eye and red heart under left eye, red-black-white playing-card off-shoulder kimono short dress with wide sleeves and half-black half-white bunny charm at waist, right thigh black-gold double strap with white short sock, left ankle red-diamond black strap, dark brown lace-up ankle boots. Holding her white-diamond selfie-stick staff with the glossy bright red giant clapper hand strictly at the top tip and selfie clamp at the bottom grip. Clean crisp dark outlines, consistent character height and flat ground baseline across all 4 frames, generous spacing with zero overlap between frames, NO fire effects, NO glowing VFX, NO motion blur, NO grid lines, NO text.
```

---

## 二、 待補齊 9 排精靈圖逐幀動作提示詞

### 1. `dash`（鏡頭閃現衝刺｜4 幀｜`[45, 70, 65, 55]`）
```text
Animation sequence: High-speed forward dash (4 frames, facing right). Frame 1 (Anticipation): Crouching low, leaning sharply forward with right foot pushing off, pulling the red clapper staff behind her back. Frame 2 (Peak Dash): Horizontal aerodynamic mid-air dash pose gliding forward, body parallel to the ground, twintails and wide kimono sleeves streaming straight back, staff trailed horizontally behind. Frame 3 (Brake): Skidding to a stop on heels with knees bent, leaning slightly back to absorb momentum, holding her mini top hat with left hand. Frame 4 (Recovery): Snapping upright into an agile combat ready stance.
```

### 2. `atk1`（普攻 1 段：拍手點讚｜4 幀｜`[45, 55, 105, 120]`）
```text
Animation sequence: Light combo attack 1 - forward clapper flick (4 frames, facing right). Frame 1 (Anticipation): Twisting torso slightly away, lifting the red clapper staff near her right shoulder, left hand raising in a playful shutter/pinch gesture. Frame 2 (Active Swing): Stepping forward with right foot, whipping the red clapper staff horizontally forward so the giant red hand points straight right at the target. Frame 3 (Follow-through): Extended strike hold with twintails swinging forward from momentum, cheeky confident smile. Frame 4 (Recovery): Pulling the staff smoothly back to neutral stance.
```

### 3. `atk2`（普攻 2 段：雙倍打賞｜4 幀｜`[45, 55, 105, 120]`）
```text
Animation sequence: Light combo attack 2 - lunging upward diagonal slash (4 frames, facing right). Frame 1 (Anticipation): Lunging forward low on front knee, holding the clapper staff lowered behind her hip with both hands to wind up. Frame 2 (Active Slash): Explosive upward diagonal swing from bottom-left to top-right, sweeping the red clapper hand high into the air while her body rises. Frame 3 (Follow-through): High extended apex pose, left hand flicking forward briskly as if throwing playing cards, wide sleeves billowing upward. Frame 4 (Recovery): Front foot stomping down to brake, balancing gracefully.
```

### 4. `atk3`（普攻 3 段：花式轉場｜4 幀｜`[50, 60, 115, 130]`）
```text
Animation sequence: Combo attack 3 - acrobatic mid-air 360 spinning sweep (4 frames, facing right). Frame 1 (Anticipation): Hopping lightly off the ground while planting the staff vertically in front to pivot. Frame 2 (Active Spin): Mid-air 360-degree horizontal spin kick and wide staff sweep, legs extended dynamically, twintails and kimono sleeves swirling in a crisp circular arc around her. Frame 3 (Follow-through): Completing the airborne rotation facing right, swinging the red clapper staff wide outward. Frame 4 (Recovery): Graceful one-knee crouch landing, left hand steadying her bunny-ear top hat.
```

### 5. `atk4`（普攻 4 段：驚喜禮盒 ／ 強化普攻結算｜4 幀｜`[60, 75, 140, 160]`）
```text
Animation sequence: Finisher combo attack 4 - dramatic overhead slam and peace-sign pose (4 frames, facing right). Frame 1 (Anticipation): Playful hop slightly backward, lifting the red clapper staff high overhead with both hands, huge mischievous grin. Frame 2 (Active Slam): Powerful full-body downward slam bringing the red clapper hand crashing forward-right toward the ground, leaning strongly into the strike. Frame 3 (Impact Hold): Rebounding smoothly upward from the slam with twintails and ribbons bursting outward dramatically. Frame 4 (Recovery): Cheeky triumphant pose facing three-quarter right, resting staff casually by right side, winking with left hand flashing a crisp two-finger V peace sign.
```

### 6. `skill1`（戰技一《火星花連線中》＆ 20 層連打《互動陷阱》｜4 幀｜`[65, 90, 150, 110]`）
```text
Animation sequence: Livestream interaction skill - snappy screen tap and gift pop (4 frames, facing right). Frame 1 (Anticipation): Quick energetic side twist holding the clapper staff tucked under her right arm, lifting left index finger near cheek with a playful wink. Frame 2 (Active Tap): Leaning playfully forward, briskly tapping/pressing an invisible mid-air touchscreen to the right with her left index finger, wide expressive eyes. Frame 3 (Pop Reaction): Joyful small hop lifting the red clapper staff up triumphantly like announcing a jackpot prize, pigtails bouncing high. Frame 4 (Recovery): Crisp upright ready stance, smoothly loopable for rapid repeated tapping.
```

### 7. `skill2`（歡愉技《訊號溢出：好戲返場！》｜4 幀｜`[85, 140, 210, 135]`）
```text
Animation sequence: Elation burst skill - theatrical snap and ecstatic laugh (4 frames, facing right). Frame 1 (Anticipation): Leaning dramatically backward with one foot raised, holding her left hand near her face as if adjusting an invisible theatrical mask, mischievous smirk. Frame 2 (Active Snap): Snapping her left fingers sharply forward while pointing the red clapper staff diagonally upward, confident wide grin. Frame 3 (Climax Pose): Floating slightly off the ground with both arms thrown wide open in theatrical ecstatic laughter, head tilted slightly back, twintails and kimono sleeves billowing dramatically. Frame 4 (Recovery): Landing lightly on one toe, lowering staff with a smug playful smile.
```

### 8. `ult`（終結技《萬我狂歡，鏡頭不要停》4 節拍鎖幀 `F0–F3`｜4 幀）
```text
Animation sequence: 4 distinct keyframe poses for Ultimate cinematic beats (4 frames, facing right). Frame 1 (Beat 1 Cut-in Stance): Poised close-energy startup pose standing firmly, holding the red clapper staff diagonally across her chest, left hand forming a finger-frame gesture near her winking eye. Frame 2 (Beat 2 Mid-air Livestream Host): Hovering gracefully off the ground at peak height, twintails and wide kimono sleeves floating weightlessly outward, raising the clapper staff high with right hand and welcoming the crowd with open left hand. Frame 3 (Beat 3 Climax Slam): Dynamic mid-air full-force downward swing, smashing the red clapper staff diagonally downward-right with intense explosive energy and wide excited grin. Frame 4 (Beat 4 Curtain Call): Confident poised landing pose, resting the red clapper staff casually over her right shoulder, winking playfully while flashing a bold two-finger V peace sign with her left hand.
```

### 9. `hurt`（受擊硬直與擊退緩衝｜4 幀｜`[60, 80, 60, 50]`）
```text
Animation sequence: Hitstun knockback and recovery (4 frames, facing right). Frame 1 (Impact): Jolting sharply backward from a hit to the front, eyes squeezed shut in shock, dropping guard slightly with clapper staff knocked off-balance. Frame 2 (Peak Recoil): Maximum backward stagger leaning heavily back, front foot lifting off the ground, mini top hat tilting slightly, twintails whipping forward from inertia. Frame 3 (Stumble): Sliding back on heels into a low defensive crouch, bracing with left hand up to protect her face. Frame 4 (Brace Recovery): Steadying her footing and gripping the red clapper staff firmly again, regaining composed expression.
```

---

## 三、 推薦新增 VFX 提示詞：`huohua_firework_blast.png`

* **輸出路徑**：`public/assets/vfx/huohua_firework_blast.png`
* **規格**：`1024×256`（橫排 `4×1` 幀，單格 `256×256`，純黑底 `#000000` + Phaser `ADD` 疊加，播放速率 `22 FPS`）
* **用途**：天賦《幕後花手》與歡愉技《訊號溢出》20 次隨機彈跳命中綻放煙火（每次播放隨機 `scale: 0.65–1.15`、`angle: ±25°`、`±24px` 抖動）。

```text
2D anime game VFX sprite sheet strip, strictly 4 evenly spaced horizontal animation frames (4x1 grid, 1024x256 total, each frame centered inside its own 256x256 cell) arranged left to right on a pure solid pitch-black background (#000000). A vibrant pop-art firework explosion designed for additive blending (ADD mode) in crimson red (#ef4444), neon rose-pink (#fb7185), radiant gold (#facc15), and bright white highlights. Frame 1: Intense bright white-gold ignition flash core with tight radial crimson sparks. Frame 2: Rapidly expanding glowing neon-pink heart-shaped shockwave ring bursting outward with sharp golden star spikes and tiny luminous playing-card diamond and heart sparks. Frame 3: Peak wide celebratory firework bloom filling 80% of the cell, vivid red-and-gold starburst rays, sparkling confetti streaks, and subtle glowing rabbit-silhouette spark accents. Frame 4: Dissipating outer ring of fading golden starlight dots, tiny floating neon-pink heart embers, and drifting spark trails vanishing cleanly before touching cell edges. Ultra-high contrast glowing neon energy against pure black, crisp anime VFX linework, zero overlap between frames, no characters, no floor, no grid lines, no text.
```

---

## 四、 產圖驗收 QA 清單

1. **手杖上下端防顛倒**：確認全部 4 格中紅手掌皆在頂端、自拍桿夾具皆在握柄底端。
2. **左右腿飾不跳變**：特別檢查 `dash` 與 `atk3` 旋身幀，確保「右腿黑金雙環＋白短襪、左腳踝紅菱格綁帶」未左右互換。
3. **純綠幕 `#00FF00` 無光效殘留**：角色本體動作排一律使用純亮綠幕（避免去背誤切銀白雙馬尾與白短襪），且不得混入火焰、愛心、彈幕或地面陰影，光效一律交由 Phaser 3 `ADD` 圖層疊加。
