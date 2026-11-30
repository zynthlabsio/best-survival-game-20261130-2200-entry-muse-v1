// render.js — everything the eye gets: the vale's tiles, its trees and
// stones, the wanderer, the wolves, firelight against the night. The HUD
// lives in hud.js; this file draws only the world inside the camera.

import {
  TILE, WORLD_W, WORLD_H, VIEW_W, VIEW_H, CYCLE_SECONDS, DAY_SECONDS,
  DUSK_SECONDS, NIGHT_SECONDS, FIRE_LIGHT_RADIUS, LANTERN_LIGHT_RADIUS,
  TORCH_LIGHT_RADIUS,
} from './config.js';
import { TILES } from './world.js';
import { clamp, lerp } from './random.js';

/** Where the sun stands: darkness 0 at noon, 1 in the deep of night. */
export function computeDaylight(cycleT) {
  const t = ((cycleT % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  if (t < DAY_SECONDS) return { darkness: 0, phase: 'day', t };
  if (t < DAY_SECONDS + DUSK_SECONDS) {
    return { darkness: (t - DAY_SECONDS) / DUSK_SECONDS, phase: 'dusk', t };
  }
  if (t < DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS) return { darkness: 1, phase: 'night', t };
  const into = t - DAY_SECONDS - DUSK_SECONDS - NIGHT_SECONDS;
  return { darkness: 1 - into / (CYCLE_SECONDS - DAY_SECONDS - DUSK_SECONDS - NIGHT_SECONDS), phase: 'dawn', t };
}

export function createCamera() {
  return { x: 0, y: 0 };
}

export function followCamera(camera, player) {
  camera.x = clamp(player.x - VIEW_W / 2, 0, WORLD_W * TILE - VIEW_W);
  camera.y = clamp(player.y - VIEW_H / 2, 0, WORLD_H * TILE - VIEW_H);
}

/** A cheap stable hash so a tile's speckles never shimmer between frames. */
function tileHash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const TILE_BASE = {
  [TILES.DEEP]: '#274b63',
  [TILES.WATER]: '#38678a',
  [TILES.SAND]: '#d9c08a',
  [TILES.GRASS]: '#69a24f',
  [TILES.MEADOW]: '#7cb35a',
  [TILES.FOREST]: '#4e7d3e',
  [TILES.ROCK]: '#8d8578',
};

function shadeColour(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function drawTiles(ctx, world, camera, time) {
  const x0 = Math.max(0, Math.floor(camera.x / TILE));
  const y0 = Math.max(0, Math.floor(camera.y / TILE));
  const x1 = Math.min(WORLD_W - 1, x0 + Math.ceil(VIEW_W / TILE) + 1);
  const y1 = Math.min(WORLD_H - 1, y0 + Math.ceil(VIEW_H / TILE) + 1);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const i = ty * WORLD_W + tx;
      const tile = world.tiles[i];
      const px = tx * TILE - camera.x;
      const py = ty * TILE - camera.y;
      ctx.fillStyle = shadeColour(TILE_BASE[tile], world.shade[i] * 14);
      ctx.fillRect(px, py, TILE + 1, TILE + 1);
      const h = tileHash(tx, ty);
      if (tile === TILES.WATER || tile === TILES.DEEP) {
        // slow light crawling on the surface
        ctx.strokeStyle = 'rgba(255,255,255,0.13)';
        ctx.lineWidth = 2;
        const off = Math.sin(time * 0.9 + h * 9 + tx * 0.7) * 5;
        ctx.beginPath();
        ctx.moveTo(px + 8 + off, py + 14 + h * 18);
        ctx.lineTo(px + 26 + off, py + 14 + h * 18);
        ctx.stroke();
      } else if (tile === TILES.MEADOW) {
        // wildflowers: two dots a tile, always the same ones
        ctx.fillStyle = h > 0.5 ? '#e8e3f2' : '#e5b95c';
        ctx.beginPath();
        ctx.arc(px + 10 + h * 26, py + 12 + h * 22, 2.2, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#c96f8e';
        ctx.beginPath();
        ctx.arc(px + 30 - h * 14, py + 32 - h * 12, 1.8, 0, 7);
        ctx.fill();
      } else if (tile === TILES.GRASS || tile === TILES.FOREST) {
        ctx.strokeStyle = 'rgba(30,60,25,0.25)';
        ctx.lineWidth = 1.4;
        for (let b = 0; b < 3; b++) {
          const bx = px + 6 + tileHash(tx * 3 + b, ty) * 36;
          const sway = Math.sin(time * 1.4 + bx * 0.05) * 1.6;
          ctx.beginPath();
          ctx.moveTo(bx, py + TILE - 4);
          ctx.quadraticCurveTo(bx + sway, py + TILE - 12, bx + sway * 1.6, py + TILE - 17);
          ctx.stroke();
        }
      } else if (tile === TILES.SAND) {
        ctx.fillStyle = 'rgba(120,95,50,0.35)';
        ctx.fillRect(px + 8 + h * 28, py + 10 + h * 24, 3, 2);
        ctx.fillRect(px + 30 - h * 16, py + 30 - h * 14, 2, 2);
      }
    }
  }
}

/** Everything that stands on the ground, drawn back-to-front by y so the
 *  wanderer walks behind tree canopies and in front of stumps. */
export function drawEntities(ctx, game, camera, time) {
  const { world, player, creatures } = game;
  const things = [];
  for (const node of world.nodes) if (!node.taken) things.push({ y: node.y, draw: () => drawNode(ctx, node, camera, time) });
  for (const b of world.buildings) things.push({ y: b.y + 14, draw: () => drawBuilding(ctx, b, camera, time) });
  for (const r of creatures.rabbits) if (!r.dead) things.push({ y: r.y, draw: () => drawRabbit(ctx, r, camera, time) });
  for (const w of creatures.wolves) things.push({ y: w.y, draw: () => drawWolf(ctx, w, camera, time, game.light.darkness) });
  things.push({ y: player.y, draw: () => drawPlayer(ctx, player, camera, time) });
  things.sort((a, b) => a.y - b.y);
  for (const drop of world.drops) drawDrop(ctx, drop, camera, time);
  for (const thing of things) thing.draw();
}

function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(20,30,16,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 7);
  ctx.fill();
}

function drawNode(ctx, node, camera, time) {
  const x = node.x - camera.x;
  const y = node.y - camera.y;
  if (x < -90 || y < -120 || x > VIEW_W + 90 || y > VIEW_H + 60) return;
  const sway = Math.sin(time * 1.1 + node.sway) * 2.2;
  const hurt = node.hp < node.maxHp ? (node.maxHp - node.hp) * 1.6 : 0;
  const lean = hurt * Math.sin(time * 40) * 0.4;
  if (node.kind === 'pine') {
    shadow(ctx, x, y + 4, 17, 5);
    ctx.fillStyle = '#6d4a2c';
    ctx.fillRect(x - 3.5 + lean, y - 16, 7, 18);
    ctx.fillStyle = '#2e5d3a';
    for (let tier = 0; tier < 3; tier++) {
      const w = 34 - tier * 8;
      const top = y - 58 + tier * 15;
      ctx.beginPath();
      ctx.moveTo(x - w / 2 + sway * (tier + 1) * 0.4 + lean, top + 20);
      ctx.lineTo(x + sway * (tier + 1) * 0.4 + lean, top);
      ctx.lineTo(x + w / 2 + sway * (tier + 1) * 0.4 + lean, top + 20);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.moveTo(x + lean, y - 58);
    ctx.lineTo(x + 8 + lean, y - 38);
    ctx.lineTo(x - 2 + lean, y - 38);
    ctx.closePath();
    ctx.fill();
  } else if (node.kind === 'oak') {
    shadow(ctx, x, y + 4, 19, 6);
    ctx.fillStyle = '#74522f';
    ctx.fillRect(x - 4.5 + lean, y - 20, 9, 22);
    ctx.fillStyle = '#4d7f36';
    const blobs = [[0, -44, 23], [-16, -34, 16], [16, -34, 17], [0, -30, 19]];
    for (const [bx, by, r] of blobs) {
      ctx.beginPath();
      ctx.arc(x + bx + sway * 0.7 + lean, y + by, r, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#67a047';
    ctx.beginPath();
    ctx.arc(x - 7 + sway * 0.7, y - 48, 9, 0, 7);
    ctx.fill();
  } else if (node.kind === 'rock') {
    shadow(ctx, x, y + 4, 20, 6);
    ctx.fillStyle = '#8b9096';
    ctx.beginPath();
    ctx.moveTo(x - 19, y + 2);
    ctx.lineTo(x - 12, y - 16);
    ctx.lineTo(x + 3, y - 22);
    ctx.lineTo(x + 17, y - 8);
    ctx.lineTo(x + 19, y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8adb3';
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 16);
    ctx.lineTo(x + 3, y - 22);
    ctx.lineTo(x + 6, y - 4);
    ctx.lineTo(x - 6, y - 2);
    ctx.closePath();
    ctx.fill();
    if (hurt) {
      ctx.strokeStyle = 'rgba(40,40,44,0.6)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 18);
      ctx.lineTo(x + 1, y - 8);
      ctx.lineTo(x - 3, y - 1);
      ctx.stroke();
    }
  } else if (node.kind === 'bush') {
    shadow(ctx, x, y + 3, 16, 5);
    ctx.fillStyle = '#3f7031';
    for (const [bx, by, r] of [[-9, -8, 11], [9, -8, 11], [0, -14, 13]]) {
      ctx.beginPath();
      ctx.arc(x + bx, y + by, r, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = '#d23c6e';
    for (let i = 0; i < 6; i++) {
      const a = i * 1.7 + node.sway;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 10, y - 10 + Math.sin(a) * 6, 2.6, 0, 7);
      ctx.fill();
    }
  } else if (node.kind === 'tuft') {
    ctx.strokeStyle = '#7fae4e';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 4, y + 2);
      ctx.quadraticCurveTo(x + i * 4 + sway, y - 8, x + i * 5 + sway * 1.8, y - 15 - Math.abs(i));
      ctx.stroke();
    }
  } else if (node.kind === 'shroom') {
    ctx.fillStyle = '#e8e0cd';
    ctx.fillRect(x - 2.5, y - 8, 5, 9);
    ctx.fillStyle = '#c24534';
    ctx.beginPath();
    ctx.arc(x, y - 8, 8.5, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f4ead8';
    ctx.beginPath();
    ctx.arc(x - 3, y - 12, 1.6, 0, 7);
    ctx.arc(x + 3.5, y - 10, 1.3, 0, 7);
    ctx.fill();
  } else if (node.kind === 'stump') {
    shadow(ctx, x, y + 3, 13, 4);
    ctx.fillStyle = '#7a5636';
    ctx.fillRect(x - 10, y - 9, 20, 11);
    ctx.fillStyle = '#c9a06b';
    ctx.beginPath();
    ctx.ellipse(x, y - 9, 10, 3.6, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,76,40,0.7)';
    ctx.beginPath();
    ctx.ellipse(x, y - 9, 5.5, 1.9, 0, 0, 7);
    ctx.stroke();
  }
  // Work progress: a ring that fills as swings land.
  if (node.hp < node.maxHp) {
    ctx.strokeStyle = 'rgba(20,20,20,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y - 66, 10, 0, 7);
    ctx.stroke();
    ctx.strokeStyle = '#ffd873';
    ctx.beginPath();
    ctx.arc(x, y - 66, 10, -Math.PI / 2, -Math.PI / 2 + (1 - node.hp / node.maxHp) * Math.PI * 2);
    ctx.stroke();
  }
}

function drawDrop(ctx, drop, camera, time) {
  const x = drop.x - camera.x;
  const y = drop.y - camera.y + Math.sin(time * 2.4 + drop.bob) * 2;
  if (x < -30 || y < -30 || x > VIEW_W + 30 || y > VIEW_H + 30) return;
  ctx.fillStyle = 'rgba(255,246,200,0.85)';
  ctx.beginPath();
  ctx.arc(x, y, 8.5, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#5d4a26';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(drop.item === 'rawmeat' ? 'meat' : drop.item, x, y + 3);
}

function drawBuilding(ctx, b, camera, time) {
  const x = b.x - camera.x;
  const y = b.y - camera.y;
  if (x < -80 || y < -80 || x > VIEW_W + 80 || y > VIEW_H + 80) return;
  if (b.kind === 'campfire') {
    shadow(ctx, x, y + 8, 24, 7);
    ctx.fillStyle = '#7c7f85';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 17, y + 4 + Math.sin(a) * 6, 4.6, 0, 7);
      ctx.fill();
    }
    ctx.strokeStyle = '#6d4a2c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 11, y + 6);
    ctx.lineTo(x + 10, y - 2);
    ctx.moveTo(x + 11, y + 6);
    ctx.lineTo(x - 10, y - 2);
    ctx.stroke();
    const flick = Math.sin(time * 11 + b.x) * 0.16 + Math.sin(time * 23 + b.y) * 0.1;
    const grad = ctx.createRadialGradient(x, y - 6, 2, x, y - 6, 30 + flick * 22);
    grad.addColorStop(0, 'rgba(255,214,120,0.95)');
    grad.addColorStop(0.45, 'rgba(255,138,42,0.75)');
    grad.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y - 6, 30 + flick * 22, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#ffdf8e';
    ctx.beginPath();
    ctx.ellipse(x, y - 8 - flick * 5, 5.5, 10 + flick * 7, 0, 0, 7);
    ctx.fill();
  } else if (b.kind === 'wall') {
    shadow(ctx, x, y + 12, 26, 6);
    ctx.fillStyle = '#8a6136';
    ctx.fillRect(x - 25, y - 16, 5, 30);
    ctx.fillRect(x + 20, y - 16, 5, 30);
    ctx.fillStyle = '#b0824c';
    for (let row = 0; row < 3; row++) ctx.fillRect(x - 26, y - 14 + row * 10, 52, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x - 26, y + 12, 52, 3);
    ctx.strokeStyle = 'rgba(70,45,20,0.6)';
    ctx.lineWidth = 1;
    for (let row = 0; row < 3; row++) ctx.strokeRect(x - 26, y - 14 + row * 10, 52, 8);
  } else if (b.kind === 'spikes') {
    shadow(ctx, x, y + 6, 20, 5);
    ctx.strokeStyle = '#9a743f';
    ctx.lineWidth = 4.5;
    for (const dx of [-12, 0, 12]) {
      ctx.beginPath();
      ctx.moveTo(x + dx - 7, y + 8);
      ctx.lineTo(x + dx + 3, y - 12);
      ctx.moveTo(x + dx + 7, y + 8);
      ctx.lineTo(x + dx - 3, y - 12);
      ctx.stroke();
    }
    ctx.strokeStyle = '#d8c49a';
    ctx.lineWidth = 1.6;
    for (const dx of [-12, 0, 12]) {
      ctx.beginPath();
      ctx.moveTo(x + dx + 3, y - 12);
      ctx.lineTo(x + dx + 1, y - 7);
      ctx.stroke();
    }
  }
}

function drawRabbit(ctx, rabbit, camera, time) {
  const x = rabbit.x - camera.x;
  const y = rabbit.y - camera.y - Math.abs(Math.sin(rabbit.hop)) * 5;
  if (x < -40 || y < -40 || x > VIEW_W + 40 || y > VIEW_H + 40) return;
  shadow(ctx, rabbit.x - camera.x, rabbit.y - camera.y + 4, 10, 3.4);
  ctx.fillStyle = '#cfc8bd';
  ctx.beginPath();
  ctx.ellipse(x, y, 10, 7, 0, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x + 8, y - 4, 5, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#ded7cc';
  ctx.beginPath();
  ctx.ellipse(x + 6, y - 12, 2, 6, -0.3, 0, 7);
  ctx.ellipse(x + 10.5, y - 12, 2, 6, 0.25, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#3a3330';
  ctx.beginPath();
  ctx.arc(x + 10.5, y - 4.5, 1.1, 0, 7);
  ctx.fill();
}

function drawWolf(ctx, wolf, camera, time, darkness) {
  const x = wolf.x - camera.x;
  const y = wolf.y - camera.y;
  if (x < -70 || y < -70 || x > VIEW_W + 70 || y > VIEW_H + 70) return;
  const dir = wolf.vx >= 0 ? 1 : -1;
  if (wolf.dead) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(dir * 0.5);
    ctx.fillStyle = '#3d4148';
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 8, 0, 0, 7);
    ctx.fill();
    ctx.restore();
    return;
  }
  shadow(ctx, x, y + 10, 22, 5.6);
  const legSwing = Math.sin(wolf.phase * 2.2) * 5;
  ctx.strokeStyle = '#43474f';
  ctx.lineWidth = 4.4;
  for (const [lx, ph] of [[-13, 0], [12, Math.PI], [-8, Math.PI], [16, 0]]) {
    ctx.beginPath();
    ctx.moveTo(x + lx, y + 2);
    ctx.lineTo(x + lx + Math.sin(wolf.phase * 2.2 + ph) * 5, y + 13);
    ctx.stroke();
  }
  void legSwing;
  ctx.fillStyle = '#4a4e57';
  ctx.beginPath();
  ctx.ellipse(x, y - 4, 23, 10.5, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#5a5e68';
  ctx.beginPath();
  ctx.ellipse(x - dir * 4, y - 9, 15, 6, 0, 0, 7);
  ctx.fill();
  // head, ears, snout
  ctx.fillStyle = '#4a4e57';
  ctx.beginPath();
  ctx.arc(x + dir * 24, y - 9, 8.5, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + dir * 19, y - 16);
  ctx.lineTo(x + dir * 21.5, y - 22);
  ctx.lineTo(x + dir * 24.5, y - 16);
  ctx.moveTo(x + dir * 26, y - 16.5);
  ctx.lineTo(x + dir * 29, y - 22);
  ctx.lineTo(x + dir * 31, y - 15.5);
  ctx.fill();
  ctx.fillRect(x + dir * 28, y - 11, dir * 9, 5.5);
  // tail
  ctx.strokeStyle = '#43474f';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - dir * 22, y - 7);
  ctx.quadraticCurveTo(x - dir * 32, y - 12 + Math.sin(wolf.phase) * 3, x - dir * 36, y - 4);
  ctx.stroke();
  // eyes: amber, and they catch the dark
  ctx.fillStyle = darkness > 0.35 ? '#ffcf4d' : '#241f16';
  ctx.beginPath();
  ctx.arc(x + dir * 26.5, y - 10.5, 1.7, 0, 7);
  ctx.fill();
  if (wolf.hp < 3) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 16, y - 30, 32, 4.4);
    ctx.fillStyle = '#d84a3a';
    ctx.fillRect(x - 16, y - 30, 32 * (wolf.hp / 3), 4.4);
  }
}

function drawPlayer(ctx, player, camera, time) {
  const x = player.x - camera.x;
  const y = player.y - camera.y;
  const bob = Math.sin(player.stepPhase) * (Math.abs(player.vx) + Math.abs(player.vy) > 1 ? 1.8 : 0.6);
  shadow(ctx, x, y + 12, 13, 4.4);
  const dir = player.facing;
  // cloak
  ctx.fillStyle = player.hurtFlash > 0.3 ? '#a03d31' : '#37586e';
  ctx.beginPath();
  ctx.moveTo(x, y - 20 + bob);
  ctx.quadraticCurveTo(x + 11 * dir, y - 8 + bob, x + 8, y + 11);
  ctx.quadraticCurveTo(x, y + 14, x - 8, y + 11);
  ctx.quadraticCurveTo(x - 11 * dir, y - 8 + bob, x, y - 20 + bob);
  ctx.fill();
  // satchel strap + satchel
  ctx.strokeStyle = '#7a5636';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 6 * dir, y - 12 + bob);
  ctx.lineTo(x + 6 * dir, y + 4 + bob);
  ctx.stroke();
  ctx.fillStyle = '#96683c';
  ctx.fillRect(x + 3 * dir - 4, y + 2 + bob, 9, 8);
  // hood + face in shadow
  ctx.fillStyle = '#2c465a';
  ctx.beginPath();
  ctx.arc(x, y - 17 + bob, 8.6, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#e8bf94';
  ctx.beginPath();
  ctx.arc(x + 1.6 * dir, y - 15.5 + bob, 5.4, 0, 7);
  ctx.fill();
  // scarf, the one warm note the wanderer wears
  ctx.strokeStyle = '#d8722c';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x - 5, y - 11.5 + bob);
  ctx.quadraticCurveTo(x, y - 9.5 + bob, x + 5.5, y - 11.5 + bob);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 5, y - 11.5 + bob);
  ctx.quadraticCurveTo(x - 8 - Math.sin(time * 3) * 1.6, y - 5 + bob, x - 6.5, y - 1 + bob);
  ctx.stroke();
  // arm + tool, swung by the swing timer
  const swingAngle = player.swing > 0 ? Math.sin((0.26 - player.swing) / 0.26 * Math.PI) * 1.5 - 0.5 : -0.35;
  const handX = x + dir * 9;
  const handY = y - 6 + bob;
  const toolAngle = swingAngle + (dir > 0 ? 0 : Math.PI);
  ctx.strokeStyle = '#e8bf94';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x + dir * 4, y - 10 + bob);
  ctx.lineTo(handX, handY);
  ctx.stroke();
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(toolAngle);
  if (player.inventory.spear > 0 && player.selected === 'spear') {
    ctx.strokeStyle = '#b09a72';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(24, 0);
    ctx.stroke();
    ctx.fillStyle = '#c9ccd2';
    ctx.beginPath();
    ctx.moveTo(24, -3);
    ctx.lineTo(31, 0);
    ctx.lineTo(24, 3);
    ctx.closePath();
    ctx.fill();
  } else if (player.inventory.stoneaxe > 0) {
    ctx.strokeStyle = '#7a5636';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(13, -3);
    ctx.stroke();
    ctx.fillStyle = '#8b9096';
    ctx.beginPath();
    ctx.moveTo(10, -8);
    ctx.lineTo(17, -6);
    ctx.lineTo(15, 1);
    ctx.lineTo(9, -1);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#8a6136';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(13, -4);
    ctx.stroke();
  }
  ctx.restore();
}

/** Loose particles: wood chips, leaf puffs, embers, rain splashes of light. */
export function spawnParticles(game, x, y, kind, count) {
  for (let i = 0; i < count; i++) {
    const a = game.rand() * Math.PI * 2;
    const sp = 24 + game.rand() * 70;
    game.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 30,
      life: 0.45 + game.rand() * 0.4,
      maxLife: 0.85,
      kind,
    });
  }
}

export function updateParticles(game, dt) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.kind === 'ember' ? -26 : 130) * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  // Campfires breathe embers.
  for (const b of game.world.buildings) {
    if (b.kind === 'campfire' && game.rand() < dt * 6) {
      game.particles.push({
        x: b.x + (game.rand() - 0.5) * 10, y: b.y - 8,
        vx: (game.rand() - 0.5) * 8, vy: -22 - game.rand() * 20,
        life: 0.9, maxLife: 0.9, kind: 'ember',
      });
    }
  }
}

function drawParticles(ctx, game, camera) {
  for (const p of game.particles) {
    const x = p.x - camera.x;
    const y = p.y - camera.y;
    const fade = clamp(p.life / p.maxLife, 0, 1);
    if (p.kind === 'ember') {
      ctx.fillStyle = `rgba(255,${150 + Math.floor(fade * 80)},60,${fade})`;
      ctx.fillRect(x - 1.4, y - 1.4, 2.8, 2.8);
    } else if (p.kind === 'leaf') {
      ctx.fillStyle = `rgba(90,140,60,${fade})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 3.4, 2, p.life * 5, 0, 7);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(196,154,96,${fade})`;
      ctx.fillRect(x - 2, y - 1.4, 4, 2.8);
    }
  }
}

let lightCanvas = null;

/** The night itself, with holes of light punched where fire and lantern
 *  burn. At day this is a whisper of shade; at dusk a warm wash. */
export function drawLighting(ctx, game, camera, time) {
  const { darkness, phase } = game.light;
  if (phase === 'dusk' || phase === 'dawn') {
    ctx.fillStyle = `rgba(255,120,40,${0.13 * (phase === 'dusk' ? darkness : 1 - darkness)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (darkness <= 0.02) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW_W;
    lightCanvas.height = VIEW_H;
  }
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'source-over';
  lctx.fillStyle = `rgba(7,10,30,${0.86 * darkness})`;
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const punch = (x, y, radius, strength) => {
    const grad = lctx.createRadialGradient(x, y, radius * 0.12, x, y, radius);
    grad.addColorStop(0, `rgba(0,0,0,${strength})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = grad;
    lctx.beginPath();
    lctx.arc(x, y, radius, 0, 7);
    lctx.fill();
  };
  const px = game.player.x - camera.x;
  const py = game.player.y - camera.y;
  const carrying = game.player.inventory.torch > 0;
  punch(px, py, carrying ? TORCH_LIGHT_RADIUS : LANTERN_LIGHT_RADIUS, 0.92 * darkness + 0.08);
  for (const b of game.world.buildings) {
    if (b.kind !== 'campfire') continue;
    const flicker = 1 + Math.sin(time * 9 + b.x * 0.7) * 0.05;
    punch(b.x - camera.x, b.y - camera.y, FIRE_LIGHT_RADIUS * flicker, 0.95);
  }
  ctx.drawImage(lightCanvas, 0, 0);
  // Fireflies, out only in the true dark.
  if (darkness > 0.55) {
    ctx.fillStyle = 'rgba(214,255,150,0.8)';
    for (let i = 0; i < 22; i++) {
      const fx = ((tileHash(i, 7) * 2400 + time * (6 + (i % 5)) + camera.x * 0.4) % (VIEW_W + 60)) - 30;
      const fy = ((tileHash(3, i) * 1500 + Math.sin(time * 0.7 + i * 1.9) * 22) % (VIEW_H + 40)) - 20;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.3 + i * 2.4));
      ctx.globalAlpha = tw * (darkness - 0.4);
      ctx.beginPath();
      ctx.arc(fx, fy, 1.8, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

export function drawWeatherOverlay(ctx, game) {
  const { weather } = game;
  if (weather.kind === 'rain' && weather.strength > 0.05) {
    ctx.strokeStyle = `rgba(190,215,240,${0.4 * weather.strength})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const drop of weather.drops) {
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - 3.4, drop.y + 13);
    }
    ctx.stroke();
    ctx.fillStyle = `rgba(30,40,70,${0.10 * weather.strength})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (weather.kind === 'fog' && weather.strength > 0.05) {
    ctx.fillStyle = `rgba(214,220,224,${0.34 * weather.strength})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

/** One whole frame of the world (the HUD is hud.js, drawn after). */
export function drawScene(ctx, game, camera, time) {
  drawTiles(ctx, game.world, camera, time);
  drawEntities(ctx, game, camera, time);
  drawParticles(ctx, game, camera);
  drawLighting(ctx, game, camera, time);
  drawWeatherOverlay(ctx, game);
  if (game.player.hurtFlash > 0.25) {
    ctx.fillStyle = `rgba(190,40,25,${(game.player.hurtFlash - 0.25) * 0.22})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
