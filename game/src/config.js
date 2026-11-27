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
  chaseBack: 11,
  chaseUp: 3.2,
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

/**
 * Times of day each sortie flies in: sky colours, sun height and colour, light levels, cloud
 * tint and sea colour. Golden hour puts a low sun ahead of the valley so the island glows.
 */
export const TIMES = {
  day: {
    label: 'Midday', zenith: 0x2f6fb7, horizon: 0xbcd6ea, glow: 0xfff1d6, sunDir: [0.55, 0.62, -0.56],
    sun: 0xfff1d6, sunIntensity: 1.75, sky: 0xd8e8ff, ground: 0x7d8a5a, hemi: 1.45, cloud: 0xffffff, sea: 0x2b6f9b, fogNear: 1800, fogFar: 9000,
  },
  golden: {
    label: 'Golden hour', zenith: 0x3a5c9c, horizon: 0xf3b37a, glow: 0xffc27a, sunDir: [-0.62, 0.16, -0.77],
    sun: 0xffb36b, sunIntensity: 1.9, sky: 0xffdcb8, ground: 0x8c7458, hemi: 1.7, cloud: 0xffd0a8, sea: 0x3a6a92, fogNear: 1500, fogFar: 8600,
  },
  night: {
    label: 'Night', zenith: 0x060b1c, horizon: 0x1d2a4a, glow: 0x8fa6e0, sunDir: [0.35, 0.55, 0.45],
    sun: 0xb4c4f0, sunIntensity: 0.85, sky: 0x5a6a98, ground: 0x23283a, hemi: 0.85, cloud: 0x4a5470, sea: 0x10284a, fogNear: 1400, fogFar: 7500,
  },
  morning: {
    label: 'Morning', zenith: 0x4f86c6, horizon: 0xdfe8f0, glow: 0xfff6e0, sunDir: [0.8, 0.32, 0.5],
    sun: 0xfff0dc, sunIntensity: 1.6, sky: 0xe6efff, ground: 0x7d8a5a, hemi: 1.4, cloud: 0xffffff, sea: 0x2f7aa6, fogNear: 1500, fogFar: 8500,
  },
};
