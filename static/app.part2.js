async function refreshDevices() {
  if (!navigator.mediaDevices?.enumerateDevices) return;
  const list = await navigator.mediaDevices.enumerateDevices();
  const inputs = list
    .filter((d) => d.kind === "audioinput")
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Input ${i + 1}` }));
  state.devices = inputs;
  if (!state.deviceId || !inputs.some((d) => d.id === state.deviceId)) {
    const jlab = inputs.find((d) => /jlab|jbuds|talk/i.test(d.label));
    state.deviceId = jlab?.id || inputs[0]?.id || "";
  }
  const sel = $("device");
  sel.innerHTML = "";
  if (!inputs.length) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = state.armed ? "No audio inputs found" : "No inputs yet — arm the mic";
    sel.appendChild(opt);
  } else {
    for (const d of inputs) {
      const opt = document.createElement("option");
      opt.value = d.id;
      opt.textContent = d.label;
      if (d.id === state.deviceId) opt.selected = true;
      sel.appendChild(opt);
    }
  }
  const jlab = inputs.some((d) => /jlab|jbuds|talk/i.test(d.label));
  const hint = $("device-hint");
  if (state.armed) {
    hint.innerHTML = jlab
      ? "JLab input found. Set the hardware dial to Stereo for width, or Cardioid if the room is noisy."
      : "Mic armed. Choose an input above, then press <strong>Record piano</strong>.";
  } else {
    hint.innerHTML =
      "Click <strong>Arm microphone</strong> to allow access. The browser only shows the permission prompt after that click.";
  }
}
function setArmUI(armed, statusText, statusClass) {
  const btn = $("btn-arm");
  const status = $("arm-status");
  if (!btn || !status) return;
  state.armed = armed;
  btn.classList.toggle("is-armed", armed);
  btn.innerHTML = armed
    ? `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2Z"/></svg> Mic armed`
    : `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2Z"/></svg> Arm microphone`;
  status.textContent = statusText;
  status.className = "arm-status" + (statusClass ? ` ${statusClass}` : "");
}
function audioConstraints(deviceId) {
  const audio = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: { ideal: 2 },
  };
  if (deviceId) audio.deviceId = { exact: deviceId };
  return { audio };
}
function secureContextHint() {
  if (typeof window.isSecureContext === "boolean" && !window.isSecureContext) {
    return "This page is not a secure context (HTTPS or localhost). Browsers block the microphone here. Serve over http://localhost or deploy to HTTPS.";
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return "This browser does not expose mediaDevices.getUserMedia. Try Chrome or Firefox on desktop over HTTPS.";
  }
  return null;
}
function stopMeters() {
  cancelAnimationFrame(refs.raf);
  refs.raf = 0;
}
function teardownStream() {
  stopMeters();
  refs.stream?.getTracks().forEach((t) => t.stop());
  refs.stream = null;
  void refs.ctx?.close();
  refs.ctx = null;
  if (!state.recording) {
    state.livePeaks = [];
    state.meter = { peak: FLOOR, rms: FLOOR };
    updateMeterUI(false);
  }
}
function tickLive(analyser, { accumulatePeaks = false } = {}) {
  const buf = new Float32Array(analyser.fftSize);
  const loop = () => {
    analyser.getFloatTimeDomainData(buf);
    const { peak, rms } = peakOf(buf);
    state.meter = { peak: ampToDbfs(peak), rms: ampToDbfs(rms) };
    if (accumulatePeaks) {
      for (let i = 0; i < buf.length; i++) refs.bucket.push(buf[i]);
      while (refs.bucket.length >= BUCKET) {
        let m = 0;
        for (let i = 0; i < BUCKET; i++) m = Math.max(m, Math.abs(refs.bucket[i]));
        refs.bucket.splice(0, BUCKET);
        refs.peaks.push(m);
      }
      if (refs.peaks.length % 4 === 0) state.livePeaks = refs.peaks.slice();
      state.elapsed = (performance.now() - refs.startedAt) / 1000;
    }
    updateMeterUI(true);
    updateStage();
    refs.raf = requestAnimationFrame(loop);
  };
  refs.raf = requestAnimationFrame(loop);
}
async function openMicStream(deviceId) {
  const insecure = secureContextHint();
  if (insecure) throw new Error(insecure);
  try {
    return await navigator.mediaDevices.getUserMedia(audioConstraints(deviceId || undefined));
  } catch (err) {
    if (deviceId) return await navigator.mediaDevices.getUserMedia(audioConstraints(undefined));
    throw err;
  }
}
async function armMic({ quiet = false } = {}) {
  setError(null);
  if (state.recording) return;
  stopPlayback();
  try {
    teardownStream();
    const stream = await openMicStream(state.deviceId);
    refs.stream = stream;
    await refreshDevices();
    const jlab = state.devices.find((d) => /jlab|jbuds|talk/i.test(d.label));
    if (jlab && jlab.id !== state.deviceId) {
      state.deviceId = jlab.id;
      $("device").value = jlab.id;
      stream.getTracks().forEach((t) => t.stop());
      refs.stream = await openMicStream(jlab.id);
    }
    const ctx = new AudioContext();
    refs.ctx = ctx;
    if (ctx.state === "suspended") await ctx.resume();
    const source = ctx.createMediaStreamSource(refs.stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    refs.peaks = [];
    refs.bucket = [];
    state.livePeaks = [];
    setArmUI(true, "Live · permission granted", "ok");
    tickLive(analyser, { accumulatePeaks: false });
    updateStage();
  } catch (err) {
    teardownStream();
    setArmUI(false, "Permission denied or unavailable", "bad");
    const msg = err instanceof Error ? err.message : "Microphone unavailable";
    const blocked =
      /Permission|NotAllowed|NotAllowedError|denied/i.test(msg) ||
      (err && err.name === "NotAllowedError");
    setError(
      blocked
        ? "Microphone permission was blocked. Click the lock icon in the address bar → allow Microphone for this site, then Arm microphone again."
        : msg,
    );
  }
}
async function startRecording() {
  setError(null);
  stopPlayback();
  try {
    if (!refs.stream || !refs.stream.active) {
      await armMic({ quiet: true });
      if (!refs.stream) return;
    }
    stopMeters();
    void refs.ctx?.close();
    const ctx = new AudioContext();
    refs.ctx = ctx;
    if (ctx.state === "suspended") await ctx.resume();
    const source = ctx.createMediaStreamSource(refs.stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    refs.peaks = [];
    refs.bucket = [];
    state.livePeaks = [];
    refs.chunks = [];
    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";
    const rec = new MediaRecorder(refs.stream, mime ? { mimeType: mime } : undefined);
    refs.rec = rec;
    rec.ondataavailable = (e) => {
      if (e.data.size) refs.chunks.push(e.data);
    };
    rec.onstop = async () => {
      const blob = new Blob(refs.chunks, { type: rec.mimeType || "audio/webm" });
      const peaks = refs.peaks.slice();
      if (refs.bucket.length) {
        let m = 0;
        for (const s of refs.bucket) m = Math.max(m, Math.abs(s));
        peaks.push(m);
      }
      const duration = Math.max(0.1, (performance.now() - refs.startedAt) / 1000);
      const take = {
        id: crypto.randomUUID(),
        name: `Piano · ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`,
        createdAt: Date.now(),
        duration,
        peakDbfs: peakDbfsOf(peaks),
        peaks,
        mime: blob.type,
      };
      await saveTake(take, blob);
      state.recording = false;
      state.livePeaks = [];
      setRecordButton(false);
      state.takes = await listTakes();
      state.selectedId = take.id;
      renderTakes();
      try {
        stopMeters();
        void refs.ctx?.close();
        const ctx2 = new AudioContext();
        refs.ctx = ctx2;
        if (ctx2.state === "suspended") await ctx2.resume();
        const src2 = ctx2.createMediaStreamSource(refs.stream);
        const an2 = ctx2.createAnalyser();
        an2.fftSize = 2048;
        src2.connect(an2);
        tickLive(an2, { accumulatePeaks: false });
        setArmUI(true, "Live · permission granted", "ok");
      } catch {
        teardownStream();
        setArmUI(false, "Permission not requested", "");
      }
      updateMeterUI(state.armed);
      updateStage();
    };
    refs.startedAt = performance.now();
    rec.start(200);
    state.recording = true;
    setRecordButton(true);
    tickLive(analyser, { accumulatePeaks: true });
  } catch (err) {
    teardownStream();
    state.recording = false;
    setRecordButton(false);
    setArmUI(false, "Permission denied or unavailable", "bad");
    const msg = err instanceof Error ? err.message : "Microphone unavailable";
    const blocked =
      /Permission|NotAllowed|NotAllowedError|denied/i.test(msg) ||
      (err && err.name === "NotAllowedError");
    setError(
      blocked
        ? "Microphone permission was blocked. Allow it for this page (address-bar lock icon), then Arm microphone again."
        : msg,
    );
  }
}
function stopRecording() {
  stopMeters();
  const rec = refs.rec;
  if (rec && rec.state !== "inactive") rec.stop();
  else {
    state.recording = false;
    setRecordButton(false);
  }
}
function setRecordButton(recording) {
  const btn = $("btn-record");
  if (recording) {
    btn.className = "btn btn-stop";
    btn.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 6h12v12H6z"/></svg> Stop`;
  } else {
    btn.className = "btn btn-primary";
    btn.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2Z"/></svg> Record piano`;
  }
}
function stopPlayback() {
  cancelAnimationFrame(refs.playRaf);
  refs.audio?.pause();
  if (refs.audio) refs.audio.currentTime = 0;
  state.playing = false;
  state.progress = 0;
  state.playDb = null;
  if (!state.armed) state.meter = { peak: FLOOR, rms: FLOOR };
  setPlayButton(false);
  updateMeterUI(state.armed);
}
function setPlayButton(playing) {
  const btn = $("btn-play");
  btn.innerHTML = playing
    ? `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 6h12v12H6z"/></svg> Stop`
    : `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7L8 5Z"/></svg> Play`;
}
async function playSelected() {
  if (state.playing) {
    stopPlayback();
    updateStage();
    return;
  }
  const take = selected();
  if (!take) return;
  stopPlayback();
  const blob = await getBlob(take.id);
  if (!blob) return;
  if (refs.url) URL.revokeObjectURL(refs.url);
  refs.url = URL.createObjectURL(blob);
  if (!refs.audio) {
    const audio = new Audio();
    audio.preload = "auto";
    refs.audio = audio;
    const ctx = new AudioContext();
    refs.playCtx = ctx;
    const node = ctx.createMediaElementSource(audio);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    node.connect(analyser);
    analyser.connect(ctx.destination);
    refs.analyser = analyser;
    audio.onended = () => {
      cancelAnimationFrame(refs.playRaf);
      state.playing = false;
      state.progress = 0;
      setPlayButton(false);
      updateMeterUI(state.armed);
      updateStage();
    };
  }
  const audio = refs.audio;
  audio.src = refs.url;
  if (refs.playCtx?.state === "suspended") await refs.playCtx.resume();
  await audio.play();
  state.playing = true;
  setPlayButton(true);
  const buf = new Float32Array(refs.analyser.fftSize);
  const loop = () => {
    if (!state.playing) return;
    refs.analyser.getFloatTimeDomainData(buf);
    const { peak, rms } = peakOf(buf);
    state.meter = { peak: ampToDbfs(peak), rms: ampToDbfs(rms) };
    state.playDb = state.meter.peak;
    state.progress = audio.duration ? audio.currentTime / audio.duration : 0;
    updateMeterUI(true);
    updateStage();
    refs.playRaf = requestAnimationFrame(loop);
  };
  refs.playRaf = requestAnimationFrame(loop);
}
async function seedDemoIfEmpty() {
  let rows = await listTakes();
  if (rows.length === 0) {
    const demo = synthLevelDemo();
    const blob = encodeWav(demo.samples, 48000);
    const take = {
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
  state.takes = rows;
  state.selectedId = rows[0]?.id ?? null;
}
async function boot() {
  $("device").addEventListener("change", (e) => {
    state.deviceId = e.target.value;
    if (state.armed && !state.recording) void armMic({ quiet: true });
  });
  $("btn-arm")?.addEventListener("click", () => {
    if (state.armed && !state.recording) {
      teardownStream();
      setArmUI(false, "Permission not requested", "");
      void refreshDevices().catch(() => undefined);
      updateStage();
      return;
    }
    void armMic();
  });
  $("btn-record").addEventListener("click", () => {
    if (state.recording) stopRecording();
    else void startRecording();
  });
  $("btn-play").addEventListener("click", () => void playSelected());
  await seedDemoIfEmpty();
  await refreshDevices().catch(() => undefined);
  navigator.mediaDevices?.addEventListener?.("devicechange", () => {
    void refreshDevices().catch(() => undefined);
  });
  const insecure = secureContextHint();
  if (insecure) {
    setError(insecure);
    setArmUI(false, "Blocked · needs HTTPS / localhost", "bad");
  } else {
    setArmUI(false, "Permission not requested", "");
  }
  try {
    const status = await navigator.permissions?.query?.({ name: "microphone" });
    if (status?.state === "granted") {
      $("arm-status").textContent = "Previously granted — click Arm to open the mic";
      $("arm-status").className = "arm-status ok";
    } else if (status?.state === "denied") {
      setArmUI(false, "Blocked in browser settings", "bad");
    }
  } catch {
    /* optional */
  }
  renderTakes();
  updateMeterUI(false);
  updateStage();
  window.addEventListener("resize", () => updateStage());
}
boot();
