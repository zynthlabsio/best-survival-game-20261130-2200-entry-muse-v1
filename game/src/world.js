// world.js — grows the vale from a seed and answers questions about it:
// what tile is here, what can be gathered nearby, whether a step is dry
// land. Tiles are a flat grid; gatherable nodes and placed buildings are
// objects on top of it.

import { TILE, WORLD_W, WORLD_H } from './config.js';
import { makeNoise2D, mulberry32 } from './random.js';
import { NODE_YIELD } from './items.js';

export const TILES = { DEEP: 0, WATER: 1, SAND: 2, GRASS: 3, MEADOW: 4, FOREST: 5, ROCK: 6 };

export function createWorld(seed) {
  const rand = mulberry32(seed * 7919 + 13);
  const heightNoise = makeNoise2D(seed + 101);
  const forestNoise = makeNoise2D(seed + 707);
  const detailNoise = makeNoise2D(seed + 31337);

  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  const shade = new Float32Array(WORLD_W * WORLD_H); // per-tile colour jitter

  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const i = y * WORLD_W + x;
      const edge = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y);
      const h = heightNoise(x * 0.045, y * 0.045) + heightNoise(x * 0.012, y * 0.012) * 1.6 - (edge < 6 ? (6 - edge) * 0.09 : 0);
      const f = forestNoise(x * 0.06, y * 0.06);
      let tile;
      if (h < -0.62) tile = TILES.DEEP;
      else if (h < -0.3) tile = TILES.WATER;
      else if (h < -0.18) tile = TILES.SAND;
      else if (h > 0.78) tile = TILES.ROCK;
      else if (f > 0.18) tile = TILES.FOREST;
      else if (f < -0.35) tile = TILES.MEADOW;
      else tile = TILES.GRASS;
      tiles[i] = tile;
      shade[i] = detailNoise(x * 0.35, y * 0.35) * 0.5 + detailNoise(x * 0.05, y * 0.05) * 0.5;
    }
  }

  const world = {
    seed,
    tiles,
    shade,
    nodes: [], // gatherables: {kind, x, y, hp, maxHp, sway}
    buildings: [], // placed: {kind, x, y, hp}
    drops: [], // loose items on the ground: {item, x, y, n, bob}
    spawn: { x: 0, y: 0 },
    tileAt(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return TILES.DEEP;
      return tiles[ty * WORLD_W + tx];
    },
    tileAtPixel(x, y) {
      return this.tileAt(Math.floor(x / TILE), Math.floor(y / TILE));
    },
    isWater(x, y) {
      const t = this.tileAtPixel(x, y);
      return t === TILES.WATER || t === TILES.DEEP;
    },
    isSolidFor(x, y, who) {
      if (this.isWater(x, y)) return true;
      for (const b of this.buildings) {
        if (b.kind !== 'wall') continue;
        if (Math.abs(b.x - x) < TILE * 0.52 && Math.abs(b.y - y) < TILE * 0.52) return true;
      }
      return false;
    },
  };

  scatterNodes(world, rand);
  world.spawn = findSpawn(world, rand);
  return world;
}

// Scatter gatherables where the ground suits them: pines and oaks on
// forest and grass, rocks on stony ground, berry bushes at meadow edges,
// grass tufts and mushrooms scattered thin.
function scatterNodes(world, rand) {
  const { tiles } = world;
  for (let y = 2; y < WORLD_H - 2; y++) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      const tile = tiles[y * WORLD_W + x];
      const roll = rand();
      const cx = x * TILE + TILE / 2 + (rand() - 0.5) * 18;
      const cy = y * TILE + TILE / 2 + (rand() - 0.5) * 18;
      const add = (kind) => world.nodes.push({
        kind, x: cx, y: cy,
        hp: NODE_YIELD[kind].swings, maxHp: NODE_YIELD[kind].swings,
        sway: rand() * Math.PI * 2, taken: false,
      });
      if (tile === TILES.FOREST) {
        if (roll < 0.34) add(rand() < 0.6 ? 'pine' : 'oak');
        else if (roll < 0.40) add('shroom');
      } else if (tile === TILES.GRASS) {
        if (roll < 0.055) add(rand() < 0.5 ? 'pine' : 'oak');
        else if (roll < 0.10) add('tuft');
        else if (roll < 0.125) add('bush');
      } else if (tile === TILES.MEADOW) {
        if (roll < 0.10) add('bush');
        else if (roll < 0.17) add('tuft');
        else if (roll < 0.20) add('shroom');
      } else if (tile === TILES.ROCK) {
        if (roll < 0.30) add('rock');
      } else if (tile === TILES.SAND) {
        if (roll < 0.05) add('tuft');
      }
    }
  }
}

// A spawn clearing: dry grass near the middle, out of the water, with a
// tree and a bush in reach so the first minute teaches gathering.
function findSpawn(world, rand) {
  const cx = WORLD_W / 2;
  const cy = WORLD_H / 2;
  for (let r = 0; r < 30; r++) {
    for (let k = 0; k < 24; k++) {
      const tx = Math.floor(cx + (rand() - 0.5) * r * 2);
      const ty = Math.floor(cy + (rand() - 0.5) * r * 2);
      const t = world.tileAt(tx, ty);
      if (t === TILES.GRASS || t === TILES.MEADOW) {
        return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
      }
    }
  }
  return { x: cx * TILE, y: cy * TILE };
}

/** The nearest living node within `reach` px of (x, y), or null. */
export function nearestNode(world, x, y, reach) {
  let best = null;
  let bestD = reach;
  for (const node of world.nodes) {
    if (node.taken) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** Distance to the nearest burning campfire, or Infinity. */
export function nearestFire(world, x, y) {
  let best = Infinity;
  for (const b of world.buildings) {
    if (b.kind !== 'campfire') continue;
    best = Math.min(best, Math.hypot(b.x - x, b.y - y));
  }
  return best;
}
