import { DEFAULT_STATE, PRESET_META, RATIOS, getCanvasSize, renderFrame } from './engine.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const canvas = $('renderCanvas');
const ctx = canvas.getContext('2d', { alpha: false });
let state = structuredClone(DEFAULT_STATE);
let isPlaying = true;
let playhead = 0;
let lastTick = 0;
let raf = 0;
let toastTimer = 0;
let ffmpegInstance = null;
let customFonts = [];
let undoStack = [];
let redoStack = [];
let lastHistorySnapshot = JSON.stringify(state);
let historyTimer = 0;
let activeCategory = 'all';

const paletteMap = {
  acid: { bgColor: '#111310', mainColor: '#f5f2eb', subColor: '#b8f36b', markerColor: '#d5ff57' },
  paper: { bgColor: '#f0eee7', mainColor: '#171918', subColor: '#557be5', markerColor: '#92b6ff' },
  ember: { bgColor: '#14191d', mainColor: '#f2f4f4', subColor: '#ff795b', markerColor: '#ff9e78' },
  violet: { bgColor: '#17111e', mainColor: '#f7f0e8', subColor: '#d7a5ff', markerColor: '#c98dff' },
  mono: { bgColor: '#090a0a', mainColor: '#f5f5f3', subColor: '#c5c9c7', markerColor: '#f5f5f3' },
};

const inputKeys = [
  'mainText','subText','alignment','textGap','fontFamily','subFontFamily','fontWeight','lineHeight','mainSize','subSize','tracking',
  'mainColor','subColor','markerColor','bgColor','entryPreset','highlightTarget','markerStyle','speed','stagger','easing','duration','resolution','fps'
];

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function clamp(v, min = 0, max = 1) { return Math.max(min, Math.min(max, v)); }
function secondsLabel(v) { return `00:${Number(v).toFixed(2).padStart(5, '0')}`; }
function showToast(message, ms = 2600) {
  const el = $('toast'); el.textContent = message; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function updateHistoryButtons() {
  $('undoBtn').disabled = undoStack.length === 0;
  $('redoBtn').disabled = redoStack.length === 0;
}
function pushHistory() {
  const snapshot = JSON.stringify(state);
  if (snapshot === lastHistorySnapshot) return;
  undoStack.push(lastHistorySnapshot);
  if (undoStack.length > 40) undoStack.shift();
  redoStack = [];
  lastHistorySnapshot = snapshot;
  updateHistoryButtons();
}
function scheduleHistory() {
  clearTimeout(historyTimer);
  historyTimer = setTimeout(pushHistory, 350);
}
function applyState(next, { render = true, restart = false, history = false } = {}) {
  if (history) pushHistory();
  state = { ...state, ...next };
  inputKeys.forEach((key) => {
    const el = $(key);
    if (el && document.activeElement !== el && state[key] !== undefined) el.value = state[key];
  });
  document.querySelectorAll('.preset-card').forEach((el) => el.classList.toggle('active', el.dataset.preset === state.preset));
  document.querySelectorAll('.segment').forEach((el) => el.classList.toggle('active', el.dataset.layout === state.layout));
  document.querySelectorAll('.ratio-option').forEach((el) => el.classList.toggle('active', el.dataset.ratio === state.ratio));
  $('markerSettings').classList.toggle('hidden', state.preset !== 'marker');
  $('presetCount').textContent = `${PRESET_META.filter((p) => activeCategory === 'all' || p.category === activeCategory).length} efeitos`;
  if (restart) restartPreview();
  syncUI();
  if (render) renderFrame(canvas, state, playhead);
}
function syncUI() {
  $('mainCount').textContent = `${state.mainText.length}/70`;
  $('subCount').textContent = `${state.subText.length}/70`;
  $('mainSizeOut').textContent = `${state.mainSize} px`;
  $('subSizeOut').textContent = `${state.subSize} px`;
  $('trackingOut').textContent = `${state.tracking} px`;
  $('speedOut').textContent = `${Number(state.speed).toFixed(2)}×`;
  $('staggerOut').textContent = `${state.stagger} ms`;
  $('mainColorOut').textContent = state.mainColor.toUpperCase();
  $('subColorOut').textContent = state.subColor.toUpperCase();
  $('markerColorOut').textContent = state.markerColor.toUpperCase();
  $('bgColorOut').textContent = state.bgColor.toUpperCase();
  $('previewFps').textContent = state.fps;
  const [w, h] = getCanvasSize(state);
  $('exportDimensions').textContent = `${w} × ${h}`;
  document.documentElement.style.setProperty('--lime', state.subColor);
  $('projectName').textContent = state.projectName;
  updateTimeline(playhead);
  updateStageCanvas();
  updateHistoryButtons();
}
function updateStageCanvas() {
  const [w, h] = RATIOS[state.ratio];
  const wrap = $('canvasWrap');
  wrap.style.aspectRatio = `${w}/${h}`;
  const stage = $('canvasStage');
  const maxW = Math.max(180, stage.clientWidth - 34);
  const maxH = Math.max(240, stage.clientHeight - 62);
  let displayW = Math.min(maxW, maxH * w / h);
  let displayH = displayW * h / w;
  if (displayH > maxH) { displayH = maxH; displayW = displayH * w / h; }
  wrap.style.width = `${displayW}px`;
  wrap.style.height = `${displayH}px`;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w; canvas.height = h;
  }
  $('canvasDimensions').textContent = `${w} × ${h}`;
  $('scrubber').max = state.duration;
  $('phaseTrack').style.setProperty('--entry-width', `${Math.min(64, 42 / Number(state.speed))}%`);
}
function updateTimeline(t) {
  const duration = Math.max(.1, Number(state.duration));
  const pct = clamp(t / duration) * 100;
  $('timelineProgress').style.width = `${pct}%`;
  $('timelinePlayhead').style.left = `${pct}%`;
  $('scrubber').value = Math.min(t, duration);
  $('timeReadout').innerHTML = `${secondsLabel(Math.min(t, duration))} <i>/</i> ${secondsLabel(duration)}`;
}
function currentTime() { return isPlaying ? playhead + (performance.now() - lastTick) / 1000 : playhead; }
function tick(now) {
  if (isPlaying) {
    playhead = Math.min(state.duration, playhead + (lastTick ? (now - lastTick) / 1000 : 0));
    if (playhead >= state.duration) { playhead = 0; }
    renderFrame(canvas, state, playhead);
    updateTimeline(playhead);
  }
  lastTick = now;
  raf = requestAnimationFrame(tick);
}
function pausePreview() { isPlaying = false; playhead = currentTime(); $('playBtn').textContent = '▶'; $('playBtn').setAttribute('aria-label', 'Reproduzir'); updateTimeline(playhead); }
function playPreview() { if (playhead >= state.duration) playhead = 0; isPlaying = true; lastTick = performance.now(); $('playBtn').textContent = 'Ⅱ'; $('playBtn').setAttribute('aria-label', 'Pausar'); }
function restartPreview() { playhead = 0; isPlaying = true; lastTick = performance.now(); $('playBtn').textContent = 'Ⅱ'; $('playBtn').setAttribute('aria-label', 'Pausar'); renderFrame(canvas, state, 0); updateTimeline(0); }

function renderPresetCards() {
  document.querySelectorAll('.preset-card').forEach((card) => {
    const meta = PRESET_META.find((p) => p.id === card.dataset.preset);
    if (!meta) return;
    card.title = meta.note;
    card.hidden = !(activeCategory === 'all' || activeCategory === meta.category);
  });
  $('presetCount').textContent = `${PRESET_META.filter((p) => activeCategory === 'all' || p.category === activeCategory).length} efeitos`;
}
function applyPreset(id) {
  applyState({ preset: id }, { restart: true, history: true });
}
function bindInputs() {
  inputKeys.forEach((key) => {
    const el = $(key); if (!el) return;
    const event = el.tagName === 'TEXTAREA' || el.type === 'range' || el.type === 'color' || el.type === 'number' ? 'input' : 'change';
    el.addEventListener(event, () => {
      const value = el.type === 'range' || el.type === 'number' ? Number(el.value) : el.value;
      state[key] = value;
      syncUI();
      renderFrame(canvas, state, playhead);
      if (key === 'duration') {
        $('scrubber').max = state.duration;
        playhead = Math.min(playhead, state.duration);
      }
      if (key === 'ratio' || key === 'resolution') updateStageCanvas();
      scheduleHistory();
    });
    if (el.tagName === 'TEXTAREA') el.addEventListener('change', () => restartPreview());
  });
  document.querySelectorAll('.preset-card').forEach((card) => card.addEventListener('click', () => applyPreset(card.dataset.preset)));
  document.querySelectorAll('.segment').forEach((button) => button.addEventListener('click', () => applyState({ layout: button.dataset.layout }, { restart: true, history: true })));
  document.querySelectorAll('.ratio-option').forEach((button) => button.addEventListener('click', () => applyState({ ratio: button.dataset.ratio }, { restart: true, history: true })));
  document.querySelectorAll('.cat-tab').forEach((button) => button.addEventListener('click', () => {
    activeCategory = button.dataset.category;
    document.querySelectorAll('.cat-tab').forEach((el) => el.classList.toggle('active', el === button));
    renderPresetCards();
  }));
  document.querySelectorAll('.palette-dot').forEach((button) => button.addEventListener('click', () => {
    const colors = paletteMap[button.dataset.palette];
    applyState(colors, { restart: true, history: true });
    document.querySelectorAll('.palette-dot').forEach((el) => el.classList.toggle('active', el === button));
  }));
  $('playBtn').addEventListener('click', () => isPlaying ? pausePreview() : playPreview());
  $('restartBtn').addEventListener('click', restartPreview);
  $('scrubber').addEventListener('input', (event) => {
    pausePreview(); playhead = Number(event.target.value); renderFrame(canvas, state, playhead); updateTimeline(playhead);
  });
  $('safeAreaBtn').addEventListener('click', () => $('safeArea').classList.toggle('hidden'));
  $('fullscreenBtn').addEventListener('click', () => {
    const target = $('canvasStage');
    if (!document.fullscreenElement) target.requestFullscreen?.().catch(() => showToast('Tela cheia indisponível neste navegador.'));
    else document.exitFullscreen?.();
  });
  $('exportBtn').addEventListener('click', exportVideo);
  $('exportTopBtn').addEventListener('click', exportVideo);
  $('saveProjectBtn').addEventListener('click', saveProject);
  $('renameProject').addEventListener('click', () => {
    const name = prompt('Nome do projeto:', state.projectName);
    if (name?.trim()) applyState({ projectName: name.trim().slice(0, 48) }, { history: true });
  });
  $('undoBtn').addEventListener('click', undo);
  $('redoBtn').addEventListener('click', redo);
  $('fontUpload').addEventListener('change', handleFontUpload);
  window.addEventListener('resize', updateStageCanvas);
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); saveProject(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); event.shiftKey ? redo() : undo(); }
    if (event.code === 'Space' && !['TEXTAREA','INPUT','SELECT'].includes(document.activeElement?.tagName)) { event.preventDefault(); isPlaying ? pausePreview() : playPreview(); }
  });
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(JSON.stringify(state));
  const previous = undoStack.pop(); state = JSON.parse(previous); lastHistorySnapshot = previous;
  applyState(state, { restart: true }); updateHistoryButtons();
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(JSON.stringify(state));
  const next = redoStack.pop(); state = JSON.parse(next); lastHistorySnapshot = next;
  applyState(state, { restart: true }); updateHistoryButtons();
}
function saveProject() {
  const payload = { app: 'MotionType Studio', version: 2, savedAt: new Date().toISOString(), state };
  localStorage.setItem('motiontype-project-v2', JSON.stringify(payload));
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = `${state.projectName.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'motiontype-project'}.motiontype.json`;
  document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  showToast('Projeto salvo em arquivo e neste navegador.');
}
async function handleFontUpload(event) {
  const file = event.target.files?.[0]; if (!file) return;
  const family = `UserFont_${Date.now()}`;
  try {
    const objectUrl = URL.createObjectURL(file);
    const face = new FontFace(family, `url(${objectUrl})`);
    await face.load(); document.fonts.add(face);
    customFonts.push({ family, name: file.name, url: objectUrl });
    const option = document.createElement('option'); option.value = family; option.textContent = `${file.name} · Personalizada`;
    $('fontFamily').append(option.cloneNode(true)); $('fontFamily').value = family;
    $('subFontFamily').append(option);
    state.fontFamily = family; $('fontStatus').textContent = `${file.name} carregada`;
    applyState({ fontFamily: family }, { restart: true, history: true });
    showToast('Fonte personalizada carregada para esta sessão.');
  } catch (error) { console.error(error); showToast('Não foi possível abrir essa fonte.'); }
}

async function loadFFmpeg() {
  if (ffmpegInstance) return ffmpegInstance;
  const { FFmpeg } = await import('@ffmpeg/ffmpeg');
  const { toBlobURL } = await import('@ffmpeg/util');
  const ffmpeg = new FFmpeg();
  ffmpeg.on('log', ({ message }) => {
    if (message?.includes('frame=')) $('exportStatus').textContent = 'Codificando MP4 em H.264…';
  });
  ffmpeg.on('progress', ({ progress }) => {
    const pct = Math.min(99, 84 + Math.round(progress * 15));
    $('exportProgressFill').style.width = `${pct}%`; $('exportPercent').textContent = `${pct}%`;
  });
  const coreBase = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd';
  $('exportStatus').textContent = 'Carregando o codificador FFmpeg…';
  await ffmpeg.load({
    coreURL: await toBlobURL(`${coreBase}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${coreBase}/ffmpeg-core.wasm`, 'application/wasm'),
  });
  ffmpegInstance = ffmpeg;
  return ffmpeg;
}
function canvasBlob(target, type = 'image/png') {
  return new Promise((resolve, reject) => target.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Falha ao gerar um quadro do vídeo.')), type));
}
function updateExportProgress(percent, label) {
  const pct = Math.max(0, Math.min(100, Math.round(percent)));
  $('exportProgressFill').style.width = `${pct}%`;
  $('exportPercent').textContent = `${pct}%`;
  if (label) $('exportStatus').textContent = label;
}

async function renderMp4WithMediabunny(config, frameCanvas, width, height, fps, totalFrames) {
  const media = await import('mediabunny');
  if (typeof media.canEncodeVideo !== 'function' || !(await media.canEncodeVideo('avc', { width, height, frameRate: fps }))) {
    throw new Error('Este navegador não disponibilizou codificação H.264 pelo WebCodecs.');
  }
  const target = new media.BufferTarget();
  const output = new media.Output({ format: new media.Mp4OutputFormat(), target });
  const video = new media.CanvasSource(frameCanvas, {
    codec: 'avc',
    quality: new media.Quality('high'),
  });
  output.addVideoTrack(video);
  output.setMetadataTags({ title: config.projectName || 'MotionType Studio', artist: 'MotionType Studio' });
  await output.start();
  for (let frame = 0; frame < totalFrames; frame++) {
    renderFrame(frameCanvas, config, frame / fps);
    await video.add(frame / fps, 1 / fps);
    updateExportProgress(((frame + 1) / totalFrames) * 82, `Codificando quadro ${frame + 1} de ${totalFrames}`);
  }
  await output.finalize();
  return new Blob([target.buffer], { type: 'video/mp4' });
}

async function renderMp4WithFFmpeg(config, frameCanvas, width, height, fps, totalFrames) {
  const ffmpeg = await loadFFmpeg();
  const written = [];
  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      renderFrame(frameCanvas, config, frame / fps);
      const blob = await canvasBlob(frameCanvas, 'image/png');
      const name = `frame${String(frame).padStart(5, '0')}.png`;
      await ffmpeg.writeFile(name, new Uint8Array(await blob.arrayBuffer()));
      written.push(name);
      updateExportProgress(((frame + 1) / totalFrames) * 82, `Preparando quadro ${frame + 1} de ${totalFrames}`);
      if (frame % 3 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    $('exportStatus').textContent = 'Codificando MP4 / H.264…';
    await ffmpeg.exec([
      '-y', '-framerate', String(fps), '-i', 'frame%05d.png',
      '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16',
      '-pix_fmt', 'yuv420p', '-r', String(fps), '-movflags', '+faststart', 'motiontype-final.mp4'
    ]);
    const data = await ffmpeg.readFile('motiontype-final.mp4');
    return new Blob([data], { type: 'video/mp4' });
  } finally {
    for (const file of written) await ffmpeg.deleteFile(file).catch(() => {});
    await ffmpeg.deleteFile('motiontype-final.mp4').catch(() => {});
  }
}

function downloadVideo(blob, config) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `motiontype-${config.preset}-${config.ratio.replace(':','x')}-${config.fps}fps.mp4`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function exportVideo() {
  const button = $('exportBtn');
  if (button.disabled) return;
  const config = clone(state);
  const [width, height] = getCanvasSize(config);
  const fps = Number(config.fps);
  const duration = Number(config.duration);
  const totalFrames = Math.ceil(duration * fps);
  const frameCanvas = document.createElement('canvas');
  frameCanvas.width = width; frameCanvas.height = height;
  frameCanvas.getContext('2d', { alpha: false });
  const wasPlaying = isPlaying;
  pausePreview();
  button.disabled = true; $('exportTopBtn').disabled = true;
  $('exportProgress').classList.remove('hidden');
  updateExportProgress(0, 'Preparando renderização determinística…');
  try {
    let mp4;
    try {
      updateExportProgress(1, 'Verificando codificação H.264 do navegador…');
      mp4 = await renderMp4WithMediabunny(config, frameCanvas, width, height, fps, totalFrames);
    } catch (webCodecsError) {
      console.warn('WebCodecs/Mediabunny indisponível; usando fallback FFmpeg.wasm.', webCodecsError);
      updateExportProgress(0, 'Ativando codificador compatível…');
      mp4 = await renderMp4WithFFmpeg(config, frameCanvas, width, height, fps, totalFrames);
    }
    downloadVideo(mp4, config);
    updateExportProgress(100, 'Exportação concluída');
    showToast(`MP4 finalizado · ${width} × ${height} · ${fps} FPS`);
  } catch (error) {
    console.error(error);
    $('exportStatus').textContent = 'Falha na exportação';
    showToast(error?.message || 'Não foi possível exportar. Confira a conexão e tente novamente.', 4800);
  } finally {
    frameCanvas.width = 1; frameCanvas.height = 1;
    button.disabled = false; $('exportTopBtn').disabled = false;
    if (wasPlaying) playPreview(); else { isPlaying = false; renderFrame(canvas, state, playhead); }
  }
}

async function boot() {
  await document.fonts.ready;
  const saved = localStorage.getItem('motiontype-project-v2');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (parsed?.state) state = { ...state, ...parsed.state };
    } catch { /* ignore invalid local drafts */ }
  }
  inputKeys.forEach((key) => { const el = $(key); if (el && state[key] !== undefined) el.value = state[key]; });
  bindInputs(); renderPresetCards();
  applyState(state, { restart: true });
  lastHistorySnapshot = JSON.stringify(state);
  if (raf) cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
}
boot();
