import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { findExtensionBuild } from "../../../../lib/extensionBuild";

export const dynamic = "force-dynamic";
const run = promisify(execFile);

/** Zips the extension build on request, so the download is never older than the build. */
export async function GET() {
  const buildDir = await findExtensionBuild();
  if (!buildDir) {
    return Response.json(
      { message: "The extension is not available to download here. See the Extension page for how to build it." },
      { status: 404 },
    );
  }

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "investiq-extension-"));
  const zipPath = path.join(tempDir, "extension.zip");
  try {
    await run("zip", ["-r", "-q", zipPath, "."], { cwd: buildDir });
    const zip = await fs.readFile(zipPath);
    return new Response(new Uint8Array(zip), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="investiq-extension.zip"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.warn("[extension/download]", error instanceof Error ? error.message : "failed");
    return Response.json({ message: "We could not prepare the download. Please try again." }, { status: 500 });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
}
