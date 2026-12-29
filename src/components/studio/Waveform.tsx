import { useEffect, useRef } from "react";
import { ampToDbfs, outOfRange, smoothFactors } from "@/lib/audio/levels";

type Props = {
  peaks: number[];
  progress?: number;
  liveDb?: number | null;
  height?: number;
};

function readColor(name: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.replace("#", "").trim();
  if (h.length < 6) return [228, 196, 138];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function mix(a: [number, number, number], b: [number, number, number], t: number) {
  const u = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
}

export function Waveform({ peaks, progress = 0, liveDb = null, height = 168 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = parent.clientWidth;
      const h = height;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const ink = parseHex(readColor("--color-ink", "#6a5e52"));
      const wave = parseHex(readColor("--color-wave", "#e4c48a"));
      const hot = parseHex(readColor("--color-hot", "#e15a4a"));
      const border = readColor("--color-border", "#3a332c");

      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      if (peaks.length === 0) {
        ctx.fillStyle = readColor("--color-muted", "#a89888");
        ctx.font = "500 14px Outfit, sans-serif";
        ctx.fillText("Arm the mic and record a take.", 16, h / 2 - 10);
        return;
      }

      const factors = smoothFactors(peaks.map((p) => outOfRange(ampToDbfs(p))), 8);
      const n = peaks.length;
      const gap = w / n;
      const barW = Math.max(1, gap * 0.72);
      const mid = h / 2;

      for (let i = 0; i < n; i++) {
        const amp = Math.min(1, peaks[i]);
        const bh = Math.max(1.5, amp * (h * 0.92));
        const db = ampToDbfs(amp);
        const base = db <= -50 ? ink : wave;
        const color = mix(base, hot, factors[i]);
        ctx.fillStyle = color;
        const x = i * gap;
        ctx.beginPath();
        ctx.roundRect(x, mid - bh / 2, barW, bh, 1);
        ctx.fill();
      }

      if (progress > 0 && progress < 1) {
        const x = progress * w;
        ctx.strokeStyle = readColor("--color-fg", "#f3eadf");
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, 6);
        ctx.lineTo(x, h - 6);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(parent);
    return () => ro.disconnect();
  }, [peaks, progress, height]);

  return (
    <div className="relative">
      <canvas ref={ref} className="block w-full" aria-hidden />
      {liveDb !== null && progress > 0 && progress < 1 && (
        <div
          className="pointer-events-none absolute top-2 tabular rounded-md bg-surface/90 px-2 py-1 text-xs text-fg ring-1 ring-border"
          style={{ left: `clamp(8px, calc(${progress * 100}% - 36px), calc(100% - 84px))` }}
        >
          {liveDb <= -59.9 ? "−∞" : `${liveDb > 0 ? "+" : "−"}${Math.abs(liveDb).toFixed(1)} dB`}
        </div>
      )}
    </div>
  );
}
