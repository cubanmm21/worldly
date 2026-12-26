import { readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { gameData } from '../src/content/gameData';
import { TEMPLATE_SEED } from '../src/core/handwork';
import { landOf, worldFor } from '../src/core/land';
it('probe', () => {
  const dir = 'C:/Users/migma/AppData/Local/Temp/claude/s/154221252273/scratchpad/wildland/';
  const q = JSON.parse(readFileSync(dir + 'q.json', 'utf8')) as { line?: number[][]; grid?: number[] }[];
  const world = worldFor(TEMPLATE_SEED, gameData);
  const land = landOf({ seed: TEMPLATE_SEED, world });
  const h = (e: number, n: number) => { const p = land.onMap([e, n]); return land.heightAt(p.x, p.z); };
  const ok = (e: number, n: number) => { const p = land.onMap([e, n]); return land.canStand(p.x, p.z); };
  const out: string[] = [];
  for (const { line, grid } of q) {
    if (line) out.push(line.map(([e = 0, n = 0]) => `${e},${n}:${h(e, n).toFixed(1)}${ok(e, n) ? '' : '!'}`).join(' '));
    if (grid) {
      const [e0 = 0, e1 = 0, n0 = 0, n1 = 0, s = 1] = grid;
      for (let n = n1; n >= n0; n -= s) {
        let row = String(n).padStart(6);
        for (let e = e0; e <= e1; e += s) row += (h(e, n).toFixed(1) + (ok(e, n) ? '' : '!')).padStart(6);
        out.push(row);
      }
      out.push('');
    }
  }
  writeFileSync(dir + 'a.txt', out.join('\n'));
});
