import { defineConfig, mergeConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import viteConfig from "./vite.config.ts";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      // On CI, also emit GitHub annotations for failed tests, .vitest/vrt-failures.json
      // for the PR comment with the visual diffs, and the HTML report as a single
      // self-contained .vitest/index.html, with the screenshots inlined.
      // Keep vrt-failures-reporter before html: with `singleFile`, the html reporter
      // replaces the attachment paths that vrt-failures-reporter reads with inline data.
      reporters: process.env.CI
        ? [
            "default",
            "github-actions",
            "./scripts/vrt-failures-reporter.ts",
            ["html", { singleFile: true }],
          ]
        : ["default"],
      setupFiles: ["./src/test/setup.ts"],
      coverage: {
        enabled: true,
        provider: "istanbul",
        // A single self-contained coverage/index.html, published on pull requests by CI.
        // The html reporter above also copies it into .vitest/coverage.
        reporter: ["text", ["html", { singleFile: true }]],
      },
      browser: {
        // Skipped on pull requests, where it bloats the single-file report that CI
        // publishes. Kept for the report on GitHub Pages, and locally.
        traceView: process.env.GITHUB_EVENT_NAME !== "pull_request",
        enabled: true,
        headless: true,
        provider: playwright(),
        instances: [
          { browser: "chromium" },
          ...(process.env.CI ? [] : ([{ browser: "firefox" }, { browser: "webkit" }] as const)),
        ],
        // A fixed viewport keeps full-page screenshots stable.
        viewport: { width: 1280, height: 1200 },
        expect: {
          toMatchScreenshot: {
            comparatorName: "pixelmatch",
            comparatorOptions: {
              // Per-pixel color distance (0–1). Lower is stricter.
              threshold: 0.1,
              // Fail if even a handful of pixels differ. Loosen this (e.g. 0.001)
              // if you see anti-aliasing noise across machines.
              allowedMismatchedPixels: 10,
            },
          },
        },
      },
    },
  }),
);
