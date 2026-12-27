'use strict';

// Récords locales, combo y pantalla de inicio.
// Todo va dentro de una función para no chocar con nombres de otros scripts.
const records = (() => {
  const STORAGE_KEY = 'records';
  const MAX_TOP = 5;
  const MAX_NAME = 12;
  const DEFAULT_NAME = 'Anónimo';

  const startScreen = document.getElementById('start-screen');
  const startRecords = document.getElementById('start-records');
  const overlayRecords = document.getElementById('overlay-records');
  const message = document.getElementById('record-message');
  const form = document.getElementById('record-form');
  const nameInput = document.getElementById('record-name');
  const playBtn = document.getElementById('play-btn');

  let combo = 0;
  let gameCombo = 0; // mejor combo de la partida actual
  let finished = false;
  let pending = null; // puntuación que entró al top y aún no se guarda
  let savedRank = -1;

  function toCount(value) {
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  }

  function cleanName(value) {
    const name = typeof value === 'string' ? value.trim().slice(0, MAX_NAME) : '';
    return name || DEFAULT_NAME;
  }

  function load() {
    const data = { top: [], bestCombo: 0, maxLines: 0 };
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(raw?.top)) {
        data.top = raw.top
          .map(e => ({ name: cleanName(e?.name), score: toCount(e?.score), lines: toCount(e?.lines) }))
          .filter(e => e.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, MAX_TOP);
      }
      data.bestCombo = toCount(raw?.bestCombo);
      data.maxLines = toCount(raw?.maxLines);
    } catch (e) {}
    return data;
  }

  function store(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  // Posición que ocuparía la puntuación en el top, o -1 si no entra.
  // Con empate, queda primero la que ya estaba.
  function rankFor(top, points) {
    if (points <= 0) return -1;
    let i = top.findIndex(e => points > e.score);
    if (i === -1) i = top.length;
    return i < MAX_TOP ? i : -1;
  }

  function insert(data, entry) {
    const rank = rankFor(data.top, entry.score);
    if (rank !== -1) {
      data.top.splice(rank, 0, entry);
      data.top.length = Math.min(data.top.length, MAX_TOP);
    }
    return rank;
  }

  function addRow(body, cells, className) {
    const row = body.insertRow();
    if (className) row.className = className;
    for (const text of cells) row.insertCell().textContent = text;
    return row;
  }

  function render(container, data, highlight = -1) {
    const body = container.querySelector('tbody');
    body.replaceChildren();
    data.top.forEach((e, i) => {
      addRow(body, [i + 1, e.name, e.score.toLocaleString(), e.lines], i === highlight ? 'current' : '');
    });
    if (!data.top.length) addRow(body, ['Aún no hay récords'], 'empty').cells[0].colSpan = 4;
    container.querySelector('.best-combo').textContent = data.bestCombo;
    container.querySelector('.max-lines').textContent = data.maxLines;
  }

  // Tabla del game over; mientras falta guardar muestra una vista previa de la fila.
  function renderGameOver() {
    const data = load();
    let highlight = savedRank;
    if (pending) highlight = insert(data, { ...pending, name: cleanName(nameInput.value) });
    render(overlayRecords, data, highlight);
  }

  function save() {
    if (!pending) return;
    const data = load();
    savedRank = insert(data, { ...pending, name: cleanName(nameInput.value) });
    store(data);
    pending = null;
    form.hidden = true;
  }

  // La llama init() al empezar cada partida.
  function reset() {
    save(); // si se reinicia sin guardar, no se pierde la puntuación
    combo = 0;
    gameCombo = 0;
    finished = false;
    savedRank = -1;
    overlayRecords.hidden = true;
    startScreen.classList.add('hidden');
    document.activeElement?.blur(); // evita que Space active un botón
  }

  // La llama lockPiece() por cada pieza fijada.
  function lock(clearedLines) {
    combo = clearedLines ? combo + 1 : 0;
    gameCombo = Math.max(gameCombo, combo);
  }

  // La llama endGame().
  function end() {
    if (finished) return;
    finished = true;

    const data = load();
    data.bestCombo = Math.max(data.bestCombo, gameCombo);
    data.maxLines = Math.max(data.maxLines, lines);
    store(data);

    const qualifies = rankFor(data.top, score) !== -1;
    pending = qualifies ? { score, lines } : null;
    nameInput.value = '';
    message.hidden = !qualifies;
    form.hidden = !qualifies;
    overlayRecords.hidden = false;
    renderGameOver();
    if (qualifies) nameInput.focus();
  }

  function clearRecords() {
    if (!confirm('¿Seguro que quieres borrar todos los récords?')) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
    pending = null; // la partida recién terminada también se descarta
    savedRank = -1;
    message.hidden = true;
    form.hidden = true;
    render(startRecords, load());
    renderGameOver();
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    save();
    renderGameOver();
  });

  nameInput.addEventListener('input', renderGameOver);

  for (const btn of document.querySelectorAll('.reset-records')) {
    btn.addEventListener('click', () => {
      btn.blur();
      clearRecords();
    });
  }

  playBtn.addEventListener('click', init);
  window.addEventListener('pagehide', save); // recargar o cerrar no pierde la puntuación

  // En la pantalla de inicio o al escribir el nombre, ninguna tecla llega al juego.
  window.addEventListener('keydown', e => {
    if (!startScreen.classList.contains('hidden') || document.activeElement === nameInput) e.stopPropagation();
  }, true);

  render(startRecords, load());
  startScreen.classList.remove('hidden');

  return { reset, lock, end };
})();
