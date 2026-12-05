# Platform layer

Saving and loading (and Steam, later) behind one interface, with a browser
implementation and a desktop (Tauri) implementation. See the
[design overview](../../docs/design/overview.md#architecture).

Rules:

- Contains no game rules.
- Treats save files as untrusted: data is validated against the save schema
  before it reaches core.
- The desktop implementation may only access the app's own save folder.
