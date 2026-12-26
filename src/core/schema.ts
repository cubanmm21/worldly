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

/**
 * A choice between objects that are each told apart by their first field, such
 * as `{ "flag": ... }` or `{ "silver": ... }`. When the data fits none, the
 * message says which name is unknown, or what is wrong inside the one meant.
 * Zod by itself would only say "Invalid input". `what` names one, with its article,
 * and `tags` the fields that tell them apart where those are not the first.
 */
export function tagged<const T extends readonly [z.ZodObject, ...z.ZodObject[]]>(
  what: string,
  options: T,
  tags: readonly string[] = options.map((option) => Object.keys(option.shape)[0] ?? ''),
): z.ZodUnion<T> {
  return z.union(options, {
    error: (issue) => {
      const { input } = issue;
      if (typeof input !== 'object' || input === null || Array.isArray(input)) {
        return `This should be ${what}, written as { "${tags[0]}": ... }.`;
      }
      const keys = Object.keys(input);
      const meant = tags.findIndex((tag) => keys.includes(tag));
      if (meant < 0) {
        return `"${keys.join('", "')}" is not ${what}. There are: ${tags.join(', ')}.`;
      }
      // Safe: a union's issue lists the problems of each option, in their order.
      const problems = (issue as unknown as { errors: z.core.$ZodIssue[][] }).errors[meant] ?? [];
      return problems
        .map(({ path, message }) => `${path.length > 0 ? path.join('.') : 'here'}: ${message}`)
        .join('; ');
    },
  });
}
