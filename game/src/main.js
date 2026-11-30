// main.js — Emberwild's conductor. It builds the world and the wanderer,
// runs the day-night clock, turns input into gathering, crafting, building
// and fighting, and draws each frame: render.js paints the world, hud.js
// the rest. Every other file has one job; this one keeps them in time.

import { CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, TILE } from './config.js';
import { mulberry32 } from './random.js';
import { createWorld } from './world.js';
import { createPlayer, movePlayer, updateNeeds, swingAtNode, collectDrops, eatBestFood } from './player.js';
import { createCreatures, spawnWolfPack, updateCreatures, hitCreature } from './creatures.js';
import { createWeather, updateWeather } from './weather.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { computeDaylight, createCamera, followCamera, drawScene, spawnParticles, updateParticles } from './render.js';
import { drawHud } from './hud.js';
import { RECIPES, BUILDINGS, canAfford, payCost } from './items.js';
import { readShotRequest, stageScene } from './shots.js';
import { DEFAULT_SEED } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const { shot, seed: shotSeed } = readShotRequest();
const seed = shotSeed ?? DEFAULT_SEED;

const game = {
  world: createWorld(seed),
  seed,
  state: 'title', // 'title' | 'play' | 'over'
  cycleT: 18, // the vale opens in the morning
  day: 1,
  dayFrac: 0,
  light: { darkness: 0, phase: 'day' },
  toasts: [],
  particles: [],
  rand: mulberry32(seed * 2654435761 % 2147483647),
  ui: { craftOpen: false, buildOpen: false, buildChoice: null, ghostWorld: null },
  shotMode: false,
  cookTimer: 0,
  lastPhase: 'day',
  hudRows: { craftRows: null, buildRows: null },
  time: 0,
};
game.player = createPlayer(game.world);
game.creatures = createCreatures(game.world, seed);
game.weather = createWeather(seed);
game.audio = createAudio();
game.input = createInput(canvas);
game.camera = createCamera();
followCamera(game.camera, game.player);
game.player.selected = 'wood';

game.toast = (text, kind = 'info') => {
  game.toasts.push({ text, kind, at: game.time });
  if (game.toasts.length > 3) game.toasts.shift();
};

if (shot) {
  game.state = 'play';
  stageScene(game, shot);
  game.light = computeDaylight(game.cycleT);
  game.lastPhase = game.light.phase;
  followCamera(game.camera, game.player);
} else {
  game.toast('Gather wood and stone while it is light.', 'info');
}

function phaseOf(cycleT) {
  return computeDaylight(cycleT).phase;
}

/** The clock: phases change, and the vale answers — wolves at nightfall,
 *  relief at dawn, a new day counted when the light returns. */
function updateClock(dt) {
  const before = game.cycleT;
  game.cycleT += dt;
  if (game.cycleT >= CYCLE_SECONDS) {
    game.cycleT -= CYCLE_SECONDS;
    game.day += 1;
  }
  const light = computeDaylight(game.cycleT);
  game.light = light;
  const t = light.t;
  game.dayFrac = t < DAY_SECONDS + DUSK_SECONDS
    ? t / (DAY_SECONDS + DUSK_SECONDS)
    : (t - DAY_SECONDS - DUSK_SECONDS) / (NIGHT_SECONDS + (CYCLE_SECONDS - DAY_SECONDS - DUSK_SECONDS - NIGHT_SECONDS));
  if (light.phase !== game.lastPhase) {
    if (light.phase === 'dusk') game.toast('Dusk. Night is coming — get to a fire.', 'warn');
    if (light.phase === 'night') {
      const pack = Math.min(2 + game.day, 5);
      spawnWolfPack(game.creatures, game.world, game.player, pack);
      game.audio.play('wolf');
      game.toast('Wolves walk the vale tonight.', 'warn');
    }
    if (light.phase === 'dawn') game.toast(`You survived night ${game.day}. The vale wakes.`, 'info');
    game.lastPhase = light.phase;
  }
  void before;
}

const isNightNow = () => game.light.darkness > 0.55;

function updatePlay(dt) {
  updateClock(dt);
  updateWeather(game.weather, dt);
  const { player, world, input } = game;

  movePlayer(player, world, input, dt);
  player.swing = Math.max(0, player.swing - dt);
  player.swingCooldown = Math.max(0, player.swingCooldown - dt);
  player.aim = Math.atan2(
    input.mouseY + game.camera.y - player.y,
    input.mouseX + game.camera.x - player.x,
  );

  // Cooking: raw meat left by a fire roasts itself, a little at a time.
  const nearFire = world.buildings.some(
    (b) => b.kind === 'campfire' && Math.hypot(b.x - player.x, b.y - player.y) < TILE * 2.2,
  );
  if (nearFire && player.inventory.rawmeat > 0) {
    game.cookTimer += dt;
    if (game.cookTimer > 2.4) {
      game.cookTimer = 0;
      player.inventory.rawmeat -= 1;
      player.inventory.cookedmeat += 1;
      game.toast('Meat roasts by the fire (+cooked meat).', 'info');
      game.audio.play('fire');
    }
  } else {
    game.cookTimer = 0;
  }

  handleKeys();
  handleClicks();
  collectDrops(player, world, game.audio);
  updateCreatures(game.creatures, world, player, dt, isNightNow(), game.audio);
  for (const wolf of game.creatures.wolves) {
    if (wolf.dead && wolf.corpse > 0) wolf.corpse -= dt;
  }
  updateNeeds(player, world, dt, isNightNow());
  updateParticles(game, dt);
  game.audio.update(dt, game.light.darkness);
  followCamera(game.camera, player);
  if (player.dead) {
    game.state = 'over';
    game.audio.play('hurt');
  }
}

function swing() {
  const { player, world } = game;
  if (player.swingCooldown > 0) return;
  const damage = player.selected === 'spear' && player.inventory.spear > 0 ? 2 : 1;
  const hit = hitCreature(game.creatures, world, player, damage);
  if (hit) {
    player.swing = 0.26;
    player.swingCooldown = 0.34;
    game.audio.play('chop');
    if (hit === 'wolfdown') {
      game.toast('The wolf falls. Its meat is yours.', 'info');
      spawnParticles(game, player.x + 30 * player.facing, player.y, 'leaf', 6);
    }
    return;
  }
  const result = swingAtNode(player, world, game.audio);
  if (result === 'felled') {
    spawnParticles(game, player.target?.x ?? player.x, player.y - 20, 'chip', 8);
    game.toast('Gathered. Walk over the drops to pocket them.', 'info');
  }
}

const SLOT_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus'];
const SLOT_ITEMS = ['wood', 'stone', 'fiber', 'berry', 'mushroom', 'rawmeat', 'cookedmeat', 'plank', 'torch', 'stoneaxe', 'spear'];

function handleKeys() {
  const { input, player } = game;
  for (const code of input.pressed) {
    const slotIndex = SLOT_KEYS.indexOf(code);
    if (slotIndex >= 0) player.selected = SLOT_ITEMS[slotIndex];
    if (code === 'KeyF') {
      const eaten = eatBestFood(player, game.audio);
      if (eaten) game.toast(`You eat. (+${eaten === 'cookedmeat' ? 34 : eaten === 'berry' ? 16 : 10} hunger)`, 'info');
      else game.toast('Nothing to eat — gather berries, mushrooms, meat.', 'warn');
    }
    if (code === 'KeyC') {
      game.ui.craftOpen = !game.ui.craftOpen;
      if (game.ui.craftOpen) game.ui.buildOpen = false;
    }
    if (code === 'KeyB') {
      game.ui.buildOpen = !game.ui.buildOpen;
      if (game.ui.buildOpen) game.ui.craftOpen = false;
    }
    if (code === 'KeyM') {
      game.toast(game.audio.toggleMute() ? 'Sound off.' : 'Sound on.', 'info');
    }
    if (code === 'Space') swing();
    if (code === 'Escape') {
      game.ui.craftOpen = false;
      game.ui.buildOpen = false;
      game.ui.buildChoice = null;
    }
  }
}

function handleClicks() {
  const { input } = game;
  if (!input.clicked) return;
  game.audio.unlock();
  if (game.state === 'title') {
    game.state = 'play';
    return;
  }
  if (game.state !== 'play') return;
  const mx = input.mouseX;
  const my = input.mouseY;
  // Panel rows first: a click on a recipe or a build card is not a swing.
  if (game.ui.craftOpen && game.hudRows.craftRows) {
    for (const row of game.hudRows.craftRows) {
      if (mx >= row.x && mx <= row.x + row.w && my >= row.y && my <= row.y + row.h) {
        craft(row.recipe);
        return;
      }
    }
  }
  if (game.ui.buildOpen && game.hudRows.buildRows) {
    for (const row of game.hudRows.buildRows) {
      if (mx >= row.x && mx <= row.x + row.w && my >= row.y && my <= row.y + row.h) {
        game.ui.buildChoice = row.building.id;
        return;
      }
    }
  }
  if (game.ui.buildOpen && game.ui.buildChoice && game.ui.ghostWorld) {
    placeBuilding(game.ui.buildChoice, game.ui.ghostWorld.x, game.ui.ghostWorld.y);
    return;
  }
  swing();
}

function craft(recipe) {
  const { player } = game;
  if (!canAfford(player.inventory, recipe.cost)) {
    game.toast(`Not enough for ${recipe.name.toLowerCase()}.`, 'warn');
    return;
  }
  payCost(player.inventory, recipe.cost);
  for (const [item, n] of Object.entries(recipe.gives)) player.inventory[item] += n;
  game.audio.play('craft');
  game.toast(`Crafted: ${recipe.name}.`, 'info');
}

function placeBuilding(id, x, y) {
  const { player, world } = game;
  const def = BUILDINGS.find((b) => b.id === id);
  if (!def) return;
  if (world.isWater(x, y)) {
    game.toast('Not in the water.', 'warn');
    return;
  }
  if (!canAfford(player.inventory, def.cost)) {
    game.toast(`Not enough for a ${def.name.toLowerCase()}.`, 'warn');
    return;
  }
  payCost(player.inventory, def.cost);
  world.buildings.push({ kind: id, x, y, hp: 999 });
  game.audio.play('build');
  spawnParticles(game, x, y, 'chip', 7);
  game.toast(`${def.name} raised.`, 'info');
}

// ---- the frame ----

let lastStamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastStamp) / 1000);
  lastStamp = now;
  game.time += dt;
  if (game.state === 'play' && !game.shotMode) {
    updatePlay(dt);
  } else if (game.shotMode) {
    // A staged scene breathes (fire flickers, water crawls) but never
    // advances: the clock, hunger and wolves stay exactly as staged.
    game.light = computeDaylight(game.cycleT);
    if (game.fxPoint && game.rand() < 0.5) {
      game.particles.push({
        x: game.fxPoint.x, y: game.fxPoint.y,
        vx: -18 - game.rand() * 46, vy: -26 + game.rand() * 30,
        life: 0.6, maxLife: 0.85, kind: 'chip',
      });
    }
    updateParticles(game, dt);
    followCamera(game.camera, game.player);
  }
  if (game.input.pressed.has('Enter') && game.state === 'title') game.state = 'play';
  if (game.input.pressed.has('KeyR') && game.state === 'over') window.location.reload();
  drawScene(ctx, game, game.camera, game.time);
  game.hudRows = drawHud(ctx, game, game.camera, game.time);
  game.input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
