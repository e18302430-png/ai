// Vercel function entry: the whole Express app handles /api/* (see scripts/build-vercel.mjs).
import "./vercel-env.js";
import app from "./index.js";
export default app;
