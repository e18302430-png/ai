import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.tawaqqa.android",
  appName: "توقّع",
  webDir: "dist",
  android: {
    // The API is HTTPS in production; no cleartext traffic.
    allowMixedContent: false,
  },
};

export default config;
