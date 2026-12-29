const RANGE_LOW = -24;
const RANGE_HIGH = -6;
const SILENCE = -50;
const FLOOR = -60;
const BUCKET = 1024;
const DB_NAME = "open-lid";
const STORE = "takes";

const $ = (id) => document.getElementById(id);

function ampToDbfs(amp) {
  if (amp <= 1e-8) return FLOOR;
  return Math.max(FLOOR, 20 * Math.log10(amp));
}

function outOfRange(db) {
  if (db <= SILENCE) return 0;
  if (db >= RANGE_LOW && db <= RANGE_HIGH) return 0;
  if (db > RANGE_HIGH) return Math.min(1, (db - RANGE_HIGH) / 6);
  return Math.min(1, (RANGE_LOW - db) / 18);
}

function rangeLabel(db) {
  if (db <= SILENCE) return "silence";
  if (db < RANGE_LOW) return "quiet";
  if (db > RANGE_HIGH) return "hot";
  return "sweet";
}

function smoothFactors(arr, win = 8) {
  const n = arr.length;
  const out = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, i - win); j <= Math.min(n - 1, i + win); j++) {
      s += arr[j];
      c++;
    }
    out[i] = s / c;
  }
  return out;
}

function formatDb(db) {
  if (!Number.isFinite(db) || db <= FLOOR) return "—";
  return db.toFixed(1);
}

function peakOf(buf) {
  let peak = 0, sum = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i]);
    if (a > peak) peak = a;
    sum += buf[i] * buf[i];
  }
  return { peak, rms: Math.sqrt(sum / buf.length) };
}

function peakDbfsOf(peaks) {
  let m = 0;
  for (const p of peaks) if (p > m) m = p;
  return ampToDbfs(m);
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function listTakes() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    req.onsuccess = () => {
      const rows = (req.result || []).map(({ blob, ...meta }) => meta);
      rows.sort((a, b) => b.createdAt - a.createdAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

async function getBlob(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readonly").objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result?.blob ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function saveTake(take, blob) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readwrite").objectStore(STORE).put({ ...take, blob });
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function renameTake(id, name) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const get = store.get(id);
    get.onsuccess = () => {
      const row = get.result;
      if (!row) return;
      row.name = name;
      store.put(row);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteTake(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE, "readwrite").objectStore(STORE).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

function encodeWav(samples, sampleRate) {
  const n = samples.length;
  const buffer = new ArrayBuffer(44 + n * 2);
  const view = new DataView(buffer);
  const writeStr = (offset, s) => {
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

function synthLevelDemo(sampleRate = 48000) {
  const seconds = 12;
  const samples = new Float32Array(sampleRate * seconds);
  const phrase = (start, dur, gain, freqs) => {
    const a0 = Math.floor(start * sampleRate);
    const n = Math.floor(dur * sampleRate);
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, t / 0.05) * Math.min(1, (dur - t) / 0.2);
      let s = 0;
      for (const f of freqs) s += Math.sin(2 * Math.PI * f * t);
      samples[a0 + i] += (s / freqs.length) * env * gain;
    }
  };
  phrase(0.5, 3, 0.03, [220, 330]);
  phrase(4, 3.5, 0.18, [261.63, 329.63, 392]);
  phrase(8, 3.5, 0.65, [293.66, 369.99, 440]);
  const peaks = [];
  for (let i = 0; i < samples.length; i += BUCKET) {
    let m = 0;
    for (let j = i; j < Math.min(samples.length, i + BUCKET); j++) m = Math.max(m, Math.abs(samples[j]));
    peaks.push(m);
  }
  return { samples, peaks };
}

function mix(a, b, t) {
  const u = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
}

const COLORS = {
  ink: [106, 94, 82],
  wave: [228, 196, 138],
  hot: [225, 90, 74],
  fg: "#f3eadf",
  border: "#3a332c",
  muted: "#a89888",
};

function drawWaveform(canvas, peaks, progress = 0) {
  const parent = canvas.parentElement;
  if (!parent) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = parent.clientWidth;
  const h = 168;
  canvas.width = Math.max(1, Math.floor(w * dpr));
  canvas.height = Math.max(1, Math.floor(h * dpr));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, h / 2);
  ctx.lineTo(w, h / 2);
  ctx.stroke();
  if (!peaks.length) {
    ctx.fillStyle = COLORS.muted;
    ctx.font = "500 14px Outfit, sans-serif";
    ctx.fillText("Arm the microphone, then record a take.", 16, h / 2 - 10);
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
    const base = db <= SILENCE ? COLORS.ink : COLORS.wave;
    ctx.fillStyle = mix(base, COLORS.hot, factors[i]);
    const x = i * gap;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(x, mid - bh / 2, barW, bh, 1);
      ctx.fill();
    } else {
      ctx.fillRect(x, mid - bh / 2, barW, bh);
    }
  }
  if (progress > 0 && progress < 1) {
    const x = progress * w;
    ctx.strokeStyle = COLORS.fg;
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x, h - 6);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

const state = {
  devices: [],
  deviceId: "",
  takes: [],
  selectedId: null,
  recording: false,
  playing: false,
  armed: false,
  livePeaks: [],
  meter: { peak: FLOOR, rms: FLOOR },
  progress: 0,
  playDb: null,
  elapsed: 0,
  editing: null,
};

const refs = {
  stream: null,
  rec: null,
  chunks: [],
  ctx: null,
  raf: 0,
  peaks: [],
  bucket: [],
  startedAt: 0,
  audio: null,
  playCtx: null,
  analyser: null,
  playRaf: 0,
  url: null,
};

function selected() {
  return state.takes.find((t) => t.id === state.selectedId) ?? null;
}

function setError(msg) {
  const el = $("error");
  if (!msg) {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.textContent = msg;
  el.classList.remove("hidden");
}

function floorToPct(db) {
  return ((Math.min(0, Math.max(FLOOR, db)) - FLOOR) / (0 - FLOOR)) * 100;
}

function updateMeterUI(active) {
  const peakEl = $("peak-db");
  const rmsEl = $("rms-db");
  const peak = state.meter.peak;
  const rms = state.meter.rms;
  peakEl.textContent = active ? formatDb(peak) : "—";
  peakEl.className = "meter-value" + (active ? ` ${rangeLabel(peak)}` : "");
  rmsEl.textContent = active ? formatDb(rms) : "—";
  $("rms-bar").style.width = `${active ? floorToPct(rms) : 0}%`;
  $("peak-mark").style.left = `${active ? floorToPct(peak) : 0}%`;
}

function updateStage() {
  const take = selected();
  const peaks = state.recording ? state.livePeaks : take?.peaks ?? [];
  const progress = state.recording ? 0 : state.progress;
  drawWaveform($("wave"), peaks, progress);
  $("stage-label").textContent = state.recording
    ? "Recording"
    : state.armed
      ? "Armed"
      : take
        ? "Take"
        : "Ready";
  $("stage-name").textContent = state.recording
    ? "Listening to the room"
    : state.armed && !take
      ? "Mic live — check the meter, then record"
      : take?.name ?? "No take selected";
  const badgeDb =
    state.recording || state.armed ? state.meter.peak : take?.peakDbfs ?? FLOOR;
  const badge = $("peak-badge");
  badge.textContent = `Peak ${formatDb(badgeDb)} dBFS`;
  badge.className = `badge ${rangeLabel(badgeDb)}`;
  $("clock").textContent = state.recording
    ? formatTime(state.elapsed)
    : take
      ? formatTime(take.duration * (state.progress || 0))
      : "0:00";
  $("btn-play").disabled = !take || state.recording;
  const chip = $("live-chip");
  if ((state.recording || state.playing) && peaks.length) {
    chip.classList.remove("hidden");
    const db = state.recording ? state.meter.peak : state.playDb ?? badgeDb;
    chip.textContent = `${formatDb(db)} dBFS`;
  } else {
    chip.classList.add("hidden");
  }
}

function formatTime(s) {
  s = Math.max(0, s || 0);
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function renderTakes() {
  const list = $("takes");
  list.innerHTML = "";
  for (const take of state.takes) {
    const li = document.createElement("li");
    li.className = "take" + (take.id === state.selectedId ? " active" : "");
    const main = document.createElement("button");
    main.type = "button";
    main.className = "take-main";
    main.innerHTML = `<span class="take-name"></span><span class="take-meta"></span>`;
    main.querySelector(".take-name").textContent = take.name;
    main.querySelector(".take-meta").textContent =
      `${formatTime(take.duration)} · peak ${formatDb(take.peakDbfs)} dBFS`;
    main.addEventListener("click", () => {
      state.selectedId = take.id;
      stopPlayback();
      renderTakes();
      updateStage();
    });
    li.appendChild(main);
    const ren = document.createElement("button");
    ren.type = "button";
    ren.className = "icon-btn";
    ren.title = "Rename";
    ren.textContent = "✎";
    ren.addEventListener("click", async () => {
      const name = prompt("Rename take", take.name);
      if (!name || !name.trim()) return;
      await renameTake(take.id, name.trim());
      state.takes = await listTakes();
      renderTakes();
      updateStage();
    });
    const dl = document.createElement("button");
    dl.type = "button";
    dl.className = "icon-btn";
    dl.title = "Download";
    dl.textContent = "↓";
    dl.addEventListener("click", async () => {
      const blob = await getBlob(take.id);
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${take.name.replace(/[^\w.-]+/g, "_")}.${blob.type.includes("wav") ? "wav" : "webm"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    const del = document.createElement("button");
    del.type = "button";
    del.className = "icon-btn danger";
    del.title = "Delete";
    del.textContent = "✕";
    del.addEventListener("click", async () => {
      if (!confirm(`Delete “${take.name}”?`)) return;
      await deleteTake(take.id);
      state.takes = await listTakes();
      if (state.selectedId === take.id) state.selectedId = state.takes[0]?.id ?? null;
      renderTakes();
      updateStage();
    });
    li.appendChild(ren);
    li.appendChild(dl);
    li.appendChild(del);
    list.appendChild(li);
  }
}
