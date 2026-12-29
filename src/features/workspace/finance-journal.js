import { parseAmount, plainAmount } from "./amount.js";
import { accountBalances } from "./experience-model.js";
import { inFinancePeriod } from "./finance-period.js";
import { moneyText } from "./formatters.js";
import { searchable } from "./search-highlight.js";

export function installFinanceJournal(ctx, api) {
  const { $, make, action, listen, extraState: state } = ctx;
  const t = (ru, en) => {
    // The first English word stays: opening a window must not reword the rest.
    ctx.translations[ru] ??= en;
    return ctx.translate(ru, en);
  };
  // Empty states and payment hints appear on demand; register them up front
  // so switching the language never leaves one of them untranslated.
  Object.assign(ctx.translations, {
    "Здесь появятся ваши расходы и доходы.":
      "Your expenses and income will appear here.",
    "Операций пока нет": "No transactions yet",
    "Нажмите «Доход», чтобы внести деньги на счёт, или «Расход», чтобы записать покупку.":
      "Tap Income to add money to an account, or Expense to record a purchase.",
    "Ничего не найдено": "Nothing found",
    "Измените название или сбросьте фильтр категорий.":
      "Change the name or clear the category filter.",
    "Сегодня операций нет": "No transactions today",
    "За последние 7 дней операций нет": "No transactions in the last 7 days",
    "В этом месяце операций нет": "No transactions this month",
    "За выбранные даты операций нет": "No transactions for these dates",
    "Более ранние записи — в другом периоде.":
      "Earlier entries are in another period.",
    "Нажмите на счёт, с которого уйдут деньги":
      "Tap the account the money comes from",
    "Нажмите на счёт, на который придут деньги":
      "Tap the account the money goes to",
    "Счетов пока нет. Добавьте первый — например «Наличные» или «Карта».":
      "No accounts yet. Add the first one, for example Cash or Card.",
    "На счёте не хватает денег. Сначала внесите доход.":
      "There is not enough money in this account. Record income first.",
  });
  const panel = $(".finance-panel");
  const journal = make("div", "finance-journal");
  const advanced = make("details", "finance-advanced");
  advanced.append(
    make("summary", "", t("Графики и настройки", "Charts and settings")),
  );
  const head = panel.querySelector(".life-panel-head");
  advanced.append(head.querySelector(".finance-period"));
  for (const node of [...panel.children])
    if (node !== head) advanced.append(node);
  advanced.hidden = true;
  panel.append(journal, advanced);
  let accountsOpen = false,
    period = "week",
    category = "",
    query = "",
    customFrom = ctx.todayKey,
    customUntil = ctx.todayKey;
  const money = (value, currency = state.financeCurrency) =>
    moneyText(value, currency, ctx.displayLocale());
  const today = () => {
    const now = new Date();
    return [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, "0"),
      String(now.getDate()).padStart(2, "0"),
    ].join("-");
  };
  function range() {
    const end = today(),
      start = new Date(end + "T12:00:00");
    if (period === "week") start.setDate(start.getDate() - 6);
    if (period === "month") start.setDate(1);
    if (period === "custom")
      return customFrom && customUntil && customFrom <= customUntil
        ? { from: customFrom, until: customUntil }
        : { from: "9999-12-31", until: "0000-01-01" };
    return {
      from: [
        start.getFullYear(),
        String(start.getMonth() + 1).padStart(2, "0"),
        String(start.getDate()).padStart(2, "0"),
      ].join("-"),
      // Payments planned for the rest of the month belong to it as well.
      until: period === "month" ? end.slice(0, 8) + "31" : end,
    };
  }
  function matches(row) {
    const selected = api.selectedAccount();
    const bounds = range();
    return (
      row.currency === state.financeCurrency &&
      (!selected ||
        row.accountKey === selected ||
        row.toAccountKey === selected) &&
      (!category || row.category === category) &&
      (!query ||
        searchable(
          [
            row.category,
            row.note,
            api.accounts().find((a) => a.key === row.accountKey)?.name,
          ].join(" "),
        ).includes(searchable(query))) &&
      // A search looks through every entry; only dates set by hand limit it.
      ((Boolean(query) && period !== "custom") ||
        inFinancePeriod(bounds, row.date))
    );
  }
  const totals = make("p", "finance-journal-totals");
  const history = make("div", "finance-journal-history");
  history.tabIndex = 0;
  history.setAttribute("role", "region");
  history.setAttribute("aria-label", t("Операции", "Transactions"));
  let historyLimit = 200,
    matchedCount = 0;
  listen(history, "scroll", () => {
    if (
      historyLimit < matchedCount &&
      history.scrollTop + history.clientHeight >= history.scrollHeight - 80
    ) {
      historyLimit += 200;
      renderHistory();
    }
  });
  const hasTransactions = () =>
    state.financeLogs.some(
      (row) =>
        row.currency === state.financeCurrency &&
        (!api.selectedAccount() ||
          row.accountKey === api.selectedAccount() ||
          row.toAccountKey === api.selectedAccount()),
    );
  function emptyHistory() {
    const [title, note] = !api.accounts().length
      ? ["Здесь появятся ваши расходы и доходы.", ""]
      : !hasTransactions()
        ? [
            "Операций пока нет",
            "Нажмите «Доход», чтобы внести деньги на счёт, или «Расход», чтобы записать покупку.",
          ]
        : query || category
          ? [
              "Ничего не найдено",
              "Измените название или сбросьте фильтр категорий.",
            ]
          : [
              {
                today: "Сегодня операций нет",
                week: "За последние 7 дней операций нет",
                month: "В этом месяце операций нет",
                custom: "За выбранные даты операций нет",
              }[period],
              period === "custom"
                ? ""
                : "Более ранние записи — в другом периоде.",
            ];
    const block = make("div", "finance-journal-empty");
    block.append(make("p", "", title));
    if (note) block.append(make("small", "aux-note", note));
    return block;
  }
  function renderHistory() {
    const rows = state.financeLogs
      .filter(matches)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    matchedCount = rows.length;
    const sum = (type) =>
      rows
        .filter((row) => row.type === type && !row.openingCredit)
        .reduce((n, row) => n + Math.round(row.amount * 100), 0) / 100;
    totals.textContent =
      t("Расходы ", "Expenses ") +
      money(sum("expense")) +
      " · " +
      t("Доходы ", "Income ") +
      money(sum("income"));
    history.replaceChildren();
    let date = "";
    for (const row of rows.slice(0, historyLimit)) {
      if (date !== row.date) {
        date = row.date;
        history.append(
          make(
            "h4",
            "finance-journal-day",
            date === today() ? t("Сегодня", "Today") : ctx.datedLabel(date),
          ),
        );
      }
      const item = action(
        "",
        (event) => ctx.openFinance(row, event.currentTarget),
        "finance-journal-entry",
      );
      item.dataset.financeId = String(row.id);
      item.style.setProperty(
        "--category-color",
        state.financeCategories.find((item) => item.name === row.category)
          ?.color || "var(--lo-accent)",
      );
      const body = make("span", "finance-journal-copy");
      body.append(make("strong", "", row.note || row.category));
      const source =
        api.accounts().find((account) => account.key === row.accountKey)
          ?.name || t("История · вне счетов", "History · outside accounts");
      const target = api
        .accounts()
        .find((account) => account.key === row.toAccountKey)?.name;
      body.append(
        make(
          "small",
          "finance-source-badge",
          source + (target ? " → " + target : "") + " · " + row.category,
        ),
      );
      const amount = make(
        "span",
        "finance-journal-amount",
        (row.type === "expense" ? "−" : row.type === "income" ? "+" : "↔ ") +
          money(row.amount),
      );
      amount.dataset.type = row.type;
      item.append(make("span", "finance-journal-dot"), body, amount);
      history.append(item);
    }
    if (!rows.length) history.append(emptyHistory());
    history.dataset.empty = rows.length
      ? "false"
      : hasTransactions()
        ? "period"
        : "all";
    if (rows.length > historyLimit)
      history.append(
        action(
          t("Показать ещё", "Show more"),
          () => {
            historyLimit += 200;
            renderHistory();
          },
          "button finance-history-more",
        ),
      );
  }
  function openNew(type) {
    ctx.openFinance(
      {
        type,
        date: today(),
        currency: state.financeCurrency,
        accountKey: api.selectedAccount(),
        category: ctx.financeCategoryNames(type).includes(category)
          ? category
          : type === "income"
            ? "Зарплата"
            : "Еда",
      },
      null,
      true,
    );
  }
  function render() {
    // A renamed or deleted category must not stay as an invisible filter.
    if (category && !ctx.financeCategoryNames().includes(category))
      category = "";
    advanced.querySelector("summary").textContent = t(
      "Графики и настройки",
      "Charts and settings",
    );
    journal.replaceChildren();
    const allBalances = accountBalances(
      api.accounts(),
      state.financeLogs,
      null,
      today(),
    );
    const balances = allBalances;
    const hero = make("section", "finance-journal-hero");
    hero.append(
      make("small", "aux-note", t("Всего на счетах", "Total balance")),
      make(
        "strong",
        "finance-journal-balance",
        money(
          balances
            .filter((a) => a.currency === state.financeCurrency)
            .reduce((n, a) => n + Math.round(a.balance * 100), 0) / 100,
        ),
      ),
    );
    // Accounts are looked at now and then, so they wait behind one button. It
    // carries the name of the account the entries are limited to.
    const chosenAccount = balances.find(
      (account) => account.key === api.selectedAccount(),
    );
    const accountsPanel = make("section", "finance-accounts-panel");
    accountsPanel.id = "finance-accounts-panel";
    accountsPanel.setAttribute("aria-label", t("Счета", "Accounts"));
    const toggle = action(
      "",
      () => {
        accountsOpen = !accountsOpen;
        showAccounts();
      },
      "button finance-accounts-toggle",
    );
    const toggleIcon = make("i");
    toggleIcon.dataset.lucide = "chevron-down";
    toggleIcon.setAttribute("aria-hidden", "true");
    const toggleLabel = make(
      "span",
      "",
      chosenAccount?.name || t("Счета", "Accounts"),
    );
    if (chosenAccount) toggleLabel.dataset.userContent = "";
    toggle.append(toggleLabel, toggleIcon);
    toggle.dataset.chosen = String(Boolean(chosenAccount));
    toggle.setAttribute("aria-controls", accountsPanel.id);
    toggle.hidden = !balances.length;
    const showAccounts = () => {
      toggle.setAttribute("aria-expanded", String(accountsOpen));
      accountsPanel.hidden = !accountsOpen;
    };
    showAccounts();
    const currency = make("select", "finance-journal-currency");
    currency.setAttribute("aria-label", t("Валюта", "Currency"));
    for (const source of $("#finance-currency").options)
      currency.append(source.cloneNode(true));
    currency.value = state.financeCurrency;
    listen(currency, "change", () => {
      const source = $("#finance-currency");
      source.value = currency.value;
      source.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const currencyControl = make("div", "finance-currency-control");
    currencyControl.append(currency);
    const balanceHeading = make("div", "finance-balance-heading");
    balanceHeading.append(hero.firstElementChild, currencyControl);
    hero.prepend(balanceHeading);
    hero.append(toggle);
    journal.append(hero);
    if (balances.length) journal.append(accountsPanel);
    const currencies = [...new Set(allBalances.map((a) => a.currency))];
    if (currencies.length > 1) {
      const others = make("p", "aux-note finance-other-currencies");
      const overview = make("section", "finance-currency-overview");
      overview.setAttribute(
        "aria-label",
        t("Итоги по валютам", "Totals by currency"),
      );
      for (const code of currencies) {
        const total =
          allBalances
            .filter((a) => a.currency === code)
            .reduce((sum, a) => sum + Math.round(a.balance * 100), 0) / 100;
        const control = action(
          "",
          () => {
            const select = $("#finance-currency");
            select.value = code;
            select.dispatchEvent(new Event("change", { bubbles: true }));
          },
          "finance-currency-total",
        );
        control.dataset.currency = code;
        control.setAttribute(
          "aria-pressed",
          String(code === state.financeCurrency),
        );
        control.append(
          make("small", "", code),
          make("strong", "", money(total, code)),
        );
        overview.append(control);
        if (code !== state.financeCurrency)
          others.append(make("span", "", money(total, code)));
      }
      hero.append(others);
      accountsPanel.append(
        overview,
        make(
          "p",
          "aux-note",
          t(
            "Валюты показаны отдельно, без пересчёта по курсу.",
            "Currencies are shown separately, without exchange-rate conversion.",
          ),
        ),
      );
    }
    const accounts = make("div", "finance-journal-accounts");
    for (const account of balances) {
      const control = action(
        "",
        () => {
          api.selectAccount(
            api.selectedAccount() === account.key ? "" : account.key,
          );
        },
        "finance-account-card",
      );
      control.setAttribute(
        "aria-pressed",
        String(api.selectedAccount() === account.key),
      );
      control.append(
        make("small", "", account.name),
        make("strong", "", money(account.balance, account.currency)),
      );
      accounts.append(control);
    }
    accountsPanel.append(
      accounts,
      action(
        t("Добавить или изменить счета", "Add or edit accounts"),
        (event) => api.manageAccounts(event.currentTarget),
        "button finance-manage-accounts",
      ),
    );
    if (!balances.length) {
      const start = make("section", "finance-journal-start");
      start.append(
        make(
          "p",
          "",
          t(
            "Начните со счёта: это место, где лежат деньги, — «Наличные», «Карта». Затем внесите доход, и остаток будет считаться сам.",
            "Start with an account: the place your money is kept, such as Cash or Card. Then record income and the balance is counted for you.",
          ),
        ),
        action(
          t("+ Добавить счёт", "+ Add account"),
          (event) => api.manageAccounts(event.currentTarget),
          "button finance-manage-accounts finance-journal-start-add",
        ),
      );
      journal.append(start);
    }
    const actions = make("div", "finance-journal-actions");
    actions.append(
      action(
        t("Расход", "Expense"),
        () => openNew("expense"),
        "button button-primary",
      ),
      action(t("Доход", "Income"), () => openNew("income"), "button"),
    );
    journal.append(actions, api.templates);
    const recent = new Map();
    for (const row of [...state.financeLogs]
      .filter(
        (row) =>
          row.type === "expense" &&
          row.currency === state.financeCurrency &&
          !row.legacyFinance,
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)) {
      const key = [row.note, row.category, row.accountKey].join("|");
      if (!recent.has(key)) recent.set(key, row);
    }
    if (recent.size) {
      journal.append(
        make("h3", "", t("Повторить покупку", "Repeat a purchase")),
      );
      const repeats = make("div", "finance-journal-repeats");
      for (const row of [...recent.values()].slice(0, 3)) {
        const control = action(
          "",
          (event) =>
            ctx.openFinance(
              { ...row, date: today() },
              event.currentTarget,
              true,
            ),
          "finance-journal-repeat",
        );
        control.style.setProperty(
          "--category-color",
          state.financeCategories.find((item) => item.name === row.category)
            ?.color || "var(--lo-accent)",
        );
        control.append(
          make("strong", "", row.note || row.category),
          make("small", "finance-repeat-amount", money(row.amount)),
          make(
            "small",
            "aux-note",
            api.accounts().find((a) => a.key === row.accountKey)?.name || "",
          ),
        );
        repeats.append(control);
      }
      journal.append(repeats);
    }
    journal.append(make("h3", "", t("Операции", "Transactions")));
    const search = make("input");
    search.className = "finance-transaction-search";
    search.type = "search";
    search.placeholder = t("Название или категория", "Name or category");
    search.setAttribute("aria-label", search.placeholder);
    search.value = query;
    listen(search, "input", () => {
      query = search.value.trim();
      historyLimit = 200;
      history.scrollTop = 0;
      renderHistory();
    });
    const searchBar = make("div", "finance-search-bar"),
      filterMenu = make("details", "finance-category-filter");
    const filterSummary = make("summary", "button icon-button");
    filterSummary.setAttribute(
      "aria-label",
      t("Фильтр категорий", "Category filter"),
    );
    const filterIcon = make("i");
    filterIcon.dataset.lucide = "sliders-horizontal";
    filterIcon.setAttribute("aria-hidden", "true");
    filterSummary.append(filterIcon);
    const select = make("select");
    select.id = "finance-journal-category";
    select.setAttribute("aria-label", t("Категория", "Category"));
    for (const value of ["", ...ctx.financeCategoryNames()]) {
      const option = make(
        "option",
        "",
        value || t("Все категории", "All categories"),
      );
      option.value = value;
      select.append(option);
    }
    select.value = category;
    filterSummary.dataset.active = String(Boolean(category));
    listen(select, "change", () => {
      category = select.value;
      historyLimit = 200;
      history.scrollTop = 0;
      filterSummary.dataset.active = String(Boolean(category));
      filterMenu.open = false;
      filterSummary.focus();
      renderHistory();
    });
    listen(filterMenu, "keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      filterMenu.open = false;
      filterSummary.focus();
    });
    const filterBody = make("div", "finance-category-filter-body");
    filterBody.append(select);
    filterMenu.append(filterSummary, filterBody);
    searchBar.append(search, filterMenu);
    journal.append(searchBar);
    const periods = make("div", "segments");
    for (const [key, ru, en] of [
      ["today", "Сегодня", "Today"],
      ["week", "Неделя", "Week"],
      ["month", "Месяц", "Month"],
      ["custom", "Другой период", "Other period"],
    ]) {
      const control = action(
        t(ru, en),
        () => {
          period = key;
          render();
        },
        "text-button",
      );
      control.setAttribute("aria-pressed", String(period === key));
      periods.append(control);
    }
    journal.append(periods);
    if (period === "custom") {
      const customRange = make("div", "finance-journal-custom-range"),
        error = make("p", "error");
      const from = make("input"),
        until = make("input");
      from.type = until.type = "date";
      from.id = "finance-journal-from";
      until.id = "finance-journal-until";
      from.value = customFrom;
      until.value = customUntil;
      for (const [input, ru, en] of [
        [from, "С даты", "From"],
        [until, "По дату", "Until"],
      ]) {
        const label = make("label", "field", t(ru, en));
        label.append(input);
        customRange.append(label);
      }
      function updateRange() {
        customFrom = from.value;
        customUntil = until.value;
        error.hidden = Boolean(
          customFrom && customUntil && customFrom <= customUntil,
        );
        error.textContent = t(
          "Укажите корректный период",
          "Choose a valid date range",
        );
        renderHistory();
      }
      listen(from, "change", updateRange);
      listen(until, "change", updateRange);
      error.hidden = Boolean(
        customFrom && customUntil && customFrom <= customUntil,
      );
      error.textContent = t(
        "Укажите корректный период",
        "Choose a valid date range",
      );
      journal.append(customRange, error);
    }
    journal.append(totals, history);
    ctx.services.refreshIcons(journal);
    renderHistory();
  }
  const input = $("#finance-amount");
  input.type = "text";
  input.inputMode = "decimal";
  input.removeAttribute("step");
  input.maxLength = 24;
  let previous = "";
  let editing = null;
  // Sums are typed with spaces, dots or commas; amount.js reads the result.
  const valid = (value) => /^[\d\s.,'’]*$/u.test(value);
  const english = () => ctx.effectiveLanguage() === "en";
  listen(input, "beforeinput", (event) => {
    if (
      event.data &&
      event.inputType.startsWith("insert") &&
      !valid(
        input.value.slice(0, input.selectionStart) +
          event.data +
          input.value.slice(input.selectionEnd),
      )
    )
      event.preventDefault();
  });
  listen(input, "input", () => {
    if (!valid(input.value)) input.value = previous;
    else previous = input.value;
    renderPayment();
  });
  listen(input, "focus", () => {
    previous = input.value;
  });
  listen(input, "paste", (event) => {
    const text = event.clipboardData?.getData("text") || "";
    if (!text.trim()) return;
    event.preventDefault();
    const amount = parseAmount(text, english());
    if (amount === null) {
      api.showError(amountProblem(text.trim().slice(0, 40)));
      return;
    }
    input.value = plainAmount(amount, english());
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  listen(input, "change", () => {
    if (!input.value.trim()) return;
    const amount = parseAmount(input.value, english());
    if (amount === null) api.showError(amountProblem(input.value.trim()));
    // Show the sum as it will be saved.
    else previous = input.value = plainAmount(amount, english());
  });
  const amountProblem = (text) =>
    ctx.translate(
      `Непонятная сумма «${text}». Напишите, например, 1500 или 1500,50.`,
      `Unclear amount “${text}”. Write, for example, 1500 or 1500.50.`,
    );
  const payment = make("div", "finance-payment");
  input.closest("label").after(payment);
  const effect = make("p", "finance-payment-effect");
  payment.after(effect);
  $(".finance-money-group").prepend(input.closest("label"), payment, effect);
  function renderPayment() {
    payment.replaceChildren();
    const select = $("#finance-account"),
      type = $("#finance-type").value;
    payment.hidden = type === "transfer";
    select.closest("label").hidden = type !== "transfer";
    payment.append(
      make(
        "strong",
        "",
        type === "income"
          ? t("Куда зачислить", "Credit to")
          : t("Откуда списать", "Pay from"),
      ),
    );
    const chosen = api.accounts().some((a) => a.key === select.value);
    payment.dataset.chosen = String(chosen);
    if (api.accounts().length && (!chosen || api.accounts().length > 1))
      payment.append(
        make(
          "small",
          "finance-payment-hint",
          type === "income"
            ? "Нажмите на счёт, на который придут деньги"
            : "Нажмите на счёт, с которого уйдут деньги",
        ),
      );
    const options = make("div", "finance-payment-options");
    const balances = accountBalances(
      api.accounts(),
      state.financeLogs,
      null,
      $("#finance-date").value || today(),
    );
    for (const account of api.accounts()) {
      const control = action(
        "",
        () => {
          select.value = account.key;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          renderPayment();
        },
        "finance-payment-option",
      );
      control.setAttribute(
        "aria-pressed",
        String(select.value === account.key),
      );
      const mark = make("span", "finance-payment-mark");
      mark.setAttribute("aria-hidden", "true");
      control.append(
        make("strong", "", account.name),
        make(
          "small",
          "aux-note",
          money(
            balances.find((row) => row.key === account.key)?.balance || 0,
            account.currency,
          ),
        ),
        mark,
      );
      options.append(control);
    }
    if (!api.accounts().length)
      options.append(
        make(
          "p",
          "aux-note",
          "Счетов пока нет. Добавьте первый — например «Наличные» или «Карта».",
        ),
        action(
          t("+ Добавить счёт", "+ Add account"),
          (event) => api.manageAccounts(event.currentTarget, true),
          "button finance-payment-add",
        ),
      );
    payment.append(options);
    const account = api.accounts().find((a) => a.key === select.value);
    // The chosen account sets the currency; only a transfer picks it by hand.
    $("#finance-entry-currency").closest("label").hidden =
      type !== "transfer" || Boolean(account);
    const amount = parseAmount(input.value, english()) ?? 0;
    let remaining =
      balances.find((row) => row.key === account?.key)?.balance || 0;
    // The old version of the entry is part of the balance only from its date.
    const counted =
      editing &&
      !editing.legacyFinance &&
      editing.date <= ($("#finance-date").value || today());
    if (counted && account && editing.accountKey === account.key)
      remaining += editing.type === "income" ? -editing.amount : editing.amount;
    if (
      counted &&
      account &&
      editing.toAccountKey === account.key &&
      editing.type === "transfer"
    )
      remaining -= editing.amount;
    if (Number.isFinite(amount))
      remaining += type === "income" ? amount : -amount;
    // Fractions of money add up with a tiny error, and -0 is not a shortage.
    remaining = Math.round(remaining * 100) / 100 || 0;
    // Before the first day of the account: the first day moves back instead.
    const earlier =
      account && ($("#finance-date").value || today()) < account.from;
    const short =
      Boolean(account) &&
      !earlier &&
      type === "expense" &&
      amount > 0 &&
      remaining < 0;
    effect.dataset.short = String(short);
    effect.hidden = !account;
    effect.textContent = earlier
      ? t(
          "Операция раньше начала учёта. Счёт начнётся с её даты, а сегодняшний остаток не изменится.",
          "This is before the account starts. It will start on this date, and the balance of today will stay the same.",
        )
      : account
        ? (type === "income"
            ? t("Зачисление на ", "Credit to ")
            : t("Списание со счёта ", "Pay from ")) +
          account.name +
          " · " +
          money(Number.isFinite(amount) ? amount : 0, account.currency) +
          " · " +
          t("Остаток после: ", "Balance after: ") +
          money(remaining, account.currency) +
          (short
            ? ". " +
              ctx.translate(
                "На счёте не хватает денег. Сначала внесите доход.",
                "There is not enough money in this account. Record income first.",
              )
            : "")
        : "";
  }
  listen($("#finance-date"), "change", renderPayment);
  return {
    render,
    renderPayment,
    /** The typed sum, or null after telling the user what is wrong with it. */
    readAmount() {
      const amount = parseAmount(input.value, english());
      if (amount !== null && amount > 0 && amount <= 1e12) return amount;
      api.showError(
        amount === null
          ? amountProblem(input.value.trim())
          : amount
            ? ctx.translate(
                "Сумма слишком большая: можно до 1 000 000 000 000.",
                "The amount is too large: the limit is 1,000,000,000,000.",
              )
            : ctx.translate(
                "Введите сумму больше нуля.",
                "Enter an amount above zero.",
              ),
      );
      input.focus({ preventScroll: true });
      return null;
    },
    opened(item) {
      editing = item || null;
      previous = input.value;
      renderPayment();
    },
  };
}
