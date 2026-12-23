# 2020→2026 U.S. Senate shift-scale breakers

These are the areas where the NCSBE-reported 2026 U.S. Senate R−D margin moved **25.00 points or more** from the 2020 U.S. Senate margin. That is the ceiling of the atlas shift legend’s “Extreme — 25+ pts” bucket. Election margins use candidate surnames: Cunningham/Tillis in 2020 and Cooper/Whatley in 2026. The shift itself uses partisan notation, so `D+26.26` means the margin moved 26.26 points toward the Democratic candidate. Other-party votes remain in each margin’s denominator. County margins use the difference between the candidate shares displayed by the frontend, and shifts use the same rounded-margin comparison pipeline as the atlas.

The 2026 figures use the NCSBE residential precinct sort released in December 2026, reconciled by county and party to the November 30 precinct-results export and November 24 certified contest abstract. District figures remain geographic estimates because precincts crossing district lines are split with 2020 voting-age population.

The report covers counties; congressional districts under the 2022, 2024, and 2026 line sets; and State House and State Senate districts under the 2022 and 2024 line sets.

District locations are plain-language descriptions derived from the official BEF precinct crosswalks used by the election aggregation. County membership follows the project’s ≥99.9% whole-county and >0.1% material-component rules; “most” means at least 55% of county area. Directional descriptions use the district’s position within each county. The generator validates legislative mixed districts against `data/mappings/mixed_county_components.json` before writing the report.

## Summary

| Geography | Areas beyond the shift scale | Toward Democrats | Toward Republicans |
|---|---:|---:|---:|
| Counties | 7 | 7 | 0 |
| Congressional districts — 2022 lines | 3 | 3 | 0 |
| Congressional districts — 2024 lines | 1 | 1 | 0 |
| Congressional districts — 2026 lines | 1 | 1 | 0 |
| State House districts — 2022 lines | 30 | 30 | 0 |
| State House districts — 2024 lines | 31 | 31 | 0 |
| State Senate districts — 2022 lines | 8 | 8 | 0 |
| State Senate districts — 2024 lines | 13 | 13 | 0 |

## Counties

| Area | 2020 margin | 2026 margin | Shift |
|---|---:|---:|---:|
| Buncombe | Cunningham +19.98 | Cooper +46.19 | D+26.21 |
| Cabarrus | Tillis +10.63 | Cooper +17.51 | D+28.14 |
| Gaston | Tillis +26.10 | Cooper +0.04 | D+26.14 |
| Henderson | Tillis +20.00 | Cooper +5.97 | D+25.97 |
| Johnston | Tillis +22.73 | Cooper +6.18 | D+28.91 |
| Transylvania | Tillis +15.10 | Cooper +9.97 | D+25.07 |
| Wake | Cunningham +21.58 | Cooper +47.32 | D+25.74 |

## Congressional districts — 2022 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| CD-2 | northern Wake County | Cunningham +23.39 | Cooper +49.79 | D+26.40 |
| CD-13 | Johnston, southern Wake, most of Harnett, and western Wayne | Cunningham +0.31 | Cooper +25.42 | D+25.11 |
| CD-14 | most of Gaston and southern Mecklenburg | Cunningham +10.75 | Cooper +38.06 | D+27.31 |

## Congressional districts — 2024 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| CD-14 | Burke, Cleveland, Gaston, northwest Mecklenburg, southeast Polk, and Rutherford | Tillis +16.40 | Cooper +9.35 | D+25.75 |

## Congressional districts — 2026 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| CD-14 | Burke, Cleveland, Gaston, northwest Mecklenburg, southeast Polk, and Rutherford | Tillis +16.40 | Cooper +9.35 | D+25.75 |

## State House districts — 2022 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| HD-21 | western Wake | Cunningham +29.97 | Cooper +60.52 | D+30.55 |
| HD-26 | northern Johnston | Tillis +13.94 | Cooper +17.14 | D+31.08 |
| HD-34 | northern Wake | Cunningham +19.74 | Cooper +47.53 | D+27.79 |
| HD-35 | northeast Wake | Cunningham +1.41 | Cooper +30.88 | D+29.47 |
| HD-36 | western Wake | Cunningham +9.72 | Cooper +42.51 | D+32.79 |
| HD-37 | southern Wake | Tillis +6.01 | Cooper +22.98 | D+28.99 |
| HD-39 | eastern Wake | Cunningham +21.46 | Cooper +48.86 | D+27.40 |
| HD-40 | Wake | Cunningham +6.65 | Cooper +33.14 | D+26.49 |
| HD-41 | Wake | Cunningham +24.00 | Cooper +50.29 | D+26.29 |
| HD-49 | Wake | Cunningham +31.65 | Cooper +57.38 | D+25.73 |
| HD-53 | northeast Harnett and western Johnston | Tillis +28.40 | Whatley +2.15 | D+26.25 |
| HD-62 | western Guilford | Cunningham +0.91 | Cooper +26.85 | D+25.94 |
| HD-68 | western Union | Tillis +23.47 | Cooper +3.11 | D+26.58 |
| HD-69 | northern Union | Tillis +29.10 | Whatley +3.35 | D+25.75 |
| HD-73 | southwest Cabarrus | Cunningham +2.54 | Cooper +32.93 | D+30.39 |
| HD-74 | western Forsyth | Tillis +3.63 | Cooper +22.29 | D+25.92 |
| HD-75 | eastern Forsyth | Tillis +9.88 | Cooper +19.17 | D+29.05 |
| HD-82 | northwest Cabarrus | Tillis +6.69 | Cooper +22.77 | D+29.46 |
| HD-88 | western Mecklenburg | Cunningham +32.66 | Cooper +59.00 | D+26.34 |
| HD-95 | southern Iredell | Tillis +30.13 | Whatley +4.70 | D+25.43 |
| HD-98 | northern Mecklenburg | Tillis +4.23 | Cooper +24.75 | D+28.98 |
| HD-103 | southern Mecklenburg | Cunningham +0.67 | Cooper +29.06 | D+28.39 |
| HD-104 | southern Mecklenburg | Cunningham +4.40 | Cooper +32.51 | D+28.11 |
| HD-105 | southern Mecklenburg | Cunningham +10.46 | Cooper +37.30 | D+26.84 |
| HD-106 | northern Mecklenburg | Cunningham +36.35 | Cooper +64.09 | D+27.74 |
| HD-108 | northeast Gaston | Tillis +31.32 | Whatley +3.06 | D+28.26 |
| HD-109 | southern Gaston | Tillis +17.61 | Cooper +8.65 | D+26.26 |
| HD-115 | southern Buncombe | Cunningham +10.34 | Cooper +39.88 | D+29.54 |
| HD-116 | northwest Buncombe | Cunningham +18.58 | Cooper +45.31 | D+26.73 |
| HD-117 | most of Henderson | Tillis +18.21 | Cooper +7.54 | D+25.75 |

## State House districts — 2024 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| HD-21 | western Wake | Cunningham +19.93 | Cooper +52.55 | D+32.62 |
| HD-26 | northern Johnston | Tillis +14.28 | Cooper +15.97 | D+30.25 |
| HD-34 | northern Wake | Cunningham +24.73 | Cooper +51.16 | D+26.43 |
| HD-35 | northern Wake | Tillis +9.54 | Cooper +20.49 | D+30.03 |
| HD-36 | southwest Wake | Cunningham +4.32 | Cooper +33.34 | D+29.02 |
| HD-37 | southern Wake | Tillis +8.85 | Cooper +20.33 | D+29.18 |
| HD-39 | eastern Wake | Cunningham +23.52 | Cooper +50.75 | D+27.23 |
| HD-40 | Wake | Cunningham +19.96 | Cooper +46.54 | D+26.58 |
| HD-41 | western Wake | Cunningham +29.13 | Cooper +58.19 | D+29.06 |
| HD-49 | Wake | Cunningham +37.81 | Cooper +63.12 | D+25.31 |
| HD-53 | eastern Harnett and western Johnston | Tillis +25.95 | Cooper +1.12 | D+27.07 |
| HD-62 | Guilford | Tillis +9.41 | Cooper +16.44 | D+25.85 |
| HD-64 | Alamance | Tillis +8.67 | Cooper +16.38 | D+25.05 |
| HD-68 | western Union | Tillis +25.25 | Cooper +0.65 | D+25.90 |
| HD-69 | northern Union | Tillis +27.65 | Whatley +0.90 | D+26.75 |
| HD-73 | northern Cabarrus | Tillis +8.32 | Cooper +17.97 | D+26.29 |
| HD-74 | western Forsyth | Tillis +11.74 | Cooper +15.67 | D+27.41 |
| HD-75 | eastern Forsyth | Tillis +12.89 | Cooper +16.11 | D+29.00 |
| HD-82 | southern Cabarrus | Tillis +12.55 | Cooper +17.43 | D+29.98 |
| HD-83 | northwest Cabarrus and southwest Rowan | Tillis +31.42 | Whatley +5.77 | D+25.65 |
| HD-95 | southern Iredell | Tillis +30.01 | Whatley +4.59 | D+25.42 |
| HD-98 | northern Mecklenburg | Tillis +5.95 | Cooper +24.22 | D+30.17 |
| HD-102 | central Mecklenburg | Cunningham +43.15 | Cooper +70.27 | D+27.12 |
| HD-103 | southern Mecklenburg | Cunningham +9.58 | Cooper +38.08 | D+28.50 |
| HD-104 | southern Mecklenburg | Cunningham +9.35 | Cooper +37.34 | D+27.99 |
| HD-105 | southeast Mecklenburg | Tillis +8.74 | Cooper +19.40 | D+28.14 |
| HD-108 | northeast Gaston | Tillis +30.84 | Whatley +4.25 | D+26.59 |
| HD-109 | southern Gaston | Tillis +18.26 | Cooper +8.39 | D+26.65 |
| HD-114 | southeast Buncombe | Cunningham +10.01 | Cooper +38.92 | D+28.91 |
| HD-115 | northwest Buncombe | Tillis +7.79 | Cooper +22.70 | D+30.49 |
| HD-117 | most of Henderson | Tillis +17.61 | Cooper +8.92 | D+26.53 |

## State Senate districts — 2022 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| SD-10 | Johnston | Tillis +22.73 | Cooper +6.18 | D+28.91 |
| SD-16 | western Wake | Cunningham +27.17 | Cooper +55.60 | D+28.43 |
| SD-17 | southwest Wake | Cunningham +0.55 | Cooper +30.98 | D+30.43 |
| SD-34 | most of Cabarrus | Tillis +9.28 | Cooper +19.05 | D+28.33 |
| SD-39 | southwest Mecklenburg | Cunningham +25.26 | Cooper +53.00 | D+27.74 |
| SD-42 | southern Mecklenburg | Cunningham +7.07 | Cooper +33.80 | D+26.73 |
| SD-43 | most of Gaston | Tillis +23.69 | Cooper +2.96 | D+26.65 |
| SD-49 | western Buncombe | Cunningham +25.56 | Cooper +51.26 | D+25.70 |

## State Senate districts — 2024 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| SD-10 | Johnston | Tillis +22.73 | Cooper +6.18 | D+28.91 |
| SD-13 | southern Wake | Tillis +2.32 | Cooper +27.63 | D+29.95 |
| SD-15 | Wake | Cunningham +32.08 | Cooper +57.30 | D+25.22 |
| SD-16 | Wake | Cunningham +29.79 | Cooper +54.98 | D+25.19 |
| SD-17 | western Wake | Cunningham +23.87 | Cooper +54.18 | D+30.31 |
| SD-18 | Granville; parts of Wake | Tillis +4.40 | Cooper +21.38 | D+25.78 |
| SD-31 | most of Forsyth and Stokes | Tillis +22.60 | Cooper +3.47 | D+26.07 |
| SD-34 | most of Cabarrus | Tillis +10.97 | Cooper +17.16 | D+28.13 |
| SD-35 | Cabarrus and Union | Tillis +26.79 | Whatley +1.68 | D+25.11 |
| SD-38 | northern Mecklenburg | Cunningham +32.22 | Cooper +57.94 | D+25.72 |
| SD-39 | southwest Mecklenburg | Cunningham +29.89 | Cooper +55.95 | D+26.06 |
| SD-42 | southeast Mecklenburg | Tillis +2.77 | Cooper +25.87 | D+28.64 |
| SD-43 | most of Gaston | Tillis +23.69 | Cooper +2.96 | D+26.65 |

## Source

Generated from `data/contests/us_senate_2020.json`, the statewide-certified `data/contests/us_senate_2026.json`, the matching district aggregations, the BEF-derived `data/crosswalks/precinct_to_*.csv` files, and `data/mappings/district_location_labels.json`. Legislative component labels are checked against `data/mappings/mixed_county_components.json`.

The underlying official assignments are `37_NC_CD118.txt`, `37_NC_CD119.txt`, `CD120_37.txt`, `37_NC_SLDL22.txt`, `37_NC_SLDL24.txt`, `37_NC_SLDU22.txt`, and `37_NC_SLDU24.txt`.
