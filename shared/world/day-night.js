/**
 * VTTMMORPG // Isomorphic Day/Night Atmospheric Lighting & World Clock Engine
 *
 * 100% isomorphic ESM — zero Node builtins, zero browser DOM globals.
 * Smoothly interpolates color-grade, darkness alpha, lamp intensity, and sun/moon
 * atmospheric tints across a continuous 24-hour world clock so identical battlemap
 * artwork renders convincingly from crisp sunlit midday to lantern-lit midnight.
 */

export const DAY_NIGHT_PRESETS = Object.freeze({
  dawn: 6.25,
  day: 13.0,
  dusk: 18.75,
  night: 22.5,
});

/**
 * Default real-world minutes per full 24-hour in-game day cycle
 * (24 real minutes = 1 game hour per real minute).
 */
export const DEFAULT_DAY_CYCLE_MINUTES = 24;

const KEYFRAMES = Object.freeze([
  Object.freeze({
    hour: 0.0,
    rgb: [104, 124, 178],
    darknessAlpha: 0.60,
    lampIntensity: 1.20,
    tint: [68, 98, 172, 0.20],
  }),
  Object.freeze({
    hour: 4.5,
    rgb: [112, 130, 184],
    darknessAlpha: 0.56,
    lampIntensity: 1.14,
    tint: [82, 108, 176, 0.18],
  }),
  Object.freeze({
    hour: 6.25,
    rgb: [225, 198, 178],
    darknessAlpha: 0.22,
    lampIntensity: 0.62,
    tint: [255, 192, 148, 0.14],
  }),
  Object.freeze({
    hour: 8.5,
    rgb: [248, 245, 236],
    darknessAlpha: 0.05,
    lampIntensity: 0.28,
    tint: [255, 244, 214, 0.08],
  }),
  Object.freeze({
    hour: 12.5,
    rgb: [252, 249, 242],
    darknessAlpha: 0.02,
    lampIntensity: 0.22,
    tint: [255, 250, 234, 0.06],
  }),
  Object.freeze({
    hour: 16.5,
    rgb: [252, 249, 242],
    darknessAlpha: 0.02,
    lampIntensity: 0.22,
    tint: [255, 242, 212, 0.08],
  }),
  Object.freeze({
    hour: 18.75,
    rgb: [214, 154, 132],
    darknessAlpha: 0.34,
    lampIntensity: 0.85,
    tint: [242, 136, 98, 0.16],
  }),
  Object.freeze({
    hour: 20.5,
    rgb: [122, 136, 186],
    darknessAlpha: 0.52,
    lampIntensity: 1.12,
    tint: [92, 112, 178, 0.18],
  }),
  Object.freeze({
    hour: 22.5,
    rgb: [108, 128, 182],
    darknessAlpha: 0.58,
    lampIntensity: 1.18,
    tint: [74, 104, 176, 0.18],
  }),
  Object.freeze({
    hour: 24.0,
    rgb: [104, 124, 178],
    darknessAlpha: 0.60,
    lampIntensity: 1.20,
    tint: [68, 98, 172, 0.20],
  }),
]);

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round4(v) {
  return Math.round(v * 10000) / 10000;
}

/**
 * Wraps any numeric hour smoothly into the half-open interval `[0, 24)`.
 *
 * @param {number} hour
 * @returns {number}
 */
export function normalizeWorldHour(hour) {
  const n = Number(hour);
  if (!Number.isFinite(n)) return 0;
  const wrapped = ((n % 24) + 24) % 24;
  return wrapped === 24 || Object.is(wrapped, -0) ? 0 : wrapped;
}

/**
 * Formats a world hour into a zero-padded 24-hour `"HH:MM"` clock string.
 *
 * @param {number} hour
 * @returns {string}
 */
export function formatWorldClock(hour) {
  const normalized = normalizeWorldHour(hour);
  const totalMinutes = Math.floor(normalized * 60 + 1e-6) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function resolvePhaseMeta(hour) {
  if (hour >= 5.25 && hour < 8.0) {
    return { phase: 'dawn', phaseLabel: 'Dawn', icon: '🌅' };
  }
  if (hour >= 8.0 && hour < 17.5) {
    return { phase: 'day', phaseLabel: 'Day', icon: '☀️' };
  }
  if (hour >= 17.5 && hour < 20.25) {
    return { phase: 'dusk', phaseLabel: 'Dusk', icon: '🌇' };
  }
  return { phase: 'night', phaseLabel: 'Night', icon: '🌙' };
}

/**
 * Computes piecewise-linearly interpolated atmospheric lighting parameters
 * for a given world hour in `[0, 24)`.
 *
 * @param {number} [worldHour=21.5]
 * @returns {{
 *   hour: number,
 *   clockLabel: string,
 *   phase: 'night'|'dawn'|'day'|'dusk',
 *   phaseLabel: string,
 *   icon: '🌙'|'🌅'|'☀️'|'🌇',
 *   ambientRgb: [number, number, number],
 *   multiplyColor: string,
 *   darknessAlpha: number,
 *   lampIntensity: number,
 *   sunTintRgba: string,
 * }}
 */
export function getDayNightState(worldHour = 21.5) {
  const hour = normalizeWorldHour(worldHour);

  let k0 = KEYFRAMES[0];
  let k1 = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (hour >= KEYFRAMES[i].hour && hour <= KEYFRAMES[i + 1].hour) {
      k0 = KEYFRAMES[i];
      k1 = KEYFRAMES[i + 1];
      break;
    }
  }

  const span = k1.hour - k0.hour;
  const t = span > 1e-9 ? clamp((hour - k0.hour) / span, 0, 1) : 0;

  const r = Math.round(clamp(lerp(k0.rgb[0], k1.rgb[0], t), 0, 255));
  const g = Math.round(clamp(lerp(k0.rgb[1], k1.rgb[1], t), 0, 255));
  const b = Math.round(clamp(lerp(k0.rgb[2], k1.rgb[2], t), 0, 255));

  const darknessAlpha = round4(clamp(lerp(k0.darknessAlpha, k1.darknessAlpha, t), 0, 0.78));
  const lampIntensity = round4(clamp(lerp(k0.lampIntensity, k1.lampIntensity, t), 0.15, 1.25));

  const tr = Math.round(clamp(lerp(k0.tint[0], k1.tint[0], t), 0, 255));
  const tg = Math.round(clamp(lerp(k0.tint[1], k1.tint[1], t), 0, 255));
  const tb = Math.round(clamp(lerp(k0.tint[2], k1.tint[2], t), 0, 255));
  const ta = round4(clamp(lerp(k0.tint[3], k1.tint[3], t), 0, 1));

  const { phase, phaseLabel, icon } = resolvePhaseMeta(hour);

  return {
    hour: round4(hour),
    clockLabel: formatWorldClock(hour),
    phase,
    phaseLabel,
    icon,
    ambientRgb: [r, g, b],
    multiplyColor: `rgb(${r}, ${g}, ${b})`,
    darknessAlpha,
    lampIntensity,
    sunTintRgba: `rgba(${tr}, ${tg}, ${tb}, ${ta})`,
  };
}

/**
 * Advances `currentHour` by elapsed real-time seconds `dtSec` according to
 * `realMinutesPerGameDay` (default 24 real minutes per 24 game hours).
 *
 * @param {number} currentHour
 * @param {number} dtSec
 * @param {number} [realMinutesPerGameDay=24]
 * @returns {number}
 */
export function advanceWorldHour(currentHour, dtSec, realMinutesPerGameDay = DEFAULT_DAY_CYCLE_MINUTES) {
  const base = normalizeWorldHour(currentHour);
  const dt = Number.isFinite(Number(dtSec)) ? Number(dtSec) : 0;
  const minsPerDay = Number.isFinite(Number(realMinutesPerGameDay)) && Number(realMinutesPerGameDay) > 0
    ? Number(realMinutesPerGameDay)
    : DEFAULT_DAY_CYCLE_MINUTES;
  const deltaHours = (dt * 24) / (minsPerDay * 60);
  return normalizeWorldHour(base + deltaHours);
}
