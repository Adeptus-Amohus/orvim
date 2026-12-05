import { accountBalances } from "./experience-model.js";
import { inFinancePeriod } from "./finance-period.js";

export function installFinanceJournal(ctx, api) {
  const { $, make, action, listen, extraState: state } = ctx;
  const t = (ru, en) => {
    ctx.translations[ru] = en;
    return ctx.translate(ru, en);
  };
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
  let period = "week",
    category = "",
    query = "",
    customFrom = ctx.todayKey,
    customUntil = ctx.todayKey;
  const money = (value, currency = state.financeCurrency) =>
    new Intl.NumberFormat(ctx.displayLocale(), {
      style: "currency",
      currency,
    }).format(value);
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
      until: end,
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
        [
          row.category,
          row.note,
          api.accounts().find((a) => a.key === row.accountKey)?.name,
        ]
          .join(" ")
          .toLocaleLowerCase()
          .includes(query.toLocaleLowerCase())) &&
      (!bounds || inFinancePeriod(bounds, row.date))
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
  function renderHistory() {
    const rows = state.financeLogs
      .filter(matches)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    matchedCount = rows.length;
    const sum = (type) =>
      rows
        .filter((row) => row.type === type)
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
            date === today() ? t("Сегодня", "Today") : ctx.shortDate(date),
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
    if (!rows.length)
      history.append(
        make(
          "p",
          "aux-note",
          t(
            "За выбранный период операций нет.",
            "No transactions in this period.",
          ),
        ),
      );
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
        accountKey:
          api.selectedAccount() || state.uiPreferences.lastFinanceAccount,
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
      make("small", "aux-note", t("Всего на счетах", "Total in accounts")),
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
    const manage = action(
      "",
      (event) => api.manageAccounts(event.currentTarget),
      "button icon-button finance-manage-accounts",
    );
    manage.setAttribute(
      "aria-label",
      t("Управлять счетами", "Manage accounts"),
    );
    const manageIcon = make("i");
    manageIcon.dataset.lucide = "banknote";
    manageIcon.setAttribute("aria-hidden", "true");
    manage.append(manageIcon);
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
    hero.append(manage);
    journal.append(hero);
    const currencies = [...new Set(allBalances.map((a) => a.currency))];
    if (currencies.length > 1) {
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
      }
      journal.append(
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
    journal.append(accounts);
    if (!balances.length)
      journal.append(
        make(
          "p",
          "aux-note",
          t(
            "Добавьте счёт и внесите доход, чтобы учитывать остаток.",
            "Add an account and record income to track its balance.",
          ),
        ),
      );
    const actions = make("div", "finance-journal-actions");
    actions.append(
      action(
        t("Расход", "Expense"),
        () => openNew("expense"),
        "button button-primary",
      ),
      action(t("Доход", "Income"), () => openNew("income"), "button"),
    );
    journal.append(actions);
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
          make("small", "finance-repeat-amount", "−" + money(row.amount)),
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
      query = search.value;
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
  input.setAttribute("pattern", "[0-9]{1,13}([.,][0-9]{1,2})?");
  let previous = "";
  let editing = null;
  const valid = (value) => /^\d{0,13}([.,]\d{0,2})?$/.test(value);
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
      );
      options.append(control);
    }
    payment.append(options);
    const account = api.accounts().find((a) => a.key === select.value);
    $("#finance-entry-currency").closest("label").hidden = Boolean(account);
    const amount = Number(input.value.replace(",", "."));
    let remaining =
      balances.find((row) => row.key === account?.key)?.balance || 0;
    if (editing && account && editing.accountKey === account.key)
      remaining += editing.type === "income" ? -editing.amount : editing.amount;
    if (
      editing &&
      account &&
      editing.toAccountKey === account.key &&
      editing.type === "transfer"
    )
      remaining -= editing.amount;
    if (Number.isFinite(amount))
      remaining += type === "income" ? amount : -amount;
    effect.textContent = account
      ? (type === "income"
          ? t("Зачисление на ", "Credit to ")
          : t("Списание со счёта ", "Pay from ")) +
        account.name +
        " · " +
        money(Number.isFinite(amount) ? amount : 0, account.currency) +
        " · " +
        t("Остаток после ", "Balance after ") +
        money(remaining, account.currency)
      : t(
          "Выберите счёт для операции.",
          "Select an account for this transaction.",
        );
  }
  listen($("#finance-date"), "change", renderPayment);
  return {
    render,
    renderPayment,
    opened(item) {
      editing = item || null;
      previous = input.value;
      renderPayment();
    },
  };
}
