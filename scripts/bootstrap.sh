#!/usr/bin/env bash
# bootstrap.sh
# 在 fork 的 koodo-reader 仓库根目录运行，一次性把 iOS 构建能力合入：
#   1. 安装 Capacitor 7（匹配 Xcode 16.4 / macos-15 runner；跳过原生脚本避免 electron 重建失败）
#   2. 复制 capacitor.config.ts 与 scripts/ 到项目
#   3. 追加 package.json 的便捷脚本
#
# 用法：bash scripts/bootstrap.sh
set -euo pipefail

echo "==> 安装 Capacitor 7.6.11"
yarn add -D --ignore-scripts \
  @capacitor/cli@7.6.11 \
  @capacitor/core@7.6.11 \
  @capacitor/ios@7.6.11

echo "==> 确认配置文件就位"
test -f capacitor.config.ts || { echo "缺少 capacitor.config.ts"; exit 1; }
test -f scripts/configure-ios.mjs || { echo "缺少 scripts/configure-ios.mjs"; exit 1; }
test -f scripts/patch-web.mjs || { echo "缺少 scripts/patch-web.mjs"; exit 1; }

echo "==> 追加 package.json 脚本"
node -e '
const fs = require("fs");
const p = JSON.parse(fs.readFileSync("package.json", "utf8"));
p.scripts = p.scripts || {};
p.scripts["ios:build-web"] = "yarn build && node scripts/patch-web.mjs";
p.scripts["ios:add"] = "npx cap add ios && node scripts/configure-ios.mjs && npx cap sync ios";
p.scripts["ios:sync"] = "yarn ios:build-web && npx cap sync ios";
fs.writeFileSync("package.json", JSON.stringify(p, null, 2) + "\n");
console.log("  ✓ 已加入 ios:build-web / ios:add / ios:sync");
'

echo "==> 完成。接下来："
echo "  1) 提交并 push 到你的 GitHub fork"
echo "  2) 在 Actions 启用并手动运行 'Build Koodo iOS IPA'"
echo "  3) 从 Artifacts 下载 KoodoReader-unsigned-IPA"
echo "  4) 按 README 用自签工具签名安装"
