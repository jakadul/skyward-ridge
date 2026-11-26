// The four sorties and their rules: Ridge Rings (a timed ring course up the valley), Mountain Mail
// (take off and land on the high strip with little fuel), Coast Patrol (three beacons, then home)
// and Free Flight. Each mission sets the start, the fuel load, the objectives and how it is scored.
import { AIRFIELDS, groundHeight, runwayPoint } from './heightfield.js';
import { LIGHTHOUSE } from './terrain.js';
import { LANDING } from './config.js';

const harbor = AIRFIELDS[0];
const meadow = AIRFIELDS[1];

function clearAlt(x, z, radius = 200) {
  let m = -Infinity;
  for (let a = 0; a < Math.PI * 2; a += 0.4) {
    for (const r of [0, radius / 2, radius]) m = Math.max(m, groundHeight(x + Math.cos(a) * r, z + Math.sin(a) * r));
  }
  return Math.max(m, 0);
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
    brief: 'Thread 12 rings up the valley and back along the east ridge. Missed rings cost 10 s. Land at Harbor Field for a bonus.',
    fuel: 70,
    start: () => ({ x: 760, z: 6300, y: 430, heading: 0, speed: 64, onGround: false, gearDown: false }),
    rings: ringCourse(),
    landAt: 'harbor',
    landOptional: true,
  },
  {
    id: 'mail',
    title: 'Mountain Mail',
    tag: 'Delivery',
    brief: 'Take off from Harbor Field and land the mail on the short Upper Meadow strip behind the ridge. Only 45 litres in the tank: climb at 80% power, cruise lean.',
    fuel: 45,
    start: () => onRunwayStart(harbor, true),
    landAt: 'meadow',
  },
  {
    id: 'patrol',
    title: 'Coast Patrol',
    tag: 'Navigation',
    brief: 'Overfly the lighthouse, the north cape and the west bay beacons, then bring her home to Harbor Field before the tank runs dry.',
    fuel: 110,
    start: () => ({ x: 800, z: 3600, y: 260, heading: Math.PI * 0.35, speed: 60, onGround: false, gearDown: false }),
    beacons: [
      { name: 'Lighthouse', x: LIGHTHOUSE.x, z: LIGHTHOUSE.z },
      { name: 'North Cape', x: 2900, z: -3900 },
      { name: 'West Bay', x: -4300, z: 1200 },
    ],
    landAt: 'harbor',
  },
  {
    id: 'free',
    title: 'Free Flight',
    tag: 'Explore',
    brief: 'Full tanks, no clock. Explore the island, practise landings on both strips.',
    fuel: 999,
    start: () => onRunwayStart(harbor, true),
  },
];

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
