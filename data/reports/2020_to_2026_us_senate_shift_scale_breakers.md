# 2020→2026 U.S. Senate shift-scale breakers

These are the areas where the NCSBE-reported 2026 U.S. Senate R−D margin moved **25.00 points or more** from the 2020 U.S. Senate margin. That is the ceiling of the atlas shift legend’s “Extreme — 25+ pts” bucket. Election margins use candidate surnames: Cunningham/Tillis in 2020 and Cooper/Whatley in 2026. The shift itself uses partisan notation, so `D+26.26` means the margin moved 26.26 points toward the Democratic candidate. Other-party votes remain in each margin’s denominator. County margins use the difference between the candidate shares displayed by the frontend, and shifts use the same rounded-margin comparison pipeline as the atlas.

The 2026 figures use the NCSBE precinct-results export posted November 30, 2026. Its candidate totals match the November 24 certified contest abstract. District figures remain geographic allocations of those votes; the precinct-sorted file was not yet available.

The report covers counties; congressional districts under the 2022, 2024, and 2026 line sets; and State House and State Senate districts under the 2022 and 2024 line sets.

District locations are plain-language descriptions derived from the official BEF precinct crosswalks used by the election aggregation. County membership follows the project’s ≥99.9% whole-county and >0.1% material-component rules; “most” means at least 55% of county area. Directional descriptions use the district’s position within each county. The generator validates legislative mixed districts against `data/mappings/mixed_county_components.json` before writing the report.

## Summary

| Geography | Areas beyond the shift scale | Toward Democrats | Toward Republicans |
|---|---:|---:|---:|
| Counties | 7 | 7 | 0 |
| Congressional districts — 2022 lines | 3 | 3 | 0 |
| Congressional districts — 2024 lines | 1 | 1 | 0 |
| Congressional districts — 2026 lines | 1 | 1 | 0 |
| State House districts — 2022 lines | 27 | 27 | 0 |
| State House districts — 2024 lines | 28 | 28 | 0 |
| State Senate districts — 2022 lines | 8 | 8 | 0 |
| State Senate districts — 2024 lines | 9 | 9 | 0 |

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
| CD-2 | northern Wake County | Cunningham +23.39 | Cooper +48.90 | D+25.51 |
| CD-13 | Johnston, southern Wake, most of Harnett, and western Wayne | Cunningham +0.31 | Cooper +25.49 | D+25.18 |
| CD-14 | most of Gaston and southern Mecklenburg | Cunningham +10.75 | Cooper +37.39 | D+26.64 |

## Congressional districts — 2024 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| CD-14 | Burke, Cleveland, Gaston, northwest Mecklenburg, southeast Polk, and Rutherford | Tillis +16.40 | Cooper +9.19 | D+25.59 |

## Congressional districts — 2026 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| CD-14 | Burke, Cleveland, Gaston, northwest Mecklenburg, southeast Polk, and Rutherford | Tillis +16.40 | Cooper +9.19 | D+25.59 |

## State House districts — 2022 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| HD-21 | western Wake | Cunningham +29.97 | Cooper +62.80 | D+32.83 |
| HD-26 | northern Johnston | Tillis +13.94 | Cooper +18.99 | D+32.93 |
| HD-34 | northern Wake | Cunningham +19.74 | Cooper +47.17 | D+27.43 |
| HD-35 | northeast Wake | Cunningham +1.41 | Cooper +29.44 | D+28.03 |
| HD-36 | western Wake | Cunningham +9.72 | Cooper +41.87 | D+32.15 |
| HD-37 | southern Wake | Tillis +6.01 | Cooper +24.28 | D+30.29 |
| HD-39 | eastern Wake | Cunningham +21.46 | Cooper +47.04 | D+25.58 |
| HD-53 | northeast Harnett and western Johnston | Tillis +28.40 | Whatley +1.09 | D+27.31 |
| HD-62 | western Guilford | Cunningham +0.91 | Cooper +27.71 | D+26.80 |
| HD-68 | western Union | Tillis +23.47 | Cooper +3.11 | D+26.58 |
| HD-69 | northern Union | Tillis +29.10 | Whatley +3.35 | D+25.75 |
| HD-73 | southwest Cabarrus | Cunningham +2.54 | Cooper +32.88 | D+30.34 |
| HD-74 | western Forsyth | Tillis +3.63 | Cooper +22.29 | D+25.92 |
| HD-75 | eastern Forsyth | Tillis +9.88 | Cooper +19.14 | D+29.02 |
| HD-82 | northwest Cabarrus | Tillis +6.69 | Cooper +26.76 | D+33.45 |
| HD-88 | western Mecklenburg | Cunningham +32.66 | Cooper +59.09 | D+26.43 |
| HD-95 | southern Iredell | Tillis +30.13 | Whatley +4.70 | D+25.43 |
| HD-98 | northern Mecklenburg | Tillis +4.23 | Cooper +24.07 | D+28.30 |
| HD-103 | southern Mecklenburg | Cunningham +0.67 | Cooper +28.36 | D+27.69 |
| HD-104 | southern Mecklenburg | Cunningham +4.40 | Cooper +31.79 | D+27.39 |
| HD-105 | southern Mecklenburg | Cunningham +10.46 | Cooper +36.98 | D+26.52 |
| HD-106 | northern Mecklenburg | Cunningham +36.35 | Cooper +64.09 | D+27.74 |
| HD-108 | northeast Gaston | Tillis +31.32 | Whatley +3.05 | D+28.27 |
| HD-109 | southern Gaston | Tillis +17.61 | Cooper +8.65 | D+26.26 |
| HD-115 | southern Buncombe | Cunningham +10.34 | Cooper +39.87 | D+29.53 |
| HD-116 | northwest Buncombe | Cunningham +18.58 | Cooper +45.30 | D+26.72 |
| HD-117 | most of Henderson | Tillis +18.21 | Cooper +7.66 | D+25.87 |

## State House districts — 2024 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| HD-21 | western Wake | Cunningham +19.93 | Cooper +53.32 | D+33.39 |
| HD-26 | northern Johnston | Tillis +14.28 | Cooper +18.11 | D+32.39 |
| HD-34 | northern Wake | Cunningham +24.73 | Cooper +50.92 | D+26.19 |
| HD-35 | northern Wake | Tillis +9.54 | Cooper +17.86 | D+27.40 |
| HD-36 | southwest Wake | Cunningham +4.32 | Cooper +31.57 | D+27.25 |
| HD-37 | southern Wake | Tillis +8.85 | Cooper +22.11 | D+30.96 |
| HD-39 | eastern Wake | Cunningham +23.52 | Cooper +49.84 | D+26.32 |
| HD-41 | western Wake | Cunningham +29.13 | Cooper +59.63 | D+30.50 |
| HD-53 | eastern Harnett and western Johnston | Tillis +25.95 | Cooper +1.82 | D+27.77 |
| HD-64 | Alamance | Tillis +8.67 | Cooper +16.38 | D+25.05 |
| HD-68 | western Union | Tillis +25.25 | Cooper +0.65 | D+25.90 |
| HD-69 | northern Union | Tillis +27.65 | Whatley +0.90 | D+26.75 |
| HD-73 | northern Cabarrus | Tillis +8.32 | Cooper +18.17 | D+26.49 |
| HD-74 | western Forsyth | Tillis +11.74 | Cooper +15.67 | D+27.41 |
| HD-75 | eastern Forsyth | Tillis +12.89 | Cooper +16.09 | D+28.98 |
| HD-82 | southern Cabarrus | Tillis +12.55 | Cooper +15.76 | D+28.31 |
| HD-83 | northwest Cabarrus and southwest Rowan | Tillis +31.42 | Whatley +3.16 | D+28.26 |
| HD-95 | southern Iredell | Tillis +30.01 | Whatley +4.59 | D+25.42 |
| HD-98 | northern Mecklenburg | Tillis +5.95 | Cooper +23.43 | D+29.38 |
| HD-102 | central Mecklenburg | Cunningham +43.15 | Cooper +70.28 | D+27.13 |
| HD-103 | southern Mecklenburg | Cunningham +9.58 | Cooper +37.68 | D+28.10 |
| HD-104 | southern Mecklenburg | Cunningham +9.35 | Cooper +36.96 | D+27.61 |
| HD-105 | southeast Mecklenburg | Tillis +8.74 | Cooper +18.57 | D+27.31 |
| HD-108 | northeast Gaston | Tillis +30.84 | Whatley +4.25 | D+26.59 |
| HD-109 | southern Gaston | Tillis +18.26 | Cooper +8.40 | D+26.66 |
| HD-114 | southeast Buncombe | Cunningham +10.01 | Cooper +38.91 | D+28.90 |
| HD-115 | northwest Buncombe | Tillis +7.79 | Cooper +22.70 | D+30.49 |
| HD-117 | most of Henderson | Tillis +17.61 | Cooper +9.13 | D+26.74 |

## State Senate districts — 2022 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| SD-10 | Johnston | Tillis +22.73 | Cooper +6.18 | D+28.91 |
| SD-16 | western Wake | Cunningham +27.17 | Cooper +55.84 | D+28.67 |
| SD-17 | southwest Wake | Cunningham +0.55 | Cooper +31.78 | D+31.23 |
| SD-34 | most of Cabarrus | Tillis +9.28 | Cooper +19.38 | D+28.66 |
| SD-39 | southwest Mecklenburg | Cunningham +25.26 | Cooper +52.89 | D+27.63 |
| SD-42 | southern Mecklenburg | Cunningham +7.07 | Cooper +33.24 | D+26.17 |
| SD-43 | most of Gaston | Tillis +23.69 | Cooper +2.96 | D+26.65 |
| SD-49 | western Buncombe | Cunningham +25.56 | Cooper +51.26 | D+25.70 |

## State Senate districts — 2024 lines

| Area | Location | 2020 margin | 2026 margin | Shift |
|---|---|---:|---:|---:|
| SD-10 | Johnston | Tillis +22.73 | Cooper +6.18 | D+28.91 |
| SD-13 | southern Wake | Tillis +2.32 | Cooper +28.09 | D+30.41 |
| SD-17 | western Wake | Cunningham +23.87 | Cooper +55.18 | D+31.31 |
| SD-31 | most of Forsyth and Stokes | Tillis +22.60 | Cooper +3.47 | D+26.07 |
| SD-34 | most of Cabarrus | Tillis +10.97 | Cooper +17.46 | D+28.43 |
| SD-38 | northern Mecklenburg | Cunningham +32.22 | Cooper +57.96 | D+25.74 |
| SD-39 | southwest Mecklenburg | Cunningham +29.89 | Cooper +55.96 | D+26.07 |
| SD-42 | southeast Mecklenburg | Tillis +2.77 | Cooper +25.18 | D+27.95 |
| SD-43 | most of Gaston | Tillis +23.69 | Cooper +2.96 | D+26.65 |

## Source

Generated from `data/contests/us_senate_2020.json`, the statewide-certified `data/contests/us_senate_2026.json`, the matching district aggregations, the BEF-derived `data/crosswalks/precinct_to_*.csv` files, and `data/mappings/district_location_labels.json`. Legislative component labels are checked against `data/mappings/mixed_county_components.json`.

The underlying official assignments are `37_NC_CD118.txt`, `37_NC_CD119.txt`, `CD120_37.txt`, `37_NC_SLDL22.txt`, `37_NC_SLDL24.txt`, `37_NC_SLDU22.txt`, and `37_NC_SLDU24.txt`.
