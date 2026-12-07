# MotionType Studio 2.0

Editor web de tipografia cinética para criativos, anúncios, Reels, Shorts e peças de social media.

## O que mudou nesta reconstrução

- Motor de renderização Canvas 2D orientado a tempo absoluto, usando GSAP 3.15.1 como catálogo de curvas de easing: o preview e a exportação usam a mesma função `renderFrame(canvas, state, seconds)`.
- Exportação quadro a quadro em MP4/H.264. O caminho principal usa Mediabunny 1.66.5 + WebCodecs; se o navegador não oferecer codificação AVC/H.264, há fallback para FFmpeg.wasm.
- Marker Sequence em duas etapas por palavra: A) preset de entrada selecionável; B) o marca-texto começa somente quando a palavra correspondente termina de entrar, inclusive com Word Stagger e Typewriter. É possível escolher o alvo (principal, complemento ou ambos) e o estilo do traço.
- Layout inline ou stacked, alinhamento e espaçamento configuráveis.
- 16 presets: Marker Sequence, Mask Rise, Word Stagger, Typewriter, Character Cascade, Rotating Words, Fade & Lift, Directional Slide, Blur Focus, Tracking Reveal, Flip Up, Scale Pop, Digital Glitch, Draw Underline, Wipe Reveal e Soft Bounce.
- Fonte principal e complementar independentes, fontes web e importação de fontes TTF, OTF e WOFF2 para a sessão atual.
- Cores independentes para texto principal, complemento, marca-texto e fundo.
- Seis proporções, 1080p/2K/4K, 30/60 FPS, duração, velocidade, stagger e easing.
- Scrubber, safe area, fullscreen, undo/redo e salvamento do projeto em JSON + armazenamento local.

## Requisitos

- Node.js 20.19+ ou 22.12+ (requisito do Vite 8).
- Navegador moderno. Para a exportação MP4 pelo caminho principal, o navegador precisa oferecer WebCodecs com codificação AVC/H.264. A aplicação verifica a capacidade antes de renderizar.
- Conexão com a internet no primeiro carregamento do codificador FFmpeg.wasm e das fontes web. As fontes próprias podem ser carregadas localmente.

## Rodar localmente

```bash
npm install
npm run dev
```

Abra o endereço local mostrado pelo Vite.

## Gerar versão de produção

```bash
npm run build
npm run preview
```

A pasta `dist/` pode ser publicada na Netlify. O `netlify.toml` já está configurado.

## Exportação

O motor calcula cada frame com `frame / fps`, sem depender do atraso visual do preview. No caminho principal, Mediabunny envia os frames ao codificador H.264 via WebCodecs e grava o contêiner MP4. Caso a codificação AVC não esteja disponível, o app renderiza uma sequência PNG e usa FFmpeg.wasm para criar MP4. O fallback é mais exigente em memória, principalmente em 4K/60 FPS e vídeos longos.

## Estrutura

```text
motiontype-studio/
├── index.html
├── src/
│   ├── engine.js   # composição tipográfica, presets e render determinístico
│   ├── main.js     # UI, estado, preview, projetos e exportação
│   └── style.css   # interface responsiva
├── public/
│   └── _headers
├── netlify.toml
└── package.json
```

## Observações técnicas

- A prévia é renderizada em resolução de trabalho, enquanto a exportação cria um canvas separado com a dimensão final selecionada.
- A qualidade do H.264 depende do encoder disponível no navegador/dispositivo; o app verifica a capacidade, mas não pode garantir desempenho idêntico em todos os hardwares.
- Fontes importadas pelo seletor de arquivo permanecem na sessão atual. Para reabrir o projeto em outro dispositivo, importe novamente a fonte correspondente.
