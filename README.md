# Aurora Studio

Aurora Studio is an offline-first, browser-based 3D scene editor and runtime. Build scenes in the editor, attach scripts, play-test physics and animations, and export either a portable project archive or a standalone game package.

**Live demo:** [aurora-studio-khaki-beta.vercel.app](https://aurora-studio-khaki-beta.vercel.app)

**No build step is needed to run the editor.** Three.js is vendored in the repository; projects and imported assets are stored locally in the browser with IndexedDB.

## Features

- 3D viewport with scene hierarchy, inspector, transform tools, and selectable editor layouts.
- Primitive meshes, model assets, materials, lighting, cameras, and scene settings.
- Play, pause, restart, and stop controls with physics simulation and collision callbacks.
- ES-module entity scripts with lifecycle hooks, channel-based broadcast messaging, and APIs for input, transforms, physics, audio, and UI.
- Animation timeline, asset browser, runtime profiler, and optional runtime mesh instancing.
- Project/scene JSON import and export, project ZIP backup/restore, and standalone game ZIP export.

## Quick start

### Requirements

- A modern browser with WebGL support. Chromium-based browsers are recommended.
- Python 3 to run the local HTTP server.
- Node.js 18 or newer only if you want to run the test suite.

### Start the editor

From the repository root:

```sh
python3 serve.py
```

Then open <http://localhost:8080>. ES modules and browser storage need an HTTP(S) origin; opening `index.html` directly as a `file://` URL is not supported.

The server binds to `0.0.0.0:8080` by default so it also works in containers and remote previews. To bind only on your machine or choose a different port:

```sh
python3 serve.py --host 127.0.0.1 --port 8080
```

### Run the tests

```sh
npm test
```

The tests use Node's built-in test runner and need no npm dependencies to install.

## First steps in the editor

1. Use the **Model** ribbon to insert objects, lights, cameras, or a character.
2. Select an object in the hierarchy or viewport and edit its properties in the inspector.
3. Press **Play** to test the active scene; use **Pause**, **Restart**, or **Stop** to control the runtime.
4. Use the **Scripts** drawer to create or edit scripts. The in-editor reference and starter templates show the available API.
5. Use **Export ZIP** to back up a project, **Import ZIP** to restore one, or **Export Game** to package the active scene as a standalone game.

Useful shortcuts: **1 / 2 / 3** switch transform tools, **F** focuses the selection, **Numpad 1 / 3 / 7** select front/right/top views, **Ctrl+S** saves, and **Ctrl+Z / Ctrl+Y** undo and redo. Right-drag orbits the editor camera, middle-drag pans, the wheel zooms, and holding right mouse plus WASD flies the camera (**Shift** moves faster).

## Data and backups

Projects live in the browser profile that opened the editor; they are not uploaded to a server. Different browsers or profiles have separate project stores. Clearing that browser's site data can remove local projects, so export a project ZIP for backups before clearing storage or moving to another machine.

## Deploy as a static site

The repository root is the site root. Serve the whole repository together: `index.html`, `src/`, `styles/`, and `vendor/` are all required. No build command or dependency installation is needed.

For Vercel, import this repository and use the **Other** (no framework) preset, leave the build and install commands empty, and set the output directory to `.`. Deploy over HTTPS so browser features such as IndexedDB and WebGL work in a secure context.

## Repository layout

- `index.html` — editor page and content security policy.
- `src/core/` — engine, scenes, project lifecycle, and resource management.
- `src/editor/` — viewport, panels, tools, and editor UI.
- `src/physics/`, `src/runtime/`, `src/scripting/` — simulation, play mode, and script API.
- `src/storage/` — IndexedDB integration and project/game ZIP import/export.
- `styles/` — editor stylesheets.
- `vendor/three/` — vendored Three.js modules and add-ons.
- `tests/` — Node-based regression tests.
- `examples/` — sample project data and scripts.

## License

Aurora Studio is distributed under the MIT License; see [LICENSE](LICENSE).
