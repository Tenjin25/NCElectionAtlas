# 2026 DRA block election files

These CSVs are formatted for Dave's Redistricting with one row for every North Carolina 2020 Census block:

```text
GEOID20,Tot,D,R
```

- `GEOID20` is the 15-digit 2020 Census block identifier.
- `Tot` is the total vote, including minor-party and unaffiliated candidates.
- `D` and `R` are Democratic and Republican votes.
- Other votes are therefore `Tot - D - R`.

The eleven files cover U.S. Senate, U.S. House, NC State House, NC State Senate, NC Supreme Court Seat 1, NC Court of Appeals Seats 1–3, and the three constitutional amendments. Each file contains all 236,638 North Carolina blocks.

The amendment files cover the maximum income tax rate of 3.5%, the property tax levy limit, and the photo ID requirement for voting. In these files the DRA columns `D` and `R` contain **For** and **Against** votes, respectively. `Tot` is their sum. The manifest records each ballot title and column mapping.

The geographic source is the [NCSBE 2026 residential precinct sort](https://dl.ncsbe.gov/?prefix=ENRS/2026_11_03/results_precinct_sort/). Each county, office, and candidate is reconciled to the regular precinct-results export posted November 30, 2026. Its U.S. Senate, NC Supreme Court Seat 1, and NC Court of Appeals Seats 1–3 candidate totals match the [certified results by contest](https://s3.amazonaws.com/dl.ncsbe.gov/State_Board_Meeting_Docs/2026-11-24/Canvass/State_Composite_Abstract_Report-Contest-redacted_NCH62_DA21_w.pdf). The House District 62 controls (Headen 21,426; Blust 21,157) match the [NCSBE results dashboard](https://er.ncsbe.gov/?county_id=41&election_dt=11%2F03%2F2026).

These are certified-total election results allocated to blocks. The residential precinct sort includes privacy noise, which is removed from each candidate's county/office total by reconciliation to the regular export. Residual non-geographic buckets are allocated to geographic precincts within their county and contest district. The 2025 OneMap block keys are carried forward to the 2026 precinct keyspace through `data/crosswalks/precinct_onemap_2025_12_to_sbe_2026_08_24_best_old_to_new.csv`. A link is used only when the precinct county matches the county encoded in the Census block. Remaining unmatched precincts use the detailed overlap bridge or a same-county/district fallback. Precinct votes are allocated to blocks by 2020 voting-age population within the corresponding district where applicable. Integer largest-remainder rounding preserves official county-by-party totals for statewide contests and county-by-district-by-party totals for native district contests.

**County exceptions:** Rockingham's sort still places 23,179 of 34,352 U.S. Senate votes (67.47%) in absentee, provisional, and `EARLY VOTING 1–4` buckets. Their precinct and block locations are allocated within Rockingham, so district margins involving Rockingham remain more uncertain than the word “precinct sort” alone suggests. Dare's U.S. Senate votes all have geographic precinct keys. In the NC House sort, nine HD-79 votes carry Dare's `KTHK` (Kitty Hawk) precinct code, although all 109 mapped Kitty Hawk blocks are in HD-1. The DRA builder assigns those nine votes to other Dare blocks in HD-79 to preserve the official district total. See `data/reports/ncsbe_2026_precinct_sort_county_coverage.json` for the full audit.

Rebuild the files from the official source files:

```powershell
python scripts/fetch_ncsbe_precinct_sorts.py --years 2026 --manifest data/reports/ncsbe_2026_precinct_sort_sources.json
python scripts/build_2026_precinct_sort_reconciled_csv.py
python scripts/audit_2026_precinct_sort_county_coverage.py
python scripts/build_2026_dra_block_csvs.py
```

`manifest.json` records the source, allocation method, file list, block counts, office counts, and exact statewide controls. `data/reports/ncsbe_2026_dra_precinct_sort_reconciliation.json` documents candidate control matching, and `data/reports/ncsbe_2026_dra_precinct_sort_comparison.json` records the pre-promotion margin comparison against the preceding block exports.
