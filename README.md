# K-12 Championship

US Chess 2026 K-12 standings and pairings, with a React/Vite frontend reading committed static JSON snapshots.

Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. The frontend reads `/data/sections.json` and `/data/section-{id}.json`; it does not call the legacy Express API. No browser is needed to serve the frontend.

## 数据更新

### 方法一（推荐）：浏览器书签复制 cookie

1. 浏览器打开 https://www.uschess.org/results/2026/k12/ ，通过 Cloudflare 验证。
2. 新建书签，把 [bookmarklet/bookmarklet.js](bookmarklet/bookmarklet.js) 中 `javascript:` 开头的整行作为书签 URL，在上述页面点击书签。
3. 将复制的 cookie 保存到 `scripts/cookies.txt`，然后执行：

```sh
npx playwright install --with-deps chromium
npm run scrape
```

文件支持纯 cookie 字符串（例如 `cf_clearance=xxx; other=value`），也支持浏览器导出的 Netscape/curl cookie 文件。环境变量 `USCHESS_COOKIE` 优先于文件（空字符串会禁用文件中的 cookie）。

书签只能读取 JavaScript 可见的 cookie；若 `cf_clearance` 标记了 `HttpOnly`，`document.cookie` 无法包含它，请使用方法二。参见 [MDN cookie 说明](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)。

### 方法二：DevTools 手动复制

通过验证后打开 **DevTools > Application > Cookies > https://www.uschess.org**，复制 `cf_clearance` 的 Value，将 `cf_clearance=复制的值` 写入 `scripts/cookies.txt`（不能只写值），再运行 `npm run scrape`。

Cookie 与 IP/UA 绑定，抓取要在同一台机器、相同公网出口进行；cookie 过期需重新获取。有 cookie 时脚本使用普通 Chrome 格式的 UA；为匹配浏览器，可将该浏览器的完整 `navigator.userAgent` 设置为环境变量 `USCHESS_USER_AGENT`。即使提供 cookie，Cloudflare 也可能继续拦截。

`scripts/cookies.txt` 已加入 `.gitignore`，请勿提交 cookie。`public/data/*.json` 仍保留在版本控制中，抓取成功后应提交更新的数据。

### GitHub Actions 自动更新

未提供 cookie 时保持原有纯 Playwright 行为。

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
