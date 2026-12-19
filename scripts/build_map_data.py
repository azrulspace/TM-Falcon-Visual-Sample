# /// script
# requires-python = ">=3.11"
# dependencies = ["shapely>=2.1", "duckdb"]
# ///
"""Builds the files in public/map-data, used by the map information layers of the Overview.

    uv run scripts/build_map_data.py <folder with the downloads> [districts] [floods] [buildings] [weather]

Run it again only when a source or the site changes. Put these downloads in the folder first:

  ADM1.geojson, ADM2.geojson  geoBoundaries gbOpen MYS, simplified (ODbL and CC BY 3.0)
  forecast.json               https://api.data.gov.my/weather/forecast/?contains=Ds@location__location_id&limit=2000
  flood*.parquet              Google Groundsource, https://doi.org/10.5281/zenodo.18647054 (CC BY 4.0)
  buildings.csv               Google Open Buildings v3, tile 31d, rows around the site (CC BY 4.0)
"""
import csv, json, re, sys
from pathlib import Path

import shapely
from shapely import wkb, wkt
from shapely.geometry import box, mapping, shape

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/map-data"
SOURCE = Path(sys.argv[1])
STEPS = set(sys.argv[2:]) or {"districts", "floods", "buildings", "weather"}

# The network of the site with a margin: west, south, east, north.
SITE = (101.425, 2.898, 101.497, 2.947)
# States around the site, for the flood reports.
REGION = (100.6, 2.3, 102.3, 3.9)
MIN_CONFIDENCE = 0.7
MAX_FLOOD_KM2 = 150

# District names of geoBoundaries that MET writes in another way.
ALIASES = {
    "ulu selangor": "hulu selangor", "ulu langat": "hulu langat", "cameron highlands": "tanah tinggi cameron",
    "kulaijaya": "kulai", "ledang": "tangkak", "larut dan matang": "larut matang dan selama", "maradong": "meradong",
    "nabawan persiangan": "nabawan", "kecil lojing": "gua musang",
}


def key(name):
    text = re.sub(r"[^a-z ]", " ", name.lower())
    text = re.sub(r"\s+", " ", text).strip()
    return ALIASES.get(text, text)


def rounded(geometry, digits):
    return json.loads(json.dumps(mapping(geometry)), parse_float=lambda value: round(float(value), digits))


def write(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / name
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
    print(f"{name}: {path.stat().st_size / 1024:.0f} KB")


def forecast_rows():
    return json.loads((SOURCE / "forecast.json").read_text())


def districts():
    codes = {key(row["location"]["location_name"]): row["location"]["location_id"] for row in forecast_rows()}
    states = [(f["properties"]["shapeName"], shape(f["geometry"]).buffer(0)) for f in json.loads((SOURCE / "ADM1.geojson").read_text())["features"]]
    raw = json.loads((SOURCE / "ADM2.geojson").read_text())["features"]
    shapes = list(shapely.coverage_simplify([shapely.make_valid(shape(f["geometry"])) for f in raw], 0.006))
    features = []
    for index, (f, geometry) in enumerate(zip(raw, shapes), start=1):
        name = f["properties"]["shapeName"]
        state = max(states, key=lambda item: item[1].intersection(geometry).area)[0]
        code = codes.get(key(name))
        if not code:
            print("no forecast for", name)
        label = name.replace("Ulu ", "Hulu ").replace("Kulaijaya", "Kulai").replace("Ledang", "Tangkak").replace("Nabawan / Persiangan", "Nabawan").replace("Maradong", "Meradong")
        features.append({"type": "Feature", "id": index, "properties": {"name": label, "state": state, "code": code}, "geometry": rounded(geometry, 3)})
    putrajaya = next(geometry for name, geometry in states if name == "Putrajaya")
    features.append({"type": "Feature", "id": len(features) + 1, "properties": {"name": "Putrajaya", "state": "Putrajaya", "code": codes["putrajaya"]}, "geometry": rounded(putrajaya.simplify(0.002), 3)})
    write("districts.geojson", {"type": "FeatureCollection", "features": features})


def floods():
    import duckdb

    db = duckdb.connect()
    db.sql("install spatial; load spatial;")
    # The geometry is WKB. A report that only names a whole district or state says nothing about a place.
    rows = db.execute(
        f"select geometry, string_agg(distinct start_date[:10], ',' order by start_date[:10]) from '{SOURCE}/flood*.parquet' "
        f"where area_km2 < {MAX_FLOOD_KM2} and st_intersects(st_geomfromwkb(geometry), st_makeenvelope(?, ?, ?, ?)) group by geometry",
        REGION,
    ).fetchall()
    features = []
    for area, dates in rows:
        geometry = shapely.make_valid(wkb.loads(bytes(area)))
        if geometry.geom_type in ("Polygon", "MultiPolygon"):
            features.append((geometry.area, geometry.simplify(0.0003), dates))
    # Large places first, so small ones stay on top.
    features.sort(key=lambda item: -item[0])
    write("floods.geojson", {"type": "FeatureCollection", "features": [
        {"type": "Feature", "id": i, "properties": {"dates": dates}, "geometry": rounded(geometry, 4)}
        for i, (_, geometry, dates) in enumerate(features, start=1)
    ]})
    print(len(rows), "areas,", len(features), "kept")


def buildings():
    """Outlines as whole numbers (1e-6 degrees from the corner), each point relative to the one before."""
    west, south, east, north = SITE
    outlines = []
    with open(SOURCE / "buildings.csv", newline="") as file:
        for row in csv.DictReader(file):
            lat, lng = float(row["latitude"]), float(row["longitude"])
            if not (west < lng < east and south < lat < north) or float(row["confidence"]) < MIN_CONFIDENCE:
                continue
            geometry = wkt.loads(row["geometry"]).simplify(0.000005)
            for polygon in getattr(geometry, "geoms", [geometry]):
                x = y = 0
                numbers = []
                for lng_, lat_ in list(polygon.exterior.coords)[:-1]:
                    nx, ny = round((lng_ - west) * 1e6), round((lat_ - south) * 1e6)
                    numbers += [nx - x, ny - y]
                    x, y = nx, ny
                outlines.append(numbers)
    write("buildings.json", {"origin": [west, south], "bounds": SITE, "outlines": outlines})
    print(len(outlines), "buildings")


def weather():
    """Sample forecast: one string per district, seven days of 'summary morning afternoon night' codes, then temperatures."""
    codes = {"Tiada Hujan": "n", "Berangin": "w", "Hujan di beberapa tempat": "r", "Hujan di kebanyakan tempat": "R", "Hujan menyeluruh": "R", "Ribut petir di beberapa tempat": "t", "Ribut petir di kebanyakan tempat": "T"}
    found = {}
    for row in sorted(forecast_rows(), key=lambda row: row["date"]):
        day = "".join(codes.get(row[part], "n") for part in ("summary_forecast", "morning_forecast", "afternoon_forecast", "night_forecast"))
        found.setdefault(row["location"]["location_id"], []).append(f"{day}{row['min_temp']}{row['max_temp']}")
    path = ROOT / "src/features/mapInfo/sampleForecast.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({code: " ".join(days[:7]) for code, days in found.items()}, separators=(",", ":")) + "\n")
    print(f"sampleForecast.json: {path.stat().st_size / 1024:.0f} KB")


for step in (districts, floods, buildings, weather):
    if step.__name__ in STEPS:
        step()
