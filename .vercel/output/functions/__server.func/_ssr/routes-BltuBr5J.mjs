import { r as __toESM } from "../_runtime.mjs";
import { Wt as require_react, y as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { a as Pencil, c as Headphones, i as Play, l as Download, n as Trash2, o as Pause, r as Square, s as Mic } from "../_libs/lucide-react.mjs";
// node_modules/.nitro/vite/services/ssr/assets/routes-BltuBr5J.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function ampToDbfs(amp) {
	if (amp <= 1e-8) return -60;
	return Math.max(-60, 20 * Math.log10(amp));
}
/** 0 = inside the recommended band, 1 = fully out (hot or too quiet). Silence is 0. */
function outOfRange(db) {
	if (db <= -50) return 0;
	if (db >= -24 && db <= -6) return 0;
	if (db > -6) return Math.min(1, (db - -6) / 6);
	return Math.min(1, (-24 - db) / 26);
}
function smoothFactors(values, radius = 6) {
	if (values.length === 0) return [];
	const out = new Array(values.length);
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
function peakOf(samples) {
	let peak = 0;
	let sum = 0;
	for (let i = 0; i < samples.length; i++) {
		const a = Math.abs(samples[i]);
		if (a > peak) peak = a;
		sum += samples[i] * samples[i];
	}
	const rms = Math.sqrt(sum / Math.max(1, samples.length));
	return {
		peak,
		rms
	};
}
function formatDb(db) {
	if (db <= -59.95) return "−∞";
	const rounded = Math.round(db * 10) / 10;
	return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(1)}`;
}
function rangeLabel(db) {
	if (db <= -50) return "silence";
	if (db >= -.3) return "clip";
	if (db > -6) return "hot";
	if (db < -24) return "quiet";
	return "sweet";
}
function Meter({ peak, rms, active }) {
	const peakClamped = Math.min(0, Math.max(-60, peak));
	const rmsClamped = Math.min(0, Math.max(-60, rms));
	const toPct = (db) => (db - -60) / 60 * 100;
	const kind = rangeLabel(peak);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-xl bg-surface p-4 ring-1 ring-border",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mb-3 flex items-baseline justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs tracking-wide text-muted uppercase",
					children: "Level"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: `font-display text-2xl tabular ${active ? kind === "sweet" ? "text-good" : kind === "hot" || kind === "clip" || kind === "quiet" ? "text-hot" : "text-muted" : "text-muted"}`,
					children: [active ? formatDb(peak) : "—", /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "ml-1 font-sans text-xs text-muted",
						children: "dBFS pk"
					})]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "relative h-3 overflow-hidden rounded-full bg-bg",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "absolute inset-y-0 bg-good/25",
						style: {
							left: `${toPct(-24)}%`,
							width: `${toPct(-6) - toPct(-24)}%`
						}
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "absolute inset-y-0 left-0 bg-wave/80 transition-[width] duration-75",
						style: { width: `${active ? toPct(rmsClamped) : 0}%` }
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
						className: "absolute top-0 bottom-0 w-0.5 bg-fg",
						style: { left: `${active ? toPct(peakClamped) : 0}%` }
					})
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mt-2 flex justify-between text-[11px] text-muted tabular",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: -60 }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "text-good",
						children: [
							-24,
							" to ",
							-6
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "0" })
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-2 text-xs text-muted",
				children: [
					"RMS ",
					active ? formatDb(rms) : "—",
					" · sweet spot is the green band. Below ",
					-24,
					" or above ",
					-6,
					" the waveform eases toward red."
				]
			})
		]
	});
}
function readColor(name, fallback) {
	if (typeof document === "undefined") return fallback;
	return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
function parseHex(hex) {
	const h = hex.replace("#", "").trim();
	if (h.length < 6) return [
		228,
		196,
		138
	];
	return [
		parseInt(h.slice(0, 2), 16),
		parseInt(h.slice(2, 4), 16),
		parseInt(h.slice(4, 6), 16)
	];
}
function mix(a, b, t) {
	const u = Math.max(0, Math.min(1, t));
	return `rgb(${Math.round(a[0] + (b[0] - a[0]) * u)},${Math.round(a[1] + (b[1] - a[1]) * u)},${Math.round(a[2] + (b[2] - a[2]) * u)})`;
}
function Waveform({ peaks, progress = 0, liveDb = null, height = 168 }) {
	const ref = (0, import_react.useRef)(null);
	(0, import_react.useEffect)(() => {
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
			ctx.strokeStyle = readColor("--color-border", "#3a332c");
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
			const barW = Math.max(1, gap * .72);
			const mid = h / 2;
			for (let i = 0; i < n; i++) {
				const amp = Math.min(1, peaks[i]);
				const bh = Math.max(1.5, amp * (h * .92));
				ctx.fillStyle = mix(ampToDbfs(amp) <= -50 ? ink : wave, hot, factors[i]);
				const x = i * gap;
				ctx.beginPath();
				ctx.roundRect(x, mid - bh / 2, barW, bh, 1);
				ctx.fill();
			}
			if (progress > 0 && progress < 1) {
				const x = progress * w;
				ctx.strokeStyle = readColor("--color-fg", "#f3eadf");
				ctx.globalAlpha = .9;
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
	}, [
		peaks,
		progress,
		height
	]);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "relative",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("canvas", {
			ref,
			className: "block w-full",
			"aria-hidden": true
		}), liveDb !== null && progress > 0 && progress < 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
			className: "pointer-events-none absolute top-2 tabular rounded-md bg-surface/90 px-2 py-1 text-xs text-fg ring-1 ring-border",
			style: { left: `clamp(8px, calc(${progress * 100}% - 36px), calc(100% - 84px))` },
			children: liveDb <= -59.9 ? "−∞" : `${liveDb > 0 ? "+" : "−"}${Math.abs(liveDb).toFixed(1)} dB`
		})]
	});
}
var DB_NAME = "open-lid";
var STORE = "takes";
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
			const rows = req.result.map(({ blob: _blob, ...take }) => take);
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
	const row = {
		...take,
		blob
	};
	return new Promise((resolve, reject) => {
		const req = db.transaction(STORE, "readwrite").objectStore(STORE).put(row);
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
			if (!row) return resolve();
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
function peakDbfsOf(peaks) {
	let m = 0;
	for (const p of peaks) if (p > m) m = p;
	return ampToDbfs(m);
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
		view.setInt16(o, s < 0 ? s * 32768 : s * 32767, true);
		o += 2;
	}
	return new Blob([buffer], { type: "audio/wav" });
}
/** Three phrases: too quiet, in the sweet spot, then hot — so the waveform can show the color. */
function synthLevelDemo(sampleRate = 48e3) {
	const samples = new Float32Array(sampleRate * 12);
	const phrase = (start, dur, gain, freqs) => {
		const a0 = Math.floor(start * sampleRate);
		const a1 = Math.floor((start + dur) * sampleRate);
		for (let i = a0; i < a1 && i < samples.length; i++) {
			const t = (i - a0) / sampleRate;
			const env = Math.min(1, t / .03) * Math.exp(-t * 1.15);
			let s = 0;
			for (const f of freqs) s += Math.sin(2 * Math.PI * f * t);
			samples[i] += s / freqs.length * gain * env;
		}
	};
	phrase(.4, 2.4, .018, [
		261.6,
		329.6,
		392
	]);
	phrase(3.6, 2.8, .16, [
		196,
		246.9,
		293.7,
		392
	]);
	phrase(7.4, 3.2, .72, [
		130.8,
		164.8,
		196,
		261.6
	]);
	const bucket = 1024;
	const peaks = [];
	for (let i = 0; i < samples.length; i += bucket) {
		let peak = 0;
		const end = Math.min(samples.length, i + bucket);
		for (let j = i; j < end; j++) {
			const a = Math.abs(samples[j]);
			if (a > peak) peak = a;
		}
		peaks.push(peak);
	}
	return {
		samples,
		peaks
	};
}
var BUCKET = 1024;
function Studio() {
	const [devices, setDevices] = (0, import_react.useState)([]);
	const [deviceId, setDeviceId] = (0, import_react.useState)("");
	const [takes, setTakes] = (0, import_react.useState)([]);
	const [selectedId, setSelectedId] = (0, import_react.useState)(null);
	const [recording, setRecording] = (0, import_react.useState)(false);
	const [livePeaks, setLivePeaks] = (0, import_react.useState)([]);
	const [meter, setMeter] = (0, import_react.useState)({
		peak: -60,
		rms: -60
	});
	const [error, setError] = (0, import_react.useState)(null);
	const [playing, setPlaying] = (0, import_react.useState)(false);
	const [progress, setProgress] = (0, import_react.useState)(0);
	const [playDb, setPlayDb] = (0, import_react.useState)(null);
	const [editing, setEditing] = (0, import_react.useState)(null);
	const [draftName, setDraftName] = (0, import_react.useState)("");
	const [elapsed, setElapsed] = (0, import_react.useState)(0);
	const streamRef = (0, import_react.useRef)(null);
	const recRef = (0, import_react.useRef)(null);
	const chunksRef = (0, import_react.useRef)([]);
	const ctxRef = (0, import_react.useRef)(null);
	const rafRef = (0, import_react.useRef)(0);
	const peaksRef = (0, import_react.useRef)([]);
	const bucketRef = (0, import_react.useRef)([]);
	const startedAt = (0, import_react.useRef)(0);
	const audioRef = (0, import_react.useRef)(null);
	const playCtxRef = (0, import_react.useRef)(null);
	const analyserRef = (0, import_react.useRef)(null);
	const playRaf = (0, import_react.useRef)(0);
	const urlRef = (0, import_react.useRef)(null);
	const selected = takes.find((t) => t.id === selectedId) ?? null;
	const refreshDevices = (0, import_react.useCallback)(async () => {
		const inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput").map((d, i) => ({
			id: d.deviceId,
			label: d.label || `Input ${i + 1}`
		}));
		setDevices(inputs);
		setDeviceId((cur) => {
			if (cur && inputs.some((d) => d.id === cur)) return cur;
			return inputs.find((d) => /jlab|jbuds|talk/i.test(d.label))?.id || inputs[0]?.id || "";
		});
	}, []);
	const load = (0, import_react.useCallback)(async () => {
		let rows = await listTakes();
		if (rows.length === 0) {
			const demo = synthLevelDemo();
			const blob = encodeWav(demo.samples, 48e3);
			const take = {
				id: crypto.randomUUID(),
				name: "Demo · quiet, sweet, hot",
				createdAt: Date.now(),
				duration: demo.samples.length / 48e3,
				peakDbfs: peakDbfsOf(demo.peaks),
				peaks: demo.peaks,
				mime: "audio/wav"
			};
			await saveTake(take, blob);
			rows = [take];
		}
		setTakes(rows);
		setSelectedId((id) => id ?? rows[0]?.id ?? null);
	}, []);
	(0, import_react.useEffect)(() => {
		load();
		refreshDevices().catch(() => void 0);
		const onChange = () => void refreshDevices().catch(() => void 0);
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
		ctxRef.current?.close();
		ctxRef.current = null;
	};
	const tickLive = (analyser) => {
		const buf = new Float32Array(analyser.fftSize);
		const loop = () => {
			analyser.getFloatTimeDomainData(buf);
			const { peak, rms } = peakOf(buf);
			setMeter({
				peak: ampToDbfs(peak),
				rms: ampToDbfs(rms)
			});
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
			setElapsed((performance.now() - startedAt.current) / 1e3);
			rafRef.current = requestAnimationFrame(loop);
		};
		rafRef.current = requestAnimationFrame(loop);
	};
	const startRecording = async () => {
		setError(null);
		stopPlayback();
		try {
			const stream = await navigator.mediaDevices.getUserMedia({ audio: {
				deviceId: deviceId ? { exact: deviceId } : void 0,
				echoCancellation: false,
				noiseSuppression: false,
				autoGainControl: false,
				channelCount: 2
			} });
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
			const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
			const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : void 0);
			recRef.current = rec;
			rec.ondataavailable = (e) => {
				if (e.data.size) chunksRef.current.push(e.data);
			};
			rec.onstop = () => {
				(async () => {
					const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
					const peaks = peaksRef.current.slice();
					if (bucketRef.current.length) {
						let m = 0;
						for (const s of bucketRef.current) m = Math.max(m, Math.abs(s));
						peaks.push(m);
					}
					const duration = (performance.now() - startedAt.current) / 1e3;
					const take = {
						id: crypto.randomUUID(),
						name: `Piano · ${(/* @__PURE__ */ new Date()).toLocaleTimeString([], {
							hour: "numeric",
							minute: "2-digit"
						})}`,
						createdAt: Date.now(),
						duration: Math.max(.1, duration),
						peakDbfs: peakDbfsOf(peaks),
						peaks,
						mime: blob.type
					};
					await saveTake(take, blob);
					teardownStream();
					setRecording(false);
					setLivePeaks([]);
					setMeter({
						peak: -60,
						rms: -60
					});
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
			setError(msg.includes("Permission") || msg.includes("NotAllowed") ? "Microphone permission was blocked. Allow it for this page, then arm the mic again." : `Could not open the microphone. ${msg}`);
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
	const stopPlayback = (0, import_react.useCallback)(() => {
		cancelAnimationFrame(playRaf.current);
		audioRef.current?.pause();
		if (audioRef.current) audioRef.current.currentTime = 0;
		setPlaying(false);
		setProgress(0);
		setPlayDb(null);
		setMeter({
			peak: -60,
			rms: -60
		});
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
			setMeter({
				peak: db,
				rms: ampToDbfs(rms)
			});
			playRaf.current = requestAnimationFrame(loop);
		};
		playRaf.current = requestAnimationFrame(loop);
	};
	(0, import_react.useEffect)(() => () => {
		stopMeters();
		teardownStream();
		cancelAnimationFrame(playRaf.current);
		if (urlRef.current) URL.revokeObjectURL(urlRef.current);
		playCtxRef.current?.close();
	}, []);
	const shownPeaks = recording ? livePeaks : selected?.peaks ?? [];
	const shownProgress = recording ? 0 : progress;
	const badge = (0, import_react.useMemo)(() => {
		const db = recording ? meter.peak : selected?.peakDbfs ?? -60;
		return {
			db,
			kind: rangeLabel(db)
		};
	}, [
		recording,
		meter.peak,
		selected
	]);
	const download = async (take) => {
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
	const remove = async (id) => {
		if (selectedId === id) stopPlayback();
		await deleteTake(id);
		const rows = await listTakes();
		setTakes(rows);
		setSelectedId(rows[0]?.id ?? null);
	};
	const commitName = async (id) => {
		const name = draftName.trim();
		setEditing(null);
		if (!name) return;
		await renameTake(id, name);
		setTakes(await listTakes());
	};
	const jlab = devices.some((d) => /jlab|jbuds|talk/i.test(d.label));
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "min-h-dvh bg-bg text-fg",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("header", {
			className: "border-b border-border",
			children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mx-auto flex max-w-6xl items-end justify-between gap-4 px-4 py-5 sm:px-6",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-xs tracking-[0.18em] text-primary uppercase",
					children: "JBuds Talk · piano desk"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
					className: "font-display text-4xl leading-none text-fg sm:text-5xl",
					children: "Open Lid"
				})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "hidden max-w-xs text-right text-sm text-muted sm:block",
					children: "Record the piano, keep every take, and see when the level leaves the recommended band."
				})]
			})
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
			className: "mx-auto grid max-w-6xl gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[300px_1fr]",
			children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
				className: "flex flex-col gap-4",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						className: "rounded-xl bg-surface p-4 ring-1 ring-border",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: "text-xs tracking-wide text-muted uppercase",
								htmlFor: "input-device",
								children: "Microphone"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								id: "input-device",
								className: "mt-2 w-full rounded-lg bg-bg px-3 py-3 text-sm text-fg ring-1 ring-border",
								value: deviceId,
								disabled: recording,
								onChange: (e) => setDeviceId(e.target.value),
								children: [devices.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "",
									children: "No inputs yet — arm the mic"
								}), devices.map((d) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: d.id,
									children: d.label
								}, d.id || d.label))]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-2 text-xs text-muted",
								children: jlab ? "JLab input found. Set the hardware dial to Stereo for width, or Cardioid if the room is noisy." : "Plug in the JBuds Talk, then arm the mic so the browser can list it."
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Meter, {
						peak: meter.peak,
						rms: meter.rms,
						active: recording || playing
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
						className: "rounded-xl bg-surface p-4 ring-1 ring-border",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mb-2 flex items-center gap-2 text-sm",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Headphones, {
								className: "size-4 text-primary",
								"aria-hidden": true
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: "Zero-latency monitor" })]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-xs leading-relaxed text-muted",
							children: "Plug closed-back headphones into the mic’s 3.5 mm jack and listen there. This page’s meter is for level, not for playing along — computer monitoring adds delay. Turn speakers off so they don’t leak into the capsule. Gain lives on the mic (green LED); aim peaks inside −24 to −6 dBFS."
						})]
					})
				]
			}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "flex min-w-0 flex-col gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "rounded-xl bg-surface p-3 ring-1 ring-border sm:p-4",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mb-3 flex flex-wrap items-center justify-between gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "text-xs tracking-wide text-muted uppercase",
								children: recording ? "Recording" : selected ? "Take" : "Ready"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-display text-xl",
								children: recording ? "Listening to the room" : selected?.name ?? "No take selected"
							})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-center gap-2",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: `rounded-full px-2.5 py-1 text-xs tabular ${badge.kind === "sweet" ? "bg-good/15 text-good" : badge.kind === "hot" || badge.kind === "clip" || badge.kind === "quiet" ? "bg-hot/15 text-hot" : "bg-surface-2 text-muted"}`,
									children: [
										"Peak ",
										formatDb(recording ? meter.peak : selected?.peakDbfs ?? -60),
										" dBFS"
									]
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "tabular text-sm text-muted",
									children: recording ? formatClock(elapsed) : selected ? formatClock(playing ? progress * selected.duration : selected.duration) : "0:00"
								})]
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Waveform, {
							peaks: shownPeaks,
							progress: shownProgress,
							liveDb: playing ? playDb : null
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "inline-flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "inline-block size-2 rounded-full bg-ink" }), " silence"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "inline-flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "inline-block size-2 rounded-full bg-wave" }), " −24 to −6"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
									className: "inline-flex items-center gap-1.5",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("i", { className: "inline-block size-2 rounded-full bg-hot" }), " quiet or hot"]
								})
							]
						}),
						error && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-3 rounded-lg bg-hot/10 px-3 py-2 text-sm text-hot",
							role: "alert",
							children: error
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-4 flex flex-wrap gap-2",
							children: [recording ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: stopRecording,
								className: "inline-flex min-h-11 items-center gap-2 rounded-full bg-hot px-5 text-sm font-medium text-fg",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Square, {
									className: "size-4",
									"aria-hidden": true
								}), "Stop"]
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								onClick: () => void startRecording(),
								className: "inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-ink",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Mic, {
									className: "size-4",
									"aria-hidden": true
								}), "Record piano"]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
								type: "button",
								disabled: !selected || recording,
								onClick: () => void playSelected(),
								className: "inline-flex min-h-11 items-center gap-2 rounded-full bg-surface-2 px-5 text-sm text-fg ring-1 ring-border disabled:opacity-40",
								children: [playing ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pause, {
									className: "size-4",
									"aria-hidden": true
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Play, {
									className: "size-4",
									"aria-hidden": true
								}), playing ? "Pause" : "Play"]
							})]
						})
					]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
					className: "flex flex-col gap-2",
					children: takes.map((take) => {
						const kind = rangeLabel(take.peakDbfs);
						const active = take.id === selectedId;
						return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: `flex flex-wrap items-center gap-2 rounded-xl px-3 py-2 ring-1 ${active ? "bg-surface-2 ring-primary/50" : "bg-surface ring-border"}`,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									className: "min-w-0 flex-1 py-2 text-left",
									onClick: () => {
										if (take.id !== selectedId) {
											stopPlayback();
											setSelectedId(take.id);
										}
									},
									children: [editing === take.id ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										autoFocus: true,
										value: draftName,
										onChange: (e) => setDraftName(e.target.value),
										onClick: (e) => e.stopPropagation(),
										onBlur: () => void commitName(take.id),
										onKeyDown: (e) => {
											if (e.key === "Enter") commitName(take.id);
											if (e.key === "Escape") setEditing(null);
										},
										className: "w-full rounded-md bg-bg px-2 py-1 text-sm text-fg ring-1 ring-border"
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "block truncate text-sm",
										children: take.name
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
										className: "mt-0.5 block text-xs text-muted tabular",
										children: [
											formatClock(take.duration),
											" · peak ",
											formatDb(take.peakDbfs),
											" dBFS ·",
											" ",
											kind === "sweet" ? "in range" : kind === "silence" ? "very quiet" : kind
										]
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									"aria-label": `Rename ${take.name}`,
									className: "inline-flex size-11 items-center justify-center rounded-lg text-muted hover:text-fg",
									onClick: () => {
										setEditing(take.id);
										setDraftName(take.name);
									},
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Pencil, { className: "size-4" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									"aria-label": `Download ${take.name}`,
									className: "inline-flex size-11 items-center justify-center rounded-lg text-muted hover:text-fg",
									onClick: () => void download(take),
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, { className: "size-4" })
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									"aria-label": `Delete ${take.name}`,
									className: "inline-flex size-11 items-center justify-center rounded-lg text-muted hover:text-hot",
									onClick: () => void remove(take.id),
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Trash2, { className: "size-4" })
								})
							]
						}) }, take.id);
					})
				})]
			})]
		})]
	});
}
function formatClock(seconds) {
	const s = Math.max(0, Math.floor(seconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Studio, {});
}
export { Home as component };
