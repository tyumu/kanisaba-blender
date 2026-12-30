#!/usr/bin/env python3
"""Package kanisaba_blender_addon into a Blender-installable ZIP archive."""

from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parent
PKG_DIR = ROOT / "kanisaba_blender_addon"
OUT_ZIP = ROOT / "kanisaba_blender_addon.zip"

with zipfile.ZipFile(OUT_ZIP, "w", zipfile.ZIP_DEFLATED) as zf:
    for path in sorted(PKG_DIR.rglob("*.py")):
        if "__pycache__" in path.parts:
            continue
        zf.write(path, path.relative_to(ROOT))

print(f"Built {OUT_ZIP} ({OUT_ZIP.stat().st_size} bytes)")
