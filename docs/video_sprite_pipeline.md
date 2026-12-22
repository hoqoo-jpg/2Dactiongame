# 影片／GIF 抽幀法精靈圖集製作管線（SOP）

本文件定案本專案後續角色精靈圖的標準製作方法：**Gemini 網頁版 10 秒橫向 MP4 → `ffmpeg` 兩段式抽幀 → MP4 髮縫暗綠／洋紅淨化 → 鎖定基準高度統一對齊 → GIF 預覽驗收 → 併入 `sprite-sheet-alpha.png` ＋ `aseprite.json`**。

---

## 1. Gemini 網頁版固定設定

| 選項 | 標準設定 | 說明 |
| :--- | :--- | :--- |
| **`+` 附圖** | 上傳角色純色幕原畫 `input/characters/<id>/base-source.png` | 鎖定臉部、服裝、頭身比例與武器細節 |
| **時長** | `10 秒` | 可一次合拍 3–4 個動作或一整套連段 |
| **方向** | `橫向` | 對齊遊戲橫版 `384×256` 構圖，揮刀／長髮不易切邊 |
| **格式** | **優先選 `MP4` 影片** | 遠比 256 色抖動 GIF 乾淨，色幕去背邊緣銳利 |

### 分批拍片策略（每支 10 秒）
* **第 1 支（基礎移動）**：`idle` → 短暫站姿 → `run`（原地跑步）→ 短暫站姿 → `jump`（原地起跳＋滯空＋落地）→ `dash`
* **第 2 支（普攻連段）**：`atk1` → 短暫站姿 → `atk2` → 短暫站姿 → `atk3` → 短暫站姿 → `atk4`
* **第 3 支（技能／受擊）**：`skill1` → 短暫站姿 → `skill2` → 短暫站姿 → `hurt`
* **第 4 支（絕招／專屬派生）**：`ult` 或大型武器變形專屬動作

> 兩個動作之間一律要求「**Brief return to neutral standing stance**」，方便聯絡圖一眼切開區間。

---

## 2. 鎖機位專用提示詞模板（英文最穩）

```text
2D side-scrolling action game sprite animation test sheet of the exact anime character from the reference image, keeping the exact outfit, weapon, and proportions.

Strictly follow this 10-second sequence on the exact same spot, facing RIGHT the entire time:
- 0.0s to 2.2s: <ACTION_1>
- 2.2s to 2.8s: Brief return to neutral standing stance.
- 2.8s to 5.4s: <ACTION_2>
...

Critical technical constraints:
- Solid uniform flat pure chroma-key <green (#00FF00) | magenta (#FF00FF)> background with zero gradient, zero texture, and zero lighting change on the background.
- Fixed locked orthographic 2D side-view camera: ZERO zoom, ZERO pan, ZERO rotation, ZERO camera shake.
- Character strictly facing right at all times.
- NO ground shadow, NO floor lines, NO dust, NO particles, NO glowing aura, NO motion blur, NO speed lines, NO VFX fog, NO text.
- 2.5 head-to-body ratio Vanillaware hand-painted anime illustration style, crisp dark colored outlines, keep exact character details and weapon proportions identical across every frame.
- Full body, flowing hair tips, and entire weapon always stay comfortably inside the frame with wide margins on all four sides.
```

> **色幕選擇鐵律（嚴禁白底 `#FFFFFF`）**：
> * 紅／粉／紫／黑／白系角色（千咲、銀狼 LV.999、椿、阿哈）→ **`#00FF00` 純綠幕**
> * 藍／青／綠／金／黑／白系角色（丹恆·飲月、穗穗、心）→ **`#FF00FF` 純洋紅幕**

---

## 3. 抽幀與防踩坑鐵律

1. **循環動作防「車輪倒轉錯覺」（必守！）**
   * `run`／`walk` 等循環動作**禁止盲目等距跳幀（如每 `+8` 幀抽一張）**。
   * 必須先用 `zoom` 子命令以 `step=2` 攤開檢查，量出**真實單步／雙步完整週期 `T`**（例：千咲實測單步 10 幀、完整雙步 20 幀），再於同一個週期 `[t0, t0 + T)` 內均勻選出 **8 幀（`run` 預設基準）**。
2. **MP4 壓縮髮縫淨化**
   * H.264 壓縮會把暗髮絲縫隙中的綠幕／洋紅幕混成較暗的橄欖綠／暗紫紅。
   * [`scripts/extract_video_frames.py`](../scripts/extract_video_frames.py) 會先重用 [`splice_banana_strip.py`](../scripts/splice_banana_strip.py) 的 `chroma_key_green` / `chroma_key_magenta`，再執行暗色色偏孔洞清除與邊緣 Despill。
3. **統一比例與錨點基準**
   * 以 `idle` 站姿基準幀（如 `ref_frame: 0`）鎖定**單一縮放比例 `SCALE = target_height / ref_h`**（`target_height = 206`），全動作共用，禁止逐幀各自拉滿格子。
   * 地面動作鎖定腳底 `y = 232`、水平核心重心 `x = 198`；跳躍／浮空動作設 `"anchor": "air"`，保留相對於地面的真實騰空高度差。
4. **預設格數基準**
   * `run`：**8 幀**（約 `75ms`/幀，絲滑向前跑）
   * `idle`：**4 幀**（搭配 `yoyo: true` 慢呼吸 1.3–1.7s）
   * `jump` / `dash` / `atk1–4` / `skill1–2` / `ult` / `hurt`：**4 幀**（快起手 → 定格高光 → `F3` 可取消收招）

---

## 4. 標準指令

```bash
# 1. 產出 4fps 總覽聯絡圖
python3 scripts/extract_video_frames.py contact \
  --video path/to/clip.mp4 \
  --out-dir /tmp/chisa_video \
  --fps 4

# 2. 放大檢視跑步等循環動作的真實週期
python3 scripts/extract_video_frames.py zoom \
  --video path/to/clip.mp4 \
  --out-dir /tmp/chisa_video \
  --start 70 --end 128 --step 2 \
  --crop 360,110,900,670

# 3. 依 JSON 規格抽出 RGBA 橫條、紅藍對齊聯絡圖與動態 GIF 預覽
python3 scripts/extract_video_frames.py extract \
  --config path/to/extract_spec.json \
  --out-dir /tmp/chisa_qa
```

### 已驗證範例（千咲 `chisa` 第 1 支基礎移動）
* `idle`: `[0, 12, 24, 36]` (`anchor: "ground"`, `[300, 240, 240, 300]`)
* `run`: `[96, 98, 101, 103, 106, 108, 111, 113]` (`anchor: "ground"`, `75ms`, **8 幀完整雙步正向週期**)
* `jump`: `[154, 166, 174, 184]` (`anchor: "air"`, `[140, 220, 180, 160]`)
* `dash`: `[198, 206, 216, 228]` (`anchor: "ground"`, `[80, 110, 110, 110]`)
