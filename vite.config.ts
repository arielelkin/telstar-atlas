import { defineConfig } from "vitest/config";

export default defineConfig({
  publicDir: "public",
  build: {
    target: "es2023",
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    coverage: {
      reporter: ["text", "html"],
    },
  },
});
