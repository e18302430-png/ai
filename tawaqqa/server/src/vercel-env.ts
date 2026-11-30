// Vercel's filesystem is read-only except /tmp. Before Supabase is connected the API runs in
// demo (local) mode and keeps its small JSON stores there, so a first deploy works out of the box.
// (Imported before index.js so the defaults exist when the stores read them.)
for (const [k, v] of Object.entries({
  QUOTA_FILE: "/tmp/tawaqqa/quota.json",
  REPORTS_FILE: "/tmp/tawaqqa/reports.jsonl",
  CHALLENGES_FILE: "/tmp/tawaqqa/challenges.json",
  SUGGESTIONS_FILE: "/tmp/tawaqqa/suggestions.json",
  BANK_DIR: "/tmp/tawaqqa/bank",
})) process.env[k] ||= v;
export {};
