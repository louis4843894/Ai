// OneDrive marks synced folders as reparse points. Next.js then tries to unlink
// them as symlinks and Windows rejects it with EPERM. Remove only regenerated
// build output first; .next/cache and a running dev server's .next/dev stay.
import { rmSync } from "node:fs";
import { join } from "node:path";

if (process.platform === "win32") {
  for (const name of ["server", "static"]) {
    rmSync(join(import.meta.dirname, "../.next", name), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
