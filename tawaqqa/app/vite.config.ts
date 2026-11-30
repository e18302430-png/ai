import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command, mode }) => {
  if (command === "build" && mode === "production" && !process.env.VITE_API_URL) {
    console.warn("\nℹ  VITE_API_URL not set: fine for the web platform (same-origin API). Set it for Android/Capacitor builds.\n");
  }
  return { plugins: [react()] };
});
