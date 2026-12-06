// Prints the entries of a StatCan table zip and the first lines of its data CSV. Usage: zip-peek.mjs <productId>...
import { execSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { download } from './lib.mjs';
for (const id of process.argv.slice(2)) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'zp-'));
  const f = path.join(dir, `${id}.zip`);
  try {
    const size = await download(`https://www150.statcan.gc.ca/n1/tbl/csv/${id}-eng.zip`, f);
    console.log(`=== ${id}: ${size} bytes`);
    console.log(execSync(`unzip -l ${f}`).toString());
    console.log(execSync(`unzip -p ${f} ${id}.csv | head -n 14 | cut -c1-1500`).toString());
  } catch (e) { console.log(`=== ${id} ERR ${e.message}`); }
}
