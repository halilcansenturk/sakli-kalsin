import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "src/tests/server-only-stub.ts"),
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    testTimeout: 30_000,
    // Her dosya kendi PGlite veritabanını kurup migration uygular; makine yüklüyken (dev sunucusu açık) 10 sn yetmiyor.
    hookTimeout: 60_000,
  },
});
