// The app lives inside an Obsidian vault, and Obsidian indexes every .md file it
// finds, node_modules included. Packages do not need their .md files to run, so
// remove them after each install.
import { existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const modules = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "node_modules",
);

if (existsSync(modules)) {
  let removed = 0;
  for (const entry of readdirSync(modules, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (entry.isFile() && /\.(md|markdown)$/i.test(entry.name)) {
      rmSync(join(entry.parentPath, entry.name));
      removed++;
    }
  }
  console.log(`strip-md: removed ${removed} files`);
}
