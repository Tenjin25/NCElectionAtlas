"""Check precinct links against the county encoded in each Census block."""

import json
from functools import cache
from pathlib import Path

import pandas as pd


@cache
def county_names() -> dict[str, str]:
    path = Path(__file__).resolve().parents[1] / "data/census/tl_2020_37_county20.geojson"
    features = json.loads(path.read_text(encoding="utf-8"))["features"]
    return {
        properties["COUNTYFP20"]: properties["NAME20"].upper()
        for feature in features
        if (properties := feature["properties"])["STATEFP20"] == "37"
    }


def block_counties(blocks: pd.Series) -> pd.Series:
    return blocks.str.slice(2, 5).map(county_names())


def same_county_precinct_links(links: pd.DataFrame) -> pd.Series:
    precinct_counties = links["precinct_id"].str.split(" - ", n=1).str[0]
    return block_counties(links["block_geoid20"]).eq(precinct_counties)


def districts_by_county(assignments: pd.DataFrame) -> dict[str, set[str]]:
    counties = block_counties(assignments["block_geoid20"])
    return assignments.groupby(counties)["district"].agg(set).to_dict()
