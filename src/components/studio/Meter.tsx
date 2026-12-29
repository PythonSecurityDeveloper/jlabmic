import { FLOOR, RANGE_HIGH, RANGE_LOW, formatDb, rangeLabel } from "@/lib/audio/levels";

type Props = {
  peak: number;
  rms: number;
  active: boolean;
};

export function Meter({ peak, rms, active }: Props) {
  const peakClamped = Math.min(0, Math.max(FLOOR, peak));
  const rmsClamped = Math.min(0, Math.max(FLOOR, rms));
  const toPct = (db: number) => ((db - FLOOR) / (0 - FLOOR)) * 100;
  const kind = rangeLabel(peak);
  const tone =
    kind === "sweet" ? "text-good" : kind === "hot" || kind === "clip" || kind === "quiet" ? "text-hot" : "text-muted";

  return (
    <div className="rounded-xl bg-surface p-4 ring-1 ring-border">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <p className="text-xs tracking-wide text-muted uppercase">Level</p>
        <p className={`font-display text-2xl tabular ${active ? tone : "text-muted"}`}>
          {active ? formatDb(peak) : "—"}
          <span className="ml-1 font-sans text-xs text-muted">dBFS pk</span>
        </p>
      </div>
      <div className="relative h-3 overflow-hidden rounded-full bg-bg">
        <div
          className="absolute inset-y-0 bg-good/25"
          style={{
            left: `${toPct(RANGE_LOW)}%`,
            width: `${toPct(RANGE_HIGH) - toPct(RANGE_LOW)}%`,
          }}
        />
        <div
          className="absolute inset-y-0 left-0 bg-wave/80 transition-[width] duration-75"
          style={{ width: `${active ? toPct(rmsClamped) : 0}%` }}
        />
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-fg"
          style={{ left: `${active ? toPct(peakClamped) : 0}%` }}
        />
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted tabular">
        <span>{FLOOR}</span>
        <span className="text-good">
          {RANGE_LOW} to {RANGE_HIGH}
        </span>
        <span>0</span>
      </div>
      <p className="mt-2 text-xs text-muted">
        RMS {active ? formatDb(rms) : "—"} · sweet spot is the green band. Below {RANGE_LOW} or above {RANGE_HIGH} the
        waveform eases toward red.
      </p>
    </div>
  );
}
