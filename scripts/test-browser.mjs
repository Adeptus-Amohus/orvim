import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    "--port",
    "5180",
    "--strictPort",
  ],
  { stdio: "inherit" },
);
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("Test server exited");
    try {
      ready = (await fetch("http://127.0.0.1:5180/tests/browser-harness.html"))
        .ok;
    } catch {}
    if (ready) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!ready) throw new Error("Test server not ready");
  // Every suite runs even after a failure, so that one CI run shows them all.
  const failed = [],
    unsteady = [];
  for (const name of [
    "browser-audit",
    "browser-english-audit",
    "interaction-browser",
    "project-interface-browser",
    "project-refinement-browser",
    "interface-polish-browser",
    "dialog-selection-browser",
    "settings-compact-browser",
    "workspace-followup-browser",
    "controls-finance-browser",
    "press-feedback-browser",
    "back-navigation-browser",
    "settings-data-browser",
    "finance-scroll-browser",
    "backup-race-browser",
    "backup-reminder-browser",
    "phone-layout-browser",
    "project-drag-browser",
    "pointer-drag-browser",
    "project-workflow-copy-browser",
    "project-workflow-preview-browser",
    "task-interaction-browser",
    "workflow-polish-browser",
    "color-latency-browser",
    "color-selection-focus-browser",
    "personal-project-rename-browser",
    "tutorial-browser",
    "restored-data-browser",
    "overdue-browser",
    "english-wording-browser",
    "unsaved-changes-browser",
    "regional-formats-browser",
    "currencies-browser",
    "window-forms-browser",
    "covers-browser",
    "file-window-browser",
    "entry-draft-browser",
    "assistant-proposal-browser",
    "assistant-files-browser",
    "device-comparison-browser",
    "own-backups-browser",
    "sync-removals-browser",
    "browser-file-transfer",
    "unknown-pointer-browser",
    "page-scroll-browser",
    "narrow-phone-browser",
    "readable-marks-browser",
    "typing-kept-browser",
    "schedule-editing-browser",
    "restore-guards-browser",
    "day-and-windows-browser",
    "life-fixes-browser",
    "search-drafts-browser",
    "browser-0.4",
    "browser-post-sync-food",
    "browser-sleep-food-ai",
    "browser-chat-refinement",
    "browser-settings-simplified",
    "browser-ui034",
    "browser-ui034-details",
    "browser-english",
    "browser-life-tracking",
    "browser-widget-journal",
    "browser-widgets",
    "browser-personal-day",
    "browser-import-review",
    "browser-health-refinement",
    "browser-keyboard-chat",
    "browser-layout-stress",
    "browser-assistant-direct-send",
    "browser-settings-review",
    "browser-tray-settings",
    "browser-ui032",
    "browser-ui033",
  ]) {
    const run = () =>
      new Promise((resolve) => {
        const child = spawn(
          process.execPath,
          [`tests/${name}.${existsSync(`tests/${name}.mjs`) ? "mjs" : "cjs"}`],
          {
            stdio: "inherit",
            env: {
              ...process.env,
              CHROME_PATH: process.env.CHROME_PATH || chromium.executablePath(),
            },
          },
        );
        child.on("exit", resolve);
      });
    // The GitHub server is slow at times and a page misses its moment. A real
    // fault fails twice; a suite that needed the second try is named below.
    let code = await run();
    if (code !== 0) {
      console.error(`${name} failed (${code}), second try`);
      code = await run();
      (code === 0 ? unsteady : failed).push(name);
    }
  }
  if (unsteady.length)
    console.log(`Passed on the second try: ${unsteady.join(", ")}`);
  if (failed.length) throw new Error(`Failed suites: ${failed.join(", ")}`);
} finally {
  server.kill();
}
