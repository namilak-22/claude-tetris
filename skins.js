'use strict';

// Temas visuales. Se carga en <head>, antes que game.js, así que las constantes
// de game.js (COLORS, GRID_COLORS, BLOCK_EDGE, currentTheme) solo se pueden usar
// dentro de funciones y getters que se llamen después.
//
// Cada skin define:
//   colors    → color por tipo de pieza (índices 1–14, igual que COLORS)
//   grid      → color de la cuadrícula en cada tema
//   iconColor → color de los íconos de texto
//   drawBlock → dibuja el cuerpo de un bloque en (px, py); no debe tocar
//               globalAlpha, que lo controla game.js (pieza fantasma)
// navegadores viejos sin roundRect: esquinas rectas en vez de romper el juego
function roundedPath(context, x, y, w, h, radius) {
  context.beginPath();
  if (context.roundRect) context.roundRect(x, y, w, h, radius);
  else context.rect(x, y, w, h);
}

const SKINS = {
  retro: {
    get colors() { return COLORS; },
    get grid() { return GRID_COLORS; },
    iconColor: '#fff',
    drawBlock(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      // highlight
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
      const edge = BLOCK_EDGE[currentTheme()];
      if (edge) {
        context.strokeStyle = edge;
        context.lineWidth = 1;
        context.strokeRect(px + 1.5, py + 1.5, size - 3, size - 3);
      }
    },
  },

  neon: {
    colors: [
      null,
      '#00f5ff', '#fff200', '#d500f9', '#39ff14', '#ff1744', '#2979ff', '#ff9100',
      '#b0bec5',
      '#7c4dff', '#7c4dff', '#7c4dff', '#7c4dff', '#7c4dff',
      '#ff2d95',
    ],
    grid: { dark: '#15152b', light: '#15152b' },
    iconColor: '#fff',
    drawBlock(context, px, py, size, color) {
      context.shadowColor = color;
      context.shadowBlur = size * 0.45;
      context.fillStyle = color;
      context.fillRect(px + 3, py + 3, size - 6, size - 6);
      context.shadowBlur = 0;
      // centro oscuro: deja un "tubo" de luz alrededor
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(px + 6, py + 6, size - 12, size - 12);
    },
  },

  pastel: {
    colors: [
      null,
      '#a8e6ef', '#fdeaa7', '#d7bde2', '#b8e0bd', '#f5b7b1', '#bcd4f6', '#fbd1a2',
      '#cfd0d6',
      '#b3bcee', '#b3bcee', '#b3bcee', '#b3bcee', '#b3bcee',
      '#f8bbd0',
    ],
    grid: { dark: '#3b3550', light: '#eee4f2' },
    iconColor: '#4a3b63',
    drawBlock(context, px, py, size, color) {
      context.fillStyle = color;
      roundedPath(context, px + 1.5, py + 1.5, size - 3, size - 3, size * 0.3);
      context.fill();
      if (currentTheme() === 'light') {
        context.strokeStyle = 'rgba(90,60,120,0.75)';
        context.lineWidth = 1.5;
        context.stroke();
      }
      // brillo redondeado
      context.fillStyle = 'rgba(255,255,255,0.45)';
      roundedPath(context, px + 6, py + 4, size - 12, size * 0.2, size * 0.1);
      context.fill();
    },
  },

  pixel: {
    colors: [
      null,
      '#00acc1', '#f9a825', '#8e24aa', '#43a047', '#e53935', '#1e88e5', '#ef6c00',
      '#757575',
      '#3949ab', '#3949ab', '#3949ab', '#3949ab', '#3949ab',
      '#d81b60',
    ],
    grid: { dark: '#2c2c2c', light: '#d8d2c0' },
    iconColor: '#fff',
    drawBlock(context, px, py, size, color) {
      const u = (size - 2) / 7; // lado de cada "pixel" de la textura
      const fill = (style, col, row, w, h) => {
        context.fillStyle = style;
        context.fillRect(px + 1 + col * u, py + 1 + row * u, w * u, h * u);
      };
      fill(color, 0, 0, 7, 7);
      // bisel
      const light = 'rgba(255,255,255,0.4)';
      const dark = 'rgba(0,0,0,0.35)';
      fill(light, 0, 0, 6, 1);
      fill(light, 0, 1, 1, 5);
      fill(dark, 1, 6, 6, 1);
      fill(dark, 6, 1, 1, 5);
      // textura
      for (const [col, row] of [[2, 2], [3, 2], [2, 3]]) fill(light, col, row, 1, 1);
      for (const [col, row] of [[4, 2], [3, 3], [5, 3], [2, 4], [4, 4], [3, 5], [5, 5]]) {
        fill('rgba(0,0,0,0.18)', col, row, 1, 1);
      }
    },
  },
};

const DEFAULT_SKIN = 'retro';
const SKIN_GAME_KEYS = ['KeyP', 'KeyX', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];

function validSkin(name) {
  return Object.prototype.hasOwnProperty.call(SKINS, name) ? name : DEFAULT_SKIN;
}

function activeSkin() {
  return SKINS[validSkin(document.documentElement.dataset.skin)];
}

// Se aplica de inmediato para que la página se pinte ya con el skin guardado.
(() => {
  let saved;
  try { saved = localStorage.getItem('skin'); } catch (e) {}
  document.documentElement.dataset.skin = validSkin(saved);
})();

document.addEventListener('DOMContentLoaded', () => {
  const select = document.getElementById('skin-select');
  select.value = document.documentElement.dataset.skin;

  select.addEventListener('change', () => {
    const name = validSkin(select.value);
    document.documentElement.dataset.skin = name;
    try { localStorage.setItem('skin', name); } catch (e) {}
    // en pausa o game over no corre el loop, así que se redibuja aquí
    if (board && current) draw();
    if (next) drawNext();
    select.blur(); // evita que las flechas o Space sigan operando el selector
  });

  // Si el selector se abrió con el mouse y quedó enfocado (se cerró sin cambiar),
  // las teclas de juego lo sueltan y siguen hacia el juego. Si se llegó con Tab,
  // las teclas operan el selector y no llegan al juego.
  let byPointer = false;
  select.addEventListener('pointerdown', () => { byPointer = true; });
  select.addEventListener('blur', () => { byPointer = false; });
  select.addEventListener('keydown', e => {
    if (!byPointer) {
      e.stopPropagation();
    } else if (SKIN_GAME_KEYS.includes(e.code)) {
      e.preventDefault(); // que la tecla no cambie el skin ni abra la lista
      select.blur();
    }
  });
});
