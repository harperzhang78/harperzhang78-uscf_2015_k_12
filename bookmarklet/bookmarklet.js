// 用法：新建浏览器书签，将下面 javascript: 开头的整行粘贴到书签 URL。
// 在 https://www.uschess.org/results/2026/k12/ 通过 Cloudflare 后点击书签，
// 将剪贴板内容保存到 scripts/cookies.txt，再运行 npm run scrape。
// document.cookie 无法读取 HttpOnly cookie；若缺少 cf_clearance，请从 DevTools 手动复制。
javascript:(function(){navigator.clipboard.writeText(document.cookie).then(()=>alert("已复制 cookie 到剪贴板，粘贴到 scripts/cookies.txt"));})()
