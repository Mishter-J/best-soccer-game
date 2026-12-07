// Sunset Strikers — the hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ to /output and writes
// /output/dossier.json with buildDossier from the vendored make.fun
// library, so the sealed scorer can read the game and the judge can see it.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program runs twice and both runs must write the same bytes: it reads
// nothing but the repository beside it, writes nothing but /output, and
// buildDossier is a pure function of those files.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (from the kit's gate): only text_max_bytes shapes
// the dossier's bytes; the rest refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier written to', join(out, 'dossier.json'));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written: buildDossier refuses this entry:');
  for (const line of listRefusals(out)) console.error(`  ${line}`);
  console.error(`(buildDossier stopped at the first it met: ${err.message})`);
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of the handed-in tree, one line
 * each. It walks game/ and screenshots/ the way buildDossier does and
 * reports the cap or rule each offending path breaks, so a local run shows
 * all of them at once instead of one at a time.
 */
function listRefusals(dir: string): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const walk = (root: string, rel: string, budget: { entries: number; bytes: number }) => {
    let entries: string[];
    try {
      entries = readdirSync(rel === '' ? root : join(root, rel));
    } catch {
      found.push(`dossier: ${rel === '' ? 'game/' : `game/${rel}/`} cannot be read`);
      return;
    }
    for (const name of entries) {
      const path = rel === '' ? name : `${rel}/${name}`;
      budget.entries += 1;
      if (Buffer.byteLength(path) > 1000) found.push(`dossier cap: game/${path} is a path over 1000 bytes`);
      let st;
      try {
        st = lstatSync(join(root, path));
      } catch {
        found.push(`dossier: game/${path} cannot be read`);
        continue;
      }
      if (st.isDirectory()) walk(root, path, budget);
      else if (st.isFile()) budget.bytes += st.size;
      else found.push(`dossier: game/${path} is a symbolic link or special file (game/ holds plain files only)`);
    }
  };

  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    const budget = { entries: 0, bytes: 0 };
    walk(gameDir, '', budget);
    if (budget.entries > 993) found.push(`dossier cap: game/ has ${budget.entries} files and directories (max 993)`);
    if (budget.bytes > 50331648) found.push(`dossier cap: game/ files come to ${budget.bytes} bytes (max 50331648)`);
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > 1048576) found.push('dossier cap: game/index.html is over 1 MiB');
  }

  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir)
      .filter((n) => !n.startsWith('.') && lstatSync(join(shotsDir, n)).isFile())
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      if (lstatSync(path).size > 262144) found.push(`dossier cap: screenshots/${name} is over 256 KiB`);
      const head = Buffer.alloc(8);
      const fd = awaitOpen(path, head);
      if (fd !== null && !head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return found;
}

// Read a file's first 8 bytes synchronously; null when it cannot be opened.
function awaitOpen(path: string, head: Buffer): number | null {
  let fd: number;
  try {
    fd = openSync(path, 'r');
  } catch {
    return null;
  }
  try {
    readSync(fd, head, 0, 8, 0);
  } finally {
    closeSync(fd);
  }
  return fd;
}
