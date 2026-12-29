// First-run walkthrough. It dims the screen, highlights one real control at a
// time and explains it. Nothing is created or changed in the user's records.
const tutorialDoneKey = "orvim-tutorial-done";

// [chapter, Russian name, English name, icon]
const tutorialChapters = [
  ["home", "Главная", "Home", "home"],
  ["life", "Жизнь", "Life", "heart"],
  ["finances", "Финансы", "Finances", "banknote"],
  ["thoughts", "Мысли", "Thoughts", "notebook-pen"],
  ["projects", "Проекты", "Projects", "folder"],
  ["database", "База данных", "Database", "database"],
  ["assistant", "Поиск и ИИ", "Search and AI", "sparkles"],
  ["settings", "Настройки", "Settings", "settings"],
];

// Every text is a list of short paragraphs, each a pair of Russian and English.
// `phone` and `pc` replace `text` where the two are used differently, `only`
// limits a step to one of them.
const tutorialSteps = [
  {
    chapter: "home",
    page: "home",
    target: [".mobile-nav", ".nav"],
    title: ["Пять разделов", "Five sections"],
    phone: [
      [
        "Разделы всегда внизу экрана, под большим пальцем.",
        "The sections are always at the bottom, within reach of your thumb.",
      ],
      ["Главная: что делать сегодня.", "Home: what to do today."],
      [
        "Жизнь: сон, еда, деньги, тренировки и самочувствие.",
        "Life: sleep, food, money, workouts and wellbeing.",
      ],
      ["Мысли: быстрые заметки.", "Thoughts: quick notes."],
      [
        "Проекты: большие дела из многих задач.",
        "Projects: bigger goals made of many tasks.",
      ],
      [
        "База данных: фильмы, книги и любые свои списки.",
        "Database: films, books and any lists of your own.",
      ],
    ],
    pc: [
      [
        "Разделы всегда слева. Наведите мышь на значок, и появится название.",
        "The sections are always on the left. Point at an icon to see its name.",
      ],
      ["Главная: что делать сегодня.", "Home: what to do today."],
      [
        "Жизнь: сон, еда, деньги, тренировки и самочувствие.",
        "Life: sleep, food, money, workouts and wellbeing.",
      ],
      ["Мысли: быстрые заметки.", "Thoughts: quick notes."],
      [
        "Проекты: большие дела из многих задач.",
        "Projects: bigger goals made of many tasks.",
      ],
      [
        "База данных: фильмы, книги и любые свои списки.",
        "Database: films, books and any lists of your own.",
      ],
    ],
  },
  {
    chapter: "home",
    page: "home",
    target: ["#home-add"],
    title: ["Кнопка «+»", "The + button"],
    phone: [
      ["Добавляет задачу или мысль.", "Adds a task or a thought."],
      [
        "Пишите как говорите: «тренировка завтра в 19:00». Дата и время подставятся сами.",
        "Write it the way you say it: “workout tomorrow at 7 PM”. The date and time are filled in for you.",
      ],
    ],
    pc: [
      ["Добавляет задачу или мысль.", "Adds a task or a thought."],
      [
        "Пишите как говорите: «тренировка завтра в 19:00». Дата и время подставятся сами.",
        "Write it the way you say it: “workout tomorrow at 7 PM”. The date and time are filled in for you.",
      ],
      [
        "Enter сохраняет запись, мышь не нужна.",
        "Press Enter to save without reaching for the mouse.",
      ],
    ],
  },
  {
    chapter: "home",
    page: "home",
    target: [".calendar"],
    title: ["Расписание", "Schedule"],
    phone: [
      [
        "Здесь дела, у которых есть время.",
        "Things with a set time appear here.",
      ],
      [
        "Листайте пальцем вверх и вниз. «Сейчас» возвращает к текущему часу.",
        "Swipe up and down. Now brings you back to the current hour.",
      ],
      [
        "Чтобы перенести дело, потяните его за точки.",
        "To move something, drag it by its dots.",
      ],
    ],
    pc: [
      [
        "Здесь дела, у которых есть время.",
        "Things with a set time appear here.",
      ],
      [
        "Чтобы перенести дело, возьмите его мышью за любое место. Потяните за нижний край, чтобы сделать длиннее.",
        "To move something, drag it with the mouse from anywhere. Pull its lower edge to make it longer.",
      ],
      [
        "«Сейчас» возвращает к текущему часу.",
        "Now brings you back to the current hour.",
      ],
    ],
  },
  {
    chapter: "home",
    page: "home",
    target: [".tasks"],
    title: ["Задачи на день", "Tasks for the day"],
    phone: [
      [
        "Сделали дело — отметьте квадратик.",
        "Tick the box when something is done.",
      ],
      [
        "Нажмите на название, чтобы изменить задачу. Календарик рядом назначает дату и время.",
        "Tap the name to edit a task. The calendar icon next to it sets a date and time.",
      ],
      [
        "Невыполненное не потеряется: на следующий день Orvim предложит его перенести.",
        "Unfinished tasks are not lost: the next day Orvim offers to move them.",
      ],
    ],
    pc: [
      [
        "Сделали дело — отметьте квадратик.",
        "Tick the box when something is done.",
      ],
      [
        "Нажмите на название, чтобы изменить задачу. Чтобы назначить время, перетащите её мышью в расписание.",
        "Click the name to edit a task. To give it a time, drag it to the schedule.",
      ],
      [
        "Невыполненное не потеряется: на следующий день Orvim предложит его перенести.",
        "Unfinished tasks are not lost: the next day Orvim offers to move them.",
      ],
    ],
  },
  {
    chapter: "home",
    page: "home",
    target: ["#state-card"],
    title: ["Самочувствие", "Wellbeing"],
    text: [
      [
        "Отметьте настроение, энергию и стресс. Это несколько секунд.",
        "Record your mood, energy and stress. It takes a few seconds.",
      ],
      [
        "Через пару недель станет видно, какие дни даются легко, а какие тяжело.",
        "After a couple of weeks you will see which days are easy and which are hard.",
      ],
    ],
  },
  {
    chapter: "life",
    page: "life",
    target: ["#life-overview"],
    title: ["Вся жизнь на одном экране", "Your life on one screen"],
    text: [
      [
        "Каждая карточка — отдельный дневник. Нажмите на неё, чтобы открыть и сделать первую запись.",
        "Each card is its own journal. Open one to add your first entry.",
      ],
      [
        "Лишние карточки можно убрать: «Настроить карточки».",
        "Hide the cards you do not need with Customize cards.",
      ],
    ],
  },
  {
    chapter: "life",
    page: "life",
    tab: "sleep",
    target: [".life-entry-panel:has(#sleep-form)", "#life-sleep-view"],
    title: ["Сон", "Sleep"],
    text: [
      [
        "Утром запишите, сколько часов спали и как спалось.",
        "In the morning, record how many hours you slept and how well.",
      ],
      [
        "Из записей сложатся карта месяца и среднее время сна.",
        "Your entries build a month map and an average.",
      ],
    ],
  },
  {
    chapter: "life",
    page: "life",
    tab: "food",
    target: ["#hydration-view"],
    title: ["Вода", "Water"],
    text: [
      ["«+ 250 мл» — это один стакан.", "+ 250 ml is one glass."],
      [
        "Дневная цель меняется кнопкой справа.",
        "Change the daily goal with the button on the right.",
      ],
    ],
  },
  {
    chapter: "life",
    page: "life",
    tab: "food",
    target: [".food-journal-panel"],
    title: ["Питание", "Food"],
    text: [
      [
        "Еду можно вписать вручную, взять из своих блюд или повторить вчерашнюю.",
        "Enter food by hand, pick one of your saved meals or repeat yesterday.",
      ],
      [
        "А можно описать словами, и калории прикинет ИИ-помощник. О нём расскажем дальше.",
        "Or describe it in words and let the AI assistant estimate the calories. More on that later.",
      ],
    ],
  },
  {
    chapter: "life",
    page: "life",
    tab: "training",
    target: [".training-toolbar"],
    title: ["Тренировки", "Workouts"],
    text: [
      [
        "«+ Запланировать» ставит тренировку на день. Она появится и на Главной.",
        "+ Plan workout puts a workout on a day. It appears on Home too.",
      ],
      [
        "«Мои занятия» хранят готовые наборы упражнений, чтобы не собирать их заново.",
        "My sessions keeps ready sets of exercises so you do not build them again.",
      ],
    ],
  },
  {
    chapter: "finances",
    page: "life",
    tab: "finances",
    target: [".finance-journal-start", ".finance-journal-hero"],
    title: ["Шаг 1. Счёт", "Step 1. Account"],
    text: [
      [
        "Счёт — это место, где лежат деньги: «Наличные» или «Карта». Начните с кнопки «+ Добавить счёт».",
        "An account is where your money is kept: Cash or Card. Start with + Add account.",
      ],
      [
        "Потом все счета и остатки будут за кнопкой «Счета» рядом с общей суммой.",
        "After that, all accounts and balances are behind the Accounts button next to the total.",
      ],
    ],
  },
  {
    chapter: "finances",
    page: "life",
    tab: "finances",
    target: [".finance-journal-actions"],
    title: ["Шаг 2. Доход, потом расход", "Step 2. Income, then expenses"],
    text: [
      [
        "Новый счёт пустой. Сначала внесите «Доход»: сколько на нём сейчас.",
        "A new account is empty. First record Income: the amount it holds now.",
      ],
      [
        "Дальше записывайте «Расход»: введите сумму и выберите счёт, с которого ушли деньги.",
        "Then record each Expense: enter the amount and choose the account the money came from.",
      ],
    ],
  },
  {
    chapter: "finances",
    page: "life",
    tab: "finances",
    target: [".finance-journal-history"],
    title: ["Операции", "Transactions"],
    text: [
      [
        "Здесь все траты и доходы за выбранный период. Нажмите на запись, чтобы исправить её.",
        "All expenses and income for the chosen period. Open an entry to correct it.",
      ],
      [
        "Недавние покупки появятся выше. Их можно повторить, не заполняя всё заново.",
        "Recent purchases appear above. Repeat them without filling everything in again.",
      ],
    ],
  },
  {
    chapter: "thoughts",
    page: "thoughts",
    target: ["section.thought-feed-capture"],
    title: ["Мысли", "Thoughts"],
    phone: [
      [
        "Место для всего, что жалко забыть: идея, цитата, список.",
        "A place for anything worth keeping: an idea, a quote, a list.",
      ],
      ["Напишите и нажмите «Записать».", "Write it and tap Capture."],
      [
        "Тема необязательна, но по ней легче искать.",
        "A topic is optional but makes it easier to find later.",
      ],
    ],
    pc: [
      [
        "Место для всего, что жалко забыть: идея, цитата, список.",
        "A place for anything worth keeping: an idea, a quote, a list.",
      ],
      [
        "Напишите и нажмите «Записать» или Ctrl + Enter.",
        "Write it and click Capture or press Ctrl + Enter.",
      ],
      [
        "Тема необязательна, но по ней легче искать.",
        "A topic is optional but makes it easier to find later.",
      ],
    ],
  },
  {
    chapter: "projects",
    page: "projects",
    target: ["#project-hero"],
    title: ["Проекты", "Projects"],
    text: [
      [
        "Проект собирает задачи одной большой цели: ремонт, переезд, курс.",
        "A project gathers the tasks of one big goal: a renovation, a move, a course.",
      ],
      [
        "Стрелка рядом с названием открывает список: там можно выбрать другой проект или создать новый.",
        "The arrow next to the name opens the list: switch projects or create a new one there.",
      ],
    ],
  },
  {
    chapter: "projects",
    page: "projects",
    target: [".project-content"],
    title: ["Доска задач", "Task board"],
    phone: [
      [
        "Задачи идут по столбцам: «План», «В работе», «Готово».",
        "Tasks move through Planned, In progress and Done.",
      ],
      [
        "Дело продвинулось — потяните карточку за точки в другой столбец.",
        "As work moves on, drag a card to another column by its dots.",
      ],
      [
        "Во вкладках «Ссылки» и «Файлы» хранится всё нужное для проекта.",
        "The Links and Files tabs keep everything the project needs.",
      ],
    ],
    pc: [
      [
        "Задачи идут по столбцам: «План», «В работе», «Готово».",
        "Tasks move through Planned, In progress and Done.",
      ],
      [
        "Дело продвинулось — перетащите карточку мышью в другой столбец.",
        "As work moves on, drag a card to another column with the mouse.",
      ],
      [
        "Во вкладках «Ссылки» и «Файлы» хранится всё нужное для проекта.",
        "The Links and Files tabs keep everything the project needs.",
      ],
    ],
  },
  {
    chapter: "database",
    page: "archive",
    target: ["#archive-screen"],
    title: ["База данных", "Database"],
    text: [
      [
        "Коллекция — это ваш список с обложками, оценками и статусами: фильмы, книги, игры, рецепты.",
        "A collection is your own list with covers, ratings and statuses: films, books, games, recipes.",
      ],
      [
        "Сначала создайте коллекцию, затем добавляйте в неё записи.",
        "Create a collection first, then add entries to it.",
      ],
    ],
  },
  {
    chapter: "database",
    page: "archive",
    target: [".database-tabs"],
    title: ["Архив и материалы", "Archive and materials"],
    text: [
      [
        "В «Архиве» лежат выполненные задачи. Их можно вернуть.",
        "Archive holds completed tasks. You can bring them back.",
      ],
      [
        "В «Материалах проектов» собраны ссылки и файлы из всех проектов.",
        "Project materials gathers links and files from every project.",
      ],
    ],
  },
  {
    chapter: "assistant",
    page: "home",
    target: [".header-actions .icon-button"],
    title: ["Поиск", "Search"],
    phone: [
      [
        "Ищет сразу везде: в задачах, мыслях, проектах и коллекциях.",
        "Searches everywhere at once: tasks, thoughts, projects and collections.",
      ],
      [
        "Удобно, когда не помните, куда записали.",
        "Handy when you forget where you wrote something.",
      ],
    ],
    pc: [
      [
        "Ищет сразу везде: в задачах, мыслях, проектах и коллекциях.",
        "Searches everywhere at once: tasks, thoughts, projects and collections.",
      ],
      [
        "Открывается из любого раздела: Ctrl + K.",
        "Open it from any section with Ctrl + K.",
      ],
    ],
  },
  {
    chapter: "assistant",
    page: "home",
    target: [".ai-open"],
    title: ["ИИ-помощник", "AI assistant"],
    text: [
      [
        "Отвечает по вашим записям и предлагает изменения. Без вашего согласия ничего не меняет.",
        "Answers using your records and suggests changes. It changes nothing without your approval.",
      ],
      [
        "Кнопка «Файлы» в чате прикрепляет выписку банка, фото чеков, документы или постеры.",
        "The Files button in the chat attaches a bank statement, photos of receipts, documents or posters.",
      ],
      [
        "Напишите, что с ними сделать: «запиши траты», «разложи по проектам», «поставь обложки».",
        "Say what to do with them: “record my spending”, “sort into projects” or “set as covers”.",
      ],
      [
        "Нужен свой ключ OpenAI, DeepSeek или Gemini. Без ключа всё остальное работает как обычно.",
        "It needs your own OpenAI, DeepSeek or Gemini key. Without one, everything else works as usual.",
      ],
    ],
  },
  {
    chapter: "settings",
    page: "home",
    settings: "data",
    target: ["#settings-panel-data"],
    title: ["Ваши данные", "Your data"],
    phone: [
      [
        "Записи хранятся на этом устройстве, а не на нашем сервере. Поэтому сделайте резервную копию с паролем и храните её отдельно.",
        "Your records are kept on this device, not on our server. Make a password-protected backup and keep it somewhere else.",
      ],
      [
        "Есть Orvim на компьютере? Откройте «Синхронизация», нажмите «Найти устройства» и введите код с ПК.",
        "Have Orvim on a computer? Open Sync, tap Find devices and enter the code shown on the PC.",
      ],
    ],
    pc: [
      [
        "Записи хранятся на этом устройстве, а не на нашем сервере. Поэтому сделайте резервную копию с паролем и храните её отдельно.",
        "Your records are kept on this device, not on our server. Make a password-protected backup and keep it somewhere else.",
      ],
      [
        "Есть Orvim на телефоне? Откройте «Синхронизация» и нажмите «Создать подключение на ПК»: появится код для телефона.",
        "Have Orvim on a phone? Open Sync and click Create connection on PC to get a code for the phone.",
      ],
    ],
  },
  {
    chapter: "settings",
    page: "home",
    settings: "notifications",
    target: ["#settings-panel-notifications"],
    title: ["Напоминания", "Reminders"],
    phone: [
      [
        "Orvim напомнит о делах из расписания и о том, что пора отметить самочувствие.",
        "Orvim reminds you about scheduled things and when to record how you feel.",
      ],
      [
        "Если напоминания не приходят, разрешите Orvim уведомления в настройках телефона.",
        "If reminders do not arrive, allow notifications for Orvim in the phone settings.",
      ],
    ],
    pc: [
      [
        "Orvim напомнит о делах из расписания и о том, что пора отметить самочувствие.",
        "Orvim reminds you about scheduled things and when to record how you feel.",
      ],
      [
        "Если напоминания не приходят, включите уведомления Orvim в параметрах Windows.",
        "If reminders do not arrive, turn on notifications for Orvim in Windows settings.",
      ],
    ],
  },
  {
    chapter: "settings",
    page: "home",
    settings: "appearance",
    target: ["#settings-panel-appearance"],
    title: ["Оформление", "Appearance"],
    phone: [
      [
        "Светлая или тёмная тема, цвет, шрифт и язык.",
        "Light or dark theme, color, font and language.",
      ],
      [
        "Виджеты на экране телефона возьмут тот же цвет.",
        "Widgets on your phone take the same color.",
      ],
    ],
    pc: [
      [
        "Светлая или тёмная тема, цвет, шрифт и язык.",
        "Light or dark theme, color, font and language.",
      ],
      [
        "Здесь же можно выбрать, останется ли Orvim рядом с часами Windows, когда вы закроете окно.",
        "You can also choose whether Orvim stays next to the Windows clock when you close its window.",
      ],
    ],
  },
  {
    chapter: "settings",
    page: "home",
    only: "mobile",
    title: ["Виджеты на экране телефона", "Widgets on your phone"],
    text: [
      [
        "Расписание, питание и мысли можно держать прямо на главном экране телефона.",
        "Keep the schedule, food and thoughts right on your phone’s home screen.",
      ],
      [
        "Удерживайте пустое место на экране, выберите «Виджеты» и найдите Orvim.",
        "Press and hold an empty spot, choose Widgets and find Orvim.",
      ],
    ],
  },
  {
    chapter: "settings",
    page: "home",
    only: "desktop",
    title: ["Быстрые клавиши", "Keyboard shortcuts"],
    text: [
      ["Ctrl + K: поиск по всему Orvim.", "Ctrl + K: search all of Orvim."],
      [
        "Ctrl + Shift + N: новая мысль из любого раздела.",
        "Ctrl + Shift + N: a new thought from any section.",
      ],
      [
        "Ctrl + Enter: сохранить, когда пишете длинный текст.",
        "Ctrl + Enter: save while writing a longer text.",
      ],
      [
        "Esc: закрыть окно или отменить перетаскивание.",
        "Esc: close a window or cancel a drag.",
      ],
    ],
  },
  {
    chapter: "settings",
    page: "home",
    last: true,
    title: ["Готово!", "All set!"],
    text: [
      [
        "Начните с малого: добавьте одну задачу на сегодня и отметьте самочувствие.",
        "Start small: add one task for today and record how you feel.",
      ],
      [
        "Остальные разделы подключайте, когда понадобятся.",
        "Use the other sections when you need them.",
      ],
      [
        "Открыть обучение снова: Настройки → Обучение.",
        "Open this tutorial again: Settings → Tutorial.",
      ],
    ],
  },
];

const tutorialWords = {
  "Добро пожаловать в Orvim": "Welcome to Orvim",
  Обучение: "Tutorial",
  "Покажем, что где находится и как этим пользоваться на телефоне.":
    "We will show you what is where and how to use it on a phone.",
  "Покажем, что где находится и как этим пользоваться на компьютере.":
    "We will show you what is where and how to use it on a computer.",
  "Займёт пару минут, прервать можно в любой момент.":
    "It takes a couple of minutes and you can stop at any time.",
  "Начать обучение": "Start the tutorial",
  "Пройти с начала": "Start from the beginning",
  Пропустить: "Skip",
  "Пропустить обучение": "Skip the tutorial",
  "Или начните с нужного раздела": "Or start with the section you need",
  Далее: "Next",
  Назад: "Back",
  Завершить: "Finish",
  "Обучение можно открыть снова: Настройки → Обучение":
    "You can open the tutorial again: Settings → Tutorial",
  "Короткий рассказ о каждом разделе: что в нём есть, как пользоваться и зачем. Ваши записи не меняются.":
    "A short tour of every section: what it has, how to use it and why. Your records are not changed.",
};

export function installTutorial(ctx, { isNewUser, resetHistory }) {
  const { $, make, action, listen, root, services } = ctx;
  Object.assign(ctx.translations, tutorialWords);
  for (const [, ru, en] of tutorialChapters) ctx.translations[ru] ||= en;
  for (const step of tutorialSteps)
    for (const [ru, en] of [
      step.title,
      ...(step.text || []),
      ...(step.phone || []),
      ...(step.pc || []),
    ])
      ctx.translations[ru] ||= en;
  const say = ([ru, en]) => ctx.translate(ru, en);
  const word = (ru) => ctx.translate(ru, tutorialWords[ru]);
  const phone = Boolean(services.mobile),
    list = tutorialSteps.filter(
      (step) => !step.only || (step.only === "mobile") === phone,
    );

  const layer = make("div", "tutorial"),
    spot = make("div", "tutorial-spot"),
    card = make("section", "tutorial-card");
  layer.hidden = true;
  layer.id = "tutorial";
  spot.setAttribute("aria-hidden", "true");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", "tutorial-title");
  card.setAttribute("aria-describedby", "tutorial-text");
  layer.append(spot, card);
  root.append(layer);

  let index = -1,
    timer = null;
  const isOpen = () => !layer.hidden;

  function remembered() {
    try {
      return globalThis.localStorage?.getItem(tutorialDoneKey) === "1";
    } catch {
      return false;
    }
  }
  function remember() {
    try {
      globalThis.localStorage?.setItem(tutorialDoneKey, "1");
    } catch {
      /* without storage the menu simply appears again */
    }
  }

  const visible = (node) => Boolean(node?.getClientRects().length);
  function target() {
    for (const selector of list[index]?.target || []) {
      const node = root.querySelector(selector);
      if (visible(node)) return node;
    }
    return null;
  }

  /** Put the light around the target and the card where it covers least. */
  function place() {
    if (!isOpen()) return;
    const node = target(),
      gap = 12,
      width = window.innerWidth,
      height = window.innerHeight;
    layer.dataset.spot = String(Boolean(node));
    if (!node) {
      card.style.top = card.style.left = "";
      return;
    }
    const box = node.getBoundingClientRect(),
      size = card.getBoundingClientRect();
    const left = Math.max(4, box.left - 6),
      right = Math.min(width - 4, box.right + 6),
      top = Math.max(4, box.top - 6);
    let bottom = Math.min(height - 4, box.bottom + 6);
    let cardTop, cardLeft;
    const middle = Math.min(
      Math.max(gap, (left + right) / 2 - size.width / 2),
      Math.max(gap, width - size.width - gap),
    );
    if (bottom + gap + size.height <= height - gap) {
      cardTop = bottom + gap;
      cardLeft = middle;
    } else if (top - gap - size.height >= gap) {
      cardTop = top - gap - size.height;
      cardLeft = middle;
    } else if (right + gap + size.width <= width - gap) {
      cardLeft = right + gap;
      cardTop = Math.max(gap, Math.min(top, height - size.height - gap));
    } else if (left - gap - size.width >= gap) {
      cardLeft = left - gap - size.width;
      cardTop = Math.max(gap, Math.min(top, height - size.height - gap));
    } else {
      // The target fills the screen: keep the card at the bottom and light
      // only the part of the target that stays visible above it.
      cardTop = height - size.height - gap;
      cardLeft = middle;
      bottom = Math.max(top + 24, Math.min(bottom, cardTop - gap));
    }
    Object.assign(spot.style, {
      left: left + "px",
      top: top + "px",
      width: Math.max(0, right - left) + "px",
      height: Math.max(0, bottom - top) + "px",
    });
    card.style.left = cardLeft + "px";
    card.style.top = cardTop + "px";
  }

  function navigate(step) {
    if (step.settings) {
      if (!visible($("#settings-dialog")))
        ctx.openDialog("settings-dialog", $("#home-add"));
      $("#settings-tab-" + step.settings).click();
      $("#settings-dialog").inert = true;
    } else {
      leaveSettings();
      if (step.tab) ctx.openLifeCategory(step.tab, ctx.dateKey(new Date()));
      else if (step.page === "life") $('[data-page="life"]').click();
      else ctx.showPage(step.page);
    }
    lock(true);
    const node = target();
    if (!node) return;
    const room = window.innerHeight - 260;
    node.scrollIntoView({
      block: node.getBoundingClientRect().height > room ? "start" : "center",
      behavior: "instant",
    });
    // Keep some air above a tall target instead of gluing it to the edge.
    if (node.getBoundingClientRect().height > room && !step.settings)
      window.scrollBy({ top: -16, behavior: "instant" });
  }
  function leaveSettings() {
    const dialog = $("#settings-dialog");
    dialog.inert = false;
    if (visible(dialog)) ctx.closeDialog();
  }
  function lock(on) {
    $(".app").inert = $(".mobile-nav").inert = on || ctx.hasDialog();
  }

  function button(label, fn, className) {
    return action(label, fn, className + " cursor-interaction");
  }
  function chapterButtons(onPick) {
    const grid = make("div", "tutorial-chapters");
    for (const [id, ru, en, glyph] of tutorialChapters) {
      const pick = button("", () => onPick(id), "tutorial-chapter");
      const mark = make("i");
      mark.dataset.lucide = glyph;
      mark.setAttribute("aria-hidden", "true");
      pick.append(mark, make("span", "", ctx.translate(ru, en)));
      grid.append(pick);
    }
    return grid;
  }
  function heading(text) {
    const node = make("h2", "", text);
    node.id = "tutorial-title";
    return node;
  }
  function body(paragraphs) {
    const node = make("div", "tutorial-text");
    node.id = "tutorial-text";
    for (const text of paragraphs) {
      // "Home: what to do today": the name of a section or a key stands out.
      const [, name = "", rest] = /^([^:.]{1,18}:)?(.*)$/su.exec(text),
        line = make("p");
      if (name) line.append(make("strong", "", name));
      line.append(rest);
      node.append(line);
    }
    return node;
  }

  function showMenu() {
    index = -1;
    leaveSettings();
    ctx.showPage("home");
    lock(true);
    const actions = make("div", "tutorial-actions"),
      start = button(
        word("Начать обучение"),
        () => go(0),
        "button button-primary",
      );
    actions.append(button(word("Пропустить"), finish, "button"), start);
    card.dataset.kind = "menu";
    card.replaceChildren(
      heading(word("Добро пожаловать в Orvim")),
      body([
        word(
          phone
            ? "Покажем, что где находится и как этим пользоваться на телефоне."
            : "Покажем, что где находится и как этим пользоваться на компьютере.",
        ),
        word("Займёт пару минут, прервать можно в любой момент."),
      ]),
      actions,
      make("small", "aux-note", word("Или начните с нужного раздела")),
      chapterButtons(goChapter),
    );
    services.refreshIcons(card);
    place();
    start.focus({ preventScroll: true });
  }
  function go(next) {
    index = Math.max(0, Math.min(list.length - 1, next));
    const step = list[index],
      chapter = tutorialChapters.find(([id]) => id === step.chapter);
    const progress = make("div", "tutorial-progress"),
      bar = make("progress");
    bar.max = list.length;
    bar.value = index + 1;
    bar.setAttribute("aria-hidden", "true");
    progress.append(
      make(
        "small",
        "aux-note",
        ctx.translate(chapter[1], chapter[2]) +
          " · " +
          (index + 1) +
          " / " +
          list.length,
      ),
      bar,
    );
    const actions = make("div", "tutorial-actions"),
      forward = button(
        word(step.last ? "Завершить" : "Далее"),
        () => (step.last ? finish() : go(index + 1)),
        "button button-primary",
      );
    if (!step.last)
      actions.append(
        button(
          word("Пропустить обучение"),
          finish,
          "text-button tutorial-skip",
        ),
      );
    actions.append(
      button(
        word("Назад"),
        () => (index ? go(index - 1) : showMenu()),
        "button",
      ),
      forward,
    );
    card.dataset.kind = "step";
    card.replaceChildren(
      progress,
      heading(say(step.title)),
      body((step.text || (phone ? step.phone : step.pc)).map(say)),
      actions,
    );
    navigate(step);
    place();
    forward.focus({ preventScroll: true });
  }
  const goChapter = (id) => go(list.findIndex((step) => step.chapter === id));

  function open(chapter) {
    if (ctx.hasDialog()) ctx.closeDialog();
    layer.hidden = false;
    // Pages re-render under the tutorial (sync, fonts, clock), so the light
    // follows its target instead of trusting the first measurement.
    timer ??= window.setInterval(place, 250);
    if (chapter) goChapter(chapter);
    else showMenu();
  }
  function close() {
    if (!isOpen()) return;
    window.clearInterval(timer);
    timer = null;
    layer.hidden = true;
    leaveSettings();
    lock(false);
    window.dispatchEvent(new CustomEvent("orvim:tutorial-closed"));
  }
  function finish() {
    const skipped = !list[index]?.last;
    remember();
    close();
    ctx.showPage("home");
    window.scrollTo({ top: 0, behavior: "instant" });
    // Back must not walk through the pages the tutorial opened.
    resetHistory();
    ctx.persistState();
    $("#home-add").focus({ preventScroll: true });
    if (skipped)
      ctx.notify(word("Обучение можно открыть снова: Настройки → Обучение"));
  }

  ctx.registerBackLayer(isOpen, () => (index < 0 ? finish() : showMenu()));
  // A press beside the buttons must not take the keyboard away from the card.
  listen(layer, "mousedown", (event) => {
    if (!event.target.closest("button")) event.preventDefault();
  });
  listen(layer, "keydown", (event) => {
    if (event.key === "Escape") return;
    if (index >= 0 && ["ArrowRight", "ArrowLeft"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "ArrowLeft") {
        if (index) go(index - 1);
      } else if (index < list.length - 1) go(index + 1);
    }
    // App shortcuts must not open anything underneath.
    event.stopPropagation();
  });
  listen(window, "resize", place);
  // A widget or a notification asks for a particular screen: step aside now
  // and offer the tutorial again at the next start.
  for (const name of ["orvim:widget-action", "life-os:notification"])
    window.addEventListener(name, close, { capture: true });

  const panel = $("#settings-panel-tutorial");
  panel.append(
    make("h3", "settings-panel-title", "Обучение"),
    make(
      "p",
      "aux-note",
      "Короткий рассказ о каждом разделе: что в нём есть, как пользоваться и зачем. Ваши записи не меняются.",
    ),
    button(
      "Пройти с начала",
      () => {
        open();
        go(0);
      },
      "button button-primary tutorial-restart",
    ),
    make("small", "aux-note", "Или начните с нужного раздела"),
    chapterButtons(open),
  );
  services.refreshIcons(panel);

  return {
    isOpen,
    startIfNew() {
      if (remembered() || !isNewUser() || ctx.hasDialog()) return false;
      open();
      return true;
    },
    dispose() {
      window.clearInterval(timer);
      for (const name of ["orvim:widget-action", "life-os:notification"])
        window.removeEventListener(name, close, { capture: true });
    },
  };
}
