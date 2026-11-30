// items.js — the things in your pockets, the recipes that turn one thing
// into another, and the structures you can raise. Pure data plus a few
// small helpers; the rules that spend and grant live in player.js/main.js.

export const ITEMS = {
  wood: { name: 'Wood', colour: '#a4713a', food: 0 },
  stone: { name: 'Stone', colour: '#9aa0a8', food: 0 },
  fiber: { name: 'Fiber', colour: '#c9b458', food: 0 },
  berry: { name: 'Berries', colour: '#b03060', food: 16 },
  mushroom: { name: 'Mushroom', colour: '#d8cfc0', food: 10 },
  rawmeat: { name: 'Raw meat', colour: '#c05a4e', food: 7 },
  cookedmeat: { name: 'Cooked meat', colour: '#8a4f26', food: 34 },
  plank: { name: 'Plank', colour: '#c08b4e', food: 0 },
  torch: { name: 'Torch', colour: '#e8a33d', food: 0 },
  stoneaxe: { name: 'Stone axe', colour: '#7d7468', food: 0 },
  spear: { name: 'Spear', colour: '#b09a72', food: 0 },
};

// The hotbar is a fixed row of pockets; the first six are the gatherables
// and food you pick up, the rest fill as you craft.
export const HOTBAR = [
  'wood', 'stone', 'fiber', 'berry', 'mushroom',
  'rawmeat', 'cookedmeat', 'plank', 'torch', 'stoneaxe', 'spear',
];

// What a swing at each kind of node puts in your pockets, and how many
// swings the node stands. Tools shorten the work (see player.js).
export const NODE_YIELD = {
  pine: { swings: 4, drops: { wood: 3 }, tool: 'axe' },
  oak: { swings: 5, drops: { wood: 4 }, tool: 'axe' },
  rock: { swings: 4, drops: { stone: 3 }, tool: 'axe' },
  bush: { swings: 1, drops: { berry: 2 }, tool: null },
  tuft: { swings: 1, drops: { fiber: 2 }, tool: null },
  shroom: { swings: 1, drops: { mushroom: 1 }, tool: null },
  stump: { swings: 2, drops: { wood: 1 }, tool: 'axe' },
};

// Crafting: name, cost, what you get, and the one-line reason it matters.
// The panel in hud.js renders these; main.js applies them.
export const RECIPES = [
  {
    id: 'plank', name: 'Planks ×2', gives: { plank: 2 }, cost: { wood: 2 },
    note: 'Sawn wood — the start of every wall.',
  },
  {
    id: 'torch', name: 'Torch', gives: { torch: 1 }, cost: { wood: 1, fiber: 1 },
    note: 'A wider ring of light, all night.',
  },
  {
    id: 'stoneaxe', name: 'Stone axe', gives: { stoneaxe: 1 }, cost: { stone: 2, wood: 1, fiber: 1 },
    note: 'Fells trees and splits rock in half the swings.',
  },
  {
    id: 'spear', name: 'Spear', gives: { spear: 1 }, cost: { wood: 2, stone: 1 },
    note: 'Real reach and real damage against wolves.',
  },
];

// Building: structures are placed from the build bar, not the craft panel.
// A campfire is also a recipe of sorts — it is built where you stand it.
export const BUILDINGS = [
  {
    id: 'campfire', name: 'Campfire', cost: { wood: 3, stone: 2 },
    note: 'Light, warmth, cooking — and wolves keep out of its ring.',
  },
  {
    id: 'wall', name: 'Wooden wall', cost: { plank: 2 },
    note: 'A fence panel. Wolves must go around; you can slip past slowly.',
  },
  {
    id: 'spikes', name: 'Stake trap', cost: { wood: 2, stone: 1 },
    note: 'Wolves that cross it bleed. You step over unharmed.',
  },
];

export function canAfford(inventory, cost) {
  return Object.entries(cost).every(([item, n]) => (inventory[item] ?? 0) >= n);
}

export function payCost(inventory, cost) {
  for (const [item, n] of Object.entries(cost)) inventory[item] -= n;
}

export function costText(cost) {
  return Object.entries(cost)
    .map(([item, n]) => `${n} ${ITEMS[item].name.toLowerCase()}`)
    .join(' · ');
}
