'use strict';

/* ============================================================
   Super Snake Designer v2 — game.js
   Motor do jogo + input (teclado/touch) + lógica do Designer,
   tudo no namespace global window.SnakeApp.
   Sem ES modules, sem fetch, sem CDN. Funciona via file://.
   ============================================================ */

window.SnakeApp = (function () {

  /* ---------- Constantes ---------- */
  const CANVAS_PX = 560;                 // lado do canvas em px (quadrado)
  const DIRECTION_BUFFER_MAX = 2;        // capacidade máxima do buffer de direções
  const SWIPE_THRESHOLD = 30;            // deslocamento mínimo p/ swipe (px)

  const STORAGE_HIGHSCORE = 'snake.v2.highscore';
  const STORAGE_CONFIG = 'snake.v2.config';

  // Tokens das 5 skins (fonte de verdade das cores do canvas)
  const THEMES = {
    neon: {
      label: 'Neon',
      bg: '#08080f',
      grid: 'rgba(0,240,255,0.12)',
      boardBg: 'rgba(10,10,22,0.92)',
      snakeHead: '#00ff9d',
      snakeBody: '#00d9a3',
      snakeGlow: 'rgba(0,255,157,0.55)',
      food: '#ff2ec4',
      foodGlow: 'rgba(255,46,196,0.55)',
      accent: '#00f0ff',
      accentSecondary: '#ff2ec4',
      swatch: ['#00ff9d', '#00f0ff', '#ff2ec4']
    },
    retro: {
      label: 'Retro',
      bg: '#0a0a10',
      grid: 'rgba(51,255,51,0.10)',
      boardBg: 'rgba(10,10,16,0.95)',
      snakeHead: '#7dff3d',
      snakeBody: '#33cc33',
      snakeGlow: 'rgba(51,255,51,0.45)',
      food: '#ff3b30',
      foodGlow: 'rgba(255,59,48,0.50)',
      accent: '#ffb000',
      accentSecondary: '#33ff33',
      swatch: ['#33ff33', '#ffb000', '#ff3b30']
    },
    ice: {
      label: 'Ice',
      bg: '#071626',
      grid: 'rgba(125,211,252,0.12)',
      boardBg: 'rgba(8,20,38,0.95)',
      snakeHead: '#e0f7ff',
      snakeBody: '#7dd3fc',
      snakeGlow: 'rgba(125,211,252,0.55)',
      food: '#38bdf8',
      foodGlow: 'rgba(56,189,248,0.55)',
      accent: '#7dd3fc',
      accentSecondary: '#e0f7ff',
      swatch: ['#7dd3fc', '#38bdf8', '#e0f7ff']
    },
    fire: {
      label: 'Fire',
      bg: '#160a0a',
      grid: 'rgba(255,107,53,0.12)',
      boardBg: 'rgba(24,11,10,0.95)',
      snakeHead: '#ffd166',
      snakeBody: '#ff9f1c',
      snakeGlow: 'rgba(255,159,28,0.60)',
      food: '#ff3b30',
      foodGlow: 'rgba(255,59,48,0.60)',
      accent: '#ff6b35',
      accentSecondary: '#ffd166',
      swatch: ['#ff9f1c', '#ff6b35', '#ffd166']
    },
    gold: {
      label: 'Gold',
      bg: '#12100c',
      grid: 'rgba(255,215,0,0.12)',
      boardBg: 'rgba(20,17,12,0.95)',
      snakeHead: '#fff3b0',
      snakeBody: '#f6d365',
      snakeGlow: 'rgba(246,211,101,0.60)',
      food: '#fffbe6',
      foodGlow: 'rgba(255,251,230,0.60)',
      accent: '#ffd700',
      accentSecondary: '#f6d365',
      swatch: ['#f6d365', '#ffd700', '#fffbe6']
    }
  };

  // Velocidades do tick (ms por célula)
  const SPEEDS = {
    slow: { label: 'Lenta', ms: 220 },
    normal: { label: 'Normal', ms: 150 },
    fast: { label: 'Rápida', ms: 90 }
  };

  // Tamanhos de grid disponíveis (células por lado)
  const GRID_SIZES = [15, 20, 25, 30];

  // Deltas de movimento por direção
  const DELTA = {
    UP: { dx: 0, dy: -1 },
    DOWN: { dx: 0, dy: 1 },
    LEFT: { dx: -1, dy: 0 },
    RIGHT: { dx: 1, dy: 0 }
  };

  // Direção oposta (proibida por ser inversão de 180°)
  const OPPOSITE = { UP: 'DOWN', DOWN: 'UP', LEFT: 'RIGHT', RIGHT: 'LEFT' };

  // Mapeamento teclado (e.code) → direção
  const KEY_TO_DIR = {
    ArrowUp: 'UP', KeyW: 'UP',
    ArrowDown: 'DOWN', KeyS: 'DOWN',
    ArrowLeft: 'LEFT', KeyA: 'LEFT',
    ArrowRight: 'RIGHT', KeyD: 'RIGHT'
  };

  // Paleta de cores para override da cobra (a primeira é "auto")
  const COLOR_PALETTE = [
    '#00ff9d', '#00f0ff', '#ff2ec4', '#ffd700', '#ff6b35',
    '#7dd3fc', '#f6d365', '#33ff33', '#ff3b30', '#ffffff'
  ];

  /* ---------- Referências de DOM ---------- */
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  /* ---------- Estado e config ---------- */
  const state = {
    status: 'READY',        // READY | RUNNING | PAUSED | GAME_OVER
    snake: [],
    direction: 'RIGHT',
    directionQueue: [],
    food: { x: 0, y: 0 },
    score: 0,
    highScore: 0,
    growing: false
  };

  const config = {
    theme: 'neon',
    snakeColor: null,       // override da cor da cobra; null = usar a skin
    speed: 'normal',
    speedMs: 150,
    grid: 20
  };

  let timerId = null;       // id do setInterval do loop
  let touchStart = null;    // dados do início do toque (swipe/tap)
  let runGrid = 20;         // grid congelado no início da partida (config pode mudar no meio)

  /* ---------- Helpers ---------- */
  const clampGrid = (n) => (GRID_SIZES.includes(n) ? n : 20);

  // Tema efetivo aplicando o override de cor da cobra
  function effectiveTheme() {
    const theme = THEMES[config.theme] || THEMES.neon;
    if (config.snakeColor) {
      return Object.assign({}, theme, {
        snakeHead: config.snakeColor,
        snakeBody: config.snakeColor
      });
    }
    return theme;
  }

  // Tamanho da célula em px
  function cellSize() {
    return CANVAS_PX / runGrid;
  }

  /* ---------- Persistência ---------- */
  function loadHighScore() {
    try {
      state.highScore = parseInt(localStorage.getItem(STORAGE_HIGHSCORE), 10) || 0;
    } catch (e) {
      state.highScore = 0;
    }
  }

  function saveHighScore() {
    try {
      localStorage.setItem(STORAGE_HIGHSCORE, String(state.highScore));
    } catch (e) { /* armazenamento indisponível */ }
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_CONFIG);
      if (raw) {
        const data = JSON.parse(raw);
        if (data && typeof data === 'object') {
          if (THEMES[data.theme]) config.theme = data.theme;
          config.snakeColor = (typeof data.snakeColor === 'string') ? data.snakeColor : null;
          if (SPEEDS[data.speed]) config.speed = data.speed;
          config.grid = clampGrid(data.grid);
        }
      }
    } catch (e) { /* config corrompida → usa padrão */ }
    config.speedMs = SPEEDS[config.speed].ms;
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORAGE_CONFIG, JSON.stringify({
        theme: config.theme,
        snakeColor: config.snakeColor,
        speed: config.speed,
        grid: config.grid
      }));
    } catch (e) { /* armazenamento indisponível */ }
  }

  /* ---------- Comida ---------- */
  function spawnFood() {
    const g = runGrid;
    const occupied = new Set(state.snake.map((s) => s.x + ',' + s.y));
    const free = [];
    for (let y = 0; y < g; y++) {
      for (let x = 0; x < g; x++) {
        if (!occupied.has(x + ',' + y)) free.push({ x, y });
      }
    }
    state.food = free.length
      ? free[Math.floor(Math.random() * free.length)]
      : { x: -1, y: -1 }; // tabuleiro cheio (vitória improvável)
  }

  /* ---------- Loop do jogo ---------- */
  function startLoop() {
    stopLoop();
    timerId = setInterval(() => tick(), config.speedMs);
  }

  function stopLoop() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  /* ---------- API pública do jogo ---------- */
  function reset() {
    stopLoop();
    runGrid = config.grid; // congela o grid desta partida
    const g = runGrid;
    const cy = Math.floor(g / 2);
    const cx = Math.floor(g / 2);
    state.snake = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }];
    state.direction = 'RIGHT';
    state.directionQueue = [];
    state.score = 0;
    state.growing = false;
    state.status = 'READY';
    spawnFood();
    onScoreChange();
    onStateChange();
    render();
  }

  function start() {
    if (state.status === 'RUNNING') return;
    if (state.status === 'READY') reset();
    state.status = 'RUNNING';
    startLoop();
    onStateChange();
  }

  function pause() {
    if (state.status !== 'RUNNING') return;
    stopLoop();
    state.status = 'PAUSED';
    onStateChange();
  }

  function resume() {
    if (state.status !== 'PAUSED') return;
    state.status = 'RUNNING';
    startLoop();
    onStateChange();
  }

  // Consome a próxima direção do buffer (ou mantém a atual)
  function nextDirection() {
    if (state.directionQueue.length > 0) {
      state.direction = state.directionQueue.shift();
    }
    return state.direction;
  }

  function tick() {
    const dir = nextDirection();
    const delta = DELTA[dir];
    const head = state.snake[0];
    const newHead = { x: head.x + delta.dx, y: head.y + delta.dy };
    const g = runGrid;

    // Colisão com parede (sem wrap)
    if (newHead.x < 0 || newHead.x >= g || newHead.y < 0 || newHead.y >= g) {
      gameOver();
      return;
    }

    // Autocolisão: ignora a cauda no tick em que ela vai se mover (não-crescimento)
    const willEat = newHead.x === state.food.x && newHead.y === state.food.y;
    const segments = state.snake.slice(1);
    let collidable = segments;
    if (!willEat && segments.length > 0) collidable = segments.slice(0, -1);

    if (collidable.some((s) => s.x === newHead.x && s.y === newHead.y)) {
      gameOver();
      return;
    }

    // Move: insere a cabeça; cauda só recua se não comeu
    state.snake.unshift(newHead);
    if (willEat) {
      state.score += 10;
      state.growing = true;
      if (state.score > state.highScore) {
        state.highScore = state.score;
        saveHighScore();
      }
      spawnFood();
      onScoreChange();
    } else {
      state.growing = false;
      state.snake.pop();
    }

    render();
  }

  function gameOver() {
    stopLoop();
    state.status = 'GAME_OVER';
    onScoreChange();
    onStateChange();
    render();
  }

  /* ---------- Input: buffer de direções ---------- */
  function queueDirection(dir) {
    if (!DELTA[dir]) return;
    const last = state.directionQueue.length
      ? state.directionQueue[state.directionQueue.length - 1]
      : state.direction;
    // Rejeita inversão de 180° contra a direção atual OU a última enfileirada
    if (dir === OPPOSITE[last]) return;
    if (state.directionQueue.length < DIRECTION_BUFFER_MAX) {
      state.directionQueue.push(dir);
    }
  }

  /* ---------- Input: teclado ---------- */
  function inputToggle() {
    if (state.status === 'READY') start();
    else if (state.status === 'RUNNING') pause();
    else if (state.status === 'PAUSED') resume();
    else if (state.status === 'GAME_OVER') reset();
  }

  function inputDirection(dir) {
    if (state.status === 'GAME_OVER') {
      reset();
      return;
    }
    if (state.status === 'READY') start();
    if (state.status === 'RUNNING') queueDirection(dir);
  }

  function onKeyDown(e) {
    if (KEY_TO_DIR[e.code]) {
      e.preventDefault(); // evita scroll com as setas
      inputDirection(KEY_TO_DIR[e.code]);
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault(); // evita scroll
      inputToggle();
    } else if (e.code === 'KeyR') {
      e.preventDefault();
      reset();
    }
  }

  /* ---------- Input: touch/swipe ---------- */
  function onTouchStart(e) {
    const t = e.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY, id: t.identifier };
  }

  function onTouchEnd(e) {
    if (!touchStart) return;
    let t = null;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === touchStart.id) {
        t = e.changedTouches[i];
        break;
      }
    }
    if (!t) t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;

    const dist = Math.sqrt(dx * dx + dy * dy);

    // Tap (sem deslocamento) → alterna pausa
    if (dist < SWIPE_THRESHOLD) {
      inputToggle();
      return;
    }

    // Swipe → eixo dominante define a direção
    if (Math.abs(dx) > Math.abs(dy)) {
      inputDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      inputDirection(dy > 0 ? 'DOWN' : 'UP');
    }
  }

  function wireTouchButtons() {
    document.querySelectorAll('.touch-btn[data-dir]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        inputDirection(btn.dataset.dir);
      });
    });
    document.querySelectorAll('.touch-btn[data-action="pause"]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        inputToggle();
      });
    });
  }

  /* ---------- Renderização ---------- */
  function roundRectPath(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawFood(theme, size) {
    if (state.food.x < 0) return; // tabuleiro cheio
    const cx = state.food.x * size + size / 2;
    const cy = state.food.y * size + size / 2;
    const r = size * 0.3;

    ctx.save();
    ctx.shadowColor = theme.foodGlow;
    ctx.shadowBlur = size * 0.8;
    ctx.fillStyle = theme.food;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Brilho interno
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.2, cy - r * 0.25, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEyes(theme, size) {
    const head = state.snake[0];
    if (!head) return;
    const d = DELTA[state.direction];
    const cx = head.x * size + size / 2;
    const cy = head.y * size + size / 2;
    const eyeR = size * 0.09;
    const off = size * 0.18; // deslocamento perpendicular
    const fwd = size * 0.16; // deslocamento para frente
    const px = -d.dy;
    const py = d.dx;

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    [
      { x: cx + d.dx * fwd + px * off, y: cy + d.dy * fwd + py * off },
      { x: cx + d.dx * fwd - px * off, y: cy + d.dy * fwd - py * off }
    ].forEach((eye) => {
      ctx.beginPath();
      ctx.arc(eye.x, eye.y, eyeR, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawSnake(theme, size) {
    const pad = Math.max(1.5, size * 0.08);
    for (let i = state.snake.length - 1; i >= 0; i--) {
      const seg = state.snake[i];
      const isHead = i === 0;
      const x = seg.x * size;
      const y = seg.y * size;

      ctx.save();
      ctx.beginPath(); // zera o path acumulado antes de cada segmento
      if (isHead) {
        ctx.shadowColor = theme.snakeGlow;
        ctx.shadowBlur = size * 0.7;
        ctx.fillStyle = theme.snakeHead;
        roundRectPath(x + pad * 0.6, y + pad * 0.6, size - pad * 1.2, size - pad * 1.2, size * 0.3);
      } else {
        ctx.fillStyle = theme.snakeBody;
        roundRectPath(x + pad, y + pad, size - pad * 2, size - pad * 2, size * 0.25);
      }
      ctx.fill();
      ctx.restore();
    }
    drawEyes(theme, size);
  }

  function render() {
    const theme = effectiveTheme();
    const size = cellSize();
    const g = runGrid;

    // Fundo do tabuleiro
    ctx.clearRect(0, 0, CANVAS_PX, CANVAS_PX);
    ctx.fillStyle = theme.boardBg;
    ctx.fillRect(0, 0, CANVAS_PX, CANVAS_PX);

    // Grade
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < g; i++) {
      const p = Math.round(i * size);
      ctx.moveTo(p, 0);
      ctx.lineTo(p, CANVAS_PX);
      ctx.moveTo(0, p);
      ctx.lineTo(CANVAS_PX, p);
    }
    ctx.stroke();

    drawFood(theme, size);
    drawSnake(theme, size);
  }

  /* ---------- Hooks (atualizam DOM) ---------- */
  function onStateChange() {
    const overlay = document.getElementById('game-overlay');
    const title = document.getElementById('overlay-title');
    const subtitle = document.getElementById('overlay-subtitle');
    const btn = document.getElementById('btn-restart');

    if (state.status === 'RUNNING') {
      overlay.hidden = true;
      return;
    }
    overlay.hidden = false;

    if (state.status === 'READY') {
      title.textContent = 'Super Snake Designer';
      subtitle.textContent = 'Pressione Espaço ou toque para começar';
      btn.hidden = true;
    } else if (state.status === 'PAUSED') {
      title.textContent = 'Pausado';
      subtitle.textContent = 'Pressione Espaço para continuar';
      btn.hidden = true;
    } else if (state.status === 'GAME_OVER') {
      title.textContent = 'Game Over';
      subtitle.textContent = `Pontuação: ${state.score} — Recorde: ${state.highScore}`;
      btn.hidden = false;
    }
  }

  function onScoreChange() {
    document.getElementById('hud-score').textContent = String(state.score);
    document.getElementById('hud-highscore').textContent = String(state.highScore);
  }

  function onConfigChange() {
    document.getElementById('hud-speed').textContent = SPEEDS[config.speed].label;
    document.body.dataset.theme = config.theme; // chrome da página acompanha a skin
    syncDesignerUI();
    render();
  }

  /* ---------- Designer: UI do painel ---------- */
  function buildSkinCards() {
    const wrap = document.getElementById('skin-cards');
    Object.keys(THEMES).forEach((key) => {
      const theme = THEMES[key];
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'skin-card';
      card.dataset.skin = key;
      const swatches = theme.swatch
        .map((c) => `<span class="swatch-dot" style="background:${c}"></span>`)
        .join('');
      card.innerHTML = `<span class="skin-swatches">${swatches}</span><span class="skin-label">${theme.label}</span>`;
      card.addEventListener('click', () => setTheme(key));
      wrap.appendChild(card);
    });
  }

  function setTheme(key) {
    if (!THEMES[key]) return;
    config.theme = key;
    saveConfig();
    onConfigChange(); // efeito visual imediato
  }

  function buildColorPalette() {
    const wrap = document.getElementById('color-palette');

    // Opção "auto": usa a cor da skin (snakeColor = null)
    const auto = document.createElement('button');
    auto.type = 'button';
    auto.className = 'color-swatch auto';
    auto.title = 'Usar cor da skin';
    auto.setAttribute('aria-label', 'Usar cor da skin');
    auto.addEventListener('click', () => setSnakeColor(null));
    wrap.appendChild(auto);

    COLOR_PALETTE.forEach((color) => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'color-swatch';
      sw.dataset.color = color;
      sw.style.background = color;
      sw.title = color;
      sw.setAttribute('aria-label', `Cor ${color}`);
      sw.addEventListener('click', () => setSnakeColor(color));
      wrap.appendChild(sw);
    });
  }

  function setSnakeColor(color) {
    config.snakeColor = color;
    saveConfig();
    onConfigChange(); // efeito visual imediato
  }

  function buildSpeedOptions() {
    const wrap = document.getElementById('speed-options');
    Object.keys(SPEEDS).forEach((key) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.dataset.speed = key;
      btn.textContent = SPEEDS[key].label;
      btn.addEventListener('click', () => setSpeed(key));
      wrap.appendChild(btn);
    });
  }

  function setSpeed(key) {
    if (!SPEEDS[key]) return;
    config.speed = key;
    config.speedMs = SPEEDS[key].ms;
    saveConfig();
    onConfigChange(); // aplica no próximo start/reset
  }

  function buildGridOptions() {
    const wrap = document.getElementById('grid-options');
    GRID_SIZES.forEach((g) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.dataset.grid = String(g);
      btn.textContent = String(g);
      btn.title = `${g} × ${g}`;
      btn.addEventListener('click', () => setGrid(g));
      wrap.appendChild(btn);
    });
  }

  function setGrid(g) {
    if (!GRID_SIZES.includes(g)) return;
    config.grid = g;
    saveConfig();
    onConfigChange(); // aplica no próximo start/reset
  }

  // Sincroniza o estado "ativo" de todos os controles do painel
  function syncDesignerUI() {
    document.querySelectorAll('.skin-card').forEach((c) => {
      c.classList.toggle('active', c.dataset.skin === config.theme);
    });
    document.querySelectorAll('.color-swatch').forEach((c) => {
      const isAuto = c.classList.contains('auto');
      const isActive = isAuto ? config.snakeColor === null : c.dataset.color === config.snakeColor;
      c.classList.toggle('active', isActive);
    });
    document.querySelectorAll('#speed-options .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.speed === config.speed);
    });
    document.querySelectorAll('#grid-options .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.grid === String(config.grid));
    });
  }

  /* ---------- Bootstrap ---------- */
  function init() {
    canvas.width = CANVAS_PX;
    canvas.height = CANVAS_PX;

    loadHighScore();
    loadConfig();

    // Designer UI
    buildSkinCards();
    buildColorPalette();
    buildSpeedOptions();
    buildGridOptions();
    wireTouchButtons();

    // Input
    document.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchend', onTouchEnd, { passive: true });
    document.getElementById('btn-restart').addEventListener('click', () => reset());

    reset();
    onConfigChange();
    onScoreChange();
  }

  /* ---------- Contrato público window.SnakeApp ---------- */
  return {
    state,
    config,
    THEMES,
    SPEEDS,
    GRID_SIZES,
    start,
    pause,
    resume,
    reset,
    tick,
    queueDirection,
    render,
    onStateChange,
    onScoreChange,
    onConfigChange,
    init
  };
})();

// Bootstrap único no carregamento da página
window.SnakeApp.init();
