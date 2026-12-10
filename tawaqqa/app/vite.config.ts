import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command, mode }) => {
  if (command === "build" && mode === "production" && !process.env.VITE_API_URL) {
    console.warn("\nℹ  VITE_API_URL not set: fine for the web platform (same-origin API). Set it for Android/Capacitor builds.\n");
  }
  // Which code produced an error report: the dashboard marks problems seen only on older builds as fixed.
  const build = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || "dev").slice(0, 7);
  return { plugins: [react()], define: { __BUILD__: JSON.stringify(build) } };
});
