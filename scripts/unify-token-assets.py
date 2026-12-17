#!/usr/bin/env python3
"""
unterwegs (Pathfinder 2E MMO-RPG) — Deterministic Token Backdrop & Portrait Unifier
---------------------------------------------------------------------------------
Guarantees 100% unified dark obsidian-slate studio backdrop, consistent radial vignette,
balanced studio exposure/color-temperature, and clean 512x512 RGBA/RGB framing across
ALL player hero, NPC, hostile monster, and peaceful creature tokens.

Canonical Backdrop Specification (`client/assets/tokens/token_backdrop_base.png`):
  - Size:   512 x 512 px
  - Center: #171f2b (RGB 23, 31, 43) — subtle studio key lift behind subject silhouette
  - Mid:    #0d131c (RGB 13, 19, 28) — canonical dark obsidian-slate studio tone
  - Outer:  #0a0e16 (RGB 10, 14, 22) — deep vignette rim sealing cleanly under the Blender bezel
  - Dither: deterministic fixed-seed (±0.45 LSB) anti-banding micro-dither

Usage:
  # Default: generates token_backdrop_base.png and unifies all 11 canonical tokens in client/assets/tokens/
  python3 scripts/unify-token-assets.py

  # Ingest fresh raw studio portraits (e.g. tok_<name>_*.jpg or <name>.png) from a source folder:
  python3 scripts/unify-token-assets.py --source-dir /path/to/raw_dir

  # Also emit a visual QA contact sheet (framed with Blender normal & premium bezels):
  python3 scripts/unify-token-assets.py --source-dir /path/to/raw_dir --contact-sheet /tmp/qa_sheet.png
"""
from __future__ import annotations

import argparse
import collections
import glob
import os
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
TOKENS_DIR = ROOT / "client" / "assets" / "tokens"
FRAMES_DIR = ROOT / "client" / "assets" / "frames"

TOKEN_SIZE = 512
DITHER_SEED = 20260417

# Canonical color stops for token_backdrop_base.png
COLOR_CENTER = np.array([23.0, 31.0, 43.0], dtype=np.float32)  # #171f2b
COLOR_MID    = np.array([13.0, 19.0, 28.0], dtype=np.float32)  # #0d131c
COLOR_OUTER  = np.array([10.0, 14.0, 22.0], dtype=np.float32)  # #0a0e16

# Canonical 11 game tokens with role metadata (facing rules enforced by Art Style Guide)
CANONICAL_TOKENS: List[Dict[str, object]] = [
    {"name": "hero_human",         "role": "player",   "facing": "right",       "fit_scale": 0.94, "y_offset": 8},
    {"name": "hero_elf",           "role": "player",   "facing": "right",       "fit_scale": 1.00, "y_offset": 0},
    {"name": "hero_dwarf",         "role": "player",   "facing": "right",       "fit_scale": 1.00, "y_offset": 0},
    {"name": "hero_orc",           "role": "player",   "facing": "right",       "fit_scale": 1.00, "y_offset": 0},
    {"name": "hero_tengu",         "role": "player",   "facing": "right",       "fit_scale": 1.00, "y_offset": -4},
    {"name": "npc_innkeeper",      "role": "npc",      "facing": "front-left",  "fit_scale": 0.98, "y_offset": 2},
    {"name": "npc_merchant",       "role": "npc",      "facing": "front-left",  "fit_scale": 0.99, "y_offset": 2},
    {"name": "monster_goblin",     "role": "hostile",  "facing": "left",        "fit_scale": 0.99, "y_offset": -4},
    {"name": "monster_orc_raider", "role": "hostile",  "facing": "left",        "fit_scale": 0.98, "y_offset": 0},
    {"name": "monster_skeleton",   "role": "hostile",  "facing": "left",        "fit_scale": 0.97, "y_offset": 6},
    {"name": "peaceful_cat",       "role": "peaceful", "facing": "relaxed",     "fit_scale": 0.99, "y_offset": 2},
]


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def build_radial_grid(size: int = TOKEN_SIZE) -> np.ndarray:
    """Returns normalized radial distance r from center (0.0 at center, 1.0 at mid-edge, sqrt(2) at corner)."""
    coords = np.linspace(-1.0, 1.0, size, dtype=np.float32)
    yy, xx = np.meshgrid(coords, coords, indexing="ij")
    return np.sqrt(xx * xx + yy * yy)


def generate_canonical_backdrop(size: int = TOKEN_SIZE) -> np.ndarray:
    """
    Deterministically synthesizes the 512x512 canonical dark obsidian-slate radial gradient:
      #171f2b (center) -> #0d131c (mid ~0.58) -> #0a0e16 (outer rim >= 0.98)
    """
    r = build_radial_grid(size)

    # Smooth two-stage radial falloff (subtle studio key pool in center, rich obsidian rim)
    w_mid = smoothstep(0.0, 0.62, r)
    w_out = smoothstep(0.55, 1.05, r)

    # Subtle slight upward studio glow bias (center shifted slightly up by 6% to halo head/shoulders)
    coords = np.linspace(-1.0, 1.0, size, dtype=np.float32)
    yy, xx = np.meshgrid(coords, coords, indexing="ij")
    r_glow = np.sqrt((xx * 0.95) ** 2 + ((yy + 0.06) * 1.05) ** 2)
    w_mid = smoothstep(0.0, 0.68, r_glow)

    base = (
        COLOR_CENTER[None, None, :] * (1.0 - w_mid[:, :, None])
        + COLOR_MID[None, None, :] * w_mid[:, :, None]
    )
    backdrop = (
        base * (1.0 - w_out[:, :, None])
        + COLOR_OUTER[None, None, :] * w_out[:, :, None]
    )

    # Deterministic micro-dither to eliminate 8-bit dark gradient banding
    rng = np.random.default_rng(DITHER_SEED)
    dither = (rng.uniform(-0.45, 0.45, size=(size, size, 1)) + rng.uniform(-0.45, 0.45, size=(size, size, 1))) * 0.5
    backdrop = np.clip(backdrop + dither, 0.0, 255.0).astype(np.float32)
    return backdrop


def sample_studio_background(arr: np.ndarray) -> np.ndarray:
    """Robustly samples the flat studio backdrop RGB from upper & upper-side border bands."""
    h, w, _ = arr.shape
    band = max(8, w // 48)
    upper_h = int(h * 0.52)
    samples = np.concatenate(
        [
            arr[:band, :, :].reshape(-1, 3),
            arr[:upper_h, :band, :].reshape(-1, 3),
            arr[:upper_h, -band:, :].reshape(-1, 3),
        ],
        axis=0,
    )
    return np.median(samples, axis=0).astype(np.float32)


def compute_border_connected_bg_mask(dist: np.ndarray, seed_thresh: float = 16.0, grow_thresh: float = 17.5) -> np.ndarray:
    """
    4-connected flood-fill from image border pixels matching the studio background.
    Guarantees dark interior features (black raven feathers, dark armor, pupils) are NEVER punched out.
    """
    h, w = dist.shape
    visited = np.zeros((h, w), dtype=bool)
    queue: collections.deque[Tuple[int, int]] = collections.deque()

    # Seed from all 4 outer borders where pixel matches sampled studio backdrop
    for x in range(w):
        if dist[0, x] <= seed_thresh:
            visited[0, x] = True
            queue.append((0, x))
        if dist[h - 1, x] <= seed_thresh:
            visited[h - 1, x] = True
            queue.append((h - 1, x))
    for y in range(1, h - 1):
        if dist[y, 0] <= seed_thresh:
            visited[y, 0] = True
            queue.append((y, 0))
        if dist[y, w - 1] <= seed_thresh:
            visited[y, w - 1] = True
            queue.append((y, w - 1))

    # Fast BFS flood-fill over border-connected background pixels
    while queue:
        cy, cx = queue.popleft()
        if cy > 0 and not visited[cy - 1, cx] and dist[cy - 1, cx] <= grow_thresh:
            visited[cy - 1, cx] = True
            queue.append((cy - 1, cx))
        if cy + 1 < h and not visited[cy + 1, cx] and dist[cy + 1, cx] <= grow_thresh:
            visited[cy + 1, cx] = True
            queue.append((cy + 1, cx))
        if cx > 0 and not visited[cy, cx - 1] and dist[cy, cx - 1] <= grow_thresh:
            visited[cy, cx - 1] = True
            queue.append((cy, cx - 1))
        if cx + 1 < w and not visited[cy, cx + 1] and dist[cy, cx + 1] <= grow_thresh:
            visited[cy, cx + 1] = True
            queue.append((cy, cx + 1))

    return visited


def fit_portrait_canvas(im: Image.Image, bg_rgb: np.ndarray, fit_scale: float = 1.0, y_offset: int = 0) -> Image.Image:
    """Resizes portrait cleanly into 512x512 with optional gentle scale/offset normalization on matched bg pad."""
    im_512 = im.convert("RGB").resize((TOKEN_SIZE, TOKEN_SIZE), Image.Resampling.LANCZOS)
    if abs(fit_scale - 1.0) < 1e-3 and y_offset == 0:
        return im_512

    new_s = int(round(TOKEN_SIZE * fit_scale))
    scaled = im.convert("RGB").resize((new_s, new_s), Image.Resampling.LANCZOS)
    pad_color = tuple(int(round(c)) for c in bg_rgb)
    canvas = Image.new("RGB", (TOKEN_SIZE, TOKEN_SIZE), pad_color)
    dx = (TOKEN_SIZE - new_s) // 2
    dy = (TOKEN_SIZE - new_s) // 2 + y_offset
    canvas.paste(scaled, (dx, dy))
    return canvas


def unify_token_portrait(
    src_path: Path,
    out_path: Path,
    backdrop: np.ndarray,
    fit_scale: float = 1.0,
    y_offset: int = 0,
) -> Dict[str, float]:
    """
    Unifies a single portrait onto the canonical obsidian-slate radial backdrop (`token_backdrop_base.png`):
      1. Samples exact studio background RGB from upper borders.
      2. Optional gentle fit scale/vertical framing alignment.
      3. Border-connected flood-fill + narrow feathered silhouette transition (preserves hair, feathers, whiskers!).
      4. Gentle studio tonal harmony (micro white-balance & contrast consistency without altering character hues).
      5. Soft unified outer circular rim vignette sealing gracefully into #0a0e16 under the Blender token bezel.
    """
    raw_im = Image.open(src_path).convert("RGB")
    probe_arr = np.asarray(raw_im.resize((TOKEN_SIZE, TOKEN_SIZE), Image.Resampling.LANCZOS), dtype=np.float32)
    bg_rgb = sample_studio_background(probe_arr)

    fitted = fit_portrait_canvas(raw_im, bg_rgb, fit_scale=fit_scale, y_offset=y_offset)
    arr = np.asarray(fitted, dtype=np.float32)

    # Re-sample after fit to ensure exact color reference
    bg_rgb = sample_studio_background(arr)

    # Perceptual weighted RGB distance from studio background
    diff = arr - bg_rgb[None, None, :]
    weights = np.array([1.05, 1.15, 0.95], dtype=np.float32)
    dist = np.sqrt(np.sum((diff * weights[None, None, :]) ** 2, axis=2))

    # 1. Exact border-connected background region
    bg_mask = compute_border_connected_bg_mask(dist, seed_thresh=15.0, grow_thresh=16.5)

    # 2. Expand background influence by a 3-pixel edge halo band ONLY along the silhouette boundary
    #    so anti-aliased hair, whiskers, and fur edges transition silky-smooth onto the canonical backdrop.
    bg_pil = Image.fromarray((bg_mask.astype(np.uint8)) * 255, mode="L")
    near_bg = np.asarray(bg_pil.filter(ImageFilter.MaxFilter(size=7)), dtype=np.float32) / 255.0

    # Continuous foreground alpha inside the silhouette transition zone
    soft_fg = smoothstep(7.5, 26.0, dist)

    # Strictly: pure interior (near_bg == 0) stays 100% opaque foreground (fg_alpha = 1.0);
    # pure background (bg_mask == True) gets 0% foreground (replaced 100% by canonical backdrop);
    # narrow edge band gets smooth anti-aliased soft_fg!
    fg_alpha = np.where(bg_mask, 0.0, np.where(near_bg > 0.5, soft_fg, 1.0)).astype(np.float32)

    # Tiny 0.65px Gaussian feather on the edge transition prevents any micro-stairstepping
    alpha_pil = Image.fromarray(np.clip(fg_alpha * 255.0, 0, 255).astype(np.uint8), mode="L")
    alpha_smooth = np.asarray(alpha_pil.filter(ImageFilter.GaussianBlur(radius=0.65)), dtype=np.float32) / 255.0
    # Keep solid core untouched and solid outer border strictly 0.0
    fg_alpha = np.where(bg_mask & (alpha_smooth < 0.08), 0.0, alpha_smooth)
    fg_alpha = np.where((near_bg < 0.5) & (~bg_mask), 1.0, fg_alpha)

    # 3. Subtle foreground exposure / contrast harmony (gentle clamp so dark ravens stay dark & ginger cats stay bright)
    fg_core = fg_alpha > 0.85
    fg_pixels = arr[fg_core]
    p95 = float(np.percentile(fg_pixels, 95)) if fg_pixels.size > 0 else 180.0
    # Target studio highlight anchor around 186 (subtle max ±6% gain adjustment)
    gain = float(np.clip(186.0 / max(p95, 110.0), 0.94, 1.06))

    # Lift/anchor shadow rolloff gently relative to #0d131c so dark folds harmonize with the obsidian studio
    fg_graded = np.clip((arr - bg_rgb[None, None, :]) * gain + COLOR_MID[None, None, :] * 0.15 + bg_rgb[None, None, :] * 0.85, 0.0, 255.0)
    # Only apply grading subtly (40% blend) to preserve painterly color fidelity
    fg_final = arr * 0.60 + fg_graded * 0.40

    # 4. Composite foreground cleanly onto the 100% identical canonical backdrop
    comp = fg_final * fg_alpha[:, :, None] + backdrop * (1.0 - fg_alpha[:, :, None])

    # 5. Soft circular outer rim vignette (r = 0.78 -> 1.02) softly grounding shoulders/lower edges into #0a0e16
    #    while keeping the entire portrait face and upper bust (r < 0.76) 100% untouched!
    r = build_radial_grid(TOKEN_SIZE)
    rim_v = smoothstep(0.76, 1.03, r)
    # Slightly stronger gentle feather along very bottom edge so bust silhouettes melt cleanly into the bezel
    coords = np.linspace(-1.0, 1.0, TOKEN_SIZE, dtype=np.float32)
    yy, _ = np.meshgrid(coords, coords, indexing="ij")
    bottom_feather = smoothstep(0.72, 0.98, yy) * 0.75
    rim_blend = np.clip(rim_v * 0.78 + bottom_feather * (1.0 - rim_v * 0.5), 0.0, 0.96)

    # At the very outside corner/border (r >= 0.96), converge 100% onto canonical backdrop rim (#0a0e16)
    outer_seal = smoothstep(0.92, 1.04, r)
    final_mix = np.maximum(rim_blend, outer_seal)

    unified = comp * (1.0 - final_mix[:, :, None]) + backdrop * final_mix[:, :, None]
    unified_u8 = np.clip(np.rint(unified), 0, 255).astype(np.uint8)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(unified_u8, mode="RGB").save(out_path, format="PNG", optimize=True)

    # Return diagnostic corner & background verification metrics
    corner_px = unified_u8[4, 4]
    return {
        "corner_r": float(corner_px[0]),
        "corner_g": float(corner_px[1]),
        "corner_b": float(corner_px[2]),
        "fg_coverage": float(fg_core.mean()),
        "gain": gain,
    }


def resolve_source_image(token_name: str, source_dir: Optional[Path], out_dir: Path) -> Path:
    """Finds the best source portrait for `token_name` in `--source-dir` (or falls back to existing file in `out_dir`)."""
    if source_dir is not None:
        patterns = [
            f"tok_{token_name}_*.jpg",
            f"tok_{token_name}_*.png",
            f"tok_{token_name}.jpg",
            f"tok_{token_name}.png",
            f"{token_name}.png",
            f"{token_name}.jpg",
        ]
        for pat in patterns:
            matches = sorted(glob.glob(str(source_dir / pat)))
            if matches:
                return Path(matches[-1])  # Latest generated match
    fallback = out_dir / f"{token_name}.png"
    if fallback.exists():
        return fallback
    raise FileNotFoundError(f"Could not locate source image for '{token_name}' in {source_dir} or {out_dir}")


def build_contact_sheet(out_dir: Path, sheet_path: Path) -> None:
    """
    Renders a visual QA sheet showing all 11 unified tokens in a clean grid:
      - Top row of each card: raw 512->220px unified token portrait
      - Bottom row of each card: exact client-like circular composite with Blender `frame_normal.png` (and `frame_premium.png` for heroes!)
    """
    frame_normal = Image.open(FRAMES_DIR / "frame_normal.png").convert("RGBA")
    frame_premium = Image.open(FRAMES_DIR / "frame_premium.png").convert("RGBA")

    cols = 4
    rows = 3
    cell_w, cell_h = 300, 340
    pad = 24
    sheet_w = cols * cell_w + (cols + 1) * pad
    sheet_h = rows * cell_h + (rows + 1) * pad + 60

    sheet = Image.new("RGBA", (sheet_w, sheet_h), (7, 11, 16, 255))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 18), "unterwegs — Unified Token QA Sheet (100% #0d131c/#171f2b/#0a0e16 Backdrop + Blender Filigree Frames)", fill=(208, 178, 110, 255))

    items = list(CANONICAL_TOKENS) + [{"name": "token_backdrop_base", "role": "backdrop", "facing": "canonical"}]
    for idx, meta in enumerate(items):
        r_idx = idx // cols
        c_idx = idx % cols
        x0 = pad + c_idx * (cell_w + pad)
        y0 = 60 + pad + r_idx * (cell_h + pad)

        # Card background
        draw.rounded_rectangle([x0, y0, x0 + cell_w, y0 + cell_h], radius=14, fill=(14, 19, 28, 255), outline=(40, 52, 70, 255), width=1)

        tok_path = out_dir / f"{meta['name']}.png"
        tok_im = Image.open(tok_path).convert("RGBA")

        # Left side: raw square token thumbnail (118x118)
        thumb = tok_im.resize((124, 124), Image.Resampling.LANCZOS)
        sheet.paste(thumb, (x0 + 16, y0 + 54))

        # Right side: framed circular preview replicating client/js/token-renderer.js proportions!
        is_premium = meta["role"] == "player"
        r_px = 64
        f_scale = 2.30 if is_premium else 2.18
        f_size = int(round(r_px * f_scale))
        clip_d = int(round(r_px * 0.90 * 2))

        preview = Image.new("RGBA", (f_size + 12, f_size + 12), (0, 0, 0, 0))
        pcx = preview.width // 2
        pcy = preview.height // 2

        # Portrait inside circular clip
        draw_d = int(round(r_px * 1.9 * 1.06))
        p_img = tok_im.resize((draw_d, draw_d), Image.Resampling.LANCZOS)
        mask = Image.new("L", (preview.width, preview.height), 0)
        ImageDraw.Draw(mask).ellipse(
            [pcx - clip_d // 2, pcy - clip_d // 2, pcx + clip_d // 2, pcy + clip_d // 2],
            fill=255,
        )
        p_layer = Image.new("RGBA", (preview.width, preview.height), (0, 0, 0, 0))
        p_layer.paste(p_img, (pcx - draw_d // 2, pcy - draw_d // 2))
        preview = Image.composite(p_layer, preview, mask)

        # Overlay Blender filigree frame
        frame_src = frame_premium if is_premium else frame_normal
        frame_rs = frame_src.resize((f_size, f_size), Image.Resampling.LANCZOS)
        preview.alpha_composite(frame_rs, (pcx - f_size // 2, pcy - f_size // 2))

        # Paste framed preview cleanly on right side of card
        sheet.alpha_composite(preview, (x0 + 148, y0 + 116 - preview.height // 2))

        # Also show normal-framed version for player tokens below raw thumb for comparison
        if is_premium:
            f_norm_s = int(round(52 * 2.18))
            clip_n = int(round(52 * 0.90 * 2))
            prev_n = Image.new("RGBA", (f_norm_s + 8, f_norm_s + 8), (0, 0, 0, 0))
            ncx, ncy = prev_n.width // 2, prev_n.height // 2
            dn = int(round(52 * 1.9 * 1.06))
            pn = tok_im.resize((dn, dn), Image.Resampling.LANCZOS)
            mn = Image.new("L", (prev_n.width, prev_n.height), 0)
            ImageDraw.Draw(mn).ellipse([ncx - clip_n // 2, ncy - clip_n // 2, ncx + clip_n // 2, ncy + clip_n // 2], fill=255)
            pl = Image.new("RGBA", (prev_n.width, prev_n.height), (0, 0, 0, 0))
            pl.paste(pn, (ncx - dn // 2, ncy - dn // 2))
            prev_n = Image.composite(pl, prev_n, mn)
            prev_n.alpha_composite(frame_normal.resize((f_norm_s, f_norm_s), Image.Resampling.LANCZOS), (ncx - f_norm_s // 2, ncy - f_norm_s // 2))
            sheet.alpha_composite(prev_n, (x0 + 20, y0 + 190))

        # Labels
        role_color = {
            "player": (235, 198, 118, 255),
            "npc": (125, 211, 252, 255),
            "hostile": (252, 165, 165, 255),
            "peaceful": (134, 239, 172, 255),
            "backdrop": (180, 194, 214, 255),
        }.get(str(meta["role"]), (220, 220, 220, 255))

        draw.text((x0 + 16, y0 + 14), f"{meta['name']}.png", fill=(240, 244, 250, 255))
        draw.text((x0 + 16, y0 + 32), f"role: {meta['role']}  |  facing: {meta['facing']}", fill=role_color)
        draw.text((x0 + 16, y0 + cell_h - 24), "512x512 unified #171f2b -> #0a0e16", fill=(130, 148, 170, 255))

    sheet_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(sheet_path, format="PNG", optimize=True)
    print(f"Saved visual QA contact sheet -> {sheet_path}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Unify unterwegs token portraits onto canonical obsidian-slate backdrop.")
    parser.add_argument("--source-dir", type=Path, default=None, help="Optional directory containing raw generated tok_*.jpg/png sources.")
    parser.add_argument("--out-dir", type=Path, default=TOKENS_DIR, help="Output directory (default: client/assets/tokens).")
    parser.add_argument("--backdrop-only", action="store_true", help="Only regenerate token_backdrop_base.png.")
    parser.add_argument("--contact-sheet", type=Path, default=None, help="Optional path to save a visual QA contact sheet PNG.")
    args = parser.parse_args()

    args.out_dir.mkdir(parents=True, exist_ok=True)

    # Step 1: Generate canonical 512x512 obsidian-slate radial backdrop
    backdrop = generate_canonical_backdrop(TOKEN_SIZE)
    backdrop_path = args.out_dir / "token_backdrop_base.png"
    Image.fromarray(np.clip(np.rint(backdrop), 0, 255).astype(np.uint8), mode="RGB").save(
        backdrop_path, format="PNG", optimize=True
    )
    print(f"[OK] Canonical backdrop saved -> {backdrop_path} ({TOKEN_SIZE}x{TOKEN_SIZE})")

    if args.backdrop_only:
        return 0

    # Step 2: Unify all 11 canonical token portraits
    print(f"Unifying {len(CANONICAL_TOKENS)} canonical tokens onto token_backdrop_base.png...")
    for spec in CANONICAL_TOKENS:
        name = str(spec["name"])
        src = resolve_source_image(name, args.source_dir, args.out_dir)
        dst = args.out_dir / f"{name}.png"
        use_fit = args.source_dir is not None
        metrics = unify_token_portrait(
            src_path=src,
            out_path=dst,
            backdrop=backdrop,
            fit_scale=float(spec["fit_scale"]) if use_fit else 1.0,
            y_offset=int(spec["y_offset"]) if use_fit else 0,
        )
        print(
            f"  [OK] {name:20s} ({spec['role']:8s}, facing={str(spec['facing']):10s}) "
            f"corner=({metrics['corner_r']:2.0f},{metrics['corner_g']:2.0f},{metrics['corner_b']:2.0f}) "
            f"fg={metrics['fg_coverage']*100:4.1f}% gain={metrics['gain']:.3f}"
        )

    if args.contact_sheet is not None:
        build_contact_sheet(args.out_dir, args.contact_sheet)

    return 0


if __name__ == "__main__":
    sys.exit(main())
