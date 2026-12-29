/** Piano sweet spot for local peaks. Quiet gaps below SILENCE stay ink, not an error. */
export const RANGE_LOW = -24;
export const RANGE_HIGH = -6;
export const SILENCE = -50;
export const FLOOR = -60;

export function ampToDbfs(amp: number): number {
  if (amp <= 1e-8) return FLOOR;
  return Math.max(FLOOR, 20 * Math.log10(amp));
}

export function dbfsToAmp(db: number): number {
  return Math.pow(10, db / 20);
}

/** 0 = inside the recommended band, 1 = fully out (hot or too quiet). Silence is 0. */
export function outOfRange(db: number): number {
  if (db <= SILENCE) return 0;
  if (db >= RANGE_LOW && db <= RANGE_HIGH) return 0;
  if (db > RANGE_HIGH) return Math.min(1, (db - RANGE_HIGH) / (0 - RANGE_HIGH));
  const span = RANGE_LOW - SILENCE;
  return Math.min(1, (RANGE_LOW - db) / span);
}

export function smoothFactors(values: number[], radius = 6): number[] {
  if (values.length === 0) return [];
  const out = new Array<number>(values.length);
  for (let i = 0; i < values.length; i++) {
    let acc = 0;
    let w = 0;
    const a = Math.max(0, i - radius);
    const b = Math.min(values.length - 1, i + radius);
    for (let j = a; j <= b; j++) {
      const weight = radius + 1 - Math.abs(i - j);
      acc += values[j] * weight;
      w += weight;
    }
    out[i] = acc / w;
  }
  return out;
}

export function peakOf(samples: Float32Array): { peak: number; rms: number } {
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    sum += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sum / Math.max(1, samples.length));
  return { peak, rms };
}

export function formatDb(db: number): string {
  if (db <= FLOOR + 0.05) return "−∞";
  const rounded = Math.round(db * 10) / 10;
  const sign = rounded > 0 ? "+" : "−";
  return `${sign}${Math.abs(rounded).toFixed(1)}`;
}

export function rangeLabel(db: number): "silence" | "quiet" | "sweet" | "hot" | "clip" {
  if (db <= SILENCE) return "silence";
  if (db >= -0.3) return "clip";
  if (db > RANGE_HIGH) return "hot";
  if (db < RANGE_LOW) return "quiet";
  return "sweet";
}
