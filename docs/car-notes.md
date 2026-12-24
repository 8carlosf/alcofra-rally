# The cars

All are drawn in code: `src/car/body.ts` has the parts they share, `starlet.ts`, `mazda.ts`, `elcamino.ts` and `alpine.ts` the shape of each. The A110 is too round for the flat sides of `body.ts`: `shell.ts` pulls a smooth skin over a net of points, and cuts its doors, glass and lamps out of that skin. Photos were only looked at: none is copied, traced or shipped. The number plates are made up from the names of the models and engines. Never use a real one.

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

## Chevrolet El Camino, 1986

Silver over dark grey, after photos of the real car: a cowl hood, four square lamps, an open bed with a dark liner, tail lamps in the bumper, two exhausts and five-spoke 17-inch wheels. The engine is a GM ZZ4, a new V8 sold in a crate.

| | mm | Source |
|---|---|---|
| Length, width, height | 5,121, 1,826, 1,407 | [ConceptCarz](http://www.conceptcarz.com/vehicle/default.aspx?o=1&carID=12103&i=2) for 1986, and [motor-car.net](https://www.motor-car.net/chevrolet/item/10976-el-camino-5th-gen-1978-87) for 1978 to 1987 |
| Wheelbase | 2,974 | both |
| Track | 1,486 front, 1,468 rear | both, for the wheels it came with |
| Wheels | 652 across, 245 wide | 245/45 R17, a guess. Only the 17 inches are known. The 205/75 R14 it came with are 663 across |

## Alpine A110, 2017

Blue, after photos of the car from the front, the side and the back: round lamps beside slanting ones, a hollow along the door, a rear window that wraps round, slots over the engine, one exhaust in the middle and silver wheels with five pairs of spokes. The name stands across the nose and under the lip of the tail, and the tail lamps are two crossed bars. Its body leans and dives 30% as much as those of the old cars (`lean` in `ALPINE`), a guess for a low, stiff car.

| | mm | Source |
|---|---|---|
| Length, width, height | 4,180, 1,798, 1,252 | [Top Gear](https://www.topgear.com/car-reviews/alpine/a110/18l-turbo-2dr-dct/spec) and others, seen in search results |
| Wheelbase | 2,420 | [Goo-net](https://www.goo-net-exchange.com/catalog/ALPINE__A110/10126030/) |
| Track | 1,555 front, 1,550 rear | Goo-net for the [GTS](https://www.goo-net-exchange.com/catalog/ALPINE__A110/10157672/), seen in search results. It gives 1,570 and 1,565 for others |
| Wheels | 646 across, 220 wide | 235/40 R18 at the back, Goo-net. The front ones are 205/40 and a little smaller, but the model has one size, with a width in between |

Everything else on the cars (glass, doors, overhangs, lamps) is judged by eye. The rear of the Starlet follows photos of other KP61s.

## Driving

`drive.ts` moves the car, `car.ts` shows it: the body leans on springs while the wheels stay down, the wheels roll and steer, the lamps light, and smoke comes out of the exhaust and off sliding tyres. `marks.ts` draws the black lines they leave.

The aim is real behaviour that is easy to live with. Weight, power, gears, weight transfer, air drag, spinning wheels and a tyre that lets go slowly are modelled. On top of that the car turns its front wheels into a slide by itself and resists spinning round.

- The handbrake with some steering starts a slide. Too much speed or gas in a bend does too.
- Full gas from standing still spins the Starlet's wheels through first gear and into second. The Mazda is heavier and weaker, and grips.
- The El Camino spins its wheels through first gear and most of second. It is heavy at the front, but the gas pushes its tail out.
- The A110 has its engine behind the seats and modern tyres. It slides less than the others under gas, but the handbrake turns it round as easily.
- Steering gently with some gas holds the road.
- Standing still with the handbrake on, gas spins the rear wheels while the front ones hold the car. A real handbrake locks the rear wheels: this is a line lock, for the fun of it. It works when the engine beats the grip of the tyres, so in first gear for all four.
- The clutch lets the engine turn freely. Let go with the engine above the speed of the wheels, it pulls up to 1.8 times as hard until they meet, so even the Mazda spins its wheels.
- The car changes gear by itself, and the driver can force a change. A gear forced up is kept for at least 3 seconds (`KEEP`), or the car would change straight back down. A forced change down that would turn the engine too fast is refused.

| | Starlet | Mazda | El Camino | A110 |
|---|---|---|---|---|
| Weight without driver | 700 kg, Toyota | 850 kg, a [listing](https://www.autotrader.com.au/mazda/808/dimensions/1977) for the Super Deluxe | 1,470 kg, motor-car.net, with the 305 V8 it could be bought with | 1,103 kg, [auto-data](https://www.auto-data.net/en/alpine-a110-2017-1.8-252hp-automatic-32274) |
| Power as sold | 72 PS, Toyota | 44 kW, an Australian listing for the 1.3 | 355 hp (265 kW), [GM](https://www.eecis.udel.edu/~davis/z28/zz4/zz4.pdf) | 252 hp (185 kW), Goo-net |
| 0 to 100 km/h in the model | about 7.7 s | about 11.1 s | about 6 s | about 4.9 s. Alpine says 4.5 |
| Top speed in the model | 177 km/h | 165 km/h | 271 km/h, surely too high | about 236 km/h |

The two small engines get 1.4 times their real power (`tuned`), because the real ones would crawl up these hills. One listing gives 12.9 s for a 1.3 Starlet of 1983. The balance of both and the gears of the Starlet are guesses. The V8 has its real power.

More about the Mazda:

- **Automatic with three speeds.** It is taken to be the JATCO 3N71B, listed for the [808](https://www.wikiwand.com/en/articles/Jatco_3N71_transmission), with 2.458, 1.458 and 1. The 3.9 axle is a guess: no source found.
- **Converter.** It doubles the pull at a standstill, and that fades until the wheels catch up with the engine at about 3,150 rpm. Both numbers are guesses.

More about the El Camino:

- **Torque.** 405 lb-ft (549 Nm) at 3,500 rpm and 355 hp at 5,250, found in search results. GM's sheet confirms the power and "over 400". The curve in the model goes through both points. No more than [5,800 rpm](https://www.manualslib.fr/manual/448800/Chevrolet-Performance-Zz4.html?page=6), so it changes up at 5,500.
- **Gears: a guess.** The 200-4R automatic, 2.74, 1.57, 1 and 0.67, with a 3.73 axle. motor-car.net lists both for these cars, and the [Monte Carlo SS](https://montecarloss.com/SS_FAQ_5.html) of the same years, a sister car, had them. A car with another engine may well have another gearbox or axle.
- **Balance.** 58% on the front, a listing for 1987 seen only in search results, with another engine.
- **Automatic.** Its converter is modelled as a clutch that slips below 2,000 rpm. The extra torque a real one gives when pulling away is left out. It changes up by engine speed, so spinning wheels make it change early.
- **Air drag** is the same number for all four cars, so its top speed is too high. The road is too short and twisty to reach it.

More about the A110:

- **Torque.** 320 Nm from 2,000 rpm and 252 hp at 6,000 (Goo-net). The curve in the model stays between 300 and 330 Nm from 2,100 to 5,000.
- **Gears.** 3.615, 2.368, 1.515, 1.156, 0.926, 0.843 and 0.707, with two axle ratios, 3.789 and 4.235 (Goo-net). Which gears use which is not said. The model gives the first five 4.235, because only then do the steps between the gears shrink evenly.
- **Balance.** 44% on the front, as Alpine claims. Autocar measured 43. Seen in search results.
- **Tyres.** `grip` 1.1 makes them hold a tenth better than those of the older cars, a guess.
- **Red.** From 6,650 rpm, [WhichCar](https://www.whichcar.com.au/reviews/2018-alpine-a110-review). PistonHeads says 7,000.

Not there yet: jumping over crests, damage, and cars other than these four.

## On the road

`src/world/land.ts` tells the car what is under each wheel and what stands in the way. `ride.ts` puts the car, the camera behind it and the end of the road together.

- **Height.** Each wheel takes its own height from the road, the verge or the ground, and the car pitches and leans to match. Hills pull it down them. The car would also follow the tilt of the tarmac in bends, but the baked road has none: it is flat from side to side everywhere.
- **Off the tarmac** 40% of the grip is gone at speed, 8% of the weight drags, and there are bumps of up to 2 cm. Wheels that turn slowly bite into the ground and lose only 4%, and the car feeds the gas in, so they do not spin right away. From a standstill with full gas the cars can climb dirt banks of about 30 to 50%. Verge, dirt and grass all feel the same.
- **Solid things** are walls, barriers, houses and tree trunks. The car is a row of four circles that slides along them. Poles, signs, hedges, vines and boulders do not stop it.
- **How far it can go.** Anywhere, until a tree, a house, a wall or a cliff (steeper than 105%) stops it.
- **The end.** The car brakes by itself and stops just short of it.

`pilot.ts` drives the whole road by itself in the tests.

What to tune:

| Number | Where | What it does |
|---|---|---|
| `GRIP` 1.1 | `drive.ts` | grip on tarmac |
| `STEADY` 0.99 | `drive.ts` | grip of the rear against the front: lower slides sooner |
| `CATCH` 0.8, `CALM` 1.5 | `drive.ts` | how much the car helps to hold a slide and to end it |
| `tuned` 1.4 in `FOUR`, 1 for the V8 | `drive.ts`, `elcamino.ts` | power against the real engine |
| `clutch`, `down`, `up` | the same | engine speeds where the clutch slips and where it changes gear |
| `REV` 1500, `DUMP` 800, `BITE` 1.8 | `drive.ts` | with the clutch: how quickly the engine picks up, how quickly it drops when let go, and how much harder it pulls then |
| `LOOSE` 0.4, `SOFT` 0.08 | `drive.ts` | grip lost and drag off the tarmac |
| `DIG` 10, `BITTEN` 0.1 | `drive.ts` | wheel speed in m/s where all of that grip is lost, and the share lost when the wheels hardly turn |
| `BOUNCE` 0.2, `SCRAPE` 0.25 | `drive.ts` | how a wall throws the car back and slows it |
| `BUMP` 0.02, `CLIFF` 1.05 | `land.ts` | height of the bumps, and how steep the ground must be to stop the car |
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

The El Camino has a V8 of 5,733 cc, 101.6 x 88.4 mm, with pushrods. It fires [1-8-4-3-6-5-7-2](https://www.manualslib.fr/manual/448800/Chevrolet-Performance-Zz4.html?page=6), with the odd cylinders on the left and the even ones on the right.

- **Pitch.** Eight cylinders fire four times a turn, evenly.
- **Burble.** Each side has its own exhaust, and there the beat is uneven: left, right, right, left, right, left, left, right. One pipe waits 270, 180, 90 and 180 degrees between pulses. This gives strong notes at one and a half and two and a half times a turn, between those of the firing.
- **Guesses.** That the two exhausts never join, how long they are, that one is a little longer and quieter than the other, and how much weaker a pulse is right after another in the same pipe.
- **Idle.** 700 rpm. GM's instructions set the ignition at 650.
- **Red.** From 5,500 rpm on the rev counter, a guess below the 5,800 limit.

The A110 has a turbo four of 1,798 cc, 79.7 x 90.1 mm. It fires as evenly as the other fours, through a short exhaust, as the engine is right in front of it. The turbo smooths the beat and whistles under gas, higher with the revs. The pitch and loudness of the whistle, the length of the pipes and the idle at 800 rpm are guesses. The pops when you let go of the gas are left out.

## Looking at them

`mise run dev`, then open `/car.html`, `/car.html?car=mazda`, `/car.html?car=camino` or `/car.html?car=alpine` at the address it shows. Arrow keys drive, space is the handbrake, L the lights. Drag to turn, scroll to come closer. The ground there is flat and all tarmac. The page is not part of the build.
