#!/usr/bin/env python3
"""Generate deterministic eCourier app icons from the approved 1024px master."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import shutil
import sys
import tempfile
import zlib
from pathlib import Path

from PIL import Image, ImageChops
import PIL

EXPECTED_PYTHON = (3, 13, 2)
EXPECTED_PILLOW = "12.2.0"
SOURCE_SHA256 = "d25828288fba3a46ded0afb7699667c21330fa57d9d8bd3d326034f2585bae38"
NAVY = (20, 40, 75, 255)
ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "public/brand/icon/ecourier-icon-1024.png"
MANIFEST = ROOT / "scripts/brand-assets-manifest.json"
TARGETS = {
    "src/app/icon.png": "icon-512.png",
    "src/app/favicon.ico": "favicon.ico",
    "src/app/apple-icon.png": "apple-touch-icon.png",
    "public/icons/apple-touch-icon.png": "apple-touch-icon.png",
    "public/icons/ecourier-192.png": "ecourier-192.png",
    "public/icons/ecourier-512.png": "icon-512.png",
    "public/icons/ecourier-maskable-512.png": "ecourier-maskable-512.png",
}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def pixel_sha(image: Image.Image) -> str:
    decoded = image.copy()
    payload = f"{decoded.mode}:{decoded.width}:{decoded.height}:".encode() + decoded.tobytes()
    return hashlib.sha256(payload).hexdigest()


def resized(source: Image.Image, size: int) -> Image.Image:
    return source.resize((size, size), Image.Resampling.LANCZOS, reducing_gap=None)


def save_png(image: Image.Image, path: Path) -> None:
    image.save(path, format="PNG", compress_level=9, optimize=False)


def foreground_bounds(image: Image.Image) -> tuple[int, int, int, int]:
    rgb = image.convert("RGB")
    navy = Image.new("RGB", rgb.size, NAVY[:3])
    channels = ImageChops.difference(rgb, navy).split()
    thresholded = [channel.point(lambda value: 255 if value >= 5 else 0) for channel in channels]
    mask = ImageChops.lighter(ImageChops.lighter(thresholded[0], thresholded[1]), thresholded[2])
    bounds = mask.getbbox()
    if bounds is None:
        raise RuntimeError("Maskable icon has no visible foreground")
    left, top, right_exclusive, bottom_exclusive = bounds
    return left, top, right_exclusive - 1, bottom_exclusive - 1


def make_maskable(source: Image.Image) -> tuple[Image.Image, int, tuple[int, int, int, int]]:
    safe_zone_diameter = 512 * 0.8
    target_foreground = safe_zone_diameter * 0.6
    flattened_source = Image.new("RGBA", source.size, NAVY)
    flattened_source.alpha_composite(source, (0, 0))
    candidates: list[tuple[float, int, Image.Image, tuple[int, int, int, int]]] = []
    for size in range(320, 401):
        tile = resized(flattened_source, size)
        tile_bounds = foreground_bounds(tile)
        tile_center_x = (tile_bounds[0] + tile_bounds[2]) / 2
        tile_center_y = (tile_bounds[1] + tile_bounds[3]) / 2
        offset = (round(255.5 - tile_center_x), round(255.5 - tile_center_y))
        canvas = Image.new("RGBA", (512, 512), NAVY)
        canvas.alpha_composite(tile, offset)
        bounds = foreground_bounds(canvas)
        visible = max(bounds[2] - bounds[0] + 1, bounds[3] - bounds[1] + 1)
        candidates.append((abs(visible - target_foreground), size, canvas, bounds))
    _, chosen_size, chosen, bounds = min(candidates, key=lambda item: (item[0], item[1]))
    visible = max(bounds[2] - bounds[0] + 1, bounds[3] - bounds[1] + 1)
    ratio = visible / safe_zone_diameter
    if not 0.58 <= ratio <= 0.62:
        raise RuntimeError("Maskable foreground is outside the 58-62% safe-zone target")
    center_x = (bounds[0] + bounds[2]) / 2
    center_y = (bounds[1] + bounds[3]) / 2
    if abs(center_x - 255.5) > 1 or abs(center_y - 255.5) > 1:
        raise RuntimeError("Maskable foreground is not centered")
    opaque = chosen.convert("RGB")
    for corner in ((0, 0), (511, 0), (0, 511), (511, 511)):
        if opaque.getpixel(corner) != NAVY[:3]:
            raise RuntimeError("Maskable corner is not opaque navy")
    return opaque, chosen_size, bounds


def generate(directory: Path) -> dict[str, object]:
    if sys.version_info[:3] != EXPECTED_PYTHON:
        raise RuntimeError(f"Python {EXPECTED_PYTHON!r} is required")
    if PIL.__version__ != EXPECTED_PILLOW:
        raise RuntimeError(f"Pillow {EXPECTED_PILLOW} is required")
    if sha256(SOURCE) != SOURCE_SHA256:
        raise RuntimeError("Approved icon source hash does not match")

    source = Image.open(SOURCE).convert("RGBA")
    if source.size != (1024, 1024):
        raise RuntimeError("Approved icon source must be 1024x1024")

    icon_512 = resized(source, 512)
    icon_192 = resized(source, 192)
    icon_32 = resized(source, 32)
    apple = Image.new("RGBA", (180, 180), NAVY)
    apple.alpha_composite(resized(source, 180), (0, 0))
    apple = apple.convert("RGB")
    maskable, mask_source_size, mask_bounds = make_maskable(source)

    outputs = {
        "icon-512.png": icon_512,
        "ecourier-192.png": icon_192,
        "apple-touch-icon.png": apple,
        "ecourier-maskable-512.png": maskable,
    }
    for name, image in outputs.items():
        save_png(image, directory / name)
    icon_32.save(
        directory / "favicon.ico",
        format="ICO",
        sizes=[(32, 32)],
        bitmap_format="png",
    )

    files: dict[str, object] = {}
    for target, generated_name in TARGETS.items():
        generated = directory / generated_name
        with Image.open(generated) as decoded:
            decoded.load()
            files[target] = {
                "format": decoded.format,
                "dimensions": [decoded.width, decoded.height],
                "mode": decoded.mode,
                "sha256": sha256(generated),
                "pixelSha256": pixel_sha(decoded),
            }

    left, top, right, bottom = mask_bounds
    safe_zone_diameter = 512 * 0.8
    visible_dimension = max(right - left + 1, bottom - top + 1)
    return {
        "schemaVersion": 1,
        "source": {
            "path": "public/brand/icon/ecourier-icon-1024.png",
            "sha256": SOURCE_SHA256,
            "dimensions": [1024, 1024],
            "mode": "RGBA",
        },
        "generator": {
            "python": ".".join(str(part) for part in EXPECTED_PYTHON),
            "pillow": PIL.__version__,
            "zlibRuntime": zlib.ZLIB_RUNTIME_VERSION,
            "platform": platform.platform(),
            "resize": "Pillow LANCZOS, reducing_gap=None",
            "png": {"compressLevel": 9, "optimize": False, "metadata": "none"},
            "atomicity": "Each target is atomically replaced. An interrupted multi-file run may be partial; --check rejects a partial set before staging.",
        },
        "maskable": {
            "canvas": [512, 512],
            "background": "#14284B",
            "safeZoneDiameter": safe_zone_diameter,
            "sourceResize": mask_source_size,
            "foregroundRule": "An RGB channel differs from #14284B by at least 5",
            "foregroundBounds": [left, top, right, bottom],
            "foregroundMaxDimension": visible_dimension,
            "foregroundSafeZoneRatio": visible_dimension / safe_zone_diameter,
        },
        "files": files,
    }


def generated_bytes(directory: Path) -> dict[str, bytes]:
    return {target: (directory / generated_name).read_bytes() for target, generated_name in TARGETS.items()}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    with tempfile.TemporaryDirectory(prefix="ecourier-brand-a-") as first_name, tempfile.TemporaryDirectory(prefix="ecourier-brand-b-") as second_name:
        first = Path(first_name)
        second = Path(second_name)
        first_manifest = generate(first)
        second_manifest = generate(second)
        if first_manifest != second_manifest or generated_bytes(first) != generated_bytes(second):
            raise RuntimeError("Two clean generation passes did not match")

        manifest_bytes = (json.dumps(first_manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        if args.check:
            for target, data in generated_bytes(first).items():
                if not (ROOT / target).is_file() or (ROOT / target).read_bytes() != data:
                    raise RuntimeError(f"Generated target is stale: {target}")
            if not MANIFEST.is_file() or MANIFEST.read_bytes() != manifest_bytes:
                raise RuntimeError("Generated asset manifest is stale")
            print("Brand assets are current")
            return 0

        # Replacement is atomic per file. The following --check is the multi-file consistency gate.
        for target, data in generated_bytes(first).items():
            destination = ROOT / target
            destination.parent.mkdir(parents=True, exist_ok=True)
            temporary = destination.with_name(f".{destination.name}.tmp")
            temporary.write_bytes(data)
            os.replace(temporary, destination)
        manifest_temporary = MANIFEST.with_name(f".{MANIFEST.name}.tmp")
        manifest_temporary.write_bytes(manifest_bytes)
        os.replace(manifest_temporary, MANIFEST)

    print("Generated eCourier brand assets")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
