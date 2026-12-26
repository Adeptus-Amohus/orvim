const assert = require("node:assert/strict");
const { JSDOM, VirtualConsole } = require("jsdom");
const source = require("./fixture.cjs")().replace(
  "    })();",
  "window.__approved={snapshotData,showPage,openEvent,validateBackup};    })();",
);
const errors = [];
const console = new VirtualConsole();
console.on("jsdomError", (error) => {
  if (!error.message.includes("CSS")) errors.push(error.message);
});
const dom = new JSDOM(source, {
  runScripts: "dangerously",
  pretendToBeVisual: true,
  virtualConsole: console,
  beforeParse(w) {
    w.matchMedia = () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    });
    w.confirm = () => true;
    w.HTMLCanvasElement.prototype.getContext = () =>
      new Proxy(
        {},
        {
          get: (_, key) =>
            key.startsWith("create") ? () => ({ addColorStop() {} }) : () => {},
        },
      );
  },
});
const w = dom.window,
  $ = (selector) => w.document.querySelector(selector);
const wait = () => new Promise((resolve) => setTimeout(resolve, 80));
(async () => {
  try {
    await wait();
    assert.deepEqual(errors, []);
    const data = w.__approved.snapshotData();
    const date = data.selectedDate;
    const entry = {
      id: 987654,
      title: "Completion regression",
      context: "Личное",
      date,
      start: "12:00",
      end: "13:00",
      done: false,
    };
    data.events.push(entry);
    w.__approved.showPage("home");
    const completion = () => $("[data-event-id='987654'] > .event-completion");
    assert.ok(completion());
    completion().click();
    assert.equal(entry.done, true);
    assert.equal($("#event-dialog").hidden, true);
    completion().click();
    assert.equal(entry.done, false);
    const midnight = {
      ...entry,
      id: 987656,
      title: "Midnight edit",
      start: "23:00",
      end: "24:00",
    };
    data.events.push(midnight);
    const submitEvent = () =>
      $("#event-form").dispatchEvent(
        new w.Event("submit", { bubbles: true, cancelable: true }),
      );
    w.__approved.openEvent(midnight);
    assert.equal($("#event-end").value, "00:00");
    $("#event-name").value = "Midnight edited";
    submitEvent();
    assert.equal($("#event-dialog").hidden, true);
    assert.equal(midnight.end, "24:00");
    assert.equal(midnight.duration, 60);
    w.__approved.openEvent(midnight);
    $("#event-end").value = "23:45";
    submitEvent();
    assert.equal(midnight.end, "23:45");
    assert.equal(midnight.duration, 45);
    w.__approved.openEvent(null);
    $("#event-name").value = "Midnight created";
    $("#event-start").value = "23:00";
    $("#event-end").value = "00:00";
    submitEvent();
    const createdMidnight = data.events.find(
      (row) => row.title === "Midnight created",
    );
    assert.equal(createdMidnight?.end, "24:00");
    assert.equal(createdMidnight?.start, "23:00");
    const backup = {
      format: "life-os-backup",
      schemaVersion: 1,
      data: JSON.parse(JSON.stringify(w.__approved.snapshotData())),
      covers: [],
    };
    assert.doesNotThrow(() => w.__approved.validateBackup(backup));
    const badBackup = JSON.parse(JSON.stringify(backup));
    badBackup.data.events[0].end = "24:01";
    assert.throws(() => w.__approved.validateBackup(badBackup));
    data.uiPreferences.financeAccounts = [
      {
        key: "cash-qa",
        name: "Наличные QA",
        currency: "KZT",
        from: date,
        opening: 0,
      },
    ];
    data.financeCurrency = "KZT";
    data.financeLogs.push({
      id: 987655,
      date,
      type: "income",
      amount: 10000,
      currency: "KZT",
      category: "Доход",
      note: "Initial",
      accountKey: "cash-qa",
      postedAt: 1,
    });
    $("#finance-add").click();
    const account = $("#finance-account");
    account.value = "cash-qa";
    account.dispatchEvent(new w.Event("change", { bubbles: true }));
    const amount = $("#finance-amount");
    amount.value = "125,50";
    amount.dispatchEvent(new w.Event("input", { bubbles: true }));
    const before = amount.value;
    amount.value = "abc";
    amount.dispatchEvent(new w.Event("input", { bubbles: true }));
    assert.equal(amount.value, before);
    $("#finance-note").value = "Approved expense";
    $("#finance-dialog-form").dispatchEvent(
      new w.Event("submit", { bubbles: true, cancelable: true }),
    );
    const saved = data.financeLogs.find(
      (row) => row.note === "Approved expense",
    );
    assert.ok(saved);
    assert.equal(saved.amount, 125.5);
    assert.equal(saved.accountKey, "cash-qa");
    assert.ok(
      $(".finance-journal-history").textContent.includes("Наличные QA"),
    );
    assert.deepEqual(errors, []);
    process.stdout.write(
      "Schedule completion toggles without editor; midnight can be created and reopened without losing 24:00; real finance form preserves account, rejects letters and saves a decimal-comma amount.\n",
    );
  } finally {
    w.close();
  }
})().catch((error) => {
  process.stderr.write(error.stack + "\n");
  process.exitCode = 1;
});
