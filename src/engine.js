import { gsap } from 'gsap';

export const PRESET_META = [
  { id: 'marker', name: 'Marker sequence', category: 'accent', note: 'Entrada + marca-texto' },
  { id: 'maskRise', name: 'Mask rise', category: 'entrance', note: 'Máscara ascendente' },
  { id: 'wordStagger', name: 'Word stagger', category: 'text', note: 'Palavras em cascata' },
  { id: 'typewriter', name: 'Typewriter', category: 'text', note: 'Revelação por caractere' },
  { id: 'charCascade', name: 'Character cascade', category: 'text', note: 'Letras em sequência' },
  { id: 'rotating', name: 'Rotating words', category: 'dynamic', note: 'Alternância de palavras' },
  { id: 'fadeLift', name: 'Fade & lift', category: 'entrance', note: 'Opacidade + deslocamento' },
  { id: 'slideIn', name: 'Directional slide', category: 'entrance', note: 'Deslize com desaceleração' },
  { id: 'blurFocus', name: 'Blur focus', category: 'entrance', note: 'Foco progressivo' },
  { id: 'tracking', name: 'Tracking reveal', category: 'text', note: 'Espaçamento tipográfico' },
  { id: 'flipUp', name: 'Flip up', category: 'dynamic', note: 'Rotação vertical simulada' },
  { id: 'scalePop', name: 'Scale pop', category: 'dynamic', note: 'Escala com overshoot' },
  { id: 'glitch', name: 'Digital glitch', category: 'dynamic', note: 'Deslocamento RGB' },
  { id: 'underline', name: 'Draw underline', category: 'accent', note: 'Traço desenhado' },
  { id: 'wipe', name: 'Wipe reveal', category: 'entrance', note: 'Revelação lateral' },
  { id: 'bounce', name: 'Soft bounce', category: 'dynamic', note: 'Impacto amortecido' },
];

export const RATIOS = {
  '9:16': [1080, 1920], '1:1': [1080, 1080], '16:9': [1920, 1080],
  '4:5': [1080, 1350], '4:3': [1440, 1080], '3:4': [1080, 1440],
};

export const DEFAULT_STATE = {
  projectName: 'Untitled composition',
  preset: 'marker',
  mainText: 'Seu próximo', subText: 'grande resultado.',
  layout: 'stacked', alignment: 'center', textGap: 20,
  fontFamily: 'Manrope', subFontFamily: 'same', fontWeight: 800, mainSize: 150, subSize: 108, tracking: 0, lineHeight: 1.05,
  mainColor: '#f5f2eb', subColor: '#b8f36b', markerColor: '#d5ff57', bgColor: '#111310',
  speed: 1, stagger: 90, easing: 'expo', duration: 4,
  entryPreset: 'maskRise', highlightTarget: 'main', markerStyle: 'brush',
  ratio: '9:16', resolution: 1080, fps: 30,
};

const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const mix = (a, b, p) => a + (b - a) * p;
// GSAP is used as an easing/interpolation catalogue, while the playhead remains
// absolute-time based so preview and export can evaluate the same exact frame.
const eases = {
  linear: gsap.parseEase('none'),
  smooth: gsap.parseEase('sine.inOut'),
  power: gsap.parseEase('power3.out'),
  back: gsap.parseEase('back.out(1.7)'),
  elastic: gsap.parseEase('elastic.out(1,0.3)'),
  expo: gsap.parseEase('expo.out'),
};
const ease = (value, mode = 'expo') => eases[mode] ? eases[mode](clamp(value)) : eases.expo(clamp(value));

function font(ctx, size, state, family = state.fontFamily) {
  ctx.font = `${state.fontWeight} ${size}px "${family}", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
}
function trackedWidth(ctx, text, tracking) {
  if (!text) return 0;
  let width = 0;
  for (const char of [...text]) width += ctx.measureText(char).width;
  return width + Math.max(0, [...text].length - 1) * tracking;
}
function fillTracked(ctx, text, x, y, tracking) {
  let cursor = x;
  for (const char of [...text]) {
    ctx.fillText(char, cursor, y);
    cursor += ctx.measureText(char).width + tracking;
  }
}
function wrapWords(ctx, text, maxWidth, tracking) {
  const raw = String(text || '').split(/\s+/).filter(Boolean);
  if (!raw.length) return [];
  const lines = [];
  let current = [], width = 0;
  for (const word of raw) {
    const w = trackedWidth(ctx, word, tracking);
    const space = current.length ? ctx.measureText(' ').width + tracking : 0;
    if (current.length && width + space + w > maxWidth) {
      lines.push(current); current = []; width = 0;
    }
    const gap = current.length ? ctx.measureText(' ').width + tracking : 0;
    current.push({ text: word, width: w, gap }); width += gap + w;
  }
  if (current.length) lines.push(current);
  return lines;
}
function lineWidth(line) { return line.reduce((sum, word) => sum + word.gap + word.width, 0); }
function alignedStart(width, canvasWidth, align) {
  if (align === 'left') return (canvasWidth - width) * .5 < 0 ? 0 : canvasWidth * .09;
  if (align === 'right') return canvasWidth * .91 - width;
  return (canvasWidth - width) / 2;
}

export function createComposition(ctx, state, width, height) {
  const maxWidth = width * .82;
  const layout = state.layout;
  const runs = [];
  const mainText = String(state.mainText || '').trim();
  const subText = String(state.subText || '').trim();
  const baseScale = Math.min(width / 1080, height / 1080);
  let mainSize = Number(state.mainSize) * baseScale;
  let subSize = Number(state.subSize) * baseScale;
  const tracking = Number(state.tracking) * baseScale;
  let gap = Number(state.textGap) * baseScale;
  const mainWeight = Number(state.fontWeight);
  font(ctx, mainSize, state);
  const mainLines = wrapWords(ctx, mainText, maxWidth, tracking);
  const subFamily = state.subFontFamily && state.subFontFamily !== 'same' ? state.subFontFamily : state.fontFamily;
  font(ctx, subSize, state, subFamily);
  const subLines = wrapWords(ctx, subText, maxWidth, tracking);

  // Text blocks are independently measured, then scaled together only when inline content
  // would exceed the composition safe width.
  const mWidths = mainLines.map(lineWidth), sWidths = subLines.map(lineWidth);
  const maxMain = Math.max(0, ...mWidths), maxSub = Math.max(0, ...sWidths);
  let scale = 1;
  if (layout === 'inline' && mainText && subText) {
    const combined = maxMain + gap + maxSub;
    if (combined > maxWidth) scale = Math.max(.58, maxWidth / combined);
  } else {
    const biggest = Math.max(maxMain, maxSub);
    if (biggest > maxWidth) scale = Math.max(.58, maxWidth / biggest);
  }
  mainSize *= scale; subSize *= scale; gap *= scale;
  const mainLineHeight = mainSize * Number(state.lineHeight || 1.05);
  const subLineHeight = subSize * Number(state.lineHeight || 1.05);
  const mainBlockHeight = Math.max(0, mainLines.length * mainLineHeight);
  const subBlockHeight = Math.max(0, subLines.length * subLineHeight);
  const centerY = height / 2;
  let mainX = 0, subX = 0, mainY = centerY, subY = centerY;

  font(ctx, mainSize, state);
  const measuredMain = mainLines.map(line => lineWidth(wrapWords(ctx, line.map(w => w.text).join(' '), maxWidth, tracking)));
  font(ctx, subSize, state, subFamily);
  const measuredSub = subLines.map(line => lineWidth(wrapWords(ctx, line.map(w => w.text).join(' '), maxWidth, tracking)));
  const widestMain = Math.max(0, ...measuredMain), widestSub = Math.max(0, ...measuredSub);
  if (layout === 'inline') {
    const left = (width - (widestMain + (mainText && subText ? gap : 0) + widestSub)) / 2;
    mainX = left;
    subX = left + widestMain + gap;
    mainY = centerY - Math.max(mainSize, subSize) * .12;
    subY = mainY;
  } else {
    const totalH = mainBlockHeight + (mainText && subText ? gap : 0) + subBlockHeight;
    mainY = centerY - totalH / 2 + mainLineHeight / 2;
    subY = centerY - totalH / 2 + mainBlockHeight + (mainText && subText ? gap : 0) + subLineHeight / 2;
    mainX = 0; subX = 0;
  }

  function addRun(id, text, color, size, lines, yStart, xStart, lineH, measured) {
    if (!text) return;
    const family = id === 'sub' ? subFamily : state.fontFamily;
    font(ctx, size, state, family);
    const actualLines = lines.map((line) => {
      font(ctx, size, state, family);
      return line.map((word, wi) => ({
        text: word.text,
        width: trackedWidth(ctx, word.text, tracking),
        gap: wi ? ctx.measureText(' ').width + tracking : 0,
      }));
    });
    actualLines.forEach((line, li) => {
      const widthLine = line.reduce((sum, word) => sum + word.gap + word.width, 0);
      let x;
      if (layout === 'inline') x = id === 'main' ? xStart : xStart;
      else x = alignedStart(widthLine, width, state.alignment);
      if (layout === 'inline' && lines.length > 1) x = alignedStart(widthLine, width, state.alignment);
      const y = yStart + li * lineH;
      let cursor = x;
      line.forEach((word, wi) => {
        cursor += word.gap;
        runs.push({ id, word: word.text, color, size, x: cursor, y, width: word.width, lineIndex: li, wordIndex: wi, tracking, fontWeight: mainWeight, fontFamily: family });
        cursor += word.width;
      });
    });
  }
  addRun('main', mainText, state.mainColor, mainSize, mainLines, mainY, mainX, mainLineHeight, measuredMain);
  addRun('sub', subText, state.subColor, subSize, subLines, subY, subX, subLineHeight, measuredSub);

  if (layout === 'inline' && mainText && subText) {
    const totalInline = widestMain + gap + widestSub;
    const startX = (width - totalInline) / 2;
    const mainLine = runs.filter(r => r.id === 'main');
    const subLine = runs.filter(r => r.id === 'sub');
    const mainOldMin = Math.min(...mainLine.map(r => r.x));
    const subOldMin = Math.min(...subLine.map(r => r.x));
    const mainShift = startX - mainOldMin;
    const subShift = startX + widestMain + gap - subOldMin;
    mainLine.forEach(r => r.x += mainShift);
    subLine.forEach(r => r.x += subShift);
  }
  return { runs, width, height, baseScale, mainSize, subSize, maxWidth };
}

function drawWord(ctx, item, state, transform = {}) {
  const { x = 0, y = 0, alpha = 1, scaleX = 1, scaleY = 1, rotation = 0, blur = 0, color = item.color, clip = null, tracking = item.tracking } = transform;
  if (alpha <= .001) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  if (blur > .05) ctx.filter = `blur(${Math.min(20, blur)}px)`;
  const centerX = item.x + item.width / 2;
  ctx.translate(centerX + x, item.y + y);
  ctx.rotate(rotation);
  ctx.scale(scaleX, scaleY);
  font(ctx, item.size, state, item.fontFamily || state.fontFamily);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  if (clip) {
    ctx.beginPath();
    if (clip.axis === 'y') {
      const h = item.size * 2 * clip.progress;
      ctx.rect(-item.width / 2, item.size - h, item.width, h);
    } else {
      ctx.rect(clip.x, -item.size, clip.w, item.size * 2);
    }
    ctx.clip();
  }
  fillTracked(ctx, item.word, -item.width / 2, 0, tracking);
  ctx.restore();
}
function targetMatches(item, target) { return target === 'both' || target === item.id; }
function deterministicNoise(seed) { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

function drawMarker(ctx, item, progress, state, seed) {
  if (progress <= 0) return;
  const p = ease(progress, 'power');
  const h = item.size * (state.markerStyle === 'underline' ? .075 : .34);
  const padX = item.size * .055;
  const left = item.x - padX;
  const top = item.y + item.size * (state.markerStyle === 'underline' ? .37 : .13);
  const width = item.width + padX * 2;
  const drawW = Math.max(0, width * p);
  ctx.save();
  ctx.globalAlpha = state.markerStyle === 'brush' ? .82 : .9;
  ctx.fillStyle = state.markerColor;
  if (state.markerStyle === 'underline') {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = h;
    ctx.beginPath(); ctx.moveTo(left, top + h / 2);
    ctx.bezierCurveTo(left + drawW * .3, top + h * .15, left + drawW * .65, top + h * .9, left + drawW, top + h * .45);
    ctx.stroke();
  } else if (state.markerStyle === 'block') {
    ctx.beginPath(); ctx.roundRect(left, top, drawW, h, h * .16); ctx.fill();
  } else {
    const wiggle = item.size * .045;
    ctx.beginPath();
    ctx.moveTo(left, top + h * .18);
    ctx.bezierCurveTo(left + drawW * .25, top - wiggle, left + drawW * .66, top + h * .12, left + drawW, top + h * .06);
    ctx.lineTo(left + drawW, top + h * .94);
    ctx.bezierCurveTo(left + drawW * .7, top + h * 1.06, left + drawW * .3, top + h * .88, left, top + h * .96);
    ctx.closePath(); ctx.fill();
    // Slight second pass creates a broad marker edge without random frame flicker.
    ctx.globalAlpha *= .18;
    ctx.beginPath(); ctx.roundRect(left + item.size * .012, top + h * .17, drawW * .94, h * .68, h * .22); ctx.fill();
  }
  ctx.restore();
}

function entryTransform(preset, p, item, state, index, t) {
  const e = ease(p, state.easing);
  const s = item.size;
  if (preset === 'maskRise') return { alpha: p > 0 ? 1 : 0, y: mix(s * .28, 0, e), clip: { axis: 'y', progress: e } };
  if (preset === 'fadeLift') return { alpha: e, y: mix(s * .42, 0, e), blur: (1 - e) * s * .05 };
  if (preset === 'slideIn') return { alpha: e, x: mix(-s * 2.1, 0, e), blur: (1 - e) * 2 };
  if (preset === 'scalePop') { const v = ease(p, 'back'); return { alpha: e, scaleX: mix(.7, 1, v), scaleY: mix(.7, 1, v), y: mix(s * .12, 0, e) }; }
  if (preset === 'blurFocus') return { alpha: e, blur: (1 - e) * s * .11, scaleX: mix(1.05, 1, e), scaleY: mix(1.05, 1, e) };
  if (preset === 'wordStagger') return { alpha: e, y: mix(s * .46, 0, e), blur: (1 - e) * 5 };
  if (preset === 'typewriter') return { alpha: e };
  return { alpha: e, y: mix(s * .35, 0, e) };
}

function renderRotating(ctx, composition, state, time, duration) {
  const mainItems = composition.runs.filter(r => r.id === 'main');
  const subItems = composition.runs.filter(r => r.id === 'sub');
  const wordOptions = String(state.subText || 'criatividade|resultado|movimento').split(/[|\n,]+/).map(s => s.trim()).filter(Boolean);
  const words = wordOptions.length > 1 ? wordOptions : ['criatividade', 'resultado', 'movimento'];
  mainItems.forEach((item, i) => drawWord(ctx, item, state, { alpha: 1 }));
  const template = subItems[0];
  if (!template) return;
  const period = Math.max(.7, duration / Math.max(2, words.length));
  font(ctx, template.size, state, template.fontFamily || state.fontFamily);
  const idx = Math.floor(time / period) % words.length;
  const local = (time % period) / period;
  const p = ease(clamp(local / .28), state.easing);
  const next = words[idx];
  const prev = words[(idx - 1 + words.length) % words.length];
  const templateCenter = template.x + template.width / 2;
  const nextWidth = trackedWidth(ctx, next, template.tracking);
  const prevWidth = trackedWidth(ctx, prev, template.tracking);
  const item = { ...template, word: next, width: nextWidth, x: templateCenter - nextWidth / 2 };
  const prevItem = { ...template, word: prev, width: prevWidth, x: templateCenter - prevWidth / 2 };
  drawWord(ctx, prevItem, state, { alpha: 1 - p, y: -template.size * .7 * p, scaleY: mix(.8, 1, p) });
  drawWord(ctx, item, state, { alpha: p, y: template.size * .65 * (1 - p), scaleY: mix(.82, 1, p) });
}

export function renderFrame(canvas, state, seconds) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const width = canvas.width, height = canvas.height;
  const t = Math.max(0, seconds);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = state.bgColor; ctx.fillRect(0, 0, width, height);
  const composition = createComposition(ctx, state, width, height);
  const runs = composition.runs;
  const duration = Math.max(1, Number(state.duration) || 4);
  const speed = Math.max(.1, Number(state.speed) || 1);
  const entryDuration = Math.min(1.65, duration * .42) / speed;
  const baseStagger = Number(state.stagger) / 1000 / speed;

  if (state.preset === 'rotating') {
    renderRotating(ctx, composition, state, t, duration);
    return;
  }

  const getP = (item, delay = 0) => clamp((t - delay) / Math.max(.12, entryDuration * .82));

  // Highlights and drawn accents are rendered before glyphs, so the text remains crisp.
  if (state.preset === 'marker') {
    // Phase B is tied to the completion of Phase A for each individual word.
    // This matters when the selected entrance is staggered or typewriter-based:
    // a marker must never overtake a word that has not appeared yet.
    const typewriterOrder = new Map();
    let cursor = 0;
    runs.forEach((run, index) => {
      typewriterOrder.set(index, cursor);
      cursor += [...run.word].length + 1;
    });
    const typewriterCharacters = Math.max(1, cursor - (runs.length ? 1 : 0));
    const typewriterDuration = Math.max(.6, entryDuration * .94);

    runs.forEach((item, index) => {
      if (!targetMatches(item, state.highlightTarget)) return;
      let entranceEnd;
      if (state.entryPreset === 'typewriter') {
        const startChar = typewriterOrder.get(index) || 0;
        entranceEnd = typewriterDuration * (startChar + [...item.word].length) / typewriterCharacters;
      } else {
        const entranceDelay = state.entryPreset === 'wordStagger' ? index * baseStagger : 0;
        entranceEnd = entranceDelay + entryDuration * .82;
      }
      const markerDuration = Math.max(.24, .52 / speed);
      const p = clamp((t - entranceEnd) / markerDuration);
      drawMarker(ctx, item, p, state, index);
    });
  }
  if (state.preset === 'underline') {
    runs.forEach((item, index) => drawMarker(ctx, item, clamp((t - entryDuration * .65 - item.wordIndex * baseStagger) / .48), { ...state, markerStyle: 'underline' }, index));
  }

  if (state.preset === 'rotating') return;
  runs.forEach((item, index) => {
    const staggered = state.preset === 'wordStagger' || (state.preset === 'marker' && state.entryPreset === 'wordStagger');
    const delay = staggered ? index * baseStagger : 0;
    const progress = getP(item, delay);
    const chosenEntry = state.preset === 'marker' ? state.entryPreset : state.preset;

    if (chosenEntry === 'typewriter' || state.preset === 'typewriter') {
      font(ctx, item.size, state, item.fontFamily || state.fontFamily);
      const totalChars = Math.max(1, runs.reduce((sum, r) => sum + r.word.length, 0) + runs.length - 1);
      const charDuration = Math.max(.6, entryDuration * .94);
      let before = 0;
      for (let j = 0; j < index; j++) before += runs[j].word.length + 1;
      const local = clamp((t / charDuration) * totalChars - before);
      const amount = Math.max(0, Math.min(item.word.length, Math.floor(local)));
      if (amount > 0) {
        const partial = item.word.slice(0, amount);
        const partialWidth = trackedWidth(ctx, partial, item.tracking);
        drawWord(ctx, { ...item, word: partial, width: partialWidth }, state, { alpha: 1 });
      }
      if (local < item.word.length && t < charDuration + .18) {
        const partial = item.word.slice(0, amount);
        const x = item.x + trackedWidth(ctx, partial, item.tracking);
        ctx.save(); ctx.fillStyle = state.subColor; ctx.fillRect(x + 3, item.y - item.size * .42, Math.max(2, item.size * .016), item.size * .82); ctx.restore();
      }
      return;
    }

    if (state.preset === 'charCascade') {
      font(ctx, item.size, state, item.fontFamily || state.fontFamily);
      let charX = item.x;
      [...item.word].forEach((char, charIndex) => {
        const cw = ctx.measureText(char).width + item.tracking;
        const cp = clamp((t - charIndex * .035 / speed - item.wordIndex * baseStagger) / Math.max(.3, entryDuration * .72));
        const e = ease(cp, state.easing);
        ctx.save(); ctx.globalAlpha = e; ctx.fillStyle = item.color;
        ctx.translate(charX + cw / 2, item.y + (1 - e) * item.size * .58);
        ctx.rotate((1 - e) * .13);
        ctx.fillText(char, -ctx.measureText(char).width / 2, 0);
        ctx.restore(); charX += cw;
      });
      return;
    }

    if (state.preset === 'tracking') {
      const e = ease(progress, state.easing);
      drawWord(ctx, item, state, { alpha: e, tracking: mix(item.size * .11, item.tracking, e), scaleX: mix(.92, 1, e) });
      return;
    }
    if (state.preset === 'flipUp') {
      const e = ease(progress, state.easing);
      drawWord(ctx, item, state, { alpha: e, scaleY: Math.max(.02, Math.sin(e * Math.PI / 2)), y: (1 - e) * item.size * .3 });
      return;
    }
    if (state.preset === 'glitch') {
      const e = ease(progress, state.easing);
      const glitchOn = t < entryDuration * 1.2 && Math.floor(t * 20 + item.wordIndex) % 3 !== 0;
      if (glitchOn) {
        const amp = (1 - e) * item.size * .045;
        drawWord(ctx, item, state, { alpha: .52 * e, x: -amp, color: '#ff477e' });
        drawWord(ctx, item, state, { alpha: .52 * e, x: amp, color: '#51e7ff' });
      }
      drawWord(ctx, item, state, { alpha: e });
      return;
    }
    if (state.preset === 'wipe') {
      const e = ease(progress, state.easing);
      drawWord(ctx, item, state, { alpha: 1, clip: { x: -item.width / 2, w: item.width * e } });
      return;
    }
    if (state.preset === 'bounce') {
      const e = ease(progress, 'power');
      const bounce = (1 - e) * Math.sin(progress * Math.PI * 3) * item.size * .14;
      drawWord(ctx, item, state, { alpha: e, y: (1 - e) * item.size * .55 - bounce, scaleY: mix(.9, 1, e) });
      return;
    }

    let entry = chosenEntry;
    if (state.preset === 'wordStagger') entry = 'wordStagger';
    const transform = entryTransform(entry, progress, item, state, index, t);
    if (state.preset === 'scalePop') transform.scaleX = transform.scaleY = mix(.7, 1, ease(progress, 'back'));
    drawWord(ctx, item, state, transform);
  });
}

export function getCanvasSize(state) {
  const base = RATIOS[state.ratio] || RATIOS['9:16'];
  const factor = Number(state.resolution || 1080) / 1080;
  return [Math.round(base[0] * factor), Math.round(base[1] * factor)];
}
