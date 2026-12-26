# Alcofra Rally

The mountain roads round Alcofra in Portugal, drawn from open map data. There are four tracks of 8.5 to 10.7 km, and open roads: all 61 km of them, without a start or a finish. Pick one of nine cars, from small ones of the seventies to a Ferrari F40, and drive it. It is a demo: no timer, no opponents and no damage.

![The El Camino at dusk among the trees and rocks, 8.3 km into the first track](docs/road.jpg)

```sh
mise run dev     # install if needed, then start the game on a local server
mise run test    # tests of the road, the driving and the sound, and type checks
mise run build   # build the static site in dist/
mise run bake    # rebuild public/data from the open data (needs uv, downloads about 300 MB once)
```

Press `?` at any time for the controls. In the menu the left and right arrows pick the car, up and down pick the track, and Enter starts.

| Key | Gamepad | Driving |
|---|---|---|
| Arrows | right and left trigger, left stick | gas, brake (and reverse), steer |
| Space | A | handbrake; standing still, add gas to spin the wheels in place, then let go for a burnout |
| E, Q | RB, LB | force a gear up or down; the car still changes gear by itself |
| C | X | clutch: the engine revs freely, and pulls harder for a moment when you let go |
| L | D-pad up | lights; at dusk and night they start switched on |
| Right click and drag | right stick | look round; the camera goes back by itself, sooner the faster you drive |
| R | Y | back on the road, or from the start again once you reach the end; on a track this happens by itself more than 250 m away from it |
| M | | sound on or off |
| F | | full screen on or off, in the menu as well |
| Esc | Start | menu, where the drive waits for you |

The menu also sets the time of day: day, dusk or night, with T or the Y button to go to the next.

In the menu the D-pad picks the car and the track, and A starts. The pad must be one the browser knows as a standard gamepad, as Xbox and PlayStation ones are. Browsers do not count its buttons as a click, so a drive started with it may stay silent until you press a key or click once.

The ` key opens a hidden menu for trying things out. It switches between three cameras and four ways of driving, and has sliders for the handling, each kind of sound, and the camera. They stay as you leave them until you press Reset. On the open roads you can jump to a place by its name, or by clicking on a map. On a track a slider jumps to any place along the road, with the car while driving.

**Watch the road** in the hidden menu travels the track that is picked without a car. Drag to look around. Space plays and pauses, the left and right arrow keys move along the road, and the long slider jumps anywhere.

## How close it is

| | |
|---|---|
| Length | 9,542 m, the same as OpenStreetMap to the metre |
| Sideways | 0.1 m on average from the tarmac in the aerial photo, 0.9 m at most. Trees hide the tarmac along about a fifth of the road, and there it is a guess between the parts that show. |
| Sideways, all roads | 1.0 m on average from OpenStreetMap, 2.8 m at most for 95% of places. The photo decides where the two differ. |
| Height, all roads | 2.1 m off on average, and 4.9 m at most for 95% of places, against the 25 m contours |

Height is the weak spot. It starts from an open 30 m model of the bare ground, which is bent to the official 25 m contours and spot heights. The heights use those same contours, so the 2.1 m is on the kind side: with a fifth of them left out, the hills there were 3.3 m off, and hilltops 4 to 5 m. Hills and long slopes are right, but short dips, crests and the tilt of the tarmac in bends are missing. Portugal's laser survey (50 cm) covers the whole area and would fix this, but downloading it needs a free account at the [DGT data centre](https://cdd.dgterritorio.gov.pt).

Walls, barriers, signs, cuttings and road markings are placed by eye from notes taken at most 200 m apart, and closer in the villages the tracks pass: [these](docs/road-notes.md) for the first road, `tools/survey.txt` for the others. A wall, hedge or row of vines ends 25 m from its note unless the next note has one too, so some long walls are cut short. In a last check of 12 places picked at random, 8 looked right and 4 had one thing wrong: a wall or rail missing, a rail too many, or a bank too high. Trees stand where the land cover map and the aerial photo show woods, not one by one, and near the road the notes say whether it is trees, bushes or open field. Houses are found by the colour of their roofs in the photo, with the rest from OpenStreetMap and from outlines that Microsoft found in satellite pictures. A few of those may be sheds that are gone, or are drawn a metre or two off. On a slope a house has a lower storey that opens downhill. The ones by the road in the villages have the walls and number of floors seen from the road. The height, windows, balconies and stairs of the rest are made up. Paved yards and fields near the roads are coloured from the photo.

The towers of Alcofra and Cambra, the churches, the chapels, the manor chapel in Cambra, the three cemeteries, the dolmen Anta da Arca, a bandstand and a sports court have models of their own in `src/world/marks.ts`, and `tools/marks.py` says where they stand. Their heights are judged by eye, and so are the fronts of the São Martinho, Bom Sucesso and Carvalhal churches and the side the door of the Cambra tower is on. Rivers and streams follow OpenStreetMap. They get their real width only where it has an outline of the water, as at the river beaches.

Lanes and tracks without notes follow OpenStreetMap for up to 800 m. You can drive into them, but they have no walls or signs. The A25 motorway is there to look at, where the Cambra track goes over it and the Carvalhal track under it. How high it runs there is worked out from the roads and hills, not measured.

## Where the roads are

`tools/area.json` lists every road with its OpenStreetMap points, and the four tracks as ways through them, with the map links they came from. `tools/survey.txt` says what each road looks like, from Street View at most 200 m apart. To add a track, add its parts there and run the bake. [How to add roads](docs/adding-roads.md) tells the whole way of working and what to look for. The game loads the map in squares of 1 km, only those within 300 m of the track: about 6 MB to download, or 14 MB for the open roads.

## Data

- Road network, buildings and bus stops: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. The files in `public/data` that derive from it are under the same licence.
- More buildings: [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), ODbL.
- Aerial photo 2025, land cover 2025, and 1:50,000 contours and spot heights: [Direção-Geral do Território](https://www.dgterritorio.gov.pt/dados-abertos), CC BY 4.0, adapted.
- Heights: [GEDTM30](https://github.com/openlandmap/GEDTM30) by OpenLandMap, CC BY 4.0, adapted. It is made from, among others, the Copernicus DEM GLO-30, produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under Copernicus by the European Union and ESA; all rights reserved.

Street View was only looked at. Nothing in the project is copied or measured from it.

## Code

- `tools/` turns the open data into `public/data`. `all.py` lists the steps in order.
- `src/road.ts` is the line of a road: position, direction and width at any distance.
- `src/world/` builds the scene. `map.ts` reads the squares of the map, `pack.ts` undoes the packing of `tools/pack.py`, and `roadside.ts` holds what is placed by eye along the first road.
- `src/world/land.ts` is the road as the car feels it: height, grip, and what stands in the way.
- `src/car/` is the cars, how they drive and how they sound, see [notes](docs/car-notes.md).
- `src/App.svelte` joins it all, with `Menu.svelte`, `Track.svelte` (the map) and `Dash.svelte`.
- `src/backdrop.ts` draws the still picture behind the menu, from a small piece of the picked track.
- `src/pad.ts` reads a gamepad.
- `src/render/` draws it: flat colours, ink outlines and shadows. It is meant to run at 60 to 120 frames a second on a recent laptop at full resolution, which only drops below 60. Ground and plants are picked anew for every pass, `horizon.ts` leaves out what hills hide, and trees lose detail a little at a time, at the distances of `CHANGES` in `shaders.ts`.
