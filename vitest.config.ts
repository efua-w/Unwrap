import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // WHY the alias: feature modules import with the app's "@/" paths (tsconfig), so unit tests that
  // load them need the same mapping. "server-only" is provided by Next at build time and is not a
  // real package here, so it maps to an empty module for the modules that guard with it.
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      "server-only": fileURLToPath(new URL("tests/stubs/empty.ts", import.meta.url)),
    },
  },
  test: { environment: "node", include: ["tests/unit/**/*.test.ts"] },
});
