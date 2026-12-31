import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, expect, it } from "vitest";
import { findExtensionBuild } from "./extensionBuild";

const root = await mkdtemp(path.join(os.tmpdir(), "investiq-test-"));
afterAll(() => rm(root, { recursive: true, force: true }));

it("finds a finished build only", async () => {
  const web = path.join(root, "apps/web");
  const build = path.join(root, "apps/extension/build/chrome-mv3-prod");
  await mkdir(web, { recursive: true });
  await mkdir(build, { recursive: true });
  expect(await findExtensionBuild(web)).toBeNull();
  await writeFile(path.join(build, "manifest.json"), "{}");
  expect(await findExtensionBuild(web)).toBe(build);
  expect(await findExtensionBuild(root)).toBe(build);
});
