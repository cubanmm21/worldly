# Content layer

Game data as JSON (names, cultures, items, enemies, quest templates, story
beats), plus the schemas and loaders that validate it on load. See the
[design overview](../../docs/design/overview.md#architecture).

Rules:

- May use core types. Never imports from `ui/` or `platform/`.
- Every JSON file is documented by its schema, with a description on each
  field.
- Data is validated against its schema before the game uses it.
