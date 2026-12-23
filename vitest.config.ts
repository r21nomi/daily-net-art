import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: { "@": resolve("./src"), "server-only": resolve("./tests/server-only-stub.ts") },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    coverage: { include: ["src/lib/**", "src/db/**"], exclude: ["src/db/client.ts", "src/lib/thumbnail/browser.ts"], thresholds: { lines: 80 } },
  },
});
