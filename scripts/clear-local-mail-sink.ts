import fs from "node:fs/promises";
import path from "node:path";

async function main() {
  const sinkDir = path.resolve(
    process.cwd(),
    process.env.EMAIL_SINK_DIR || "./.local/mail-sink",
  );

  try {
    const entries = await fs.readdir(sinkDir);
    let removed = 0;
    for (const entry of entries) {
      if (entry.endsWith(".json")) {
        await fs.unlink(path.join(sinkDir, entry));
        removed += 1;
      }
    }
    console.log(`Cleared ${removed} captured local email file(s) from ${sinkDir}.`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      console.log(`Local email sink directory does not exist yet (${sinkDir}); nothing to clear.`);
      return;
    }
    throw error;
  }
}

main().catch((err) => {
  console.error("Failed to clear local email sink:", err);
  process.exit(1);
});
