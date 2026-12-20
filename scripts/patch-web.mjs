#!/usr/bin/env node
/**
 * patch-web.mjs
 * 在 `yarn build` 之后、`npx cap sync ios` 之前运行。
 *
 * 作用：
 *   1. 给 <meta viewport> 增加 viewport-fit=cover，让刘海屏 / 折叠屏 / iPad
 *      正确适配安全区（配合 CSS env(safe-area-inset-*)）。
 *
 * 说明：WebDAV / OPDS / 自定义书源的跨域（CORS）问题，由 capacitor.config.ts
 * 中的 plugins.CapacitorHttp.enabled = true 统一处理——Capacitor 会自动
 * 用原生网络栈 patch window.fetch 与 XMLHttpRequest，无需在此注入脚本。
 *
 * 用法：node scripts/patch-web.mjs
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const INDEX_HTML = path.join(ROOT, "build/index.html");

if (!fs.existsSync(INDEX_HTML)) {
  console.error("✗ 找不到 build/index.html，请先运行 yarn build");
  process.exit(1);
}

let html = fs.readFileSync(INDEX_HTML, "utf8");

if (/<meta[^>]*name="viewport"/.test(html)) {
  html = html.replace(/<meta[^>]*name="viewport"[^>]*>/, (m) =>
    m.replace(/content="([^"]*)"/, (mm, c) =>
      c.includes("viewport-fit") ? mm : `content="${c}, viewport-fit=cover"`
    )
  );
} else {
  html = html.replace(
    "</head>",
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /></head>'
  );
}

fs.writeFileSync(INDEX_HTML, html);
console.log("✓ build/index.html: 已加入 viewport-fit=cover（刘海屏/折叠屏安全区适配）");
console.log("✅ Web 层补丁完成（CORS 由 CapacitorHttp.enabled 处理）");
