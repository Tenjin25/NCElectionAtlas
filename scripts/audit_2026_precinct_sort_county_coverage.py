#!/usr/bin/env python3
"""Report 2026 precinct-sort votes that still lack residential precinct keys."""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "downloads/ncsbe/2026_precinct_sort_reconciled.csv"
OUTPUT = ROOT / "data/reports/ncsbe_2026_precinct_sort_county_coverage.json"


def main() -> int:
    rows = pd.read_csv(SOURCE, dtype={"county": str, "precinct": str, "office": str, "votes": int}).fillna({"precinct": ""})
    bridge = pd.read_csv(
        ROOT / "data/crosswalks/precinct_onemap_2025_12_to_sbe_2026_08_24_best_old_to_new.csv",
        dtype=str, usecols=["new_precinct_key"],
    )
    geographic = set(bridge["new_precinct_key"]) | {"HENDERSON - CV"}
    rows["precinct_key"] = rows["county"] + " - " + rows["precinct"]
    rows["is_administrative"] = ~rows["precinct_key"].isin(geographic)
    totals = rows.groupby(["county", "office"], as_index=False)["votes"].sum().rename(columns={"votes": "total_votes"})
    admin = rows[rows["is_administrative"] & (rows["votes"] > 0)]
    admin_totals = admin.groupby(["county", "office"], as_index=False)["votes"].sum().rename(columns={"votes": "administrative_votes"})
    merged = admin_totals.merge(totals, on=["county", "office"], validate="one_to_one")
    exceptions = []
    for row in merged.sort_values(["administrative_votes", "county", "office"], ascending=[False, True, True]).itertuples(index=False):
        buckets = admin[(admin["county"] == row.county) & (admin["office"] == row.office)]
        exceptions.append({
            "county": row.county, "office": row.office,
            "administrative_votes": int(row.administrative_votes),
            "total_votes": int(row.total_votes),
            "administrative_share_pct": round(row.administrative_votes / row.total_votes * 100, 2),
            "buckets": {key: int(value) for key, value in buckets.groupby("precinct")["votes"].sum().items()},
        })

    # The source also attaches a small HD-79 row to Kitty Hawk (KTHK).
    # Record the mismatch against the block assignment; DRA keeps these votes
    # within Dare's HD-79 instead of placing them on Kitty Hawk's HD-1 blocks.
    crosswalk = pd.read_csv(ROOT / "data/crosswalks/block20_to_onemap_2025_12.csv", dtype=str,
                            usecols=["block_geoid20", "precinct_id"])
    house = pd.read_csv(ROOT / "data/crosswalks/block20_to_2024_state_house.csv", dtype=str,
                        usecols=["block_geoid20", "district"])
    kitty_blocks = crosswalk[crosswalk["precinct_id"] == "DARE - KTHK"].merge(house, on="block_geoid20")
    kitty_districts = sorted({str(int(value)) for value in kitty_blocks["district"]})
    kitty_hd79 = rows[(rows["county"] == "DARE") & (rows["precinct"] == "KTHK") &
                      (rows["office"].str.fullmatch(r"NC HOUSE OF REPRESENTATIVES DISTRICT\s*0*79"))]
    report = {
        "source": "downloads/ncsbe/2026_precinct_sort_reconciled.csv",
        "geographic_key_basis": "data/crosswalks/precinct_onemap_2025_12_to_sbe_2026_08_24_best_old_to_new.csv",
        "administrative_bucket_contest_count": len(exceptions),
        "administrative_bucket_exceptions": exceptions,
        "kitty_hawk_house_exception": {
            "county": "DARE", "precinct": "KTHK", "name": "KITTY HAWK",
            "sort_office": "NC HOUSE OF REPRESENTATIVES DISTRICT 079",
            "votes": int(kitty_hd79["votes"].sum()),
            "mapped_house_districts": kitty_districts,
            "mapped_blocks": len(kitty_blocks),
            "dra_treatment": "Allocated within Dare HD-79, not to Kitty Hawk's HD-1 blocks",
        },
    }
    OUTPUT.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"administrative_bucket_contests": len(exceptions),
                      "rockingham_senate": next(x for x in exceptions if x["county"] == "ROCKINGHAM" and x["office"] == "US SENATE"),
                      "kitty_hawk_house_exception": report["kitty_hawk_house_exception"]}, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
