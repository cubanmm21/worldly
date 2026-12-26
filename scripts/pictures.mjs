/**
 * Takes pictures of people, animals, and pieces from the gallery, and lays
 * them side by side on one sheet, to judge a change by eye:
 *
 *   npm run pictures -- out/hair "long=show=figure&folk=1&hair=long&turn=30" "back=..."
 *
 * Each picture is `name=query`, with a query of gallery.html. The sheet is
 * out/hair.png, each picture out/hair-<name>.png. `--crop=x,y,w,h` keeps part
 * of each, and `--columns=3` sets the width of the sheet. Shader errors are
 * printed. `out/` is not kept in git. `--size=500,800` takes them in a window of
 * another size, and `show=play` shows the real game (src/ui/playExhibit.ts);
 * `--patience=120` gives slow pages that many more seconds.
 *
 * It starts its own server, without live reload, so that saving a file never
 * spoils a picture. Set BROWSER to a Chromium browser if Edge is elsewhere.
 *
 * Depends on: vite, and Microsoft Edge or another Chromium browser.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';

const BROWSER =
  process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
/** How many pictures are taken at a time. */
const AT_ONCE = 3;
/** Notes from the Windows shader compiler that mean nothing is wrong. */
const HARMLESS = /warning X(4000|3577)/;

const args = process.argv.slice(2);
const option = (name, usual) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1] ?? usual;
const [out, ...shots] = args.filter((arg) => !arg.startsWith('--'));
if (!out || shots.length === 0) {
  console.error('Usage: npm run pictures -- out/<sheet> "<name>=<gallery query>" ...');
  process.exit(1);
}
/** Size of each picture before it is cropped. */
const SIZE = option('size', '1200,800').split(',').map(Number);
const crop = option('crop', `0,0,${SIZE.join(',')}`)
  .split(',')
  .map(Number);
/** How many more seconds a page may take, for a battle played halfway. */
const PATIENCE = Number(option('patience', 0));
const columns = Number(option('columns', Math.min(3, shots.length)));
const home = mkdtempSync(join(tmpdir(), 'worldly-pictures-'));
mkdirSync(dirname(resolve(out)), { recursive: true });

/** Opens a page without a window and saves what it shows. */
const shoot = (slot, url, file, [width, height]) =>
  new Promise((done) => {
    const run = spawn(BROWSER, [
      '--headless=new',
      `--user-data-dir=${join(home, `slot-${slot}`)}`,
      '--no-first-run',
      '--enable-gpu',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      '--hide-scrollbars',
      `--virtual-time-budget=${5000 + PATIENCE * 1000}`,
      '--enable-logging=stderr',
      `--screenshot=${resolve(file)}`,
      url,
    ]);
    const stop = setTimeout(() => run.kill(), 50_000 + PATIENCE * 1000);
    run.stderr.on('data', (text) => {
      for (const line of String(text).split('\n')) {
        if (/CONSOLE.*(error|warn)/i.test(line) && !HARMLESS.test(line)) {
          console.log(line.slice(0, 400));
        }
      }
    });
    run.on('exit', () => {
      clearTimeout(stop);
      done();
    });
  });

const server = await createServer({
  cacheDir: join('node_modules', '.vite-pictures'),
  logLevel: 'error',
  server: { port: 5190, strictPort: false, hmr: false, open: false },
});
await server.listen();
const base = server.resolvedUrls.local[0];
const tiles = shots.map((shot) => {
  const at = shot.indexOf('=');
  const name = shot.slice(0, at);
  return { name, file: `${out}-${name}.png`, query: shot.slice(at + 1) };
});
const waiting = [...tiles];
await Promise.all(
  Array.from({ length: AT_ONCE }, async (_, slot) => {
    for (let tile = waiting.shift(); tile; tile = waiting.shift()) {
      await shoot(slot, `${base}gallery.html?${tile.query}&hour=15&tilt=0`, tile.file, SIZE);
    }
  }),
);
await server.close();

const [x, y, w, h] = crop;
const cells = tiles.map(
  ({ name, file }) =>
    `<div style="position:relative;width:${w}px;height:${h}px;background:url(${pathToFileURL(resolve(file))}) -${x}px -${y}px"><b style="position:absolute;left:12px;top:10px;color:#fff;background:#0009;padding:4px 10px">${name}</b></div>`,
);
const page = join(home, 'sheet.html');
writeFileSync(
  page,
  `<body style="margin:0;display:grid;grid-template-columns:repeat(${columns},${w}px);font:22px sans-serif">${cells.join('')}`,
);
await shoot('sheet', String(pathToFileURL(page)), `${out}.png`, [
  w * columns,
  h * Math.ceil(tiles.length / columns),
]);
rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log(`${out}.png`);
process.exit(0);
