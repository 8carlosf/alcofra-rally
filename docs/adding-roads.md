# Adding roads to the map

How the map was made, what went wrong on the way, and how to add more of it. The [README](../README.md) says how close the result is.

## The idea

1. **Open data gives the shape.** Lines of the roads, heights, land cover, houses and rivers are computed. Run it again and you get the same map.
2. **Eyes give the character.** Street View and the aerial photo tell what a computer does not see: walls, hedges, poles, paint, how many floors a house has. This is written down as short notes, never copied or measured.
3. **Then compare.** Look at the game and the real place side by side, find the biggest difference, fix its cause, look again. Most of the quality came from this step, not from the first two.

Fix causes, not places. One wall in the wrong spot was a rule that made all walls three times too long. Write an exception for one place only when it is a landmark.

## Where each thing comes from

| What | Source | How far to trust it |
| --- | --- | --- |
| Which roads, how they join | OpenStreetMap | Good. Bends have few points, so sharp corners need rounding |
| Exact line and width of the road | Aerial photo 2025, 25 cm (DGT) | Good in the open. Under trees and between houses the map line is used instead |
| Height | Contours and spot heights 1:50,000 (DGT), and between them the bare ground of GEDTM30, 30 m | The weak spot: 2 to 4 m off. `tools/hills.py` joins them; run by itself it measures how far off they are |
| Woods, fields, villages | Land cover 2025 (DGT) | Good for areas, not for single trees |
| Houses | Colour of the roofs in the photo, then OpenStreetMap, then Microsoft's outlines, then `tools/seen_houses.py` | Good. Compared with the photo in 8 villages |
| Motorway | OpenStreetMap line and lanes, `tools/motorway.py` | Line good, height worked out from the roads that cross it |
| Walls, hedges, poles, paint, floors, trees or field | Notes from Street View, at most 200 m apart | Right at the note, a guess between notes |
| Rivers | OpenStreetMap lines, and outlines where there are any | Real width only with an outline |
| Landmarks | Outline from OpenStreetMap or the photo, model drawn by hand | Place good, heights by eye |

Licences matter. Only open data goes into the files, with the credits in the README and the menu. Google Maps and Street View are for looking: do not trace, measure, save or bulk download them. The satellite picture to compare with is the DGT photo, which is open.

## Adding a road, step by step

1. **Pick it.** Open the route in Google Maps and note the start, finish and road numbers. Check that Street View covers it, or there is nothing to write notes from.
2. **Add it to `tools/area.json`.** A road has an `id`, `length`, `kind` (`secondary`, `tertiary` or a lane) and the `nodes` it follows in OpenStreetMap, in order. Two roads that meet must share a node. Widen `box` if the road leaves it.
3. **For a track**, add an entry to `tracks`, with `parts`: road, first node, last node. Keep the map link with it.
4. **Write the notes** in `tools/survey.txt`, as below.
5. **Run `mise run bake`.** It downloads what is missing and rebuilds `public/data`. The first download of a new area is slow, because the servers ask you to wait. The rest takes some minutes.
6. **Read what it prints.** For each road, `seen` is how much of it the photo showed, and `off the map` how far it moved from OpenStreetMap. Look at any road that moved more than about 5 m. The table at the end compares lines and heights with their sources.
7. **Compare and fix**, as below. Then run `mise run test`.

The steps in order are `get`, `survey`, `roads`, `cover`, `houses`, `bake` and `measure`. `tools/all.py` runs them. After a change to the notes only, `houses`, `bake` and `measure` are enough.

### When the area grows

These are fixed for today's area, so check them first:

- `tools/get.py`: the piece that is cut out of the world's heights, the file of Microsoft's buildings (one map square) and the box for wind turbines are written out.
- `tools/hills.py`: `OFF`, how far the 30 m heights are out of place. It was found by comparing with the contours here.
- `tools/bake.py`: `PLACES`, the names shown on the map.
- `tools/cover.py`: the size of the land cover grid.
- `.cache/area` keeps the old box. Move it away after changing `box`, or the new part stays empty.
- Road `r00` sets the middle of the map. Do not change it, or all hand-placed things move.
- A track loads the squares within 300 m of its route, and the car goes back to the road at 250 m. Driving freely loads every square at once, so much more map needs loading around the car instead.
- `public/data` is about 50 MB now, 15 MB to download, and grows with the area. `tools/pack.py` packs it and `src/world/pack.ts` unpacks it, so change them together.

## Writing notes

Stop at most 200 m apart, and also wherever something changes. At each stop look ahead, back and to both sides. The letters are explained at the top of `tools/survey.txt`:

```
r07 1148 gem | T p | W1.4 V
```

Road r07 at 1148 m: grey tarmac with edge and middle lines. On the left trees and poles, on the right a 1.4 m granite wall with vines.

- **Left and right** are as seen when driving from the start of the road.
- **Heights** are judged by things of known size: a door is 2 m, a car 1.5 m, a floor 2.8 m. Seen from a bank below the wall, everything looks taller than it is.
- **Wall or bank?** A low wall on top of a bank is not a tall wall. Write both: `B1.5 W.8`. The first road had a 2.2 m wall that was a grass bank with a hedge.
- **What grows there.** Write `T`, `b` or `F` on both sides: trees, bushes or open field. Up to 14 m from the road this decides over the photo. For the first road it is `OPEN_SIDES` in `tools/bake.py`.
- **Bridges.** A stream under the road has no wall unless `RAILS` in `tools/bake.py` gives it one. Look at each, most small ones have nothing.
- **How far it goes.** Walls, hedges and vines end 25 m from a note, unless the next note has one too. If a wall is longer, add a note at its end. Banks, poles, barriers and paint hold until halfway to the next note.
- **Shadow is not height**, and pictures of different years can differ. Use the newest.

## What to look for

Go through this list for every new part, first from above and then from the driver's seat.

**From above**, next to the photo at the same scale, one village at a time:

- Houses missing, cut in pieces, or merged into one big block.
- Houses where there is a ploughed field: red earth looks like a roof. Pools, yards and tree shadows can pass for one too: about 50 of 540 near the roads did. List them in `GONE` in `tools/seen_houses.py`.
- The shape of the village: yards, gardens and side lanes, not only houses.
- Rivers, bridges, cemeteries, football fields and big halls.

**At every junction:**

- Holes where you see under the road, and strips of earth on the tarmac.
- Walls, hedges, barriers or poles that cross the mouth of the other road.
- Invisible walls: drive through each way.
- Both roads at the same height where they meet.

**From the driver's seat:**

- Anything that floats or is half buried: trees, vines, hedges, cars, houses on slopes.
- Posts or trees on the road.
- Rows where everything has the same height. Real ones never do.
- Plants in the water or in front of a bridge.
- Tall blank house bases on the low side of a slope.
- Bare earth where there is really grass, ferns or bushes, most of all on banks.
- Rivers that run uphill, or hang above their bed.

**Landmarks**: search the map for churches, chapels, towers, manors, bridges, cemeteries, viewpoints and old stones. Get the place and size from the outline, look at the front from several sides, and note which way it faces. Outlines go in `tools/marks.py`, models in `src/world/marks.ts`. Write down what was guessed.

## Mistakes to avoid

- **Set things on the ground that is drawn**, not on the height of the road or of the source data. The game draws the ground in triangles, and `groundHeight` in `src/world/ground.ts` gives that height. All floating things so far came from using another height.
- **Use one test for "is this on a road"**: `covered` in `src/world/where.ts`. Everything beside a road goes through it, because what is beside one road can be on another.
- **One order for who gives way.** The more important road keeps its line and height, and the others come to it.
- **Streams come to the level of the river**, not the other way round, and water only runs down. Let them fall as steeply as the hill: a limit of 15% once cut canyons 100 m deep into the mountain.
- **Watch the borders of the 1 km squares.** A plant moved a little over the border stands on ground its square does not know.
- **A note is a point, not a stretch.** Spreading one note over 150 m is how walls appeared that do not exist.
- **Ask the servers slowly**, one request at a time. On an answer of 429, wait. `tools/get.py` does this.
- **Data and code change together.** The game reads the files as they are, so do not leave a new bake with old code.

## Checking

- `mise run test` checks, among others, that roads meet, that plants stand in the ground and not in rivers, that rivers run down and that nothing solid stands on a road. When you fix a new kind of mistake, add a test that finds it everywhere.
- `python tools/measure.py`, the last step of the bake, compares with the sources. Copy its numbers to the README.
- Sample at random too. Take 10 to 20 spots of one kind, such as walls, and compare each with the real place at that spot and 60 m further on. Write down how many were right.
- Say what was not checked, in the README.

## What would help most

1. **Heights.** Portugal's laser survey (50 cm) covers this area and is free, but needs an account at the [DGT data centre](https://cdd.dgterritorio.gov.pt). It would fix heights, banks, tilt in bends and tree heights at once, so do this before adding much more map.
2. **More notes in the villages** that only the open roads pass. Beside the tracks they are about 50 m apart: with 200 m, 13 of 21 places looked at had a wall missing, too many or on the wrong side.
3. **Real heights of houses**, from the laser survey.
