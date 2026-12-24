# Alcofra Rally

The mountain road from Alcofra to Varzielas in Portugal, drawn from open map data: 9.5 km, from 455 to 813 m up. For now it is a demo that travels the road from end to end while you look around. There is no car yet.

![Rock cutting at 8.2 km](docs/road.jpg)

```sh
mise run dev     # install if needed, then start the demo on a local server
mise run test    # road geometry tests and type checks
mise run build   # build the static site in dist/
mise run bake    # rebuild public/data from the open data (needs uv, downloads about 300 MB once)
```

Drag to look around. Space drives and pauses, the left and right arrow keys move along the road, and the long slider jumps anywhere.

## How close it is

| | |
|---|---|
| Length | 9,542 m, the same as OpenStreetMap to the metre |
| Sideways | 0.1 m on average from the tarmac in the aerial photo, 0.9 m at most. Trees hide the tarmac along about a fifth of the road, and there it is a guess between the parts that show. |
| Height | about 4 m off on average, and 11 m at worst for 95% of places |

Height is the weak spot. The open 30 m heights include tree tops, so they are pulled towards the official 25 m contours. The 4 m comes from testing that on contours left out of it. Hills and long slopes are right, but short dips, crests and the tilt of the tarmac in bends are missing. Portugal's laser survey (50 cm) covers the whole road and would fix this, but downloading it needs a free account at the [DGT data centre](https://cdd.dgterritorio.gov.pt).

Walls, barriers, signs, cuttings and road markings are placed by eye from [notes](docs/road-notes.md) taken every 200 m. Trees stand where the land cover map and the aerial photo show woods, not one by one. Building outlines come from the photo. The ones by the road in the villages have the walls and number of floors seen from the road. The height and windows of the rest are made up. Side roads follow OpenStreetMap for up to 800 m and are only there to look at.

## Data

- Road network and buildings: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. The files in `public/data` that derive from it are under the same licence.
- Aerial photo 2025, land cover 2025 and 1:50,000 contours: [Direção-Geral do Território](https://www.dgterritorio.gov.pt/dados-abertos), CC BY 4.0, adapted.
- Heights: Copernicus DEM GLO-30. Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under Copernicus by the European Union and ESA; all rights reserved.

Street View was only looked at. Nothing in the project is copied or measured from it.

## Code

- `tools/` turns the open data into `public/data`. `all.py` lists the steps in order.
- `src/road.ts` is the line of the road: position, direction and width at any distance.
- `src/world/` builds the scene. `roadside.ts` holds everything placed by eye.
- `src/render/` draws it: flat colours, ink outlines and shadows.
