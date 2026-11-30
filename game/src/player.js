// player.js — the wanderer: where they stand, what they carry, how hunger
// and hurt move through a day, and the swing of a tool against a tree.

import {
  PLAYER_SPEED, PLAYER_REACH, HUNGER_PER_SECOND, STARVE_HEALTH_PER_SECOND,
  REST_HEAL_PER_SECOND, TILE,
} from './config.js';
import { ITEMS, NODE_YIELD } from './items.js';
import { nearestNode, nearestFire } from './world.js';

export function createPlayer(world) {
  const inventory = {};
  for (const id of Object.keys(ITEMS)) inventory[id] = 0;
  return {
    x: world.spawn.x,
    y: world.spawn.y,
    vx: 0,
    vy: 0,
    facing: 1, // 1 right, -1 left
    aim: 0, // radians, toward the mouse
    health: 100,
    hunger: 82,
    stamina: 100,
    inventory,
    selected: 'wood', // hotbar selection (mostly informational)
    swing: 0, // seconds left in the current swing animation
    swingCooldown: 0,
    target: null, // node being worked
    targetProgress: 0, // swings landed on target
    hurtFlash: 0,
    stepPhase: 0,
    dead: false,
  };
}

export function movePlayer(player, world, input, dt) {
  const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(dx, dy) || 1;
  const tired = player.stamina < 12;
  const speed = PLAYER_SPEED * (tired ? 0.72 : 1);
  player.vx = (dx / len) * speed * (dx || dy ? 1 : 0);
  player.vy = (dy / len) * speed * (dx || dy ? 1 : 0);
  if (dx) player.facing = dx > 0 ? 1 : -1;
  // Move axis by axis so walls and water stop one direction, not both.
  stepAxis(player, world, player.vx * dt, 0);
  stepAxis(player, world, 0, player.vy * dt);
  if (dx || dy) {
    player.stepPhase += dt * 9;
    player.stamina = Math.max(0, player.stamina - dt * 4);
  } else {
    player.stamina = Math.min(100, player.stamina + dt * 11);
  }
}

function stepAxis(player, world, mx, my) {
  const nx = player.x + mx;
  const ny = player.y + my;
  // The wanderer wades the shallows slowly but deep water turns them back.
  if (world.isSolidFor(nx, ny, 'player')) return;
  player.x = nx;
  player.y = ny;
}

/** Hunger always falls; an empty belly eats health; a fed body by a warm
 *  fire mends. Returns nothing; writes straight onto the player. */
export function updateNeeds(player, world, dt, isNight) {
  player.hunger = Math.max(0, player.hunger - HUNGER_PER_SECOND * dt * (isNight ? 0.8 : 1));
  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - STARVE_HEALTH_PER_SECOND * dt);
  } else if (player.hunger > 65 && nearestFire(world, player.x, player.y) < TILE * 2.4) {
    player.health = Math.min(100, player.health + REST_HEAL_PER_SECOND * dt);
  }
  if (player.health <= 0) player.dead = true;
  player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.4);
}

/** One swing of hand or tool at the nearest node in reach. Returns an
 *  event string ('chop', 'pick', 'felled', ...) or null between swings. */
export function swingAtNode(player, world, audio) {
  if (player.swingCooldown > 0) return null;
  const node = nearestNode(world, player.x, player.y, PLAYER_REACH + 14);
  player.swing = 0.26;
  player.swingCooldown = 0.34;
  if (!node) return 'whiff';
  if (player.target !== node) {
    player.target = node;
    player.targetProgress = 0;
  }
  const yieldDef = NODE_YIELD[node.kind];
  const hasAxe = player.inventory.stoneaxe > 0;
  const power = yieldDef.tool === 'axe' && hasAxe ? 2 : 1;
  node.hp -= power;
  player.targetProgress += power;
  audio?.play(yieldDef.tool === 'axe' ? 'chop' : 'pick');
  if (node.hp > 0) return yieldDef.tool === 'axe' ? 'chop' : 'pick';
  // Felled / picked clean: the drops land as loose items at its feet.
  node.taken = true;
  for (const [item, n] of Object.entries(yieldDef.drops)) {
    world.drops.push({
      item, n,
      x: node.x + (Math.sin(node.sway * 7) * 14),
      y: node.y + 10,
      bob: node.sway,
    });
  }
  if (node.kind === 'pine' || node.kind === 'oak') {
    world.nodes.push({
      kind: 'stump', x: node.x, y: node.y, hp: NODE_YIELD.stump.swings,
      maxHp: NODE_YIELD.stump.swings, sway: node.sway, taken: false,
    });
  }
  player.target = null;
  player.targetProgress = 0;
  return 'felled';
}

/** Scoop up every loose drop underfoot. Returns the item gained, if any. */
export function collectDrops(player, world, audio) {
  let gained = null;
  for (const drop of world.drops) {
    if (drop.n <= 0) continue;
    if (Math.hypot(drop.x - player.x, drop.y - player.y) < 30) {
      player.inventory[drop.item] += drop.n;
      gained = drop.item;
      drop.n = 0;
      audio?.play('pickup');
    }
  }
  world.drops = world.drops.filter((d) => d.n > 0);
  return gained;
}

/** Eat the best food carried. Returns the item eaten, or null. */
export function eatBestFood(player, audio) {
  const foods = Object.keys(ITEMS)
    .filter((id) => ITEMS[id].food > 0 && player.inventory[id] > 0)
    .sort((a, b) => ITEMS[b].food - ITEMS[a].food);
  if (foods.length === 0 || player.hunger > 96) return null;
  const item = foods[0];
  player.inventory[item] -= 1;
  player.hunger = Math.min(100, player.hunger + ITEMS[item].food);
  audio?.play('eat');
  return item;
}
