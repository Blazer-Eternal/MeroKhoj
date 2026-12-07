/**
 * Scroll cue list for the homepage3D story (guide step 06).
 * One cue per story beat; the engine blends between neighbouring cues with a
 * smoothstep, then eases the live camera toward that result every frame.
 *
 * `frame` is the vertical view size in millimetres at the target distance, so
 * the same cue frames the 46 mm compass identically on a phone and a monitor.
 */

export interface Shot {
  /** Vertical view height in mm at the target. Smaller = closer. */
  frame: number;
  /** Degrees off the dial normal (+Z). 0 = dead-on to the printed face. */
  polar: number;
  /** Degrees around the dial axis. Progressive so the story always turns one way. */
  azimuth: number;
  /** Object offset as a fraction of view width; + shifts the object right. */
  offsetX: number;
  /** Object offset as a fraction of view height; + shifts the object down. */
  offsetY: number;
  /** 0 = assembled, 1 = fully exploded. */
  explode: number;
  /** One-clock multiplier. 1/12 = real slow motion during the close-up. */
  timeScale: number;
}

export interface Cue {
  id: string;
  /** Normalised scroll progress through the story wrapper, 0..1. */
  at: number;
  shot: Shot;
}

export const FOV_DEG = 34;

/**
 * Six beats, one per story section. Each section is 85vh tall with its copy
 * centred, so section `i` is framed when progress is (0.85 * i - 0.075) / 4.1
 * (section centre against viewport centre over the story's scroll span).
 * The cue list below is spaced to match.
 *
 * Azimuth climbs monotonically from +18° to +168°: the camera arcs from
 * front-right, over the top, to front-left. It never dips below the
 * horizontal plane (sin > 0 for every cue), and because the camera's up
 * axis stays world +Y the printed dial keeps "N" at the top throughout —
 * the object reads as turning while the type stays upright.
 */
export const CUES: Cue[] = [
  {
    id: 'hero',
    at: 0,
    shot: { frame: 132, polar: 26, azimuth: 18, offsetX: 0.19, offsetY: 0.03, explode: 0, timeScale: 1 },
  },
  {
    id: 'close',
    at: 0.189,
    shot: { frame: 58, polar: 40, azimuth: 46, offsetX: -0.2, offsetY: 0, explode: 0, timeScale: 1 / 12 },
  },
  {
    id: 'apart',
    at: 0.396,
    // The exploded stack sits right of centre so the left copy column never
    // collides with parts or callouts, and the right half fills with motion.
    shot: { frame: 240, polar: 52, azimuth: 74, offsetX: 0.19, offsetY: 0.04, explode: 1, timeScale: 1 },
  },
  {
    id: 'around',
    at: 0.604,
    shot: { frame: 210, polar: 44, azimuth: 104, offsetX: 0.17, offsetY: 0, explode: 1, timeScale: 1 },
  },
  {
    id: 'rebuild',
    at: 0.811,
    // Closer framing (smaller frame = bigger dial) anchored left: the dial
    // grows into the empty left half while the copy column owns the right.
    shot: { frame: 124, polar: 32, azimuth: 136, offsetX: -0.21, offsetY: 0, explode: 0, timeScale: 1 },
  },
  {
    id: 'outro',
    at: 1,
    shot: { frame: 138, polar: 24, azimuth: 168, offsetX: 0.16, offsetY: 0.02, explode: 0, timeScale: 1 },
  },
];

const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Blend the cue list at progress `p` (clamped to the first/last cue). */
export function sampleCues(p: number): Shot {
  const clamped = p <= 0 ? 0 : p >= 1 ? 1 : p;
  let i = 0;
  while (i < CUES.length - 2 && clamped > CUES[i + 1].at) i += 1;
  const a = CUES[i];
  const b = CUES[i + 1];
  const span = b.at - a.at;
  const t = span <= 0 ? 0 : smooth(Math.min(1, Math.max(0, (clamped - a.at) / span)));
  return {
    frame: lerp(a.shot.frame, b.shot.frame, t),
    polar: lerp(a.shot.polar, b.shot.polar, t),
    azimuth: lerp(a.shot.azimuth, b.shot.azimuth, t),
    offsetX: lerp(a.shot.offsetX, b.shot.offsetX, t),
    offsetY: lerp(a.shot.offsetY, b.shot.offsetY, t),
    explode: lerp(a.shot.explode, b.shot.explode, t),
    timeScale: lerp(a.shot.timeScale, b.shot.timeScale, t),
  };
}

/**
 * Mobile framing: the copy column is top-anchored on small screens, so the
 * object gets pushed into the lower third and clamped smaller: it never
 * drifts behind the type. Horizontal offsets go to zero (copy is full width),
 * the close-up cue is floored so a 46 mm dial can't fill a whole phone
 * viewport, and an exploded assembly (which is much taller) is eased back up
 * with a slightly tighter spread so it stays inside the stage between the
 * copy and the controls.
 */
export function adaptForViewport(shot: Shot, width: number): Shot {
  if (width >= 1024) return shot;
  return {
    ...shot,
    frame: Math.max(shot.frame * 1.6, 150),
    offsetX: 0,
    offsetY: shot.offsetY + 0.33 - shot.explode * 0.06,
    polar: shot.polar * 0.9,
    // The exploded stack is much taller than the dial: ease the spread so the
    // whole mechanism fits the stage between copy and controls.
    explode: shot.explode * 0.85,
  };
}
