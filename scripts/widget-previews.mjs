// Pictures of the Android widgets for the launcher's list of widgets: without them
// all three look there like the same app icon. Sizes repeat the widget layouts in dp.
//
//   CHROME_PATH=... node scripts/widget-previews.mjs
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve(import.meta.dirname, ".."),
  resources = path.join(root, "src-tauri/gen/android/app/src/main/res"),
  data = (file, type) =>
    `data:${type};base64,${fs.readFileSync(path.join(root, file)).toString("base64")}`,
  fonts = [400, 600, 700]
    .flatMap((weight) =>
      ["cyrillic", "latin"].map(
        (script) =>
          `@font-face{font-family:Plex;font-weight:${weight};src:url(${data(
            `node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-${script}-${weight}-normal.woff2`,
            "font/woff2",
          )});unicode-range:${script === "latin" ? "U+0000-00FF,U+2013,U+25BE" : "U+0400-045F"}}`,
      ),
    )
    .join(""),
  icon = data(
    "src-tauri/gen/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png",
    "image/png",
  );

// The palette "Sun" of OrvimWidgetTheme.kt.
const themes = {
  light: {
    ink: "#171b20",
    muted: "#606a74",
    line: "#d7dde3",
    surface: "#ffffff",
    accent: "#d99c00",
    accentText: "#946000",
    soft: "#fff4d5",
    call: ["#1684b6", "#e9f5fb"],
    lunch: ["#177b51", "#e8f3ec"],
  },
  dark: {
    ink: "#f3f5f7",
    muted: "#acb7c1",
    line: "#363d44",
    surface: "#1c2025",
    accent: "#ffca4d",
    accentText: "#ffca4d",
    soft: "#3b3321",
    call: ["#82d5f2", "#223846"],
    lunch: ["#68c596", "#23372c"],
  },
};
const texts = {
  ru: {
    schedule: "Расписание",
    now: "Сейчас",
    date: "24 дек.",
    hours: ["10:00", "11:00", "12:00"],
    times: ["10:00–11:00", "12:00–13:00", "11:20"],
    call: "Созвон с командой",
    lunch: "Обед с другом",
    tasks: "Задачи без времени · 2",
    list: ["Купить подарки", "Оплатить интернет"],
    task: "+ Задача",
    thought: "+ Мысль",
    food: "Питание",
    calories: "1 330",
    unit: "ккал",
    left: "осталось 770",
    write: "Записать мысль",
  },
  en: {
    schedule: "Schedule",
    now: "Now",
    date: "Dec 24",
    hours: ["10 AM", "11 AM", "12 PM"],
    times: ["10–11 AM", "12–1 PM", "11:20 AM"],
    call: "Call with the team",
    lunch: "Lunch with a friend",
    tasks: "Tasks without time · 2",
    list: ["Buy gifts", "Pay the internet bill"],
    task: "+ Task",
    thought: "+ Thought",
    food: "Nutrition",
    calories: "1,330",
    unit: "calories",
    left: "770 left",
    write: "Write a thought",
  },
};

const box = (color) =>
  `<svg width="22" height="22" viewBox="0 0 48 48"><rect x="5" y="5" width="38" height="38" rx="9" fill="none" stroke="${color}" stroke-width="2.8"/></svg>`;
const card = (top, height, [accent, back], title, time, ink, muted) =>
  `<div class="card" style="top:${top}px;height:${height}px;background:linear-gradient(90deg,${accent} 4px,${back} 4px);color:${ink}">${box(muted)}<span>${title}<br>${time}</span></div>`;

const widgets = {
  day: {
    size: [280, 430],
    html: (t, c) => `<div class="day">
      <div class="head"><b>${t.schedule}</b><i class="pill">${t.now}</i><span>${t.date} ▾</span></div>
      <div class="hours">${t.hours.map((hour) => `<p>${hour}</p>`).join("")}
        ${card(0, 60, c.call, t.call, t.times[0], c.ink, c.muted)}
        ${card(120, 60, c.lunch, t.lunch, t.times[1], c.ink, c.muted)}
        <div class="now"><small>${t.times[2]}</small></div></div>
      <b class="tasks">${t.tasks}</b>
      ${t.list.map((name) => `<div class="task">${box(c.muted)}${name}</div>`).join("")}
      <div class="buttons"><i>${t.task}</i><i>${t.thought}</i></div></div>`,
  },
  food: {
    size: [176, 76],
    html: (t) => `<div class="food"><b>${t.food}</b>
      <div class="calories">${t.calories} <small>${t.unit}</small></div>
      <span>${t.left}</span><div class="bar"></div><i>+</i></div>`,
  },
  thought: {
    size: [184, 48],
    html: (t) => `<div class="thought"><img src="${icon}">${t.write}</div>`,
  },
};
const style = (c) => `${fonts}
  *{box-sizing:border-box;margin:0;font-style:normal}
  body{width:max-content;font:400 12px/1.25 Plex;color:${c.ink}}
  .day{width:280px;height:430px;padding:14px;border-radius:24px;background:${c.surface}}
  .head{display:flex;height:44px;align-items:center;color:${c.muted}}
  .head b{flex:1;font-size:14px;color:${c.ink}}
  i{background:${c.soft};color:${c.accentText};border-radius:22px;text-align:center}
  .pill{padding:0 12px;line-height:30px}.head span{padding-left:12px}
  .hours{position:relative;margin:8px 0}
  .hours p{height:60px;font-size:11px;color:${c.muted};background:linear-gradient(${c.line},${c.line}) 43px 0/100% 1px no-repeat}
  .card{position:absolute;left:43px;right:0;border-radius:15px;display:flex;align-items:center;gap:8px;padding-left:8px}
  .now{position:absolute;left:42px;right:0;top:80px;border-top:2px solid ${c.accent};text-align:right;color:${c.accentText};padding-right:8px}
  .now small{font-size:11px}
  .tasks{display:block;font-size:13px;line-height:24px;padding-top:2px}
  .task{height:42px;display:flex;align-items:center;gap:21px}
  .buttons{display:flex;gap:8px;margin-top:8px}.buttons i{flex:1;font-size:13px;line-height:44px}
  .food{position:relative;width:176px;height:76px;padding:7px 8px 0 14px;border-radius:24px;background:${c.surface}}
  .food b{display:block;line-height:14px}.food span{display:block;font-size:10px;line-height:14px;color:${c.muted}}
  .calories{width:max-content;height:24px;font-size:24px;line-height:24px}.calories small{font-size:11px;line-height:1;color:${c.muted}}
  .bar{height:3px;margin:3px 6px 0 0;border-radius:2px;background:linear-gradient(90deg,${c.accent} 63%,${c.line} 63%)}
  .food i{position:absolute;right:8px;top:12px;width:44px;height:44px;font-size:28px;line-height:42px}
  .thought{width:184px;height:48px;display:flex;align-items:center;gap:6px;padding-left:9px;border-radius:24px;border:1px solid ${c.accent};background:${c.soft};font-size:13px}
  .thought img{width:28px}`;

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  channel: process.env.CHROME_PATH ? undefined : "chrome",
});
const page = await browser.newPage({ deviceScaleFactor: 2 });
for (const [language, t] of Object.entries(texts))
  for (const [theme, c] of Object.entries(themes)) {
    const folder = path.join(
      resources,
      `drawable${language === "en" ? "-en" : ""}${theme === "dark" ? "-night" : ""}-nodpi`,
    );
    fs.mkdirSync(folder, { recursive: true });
    for (const [name, { size, html }] of Object.entries(widgets)) {
      await page.setViewportSize({ width: size[0], height: size[1] });
      await page.setContent(`<style>${style(c)}</style>${html(t, c)}`);
      await page.evaluate(() => document.fonts.ready);
      // As in the widget: a long line grows smaller until it clears the button.
      await page.evaluate(() => {
        const line = document.querySelector(".calories");
        for (let size = 24; line && line.scrollWidth > 106 && size > 16;)
          line.style.fontSize = --size + "px";
      });
      await page.screenshot({
        path: path.join(folder, `widget_preview_${name}.png`),
        omitBackground: true,
      });
    }
  }
await browser.close();
