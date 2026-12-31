import { promises as fs } from "node:fs";
import path from "node:path";

/** The production extension build next to this app. Exists after `pnpm build:extension`, not on a web-only host. */
export async function findExtensionBuild(cwd = process.cwd()): Promise<string | null> {
  const candidates = ["../extension/build/chrome-mv3-prod", "apps/extension/build/chrome-mv3-prod"];
  for (const candidate of candidates) {
    const dir = path.resolve(/* turbopackIgnore: true */ cwd, candidate);
    try {
      if ((await fs.stat(path.join(dir, "manifest.json"))).isFile()) return dir;
    } catch {
      // Not there, try the next one.
    }
  }
  return null;
}
