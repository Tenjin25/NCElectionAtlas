"""Build DRA-readable 2026 election CSVs on 2020 Census blocks.

Each output uses the compact Dave's Redistricting convention already used by
the project's reference exports:

    GEOID20,Tot,D,R

Residential precinct-sort votes, reconciled to certified candidate totals and
including a small number of allocated administrative buckets, are projected through
the 2026-to-2025 precinct bridge where needed, then distributed to 2020 Census
blocks by voting-age population. Integer largest-remainder rounding preserves
each county's exact Democratic, Republican, other-party, and total vote counts.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
if str(Path(__file__).resolve().parent) not in sys.path:
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_district_contests_from_batch_shatter import (  # noqa: E402
    _norm,
    build_auto_precinct_overrides,
    build_precinct_party_votes,
    clean_precinct_name,
    load_precinct_overrides,
    load_sbe_precinct_code_map,
)
from build_2026_precinct_sort_reconciled_csv import AMENDMENT_PREFIX, AMENDMENT_TITLES  # noqa: E402
from precinct_block_counties import block_counties, same_county_precinct_links  # noqa: E402


HOUSE_OFFICE_RE = re.compile(r"^NC HOUSE OF REPRESENTATIVES DISTRICT\s*0*\d+\s*$", re.I)
SENATE_OFFICE_RE = re.compile(r"^NC STATE SENATE DISTRICT\s*0*\d+\s*$", re.I)
US_HOUSE_OFFICE_RE = re.compile(r"^US HOUSE OF REPRESENTATIVES DISTRICT\s*0*\d+", re.I)
BALLOT_COLUMNS = {"D": "For", "R": "Against"}

CONTESTS = [
    {
        "key": "us_senate",
        "label": "U.S. Senate",
        "filename": "NC_2026_US_Senate_DRA_blocks.csv",
        "offices": ["US SENATE"],
    },
    {
        "key": "nc_supreme_court_associate_justice_seat_01",
        "label": "NC Supreme Court Associate Justice Seat 1",
        "filename": "NC_2026_NC_Supreme_Court_Seat_01_DRA_blocks.csv",
        "offices": ["NC SUPREME COURT ASSOCIATE JUSTICE SEAT 01"],
    },
    {
        "key": "nc_court_of_appeals_judge_seat_01",
        "label": "NC Court of Appeals Judge Seat 1",
        "filename": "NC_2026_NC_Court_of_Appeals_Seat_01_DRA_blocks.csv",
        "offices": ["NC COURT OF APPEALS JUDGE SEAT 01"],
    },
    {
        "key": "nc_court_of_appeals_judge_seat_02",
        "label": "NC Court of Appeals Judge Seat 2",
        "filename": "NC_2026_NC_Court_of_Appeals_Seat_02_DRA_blocks.csv",
        "offices": ["NC COURT OF APPEALS JUDGE SEAT 02"],
    },
    {
        "key": "nc_court_of_appeals_judge_seat_03",
        "label": "NC Court of Appeals Judge Seat 3",
        "filename": "NC_2026_NC_Court_of_Appeals_Seat_03_DRA_blocks.csv",
        "offices": ["NC COURT OF APPEALS JUDGE SEAT 03"],
    },
    {
        "key": "us_house",
        "label": "U.S. House",
        "filename": "NC_2026_US_House_DRA_blocks.csv",
        "office_regex": US_HOUSE_OFFICE_RE,
        "district_map": "data/crosswalks/block20_to_cd2026_sl2025_95.csv",
    },
    {
        "key": "state_house",
        "label": "NC State House",
        "filename": "NC_2026_State_House_DRA_blocks.csv",
        "office_regex": HOUSE_OFFICE_RE,
        "district_map": "data/crosswalks/block20_to_2024_state_house.csv",
    },
    {
        "key": "state_senate",
        "label": "NC State Senate",
        "filename": "NC_2026_State_Senate_DRA_blocks.csv",
        "office_regex": SENATE_OFFICE_RE,
        "district_map": "data/crosswalks/block20_to_2024_state_senate.csv",
    },
    *(
        {
            "key": f"constitutional_amendment_{file_suffix.lower()}",
            "label": f"Constitutional Amendment – {title}",
            "filename": f"NC_2026_Amendment_{file_suffix}_DRA_blocks.csv",
            "offices": [AMENDMENT_PREFIX + title.upper()],
            "ballot_columns": BALLOT_COLUMNS,
        }
        for title, file_suffix in AMENDMENT_TITLES.items()
    ),
]


def integer_largest_remainder(values: np.ndarray, target: int) -> np.ndarray:
    """Round nonnegative values to integers summing exactly to target."""
    clean = np.nan_to_num(values.astype(float), nan=0.0, posinf=0.0, neginf=0.0)
    clean = np.maximum(clean, 0.0)
    floors = np.floor(clean).astype(np.int64)
    remainder = int(target) - int(floors.sum())
    fractions = clean - floors
    if remainder > 0:
        order = np.lexsort((np.arange(len(clean)), -fractions))
        floors[order[:remainder]] += 1
    elif remainder < 0:
        eligible = np.flatnonzero(floors > 0)
        order = eligible[np.lexsort((eligible, fractions[eligible]))]
        floors[order[: -remainder]] -= 1
    if int(floors.sum()) != int(target):
        raise ValueError(f"Largest-remainder allocation failed: {floors.sum()} != {target}")
    return floors


def build_precinct_overrides(src: pd.DataFrame, crosswalk: pd.DataFrame) -> dict[str, str]:
    sbe_path = ROOT / "data/census/SBE_PRECINCTS_20240723/SBE_PRECINCTS_20240723.shp"
    sbe_map = load_sbe_precinct_code_map(sbe_path)
    clean_precinct_name._sbe_map = sbe_map  # type: ignore[attr-defined]
    build_auto_precinct_overrides._sbe_map = sbe_map  # type: ignore[attr-defined]

    matched = set(crosswalk["precinct_id"].astype(str).str.strip().str.upper().unique())
    source_ids = (
        src["county"].astype(str).str.strip().str.upper()
        + " - "
        + src["precinct"].astype(str).str.strip().str.upper()
    )
    automatic = build_auto_precinct_overrides(source_ids, matched)
    manual = load_precinct_overrides(ROOT / "data/mappings/precinct_key_overrides.csv", 2026)
    combined = {**automatic, **manual}
    return {
        raw: canonical
        for raw, canonical in combined.items()
        if _norm(str(raw)) not in matched
        and _norm(str(canonical)) in matched
        and _norm(str(raw)) != _norm(str(canonical))
    }


def contest_offices(src: pd.DataFrame, spec: dict) -> list[str]:
    if "offices" in spec:
        return [str(value) for value in spec["offices"]]
    pattern = spec["office_regex"]
    offices = sorted({str(value).strip() for value in src["office"].dropna().unique()})
    return [office for office in offices if pattern.match(office)]


def district_id(value: str) -> str:
    match = re.search(r"DISTRICT\s*0*(\d+)", str(value), re.I)
    return str(int(match.group(1))) if match else "ALL"


def build_precinct_votes(
    src: pd.DataFrame,
    offices: list[str],
    overrides: dict[str, str],
) -> pd.DataFrame:
    parts: list[pd.DataFrame] = []
    for office in offices:
        precinct, _, _ = build_precinct_party_votes(
            src,
            office,
            precinct_overrides=overrides,
            election_year=2026,
        )
        if not precinct.empty:
            precinct["district"] = district_id(office)
            parts.append(precinct)
    if not parts:
        raise ValueError("No precinct votes were built for the requested offices")
    combined = pd.concat(parts, ignore_index=True)
    return combined.groupby(["precinct_id", "district"], as_index=False)[
        ["dem_votes", "rep_votes", "other_votes"]
    ].sum()


def source_party_totals(src: pd.DataFrame, offices: list[str]) -> dict[str, int]:
    selected = src[src["office"].isin(offices)].copy()
    selected["votes_num"] = pd.to_numeric(selected["votes"], errors="coerce").fillna(0).round().astype(int)
    party = selected["party"].fillna("").astype(str).str.strip().str.upper()
    dem = int(selected.loc[party.isin({"DEM", "D", "DEMOCRAT", "DEMOCRATIC"}), "votes_num"].sum())
    rep = int(selected.loc[party.isin({"REP", "R", "REPUBLICAN"}), "votes_num"].sum())
    total = int(selected["votes_num"].sum())
    return {"D": dem, "R": rep, "O": total - dem - rep, "Tot": total}


def source_county_district_party_totals(src: pd.DataFrame, offices: list[str]) -> dict[tuple[str, str], dict[str, int]]:
    selected = src[src["office"].isin(offices)].copy()
    selected["county"] = selected["county"].astype(str).str.strip().str.upper()
    selected["district_key"] = selected["office"].map(district_id)
    return {
        (county, district): source_party_totals(rows, offices)
        for (county, district), rows in selected.groupby(["county", "district_key"], sort=False)
    }


def bridge_unmatched_precincts(
    precinct_votes: pd.DataFrame, block_basis: pd.DataFrame, bridge: pd.DataFrame
) -> pd.DataFrame:
    """Project 2026 precincts absent from the 2025 block basis onto that basis."""
    vote_columns = ["dem_votes", "rep_votes", "other_votes"]
    matched = set(zip(block_basis["precinct_id"], block_basis["district"]))
    has_blocks = pd.MultiIndex.from_frame(precinct_votes[["precinct_id", "district"]]).isin(matched)
    good = precinct_votes[has_blocks].copy()
    missing = precinct_votes[~has_blocks].copy()
    missing = missing[missing[vote_columns].sum(axis=1) > 0]
    if missing.empty:
        return good

    pairs = bridge[["new_precinct_key", "old_precinct_key", "new_share"]].copy()
    pairs["new_precinct_key"] = pairs["new_precinct_key"].astype(str).str.strip().str.upper()
    pairs["old_precinct_key"] = pairs["old_precinct_key"].astype(str).str.strip().str.upper()
    pairs["new_share"] = pd.to_numeric(pairs["new_share"], errors="coerce").fillna(0).clip(lower=0)
    projected = missing.merge(pairs, left_on="precinct_id", right_on="new_precinct_key", how="inner")
    projected = projected[pd.MultiIndex.from_frame(
        projected[["old_precinct_key", "district"]]
    ).isin(matched)].copy()
    projected["share_sum"] = projected.groupby(["precinct_id", "district"])["new_share"].transform("sum")
    projected = projected[projected["share_sum"] > 0].copy()
    projected["share"] = projected["new_share"] / projected["share_sum"]
    for column in vote_columns:
        projected[column] *= projected["share"]
    projected = projected.rename(columns={"old_precinct_key": "destination"})[
        ["precinct_id", "district", "destination", *vote_columns]
    ]

    # Administrative vote buckets have no overlap geometry. Keep their votes
    # inside their own county, using its matched precinct party distribution.
    projected_keys = set(zip(projected["precinct_id"], projected["district"]))
    unresolved = missing[~pd.MultiIndex.from_frame(missing[["precinct_id", "district"]]).isin(projected_keys)].copy()
    if not unresolved.empty:
        good["county"] = good["precinct_id"].str.split(" - ").str[0]
        fallback = good[["precinct_id", "district", "county", *vote_columns]].rename(columns={"precinct_id": "destination"})
        fallback["precinct_id"] = ""
        for row in unresolved.itertuples(index=False):
            county = row.precinct_id.split(" - ")[0]
            candidates = fallback[(fallback["county"] == county) & (fallback["district"] == row.district)].copy()
            if candidates.empty:
                raise ValueError(f"No geographic precincts to receive {row.precinct_id} district {row.district}")
            candidates["precinct_id"] = row.precinct_id
            for column in vote_columns:
                denominator = candidates[column].sum()
                if denominator <= 0 and getattr(row, column) > 0:
                    raise ValueError(f"No {column} distribution for {row.precinct_id}")
                candidates[column] = (
                    getattr(row, column) * candidates[column] / denominator if denominator > 0 else 0.0
                )
            projected = pd.concat([projected, candidates[["precinct_id", "district", "destination", *vote_columns]]], ignore_index=True)
        good = good.drop(columns="county")
    print(f"Bridged {len(missing)} unmatched precincts: {', '.join(missing['precinct_id'])}")
    projected = projected.rename(columns={"precinct_id": "source_precinct_id", "destination": "precinct_id"})
    out = pd.concat([good, projected[["precinct_id", "district", *vote_columns]]], ignore_index=True)
    out = out.groupby(["precinct_id", "district"], as_index=False)[vote_columns].sum()
    if not set(zip(out["precinct_id"], out["district"])).issubset(matched):
        raise ValueError("A bridged precinct is absent from the block crosswalk")
    for column in vote_columns:
        if not np.isclose(out[column].sum(), precinct_votes[column].sum(), atol=0.001):
            raise ValueError(f"Precinct bridge did not preserve {column}")
    return out


def allocate_to_blocks(
    block_basis: pd.DataFrame,
    precinct_votes: pd.DataFrame,
    targets: dict[str, int],
    county_district_targets: dict[tuple[str, str], dict[str, int]],
) -> tuple[pd.DataFrame, dict[str, int]]:
    joined = block_basis.merge(precinct_votes, on=["precinct_id", "district"], how="left")
    for column in ["dem_votes", "rep_votes", "other_votes"]:
        joined[column] = pd.to_numeric(joined[column], errors="coerce").fillna(0.0)

    allocated: dict[str, np.ndarray] = {}
    for output_column, vote_column, target_key in [
        ("D", "dem_votes", "D"),
        ("R", "rep_votes", "R"),
        ("O", "other_votes", "O"),
    ]:
        raw = joined[vote_column].to_numpy(float) * joined["block_weight"].to_numpy(float)
        county = block_counties(joined["GEOID20"])
        rounded = np.zeros(len(joined), dtype=np.int64)
        for (name, district), control in county_district_targets.items():
            idx = np.flatnonzero(((county == name) & (joined["district"] == district)).to_numpy())
            if not len(idx) and control[target_key]:
                raise ValueError(f"No blocks for {name} district {district}")
            if control[target_key] and raw[idx].sum() <= 0:
                raise ValueError(f"No allocated {target_key} votes in {name} district {district}")
            rounded[idx] = integer_largest_remainder(raw[idx], control[target_key])
        allocated[output_column] = rounded

    out = pd.DataFrame(
        {
            "GEOID20": joined["GEOID20"].astype(str).str.zfill(15),
            "D": allocated["D"],
            "R": allocated["R"],
            "O": allocated["O"],
        }
    )
    out["Tot"] = out["D"] + out["R"] + out["O"]
    out = out[["GEOID20", "Tot", "D", "R"]].sort_values("GEOID20").reset_index(drop=True)
    sums = {column: int(out[column].sum()) for column in ["Tot", "D", "R"]}
    sums["O"] = sums["Tot"] - sums["D"] - sums["R"]
    if sums != targets:
        raise ValueError(f"Block totals do not match source: {sums} != {targets}")
    return out, sums


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--results-csv",
        type=Path,
        default=ROOT / "downloads/ncsbe/2026_precinct_sort_reconciled.csv",
    )
    parser.add_argument(
        "--crosswalk-csv",
        type=Path,
        default=ROOT / "data/crosswalks/block20_to_onemap_2025_12.csv",
    )
    parser.add_argument(
        "--vap-csv",
        type=Path,
        default=ROOT / "data/census/block_vap_2020_nc.csv",
    )
    parser.add_argument("--output-dir", type=Path, default=ROOT / "data/dra/2026")
    parser.add_argument(
        "--precinct-bridge-csv", type=Path,
        default=ROOT / "data/crosswalks/precinct_onemap_2025_12_to_sbe_2026_08_24_detail.csv",
    )
    parser.add_argument(
        "--precinct-key-bridge-csv", type=Path,
        default=ROOT / "data/crosswalks/precinct_onemap_2025_12_to_sbe_2026_08_24_best_old_to_new.csv",
    )
    args = parser.parse_args()
    args.results_csv = args.results_csv.resolve()
    args.output_dir = args.output_dir.resolve()

    src = pd.read_csv(args.results_csv, dtype=str, low_memory=False)
    ballot_titles = {AMENDMENT_PREFIX + title.upper() for title in AMENDMENT_TITLES}
    missing_ballots = ballot_titles - set(src["office"])
    if missing_ballots:
        raise ValueError(f"Rebuild the reconciled precinct sort to include {sorted(missing_ballots)}")
    crosswalk = pd.read_csv(args.crosswalk_csv, dtype=str, low_memory=False)[
        ["block_geoid20", "precinct_id"]
    ].copy()
    vap = pd.read_csv(args.vap_csv, dtype=str, low_memory=False)[
        ["block_geoid20", "vap_count"]
    ].copy()
    crosswalk["block_geoid20"] = crosswalk["block_geoid20"].astype(str).str.zfill(15)
    crosswalk["precinct_id"] = crosswalk["precinct_id"].astype(str).str.strip().str.upper()
    key_bridge = pd.read_csv(args.precinct_key_bridge_csv, dtype=str, usecols=["old_precinct_key", "new_precinct_key"])
    key_bridge["old_precinct_key"] = key_bridge["old_precinct_key"].str.strip().str.upper()
    key_bridge["new_precinct_key"] = key_bridge["new_precinct_key"].str.strip().str.upper()
    key_map = dict(zip(key_bridge["old_precinct_key"], key_bridge["new_precinct_key"]))
    unmatched_old = sorted(set(crosswalk["precinct_id"]) - set(key_map))
    if unmatched_old:
        raise ValueError(f"2025 block precincts missing from 2026 key bridge: {unmatched_old}")
    crosswalk["precinct_id"] = crosswalk["precinct_id"].map(key_map)
    same_county = same_county_precinct_links(crosswalk)
    excluded_links = int((~same_county).sum())
    crosswalk = crosswalk[same_county]
    vap["block_geoid20"] = vap["block_geoid20"].astype(str).str.zfill(15)
    vap["vap_count"] = pd.to_numeric(vap["vap_count"], errors="coerce").fillna(0.0).clip(lower=0.0)

    # DRA needs every Census block row, including blocks without a validated
    # same-county precinct link.
    blocks = vap.merge(crosswalk, on="block_geoid20", how="left")
    blocks["precinct_id"] = blocks["precinct_id"].fillna("")
    overrides = build_precinct_overrides(src, crosswalk)
    bridge = pd.read_csv(args.precinct_bridge_csv, dtype=str, low_memory=False)
    args.output_dir.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, object] = {
        "year": 2026,
        "geography": "2020 Census blocks",
        "source": args.results_csv.relative_to(ROOT).as_posix(),
        "precinct_sort_source": "https://dl.ncsbe.gov/?prefix=ENRS/2026_11_03/results_precinct_sort/",
        "official_control": "data/2026/20261103__nc__general__precinct.csv",
        "source_checksums": "data/reports/ncsbe_2026_precinct_sort_sources.json",
        "source_coverage_audit": "data/reports/ncsbe_2026_precinct_sort_county_coverage.json",
        "allocation": "Residential precinct sort reconciled to official candidate totals; same-county 2020 voting-age population weights and county-district-party largest-remainder rounding",
        "cross_county_block_precinct_links_excluded": excluded_links,
        "precinct_key_bridge": args.precinct_key_bridge_csv.relative_to(ROOT).as_posix(),
        "precinct_bridge": args.precinct_bridge_csv.relative_to(ROOT).as_posix(),
        "files": [],
    }

    for spec in CONTESTS:
        contest_blocks = blocks.copy()
        if "district_map" in spec:
            district_map = pd.read_csv(ROOT / spec["district_map"], dtype=str, usecols=["block_geoid20", "district"])
            district_map["district"] = district_map["district"].map(lambda value: str(int(value)))
            contest_blocks = contest_blocks.merge(district_map, on="block_geoid20", how="left", validate="one_to_one")
            if contest_blocks["district"].isna().any():
                raise ValueError(f"Missing district blocks for {spec['key']}")
        else:
            contest_blocks["district"] = "ALL"
        group_columns = ["precinct_id", "district"]
        contest_blocks["precinct_vap"] = contest_blocks.groupby(group_columns)["vap_count"].transform("sum")
        contest_blocks["block_weight"] = np.where(
            contest_blocks["precinct_vap"] > 0,
            contest_blocks["vap_count"] / contest_blocks["precinct_vap"],
            0.0,
        )
        contest_blocks.loc[contest_blocks["precinct_id"] == "", "block_weight"] = 0.0
        zero_vap = contest_blocks["precinct_vap"] <= 0
        if zero_vap.any():
            first_zero = contest_blocks[zero_vap].groupby(group_columns, sort=False).head(1).index
            contest_blocks.loc[first_zero, "block_weight"] = 1.0
        block_basis = contest_blocks.rename(columns={"block_geoid20": "GEOID20"})[
            ["GEOID20", "precinct_id", "district", "block_weight"]
        ]
        offices = contest_offices(src, spec)
        contest_source = src
        if "ballot_columns" in spec:
            # DRA's fixed format has two named columns. Encode ballot choices
            # as buckets without changing the party field in the source CSV.
            contest_source = src[src["office"].isin(offices)].copy()
            party_codes = {"D": "DEM", "R": "REP"}
            choice_buckets = {
                label.upper(): party_codes[column] for column, label in spec["ballot_columns"].items()
            }
            choices = contest_source["candidate"].str.strip().str.upper()
            buckets = choices.map(choice_buckets)
            if buckets.isna().any():
                raise ValueError(f"Unexpected choices for {offices[0]}: {sorted(choices[buckets.isna()].unique())}")
            contest_source["party"] = buckets
        precinct_votes = build_precinct_votes(contest_source, offices, overrides)
        precinct_votes = bridge_unmatched_precincts(precinct_votes, block_basis, bridge)
        targets = source_party_totals(contest_source, offices)
        county_district_targets = source_county_district_party_totals(contest_source, offices)
        dra, sums = allocate_to_blocks(block_basis, precinct_votes, targets, county_district_targets)
        if sums != targets:
            raise ValueError(f"{spec['key']} total mismatch: expected {targets}, got {sums}")
        output = args.output_dir / str(spec["filename"])
        dra.to_csv(output, index=False, lineterminator="\n")
        manifest["files"].append(
            {
                "contest_type": spec["key"],
                "label": spec["label"],
                "file": output.name,
                "blocks": len(dra),
                "offices": len(offices),
                "totals": targets,
                **({"ballot_title": offices[0], "ballot_columns": spec["ballot_columns"]}
                   if "ballot_columns" in spec else {}),
            }
        )
        print(f"Wrote {output.relative_to(ROOT)} ({len(dra):,} blocks; {targets})")

    (args.output_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
