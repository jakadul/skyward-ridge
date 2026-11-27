// The seven sorties and their rules: Ridge Rings (a timed ring course up the valley at midday),
// Fire Line (scoop sea water, drop it on a burning ridge), Mountain Mail (land on the high strip
// with little fuel), Supply Drop (parachute crates onto three villages), Coast Patrol (three
// beacons, then home), Night Medevac (beat the clock past storm cells) and Free Flight. Each sets the
// start, time of day, wind, weather, fuel, medal marks and scoring.
import { AIRFIELDS, groundHeight, runwayPoint } from './heightfield.js';
import { LIGHTHOUSE } from './terrain.js';
import { LANDING } from './config.js';

const harbor = AIRFIELDS[0];
const KT = 0.514444;

/** Wind blowing FROM a compass bearing (degrees) at a speed in knots, as a velocity vector. */
export function windFrom(bearingDeg, knots) {
  const a = bearingDeg * Math.PI / 180;
  return { x: -Math.sin(a) * knots * KT, z: Math.cos(a) * knots * KT };
}
const meadow = AIRFIELDS[1];

function clearAlt(x, z, radius = 200) {
  let m = -Infinity;
  for (let a = 0; a < Math.PI * 2; a += 0.4) {
    for (const r of [0, radius / 2, radius]) m = Math.max(m, groundHeight(x + Math.cos(a) * r, z + Math.sin(a) * r));
  }
  return Math.max(m, 0);
}

/** A rain shower drifting over the island: rough air under and inside it, clear of the terrain. */
function shower(x, z, r) {
  const base = clearAlt(x, z, r) + 250;
  return { x, z, r, base, top: base + 900 };
}

/** Ring course up the valley and back down the east corridor; heights clear the terrain. */
function ringCourse() {
  const xz = [
    [650, 4000], [500, 3300], [450, 2600], [450, 1900], [500, 1200], [1050, 950],
    [1650, 1250], [2150, 1800], [2200, 2650], [2300, 3300], [2500, 4000], [2300, 4850],
  ];
  const rings = xz.map(([x, z]) => ({ x, z, y: clearAlt(x, z) + 60 }));
  for (let i = 1; i < rings.length; i += 1) rings[i].y = Math.max(rings[i].y, rings[i - 1].y - 110);
  for (let i = rings.length - 2; i >= 0; i -= 1) rings[i].y = Math.max(rings[i].y, rings[i + 1].y - 110);
  return rings;
}

function onRunwayStart(field, facingNorthEnd) {
  // Line up at the approach end, facing down the runway.
  const along = facingNorthEnd ? field.halfLength - 40 : -field.halfLength + 40;
  const p = runwayPoint(field, along, 0);
  const heading = facingNorthEnd ? field.heading + Math.PI : field.heading;
  return { x: p.x, z: p.z, y: field.elev + 1.9, heading: (heading + Math.PI * 2) % (Math.PI * 2), speed: 0, onGround: true, gearDown: true };
}

export const MISSIONS = [
  {
    id: 'rings',
    title: 'Ridge Rings',
    tag: 'Time trial',
    brief: 'Thread 12 rings up the valley and back along the east ridge; a shower is drifting over the west slopes. Missed rings cost 10 s; land at Harbor Field for a bonus.',
    fuel: 70, time: 'day', wind: windFrom(250, 6), medals: [2200, 3000],
    start: () => ({ x: 760, z: 6300, y: 430, heading: 0, speed: 64, onGround: false, gearDown: false }),
    rings: ringCourse(),
    storms: [shower(-350, 1300, 450)],
    landAt: 'harbor',
    landOptional: true,
  },
  {
    id: 'fire',
    title: 'Fire Line',
    tag: 'Firefighting',
    brief: 'A forest fire is running along the ridge above the harbour. Skim the bay low and slow with the gear up to scoop water, then drop it on the flames with X. Put out four fires in five.',
    fuel: 90, time: 'golden', wind: windFrom(200, 9), medals: [2400, 3000],
    start: () => ({ x: 900, z: 5200, y: 160, heading: Math.PI, speed: 55, onGround: false, gearDown: false }),
    kind: 'fire',
  },
  {
    id: 'mail',
    title: 'Mountain Mail',
    tag: 'Delivery',
    brief: 'Take off from Harbor Field and land the mail on the short Upper Meadow strip behind the ridge, into a crosswind, with only 45 litres in the tank.',
    fuel: 45, time: 'morning', wind: windFrom(120, 12), medals: [900, 1150],
    start: () => onRunwayStart(harbor, true),
    landAt: 'meadow',
  },
  {
    id: 'drop',
    title: 'Supply Drop',
    tag: 'Airdrop',
    brief: 'Three villages are cut off by the storm. Fly low over each target and release a parachute crate with X; the wind drifts the canopy, so lead your drop.',
    fuel: 80, time: 'morning', wind: windFrom(290, 10), medals: [1400, 2400],
    start: () => ({ x: 600, z: 4000, y: 380, heading: Math.PI * 1.7, speed: 58, onGround: false, gearDown: false }),
    kind: 'drop',
  },
  {
    id: 'patrol',
    title: 'Coast Patrol',
    tag: 'Navigation',
    brief: 'Overfly the lighthouse, the north cape and the west bay beacons, then bring her home to Harbor Field before the tank runs dry.',
    fuel: 110, time: 'day', wind: windFrom(310, 8), medals: [1100, 1450],
    start: () => ({ x: 800, z: 3600, y: 260, heading: Math.PI * 0.35, speed: 60, onGround: false, gearDown: false }),
    beacons: [
      { name: 'Lighthouse', x: LIGHTHOUSE.x, z: LIGHTHOUSE.z },
      { name: 'North Cape', x: 2900, z: -3900 },
      { name: 'West Bay', x: -4300, z: 1200 },
    ],
    landAt: 'harbor',
  },
  {
    id: 'medevac',
    title: 'Night Medevac',
    tag: 'Air ambulance',
    brief: 'A climber is hurt at Upper Meadow. Take off in the dark, get past two storm cells (rough air inside, wing ice above 3,600 ft) and land at Harbor Field within 5 minutes.',
    fuel: 60, time: 'night', wind: windFrom(230, 14), medals: [1500, 2100],
    start: () => onRunwayStart(meadow, true),
    from: 'Upper Meadow', fromElev: meadow.elev,
    landAt: 'harbor',
    timeLimit: 300,
    storms: [
      { x: -700, z: 900, r: 700, base: 950, top: 1900 },
      { x: 300, z: 2600, r: 600, base: 620, top: 1700 },
    ],
  },
  {
    id: 'free',
    title: 'Free Flight',
    tag: 'Explore',
    brief: 'Full tanks, no clock, golden light. Explore the island and practise landings on both strips with the PAPI lights.',
    fuel: 999, time: 'golden', wind: windFrom(270, 4),
    start: () => onRunwayStart(harbor, true),
  },
];

export const missionById = (id) => MISSIONS.find((m) => m.id === id);

export function fieldById(id) { return AIRFIELDS.find((f) => f.id === id); }

/** Mission progress for one sortie: which ring or beacon is next, the clock, and the result. */
export function createMissionRun(mission) {
  return {
    mission,
    next: 0,
    missed: 0,
    clock: 0,
    done: false,
    result: null,
    lastPos: null,
  };
}

/** Grade a touchdown on a runway: sink rate, distance from the aim point and the centreline. */
export function gradeLanding(touchdown, field) {
  const sink = touchdown.sink;
  const aim = field.halfLength - 150;
  const aimError = Math.abs(touchdown.along - aim);
  const centre = Math.abs(touchdown.across);
  let points = 1000;
  points -= Math.min(500, sink * 140);
  points -= Math.min(250, aimError * 0.6);
  points -= Math.min(250, centre * 18);
  const feel = sink < LANDING.greaserSink ? 'Greaser' : sink < LANDING.firmSink ? 'Firm' : 'Hard';
  return { points: Math.max(0, Math.round(points)), feel, sink, aimError, centre };
}

export { clearAlt };
