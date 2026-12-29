export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const n = samples.length;
  const buffer = new ArrayBuffer(44 + n * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + n * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, n * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    o += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/** Three phrases: too quiet, in the sweet spot, then hot — so the waveform can show the color. */
export function synthLevelDemo(sampleRate = 48000): { samples: Float32Array; peaks: number[] } {
  const seconds = 12;
  const samples = new Float32Array(sampleRate * seconds);
  const phrase = (
    start: number,
    dur: number,
    gain: number,
    freqs: number[],
  ) => {
    const a0 = Math.floor(start * sampleRate);
    const a1 = Math.floor((start + dur) * sampleRate);
    for (let i = a0; i < a1 && i < samples.length; i++) {
      const t = (i - a0) / sampleRate;
      const env = Math.min(1, t / 0.03) * Math.exp(-t * 1.15);
      let s = 0;
      for (const f of freqs) s += Math.sin(2 * Math.PI * f * t);
      samples[i] += (s / freqs.length) * gain * env;
    }
  };
  phrase(0.4, 2.4, 0.018, [261.6, 329.6, 392]);
  phrase(3.6, 2.8, 0.16, [196, 246.9, 293.7, 392]);
  phrase(7.4, 3.2, 0.72, [130.8, 164.8, 196, 261.6]);

  const bucket = 1024;
  const peaks: number[] = [];
  for (let i = 0; i < samples.length; i += bucket) {
    let peak = 0;
    const end = Math.min(samples.length, i + bucket);
    for (let j = i; j < end; j++) {
      const a = Math.abs(samples[j]);
      if (a > peak) peak = a;
    }
    peaks.push(peak);
  }
  return { samples, peaks };
}
