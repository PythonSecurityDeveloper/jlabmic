const RANGE_LOW = -24;
const RANGE_HIGH = -6;
const SILENCE = -50;
const FLOOR = -60;
const BUCKET = 1024;
const DB_NAME = "open-lid";
const STORE = "takes";

const $ = (id) => document.getElementById(id);

function dbToLinear(db) {
  return Math.pow(10, db / 20);
}

function sampleToDb(s) {
  const a = Math.abs(s);
  if (a < 1e-10) return FLOOR;
  return Math.max(FLOOR, 20 * Math.log10(a));
}

function outOfRange(db) {
  if (db <= SILENCE) return 0;
  if (db < RANGE_LOW) return Math.min(1, (RANGE_LOW - db) / 18);
  if (db > RANGE_HIGH) return Math.min(1, (db - RANGE_HIGH) / 6);
  return 0;
}

function rangeLabel(db) {
  if (db <= SILENCE) return "silent";
  if (db < RANGE_LOW) return "quiet";
  if (db > RANGE_HIGH) return "hot";
  return "sweet";
}

function smoothFactors(factors, alpha = 0.18) {
  if (!factors.length) return factors;
  const out = new Float32Array(factors.length);
  out[0] = factors[0];
  for (let i = 1; i < factors.length; i++) {
    out[i] = out[i - 1] * (1 - alpha) + factors[i] * alpha;
  }
  for (let i = factors.length - 2; i >= 0; i--) {
    out[i] = out[i] * 0.55 + out[i + 1] * 0.45;
  }
  return out;
}

function lerpColor(a, b, t) {
  const parse = (hex) => {
    const h = hex.replace("#", "");
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  };
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const bl = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r},${g},${bl})`;
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbAll() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(take) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(take);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function encodeWav(samples, sampleRate) {
  const n = samples.length;
  const buffer = new ArrayBuffer(44 + n * 2);
  const view = new DataView(buffer);
  const writeStr = (o, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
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

function synthLevelDemo() {
  const sr = 44100;
  const total = Math.floor(sr * 9);
  const samples = new Float32Array(total);
  const phrases = [
    { start: 0.4, dur: 2.2, gain: 0.04, freq: 220 },
    { start: 3.0, dur: 2.6, gain: 0.18, freq: 261.63 },
    { start: 6.0, dur: 2.4, gain: 0.72, freq: 329.63 },
  ];
  for (const p of phrases) {
    const a0 = Math.floor(p.start * sr);
    const n = Math.floor(p.dur * sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const env =
        Math.min(1, t / 0.08) * Math.min(1, (p.dur - t) / 0.35);
      const s =
        Math.sin(2 * Math.PI * p.freq * t) * 0.55 +
        Math.sin(2 * Math.PI * p.freq * 2 * t) * 0.25 +
        Math.sin(2 * Math.PI * p.freq * 3 * t) * 0.12;
      samples[a0 + i] += s * env * p.gain;
    }
  }
  return { samples, sampleRate: sr, blob: encodeWav(samples, sr) };
}

function peaksFromSamples(samples) {
  const n = Math.ceil(samples.length / BUCKET);
  const peaks = new Float32Array(n);
  const factors = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let m = 0;
    const start = i * BUCKET;
    const end = Math.min(samples.length, start + BUCKET);
    for (let j = start; j < end; j++) {
      const a = Math.abs(samples[j]);
      if (a > m) m = a;
    }
    peaks[i] = m;
    factors[i] = outOfRange(sampleToDb(m));
  }
  return { peaks, factors: smoothFactors(factors) };
}

async function decodePeaks(blob) {
  const ctx = new AudioContext();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const ch = buf.getChannelData(0);
    return peaksFromSamples(ch);
  } finally {
    await ctx.close();
  }
}

let takes = [];
let selectedId = null;
let mediaStream = null;
let mediaRecorder = null;
let recChunks = [];
let audioCtx = null;
let analyser = null;
let sourceNode = null;
let meterRaf = 0;
let playAudio = null;
let playCtx = null;
let playAnalyser = null;
let playSource = null;
let playRaf = 0;
let playStart = 0;
let playDuration = 0;
let isRecording = false;
let isPlaying = false;
let livePeaks = null;
let liveFactors = null;
let livePeakDb = FLOOR;
let liveRmsDb = FLOOR;

function showError(msg) {
  const el = $("error");
  if (!msg) {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.classList.remove("hidden");
  el.textContent = msg;
}

async function refreshDevices() {
  const sel = $("device");
  const devices = await navigator.mediaDevices.enumerateDevices();
  const inputs = devices.filter((d) => d.kind === "audioinput");
  const prev = sel.value;
  sel.innerHTML = "";
  const prefer = (label) =>
    /jlab|jbuds|talk/i.test(label || "") ? 0 : 1;
  inputs.sort((a, b) => prefer(a.label) - prefer(b.label));
  for (const d of inputs) {
    const opt = document.createElement("option");
    opt.value = d.deviceId;
    opt.textContent = d.label || `Mic ${d.deviceId.slice(0, 6)}`;
    sel.appendChild(opt);
  }
  if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
  $("device-hint").textContent = inputs.length
    ? "Prefer the JBuds Talk entry if listed."
    : "Allow mic access, then plug in the JBuds Talk.";
}

async function getStream() {
  const deviceId = $("device").value || undefined;
  const constraints = {
    audio: {
      deviceId: deviceId ? { exact: deviceId } : undefined,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
    },
  };
  return navigator.mediaDevices.getUserMedia(constraints);
}

function stopMeter() {
  if (meterRaf) cancelAnimationFrame(meterRaf);
  meterRaf = 0;
}

function updateMeterUI(live) {
  const peakEl = $("peak-db");
  const rmsEl = $("rms-db");
  const rmsBar = $("rms-bar");
  const peakMark = $("peak-mark");
  const badge = $("peak-badge");
  const db = live ? livePeakDb : FLOOR;
  const rms = live ? liveRmsDb : FLOOR;
  const fmt = (v) => (v <= FLOOR + 0.5 ? "—" : v.toFixed(1));
  peakEl.textContent = fmt(db);
  rmsEl.textContent = fmt(rms);
  const toPct = (v) => {
    const clamped = Math.max(FLOOR, Math.min(0, v));
    return ((clamped - FLOOR) / -FLOOR) * 100;
  };
  rmsBar.style.width = `${toPct(rms)}%`;
  peakMark.style.left = `${toPct(db)}%`;
  badge.textContent = `Peak ${fmt(db)} dBFS`;
  const hot = outOfRange(db) > 0.15;
  badge.classList.toggle("hot", hot);
}

function meterLoop() {
  if (!analyser) return;
  const buf = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buf);
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
    sum += buf[i] * buf[i];
  }
  livePeakDb = sampleToDb(peak);
  liveRmsDb = sampleToDb(Math.sqrt(sum / buf.length));
  updateMeterUI(true);
  if (isRecording && livePeaks) {
    // accumulate crude live envelope for canvas
  }
  drawWave();
  meterRaf = requestAnimationFrame(meterLoop);
}

async function armMic() {
  showError("");
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
  if (audioCtx) {
    await audioCtx.close().catch(() => undefined);
    audioCtx = null;
  }
  mediaStream = await getStream();
  await refreshDevices();
  audioCtx = new AudioContext();
  sourceNode = audioCtx.createMediaStreamSource(mediaStream);
  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  sourceNode.connect(analyser);
  stopMeter();
  meterLoop();
}

function drawWave() {
  const canvas = $("wave");
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const mid = h / 2;
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--color-ink") || "#3a342c";
  ctx.fillRect(0, mid - 0.5, w, 1);

  const take = takes.find((t) => t.id === selectedId);
  let peaks = take?.peaks;
  let factors = take?.factors;
  let playhead = null;

  if (isPlaying && playDuration > 0) {
    playhead = Math.min(1, (performance.now() - playStart) / (playDuration * 1000));
  }

  if ((!peaks || !peaks.length) && !isRecording) {
    const chip = $("live-chip");
    chip.classList.add("hidden");
    return;
  }

  if (isRecording) {
    // simple live level as center bar color
    const t = outOfRange(livePeakDb);
    const color = lerpColor("#c4a574", "#e85d4c", t);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    const amp = Math.min(0.92, dbToLinear(livePeakDb) * 4);
    ctx.beginPath();
    ctx.moveTo(w * 0.05, mid - amp * mid * 0.9);
    ctx.lineTo(w * 0.05, mid + amp * mid * 0.9);
    ctx.stroke();
    const chip = $("live-chip");
    chip.classList.remove("hidden");
    chip.textContent = `${livePeakDb.toFixed(1)} dBFS · ${rangeLabel(livePeakDb)}`;
    chip.style.color = color;
    return;
  }

  const n = peaks.length;
  const step = w / Math.max(1, n - 1);
  const ink = getComputedStyle(document.documentElement).getPropertyValue("--color-ink").trim() || "#3a342c";
  const wave = getComputedStyle(document.documentElement).getPropertyValue("--color-wave").trim() || "#c4a574";
  const hot = getComputedStyle(document.documentElement).getPropertyValue("--color-hot").trim() || "#e85d4c";

  for (let i = 0; i < n; i++) {
    const x = i * step;
    const amp = Math.min(0.95, peaks[i] * 3.2);
    const y0 = mid - amp * mid;
    const y1 = mid + amp * mid;
    const f = factors ? factors[i] : 0;
    ctx.strokeStyle = lerpColor(wave, hot, f);
    ctx.globalAlpha = 0.35 + peaks[i] * 0.65;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (playhead != null) {
    const x = playhead * w;
    ctx.strokeStyle = "#f0e6d4";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.lineTo(x, h - 4);
    ctx.stroke();
    const chip = $("live-chip");
    chip.classList.remove("hidden");
    const idx = Math.min(n - 1, Math.floor(playhead * n));
    const db = sampleToDb(peaks[idx] || 0);
    chip.textContent = `${db.toFixed(1)} dBFS · ${rangeLabel(db)}`;
    chip.style.left = `${Math.min(92, Math.max(4, playhead * 100))}%`;
    chip.style.color = lerpColor(wave, hot, factors?.[idx] || 0);
  } else {
    $("live-chip").classList.add("hidden");
  }
}

function updateStage() {
  const take = takes.find((t) => t.id === selectedId);
  $("stage-label").textContent = isRecording
    ? "Recording"
    : isPlaying
      ? "Playing"
      : take
        ? "Take"
        : "Ready";
  $("stage-name").textContent = take?.name || (isRecording ? "Live" : "No take selected");
  $("btn-play").disabled = !take || isRecording;
  $("clock").textContent = take
    ? formatTime(take.duration || 0)
    : isRecording
      ? "…"
      : "0:00";
  drawWave();
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function renderTakes() {
  const ul = $("takes");
  ul.innerHTML = "";
  const sorted = [...takes].sort((a, b) => (b.created || 0) - (a.created || 0));
  for (const t of sorted) {
    const li = document.createElement("li");
    li.className = "take" + (t.id === selectedId ? " selected" : "");
    li.innerHTML = `
      <button type="button" class="take-main" data-id="${t.id}">
        <span class="take-name">${escapeHtml(t.name)}</span>
        <span class="take-meta">${formatTime(t.duration || 0)} · peak ${t.peakDb?.toFixed?.(1) ?? "—"} dBFS</span>
      </button>
      <div class="take-actions">
        <button type="button" class="btn-icon" data-act="rename" data-id="${t.id}" title="Rename">✎</button>
        <button type="button" class="btn-icon" data-act="dl" data-id="${t.id}" title="Download">↓</button>
        <button type="button" class="btn-icon" data-act="del" data-id="${t.id}" title="Delete">✕</button>
      </div>`;
    ul.appendChild(li);
  }
  ul.onclick = async (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const id = btn.dataset.id;
    const act = btn.dataset.act;
    if (!act) {
      selectedId = id;
      renderTakes();
      updateStage();
      return;
    }
    const take = takes.find((x) => x.id === id);
    if (!take) return;
    if (act === "del") {
      await idbDelete(id);
      takes = takes.filter((x) => x.id !== id);
      if (selectedId === id) selectedId = takes[0]?.id || null;
      renderTakes();
      updateStage();
    } else if (act === "dl") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(take.blob);
      a.download = `${take.name.replace(/[^\w.-]+/g, "_")}.${take.blob.type.includes("wav") ? "wav" : "webm"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } else if (act === "rename") {
      const name = prompt("Rename take", take.name);
      if (name && name.trim()) {
        take.name = name.trim();
        await idbPut(take);
        renderTakes();
        updateStage();
      }
    }
  };
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function startRecord() {
  showError("");
  try {
    if (!mediaStream) await armMic();
    if (isPlaying) stopPlay();
    recChunks = [];
    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";
    mediaRecorder = new MediaRecorder(mediaStream, { mimeType: mime, audioBitsPerSecond: 192000 });
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size) recChunks.push(e.data);
    };
    mediaRecorder.onstop = async () => {
      isRecording = false;
      $("btn-record").textContent = "Record piano";
      const blob = new Blob(recChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      const { peaks, factors } = await decodePeaks(blob);
      let peakDb = FLOOR;
      for (const p of peaks) peakDb = Math.max(peakDb, sampleToDb(p));
      const duration = peaks.length * (BUCKET / 44100);
      const take = {
        id: crypto.randomUUID(),
        name: `Take ${takes.length + 1}`,
        created: Date.now(),
        duration,
        peakDb,
        peaks: Array.from(peaks),
        factors: Array.from(factors),
        blob,
      };
      takes.push(take);
      await idbPut(take);
      selectedId = take.id;
      renderTakes();
      updateStage();
      updateMeterUI(true);
    };
    mediaRecorder.start(250);
    isRecording = true;
    $("btn-record").textContent = "Stop";
    updateStage();
  } catch (err) {
    showError(err?.message || String(err));
  }
}

function stopRecord() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
}

async function startPlay() {
  const take = takes.find((t) => t.id === selectedId);
  if (!take?.blob) return;
  stopPlay();
  playAudio = new Audio(URL.createObjectURL(take.blob));
  playCtx = new AudioContext();
  const src = playCtx.createMediaElementSource(playAudio);
  playAnalyser = playCtx.createAnalyser();
  playAnalyser.fftSize = 2048;
  src.connect(playAnalyser);
  playAnalyser.connect(playCtx.destination);
  playDuration = take.duration || 0;
  playStart = performance.now();
  isPlaying = true;
  $("btn-play").textContent = "Stop";
  updateStage();
  const loop = () => {
    if (!isPlaying) return;
    const buf = new Float32Array(playAnalyser.fftSize);
    playAnalyser.getFloatTimeDomainData(buf);
    let peak = 0;
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const a = Math.abs(buf[i]);
      if (a > peak) peak = a;
      sum += buf[i] * buf[i];
    }
    livePeakDb = sampleToDb(peak);
    liveRmsDb = sampleToDb(Math.sqrt(sum / buf.length));
    updateMeterUI(true);
    drawWave();
    if (playAudio.ended || playAudio.paused) {
      stopPlay();
      return;
    }
    playRaf = requestAnimationFrame(loop);
  };
  playAudio.onended = () => stopPlay();
  await playAudio.play();
  playRaf = requestAnimationFrame(loop);
}

function stopPlay() {
  isPlaying = false;
  if (playRaf) cancelAnimationFrame(playRaf);
  playRaf = 0;
  if (playAudio) {
    playAudio.pause();
    URL.revokeObjectURL(playAudio.src);
    playAudio = null;
  }
  if (playCtx) {
    playCtx.close().catch(() => undefined);
    playCtx = null;
  }
  $("btn-play").textContent = "Play";
  updateMeterUI(!!analyser);
  updateStage();
}

async function ensureDemo() {
  if (takes.length) return;
  const { blob, samples, sampleRate } = synthLevelDemo();
  const { peaks, factors } = peaksFromSamples(samples);
  let peakDb = FLOOR;
  for (const p of peaks) peakDb = Math.max(peakDb, sampleToDb(p));
  const take = {
    id: "demo",
    name: "Demo (quiet → sweet → hot)",
    created: Date.now() - 1,
    duration: samples.length / sampleRate,
    peakDb,
    peaks: Array.from(peaks),
    factors: Array.from(factors),
    blob,
  };
  takes.push(take);
  await idbPut(take);
  selectedId = take.id;
}

async function boot() {
  try {
    takes = await idbAll();
  } catch {
    takes = [];
  }
  await ensureDemo();
  if (!selectedId && takes.length) selectedId = takes[0].id;

  $("btn-record").onclick = () => {
    if (isRecording) stopRecord();
    else void startRecord();
  };
  $("btn-play").onclick = () => {
    if (isPlaying) stopPlay();
    else void startPlay();
  };
  $("device").onchange = () => {
    void armMic().catch((e) => showError(e?.message || String(e)));
  };

  try {
    await navigator.mediaDevices.getUserMedia({ audio: true });
    await refreshDevices();
  } catch {
    $("device-hint").textContent = "Mic permission needed to list devices and record.";
  }

  navigator.mediaDevices?.addEventListener?.("devicechange", () => {
    void refreshDevices().catch(() => undefined);
  });

  renderTakes();
  updateMeterUI(false);
  updateStage();
  window.addEventListener("resize", () => updateStage());
}

boot();
