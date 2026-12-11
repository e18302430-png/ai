import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The app opens the live site, so every fix and new feature reaches Android the moment it's deployed —
 * no Google Play release needed. The bundled copy (webDir) is only used for the offline page.
 */
const config: CapacitorConfig = {
  appId: "app.tawaqqa.android",
  appName: "توقّع",
  webDir: "dist",
  server: {
    url: "https://tawaqqa.gaddedhaeg.com",
    errorPath: "offline.html",
  },
  android: {
    // The API is HTTPS in production; no cleartext traffic.
    allowMixedContent: false,
  },
};

export default config;
