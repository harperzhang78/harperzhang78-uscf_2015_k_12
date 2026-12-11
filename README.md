# K-12 Championship

US Chess 2026 K-12 standings and pairings, with an Express proxy API and React/Vite frontend.

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Express serves the API and Vite supplies development middleware.

For production, build the frontend before starting the backend:

```sh
npm run build:start
```

Alternatively, run `npm run build` during deployment and `npm start` to serve the built `dist` directory and API. `PORT` defaults to 3000.

```sh
docker build -t k12 .
docker run --rm -p 3000:3000 k12
```

## API

- `GET /api/sections` returns `{ id, name, gradeLevel }[]` discovered from https://www.uschess.org/results/2026/k12/.
- `GET /api/section/:id` returns `{ sectionName, players, pairings }`, combining the section's standings and pairings reports. Pairings are keyed by normalized player name.

The backend follows discovered report links only within the tournament source, caches successful pages for 30 seconds, and times out upstream requests after 15 seconds. Unknown sections return 404; upstream failures or Cloudflare challenges return 502. A server proxy removes browser CORS restrictions but does not bypass Cloudflare: the deployment server must be able to access US Chess. Static-only hosting does not run this API; deploy the Node server or Docker image.

`npm run lint`, `npm test`, and `npm run build` check types, fixture-based parsing/API behavior, and the frontend production build. Fixture tests do not establish that the live source is accessible.
