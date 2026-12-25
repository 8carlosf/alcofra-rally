"""Downloads the open data into .cache, politely: one request at a time, and only what is missing."""

import json, os, subprocess, time, numpy as np

AREA = json.load(open("tools/area.json"))
# The box round all roads, in degrees, and a margin for the houses, woods and hills beside them.
W, E, S, N = (AREA["box"][k] for k in ("west", "east", "south", "north"))
BOX = "%.4f,%.4f,%.4f,%.4f" % (W - 0.012, S - 0.009, E + 0.012, N + 0.009)
DGT = "https://ogcapi.dgterritorio.gov.pt/collections/"


def get(name, *args):
    f = ".cache/" + name
    if os.path.exists(f):
        return
    os.makedirs(os.path.dirname(f), exist_ok=True)
    for wait in (60, 600, 1800, 1800, 1800, 3600):
        if subprocess.run(["curl", "-sfg", "-A", "road-bake/1.0 (curl)", "-m", "300", "-o", f + ".part", *args]).returncode == 0:
            os.rename(f + ".part", f)
            time.sleep(8)
            return
        print("asked to wait", name, wait, "s", flush=True)  # both servers refuse those who ask too often
        time.sleep(wait)
    raise SystemExit("could not download " + name)


def basics():
    w, s, e, n = BOX.split(",")
    B = f"({s},{w},{n},{e});"
    parts = ['way["highway"]', 'way["building"]', 'way["power"]', 'way["waterway"~"^(river|stream)$"]', 'way["natural"="water"]', 'node["place"]', 'node["highway"="bus_stop"]', 'node["historic"="wayside_cross"]']
    osm = "https://overpass-api.de/api/interpreter"
    get("area/osm.json", "--data-urlencode", "data=[out:json][timeout:60];(" + "".join(p + B for p in parts) + ");out body geom;", osm)
    get("wind.json", "--data-urlencode", 'data=[out:json][timeout:60];node["generator:source"="wind"](40.50,-8.32,40.72,-8.02);out body;', osm)
    bare_ground()
    # Outlines of buildings that Microsoft found in satellite pictures, for the part of the world with Alcofra in it.
    get("buildings.csv.gz", "https://minedbuildings.z5.web.core.windows.net/global-buildings/2026-02-03/global-buildings.geojsonl/RegionName=Portugal/quadkey=033110100/part-00168-4feead82-d499-422b-94cb-c036c212127a.c000.csv.gz")
    pages("contours", "altimetria_curvas_nivel")
    pages("spots", "altimetria_pontos")
    pages("cover", "cos2025v1")


def bare_ground():
    """Cuts the hills all round out of one file for the whole world."""
    if os.path.exists(".cache/gedtm.tif"):
        return
    import rasterio
    from rasterio.windows import from_bounds

    with rasterio.open("/vsicurl/https://s3.opengeohub.org/global/dtm/v1.2/gedtm_rf_m_30m_s_20060101_20151231_go_epsg.4326.3855_v1.2.tif") as d:
        w = from_bounds(-8.42, 40.45, -7.96, 40.80, d.transform).round_offsets().round_lengths()
        with rasterio.open(".cache/gedtm.tif", "w", driver="GTiff", width=w.width, height=w.height, count=1, dtype="float32", crs=d.crs, transform=d.window_transform(w), compress="deflate") as o:
            o.write(d.read(1, window=w), 1)


def pages(name, collection):
    """The server gives at most 100 at a time."""
    n = 0
    while True:
        get(f"area/{name}_{n}.json", DGT + f"{collection}/items?f=json&bbox={BOX}&limit=100&offset={n}")
        n += 100
        if n >= json.load(open(f".cache/area/{name}_{n - 100}.json"))["numberMatched"]:
            break


def photos(lines):
    from pyproj import Transformer

    P = np.vstack([l[::5] for l in lines])
    W = Transformer.from_crs(3763, 4326, always_xy=True)
    # 300 m squares of the 2025 aerial photo that touch a road.
    for i, j in sorted({(int((x + a) // 300), int((y + b) // 300)) for x, y in P for a in (-25, 25) for b in (-25, 25)}):
        a = W.transform(i * 300 - 3, j * 300 - 3)
        b = W.transform(i * 300 + 303, j * 300 + 303)
        get(
            f"photos/{i}_{j}.png",
            DGT + "ortos2025-rgb/map?f=png&width=1300&height=1300&crs=http://www.opengis.net/def/crs/EPSG/0/3857&bbox=%f,%f,%f,%f" % (*a, *b),
        )
