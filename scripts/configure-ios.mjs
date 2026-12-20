#!/usr/bin/env node
/**
 * configure-ios.mjs
 * 在 GitHub Actions 中，于 `npx cap add ios` 之后、`npx cap sync ios` 之前运行。
 * 适配 Capacitor 7 工程（默认部署目标 14.0 / CocoaPods / xcworkspace）。
 * 职责：
 *   - 最低系统 iOS 16.6（pbxproj + Podfile 两处同步，避免 MinimumOSVersion 被拉低）
 *   - Universal（iPhone + iPad + 折叠屏，TARGETED_DEVICE_FAMILY = 1,2）
 *   - 关闭签名（供后续自签）
 *   - 允许 HTTP/任意域加载（WebDAV、OPDS、自签证书、局域网书库）
 *   - 全方向 + iPad 多场景
 *   - 自定义显示名 / Bundle ID / 版本号（环境变量覆盖）
 *
 * 用法：node scripts/configure-ios.mjs
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const PBXPROJ = path.join(ROOT, "ios/App/App.xcodeproj/project.pbxproj");
const INFOPLIST = path.join(ROOT, "ios/App/App/Info.plist");
const PODFILE = path.join(ROOT, "ios/App/Podfile");

const APP_NAME = process.env.APP_DISPLAY_NAME || "Koodo Reader";
const BUNDLE_ID = process.env.APP_BUNDLE_ID || "com.koodoreader.community";
const DEPLOY_TARGET = process.env.ios_DEPLOYMENT_TARGET || "16.6";
const MARKETING_VERSION = process.env.APP_VERSION || "2.5.1";
const BUILD_NUMBER = process.env.APP_BUILD || "1";

function fail(msg) {
  console.error("✗ " + msg);
  process.exit(1);
}

if (!fs.existsSync(PBXPROJ)) fail("找不到 ios/App/App.xcodeproj/project.pbxproj，请先运行 npx cap add ios");
if (!fs.existsSync(INFOPLIST)) fail("找不到 ios/App/App/Info.plist");

/* ---------- 1. 处理 project.pbxproj ---------- */
let pbx = fs.readFileSync(PBXPROJ, "utf8");

// 部署目标：Capacitor 7 默认 14.0，统一替换为指定值（覆盖所有 build configuration）
pbx = pbx.replace(/IPHONEOS_DEPLOYMENT_TARGET = [0-9.]+;/g, `IPHONEOS_DEPLOYMENT_TARGET = ${DEPLOY_TARGET};`);

// Universal 设备族：1=iPhone（含折叠屏 iPhone），2=iPad
pbx = pbx.replace(/TARGETED_DEVICE_FAMILY = [^;]+;/g, 'TARGETED_DEVICE_FAMILY = "1,2";');

// Bundle ID
pbx = pbx.replace(/PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g, `PRODUCT_BUNDLE_IDENTIFIER = ${BUNDLE_ID};`);

// 版本号
pbx = pbx.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${MARKETING_VERSION};`);
pbx = pbx.replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${BUILD_NUMBER};`);

// 关闭自动签名（CI 无开发者账号）；命令行会用签名三件套覆盖
pbx = pbx.replace(/CODE_SIGN_STYLE = Automatic;/g, "CODE_SIGN_STYLE = Manual;");

fs.writeFileSync(PBXPROJ, pbx);
console.log(`✓ project.pbxproj: 部署目标 ${DEPLOY_TARGET}、Universal(1,2)、Bundle ID ${BUNDLE_ID}、版本 ${MARKETING_VERSION}(${BUILD_NUMBER})、关闭自动签名`);

/* ---------- 2. 同步 Podfile 的 platform（避免 pod install 拉低最低版本）---------- */
if (fs.existsSync(PODFILE)) {
  let pod = fs.readFileSync(PODFILE, "utf8");
  if (/platform :ios, '[0-9.]+'/.test(pod)) {
    pod = pod.replace(/platform :ios, '[0-9.]+'/, `platform :ios, '${DEPLOY_TARGET}'`);
  } else {
    pod = `platform :ios, '${DEPLOY_TARGET}'\n` + pod;
  }
  fs.writeFileSync(PODFILE, pod);
  console.log(`✓ Podfile: platform :ios, '${DEPLOY_TARGET}'`);
}

/* ---------- 3. 处理 Info.plist ---------- */
let plist = fs.readFileSync(INFOPLIST, "utf8");

// 显示名
plist = plist.replace(
  /(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/,
  `$1${APP_NAME}$2`
);

// ATS：允许任意加载（HTTP WebDAV、自签证书、局域网书库）—— 沉淀 F1：-1200 SSL 错误靠这个放行
const atsBlock = `<key>NSAppTransportSecurity</key>
	<dict>
		<key>NSAllowsArbitraryLoads</key>
		<true/>
		<key>NSAllowsArbitraryLoadsInWebContent</key>
		<true/>
	</dict>`;
if (/<key>NSAppTransportSecurity<\/key>/.test(plist)) {
  plist = plist.replace(/<key>NSAppTransportSecurity<\/key>\s*<dict>[\s\S]*?<\/dict>/, atsBlock);
} else {
  plist = plist.replace("\t<key>UISupportedInterfaceOrientations</key>", atsBlock + "\n\t<key>UISupportedInterfaceOrientations</key>");
}

// UIRequiredDeviceCapabilities：Capacitor 7 默认 armv7，在 arm64 设备上无意义，改为 arm64
plist = plist.replace(
  /(<key>UIRequiredDeviceCapabilities<\/key>\s*<array>\s*<string>)armv7(<\/string>)/,
  `$1arm64$2`
);

// iPad 多场景（折叠屏展开获得更接近 iPad 的布局）；Capacitor 7 默认无此键，需新增
if (!/<key>UIApplicationSupportsMultipleScenes<\/key>/.test(plist)) {
  plist = plist.replace(
    "\t<key>UIViewControllerBasedStatusBarAppearance</key>",
    "\t<key>UIApplicationSupportsMultipleScenes</key>\n\t<true/>\n\t<key>UIViewControllerBasedStatusBarAppearance</key>"
  );
}

fs.writeFileSync(INFOPLIST, plist);
console.log(`✓ Info.plist: 显示名「${APP_NAME}」、ATS 任意加载、arm64、iPad 多场景`);

/* ---------- 4. 校验 ---------- */
const checks = [
  [pbx.includes(`IPHONEOS_DEPLOYMENT_TARGET = ${DEPLOY_TARGET};`), "部署目标写入 pbxproj"],
  [pbx.includes('TARGETED_DEVICE_FAMILY = "1,2";'), "Universal 设备族"],
  [pbx.includes(`PRODUCT_BUNDLE_IDENTIFIER = ${BUNDLE_ID};`), "Bundle ID"],
  [plist.includes("NSAppTransportSecurity"), "ATS 配置"],
  [plist.includes("NSAllowsArbitraryLoads"), "ATS 任意加载"],
  [plist.includes("UIApplicationSupportsMultipleScenes"), "iPad 多场景"],
  [plist.includes(APP_NAME), "显示名"],
];
for (const [ok, label] of checks) {
  if (!ok) fail("校验失败：" + label);
  console.log("  ✓ " + label);
}
if (fs.existsSync(PODFILE)) {
  const pod = fs.readFileSync(PODFILE, "utf8");
  if (!pod.includes(`platform :ios, '${DEPLOY_TARGET}'`)) fail("校验失败：Podfile platform");
  console.log("  ✓ Podfile platform");
}
console.log("\n✅ iOS 工程配置完成（Capacitor 7）");
