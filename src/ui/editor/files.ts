/**
 * The files that the world editor may save, and how it sends them. The
 * development server (scripts/editorSaves.mjs) reads this list too, and
 * refuses anything that is not on it or does not match its schema.
 *
 * Depends on: content/gameData.ts (fileSchema), core/handwork.ts, marks.ts.
 */
import { fileSchema } from '../../content/gameData';
import { handworkSchema } from '../../core/handwork';
import { marksFileSchema } from './marks';

/** Every file the editor may write, by the name it sends it under. */
export const EDITOR_FILES = {
  handwork: {
    path: 'src/content/data/handwork.json',
    schema: fileSchema('handwork', handworkSchema),
  },
  marks: { path: 'src/ui/editor/marks.json', schema: marksFileSchema },
} as const;
/** Every file the editor may write. */
export type EditorFiles = typeof EDITOR_FILES;

/** Saves a whole file. Gives what went wrong as a sentence, or nothing. */
export async function saveFile(
  name: keyof EditorFiles,
  contents: unknown,
): Promise<string | undefined> {
  try {
    const answer = await fetch(`/__editor/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(contents),
    });
    return answer.ok ? undefined : `Not saved. ${await answer.text()}`;
  } catch {
    return 'Not saved: the development server does not answer.';
  }
}
