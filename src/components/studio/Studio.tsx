import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Headphones,
  Mic,
  Pause,
  Pencil,
  Play,
  Square,
  Trash2,
} from "lucide-react";
import { Meter } from "./Meter";
import { Waveform } from "./Waveform";
import { FLOOR, ampToDbfs, formatDb, peakOf, rangeLabel } from "@/lib/audio/levels";
import {
  deleteTake,
  getBlob,
  listTakes,
  peakDbfsOf,
  renameTake,
  saveTake,
  type Take,
} from "@/lib/audio/store";
import { encodeWav, synthLevelDemo } from "@/lib/audio/wav";

type Device = { id: string; label: string };

const BUCKET = 1024;

export function Studio() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [takes, setTakes] = useState<Take[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [livePeaks, setLivePeaks] = useState<number[]>([]);
  const [meter, setMeter] = useState({ peak: FLOOR, rms: FLOOR });
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [playDb, setPlayDb] = useState<number | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [elapsed, setElapsed] = useState(0);

  const streamRef = useRef<MediaStream | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const peaksRef = useRef<number[]>([]);
  const bucketRef = useRef<number[]>([]);
  const startedAt = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const playRaf = useRef(0);
  const urlRef = useRef<string | null>(null);

  const selected = takes.find((t) => t.id === selectedId) ?? null;

  const refreshDevices = useCallback(async () => {
    const list = await navigator.mediaDevices.enumerateDevices();
    const inputs = list
      .filter((d) => d.kind === "audioinput")
      .map((d, i) => ({
        id: d.deviceId,
        label: d.label || `Input ${i + 1}`,
      }));
    setDevices(inputs);
    setDeviceId((cur) => {
      if (cur && inputs.some((d) => d.id === cur)) return cur;
      const jlab = inputs.find((d) => /jlab|jbuds|talk/i.test(d.label));
      return jlab?.id || inputs[0]?.id || "";
    });
  }, []);

  const load = useCallback(async () => {
    let rows = await listTakes();
    if (rows.length === 0) {
      const demo = synthLevelDemo();
      const blob = encodeWav(demo.samples, 48000);
      const take: Take = {
        id: crypto.randomUUID(),
        name: "Demo · quiet, sweet, hot",
        createdAt: Date.now(),
        duration: demo.samples.length / 48000,
        peakDbfs: peakDbfsOf(demo.peaks),
        peaks: demo.peaks,
        mime: "audio/wav",
      };
      await saveTake(take, blob);
      rows = [take];
    }
    setTakes(rows);
    setSelectedId((id) => id ?? rows[0]?.id ?? null);
  }, []);

  useEffect(() => {
    void load();
    void refreshDevices().catch(() => undefined);
    const onChange = () => void refreshDevices().catch(() => undefined);
    navigator.mediaDevices?.addEventListener?.("devicechange", onChange);
    return () => navigator.mediaDevices?.removeEventListener?.("devicechange", onChange);
  }, [load, refreshDevices]);

  const stopMeters = () => {
    cancelAnimationFrame(rafRef.current);
  };

  const teardownStream = () => {
    stopMeters();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close();
    ctxRef.current = null;
  };

  const tickLive = (analyser: AnalyserNode) => {
    const buf = new Float32Array(analyser.fftSize);
    const loop = () => {
      analyser.getFloatTimeDomainData(buf);
      const { peak, rms } = peakOf(buf);
      setMeter({ peak: ampToDbfs(peak), rms: ampToDbfs(rms) });
      for (let i = 0; i < buf.length; i++) bucketRef.current.push(buf[i]);
      while (bucketRef.current.length >= BUCKET) {
        let m = 0;
        for (let i = 0; i < BUCKET; i++) {
          const a = Math.abs(bucketRef.current[i]);
          if (a > m) m = a;
        }
        bucketRef.current.splice(0, BUCKET);
        peaksRef.current.push(m);
      }
      if (peaksRef.current.length % 4 === 0) setLivePeaks(peaksRef.current.slice());
      setElapsed((performance.now() - startedAt.current) / 1000);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  };

  const startRecording = async () => {
    setError(null);
    stopPlayback();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 2,
        },
      });
      streamRef.current = stream;
      await refreshDevices();
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      peaksRef.current = [];
      bucketRef.current = [];
      setLivePeaks([]);
      chunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      recRef.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        void (async () => {
          const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
          const peaks = peaksRef.current.slice();
          if (bucketRef.current.length) {
            let m = 0;
            for (const s of bucketRef.current) m = Math.max(m, Math.abs(s));
            peaks.push(m);
          }
          const duration = (performance.now() - startedAt.current) / 1000;
          const take: Take = {
            id: crypto.randomUUID(),
            name: `Piano · ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`,
            createdAt: Date.now(),
            duration: Math.max(0.1, duration),
            peakDbfs: peakDbfsOf(peaks),
            peaks,
            mime: blob.type,
          };
          await saveTake(take, blob);
          teardownStream();
          setRecording(false);
          setLivePeaks([]);
          setMeter({ peak: FLOOR, rms: FLOOR });
          const rows = await listTakes();
          setTakes(rows);
          setSelectedId(take.id);
        })();
      };
      startedAt.current = performance.now();
      rec.start(200);
      setRecording(true);
      tickLive(analyser);
    } catch (err) {
      teardownStream();
      setRecording(false);
      const msg = err instanceof Error ? err.message : "Microphone unavailable";
      setError(
        msg.includes("Permission") || msg.includes("NotAllowed")
          ? "Microphone permission was blocked. Allow it for this page, then arm the mic again."
          : `Could not open the microphone. ${msg}`,
      );
    }
  };

  const stopRecording = () => {
    stopMeters();
    const rec = recRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    else {
      teardownStream();
      setRecording(false);
    }
  };

  const stopPlayback = useCallback(() => {
    cancelAnimationFrame(playRaf.current);
    audioRef.current?.pause();
    if (audioRef.current) audioRef.current.currentTime = 0;
    setPlaying(false);
    setProgress(0);
    setPlayDb(null);
    setMeter({ peak: FLOOR, rms: FLOOR });
  }, []);

  const ensurePlayer = async () => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = "auto";
      audioRef.current = audio;
      const ctx = new AudioContext();
      playCtxRef.current = ctx;
      const node = ctx.createMediaElementSource(audio);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      node.connect(analyser);
      analyser.connect(ctx.destination);
      analyserRef.current = analyser;
      audio.onended = () => {
        cancelAnimationFrame(playRaf.current);
        setPlaying(false);
        setProgress(1);
        setPlayDb(null);
      };
    }
    if (playCtxRef.current?.state === "suspended") await playCtxRef.current.resume();
  };

  const playSelected = async () => {
    if (!selected) return;
    if (playing) {
      audioRef.current?.pause();
      cancelAnimationFrame(playRaf.current);
      setPlaying(false);
      return;
    }
    await ensurePlayer();
    const blob = await getBlob(selected.id);
    if (!blob || !audioRef.current) return;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(blob);
    urlRef.current = url;
    const audio = audioRef.current;
    if (audio.src !== url) audio.src = url;
    await audio.play();
    setPlaying(true);
    const buf = new Float32Array(analyserRef.current?.fftSize ?? 2048);
    const loop = () => {
      const a = audioRef.current;
      const an = analyserRef.current;
      if (!a || !an) return;
      const p = a.duration ? a.currentTime / a.duration : 0;
      setProgress(p);
      an.getFloatTimeDomainData(buf);
      const { peak, rms } = peakOf(buf);
      const db = ampToDbfs(peak);
      setPlayDb(db);
      setMeter({ peak: db, rms: ampToDbfs(rms) });
      playRaf.current = requestAnimationFrame(loop);
    };
    playRaf.current = requestAnimationFrame(loop);
  };

  useEffect(() => () => {
    stopMeters();
    teardownStream();
    cancelAnimationFrame(playRaf.current);
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    void playCtxRef.current?.close();
  }, []);

  const shownPeaks = recording ? livePeaks : (selected?.peaks ?? []);
  const shownProgress = recording ? 0 : progress;

  const badge = useMemo(() => {
    const db = recording ? meter.peak : (selected?.peakDbfs ?? FLOOR);
    return { db, kind: rangeLabel(db) };
  }, [recording, meter.peak, selected]);

  const download = async (take: Take) => {
    const blob = await getBlob(take.id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const ext = blob.type.includes("wav") ? "wav" : "webm";
    a.download = `${take.name.replace(/[^\w\- ]+/g, "").trim() || "take"}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const remove = async (id: string) => {
    if (selectedId === id) stopPlayback();
    await deleteTake(id);
    const rows = await listTakes();
    setTakes(rows);
    setSelectedId(rows[0]?.id ?? null);
  };

  const commitName = async (id: string) => {
    const name = draftName.trim();
    setEditing(null);
    if (!name) return;
    await renameTake(id, name);
    setTakes(await listTakes());
  };

  const jlab = devices.some((d) => /jlab|jbuds|talk/i.test(d.label));

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-end justify-between gap-4 px-4 py-5 sm:px-6">
          <div>
            <p className="text-xs tracking-[0.18em] text-primary uppercase">JBuds Talk · piano desk</p>
            <h1 className="font-display text-4xl leading-none text-fg sm:text-5xl">Open Lid</h1>
          </div>
          <p className="hidden max-w-xs text-right text-sm text-muted sm:block">
            Record the piano, keep every take, and see when the level leaves the recommended band.
          </p>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[300px_1fr]">
        <aside className="flex flex-col gap-4">
          <section className="rounded-xl bg-surface p-4 ring-1 ring-border">
            <label className="text-xs tracking-wide text-muted uppercase" htmlFor="input-device">
              Microphone
            </label>
            <select
              id="input-device"
              className="mt-2 w-full rounded-lg bg-bg px-3 py-3 text-sm text-fg ring-1 ring-border"
              value={deviceId}
              disabled={recording}
              onChange={(e) => setDeviceId(e.target.value)}
            >
              {devices.length === 0 && <option value="">No inputs yet — arm the mic</option>}
              {devices.map((d) => (
                <option key={d.id || d.label} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-muted">
              {jlab
                ? "JLab input found. Set the hardware dial to Stereo for width, or Cardioid if the room is noisy."
                : "Plug in the JBuds Talk, then arm the mic so the browser can list it."}
            </p>
          </section>

          <Meter peak={meter.peak} rms={meter.rms} active={recording || playing} />

          <section className="rounded-xl bg-surface p-4 ring-1 ring-border">
            <div className="mb-2 flex items-center gap-2 text-sm">
              <Headphones className="size-4 text-primary" aria-hidden />
              <span>Zero-latency monitor</span>
            </div>
            <p className="text-xs leading-relaxed text-muted">
              Plug closed-back headphones into the mic’s 3.5 mm jack and listen there. This page’s meter is for
              level, not for playing along — computer monitoring adds delay. Turn speakers off so they don’t leak
              into the capsule. Gain lives on the mic (green LED); aim peaks inside −24 to −6 dBFS.
            </p>
          </section>
        </aside>

        <section className="flex min-w-0 flex-col gap-4">
          <div className="rounded-xl bg-surface p-3 ring-1 ring-border sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs tracking-wide text-muted uppercase">
                  {recording ? "Recording" : selected ? "Take" : "Ready"}
                </p>
                <p className="font-display text-xl">
                  {recording ? "Listening to the room" : (selected?.name ?? "No take selected")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-1 text-xs tabular ${
                    badge.kind === "sweet"
                      ? "bg-good/15 text-good"
                      : badge.kind === "hot" || badge.kind === "clip" || badge.kind === "quiet"
                        ? "bg-hot/15 text-hot"
                        : "bg-surface-2 text-muted"
                  }`}
                >
                  Peak {formatDb(recording ? meter.peak : (selected?.peakDbfs ?? FLOOR))} dBFS
                </span>
                <span className="tabular text-sm text-muted">
                  {recording
                    ? formatClock(elapsed)
                    : selected
                      ? formatClock(playing ? progress * selected.duration : selected.duration)
                      : "0:00"}
                </span>
              </div>
            </div>

            <Waveform
              peaks={shownPeaks}
              progress={shownProgress}
              liveDb={playing ? playDb : null}
            />

            <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block size-2 rounded-full bg-ink" /> silence
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block size-2 rounded-full bg-wave" /> −24 to −6
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="inline-block size-2 rounded-full bg-hot" /> quiet or hot
              </span>
            </div>

            {error && (
              <p className="mt-3 rounded-lg bg-hot/10 px-3 py-2 text-sm text-hot" role="alert">
                {error}
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {recording ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-hot px-5 text-sm font-medium text-fg"
                >
                  <Square className="size-4" aria-hidden />
                  Stop
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startRecording()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-ink"
                >
                  <Mic className="size-4" aria-hidden />
                  Record piano
                </button>
              )}
              <button
                type="button"
                disabled={!selected || recording}
                onClick={() => void playSelected()}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface-2 px-5 text-sm text-fg ring-1 ring-border disabled:opacity-40"
              >
                {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
                {playing ? "Pause" : "Play"}
              </button>
            </div>
          </div>

          <ul className="flex flex-col gap-2">
            {takes.map((take) => {
              const kind = rangeLabel(take.peakDbfs);
              const active = take.id === selectedId;
              return (
                <li key={take.id}>
                  <div
                    className={`flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 ring-1 ${
                      active ? "bg-surface-2 ring-primary/50" : "bg-surface ring-border"
                    }`}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 py-2 text-left"
                      onClick={() => {
                        if (take.id !== selectedId) {
                          stopPlayback();
                          setSelectedId(take.id);
                        }
                      }}
                    >
                      {editing === take.id ? (
                        <input
                          autoFocus
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={() => void commitName(take.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") void commitName(take.id);
                            if (e.key === "Escape") setEditing(null);
                          }}
                          className="w-full rounded-md bg-bg px-2 py-1 text-sm text-fg ring-1 ring-border"
                        />
                      ) : (
                        <span className="block truncate text-sm">{take.name}</span>
                      )}
                      <span className="mt-0.5 block text-xs text-muted tabular">
                        {formatClock(take.duration)} · peak {formatDb(take.peakDbfs)} dBFS ·{" "}
                        {kind === "sweet" ? "in range" : kind === "silence" ? "very quiet" : kind}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Rename ${take.name}`}
                      className="inline-flex size-11 items-center justify-center rounded-lg text-muted hover:text-fg"
                      onClick={() => {
                        setEditing(take.id);
                        setDraftName(take.name);
                      }}
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Download ${take.name}`}
                      className="inline-flex size-11 items-center justify-center rounded-lg text-muted hover:text-fg"
                      onClick={() => void download(take)}
                    >
                      <Download className="size-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${take.name}`}
                      className="inline-flex size-11 items-center justify-center rounded-lg text-muted hover:text-hot"
                      onClick={() => void remove(take.id)}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    </div>
  );
}

function formatClock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}
