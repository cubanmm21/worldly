// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- see the reason beside it
// @ts-nocheck: the project has no types for Node, which only this file would need.
/**
 * Lets the world editor (editor.html) save its files into the repository, by
 * a small addition to the development server. It exists only while that
 * server runs: neither the game nor a build has it.
 *
 * It writes nothing but the files listed in src/ui/editor/files.ts, only for
 * pages of this same server, and only what matches the file's schema.
 *
 * Depends on: Vite, Prettier, src/ui/editor/files.ts (loaded by the server).
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { format, resolveConfig } from 'prettier';

/** Where the editor sends what it saves, followed by the name of the file. */
const ADDRESS = '/__editor/';
/** The most a file may hold, in characters. */
const MOST = 5_000_000;

/**
 * The addition to the development server.
 *
 * @returns {import('vite').Plugin}
 */
export function editorSaves() {
  /** The files that were just written here. Their change is no reason to reload the page. */
  const own = new Set();
  return {
    name: 'worldly-editor-saves',
    apply: 'serve',
    hotUpdate({ file }) {
      return own.has(file.replaceAll('\\', '/')) ? [] : undefined;
    },
    configureServer(server) {
      const { root } = server.config;
      server.middlewares.use(ADDRESS, (request, response) => {
        const answer = (status, text) => {
          response.statusCode = status;
          response.setHeader('Content-Type', 'text/plain; charset=utf-8');
          response.end(text);
        };
        const { host, origin } = request.headers;
        const isOwnPage = host !== undefined && origin === `http://${host}`;
        const isJson = request.headers['content-type'] === 'application/json';
        if (request.method !== 'POST' || !isOwnPage || !isJson) {
          answer(403, 'Only the editor may save here.');
          return;
        }
        const save = async () => {
          const module = await server.ssrLoadModule('/src/ui/editor/files.ts');
          const { EDITOR_FILES } = module;
          const name = (request.url ?? '').replace(/^\//, '');
          const file = Object.hasOwn(EDITOR_FILES, name) ? EDITOR_FILES[name] : undefined;
          if (!file) {
            answer(404, 'There is no such file to save.');
            return;
          }
          let text = '';
          request.setEncoding('utf8');
          for await (const part of request) {
            text += String(part);
            if (text.length > MOST) {
              answer(413, 'That is too much for one file.');
              return;
            }
          }
          const parsed = file.schema.safeParse(JSON.parse(text));
          if (!parsed.success) {
            answer(
              400,
              parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n'),
            );
            return;
          }
          const path = join(root, file.path);
          const options = await resolveConfig(path);
          const next = await format(JSON.stringify(parsed.data), { ...options, filepath: path });
          if (next !== (await readFile(path, 'utf8'))) {
            own.add(path.replaceAll('\\', '/'));
            await writeFile(path, next, 'utf8');
          }
          answer(200, 'Saved.');
        };
        save().catch((error) => {
          answer(500, String(error));
        });
      });
    },
  };
}
