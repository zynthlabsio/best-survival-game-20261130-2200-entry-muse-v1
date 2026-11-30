// weather.js — the vale's moods. Clear spells, drifting fog and rain
// fronts roll through on their own clock; rain fills the air with streaks
// and patter, fog shortens the world to a grey breath around you.

import { mulberry32 } from './random.js';

export function createWeather(seed) {
  return {
    kind: 'clear', // 'clear' | 'rain' | 'fog'
    strength: 0, // 0..1, eases toward the kind's target
    timer: 40 + (seed % 30), // seconds until the mood may change
    drops: [], // rain streaks in screen space
    rand: mulberry32(seed * 17 + 3),
  };
}

export function updateWeather(weather, dt) {
  weather.timer -= dt;
  const target = weather.kind === 'clear' ? 0 : 1;
  weather.strength += Math.sign(target - weather.strength) * dt * 0.25;
  weather.strength = Math.max(0, Math.min(1, weather.strength));
  if (weather.timer < 0) {
    weather.timer = 55 + weather.rand() * 70;
    const roll = weather.rand();
    weather.kind = roll < 0.45 ? 'clear' : roll < 0.75 ? 'rain' : 'fog';
  }
  // Rain streaks live in screen space and recycle as they fall.
  if (weather.kind === 'rain' && weather.strength > 0.2) {
    while (weather.drops.length < 130 * weather.strength) {
      weather.drops.push({
        x: weather.rand() * 1320 - 20, y: weather.rand() * -40,
        v: 620 + weather.rand() * 260,
      });
    }
  }
  for (const drop of weather.drops) {
    drop.y += drop.v * dt;
    drop.x -= drop.v * 0.18 * dt;
    if (drop.y > 820) {
      drop.y = -20;
      drop.x = weather.rand() * 1320;
    }
  }
  if (weather.kind !== 'rain') weather.drops.length = Math.max(0, weather.drops.length - 2);
}

/** Stage a mood for a screenshot: kind at full strength, settled. */
export function stageWeather(weather, kind) {
  weather.kind = kind;
  weather.strength = 1;
  weather.timer = 9999;
  if (kind === 'rain') {
    weather.drops = [];
    for (let i = 0; i < 120; i++) {
      weather.drops.push({ x: weather.rand() * 1300, y: weather.rand() * 800, v: 640 + weather.rand() * 240 });
    }
  }
}
