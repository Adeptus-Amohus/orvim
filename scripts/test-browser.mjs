import { spawn } from "node:child_process";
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
    "project-workflow-copy-browser",
    "project-workflow-preview-browser",
    "task-interaction-browser",
    "workflow-polish-browser",
    "color-latency-browser",
    "color-selection-focus-browser",
    "personal-project-rename-browser",
  ]) {
    const code = await new Promise((resolve) => {
      const child = spawn(
        process.execPath,
        [
          `tests/${name}.${name.startsWith("project-") || ["interface-polish-browser", "dialog-selection-browser", "settings-compact-browser", "workspace-followup-browser", "controls-finance-browser", "press-feedback-browser", "back-navigation-browser", "settings-data-browser", "finance-scroll-browser", "backup-race-browser", "backup-reminder-browser", "phone-layout-browser", "task-interaction-browser", "workflow-polish-browser", "color-latency-browser", "color-selection-focus-browser", "personal-project-rename-browser"].includes(name) ? "mjs" : "cjs"}`,
        ],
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
    if (code !== 0) throw new Error(`${name} failed (${code})`);
  }
} finally {
  server.kill();
}
