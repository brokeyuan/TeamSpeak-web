#!/usr/bin/env python3
"""F07 region pixel gates for the TeamSpeak 6 shell.

Usage:
  python scripts/f07-region-gates.py <original.png> <web.png> [--dpr 1.25] [--tolerance 2]
  python scripts/f07-region-gates.py <original.png> <web.png> --width 982 --height 519 --tree-width 417 --details-x 687 --details-width 295

Defaults match the native 854x522 / DPR 1.25 window. Regions use CSS pixels.
The two screenshots must be the same physical size.
"any" counts max-channel deltas above --tolerance, so 1-2 unit colour rounding
differences between CEF and Chrome do not count as visible differences.
Exit code 0 only when every region passes its threshold.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from PIL import Image

REGIONS = [
    # name, x, y, width, height, max any %, max >16 %
    ("topbar", 0, 0, 854, 44, 10.0, 8.0),
    ("sidebar", 0, 44, 270, 478, 30.0, 15.0),
    ("tree", 270, 44, 289, 423, 30.0, 15.0),
    ("detailsHeader", 559, 0, 295, 119, 65.0, 8.0),
    ("detailsBody", 559, 119, 295, 403, 25.0, 12.0),
    ("full", 0, 0, 854, 522, 35.0, 18.0),
]


def metrics(original: Image.Image, web: Image.Image, box: tuple[int, int, int, int], tolerance: int) -> dict:
    a = original.crop(box)
    b = web.crop(box)
    if a.size != b.size:
        b = b.resize(a.size)
    pa = a.load()
    pb = b.load()
    width, height = a.size
    total = width * height
    any_diff = raw_any_diff = over16 = over32 = 0
    absolute = 0.0
    for y in range(height):
        for x in range(width):
            ra, ga, ba = pa[x, y]
            rb, gb, bb = pb[x, y]
            delta = max(abs(ra - rb), abs(ga - gb), abs(ba - bb))
            absolute += (abs(ra - rb) + abs(ga - gb) + abs(ba - bb)) / 3
            if delta > tolerance:
                any_diff += 1
            if delta > 0:
                raw_any_diff += 1
            if delta > 16:
                over16 += 1
            if delta > 32:
                over32 += 1
    return {
        "size": [width, height],
        "tolerance": tolerance,
        "any": round(any_diff * 100 / total, 4),
        "rawAny": round(raw_any_diff * 100 / total, 4),
        "over16": round(over16 * 100 / total, 4),
        "over32": round(over32 * 100 / total, 4),
        "meanAbs": round(absolute / total, 4),
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("original")
    parser.add_argument("web")
    parser.add_argument("--dpr", type=float, default=1.25)
    parser.add_argument("--tolerance", type=int, default=2)
    parser.add_argument("--width", type=int, default=854, help="viewport CSS width")
    parser.add_argument("--height", type=int, default=522, help="viewport CSS height")
    parser.add_argument("--tree-width", type=int, default=289)
    parser.add_argument("--details-x", type=int, default=559)
    parser.add_argument("--details-width", type=int, default=295)
    parser.add_argument("--json")
    args = parser.parse_args()

    original = Image.open(args.original).convert("RGB")
    web = Image.open(args.web).convert("RGB")
    if original.size != web.size:
        print(f"size mismatch: {original.size} vs {web.size}", file=sys.stderr)
        return 2

    regions = [
        ("topbar", 0, 0, args.width, 44, 10.0, 8.0),
        ("sidebar", 0, 44, 270, args.height - 44, 30.0, 15.0),
        ("tree", 270, 44, args.tree_width, args.height - 44 - 55, 30.0, 15.0),
        ("detailsHeader", args.details_x, 0, args.details_width, 119, 65.0, 8.0),
        ("detailsBody", args.details_x, 119, args.details_width, args.height - 119, 25.0, 12.0),
        ("full", 0, 0, args.width, args.height, 35.0, 18.0),
    ]

    results = {}
    failed = []
    print(
        f"{'region':<16}{'any%':>8}{'<=%':>8}{'rawAny':>8}{' >16%':>8}{'<=%':>8}{' >32%':>8}{'meanAbs':>10}  result"
    )
    for name, x, y, width, height, max_any, max_over16 in regions:
        box = (
            round(x * args.dpr),
            round(y * args.dpr),
            round((x + width) * args.dpr),
            round((y + height) * args.dpr),
        )
        result = metrics(original, web, box, args.tolerance)
        passed = result["any"] <= max_any and result["over16"] <= max_over16
        if not passed:
            failed.append(name)
        results[name] = {
            "boxCss": [x, y, width, height],
            "boxPx": list(box),
            "threshold": {"any": max_any, "over16": max_over16},
            "result": result,
            "passed": passed,
        }
        print(
            f"{name:<16}{result['any']:>8.2f}{max_any:>8.1f}{result['rawAny']:>8.2f}"
            f"{result['over16']:>8.2f}{max_over16:>8.1f}"
            f"{result['over32']:>8.2f}{result['meanAbs']:>10.2f}  {'pass' if passed else 'fail'}"
        )

    if args.json:
        Path(args.json).write_text(
            json.dumps(
                {"dpr": args.dpr, "tolerance": args.tolerance, "failed": failed, "regions": results},
                indent=2,
            ),
            encoding="utf-8",
        )
    if failed:
        print("failed regions: " + ", ".join(failed), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
