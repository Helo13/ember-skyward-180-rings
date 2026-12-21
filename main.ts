// Ember Skyward — 180 rings, 24 sorties, 12 airfields: the tower remembers
// every landing. This program (Node 22, standard library only) hands the game
// in: it copies game/ and screenshots/ from beside this file to /output and
// writes /output/dossier.json with the vendored make.fun library, so the judge
// reads the screenshots and an outline of the source. The game itself is plain
// static files a desktop browser loads offline: game/index.html plus its ES
// modules (config, world, aircraft, missions, render, hud, input, audio,
// shots, main), no library and no network request.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: at most 4 screenshots of 256 KiB, at most 993 files
// and 48 MiB under game/, no game path over 1000 bytes, dossier text 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Preflight, so a local run says exactly what will be handed in: the game
// files with their sizes and the screenshots in cover-first name order. The
// grader keeps a run's output from you, so this local print is the receipt.
function listTree(dir: string, prefix = ''): string[] {
  const lines: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) lines.push(...listTree(path, `${prefix}${entry.name}/`));
    else if (entry.isFile()) lines.push(`  ${prefix}${entry.name} (${statSync(path).size} bytes)`);
  }
  return lines;
}

console.log('Ember Skyward — handing in game/:');
for (const line of listTree(join(out, 'game'))) console.log(line);
console.log('screenshots/ (first by name is the cover):');
for (const line of listTree(join(out, 'screenshots'))) console.log(line);

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Ember Skyward dossier written: ${dossier.length} bytes`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
