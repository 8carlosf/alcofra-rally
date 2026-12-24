# The cars

Both are drawn in code: `src/car/body.ts` has the parts they share, `starlet.ts` and `mazda.ts` the shape of each. Photos were only looked at: none is copied, traced or shipped. The number plates are made up from the model names. Never use a real one.

## Toyota Starlet KP61, 3-door

Grey, with square black mirrors on the front wings, bronze six-spoke wheels and a small roof spoiler. It has the last of the three fronts, after photos of the real car.

| | mm | Source |
|---|---|---|
| Length | 3,725 | the 1300S with large bumpers, at [JAF Mate](https://jafmate.jp/car/oldcardrive_20230628_2.html). Toyota gives [3,680](https://www.toyota-global.com/company/history_of_toyota/75years/vehicle_lineage/car/id60006941/index.html) for the 3-door Standard and Deluxe. No length was found for the last front |
| Width | 1,525, taken to be without the mirrors | both |
| Height | 1,370 | JAF Mate. Toyota gives 1,380 |
| Wheelbase | 2,300 | Toyota |
| Track | 1,290 front, 1,275 rear | a [specification site](https://spec.greeco-channel.com/en/starlet-17_m/), seen only in search results, so less certain |
| Wheels | 562 across | the 145SR13 tyres it came with. The real car's are wider, so the width is 165 by eye |

How the front changed ([Toyota UK](https://mag.toyota.co.uk/history-of-the-toyota-starlet/), [Curbside Classic](https://curbsideclassic.com/blog/cc-capsule/curbside-classic-1978-toyota-starlet-whats-in-a-face)):

- 1978 to 1980: round lamps in dark surrounds, the bonnet dipping between them to a wide black grille.
- From 1980: rectangular lamps level with the grille.
- From 1983: a sloping nose. The photos show clear corner lamps beside the headlamps.

## Mazda 808 coupé

Gold, after photos of the real car, whose badge says 808. The RX-3 is the same body with a rotary engine.

| | mm | Source |
|---|---|---|
| Length, width, height | 4,075, 1,595, 1,355 | the Super Deluxe at [Autotrader Australia](https://www.autotrader.com.au/mazda/808/dimensions/1975), seen only in search results. The site does not say it is the coupé |
| Wheelbase | 2,310 | [CarsGuide](https://www.carsguide.com.au/mazda/808/car-dimensions/1975) |
| Track | 1,300 front, 1,290 rear | no source found, a guess |
| Wheels | 583 across | 175/65 R14, read from the tyre in a photo |

Everything else on both cars (glass, doors, overhangs, lamps) is judged by eye. The rear of the Starlet follows photos of other KP61s.

## Driving

`drive.ts` moves the car, `car.ts` shows it: the body leans on springs while the wheels stay down, the wheels roll and steer, the lamps light, and smoke comes out of the exhaust and off sliding tyres. `marks.ts` draws the black lines they leave.

The aim is real behaviour that is easy to live with. Weight, power, gears, weight transfer, air drag, spinning wheels and a tyre that lets go slowly are modelled. On top of that the car turns its front wheels into a slide by itself and resists spinning round.

- The handbrake with some steering starts a slide. Too much speed or gas in a bend does too.
- Full gas from standing still spins the Starlet's wheels through first gear and into second. The Mazda is heavier and weaker, and grips.
- Steering gently with some gas holds the road.

| | Starlet | Mazda |
|---|---|---|
| Weight without driver | 700 kg, Toyota | 850 kg, a [listing](https://www.autotrader.com.au/mazda/808/dimensions/1977) for the Super Deluxe |
| Power as sold | 72 PS, Toyota | 44 kW, an Australian listing for the 1.3 |
| 0 to 100 km/h in the model | about 7.7 s | about 10.8 s |
| Top speed in the model | 177 km/h | 165 km/h |

Both engines get 1.4 times their real power (`TUNED`), because the real ones would crawl up these hills. One listing gives 12.9 s for a 1.3 Starlet of 1983. The gears and the balance of both cars are guesses.

Not there yet: jumping over crests, damage, and cars other than these two.

## On the road

`src/world/land.ts` tells the car what is under each wheel and what stands in the way. `ride.ts` puts the car, the camera behind it and the end of the road together.

- **Height.** Each wheel takes its own height from the road, the verge or the ground, and the car pitches and leans to match. Hills pull it down them. The car would also follow the tilt of the tarmac in bends, but the baked road has none: it is flat from side to side everywhere.
- **Off the tarmac** 40% of the grip is gone, a tenth of the weight drags, and there are bumps of up to 2 cm. Verge, dirt and grass all feel the same.
- **Solid things** are walls, barriers, houses and tree trunks. The car is a row of four circles that slides along them. Poles, signs, hedges, vines and boulders do not stop it.
- **How far it can go.** An unseen limit runs at most 8 m from the tarmac. It comes closer at steep banks, and to 1.5 m at the mouth of a side road.
- **The end.** The car brakes by itself and stops just short of it.

`pilot.ts` drives the whole road by itself in the tests.

What to tune:

| Number | Where | What it does |
|---|---|---|
| `GRIP` 1.1 | `drive.ts` | grip on tarmac |
| `STEADY` 0.99 | `drive.ts` | grip of the rear against the front: lower slides sooner |
| `CATCH` 0.8, `CALM` 1.5 | `drive.ts` | how much the car helps to hold a slide and to end it |
| `TUNED` 1.4 | `drive.ts` | power against the real engine |
| `LOOSE` 0.4, `SOFT` 0.1 | `drive.ts` | grip lost and drag off the tarmac |
| `BOUNCE` 0.2, `SCRAPE` 0.25 | `drive.ts` | how a wall throws the car back and slows it |
| `BUMP` 0.02, `FIELD` 8 | `land.ts` | height of the bumps, and how far off the tarmac the car can go |
| `CAMERAS`, `SWING` | `ride.ts` | the two cameras, and how late they swing round. The ` key switches between them |
| `BACK` 0.5, `FASTER` 0.12 | `ride.ts` | how quickly the camera goes back after looking round, at a standstill and for each m/s |

## Sound

All of it is made in code: nothing is a recording. `note.ts` builds the engine from how it works, and `sound.ts` mixes that with tyres, gravel, wind and knocks.

| | Starlet, 4K | Mazda, TC |
|---|---|---|
| Engine | 1,290 cc, 75 x 73 mm, [pushrods](https://en.wikipedia.org/wiki/Toyota_K_engine), all pipes on one side | 1,272 cc, 73 x 76 mm, [one camshaft in the head](https://en.wikipedia.org/wiki/Mazda_C_engine) |
| Most power as sold | 5,600 rpm, the same page | [6,000 rpm](https://en.wikipedia.org/wiki/Mazda_Grand_Familia) in Japan |
| Firing order | [1-3-4-2](https://rollaclub.com/board/topic/334-1978-81-13l-corolla), a forum | [1-3-4-2](https://bestautosplus.blogspot.com/2009/08/specday-tuesday.html), a blog, for a 1300 Familia |
| Idle | 750 rpm, the same forum. The model idles at 860 | no source found |

From this follow the pitch (a four fires twice a turn), an even beat, the ticking of the Starlet's pushrods and a quieter, slightly deeper Mazda. How long the pipes are, how loud each part is and where the red starts on the rev counter (6,000) are guesses. The sound was not compared with a real car.

## Looking at them

`mise run dev`, then open `/car.html` or `/car.html?car=mazda` at the address it shows. Arrow keys drive, space is the handbrake, L the lights. Drag to turn, scroll to come closer. The ground there is flat and all tarmac. The page is not part of the build.
