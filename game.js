'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#9e9e9e', // tuerca - gray
  '#5c6bc0', // bomba - indigo
  '#5c6bc0', // rayo
  '#5c6bc0', // tinte
  '#5c6bc0', // gravedad
  '#5c6bc0', // congelar
  '#f06292', // comodín - pink
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // tuerca
  [[9]],                                       // bomba
  [[10]],                                      // rayo
  [[11]],                                      // tinte
  [[12]],                                      // gravedad
  [[13]],                                      // congelar
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const NUT_CHANCE = 0.05; // probabilidad de que salga la tuerca
const POWERUP_CHANCE = 0.05; // probabilidad de que salga un power-up (cualquiera de los 5)
const FREEZE_MS = 5000;
const BLAST_SCORE = 10; // puntos por bloque destruido con bomba o rayo

const BOMB = 9, BOLT = 10, TINT = 11, GRAVITY = 12, FREEZE = 13, WILD = 14;
const POWERUPS = [BOMB, BOLT, TINT, GRAVITY, FREEZE];
const ICONS = {
  [BOMB]: '💣',
  [BOLT]: '⚡',
  [TINT]: '🎨',
  [GRAVITY]: '⬇️',
  [FREEZE]: '❄️',
  [WILD]: '★',
};

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggle = document.getElementById('theme-toggle');
const themeText = document.getElementById('theme-text');
const pauseMenu = document.getElementById('pause-menu');
const pauseMain = document.getElementById('pause-main');
const pauseControls = document.getElementById('pause-controls');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const controlsBtn = document.getElementById('controls-btn');
const controlsBackBtn = document.getElementById('controls-back-btn');
const startLevelSelect = document.getElementById('start-level');

const GRID_COLORS = { dark: '#22222e', light: '#e1e3ee' };
const BLOCK_EDGE = { dark: null, light: 'rgba(0,0,0,0.35)' };

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, freezeMs, animId;
let startLevel; // nivel con el que empezó la partida actual
const playKeys = new Set(); // teclas presionadas durante el juego; se vacía al cerrar el menú

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const roll = Math.random();
  let type;
  if (roll < NUT_CHANCE) type = 8;
  else if (roll < NUT_CHANCE + POWERUP_CHANCE) type = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
  else type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function speedForLevel(level) {
  return Math.max(100, 1000 - (level - 1) * 90);
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    const gaps = board[r].filter(v => v === 0).length;
    if (gaps === 0 || (gaps === 1 && board[r].includes(WILD))) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[Math.min(cleared, 4)]) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = speedForLevel(level);
    updateHUD();
  }
}

function destroyCell(r, c) {
  if (!board[r][c]) return;
  board[r][c] = 0;
  score += BLAST_SCORE * level;
}

function explode(x, y) {
  for (let r = Math.max(0, y - 1); r <= Math.min(ROWS - 1, y + 1); r++)
    for (let c = Math.max(0, x - 1); c <= Math.min(COLS - 1, x + 1); c++)
      destroyCell(r, c);
}

function strike(x, y) {
  for (let r = 0; r < ROWS; r++) destroyCell(r, x);
  for (let c = 0; c < COLS; c++) destroyCell(y, c);
  board.splice(y, 1);
  board.unshift(new Array(COLS).fill(0));
}

function tint(x, y) {
  let target = y + 1 < ROWS ? board[y + 1][x] : 0;
  if (!target || target === WILD) {
    const colors = [...new Set(board.flat())].filter(v => v && v !== WILD);
    if (!colors.length) return;
    target = colors[Math.floor(Math.random() * colors.length)];
  }
  board = board.map(row => row.map(v => (v === target ? WILD : v)));
}

function applyGravity() {
  for (let c = 0; c < COLS; c++) {
    const stack = board.map(row => row[c]).filter(v => v);
    const empty = ROWS - stack.length;
    for (let r = 0; r < ROWS; r++) board[r][c] = r < empty ? 0 : stack[r - empty];
  }
}

function applyPowerup(type, x, y) {
  switch (type) {
    case BOMB: explode(x, y); break;
    case BOLT: strike(x, y); break;
    case TINT: tint(x, y); break;
    case GRAVITY: applyGravity(); break;
    case FREEZE: freezeMs = FREEZE_MS; break;
  }
  updateHUD();
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  if (POWERUPS.includes(current.type)) applyPowerup(current.type, current.x, current.y);
  else merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function currentTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function applyTheme(theme) {
  if (theme === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  themeToggle.setAttribute('aria-checked', String(theme === 'light'));
  themeText.textContent = theme === 'light' ? 'Claro' : 'Oscuro';
  if (next) drawNext();
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  const edge = BLOCK_EDGE[currentTheme()];
  if (edge) {
    context.strokeStyle = edge;
    context.lineWidth = 1;
    context.strokeRect(x * size + 1.5, y * size + 1.5, size - 3, size - 3);
  }
  const icon = ICONS[colorIndex];
  if (icon) {
    context.fillStyle = '#fff';
    context.font = `${Math.floor(size * 0.6)}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(icon, x * size + size / 2, y * size + size / 2 + 1);
  }
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = GRID_COLORS[currentTheme()];
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);

  // barra de tiempo restante de Congelar
  if (freezeMs > 0) {
    ctx.fillStyle = '#29b6f6';
    ctx.fillRect(0, 0, canvas.width * (freezeMs / FREEZE_MS), 5);
  }
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function showPauseControls(show) {
  pauseMain.classList.toggle('hidden', show);
  pauseControls.classList.toggle('hidden', !show);
}

function closePauseMenu() {
  pauseMenu.classList.add('hidden');
  showPauseControls(false);
  document.activeElement?.blur(); // evita que Space o las flechas actúen sobre un control
  playKeys.clear(); // las teclas que sigan presionadas se ignoran hasta soltarlas
}

function togglePause() {
  if (gameOver || !current) return;
  paused = !paused;
  if (!paused) {
    closePauseMenu();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    pauseMenu.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  if (freezeMs > 0) freezeMs = Math.max(0, freezeMs - dt);
  else dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  if (!gameOver) animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  startLevel = Number(startLevelSelect.value);
  level = startLevel;
  paused = false;
  gameOver = false;
  dropInterval = speedForLevel(level);
  dropAccum = 0;
  freezeMs = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  closePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.repeat) return;
    if (e.code === 'Escape' && !pauseControls.classList.contains('hidden')) {
      showPauseControls(false);
      controlsBtn.focus();
    } else if (e.code === 'Escape' && e.target === startLevelSelect) {
      startLevelSelect.blur(); // el primer Escape solo suelta el selector
    } else {
      togglePause();
    }
    return;
  }
  if (paused || gameOver) return;
  // una repetición solo cuenta si la tecla se presionó durante el juego
  if (!e.repeat) {
    playKeys.add(e.code);
  } else if (!playKeys.has(e.code)) {
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);
resumeBtn.addEventListener('click', togglePause);
pauseRestartBtn.addEventListener('click', init);
controlsBtn.addEventListener('click', () => {
  showPauseControls(true);
  controlsBackBtn.focus();
});
controlsBackBtn.addEventListener('click', () => {
  showPauseControls(false);
  controlsBtn.focus();
});

themeToggle.addEventListener('click', () => {
  const theme = currentTheme() === 'light' ? 'dark' : 'light';
  applyTheme(theme);
  try { localStorage.setItem('theme', theme); } catch (e) {}
  themeToggle.blur(); // evita que Space active el botón
});

applyTheme(currentTheme());

init();
