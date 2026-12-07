// Floodlit Cup Final — entry program for make.fun.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes /output/dossier.json with buildDossier from the
// vendored kit library. Runs under Node 22, standard library only.
//
// Usage: MAKEFUN_OUTPUT_DIR=<dir> node main.ts   (default /output)

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Every refusal we can spot before buildDossier throws on the first one:
// each line names the cap, the file and the numbers, so a failed run says
// everything that is wrong at once instead of one refusal at a time.
function listRefusals(outDir: string): string[] {
  const found: string[] = [];
  const gameDir = join(outDir, 'game');
  const shotsDir = join(outDir, 'screenshots');

  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) {
    found.push('game/index.html is missing: an entry hands in a game page');
  } else {
    const size = statSync(indexPath).size;
    if (size > INDEX_HTML_MAX_BYTES) {
      found.push(`game/index.html is ${size} bytes, over the ${INDEX_HTML_MAX_BYTES} the page may hold`);
    }
  }

  const walk = (dir: string, rel: string): void => {
    for (const name of readdirSync(dir, { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${name.name}` : name.name;
      if (Buffer.byteLength(childRel, 'utf8') > GAME_PATH_MAX_BYTES) {
        found.push(`game/${childRel}: path is over the ${GAME_PATH_MAX_BYTES} bytes a game path may hold`);
      }
      if (name.isDirectory()) walk(join(dir, name.name), childRel);
    }
  };
  if (existsSync(gameDir)) walk(gameDir, '');

  if (!existsSync(shotsDir)) {
    found.push('screenshots/ is missing: an entry hands in 3 or 4 renders of its game');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.'));
    if (shots.length === 0) found.push('screenshots/ holds no image: the first is the cover');
    if (shots.length > DOSSIER_MAX_IMAGES) {
      found.push(`screenshots/ holds ${shots.length} files, over the ${DOSSIER_MAX_IMAGES} a dossier holds`);
    }
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > CAPS.screenshots!.max_bytes) {
        found.push(`screenshots/${name} is ${size} bytes, over the ${CAPS.screenshots!.max_bytes} an image may hold`);
      }
    }
  }
  return found;
}

function main(): void {
  mkdirSync(OUT_DIR, { recursive: true });
  // Start from a clean copy: a previous run's stale files must never ride
  // along into the dossier.
  rmSync(join(OUT_DIR, 'game'), { recursive: true, force: true });
  rmSync(join(OUT_DIR, 'screenshots'), { recursive: true, force: true });
  cpSync(join(REPO_ROOT, 'game'), join(OUT_DIR, 'game'), { recursive: true });
  cpSync(join(REPO_ROOT, 'screenshots'), join(OUT_DIR, 'screenshots'), { recursive: true });

  const refusals = listRefusals(OUT_DIR);
  if (refusals.length > 0) {
    for (const line of refusals) console.error(`refused: ${line}`);
    process.exit(1);
  }

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(OUT_DIR, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`refused: ${err.message}${err.limit ? ` (limit: ${err.limit})` : ''}`);
    } else {
      console.error(`refused: ${(err as Error).message}`);
    }
    process.exit(1);
  }

  if (dossier.length > DOSSIER_MAX_BYTES) {
    console.error(`refused: the dossier is ${dossier.length} bytes, over the ${DOSSIER_MAX_BYTES} one holds`);
    process.exit(1);
  }
  writeFileSync(join(OUT_DIR, 'dossier.json'), dossier);

  const shotCount = readdirSync(join(OUT_DIR, 'screenshots')).filter((n) => !n.startsWith('.')).length;
  console.log(`dossier ${dossier.length} bytes, ${shotCount} screenshots`);
}

main();
