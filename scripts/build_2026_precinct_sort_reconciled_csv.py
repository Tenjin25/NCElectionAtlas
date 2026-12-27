#!/usr/bin/env python3
"""Convert the 2026 NCSBE residential precinct sort to certified-control OE rows.

The resulting seven-column CSV is a local intermediate for DRA block exports.
Every county/office/candidate total equals the regular NCSBE export, while the
precinct distribution comes from the privacy-noised residential precinct sort.
"""

from __future__ import annotations

import argparse
import json
import math
import re
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
AMENDMENT_TITLES = {
    "Maximum Income Tax Rate of 3.5%": "Income_Tax_Rate_Cap",
    "Property Tax Levy Limit": "Property_Tax_Levy_Limit",
    "Require Photo ID for Voting": "Photo_ID_for_Voting",
}
AMENDMENT_PREFIX = "CONSTITUTIONAL AMENDMENT - "
STATEWIDE = {
    "US SENATE", "NC SUPREME COURT ASSOCIATE JUSTICE SEAT 01",
    "NC COURT OF APPEALS JUDGE SEAT 01", "NC COURT OF APPEALS JUDGE SEAT 02",
    "NC COURT OF APPEALS JUDGE SEAT 03",
    *(AMENDMENT_PREFIX + title.upper() for title in AMENDMENT_TITLES),
}
DISTRICT = re.compile(r"^(?:US HOUSE OF REPRESENTATIVES|NC HOUSE OF REPRESENTATIVES|NC STATE SENATE) DISTRICT\s*0*\d+\s*$")
KEYS = ["county", "office", "candidate", "party"]


def selected(office: str) -> bool:
    return office in STATEWIDE or bool(DISTRICT.match(office))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sort-root", type=Path, default=ROOT / "downloads/ncsbe/2026_precinct_sort")
    parser.add_argument("--official", type=Path, default=ROOT / "data/2026/20261103__nc__general__precinct.csv")
    parser.add_argument("--output", type=Path, default=ROOT / "downloads/ncsbe/2026_precinct_sort_reconciled.csv")
    parser.add_argument("--report", type=Path, default=ROOT / "data/reports/ncsbe_2026_dra_precinct_sort_reconciliation.json")
    args = parser.parse_args()
    paths = sorted(args.sort_root.glob("*.txt"))
    if len(paths) != 100:
        raise ValueError(f"Expected 100 county sort files, found {len(paths)}")

    pieces: list[pd.DataFrame] = []
    for path in paths:
        usecols = ["county", "result_type_lbl", "contest_title", "precinct_code",
                   "candidate_name", "candidate_party_lbl", "vote_ct"]
        for chunk in pd.read_csv(path, sep="\t", encoding="utf-8-sig", dtype=str,
                                 usecols=usecols, chunksize=300_000, low_memory=False):
            chunk = chunk.rename(columns={"contest_title": "office", "precinct_code": "precinct",
                                          "candidate_name": "candidate", "candidate_party_lbl": "party", "vote_ct": "votes"})
            for field in ["county", "office", "precinct", "candidate", "party", "result_type_lbl"]:
                chunk[field] = chunk[field].fillna("").astype(str).str.replace("\x00", "", regex=False).str.strip()
            chunk["candidate"] = chunk["candidate"].str.replace(r"\s*\(Write-In\)$", "", regex=True)
            chunk["party"] = chunk["party"].replace({"NON": ""})
            chunk = chunk[chunk["result_type_lbl"].isin(["STD", "WRI"]) & chunk["office"].map(selected)
                          & ~chunk["candidate"].isin(["UNDER VOTE", "OVER VOTE"])].copy()
            if chunk.empty:
                continue
            chunk["votes"] = pd.to_numeric(chunk["votes"], errors="raise")
            if (chunk["votes"] < 0).any():
                raise ValueError(f"Negative precinct-sort count in {path}")
            pieces.append(chunk.groupby(["county", "precinct", "office", "candidate", "party"], as_index=False)["votes"].sum())
    sort = pd.concat(pieces, ignore_index=True).groupby(
        ["county", "precinct", "office", "candidate", "party"], as_index=False
    )["votes"].sum()
    official = pd.read_csv(args.official, dtype=str, low_memory=False)
    for field in ["county", "office", "precinct", "candidate", "party"]:
        official[field] = official[field].fillna("").astype(str).str.strip()
    official["candidate"] = official["candidate"].str.replace(r"\s*\(Write-In\)$", "", regex=True)
    official["party"] = official["party"].replace({"NON": ""})
    official = official[official["office"].map(selected)].copy()
    official["votes"] = pd.to_numeric(official["votes"], errors="raise")
    controls = official.groupby(KEYS, as_index=False)["votes"].sum().rename(columns={"votes": "official_votes"})
    totals = sort.groupby(KEYS, as_index=False)["votes"].sum().rename(columns={"votes": "sorted_votes"})
    comparison = controls.merge(totals, on=KEYS, how="outer").fillna({"official_votes": 0, "sorted_votes": 0})
    absent = comparison[(comparison["official_votes"] > 0) & (comparison["sorted_votes"] <= 0)]
    if not absent.empty:
        raise ValueError(f"Official candidates missing from sort: {absent[KEYS].to_dict('records')[:20]}")
    unexpected = comparison[(comparison["official_votes"] <= 0) & (comparison["sorted_votes"] > 0)]
    if not unexpected.empty:
        raise ValueError(f"Sort candidates missing from official control: {unexpected[KEYS].to_dict('records')[:20]}")
    comparison["factor"] = comparison["official_votes"] / comparison["sorted_votes"].replace(0, float("nan"))
    comparison["factor"] = comparison["factor"].fillna(0.0)
    sort = sort.merge(comparison[KEYS + ["factor", "official_votes"]], on=KEYS, how="left", validate="many_to_one")
    sort["scaled"] = sort["votes"] * sort["factor"]

    # Round within each county/office/candidate control so the intermediate CSV
    # preserves exact candidate totals, not only party totals.
    rounded = pd.Series(0, index=sort.index, dtype="int64")
    for _, group in sort.groupby(KEYS, sort=False):
        target = int(group["official_votes"].iloc[0])
        values = group["scaled"]
        floors = values.map(math.floor).astype("int64")
        remainder = target - int(floors.sum())
        if remainder < 0 or remainder > len(group):
            raise ValueError(f"Invalid precinct rounding remainder {remainder}")
        ranked = (values - floors).sort_values(ascending=False, kind="stable").index[:remainder]
        rounded.loc[group.index] = floors
        rounded.loc[ranked] += 1
    sort["votes"] = rounded
    output = sort[["county", "precinct", "office", "party", "candidate", "votes"]].copy()
    output.insert(3, "district", "")
    check = output.groupby(KEYS, as_index=False)["votes"].sum().merge(controls, on=KEYS, how="outer").fillna(0)
    if (check["votes"] != check["official_votes"]).any():
        raise ValueError("Reconciled CSV does not preserve official candidate totals")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    output.to_csv(args.output, index=False)
    report = {
        "source_files": len(paths), "source_folder": "ENRS/2026_11_03/results_precinct_sort/",
        "official_control": args.official.relative_to(ROOT).as_posix(),
        "rows": len(output), "offices": int(output["office"].nunique()),
        "candidate_controls": len(controls), "exact_candidate_controls": True,
        "raw_sort_difference_sum": int((comparison["sorted_votes"] - comparison["official_votes"]).sum()),
    }
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, separators=(",", ":")))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
