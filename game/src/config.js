// config.js — every tuning number Emberwild runs on, in one place, so the
// rest of the code can talk about "a day" or "arm's reach" instead of pixels.

export const TILE = 48; // world pixels per tile
export const WORLD_W = 96; // tiles across
export const WORLD_H = 96; // tiles down
export const VIEW_W = 1280; // canvas pixels
export const VIEW_H = 800;

export const DAY_SECONDS = 150; // full daylight stretch
export const DUSK_SECONDS = 25; // evening fade into night
export const NIGHT_SECONDS = 95; // full dark stretch
export const DAWN_SECONDS = 20; // morning fade into day
export const CYCLE_SECONDS = DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS + DAWN_SECONDS;

export const PLAYER_SPEED = 168; // px per second, unburdened
export const PLAYER_REACH = 62; // px: how far a swing or a hand can reach
export const WOLF_SPEED = 132; // a hunting wolf, slightly slower than a sprint
export const WOLF_SIGHT = 340; // px a wolf can pick up your trail at night

export const HUNGER_PER_SECOND = 100 / 240; // a full belly lasts about 4 minutes
export const STARVE_HEALTH_PER_SECOND = 2.2; // health lost while hunger is empty
export const REST_HEAL_PER_SECOND = 1.6; // health regained fed, warm, near a fire

export const FIRE_LIGHT_RADIUS = 190; // campfire glow, in px
export const LANTERN_LIGHT_RADIUS = 96; // the light you always carry
export const TORCH_LIGHT_RADIUS = 168; // with a lit torch in hand
export const WOLF_FIRE_SHY = 150; // wolves will not cross this ring around a fire

export const DEFAULT_SEED = 20261;
