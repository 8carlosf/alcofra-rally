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

Not there yet: hills, gravel, bumps, walls and sound.

## Looking at them

`pnpm dev --port 5191`, then open `/car.html` or `/car.html?car=mazda`. Arrow keys drive, space is the handbrake, L the lights. Drag to turn, scroll to come closer. The page is not part of the build.
