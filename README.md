# Aurora Studio

Aurora Studio is a browser-based 3D scene editor and runtime. It uses the vendored Three.js modules and stores projects locally in the browser with IndexedDB; no package installation or remote asset service is required to run the editor.

## Run locally

Use Python 3 to serve the repository over HTTP (ES modules are not supported reliably from `file://` URLs):

```sh
python3 serve.py
```

Open <http://localhost:8080>. The server binds to `0.0.0.0` by default for container and preview compatibility. To restrict it to the local machine or choose another port, run:

```sh
python3 serve.py --host 127.0.0.1 --port 8080
```

Projects are saved in the browser profile that opened the editor. Clearing site data or using a different browser/profile will not transfer them; use **Export Project** to create a portable project archive.

## Tests

Node.js 18 or newer is recommended. Run the module and storage regression tests with:

```sh
npm test
```

## Deploy as a static site

The repository root is the static site root: `index.html`, `src/`, `styles/`, and `vendor/` must all be served together. For Vercel, use the **Other** framework preset, leave the build command empty, and set the output directory to `.` (or deploy the repository root without a build step). The editor needs a secure browser context for features such as IndexedDB and WebGL; use the Vercel HTTPS URL rather than opening files directly.
