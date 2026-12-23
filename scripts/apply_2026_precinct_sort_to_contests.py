#!/usr/bin/env python3
"""Rebuild 2026 statewide precinct slices from residential precinct-sort votes.

The NCSBE precinct sort has privacy noise. Reconcile each county/contest/party
bucket to the regular certified-total export before writing atlas precincts.
The live atlas displays the August 2026 precinct basis. The documented
2025-to-2026 bridge supplies the complete list of geographic 2026 keys.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import pandas as pd

import build_ncsbe_congressional_precinct_sort_benchmarks as benchmark
import build_ncsbe2024_house_benchmarks as base
from build_district_contests_from_batch_shatter import calculate_competitiveness


ROOT = Path(__file__).resolve().parents[1]
BUCKET_COLUMNS = {"dem": "dem_votes", "rep": "rep_votes", "other": "other_votes"}


def round_bucket(rows: pd.DataFrame, target: int) -> dict[str, int]:
    values = rows.groupby("precinct_id")["votes"].sum().to_dict()
    floors = {key: math.floor(max(0.0, value)) for key, value in values.items()}
    remaining = target - sum(floors.values())
    if remaining < 0 or remaining > len(floors):
        raise ValueError(f"Invalid precinct rounding remainder: {remaining}")
    order = sorted(floors, key=lambda key: (-(values[key] - floors[key]), key))
    for key in order[:remaining]:
        floors[key] += 1
    return floors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true")
    parser.add_argument("--report", type=Path, default=ROOT / "data/reports/ncsbe_2026_precinct_sort_contest_audit.json")
    parser.add_argument("--download-root", type=Path, default=ROOT / "downloads/ncsbe/2026_precinct_sort")
    args = parser.parse_args()

    contest_map, candidate_contest_map, candidate_map, overrides, _ = benchmark.mappings(2026)
    paths = sorted(args.download_root.glob("*.txt"))
    if len(paths) != 100:
        raise ValueError(f"Expected all 100 county precinct-sort files, found {len(paths)}")
    precinct = benchmark.load_sort(paths, contest_map, candidate_contest_map, candidate_map, overrides, 300_000)
    official = benchmark.load_official(2026, contest_map, candidate_map)
    precinct, missing = benchmark.fill_missing_sort_cells(precinct, official)
    reconciled, reconciliation = base.reconcile_to_official(precinct, official)

    bridge = pd.read_csv(
        ROOT / "data/crosswalks/precinct_onemap_2025_12_to_sbe_2026_08_24_best_old_to_new.csv",
        dtype=str,
        usecols=["old_precinct_key", "new_precinct_key", "new_share"],
    ).rename(columns={"new_precinct_key": "precinct_id"})
    geographic_keys = set(bridge["precinct_id"]) | {"HENDERSON - CV"}
    reconciled, nongeographic = base.allocate_nongeographic(
        reconciled, pd.DataFrame({"precinct_id": sorted(geographic_keys)})
    )

    contests = sorted(set(contest_map.values()))
    results: list[dict[str, object]] = []
    for contest in contests:
        path = ROOT / "data/contests" / f"{contest}.json"
        payload = json.loads(path.read_text(encoding="utf-8"))
        existing = {row["county"]: row for row in payload["rows"]}
        missing_rows = sorted(geographic_keys - set(existing))
        for precinct_id in missing_rows:
            county = precinct_id.split(" - ", 1)[0]
            template = next((row for row in payload["rows"] if row["county"].startswith(county + " - ")), None)
            if template is None:
                raise ValueError(f"{contest}: no row template for {precinct_id}")
            existing[precinct_id] = {**template, "county": precinct_id}
        removed_rows = sorted(set(existing) - geographic_keys)
        existing = {key: row for key, row in existing.items() if key in geographic_keys}
        counts: dict[str, dict[str, int]] = {}
        for (county, bucket), group in reconciled[reconciled["contest"] == contest].groupby(["county", "bucket"]):
            control = official[(official["county"] == county) & (official["contest"] == contest) & (official["bucket"] == bucket)]
            target = int(control["official_votes"].sum())
            for precinct_id, votes in round_bucket(group, target).items():
                counts.setdefault(precinct_id, {})[BUCKET_COLUMNS[bucket]] = votes
        unknown = sorted(set(counts) - set(existing))
        if unknown:
            raise ValueError(f"{contest}: sorted precincts absent from atlas basis: {unknown}")
        changed = 0
        for precinct_id, row in existing.items():
            votes = counts.get(precinct_id, {})
            dem = votes.get("dem_votes", 0)
            rep = votes.get("rep_votes", 0)
            other = votes.get("other_votes", 0)
            total = dem + rep + other
            margin = rep - dem
            updated = {
                "dem_votes": dem, "rep_votes": rep, "other_votes": other,
                "total_votes": total, "margin": margin,
                "margin_pct": round(100 * margin / total, 4) if total else 0,
                "winner": "REP" if margin > 0 else ("DEM" if margin < 0 else "TIE"),
                "color": calculate_competitiveness(100 * margin / total if total else 0),
            }
            if any(row.get(key) != value for key, value in updated.items()):
                changed += 1
            if args.write:
                row.update(updated)
        for county, control in payload["county_totals"].items():
            rows = [counts.get(key, {}) for key in existing if key.startswith(county + " - ")]
            for column in BUCKET_COLUMNS.values():
                actual = sum(row.get(column, 0) for row in rows)
                if actual != int(control[column]):
                    raise ValueError(f"{contest} {county} {column}: {actual} != {control[column]}")
        if args.write:
            payload["rows"] = [existing[key] for key in sorted(existing)]
            payload["meta"].update({
                "source": "ncsbe_2026_precinct_sort_reconciled",
                "nongeo_allocation_mode": "county_party_precinct_sort_share",
                "precinct_sort_geography": True,
                "precinct_sort_reconciled_to": "data/2026/20261103__nc__general__precinct.csv",
                "precinct_sort_geography_source": "data/2026Voting_Precincts.geojson",
            })
            path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        results.append({"contest": contest, "precincts": len(existing), "changed_precincts": changed,
                        "added_geographic_rows": missing_rows, "removed_administrative_rows": removed_rows})

    report = {"mode": "write" if args.write else "audit", "source_files": len(paths), "missing_sort_cells": missing,
              "nongeographic": nongeographic,
              "reconciliation_buckets": len(reconciliation), "contests": results}
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
