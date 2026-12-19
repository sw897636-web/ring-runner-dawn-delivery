// main.ts — Ring Runner hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR locally) and writes
// dossier.json there with the kit's buildDossier, unchanged from vendor/.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: text_max_bytes shapes the dossier bytes; the rest make
// an over-limit entry fail here at home instead of at the gate.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossier = buildDossier(out, caps);
// The gate caps dossier.json at 1.5 MiB; refuse loudly here rather than
// hand in an entry that is invalid before the judge ever sees it.
const DOSSIER_MAX_BYTES = 1572864;
if (dossier.length > DOSSIER_MAX_BYTES) {
  throw new Error(
    `dossier.json is ${dossier.length} bytes, over the ${DOSSIER_MAX_BYTES} byte cap`);
}
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`ring-runner: dossier.json written (${dossier.length} bytes) to ${out}`);
