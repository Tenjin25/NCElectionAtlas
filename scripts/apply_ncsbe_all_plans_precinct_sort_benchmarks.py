#!/usr/bin/env python3
"""Audit or apply calibrated NCSBE precinct-sort benchmarks to live district JSONs."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_ncsbe_congressional_precinct_sort_benchmarks import exact_ncga_district  # noqa: E402


FIELDS = ("dem_votes", "rep_votes", "other_votes", "total_votes", "margin", "margin_pct", "winner")
VOTE_FIELDS = FIELDS[:3]


def atlas_margin_color(margin_pct: float) -> str:
    """Match categoryColorForMargin in the atlas for stored district colors."""
    for threshold, republican, democratic in (
        (40, "#67000d", "#08306b"),
        (30, "#a50f15", "#08519c"),
        (20, "#cb181d", "#2876b5"),
        (10, "#e93a2d", "#3f8fc9"),
        (5.5, "#f7634b", "#5b9fd0"),
        (1, "#fcae91", "#9ecae1"),
        (0.5, "#f4c9c5", "#c7ddf0"),
    ):
        if abs(margin_pct) >= threshold:
            return republican if margin_pct > 0 else democratic
    return "#f7f7f7"


def snapshot(row: dict[str, Any]) -> dict[str, Any]:
    return {key: row.get(key) for key in FIELDS}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--benchmark", type=Path, default=ROOT / "data/reports/ncsbe_all_plans_precinct_sort_benchmarks.json")
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--plans", nargs="+", default=[])
    parser.add_argument(
        "--replaces", type=Path,
        help="Only revise live slices whose party counts match this earlier benchmark.",
    )
    args = parser.parse_args()
    args.benchmark = args.benchmark.resolve()
    args.report = args.report.resolve()

    benchmark = json.loads(args.benchmark.read_text(encoding="utf-8"))
    previous = json.loads(args.replaces.read_text(encoding="utf-8")) if args.replaces else None
    changes: list[dict[str, Any]] = []
    preserved: list[dict[str, str]] = []
    skipped_missing_files: list[str] = []
    skipped_protected_files: list[str] = []
    skipped_other_allocations: list[str] = []
    changed_files: set[str] = set()

    for year, year_payload in sorted(benchmark["years"].items()):
        for plan_name, plan in sorted(year_payload["plans"].items()):
            if args.plans and plan_name not in set(args.plans):
                continue
            live_dir = ROOT / plan["live_dir"]
            scope = plan["scope"]
            for contest, districts in sorted(plan["results"].items()):
                path = live_dir / f"{scope}_{contest}.json"
                if not path.exists():
                    skipped_missing_files.append(path.relative_to(ROOT).as_posix())
                    continue
                raw_text = path.read_text(encoding="utf-8")
                payload = json.loads(raw_text)
                meta = payload.get("meta") or {}
                live = payload["general"]["results"]
                if previous is not None:
                    previous_results = (
                        previous["years"].get(year, {}).get("plans", {})
                        .get(plan_name, {}).get("results", {}).get(contest, {})
                    )
                    if live.keys() != previous_results.keys() or any(
                        live[district].get(field) != previous_results[district].get(field)
                        for district in live
                        for field in VOTE_FIELDS
                    ):
                        skipped_other_allocations.append(path.relative_to(ROOT).as_posix())
                        continue
                protected_districts = [
                    district for district in districts
                    if district in live and exact_ncga_district(meta, district)
                ]
                # Applying only the unprotected rows would splice two complete
                # allocations together and could break statewide conservation.
                # Preserve the entire contest atomically whenever any district
                # is locked to an exact NCGA/statpack result.
                if protected_districts:
                    preserved.extend(
                        {"file": path.relative_to(ROOT).as_posix(), "district": district}
                        for district in protected_districts
                    )
                    skipped_protected_files.append(path.relative_to(ROOT).as_posix())
                    continue
                file_changed = False
                for district, values in districts.items():
                    if district not in live:
                        continue
                    before = snapshot(live[district])
                    after = snapshot(values)
                    if before == after:
                        continue
                    changes.append({
                        "year": int(year), "plan": plan_name, "scope": scope, "contest": contest,
                        "district": district, "file": path.relative_to(ROOT).as_posix(),
                        "winner_changed": before["winner"] != after["winner"], "before": before, "after": after,
                    })
                    if args.write:
                        live[district].update(after)
                        competition = live[district].setdefault("competitiveness", {})
                        competition["color"] = atlas_margin_color(float(after["margin_pct"]))
                        file_changed = True
                if args.write and file_changed:
                    meta = payload.setdefault("meta", {})
                    meta["ncsbe_precinct_sort_calibrated"] = True
                    meta["ncsbe_precinct_sort_year"] = int(year)
                    meta["ncsbe_precinct_sort_plan"] = plan_name
                    meta["ncsbe_precinct_sort_method"] = benchmark["method"]
                    formatted = json.dumps(payload, indent=2, ensure_ascii=False) + "\n" if "\n" in raw_text.strip() else json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
                    path.write_text(formatted, encoding="utf-8")
                    changed_files.add(path.relative_to(ROOT).as_posix())

    report = {
        "mode": "write" if args.write else "audit",
        "benchmark": args.benchmark.relative_to(ROOT).as_posix(),
        "changed_rows": len(changes), "winner_changes": sum(row["winner_changed"] for row in changes),
        "changed_files": sorted(changed_files), "preserved_exact_ncga_rows": len(preserved),
        "skipped_protected_files": sorted(set(skipped_protected_files)),
        "skipped_missing_files": sorted(set(skipped_missing_files)), "changes": changes,
        "skipped_other_allocations": sorted(set(skipped_other_allocations)),
    }
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: report[key] for key in ("mode", "changed_rows", "winner_changes", "changed_files", "preserved_exact_ncga_rows")}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
