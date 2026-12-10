#!/usr/bin/env python3
"""
Build sprite-gen request.json and emit resolved GitHub Actions outputs
from either a Character Recipe JSON (input/characters/{id}/recipe.json)
or manual workflow_dispatch inputs.
"""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

PRESETS = {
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
    "atk4":   {"frames": 4, "fps": 12, "loop": False},
    "skill1": {"frames": 5, "fps": 12, "loop": False},
    "skill2": {"frames": 6, "fps": 12, "loop": False},
    "ult":    {"frames": 6, "fps": 10, "loop": False},
    "hurt":   {"frames": 2, "fps": 10, "loop": False},
    "death":  {"frames": 4, "fps": 8,  "loop": False},
    "wave":   {"frames": 4, "fps": 6,  "loop": True},
}


def parse_state_actions(raw: str) -> dict[str, str]:
    raw = raw.strip()
    if not raw:
        return {}
    if raw.startswith("{"):
        try:
            return {k.strip().lower(): str(v).strip() for k, v in json.loads(raw).items()}
        except Exception:
            return {}
    out: dict[str, str] = {}
    for chunk in raw.replace("\n", ";").split(";"):
        if "=" in chunk:
            k, v = chunk.split("=", 1)
            if k.strip() and v.strip():
                out[k.strip().lower()] = v.strip()
    return out


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--meta-out", type=Path, default=None)
    args = parser.parse_args()

    recipe_path_str = os.environ.get("RECIPE_PATH", "").strip()
    recipe: dict = {}
    if recipe_path_str:
        rp = Path(recipe_path_str)
        if not rp.exists():
            raise SystemExit(f"找不到角色配方檔：{rp}")
        recipe = json.loads(rp.read_text(encoding="utf-8"))

    char_id = recipe.get("character_id") or os.environ.get("CHAR_ID", "hero").strip()
    img_path = recipe.get("base_image") or os.environ.get("IMG_PATH", "input/base.png").strip()
    dir_mode = recipe.get("direction_mode") or os.environ.get("DIR_MODE", "single").strip()
    cell_preset = recipe.get("cell_preset") or os.environ.get("CELL_PRESET", "384x256").strip()
    char_desc = os.environ.get("CHAR_DESC", "").strip() or recipe.get("character_description", "").strip()

    manual_actions = parse_state_actions(os.environ.get("STATE_ACTIONS_RAW", ""))
    states_override = [
        s.strip().lower()
        for s in os.environ.get("STATES_RAW", "").split(",")
        if s.strip()
    ]

    recipe_states: dict = recipe.get("states") or {}
    if recipe_states:
        if states_override and os.environ.get("USE_STATES_OVERRIDE", "") == "true":
            selected_keys = states_override
        else:
            selected_keys = list(recipe_states.keys())
    else:
        selected_keys = states_override or ["idle", "run", "jump", "dash", "attack", "skill1", "skill2", "ult"]

    if dir_mode == "4dir_mirror":
        dirs = ["down", "side", "up"]
    elif dir_mode == "4dir_full":
        dirs = ["down", "up", "left", "right"]
    else:
        dirs = []

    states_dict: dict[str, dict] = {}
    for st in selected_keys:
        base_cfg = dict(recipe_states.get(st) or PRESETS.get(st, {"frames": 4, "fps": 10, "loop": False}))
        if dirs:
            for d in dirs:
                cfg = dict(base_cfg)
                if f"{d}_{st}" in manual_actions:
                    cfg["action"] = manual_actions[f"{d}_{st}"]
                elif st in manual_actions:
                    cfg["action"] = f"{d} {manual_actions[st]}"
                states_dict[f"{d}_{st}"] = cfg
        else:
            cfg = dict(base_cfg)
            if st in manual_actions:
                cfg["action"] = manual_actions[st]
            states_dict[st] = cfg

    payload: dict = {"states": states_dict}
    if char_desc:
        payload["character"] = {"description": char_desc}

    args.out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    meta = {
        "character_id": char_id,
        "image_path": img_path,
        "direction_mode": dir_mode,
        "cell_preset": cell_preset,
        "state_count": len(states_dict),
    }
    if args.meta_out:
        args.meta_out.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Resolved build_request:", json.dumps(meta, ensure_ascii=False))


if __name__ == "__main__":
    main()
