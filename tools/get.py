"""Downloads the open data into .cache, politely: one request at a time, and only what is missing."""

import json, os, subprocess, time, numpy as np

BOX = "-8.225,40.588,-8.160,40.655"
DGT = "https://ogcapi.dgterritorio.gov.pt/collections/"


def get(name, *args):
    f = ".cache/" + name
    if os.path.exists(f):
        return
    os.makedirs(os.path.dirname(f), exist_ok=True)
    for t in range(4):
        if subprocess.run(["curl", "-sfg", "-m", "300", "-o", f + ".part", *args]).returncode == 0:
            os.rename(f + ".part", f)
            time.sleep(1)
            return
        print("retry", name, flush=True)
        time.sleep(6)
    raise SystemExit("could not download " + name)


def basics():
    B = "(40.585,-8.235,40.66,-8.155);"
    parts = ['way["%s"]' % k for k in ("highway", "building", "landuse", "natural", "waterway", "barrier", "power", "bridge")] + [
        'node["%s"]' % k for k in ("highway", "power", "place")
    ]
    osm = "https://overpass-api.de/api/interpreter"
    get("osm.json", "--data-urlencode", "data=[out:json][timeout:90];(" + "".join(p + B for p in parts) + ");out body geom;", osm)
    get("wind.json", "--data-urlencode", 'data=[out:json][timeout:60];node["generator:source"="wind"](40.50,-8.32,40.72,-8.02);out body;', osm)
    get("glo30.tif", "https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N40_00_W009_00_DEM/Copernicus_DSM_COG_10_N40_00_W009_00_DEM.tif")
    get("altimetria_curvas_nivel.json", DGT + "altimetria_curvas_nivel/items?f=json&bbox=" + BOX + "&limit=5000")
    n = 0
    while True:
        get(f"cos_{n}.json", DGT + f"cos2025v1/items?f=json&bbox={BOX}&limit=100&offset={n}")
        n += 100
        if n >= json.load(open(f".cache/cos_{n - 100}.json"))["numberMatched"]:
            break


def photos():
    from pyproj import Transformer

    C = np.load(".cache/line0.npy")
    W = Transformer.from_crs(3763, 4326, always_xy=True)
    # 300 m squares of the 2025 aerial photo that touch the road.
    for i, j in sorted({(int((x + a) // 300), int((y + b) // 300)) for x, y in C[::5] for a in (-25, 25) for b in (-25, 25)}):
        a = W.transform(i * 300 - 3, j * 300 - 3)
        b = W.transform(i * 300 + 303, j * 300 + 303)
        get(
            f"photos/{i}_{j}.png",
            DGT + "ortos2025-rgb/map?f=png&width=1300&height=1300&crs=http://www.opengis.net/def/crs/EPSG/0/3857&bbox=%f,%f,%f,%f" % (*a, *b),
        )
