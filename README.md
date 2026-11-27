# skyward-ridge

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/jakadul/skyward-ridge/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/jakadul/skyward-ridge/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

**Skyward Ridge** is a bush-flying game over Larkspur Island, played in the browser with keyboard
and mouse. Fly the Larkspur LS-4 in a chase or cockpit view over a mountain island with a harbour
town, forests, a lighthouse and two airstrips, on a backlit six-pack of instruments (airspeed,
attitude, altimeter, heading, vertical speed, fuel), a heading tape with SPD/ALT/HDG, and a moving
map.

Seven sorties with different goals, times of day, winds and weather:

- **Ridge Rings** (midday): a timed course of 12 rings up the valley and along the east ridge, past a rain shower.
- **Fire Line** (golden hour): skim the bay to scoop water, then drop it on a forest fire on the ridge.
- **Mountain Mail** (morning): land on the short Upper Meadow strip in a 12-knot crosswind with 45 L of fuel.
- **Supply Drop** (morning): parachute crates onto three cut-off villages; the wind drifts the canopy.
- **Coast Patrol** (midday): overfly three beacons and come home before the tank runs dry.
- **Night Medevac** (night): fly a hurt climber from Upper Meadow to Harbor Field inside 5 minutes, past two storm cells with lightning, rough air and wing ice above 3,600 ft.
- **Free Flight**: explore and practise landings on both strips.

The flight model has lift from angle of attack, wind, stalls, banked turns, fuel burn and
engine-out glides, G-load damage, and touchdowns graded by sink rate, aim point and centreline.
Both runways have PAPI lights and the HUD shows glide-path and centreline guidance on final,
a ticked objectives list, a score, flight data (AOA, G, vertical speed, endurance, airframe)
and radio calls from the tower, the fire boss and the villages.

Every finished sortie earns a medal in the pilot logbook (bronze for finishing, silver and gold for
beating each mission's marks), kept between sessions and shown on the HUD with your best score
for each sortie. The key map runs along the bottom of the screen.

Storm cells (weather.js) shake the aircraft with gusts and, above the freezing level, build ice on
the wings that costs lift, adds drag and stalls the wing earlier; the weather radar panel and the
moving map show each cell, so the route is a decision: under the cloud in rough air, or over it
collecting ice.

## Run it

```sh
node serve.ts   # then open http://localhost:8080
```

Controls: W/S or arrows pitch, A/D roll, Q/E rudder, Shift/Ctrl or mouse wheel throttle,
G gear, F flaps, X drop water or a crate, Space brakes, C chase/cockpit, click for a mouse stick, P pause.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
