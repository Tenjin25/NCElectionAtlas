#!/usr/bin/env python3
"""Compare the current 2026 DRA block exports with a precinct-sort trial."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
MAPS = {
    "congressional_2026": ROOT / "data/crosswalks/block20_to_cd2026_sl2025_95.csv",
    "state_house_2024": ROOT / "data/crosswalks/block20_to_2024_state_house.csv",
    "state_senate_2024": ROOT / "data/crosswalks/block20_to_2024_state_senate.csv",
}


def district_rows(frame: pd.DataFrame, crosswalk: pd.DataFrame) -> pd.DataFrame:
    joined = frame.merge(crosswalk, on="GEOID20", how="left", validate="one_to_one")
    if joined["district"].isna().any():
        raise ValueError("DRA blocks missing district assignments")
    totals = joined.groupby("district", as_index=False)[["Tot", "D", "R"]].sum()
    totals["margin_pct"] = (totals["R"] - totals["D"]) / totals["Tot"] * 100
    return totals


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--old-dir", type=Path, required=True)
    parser.add_argument("--new-dir", type=Path, required=True)
    parser.add_argument("--baseline-label", default="prior DRA block files")
    parser.add_argument("--report", type=Path, default=ROOT / "data/reports/ncsbe_2026_dra_precinct_sort_comparison.json")
    args = parser.parse_args()
    old_manifest = json.loads((args.old_dir / "manifest.json").read_text(encoding="utf-8"))
    new_manifest = json.loads((args.new_dir / "manifest.json").read_text(encoding="utf-8"))
    new_entries = {entry["contest_type"]: entry for entry in new_manifest["files"]}
    maps = {}
    for name, path in MAPS.items():
        frame = pd.read_csv(path, dtype=str, usecols=["block_geoid20", "district"])
        frame = frame.rename(columns={"block_geoid20": "GEOID20"})
        frame["GEOID20"] = frame["GEOID20"].str.zfill(15)
        frame["district"] = frame["district"].map(lambda value: str(int(value)))
        maps[name] = frame
    comparisons = []
    for entry in old_manifest["files"]:
        key = entry["contest_type"]
        new_entry = new_entries[key]
        old = pd.read_csv(args.old_dir / entry["file"], dtype={"GEOID20": str})
        new = pd.read_csv(args.new_dir / new_entry["file"], dtype={"GEOID20": str})
        if len(old) != 236638 or len(new) != 236638 or set(old["GEOID20"]) != set(new["GEOID20"]):
            raise ValueError(f"{key}: incomplete Census block universe")
        if old[["Tot", "D", "R"]].sum().to_dict() != new[["Tot", "D", "R"]].sum().to_dict():
            raise ValueError(f"{key}: statewide controls changed")
        changed_blocks = int((old[["Tot", "D", "R"]] != new[["Tot", "D", "R"]]).any(axis=1).sum())
        scopes = (["congressional_2026"] if key == "us_house" else
                  ["state_house_2024"] if key == "state_house" else
                  ["state_senate_2024"] if key == "state_senate" else list(maps))
        for scope in scopes:
            before = district_rows(old, maps[scope])
            after = district_rows(new, maps[scope])
            merged = before.merge(after, on="district", suffixes=("_old", "_new"), validate="one_to_one")
            merged["delta"] = merged["margin_pct_new"] - merged["margin_pct_old"]
            largest = merged.reindex(merged["delta"].abs().sort_values(ascending=False).index).head(5)
            atlas_scope, atlas_dir = {
                "congressional_2026": ("congressional", "district_contests_2026_lines"),
                "state_house_2024": ("state_house", "district_contests_2024_lines"),
                "state_senate_2024": ("state_senate", "district_contests_2024_lines"),
            }[scope]
            atlas_key = {"us_house": "us_house", "state_house": "state_house",
                         "state_senate": "state_senate"}.get(key, key)
            atlas_path = ROOT / "data" / atlas_dir / f"{atlas_scope}_{atlas_key}_2026.json"
            atlas = json.loads(atlas_path.read_text(encoding="utf-8"))["general"]["results"]
            atlas_max_difference = max(
                abs(float(row.margin_pct_new) - float(atlas[row.district]["margin_pct"]))
                for row in merged.itertuples(index=False)
            )
            comparisons.append({
                "contest": key, "scope": scope, "changed_blocks": changed_blocks,
                "max_abs_difference_from_atlas_pct_points": round(atlas_max_difference, 4),
                "winner_changes": int(((merged["R_old"] - merged["D_old"]) * (merged["R_new"] - merged["D_new"]) < 0).sum()),
                "max_abs_margin_change_pct_points": round(float(merged["delta"].abs().max()), 4),
                "largest_changes": [{"district": row.district, "old_margin_pct": round(row.margin_pct_old, 4),
                                     "new_margin_pct": round(row.margin_pct_new, 4), "delta_pct_points": round(row.delta, 4)}
                                    for row in largest.itertuples(index=False)],
            })
    report = {"source": "2026 NCSBE residential precinct sort reconciled to regular results",
              "baseline": args.baseline_label,
              "comparisons": comparisons}
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"scopes": len(comparisons), "max_margin_change": max(x["max_abs_margin_change_pct_points"] for x in comparisons),
                      "winner_changes": sum(x["winner_changes"] for x in comparisons)}, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
