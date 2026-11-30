// Emberwild — hand-in program for the make.fun best-survival-game bounty.
//
// The game itself is the static site in game/ (open game/index.html in a
// desktop browser, no build step, no network). This program is only the
// courier: it copies game/ and screenshots/ into the output directory and
// writes dossier.json there with the kit's vendored library, byte for byte
// the way the sealed scorer rebuilds it. Node 22, standard library only.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces for this bounty (see the kit's RULES.txt):
// the dossier's source text is capped, screenshots are few and small, and
// game/ must leave room inside /output's own limits for the rest.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
} catch (err) {
  if (err instanceof DossierError) {
    // The grader hides a run's output, so this line matters most on a local
    // run: it names the exact cap or rule the entry broke.
    console.error(`main.ts: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
