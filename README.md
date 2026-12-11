# K-12 Championship

US Chess 2026 K-12 standings and pairings, with a React/Vite frontend reading committed static JSON snapshots.

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The frontend reads `/data/sections.json` and `/data/section-{id}.json`; it does not call the legacy Express API. No browser is needed to serve the frontend.

## Data updates

`.github/workflows/scrape-data.yml` runs daily at 00:00, 06:00, 12:00 and 18:00 UTC (GitHub may delay scheduled runs), and supports manual dispatch. It installs Node.js 22, dependencies and the matching Playwright Chromium browser, then runs `npm run scrape`. Changed JSON files are committed and pushed to the run's branch using `GITHUB_TOKEN` with `contents: write` permission. Repository rules must allow these bot commits.

After first pushing this workflow to the default branch, open **Actions → Scrape US Chess data → Run workflow** to generate the initial data. No placeholder results are included; until the first successful scrape, data requests will fail. Scheduled runs use the default branch.

To generate data locally:

```sh
npx playwright install --with-deps chromium
npm run scrape
```

The scraper reuses the existing section, standings and pairings parsers. It shares a browser session across reports, retries failed requests up to three times, and waits up to 60 seconds for a JavaScript challenge after navigation. GitHub Actions does not guarantee access through Cloudflare. Failed requests, missing sections, empty standings or empty pairings abort the run before replacing existing snapshots. Unpublished pairings therefore defer the entire update until all reports are available. No commit step runs after a scraping failure.

JSON filenames and serialization are stable, with no changing timestamps. Temporary files are ignored. The frontend requests cache revalidation so stable URLs can receive updated data.

## Deployment

```sh
npm run build
npm start
```

`PORT` defaults to 3000. Alternatively, serve `dist` using static hosting. Vite copies `public/data` into `dist/data` during the build, so rebuild/redeploy after data commits to publish new snapshots. Ensure your hosting integration deploys bot commits; do not assume a separate push-triggered GitHub Actions deployment will run for commits made using `GITHUB_TOKEN`.

```sh
docker build -t k12 .
docker run --rm --ipc=host -p 3000:3000 k12
```

The legacy Express API remains available for compatibility but is not used by the frontend.

`npm run lint`, `npm test`, and `npm run build` check types, parser/API fixtures, snapshot generation and failure preservation, and the frontend production build. Fixture tests do not establish that the live source is accessible.
