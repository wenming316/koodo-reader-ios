import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  // 自签安装可随意改，但需与 configure-ios.mjs 的 APP_BUNDLE_ID 保持一致
  appId: "com.koodoreader.community",
  appName: "Koodo Reader",
  webDir: "build",
  ios: {
    contentInset: "never",
  },
  plugins: {
    // 让 Capacitor 原生 HTTP 接管 fetch/XHR，绕过 WKWebView CORS（WebDAV/OPDS 必需）
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
