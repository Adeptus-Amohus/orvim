import { chromium } from "playwright";
import assert from "node:assert/strict";
const out =
    (process.env.ORVIM_QA_ROOT || (await import("node:os")).tmpdir()) +
    "/workflow-polish-qa",
  b = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
  }),
  p = await b.newPage({ viewport: { width: 1280, height: 950 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.locator("[data-page=projects]:visible").first().click();
  await p.locator("#project-workflow-open").click();
  await p
    .locator(".workflow-group")
    .first()
    .getByRole("button", { name: "+ Добавить", exact: true })
    .click();
  await p
    .locator(".workflow-group")
    .first()
    .locator(".workflow-row input")
    .nth(6)
    .fill("Новый этап");
  await p
    .locator("#project-workflow-dialog")
    .getByRole("button", { name: "Сохранить", exact: true })
    .click();
  assert.equal(
    await p.locator("#project-workflow-dialog").isVisible(),
    false,
    "Adding unused stage saves once without mapping",
  );
  await p.locator("#project-workflow-open").click();
  const sel = p.locator(".workflow-copy select");
  await sel.selectOption(
    await sel.locator("option").nth(1).getAttribute("value"),
    { force: true },
  );
  assert.ok(
    await p
      .getByText("Куда перенести существующие задачи?", { exact: true })
      .count(),
  );
  assert.ok(await p.locator(".workflow-map-current").count());
  assert.ok(await p.locator(".workflow-map-target").count());
  await p.screenshot({ path: out + "/mapping-desktop.png" });
  // The chosen stages are not saved yet: leaving the window asks first.
  await p.locator("#project-workflow-dialog .close").click();
  await p.locator("#unsaved-changes .button-danger").click();
  assert.equal(await p.locator("#project-workflow-dialog").isVisible(), false);
  for (const width of [360, 432, 1280]) {
    await p.setViewportSize({ width, height: 950 });
    for (const v of ["board", "list"]) {
      await p.locator("[data-project-view=" + v + "]").click();
      const boxes = await p
        .locator(".project-priority-control .project-property-tag:visible")
        .evaluateAll((es) =>
          es.map((e) => {
            const r = e.getBoundingClientRect();
            return [r.width, r.height, getComputedStyle(e).padding];
          }),
        );
      assert.ok(boxes.length);
      for (const [w, h, padding] of boxes) {
        assert.equal(w, h, `True circle ${width}/${v}`);
        assert.equal(padding, "0px");
      }
      await p.screenshot({ path: out + `/${v}-${width}.png` });
    }
    if (width < 721) {
      assert.equal(await p.locator(".project-mobile-sort").isVisible(), true);
      await p
        .locator("#project-mobile-sort")
        .selectOption("title", { force: true });
      let titles = await p
        .locator(".project-column[data-stage=pending] .project-item-name")
        .allTextContents();
      assert.deepEqual(
        titles,
        [...titles].sort((a, b) =>
          a.toLocaleLowerCase().localeCompare(b.toLocaleLowerCase()),
        ),
      );
      await p.locator(".project-sort-direction").click();
      titles = await p
        .locator(".project-column[data-stage=pending] .project-item-name")
        .allTextContents();
      assert.deepEqual(
        titles,
        [...titles].sort((a, b) =>
          b.toLocaleLowerCase().localeCompare(a.toLocaleLowerCase()),
        ),
      );
      for (const key of ["date", "status", "priority", "manual"])
        await p
          .locator("#project-mobile-sort")
          .selectOption(key, { force: true });
      await p.screenshot({ path: out + `/sort-${width}.png` });
    }
    const glyph = await p.locator(".project-next-text").evaluate((e) => {
      const range = new Range();
      range.setStart(e.firstChild, 0);
      range.setEnd(e.firstChild, 1);
      const c = range.getBoundingClientRect(),
        r = e.getBoundingClientRect();
      return {
        left: c.left - r.left,
        top: c.top - r.top,
        bottom: r.bottom - c.bottom,
      };
    });
    assert.ok(
      glyph.left >= 2 && glyph.top >= 0 && glyph.bottom >= 0,
      JSON.stringify(glyph),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS add-stage single save, clear mapping, circle geometry board/table 360/432/1280, mobile sorting and reverse, first-letter bounds",
  );
} finally {
  await b.close();
}
