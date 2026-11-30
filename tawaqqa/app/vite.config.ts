import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command, mode }) => {
  if (command === "build" && mode === "production" && !process.env.VITE_API_URL) {
    console.warn("\n⚠  VITE_API_URL is not set: this build talks to http://localhost:8787 and will not work on a phone.\n");
  }
  return { plugins: [react()] };
});
