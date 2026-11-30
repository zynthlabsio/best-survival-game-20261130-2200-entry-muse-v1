// creatures.js — what else lives in the vale. Rabbits mind their own
// business at all hours and are worth meat. Wolves keep to the treeline by
// day; by night they come down hungry, and only firelight holds them.

import { WOLF_SPEED, WOLF_SIGHT, WOLF_FIRE_SHY, TILE } from './config.js';
import { mulberry32 } from './random.js';
import { nearestFire } from './world.js';

export function createCreatures(world, seed) {
  const rand = mulberry32(seed * 31 + 7);
  const rabbits = [];
  for (let i = 0; i < 14; i++) {
    const x = world.spawn.x + (rand() - 0.5) * TILE * 60;
    const y = world.spawn.y + (rand() - 0.5) * TILE * 60;
    if (world.isWater(x, y)) continue;
    rabbits.push({ kind: 'rabbit', x, y, vx: 0, vy: 0, hop: rand() * 6, hp: 1, dead: false, wander: rand() * 6 });
  }
  return { rabbits, wolves: [], rand };
}

/** Nightfall brings the pack: wolves slip in from the dark treeline. */
export function spawnWolfPack(creatures, world, player, count) {
  for (let i = 0; i < count; i++) {
    const angle = creatures.rand() * Math.PI * 2;
    const dist = TILE * (13 + creatures.rand() * 5);
    const x = player.x + Math.cos(angle) * dist;
    const y = player.y + Math.sin(angle) * dist;
    if (world.isWater(x, y)) continue;
    creatures.wolves.push({
      kind: 'wolf', x, y, vx: 0, vy: 0, hp: 3, dead: false,
      state: 'stalk', biteCooldown: 0, phase: creatures.rand() * 6,
      bleed: 0,
    });
  }
}

export function updateCreatures(creatures, world, player, dt, isNight, audio) {
  const events = [];
  for (const rabbit of creatures.rabbits) {
    if (rabbit.dead) continue;
    rabbit.wander -= dt;
    const fleeing = Math.hypot(rabbit.x - player.x, rabbit.y - player.y) < 90;
    if (rabbit.wander < 0 || fleeing) {
      rabbit.wander = 1 + creatures.rand() * 2.5;
      const away = Math.atan2(rabbit.y - player.y, rabbit.x - player.x);
      const dir = fleeing ? away : creatures.rand() * Math.PI * 2;
      rabbit.vx = Math.cos(dir) * (fleeing ? 150 : 46);
      rabbit.vy = Math.sin(dir) * (fleeing ? 150 : 46);
    }
    moveCreature(rabbit, world, dt);
    rabbit.hop += dt * (fleeing ? 14 : 7);
  }

  for (const wolf of creatures.wolves) {
    if (wolf.dead) continue;
    wolf.phase += dt * 5;
    wolf.biteCooldown = Math.max(0, wolf.biteCooldown - dt);
    const toPlayer = Math.hypot(player.x - wolf.x, player.y - wolf.y);
    const fireDist = nearestFire(world, wolf.x, wolf.y);
    const fireBlocks = fireDist < WOLF_FIRE_SHY && Math.hypot(player.x - wolf.x, player.y - wolf.y) > 40;
    // Stake traps bite anything with paws that crosses them.
    for (const b of world.buildings) {
      if (b.kind === 'spikes' && Math.hypot(b.x - wolf.x, b.y - wolf.y) < 22 && wolf.bleed <= 0) {
        wolf.hp -= 1;
        wolf.bleed = 1.2;
        events.push({ type: 'wolfhurt', x: wolf.x, y: wolf.y });
        if (wolf.hp <= 0) killWolf(creatures, world, wolf, events);
      }
    }
    wolf.bleed = Math.max(0, wolf.bleed - dt);
    if (wolf.dead) continue;

    let speed = 0;
    if (!isNight) {
      wolf.state = 'retreat';
      speed = WOLF_SPEED * 0.8;
      wolf.vx = Math.cos(wolf.phase * 0.3) * speed;
      wolf.vy = -speed * 0.4;
    } else if (fireBlocks) {
      // Circle at the edge of the light, watching.
      wolf.state = 'circle';
      const ang = Math.atan2(wolf.y - player.y, wolf.x - player.x) + dt * 0.5;
      const ring = WOLF_FIRE_SHY + 26;
      wolf.vx = (player.x + Math.cos(ang) * ring - wolf.x) * 2.2;
      wolf.vy = (player.y + Math.sin(ang) * ring - wolf.y) * 2.2;
    } else if (toPlayer < WOLF_SIGHT) {
      wolf.state = 'hunt';
      speed = WOLF_SPEED * (toPlayer > 130 ? 1.12 : 0.92);
      wolf.vx = ((player.x - wolf.x) / (toPlayer || 1)) * speed;
      wolf.vy = ((player.y - wolf.y) / (toPlayer || 1)) * speed;
      if (toPlayer < 34 && wolf.biteCooldown <= 0) {
        wolf.biteCooldown = 1.1;
        player.health = Math.max(0, player.health - 9);
        player.hurtFlash = 1;
        if (player.health <= 0) player.dead = true;
        audio?.play('hurt');
        events.push({ type: 'bite', x: player.x, y: player.y });
      }
    } else {
      wolf.state = 'stalk';
      wolf.vx = Math.cos(wolf.phase * 0.4) * 30;
      wolf.vy = Math.sin(wolf.phase * 0.33) * 30;
    }
    moveCreature(wolf, world, dt);
  }
  creatures.wolves = creatures.wolves.filter((w) => !w.dead || w.corpse > 0);
  return events;
}

function moveCreature(c, world, dt) {
  const nx = c.x + c.vx * dt;
  if (!world.isSolidFor(nx, c.y, c.kind)) c.x = nx;
  const ny = c.y + c.vy * dt;
  if (!world.isSolidFor(c.x, ny, c.kind)) c.y = ny;
}

/** A wolf (or rabbit) takes a hit from the player's swing. */
export function hitCreature(creatures, world, player, damage) {
  let victim = null;
  let bestD = 58;
  for (const c of [...creatures.rabbits, ...creatures.wolves]) {
    if (c.dead) continue;
    const d = Math.hypot(c.x - player.x, c.y - player.y);
    if (d < bestD) {
      bestD = d;
      victim = c;
    }
  }
  if (!victim) return null;
  victim.hp -= damage;
  victim.vx = (victim.x - player.x) * 4;
  victim.vy = (victim.y - player.y) * 4;
  if (victim.hp > 0) return 'hit';
  if (victim.kind === 'rabbit') {
    victim.dead = true;
    world.drops.push({ item: 'rawmeat', n: 1, x: victim.x, y: victim.y, bob: 1 });
    return 'rabbitdown';
  }
  const events = [];
  killWolf(creatures, world, victim, events);
  return 'wolfdown';
}

function killWolf(creatures, world, wolf, events) {
  wolf.dead = true;
  wolf.corpse = 4; // lingers a few seconds, then the vale takes it
  world.drops.push({ item: 'rawmeat', n: 2, x: wolf.x, y: wolf.y, bob: 2 });
  events.push({ type: 'wolfdown', x: wolf.x, y: wolf.y });
}
