# Phasor

An interactive Fourier epicycle playground. Pick a bundled curve, draw directly on the canvas, then explore how complex Fourier coefficients reconstruct its path.

## Run locally

Start the backend first in one terminal:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
PYTHONPATH=backend .venv/bin/uvicorn app.main:app --reload --port 8000
```

Then start the frontend in another terminal:

```sh
npm install
npm run dev
```

Vite proxies `/api` and `/health` to the local API. Set `VITE_API_BASE_URL` when deploying the frontend separately. Create a frontend production build with `npm run build`.

## What's here

- Four bundled parametric presets that render immediately without an API.
- Arc-length resampling and a normalized complex DFT in `src/math/fourier.ts`.
- A high-DPI canvas animation loop for rotating vectors and the reconstructed trail.
- Freehand pointer drawing, magnitude/frequency/alternating vector order, harmonic count, low-pass cutoff, circle and source overlays.
- Interactive magnitude bars with click-to-mute, drag-to-sculpt gain, and live energy readout.
- Low-pass, high-pass, band-pass, and notch filters with ideal, Gaussian, or Butterworth responses; phase scrambling and reset.
- Phase and time shifts, 4/8/16-bit coefficient quantization, repeatable input noise, and Hann/Hamming/Blackman window options.
- Magnitude and phase charts, linear and dB magnitude scales, and one-click spectral demos.
- SVG and raster image extraction, text silhouettes, and safely evaluated parametric equations through FastAPI.
- Web Audio additive synthesis with live filter audition, short audio file input, and microphone-driven epicycles.
- KaTeX math inspector with live Fourier terms, Parseval energy curve, RMSE, max error, and compression metrics.
- Local draft recovery, SQLite-backed share links and gallery, and JSON/CSV/SVG/NumPy exports.
- Dark responsive studio layout, built with React, TypeScript, Vite, Tailwind CSS v4, Zustand, and Lucide.

## Docker and deployment

Start the full stack (PostgreSQL, FastAPI, and the production frontend) with:

```sh
docker compose up --build
```

Open `http://localhost:8080`. For local development, the API defaults to SQLite; set `DATABASE_URL` to a PostgreSQL connection string to use PostgreSQL. On Vercel, `vercel.json` deploys the Vite app at `/` and the FastAPI backend under `/api/*`, with shared-link routes served by the app. Configure a managed PostgreSQL URL as `DATABASE_URL` in Vercel for persistent shares and gallery data; Vercel function storage is not durable. `render.yaml` provides a backend service template; when hosting the frontend separately, set `VITE_API_BASE_URL` to the deployed API's `/api/v1` URL and configure `CORS_ORIGINS` for the frontend domain.

## Quality checks

```sh
npm run lint
npm test
npm run build
.venv/bin/ruff check backend
.venv/bin/mypy --config-file backend/pyproject.toml backend/app
PYTHONPATH=backend .venv/bin/pytest backend/tests
```

GitHub Actions runs the frontend lint, unit tests, production build, backend lint, type check, and API/math tests for pushes and pull requests.

## Keyboard shortcuts

- `Space`: play or pause; `R`: reset; `F`: center the canvas.
- `M`: open the math inspector; `G`: toggle the source path; `Z`: Zen mode.
- `1–9`: load a preset; `?`: shortcuts and the recruiter tour; `Esc`: close overlays or leave Zen mode.

## API surface

- `GET /health`
- `POST /api/v1/extract/parametric`
- `POST /api/v1/extract/svg`
- `POST /api/v1/extract/image`
- `POST /api/v1/extract/text`
- `POST /api/v1/shares`
- `GET /api/v1/shares/{slug}`
- `GET /api/v1/gallery`
- `POST /api/v1/shares/{slug}/like`

SVG import accepts paths, circles, ellipses, rectangles, polylines, and polygons, including nested groups and standard affine transforms. It rejects scripts, external references, and entity declarations, and connects multiple contours by nearest endpoints for continuous playback. Raster image uploads are limited to 5 MB and 20 megapixels. Share creation and likes are rate limited, project configuration is size bounded, and likes use an atomic database increment. Share data uses async SQLAlchemy with SQLite by default; set `DATABASE_URL` to a PostgreSQL URL to use Postgres. Fourier analysis and the bundled presets stay client-side, so the landing animation works before the API starts.
