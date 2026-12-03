const fingerprints = new WeakMap<File, Promise<string>>();

function digest(file: File) {
  const cached = fingerprints.get(file);
  if (cached) return cached;
  const pending = file.arrayBuffer().then((bytes) => crypto.subtle.digest("SHA-256", bytes))
    .then((hash) => Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join(""));
  fingerprints.set(file, pending);
  void pending.catch(() => fingerprints.delete(file));
  return pending;
}

/** Different file sizes cannot be byte-for-byte duplicates. Hash only size collisions, one file at a time. */
export async function duplicateSources(files: readonly { key: string; file: File }[]) {
  const sizes = new Map<number, number>();
  for (const { file } of files) sizes.set(file.size, (sizes.get(file.size) ?? 0) + 1);
  const groups = new Map<string, string[]>();
  for (const { key, file } of files) {
    if (sizes.get(file.size) === 1) continue;
    const id = await digest(file);
    groups.set(id, [...(groups.get(id) ?? []), key]);
  }
  return [...groups.values()].filter((group) => group.length > 1);
}
