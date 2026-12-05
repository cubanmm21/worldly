/**
 * The project's single entry point to Zod, the schema and validation library.
 *
 * Every schema imports `z` from here instead of from 'zod', so the settings
 * below always apply. Zod can speed up validation by generating code with
 * `new Function`, which the content security policy forbids; `jitless` turns
 * that off.
 *
 * Zod is allowed in core because it is pure: it has no storage, network, DOM,
 * clock, or randomness (see docs/design/overview.md, Architecture).
 *
 * Depends on: zod.
 */
import { z } from 'zod';

z.config({ jitless: true });

export { z };
