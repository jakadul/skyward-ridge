// Tuning for Skyward Ridge: world size, aircraft performance, mission fuel and landing limits.
// Every number the game feels through lives here, in metres, seconds, kilograms and radians.

export const WORLD = {
  size: 14000,          // the island map is size x size metres
  segments: 300,        // terrain grid resolution
  seaLevel: 0,
  seed: 1729,
};

export const AIRCRAFT = {
  name: 'Larkspur LS-4',
  maxThrust: 21,        // m/s^2 of acceleration at full throttle
  dragCoeff: 0.0019,
  gearDrag: 0.00045,
  flapDrag: 0.00055,
  liftCoeff: 0.0045,
  stallAoA: 0.30,       // radians
  stallSpeed: 33,       // m/s clean; flaps lower it
  flapStallSpeed: 27,
  maxSpeed: 105,
  pitchRate: 1.15,
  rollRate: 2.4,
  yawRate: 0.5,
  gearHeight: 1.9,      // wheels-to-centre when the gear is down
  bellyHeight: 0.9,
  fuelBurn: 0.55,       // litres per second at full throttle
  idleBurn: 0.04,
  maxG: 7.5,
};

export const LANDING = {
  maxSinkRate: 3.6,     // m/s at touchdown before it counts as a crash
  greaserSink: 1.0,
  firmSink: 2.2,
  maxBank: 0.26,
  maxPitch: 0.30,
};

export const CAMERA = {
  chaseBack: 17,
  chaseUp: 4.6,
  lookAhead: 28,
  stiffness: 5.5,
  rollFollow: 0.45,
  fov: 62,
};

export const SKY = {
  zenith: 0x2f6fb7,
  horizon: 0xbcd6ea,
  fogNear: 1800,
  fogFar: 9000,
  sunDir: [0.55, 0.62, -0.56],
};
