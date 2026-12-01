import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts", "fixtures/**/*.test.ts", "test/**/*.test.ts"],
    setupFiles: ["./test/netwerkbewaker.ts"],
    environment: "node",
  },
});
