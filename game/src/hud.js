// hud.js — everything that floats above the world: the bars that keep you
// alive, the sun's dial, the pockets along the bottom, the craft and build
// panels, and the words the game says to you. Drawn in the world's own
// palette so the interface feels carved from the same wood.

import { VIEW_W, VIEW_H } from './config.js';
import { ITEMS, HOTBAR, RECIPES, BUILDINGS, canAfford, costText } from './items.js';

const SHORT_LABELS = {
  wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berry: 'Berries',
  mushroom: 'Shroom', rawmeat: 'Raw meat', cookedmeat: 'Cooked',
  plank: 'Plank', torch: 'Torch', stoneaxe: 'Axe', spear: 'Spear',
};

const INK = '#f3e9d2';
const INK_DIM = 'rgba(243,233,210,0.66)';
const PANEL = 'rgba(24,22,18,0.78)';
const PANEL_EDGE = 'rgba(243,233,210,0.28)';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, value, colour, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, 13, 6.5);
  ctx.fill();
  if (value > 0.5) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.roundRect(x + 1.5, y + 1.5, (w - 3) * Math.min(1, value / 100), 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.font = 'bold 10.5px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 7, y + 10.5);
  ctx.fillStyle = INK_DIM;
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.ceil(value)), x + w - 7, y + 10.5);
  ctx.textAlign = 'left';
}

/** The three bars, top-left: heart, belly, breath. */
export function drawVitals(ctx, player) {
  panel(ctx, 14, 14, 218, 66);
  bar(ctx, 24, 23, 198, player.health, player.health < 28 ? '#d84a3a' : '#c94f43', 'HEALTH');
  bar(ctx, 24, 41, 198, player.hunger, player.hunger < 28 ? '#e07b2a' : '#d9a441', 'HUNGER');
  bar(ctx, 24, 59, 198, player.stamina, '#7fae4e', 'STAMINA');
}

/** The sun-and-moon dial, top-centre, with the day count. */
export function drawDayDial(ctx, game) {
  const cx = VIEW_W / 2;
  panel(ctx, cx - 92, 14, 184, 52);
  const { darkness, phase } = game.light;
  ctx.strokeStyle = 'rgba(243,233,210,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx - 62, 40, 13, Math.PI, 0);
  ctx.stroke();
  const sunA = Math.PI * (1 - (1 - darkness));
  const isDayBody = phase === 'day' || phase === 'dusk';
  const sx = cx - 62 + Math.cos(Math.PI - game.dayFrac * Math.PI) * 13;
  const sy = 40 - Math.sin(game.dayFrac * Math.PI) * 13;
  void sunA;
  void isDayBody;
  ctx.fillStyle = phase === 'night' ? '#cfd8ea' : '#ffd873';
  ctx.beginPath();
  ctx.arc(sx, sy, phase === 'night' ? 5 : 6.4, 0, 7);
  ctx.fill();
  if (phase === 'night') {
    ctx.fillStyle = PANEL;
    ctx.beginPath();
    ctx.arc(sx + 3, sy - 2, 5, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'left';
  const label = phase === 'day' ? 'Day' : phase === 'dusk' ? 'Dusk' : phase === 'night' ? 'Night' : 'Dawn';
  ctx.fillText(`${label} ${game.day}`, cx - 38, 38);
  ctx.font = '12px Georgia, serif';
  ctx.fillStyle = INK_DIM;
  const sub = phase === 'day' ? 'Gather while it is light'
    : phase === 'dusk' ? 'Night is coming — find a fire'
      : phase === 'night' ? 'Wolves walk. Stay in the light'
        : 'The vale wakes again';
  ctx.fillText(sub, cx - 38, 56);
}

/** A small drawn glyph for each item, in a 30px box at (x, y). */
export function drawItemIcon(ctx, id, x, y) {
  ctx.save();
  ctx.translate(x, y);
  if (id === 'wood') {
    ctx.fillStyle = '#8a6136';
    ctx.fillRect(-10, -4, 20, 9);
    ctx.fillStyle = '#c9a06b';
    ctx.beginPath();
    ctx.ellipse(10, 0.5, 3.4, 4.4, 0, 0, 7);
    ctx.fill();
  } else if (id === 'stone') {
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(-9, 6);
    ctx.lineTo(-6, -5);
    ctx.lineTo(3, -8);
    ctx.lineTo(10, 1);
    ctx.lineTo(8, 6);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'fiber') {
    ctx.strokeStyle = '#c9b458';
    ctx.lineWidth = 2.2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 5, 8);
      ctx.quadraticCurveTo(i * 5 + 2, 0, i * 6, -8);
      ctx.stroke();
    }
  } else if (id === 'berry') {
    ctx.fillStyle = '#b03060';
    for (const [bx, by] of [[-4, 2], [4, 2], [0, -4], [-1, 5]]) {
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = '#4d7f36';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(3, -10);
    ctx.stroke();
  } else if (id === 'mushroom') {
    ctx.fillStyle = '#e8e0cd';
    ctx.fillRect(-2.4, -1, 4.8, 8);
    ctx.fillStyle = '#c24534';
    ctx.beginPath();
    ctx.arc(0, -1, 8.6, Math.PI, 0);
    ctx.fill();
  } else if (id === 'rawmeat' || id === 'cookedmeat') {
    ctx.fillStyle = id === 'rawmeat' ? '#c05a4e' : '#8a4f26';
    ctx.beginPath();
    ctx.ellipse(0, 1, 10, 6.4, -0.4, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#e8e0cd';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(6, 5);
    ctx.lineTo(11, 9);
    ctx.stroke();
  } else if (id === 'plank') {
    ctx.fillStyle = '#c08b4e';
    ctx.fillRect(-11, -6, 22, 5);
    ctx.fillRect(-11, 1, 22, 5);
    ctx.strokeStyle = 'rgba(90,60,25,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-11, -6, 22, 5);
    ctx.strokeRect(-11, 1, 22, 5);
  } else if (id === 'torch') {
    ctx.strokeStyle = '#7a5636';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-3, 10);
    ctx.lineTo(2, -3);
    ctx.stroke();
    ctx.fillStyle = '#ff9c2e';
    ctx.beginPath();
    ctx.ellipse(3, -7, 4.4, 6.6, 0.3, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#ffdf8e';
    ctx.beginPath();
    ctx.ellipse(3, -6, 2, 3.6, 0.3, 0, 7);
    ctx.fill();
  } else if (id === 'stoneaxe') {
    ctx.strokeStyle = '#7a5636';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-7, 10);
    ctx.lineTo(6, -6);
    ctx.stroke();
    ctx.fillStyle = '#8b9096';
    ctx.beginPath();
    ctx.moveTo(2, -11);
    ctx.lineTo(11, -8);
    ctx.lineTo(9, -1);
    ctx.lineTo(1, -3);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'spear') {
    ctx.strokeStyle = '#b09a72';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-10, 9);
    ctx.lineTo(7, -7);
    ctx.stroke();
    ctx.fillStyle = '#c9ccd2';
    ctx.beginPath();
    ctx.moveTo(5, -11);
    ctx.lineTo(12, -9);
    ctx.lineTo(9, -3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** The pockets along the bottom: everything carried, counts showing. */
export function drawHotbar(ctx, player) {
  const slot = 46;
  const gap = 5;
  const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
  const x0 = (VIEW_W - total) / 2;
  const y = VIEW_H - slot - 12;
  panel(ctx, x0 - 8, y - 8, total + 16, slot + 16);
  HOTBAR.forEach((id, i) => {
    const x = x0 + i * (slot + gap);
    const count = player.inventory[id] ?? 0;
    ctx.fillStyle = player.selected === id ? 'rgba(255,216,115,0.20)' : 'rgba(255,255,255,0.05)';
    ctx.strokeStyle = player.selected === id ? '#ffd873' : 'rgba(243,233,210,0.18)';
    ctx.lineWidth = player.selected === id ? 2 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, slot, slot, 7);
    ctx.fill();
    ctx.stroke();
    if (count > 0) {
      drawItemIcon(ctx, id, x + slot / 2, y + slot / 2 - 2);
      ctx.fillStyle = INK;
      ctx.font = 'bold 13px Georgia, serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(count), x + slot - 5, y + slot - 5);
      ctx.textAlign = 'left';
    } else {
      ctx.globalAlpha = 0.25;
      drawItemIcon(ctx, id, x + slot / 2, y + slot / 2 - 2);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = INK_DIM;
    ctx.font = '9.5px Georgia, serif';
    ctx.fillText(SHORT_LABELS[id] ?? ITEMS[id].name, x + 4, y + 11);
  });
}

/** Short-lived messages under the day dial: warnings, gains, lessons. */
export function drawToasts(ctx, game, time) {
  let y = 84;
  for (const toast of game.toasts) {
    const age = game.shotMode ? 0.5 : time - toast.at;
    if (age > 4.2) continue;
    const alpha = age < 0.2 ? age / 0.2 : age > 3.4 ? (4.2 - age) / 0.8 : 1;
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = 'bold 15.5px Georgia, serif';
    const w = ctx.measureText(toast.text).width + 30;
    panel(ctx, (VIEW_W - w) / 2, y, w, 30, 15);
    ctx.fillStyle = toast.kind === 'warn' ? '#ffb08a' : INK;
    ctx.textAlign = 'center';
    ctx.fillText(toast.text, VIEW_W / 2, y + 20);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
    y += 38;
  }
}

const PANEL_W = 252;

/** The craft panel (key C): recipes, costs in green or red, click to make. */
export function drawCraftPanel(ctx, game) {
  if (!game.ui.craftOpen) return null;
  const x = VIEW_W - PANEL_W - 14;
  const y = 84;
  const h = 34 + RECIPES.length * 52 + 8;
  panel(ctx, x, y, PANEL_W, h);
  ctx.fillStyle = INK;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('CRAFT — C to close', x + 14, y + 24);
  const rows = [];
  RECIPES.forEach((recipe, i) => {
    const ry = y + 38 + i * 52;
    const afford = canAfford(game.player.inventory, recipe.cost);
    ctx.fillStyle = afford ? 'rgba(255,216,115,0.10)' : 'rgba(255,255,255,0.03)';
    ctx.beginPath();
    ctx.roundRect(x + 8, ry, PANEL_W - 16, 46, 7);
    ctx.fill();
    drawItemIcon(ctx, recipe.id, x + 30, ry + 23);
    ctx.fillStyle = afford ? INK : INK_DIM;
    ctx.font = 'bold 13.5px Georgia, serif';
    ctx.fillText(recipe.name, x + 48, ry + 19);
    ctx.font = '11.5px Georgia, serif';
    ctx.fillStyle = afford ? '#a8d88a' : '#e08a7a';
    ctx.fillText(costText(recipe.cost), x + 48, ry + 36);
    rows.push({ x: x + 8, y: ry, w: PANEL_W - 16, h: 46, recipe });
  });
  return rows;
}

/** The build bar (key B): three structures; pick one, then click the
 *  ground to stand it. Returns the clickable rows. */
export function drawBuildBar(ctx, game) {
  if (!game.ui.buildOpen) return null;
  const slot = 168;
  const total = BUILDINGS.length * slot + (BUILDINGS.length - 1) * 8;
  const x0 = (VIEW_W - total) / 2;
  const y = VIEW_H - 132;
  panel(ctx, x0 - 8, y - 8, total + 16, 66);
  const rows = [];
  BUILDINGS.forEach((building, i) => {
    const x = x0 + i * (slot + 8);
    const afford = canAfford(game.player.inventory, building.cost);
    const chosen = game.ui.buildChoice === building.id;
    ctx.fillStyle = chosen ? 'rgba(255,216,115,0.22)' : 'rgba(255,255,255,0.04)';
    ctx.strokeStyle = chosen ? '#ffd873' : 'rgba(243,233,210,0.16)';
    ctx.beginPath();
    ctx.roundRect(x, y, slot, 50, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = afford ? INK : INK_DIM;
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText(building.name, x + 10, y + 19);
    ctx.font = '11px Georgia, serif';
    ctx.fillStyle = afford ? '#a8d88a' : '#e08a7a';
    ctx.fillText(costText(building.cost), x + 10, y + 36);
    rows.push({ x, y, w: slot, h: 50, building });
  });
  return rows;
}

/** The translucent footprint that follows the mouse while building. */
export function drawBuildGhost(ctx, game, camera) {
  if (!game.ui.buildOpen || !game.ui.buildChoice) return;
  const gx = Math.round((game.input.mouseX + camera.x) / 24) * 24;
  const gy = Math.round((game.input.mouseY + camera.y) / 24) * 24;
  const wx = gx - camera.x;
  const wy = gy - camera.y;
  const afford = canAfford(game.player.inventory, BUILDINGS.find((b) => b.id === game.ui.buildChoice).cost);
  ctx.fillStyle = afford ? 'rgba(140,220,120,0.30)' : 'rgba(230,90,70,0.30)';
  ctx.strokeStyle = afford ? 'rgba(140,220,120,0.9)' : 'rgba(230,90,70,0.9)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(wx - 23, wy - 23, 46, 46, 8);
  ctx.fill();
  ctx.stroke();
  game.ui.ghostWorld = { x: gx, y: gy };
}

/** The quiet help line, bottom-left. */
export function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(20,20,16,0.55)';
  ctx.beginPath();
  ctx.roundRect(14, VIEW_H - 108, 236, 96, 9);
  ctx.fill();
  ctx.fillStyle = INK_DIM;
  ctx.font = '12px Georgia, serif';
  const lines = [
    'WASD move · mouse aims',
    'Click / Space — swing & gather',
    'F eat · C craft · B build',
    '1–9 pockets · M mute',
    'Survive the nights. Feed the fire.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 24, VIEW_H - 86 + i * 17));
}

/** Title and game-over veils. */
export function drawVeil(ctx, game, time) {
  if (game.state === 'title') {
    ctx.fillStyle = 'rgba(10,14,22,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd873';
    ctx.font = 'bold 74px Georgia, serif';
    ctx.fillText('EMBERWILD', VIEW_W / 2, 268);
    ctx.fillStyle = INK;
    ctx.font = 'italic 21px Georgia, serif';
    ctx.fillText('Gather by day. Build before dusk. Keep the fire — and yourself — alive.', VIEW_W / 2, 312);
    ctx.font = '16.5px Georgia, serif';
    ctx.fillStyle = INK_DIM;
    const lines = [
      'Chop, pick and hunt to fill your pockets. Craft a torch, an axe, a spear.',
      'Stand a campfire and walls before night: wolves hunt in the dark,',
      'and only firelight turns them aside. Eat, or the vale eats you.',
      '',
      'Click, or press Enter, to step into the vale',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 372 + i * 27));
    ctx.textAlign = 'left';
    void time;
  } else if (game.state === 'over') {
    ctx.fillStyle = 'rgba(12,8,10,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e08a7a';
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText('THE VALE KEEPS YOU', VIEW_W / 2, 300);
    ctx.fillStyle = INK;
    ctx.font = '20px Georgia, serif';
    ctx.fillText(`You survived ${game.day - 1} full ${game.day - 1 === 1 ? 'night' : 'nights'} — the fire went out on night ${game.day}.`, VIEW_W / 2, 348);
    ctx.fillStyle = INK_DIM;
    ctx.font = '16px Georgia, serif';
    ctx.fillText('Press R to try the vale again', VIEW_W / 2, 392);
    ctx.textAlign = 'left';
  }
}

/** Everything above the world, in order. Returns clickable panel rows. */
export function drawHud(ctx, game, camera, time) {
  drawVitals(ctx, game.player);
  drawDayDial(ctx, game);
  drawToasts(ctx, game, time);
  drawBuildGhost(ctx, game, camera);
  drawHotbar(ctx, game.player);
  const craftRows = drawCraftPanel(ctx, game);
  const buildRows = drawBuildBar(ctx, game);
  if (game.state === 'play') drawHelp(ctx);
  drawVeil(ctx, game, time);
  return { craftRows, buildRows };
}
