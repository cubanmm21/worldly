/**
 * Starts the world editor in editor.html. Development only; see
 * docs/design/editor.md.
 *
 * Depends on: Svelte, Editor.svelte.
 */
import { mount } from 'svelte';
import Editor from './Editor.svelte';

const target = document.getElementById('editor');
if (!target) throw new Error('editor.html has no element with the ID "editor".');
mount(Editor, { target });
