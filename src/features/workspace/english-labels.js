import { englishExtraLabels } from "./english-extra-labels.js";
/**
 * "1 calorie", "1,008 calories": American readers do not count in "kcal".
 * @param {string} amount
 */
export const caloriesText = (amount) =>
  amount + (amount === "1" ? " calorie" : " calories");
export const englishLabels = {
  ...englishExtraLabels,
  Зарплата: "Salary",
  "Графики и настройки": "Charts and settings",
  "Сворачивать в трей при закрытии": "Minimize to tray on close",
  "При закрытии Orvim остаётся рядом с часами Windows. Для полного выхода выберите «Выйти» в меню значка. Только на этом ПК.":
    "Closing Orvim keeps it in the Windows system tray. Choose Exit from its icon menu to quit. Only on this PC.",
  "Не удалось изменить настройку трея. Откройте настройки заново.":
    "Could not change the tray setting. Reopen settings to try again.",
  "+ Добавить вручную": "+ Add manually",
  "+ Добавить запись": "+ Add entry",
  "+ Добавить операцию": "+ Add transaction",
  "+ Добавить счёт": "+ Add account",
  "+ Свой шрифт…": "+ Custom font…",
  "Мой день": "My day",
  "Начало моего дня": "My day starts",
  "Своё начало дня": "Custom day start",
  "День начинается в": "Day starts at",
  "Дополнения питания": "Nutrition options",
  "Калории учитываются всегда. Остальное — по желанию.":
    "Calories are always tracked. Everything else is optional.",
  "Настроить питание": "Nutrition settings",
  "Белки, жиры и углеводы": "Protein, fat and carbohydrates",
  "Вес тела": "Body weight",
  "Вес, кг": "Weight, kg",
  "Вес, lb": "Weight, lb",
  "Вес · добавить запись": "Weight · add entry",
  "Цель и статистика питания": "Nutrition target and statistics",
  "Болезнь и восстановление": "Illness and recovery",
  Фильтры: "Filters",
  "Создать из запроса:": "Create from query:",
  "Болею или восстанавливаюсь": "Ill or recovering",
  "Болею с сегодня": "Ill since today",
  "Я выздоровел": "I have recovered",
  "Пропустить только сегодня": "Skip today only",
  "Последний день болезни · необязательно": "Last day of illness · optional",
  "Сохранить период": "Save period",
  "Одна отметка для питания, сна, тренировок и шагов. Можно продолжать записи или пропустить учёт: дни болезни не считаются обычным невыполнением целей. Всё записанное сохраняется.":
    "One setting for nutrition, sleep, workouts and steps. Keep logging or skip tracking: sick days do not count as missed goals. All recorded data is kept.",
  "Болезнь / восстановление · можно пропустить тренировку. Выполненные подходы и результаты сохраняются.":
    "Illness / recovery · you can skip your workout. Completed sets and results are kept.",
  "Болезнь / восстановление · можно пропустить учёт. Еду и воду по-прежнему можно записывать.":
    "Illness / recovery · tracking is optional. You can still log food and water.",
  "Болезнь / восстановление · сон можно записать или пропустить этот день. Пропуск не считается невыполнением цели.":
    "Illness / recovery · log your sleep or skip the day. Skipping does not count as missing your goal.",
  "Период болезни · выполнение цели не оценивается":
    "Illness period · goal completion is not assessed",
  "Период болезни · только фактическое количество":
    "Illness period · actual amounts only",
  "Качество сна": "Sleep quality",
  "Как спалось?": "How did you sleep?",
  "Быстрый выбор длительности сна": "Quick sleep duration",
  "Другие даты и история": "Other dates and history",
  "Без даты": "No date",
  "Без записей Orvim": "No Orvim entries",
  Действия: "Actions",
  "Действия проекта": "Project actions",
  "Доступно сейчас": "Available now",
  "Все счета": "All accounts",
  "Выберите счёт": "Choose an account",
  "Общий остаток по валютам": "Total balance by currency",
  "Добавьте счёт, чтобы начать учёт": "Add an account to start tracking",
  "Добавьте доход или расход.": "Add income or an expense.",
  "Новый счёт начинается с нуля. Деньги добавляются операцией «Доход».":
    "A new account starts at zero. Add money with an Income transaction.",
  "Период, валюта и счета": "Period, currency and accounts",
  "Настройки финансов: период, валюта и счета":
    "Finance settings: period, currency and accounts",
  "Финансы: с даты": "Finances: from date",
  "Финансы: по дату": "Finances: until date",
  "Дата · необязательно": "Date · optional",
  "Заметка · необязательно": "Note · optional",
  "Название · по желанию": "Name · optional",
  "Вес, повторы или заметка": "Weight, reps or note",
  "Вид расписания": "Schedule view",
  Все: "All",
  Всё: "All",
  "Все задачи": "All tasks",
  Ещё: "More",
  Завершённые: "Completed",
  "Задачи без времени": "Unscheduled tasks",
  "Задачи без проекта": "Tasks without a project",
  "Задачи без проекта и даты": "Tasks without a project",
  "Дату выполнения можно назначить позже.": "A due date can be set later.",
  Закрыть: "Close",
  "Закрыть задачу": "Close task",
  "Закрыть запись": "Close entry",
  "Закрыть коллекцию": "Close collection",
  "Закрыть настройки": "Close settings",
  "Закрыть проект": "Close project",
  "Закрыть самочувствие": "Close wellbeing",
  "Закрыть событие": "Close event",
  "Закрыть шаблоны": "Close templates",
  "Запись удалена": "Entry deleted",
  Удалено: "Deleted",
  "Завершить тренировку": "Complete workout",
  "Запускать после подхода": "Start after each set",
  Запустить: "Start",
  "Длительность отдыха в секундах": "Rest duration in seconds",
  "Отдых между подходами": "Rest between sets",
  "Потяните по кругу · от 5 с до 5 мин":
    "Drag around the circle · 5 seconds to 5 minutes",
  "Звук по окончании": "Completion sound",
  "Звук таймера тренировки": "Workout timer sound",
  "По окончании отдыха между подходами": "When rest between sets ends",
  "Прослушать звук": "Preview sound",
  "Самочувствие · раз в день": "Wellbeing · times per day",
  "Самочувствие: пора отметиться": "Wellbeing: time to check in",
  "Открыть самочувствие": "Open wellbeing",
  "Текущее время": "Current time",
  "Начало шестичасового окна": "Start of the six-hour window",
  "Не задана": "Not set",
  "О приложении": "About",
  Обновления: "Updates",
  Лицензии: "Licenses",
  "Лицензии и уведомления": "Licenses and notices",
  "Сохранить лицензии сторонних компонентов": "Save third-party licenses",
  "Orvim · Apache-2.0 для собственного кода. Шрифты и сторонние компоненты сохраняют свои лицензии.":
    "Orvim · original code is licensed under Apache-2.0. Fonts and third-party components retain their own licenses.",
  "Orvim — личное пространство для планов, мыслей и повседневной жизни.":
    "Orvim is your personal space for plans, thoughts and everyday life.",
  "Расписание и задачи, проекты с материалами, заметки, коллекции книг и фильмов, сон, питание, тренировки и финансы собраны вместе. Записи хранятся на устройстве; синхронизация по Wi-Fi подключается отдельно.":
    "Schedules and tasks, projects and materials, notes, book and film collections, sleep, nutrition, workouts and finances in one place. Records are stored on your device; Wi-Fi sync is optional.",
  "ИИ-помощник работает через ваш API-ключ. Он получает выбранный контекст, предлагает изменения и применяет их после подтверждения.":
    "The AI assistant uses your API key. It receives the context you select, proposes changes and applies them after confirmation.",
  "Основное меню": "Main navigation",
  "Выбрать проект": "Choose project",
  "Выбрать свой цвет": "Choose custom color",
  "Для чего этот проект?": "What is this project for?",
  "Добавьте короткую цель проекта.": "Add a short project goal.",
  "Создать проект": "Create project",
  "Место для задачи": "Task destination",
  "Дата в расписании": "Scheduled date",
  "Дата расписания": "Schedule date",
  "Дата для анализа": "Date to analyze",
  "Дата шагов": "Steps date",
  "День питания": "Nutrition day",
  "Месяц самочувствия": "Wellbeing month",
  "Месяц сна": "Sleep month",
  "Месяц тренировок": "Workout month",
  "Месяц финансов": "Finance month",
  Каталог: "Catalog",
  Коллекция: "Collection",
  "Меню коллекции": "Collection menu",
  "Удалить коллекцию?": "Delete collection?",
  Мысль: "Thought",
  Список: "List",
  "Список мыслей": "Thought list",
  "Предыдущий период": "Previous period",
  "Следующий период": "Next period",
  "Шаги по периодам": "Steps by period",
  "Шрифт интерфейса": "Interface font",
  "Формат времени": "Time format",
  "Начало недели": "Week starts on",
  "Единица веса": "Weight unit",
  Килограммы: "Kilograms",
  Фунты: "Pounds",
  Понедельник: "Monday",
  Воскресенье: "Sunday",
  "Язык интерфейса": "Interface language",
  "Удалить свой шрифт": "Remove custom font",
  Название: "Name",
  "Этап прогресса": "Progress phase",
  "Поиск всех задач": "Search all tasks",
  "Поиск по Orvim": "Search Orvim",
  "Поиск по задачам и проектам": "Search tasks and projects",
  "Что запланировано?": "What is planned?",
  "Например, 10 подтягиваний": "For example, 10 pull-ups",
  "Например, 7.5": "For example, 7.5",
  "Например, завтрак": "For example, breakfast",
  "Например, игры": "For example, games",
  "Например, ноги": "For example, legs",
  "Например, ремонт": "For example, renovation",
  Источник: "Source",
  "Источник контекста": "Context source",
  "Название набора контекста": "Context selection name",
  "Название модели": "Model name",
  "Найти запись": "Find entry",
  "Данные ИИ: с даты": "AI data: from date",
  "Данные ИИ: по дату": "AI data: until date",
  "Выбор запоминается. При отправке сообщения ИИ получает выбранные данные и текущий разговор. Убрать доступ можно здесь в любой момент.":
    "Your selection is saved. When you send a message, AI receives the selected data and the current conversation. You can remove access here at any time.",
  "Передавать также прошлую переписку": "Also share previous conversation",
  "Подробности запроса": "Request details",
  "Очистить переписку на устройстве": "Clear conversation on this device",
  "Сохранённый контекст": "Saved context",
  Микрофон: "Microphone",
  Отправить: "Send",
  ИИ: "AI",
  "Установить речевой пакет": "Install speech language pack",
  "Аудиовход выбирает Android. Сначала речь распознаётся на устройстве. При разрешении облака Android может использовать свою системную службу. Orvim не отправляет аудио вашему ИИ: после нажатия отправки он получает только текст.":
    "Android selects the audio input. Speech is recognized on-device first. If cloud recognition is allowed, Android may use its system service. Orvim does not send audio to your AI provider: only text is sent when you press Send.",
  "Нужен API-ключ провайдера. Ключ остаётся на этом устройстве и не входит в резервную копию.":
    "A provider API key is required. It stays on this device and is not included in backups.",
  "HTTPS адрес JSON API": "JSON API HTTPS address",
  "ID базы или источника данных Notion": "Notion database or data source ID",
  "ID или ссылка на базу": "Database ID or link",
  "Другой JSON API": "Other JSON API",
  "Куда импортировать": "Import destination",
  "Предпросмотр импорта": "Import preview",
  "В Notion откройте доступ к базе своей интеграции. Можно вставить ссылку на базу или data source ID. Повторный импорт обновляет записи; ваши изменённые записи сохраняются.":
    "Give your Notion integration access to the database. Paste a database link or data source ID. Reimporting updates records and preserves your local changes.",
  "Сначала укажите адрес сервиса, затем сохраните ключ. Ключ привязывается к этому HTTPS-серверу.":
    "Enter the service address first, then save the key. The key is tied to that HTTPS server.",
  "Войти через Google": "Sign in with Google",
  "Для ПК нужен OAuth-клиент типа Desktop app с включённым Calendar API. Вход откроется в системном браузере.":
    "Desktop requires a Desktop app OAuth client with the Calendar API enabled. Sign-in opens in your default browser.",
  "Календари Google из аккаунтов телефона синхронизируются через системный календарь Android.":
    "Google calendars on your phone are accessed through the Android system calendar.",
  Календарь: "Calendar",
  Основной: "Primary",
  "Отключить календарь": "Disconnect calendar",
  "Разрешить доступ к календарям": "Allow calendar access",
  "Получение показывает изменения перед импортом. Отправка касается событий Orvim; чужие события не перезаписываются без проверки версии.":
    "Fetching previews changes before import. Sending applies to Orvim events; external events are not overwritten without a version check.",
  Тип: "Type",
  "Разрешить уведомления": "Allow notifications",
  "Подтвердите действие": "Confirm action",
  Подтвердить: "Confirm",
  "Применить выбранное": "Apply selected",
  "Будут удалены выбранные занятия и их события в расписании. Результаты выполненных занятий по умолчанию сохраняются. Удаление можно отменить.":
    "Selected sessions and their calendar events will be deleted. Completed session results are kept by default. You can undo deletion.",
  "Резервные копии": "Backups",
  "Защищённая копия": "Encrypted backup",
  "Создать копию сейчас": "Create backup now",
  "Выбрать внешнюю папку": "Choose external folder",
  "Пароль копии": "Backup password",
  "Пароль резервной копии": "Backup password",
  "Пароль файла переноса": "Transfer file password",
  "Пароль файла — от 12 символов": "File password · at least 12 characters",
  "Парольная фраза — от 12 символов": "Passphrase · at least 12 characters",
  "Повторите пароль": "Repeat password",
  "Повторите пароль резервной копии": "Repeat backup password",
  "Повторите пароль файла переноса": "Repeat transfer file password",
  "Данные для переноса": "Data transfer",
  "Перенос по USB": "USB transfer",
  "Перенос через файл": "File transfer",
  "Передать файл по кабелю и объединить записи":
    "Transfer a file by cable and merge records",
  "Без сети: подготовьте файл, передайте его по кабелю и откройте в Orvim на другом устройстве.":
    "Offline: prepare a file, transfer it by cable and open it in Orvim on the other device.",
  "Как передать по кабелю?": "How do I transfer by cable?",
  "На телефоне сохраните файл в «Загрузки». Подключите USB и выберите на телефоне «Передача файлов». На ПК скопируйте файл из памяти телефона в обычную папку через Проводник, затем нажмите «Открыть файл и объединить». В обратную сторону — скопируйте файл с ПК в «Загрузки» телефона и откройте его здесь.":
    "Save the file to Downloads on your phone. Connect USB and select File transfer on the phone. On your PC, use File Explorer to copy it to a regular folder, then choose Open file and merge. To transfer the other way, copy the file from the PC to Downloads on your phone and open it here.",
  "Это перенос через файл, а не автоматическое USB-подключение. Отладка USB и интернет не нужны. Настройки оформления, ключи API и переписка остаются на каждом устройстве. Записи, отсутствующие в файле, не удаляются.":
    "This is file transfer, not automatic USB pairing. USB debugging and internet access are not needed. Appearance settings, API keys and conversations stay on each device. Records absent from the file are not deleted.",
  "Подготовить файл": "Prepare file",
  "Открыть файл и объединить": "Open file and merge",
  "Сохранить файл": "Save file",
  "Сравнение устройств": "Compare devices",
  "Сравнить изменения": "Compare changes",
  "Изменения ещё не применены. Выберите для каждой записи версию с другого устройства или оставьте локальную.":
    "Changes have not been applied yet. For each record, choose the other device's version or keep the local version.",
  "Полный JSON с записями и изображениями. Подходит для восстановления; файл открыт.":
    "Complete JSON with records and images. Suitable for restoring data; this file is unencrypted.",
  "Удаление данных": "Delete data",
  "Удалить все личные данные": "Delete all personal data",
  "Очистить это устройство перед началом работы или убрать тестовые записи. Синхронизация отключится, телефон не очистится.":
    "Clear this device before starting or remove test records. Sync will disconnect; your phone will not be cleared.",
  "Введите Orvim": "Type Orvim",
  "Проверить на GitHub": "Check GitHub",
  "Проверка выпусков GitHub и загрузка обновлений через интернет. Установка — после подтверждения.":
    "Check GitHub releases and download updates online. Installation requires confirmation.",
  "Если доступно подписанное обновление, нажмите «Скачать и установить». Orvim проверит пакет и создаст резервную копию. На Android установку нужно подтвердить в системном окне.":
    "When a signed update is available, select Download and install. Orvim verifies the package and creates a backup. On Android, confirm the installation in the system dialog.",
  "Скачать и установить": "Download and install",
  "Материалы проектов": "Project materials",
  "Найти устройства": "Find devices",
  "Ввести адрес вручную": "Enter address manually",
  "Сканировать QR-код": "Scan QR code",
  "Оставить текущее подключение": "Keep current connection",
  "Проверить разрешения Windows": "Check Windows permissions",
  "Разрешить доступ в Windows": "Allow access in Windows",
  "Поставить в расписание": "Schedule",
  "Перетащить в расписание": "Drag into schedule",
  ккал: "calories",
  БЖУ: "P/F/C",
  изменить: "edit",
  ПК: "PC",
  Выбрано: "Selected",
  Статус: "Status",
  "Копий пока нет — появятся после изменений":
    "No backups yet · created after changes",
  "Копий пока нет.": "No backups yet.",
  "Напоминания включены.": "Reminders are enabled.",
  "Уведомления выключены.": "Notifications are off.",
  "Уведомления выключены в Windows: Параметры → Система → Уведомления.":
    "Notifications are off in Windows: Settings → System → Notifications.",
  "Уведомления Orvim выключены в Windows: Параметры → Система → Уведомления.":
    "Orvim notifications are off in Windows: Settings → System → Notifications.",
  "Разрешение обновлено.": "Permission updated.",
  "Разрешите уведомления Orvim в настройках Android.":
    "Allow Orvim notifications in Android settings.",
  "Напоминания включены. Для точного времени разрешите Orvim «Будильники и напоминания» в настройках Android.":
    "Reminders are enabled. For precise timing, allow Orvim under Alarms & reminders in Android settings.",
  "ПК недоступен. Подключите оба устройства к одной сети и разрешите Orvim в частной сети Windows.":
    "PC unavailable. Connect both devices to the same network and allow Orvim on private networks in Windows.",
  "Не удалось прочитать разрешения Health Connect":
    "Could not read Health Connect permissions",
  "Для Health Connect нужен Android 9 или новее с Google Play Services. Ручные записи доступны.":
    "Health Connect requires Android 9 or later with Google Play Services. Manual entries are available.",
  "Ключ подписания ещё не настроен.":
    "The release signing key has not been configured yet.",
  "Не удалось открыть защищённое хранилище Android":
    "Could not open Android secure storage",
  "Действие Android недоступно": "This Android action is unavailable",
  "Уведомления доступны в установленном приложении.":
    "Notifications are available in the installed app.",
  "Установите или обновите Health Connect из Google Play.":
    "Install or update Health Connect from Google Play.",
  "Health Connect недоступен на этом устройстве. Нужен Android 9+ с Google Play Services, без рабочего профиля. Ручные записи доступны.":
    "Health Connect is unavailable on this device. Android 9+ with Google Play Services and no work profile is required. Manual entries are available.",
  "Выберите данные и разрешите чтение в окне Android.":
    "Choose data types and allow reading in the Android dialog.",
  "Выберите шаги, сон или тренировки": "Choose steps, sleep or workouts",
  "Повреждён ключ базы.": "The database key is damaged.",
  "Ключ зашифрованной базы отсутствует. Восстановите копию с паролем; исходные файлы не изменены.":
    "The encrypted database key is missing. Restore a password-protected backup; the original files have not been changed.",
  "Хранилище уже открыто.": "Storage is already open.",
  "Защищённое хранилище недоступно. Данные не изменены.":
    "Secure storage is unavailable. No data has changed.",
  "Не удалось расшифровать базу. Не удаляйте файлы: восстановите защищённую копию с паролем.":
    "Could not decrypt the database. Keep the files and restore a password-protected backup.",
  "Миграция занята.": "A data migration is already running.",
  "База создана более новой версией Orvim. Она не изменена.":
    "This database was created by a newer version of Orvim. It has not been changed.",
  "Данные созданы более новой версией Orvim. Они не изменены.":
    "This data was created by a newer version of Orvim. It has not been changed.",
  "Не пройдена проверка зашифрованной копии. Исходная база сохранена.":
    "Encrypted backup verification failed. The original database has been preserved.",
  "Пароль копии: от 12 до 1024 байт. Используйте длинную парольную фразу.":
    "Backup password: 12 to 1024 bytes. Use a long passphrase.",
  "Не удалось подготовить ключ копии.": "Could not prepare the backup key.",
  "Не удалось зашифровать копию.": "Could not encrypt the backup.",
  "Копия слишком большая.": "The backup is too large.",
  "Неверный формат защищённой копии.": "Invalid encrypted backup format.",
  "Неподдерживаемая версия копии.": "Unsupported backup version.",
  "Повреждена копия.": "The backup is damaged.",
  "Введите пароль копии.": "Enter the backup password.",
  "Неизвестный способ защиты.": "Unknown encryption method.",
  "Неверный пароль, другое устройство или повреждённая копия. Данные не изменены.":
    "Wrong password, a different device, or a damaged backup. No data has changed.",
  "тренировок выполнено": "workouts completed",
};
// Words of the device comparison. Alone they may be a person's own title, so
// they are translated only inside the phrases of that window.
export const comparisonWords = {
  Конфликт: "Conflict",
  Изменение: "Change",
  Удаление: "Deletion",
  "Настройки данных": "Data settings",
  "Мой учёт": "My tracking",
  Шаблоны: "Templates",
  "Витамины и минералы": "Vitamins and minerals",
  Окончание: "End time",
  "Проект / область": "Project / area",
  "Упражнения и результаты": "Exercises and results",
  Выздоровление: "Recovery date",
  Вещество: "Nutrient",
  Ссылка: "Link",
  "Не задано": "No value",
  "Запись отсутствует": "No record",
  "Дата создания": "Created",
  "Начало дня": "Day starts at",
  "вкл.": "on",
  "выкл.": "off",
  Витамины: "Vitamins",
  Вес: "Weight",
  "Целей веществ": "Nutrient goals",
};
/** "11.02.2026" inside a message as "Feb 11, 2026". @param {string} text */
const americanDate = (text) =>
  text.replace(
    /^(\d\d)\.(\d\d)\.(\d{4})$/,
    (_, day, month, year) =>
      `${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[month - 1]} ${Number(day)}, ${year}`,
  );
export function translateAdditionalLabel(value, translate) {
  if (value.endsWith(":")) {
    const label = translate(value.slice(0, -1));
    if (label) return label + ":";
  }
  for (const prefix of ["Error: ", "Ошибка: "]) {
    if (value.startsWith(prefix)) {
      const translated = translate(value.slice(prefix.length));
      if (translated) return "Error: " + translated;
    }
  }
  if (value.startsWith("Страховка от случайного удаления")) {
    const count = value.match(/Хранятся последние (\d+)/)?.[1] || "24";
    const days = value.match(/последних (\d+) дней/)?.[1] || "7";
    const weeks = value.match(/дней и (\d+) недель/)?.[1] || "4";
    return (
      `Protection against accidental deletion: after changes, a snapshot is saved at most once an hour. The latest ${count} snapshots are kept, plus one for each of the last ${days} days and ${weeks} weeks. No snapshot is created if nothing changed. ` +
      (value.includes("зашифрованы")
        ? "These are saved states, not hours of coverage. An additional snapshot may be created on restart or before important changes. Backups are encrypted with this device's key. Create a password-protected backup for another device or a reinstall."
        : (value.match(/Папка: (.*?)\. (?:Последняя|Копий)/)?.[1]
            ? "Folder: " +
              value.match(/Папка: (.*?)\. (?:Последняя|Копий)/)[1] +
              ". "
            : "") +
          (value.includes("Копий пока нет.")
            ? "No backups yet. "
            : "Latest backup: " +
              (value.match(
                /Последняя копия: (.*?)(?= Внешняя папка:| Пока только| Сохраняются|$)/,
              )?.[1] || "—") +
              " ") +
          (value.match(/Внешняя папка: (.*)\.$/)?.[1]
            ? "External folder: " +
              value.match(/Внешняя папка: (.*)\.$/)[1] +
              ". "
            : "") +
          (value.includes("удаление приложения удалит")
            ? "Stored inside the app only: uninstalling will delete these backups."
            : "Backups are stored outside the app."))
    );
  }
  const months = {
    янв: "Jan",
    февр: "Feb",
    мар: "Mar",
    март: "Mar",
    апр: "Apr",
    мая: "May",
    июн: "Jun",
    июл: "Jul",
    авг: "Aug",
    сент: "Sep",
    окт: "Oct",
    нояб: "Nov",
    дек: "Dec",
  };
  const date = value.match(
    /^(\d{1,2}) (янв|февр|мар|март|апр|мая|июн|июл|авг|сент|окт|нояб|дек)\.(.*)$/,
  );
  if (date)
    return (
      months[date[2]] +
      " " +
      date[1] +
      (translate(date[3]) || date[3].replace(/^ (?=\d{4}(?:\D|$))/, ", "))
    );
  const compared = (text) => comparisonWords[text] || translate(text) || text;
  // Records chosen for the assistant: names stay as the person wrote them.
  const chosenRecords = (text) =>
    text
      .split(" · ")
      .map((part) =>
        part
          .replace(/ \+ задачи$/, " + tasks")
          .replace(/^(.+): все$/, (whole, kind) =>
            translate(kind) ? translate(kind) + ": all" : whole,
          ),
      )
      .join(" · ");
  const rules = [
    // One of something reads as one: "1 set", not "1 sets".
    [
      /^1 (подход|раз|шаг|месяц|день)$/,
      (_, word) =>
        "1 " +
        { подход: "set", раз: "rep", шаг: "step", месяц: "month", день: "day" }[
          word
        ],
    ],
    [/^(\d+) (?:день|дня|дней)$/, "$1 days"],
    [/^(\d+) выполнено$/, "$1 completed"],
    // The arrow belongs to the row, not to the words before it.
    [/^(.+) ›$/, (_, text) => (translate(text) || text) + " ›"],
    [/^Показано (\d+) из (\d+)$/, "Showing $1 of $2"],
    [/^Записи (\d+)–(\d+) из (\d+)$/, "Records $1–$2 of $3"],
    [/^Доступно: (\d+) · Выбрано: (\d+)$/, "Available: $1 · Selected: $2"],
    [/^Найдено: (\d+) · Выбрано: (\d+)$/, "Found: $1 · Selected: $2"],
    [
      /^Образец: (.+) · Упражнений: (\d+)$/,
      "Source session: $1 · Exercises: $2",
    ],
    [
      /^Убрать из контекста: (.+)$/,
      (_, name) => "Remove from context: " + chosenRecords(name),
    ],
    [/^.+(?:: все| \+ задачи)(?: · .+)?$/, chosenRecords],
    [
      /^Сохранено из шаблона · (\d+) задач[аи]?$/,
      (_, count) =>
        "Added from template · " + count + (count === "1" ? " task" : " tasks"),
    ],
    [/^Сохранено в расписании на (.+)$/, "Saved to the schedule for $1"],
    [/^Сохранено в проекте «(.+)»$/, "Saved to project “$1”"],
    [/^Сохранено в задачах на (.+)$/, "Saved to tasks for $1"],
    [/^В расписании: (.+ · \d.*–\d.*)$/, "On the schedule: $1"],
    [/^(.+\d) — ещё болею$/, "$1 — still ill"],
    [/^(\d+ \/ \d+) · (?:по болезни|болезнь): (\d+)$/, "$1 · ill: $2"],
    // Must stand before the shorter rule for days with data.
    [
      /^Дней с данными: (.+) · болезнь: (\d+)\. Пропуски в эти дни не оцениваются\.$/,
      "Days with data: $1 · ill: $2. Missed goals on those days are not counted.",
    ],
    [
      /^(.+) · Период болезни: без оценки выполнения цели\.$/,
      (_, source) =>
        (translate(source) || source) +
        " · Illness period: goal completion is not assessed.",
    ],
    [
      /^Самочувствие: настроение (\d) из 5, энергия (\d) из 5, стресс (\d) из 5$/,
      "Wellbeing: mood $1 of 5, energy $2 of 5, stress $3 of 5",
    ],
    [/^([\d.,]+) ч в расписании$/, "$1 h scheduled"],
    [/^Сон ([≥<]) ([\d.,]+) ч$/, "Sleep $1 $2 h"],
    [/^Запланировано ([≥<]) ([\d.,]+) ч$/, "Scheduled $1 $2 h"],
    [
      /^Предварительное сравнение по (\d+) дням\. Связь не доказывает причину\.$/,
      "Early comparison across $1 days. This is an association, not proof of a cause.",
    ],
    [
      /^([\d\s.,]+) г · ([\d\s.,]+) ккал · Б (\S+) · Ж (\S+) · У (\S+)$/,
      (_, grams, amount, protein, fat, carbs) =>
        `${grams} g · ${caloriesText(amount)} · P ${protein} · F ${fat} · C ${carbs}`,
    ],
    [
      /^([\d\s.,]+) ккал · Б (\S+) · Ж (\S+) · У (\S+)$/,
      (_, amount, protein, fat, carbs) =>
        `${caloriesText(amount)} · P ${protein} · F ${fat} · C ${carbs}`,
    ],
    [
      /^БЖУ дают примерно ([\d\s.,]+) ккал\. Значение заметно отличается — проверьте данные; округление и состав тоже влияют\.$/,
      (_, amount) =>
        `Macros add up to about ${caloriesText(amount)}, which is noticeably different. Check the data; rounding and ingredients also matter.`,
    ],
    [
      /^([\d\s.,]+) ккал в день$/,
      (_, amount) => caloriesText(amount) + " per day",
    ],
    [/^([\d\s.,]+) мл в день$/, "$1 ml per day"],
    [/^(.+): (\d+)%\. Открыть цель$/, "$1: $2%. Open goal"],
    [
      /^К цели: (\+[\d.,]+ .+)$/,
      (_, rest) => "To goal: " + (translate(rest) || rest),
    ],
    [
      /^Изменение веса: (.+ — [\d\s.,]+ (?:кг|lb))$/,
      (_, points) => "Weight over time: " + points.replaceAll(" кг", " kg"),
    ],
    [
      /^([^:]+): доходы ([^а-яё]+), расходы ([^а-яё]+)$/i,
      "$1: income $2, expenses $3",
    ],
    [
      /^Старые записи вне остатков: (\d+)\. Их можно открыть и привязать к счёту, если хватает средств\.$/,
      "Older entries not in the balances: $1. You can open them and link them to an account if it has enough money.",
    ],
    [
      /^Текущие записи будут заменены копией от (.+)\. Перед заменой сохранится новая копия\.$/,
      "Your current records will be replaced with the backup from $1. A new backup is saved first.",
    ],
    [/^Подсказка: не длиннее (\d+) символов\.$/, "Hint: up to $1 characters."],
    [
      /^Выбран ПК: (.+)\. Сравните идентификатор на ПК и введите его код\.$/,
      "PC selected: $1. Compare the ID on the PC and enter its code.",
    ],
    [
      /^Код считан\. ПК: (.+)\. Нажмите «Подключить»\.$/,
      "Code scanned. PC: $1. Press Connect.",
    ],
    // Must stand before the shorter rule for the installed version.
    [
      /^Установлена версия (.+)\. Подлинность манифеста подтверждена\.$/,
      "Installed version $1. The manifest signature is verified.",
    ],
    [/^Версия (\d+\.\d+\.\d+)$/, "Version $1"],
    [
      /^Доступна версия (\S+)\. Откройте страницу выпуска для ручной установки\. Автоматический канал ещё не подключён\.$/,
      "Version $1 is available. Open the release page to install it yourself. Automatic installation is not set up yet.",
    ],
    [/^Версия (\d\S*) · установлена$/, "Version $1 · installed"],
    [/^Загрузка (\d\S*) · (\d+)%$/, "Downloading $1 · $2%"],
    [
      /^Новых записей: (\d+)\. Обновлено: (\d+)(?:\. Ручные записи сохранены: (\d+))?(?:\. (.+))?$/,
      (_, added, updated, kept, warnings) =>
        `New records: ${added}. Updated: ${updated}` +
        (kept ? `. Manual entries kept: ${kept}` : "") +
        (warnings || "")
          .split(/(?:^|\. )(?=Шаги |Сон |Тренировк|Нет доступа: )/)
          .filter(Boolean)
          .map((text) => ". " + (translate(text) || text))
          .join(""),
    ],
    [
      /^Сохранено событий: (\d+)\. ?(?:Не отправлено: (\d+)\. (.+))?$/,
      (_, saved, failed, errors) =>
        `Events saved: ${saved}.` +
        (failed
          ? ` Not sent: ${failed}. ` +
            errors
              .split("; ")
              .map((text) => translate(text) || text)
              .join("; ")
          : ""),
    ],
    [
      /^Добавлено: (\d+), обновлено: (\d+), сохранены ваши изменения: (\d+)\.$/,
      "Added: $1, updated: $2, your changes kept: $3.",
    ],
    [
      /^Записей: (\d+)\. События без времени сохраняются как задачи\.$/,
      "Records: $1. Events without a time are saved as tasks.",
    ],
    [
      /^Не удалено: (.+)\. Получите актуальную версию календаря\.$/,
      "Not deleted: $1. Fetch the current version of the calendar.",
    ],
    [
      /^(.+[.!?]) Записи не изменены\.$/,
      (_, reason) =>
        (translate(reason) || reason) + " Your records were not changed.",
    ],
    [/^Нет коллекции ([\w@.-]+)$/, "Collection not found: $1"],
    [
      /^Не удалось проверить копию «(.+)»: (.+)$/,
      (_, name, reason) =>
        `Could not check the backup “${name}”: ${translate(reason) || reason}`,
    ],
    [
      /^Не удалось сохранить копию перед обновлением базы, поэтому записи не изменены\. Освободите место или проверьте папку копий и нажмите «Повторить»\. (.+)$/,
      (_, reason) =>
        `Could not save a copy before updating the database, so your records were not changed. Free up space or check the backup folder and press “Retry”. ${translate(reason) || reason}`,
    ],
    [
      /^На счёте «(.+)» не хватает (\S+ \S*) для операции от (\S+) на (\S+ \S*)\. Добавьте доход или исправьте эту операцию\.$/,
      (_, account, missing, day, amount) =>
        `“${account}” is ${missing} short for the ${americanDate(day)} transaction of ${amount}. Add income or correct that transaction.`,
    ],
    [/^(\d+) → (\d+) упр\.$/, "$1 → $2 ex."],
    [
      /^Выберите файл( переноса)? до (\d+) МБ\.$/,
      (_, transfer, size) =>
        `Choose a ${transfer ? "transfer " : ""}file up to ${size} MB.`,
    ],
    // Device comparison: the title at the end belongs to the person, unless it
    // is a setting of the app itself.
    [
      /^(Конфликт|Изменение|Удаление|Новая запись) · (Настройки данных) · (Дневная цель калорий|Дневная цель воды|Валюта финансов|Мой учёт)$/,
      (_, ...words) => words.slice(0, 3).map(compared).join(" · "),
    ],
    [
      /^(Конфликт|Изменение|Удаление|Новая запись) · ([^·]+) · (.+)$/s,
      (_, change, section, title) =>
        [compared(change), compared(section), title].join(" · "),
    ],
    [/^Различается: (.+)$/, (_, field) => "Differs: " + compared(field)],
    [
      /^Доступно: ([а-я, ]+)\.$/,
      (_, types) =>
        "Available: " +
        types
          .split(", ")
          .map(
            (type) =>
              ({ шаги: "steps", сон: "sleep", тренировки: "workouts" })[type] ||
              type,
          )
          .join(", ") +
        ".",
    ],
    [
      /^Отмечено дней: (.+)\. К прошлому месяцу: (.+) балла из 5\. По записанным дням\.$/,
      "Days logged: $1. Compared with last month: $2 points out of 5. Based on logged days.",
    ],
    [/^Копий: (\d+) · последняя (.+)$/, "Backups: $1 · latest $2"],
    [
      /^Проект или область «(.+)» не существует\. Сначала создайте проект\.$/,
      "Project “$1” does not exist. Create it first.",
    ],
    [/^Набор «(.+)» сохранён\.$/, "Set “$1” saved."],
    [/^Ещё выбрано: (\d+)$/, "Also selected: $1"],
    [/^И ещё (\d+) записей этого раздела\.$/, "And $1 more from this section."],
    [/^Готово · (\d+)$/, "Done · $1"],
    [/^Подбираю обложку · (.*)$/, "Looking for a cover · $1"],
    [/^Будет отправлен запрос: (.+)$/, "This request will be sent: $1"],
    [
      /^Обложка не добавлена: (.+)$/,
      (_, reason) => "Cover not added: " + (translate(reason) || reason),
    ],
    [
      /^Микрофон недоступен: (.+)\. Распознанный текст сохранён\.$/,
      "Microphone unavailable: $1. The recognized text is kept.",
    ],
    [
      /^Недостаточно средств на счёте «(.+)» на (\S+)\. Изменение не сохранено\.$/,
      (_, account, day) =>
        `Not enough money in “${account}” on ${americanDate(day)}. The change was not saved.`,
    ],
    [
      /^Набор не записан: (.+)$/,
      (_, reason) => "The set was not saved: " + (translate(reason) || reason),
    ],
    [
      /^Диктовка прервана\. Распознанный текст сохранён\. (.+)$/,
      (_, reason) =>
        "Dictation stopped. The recognized text is kept. " +
        (translate(reason) || reason),
    ],
    [
      /^Не удалось обновить данные\. (.+)$/,
      (_, reason) =>
        "Could not refresh the data. " + (translate(reason) || reason),
    ],
    [/^Проверено: (.+)$/, "Checked: $1"],
    [/^Идентификатор ПК: (.+)$/, "PC ID: $1"],
    [/^Б (.+) · Ж (.+) · У (.+) г$/, "P $1 · F $2 · C $3 g"],
    [
      /^Б ([\d.,]+)\s*\/\s*Ж ([\d.,]+)\s*\/\s*У ([\d.,]+) г$/,
      "P $1 / F $2 / C $3 g",
    ],
    [/^(.+): ([\d, .\u00a0]+) шаг(?:а|ов)?$/, "$1: $2 steps"],
    [/^Дней с данными: (.+)$/, "Days with data: $1"],
    [/^1 тренировка$/, "1 workout"],
    [/^(\d+) тренировок$|^(\d+) тренировк[аи]$/, "$1$2 workouts"],
    [
      /^Начало дня в (.+) · питание, сон, шаги и тренировки$/,
      "Day starts at $1 · nutrition, sleep, steps and workouts",
    ],
    [/^Вес · (.+) кг · график и записи$/, "Weight · $1 kg · chart and entries"],
    [/^Вес · (.+ lb) · график и записи$/, "Weight · $1 · chart and entries"],
    [/^([+−]?[\d,.]+) кг за выбранный период$/, "$1 kg over this period"],
    [/^([+−]?[\d,.]+ lb) за выбранный период$/, "$1 over this period"],
    [
      /^Самый низкий (.+ lb) · самый высокий (.+ lb)$/,
      "Lowest $1 · highest $2",
    ],
    [
      /^Самый низкий (.+) кг · самый высокий (.+) кг$/,
      "Lowest $1 kg · highest $2 kg",
    ],
    [/^Установлена версия (.+)$/, "Installed version $1"],
    [/^(\d+) из (\d+) задач$/, "$1 of $2 tasks"],
    [/^1 запись$/, "1 entry"],
    [/^(\d+) запис(?:ь|и|ей)$/, "$1 entries"],
    [/^1 задача$/, "1 task"],
    [/^(\d+) задач[аи]?$/, "$1 tasks"],
    [/^1 событие$/, "1 event"],
    [/^(\d+) событи(?:е|я|й)$/, "$1 events"],
    [/^([\d.,]+) ч сна$/, "$1 h of sleep"],
    [
      /^Все записи и изображения, с паролем\. Последняя копия на этом устройстве: (.+)$/,
      "All records and images, password protected. Last backup on this device: $1",
    ],
    [
      /^Все записи и изображения, с паролем\. На этом устройстве копий ещё нет\.$/,
      "All records and images, password protected. No backups on this device yet.",
    ],
    [/^(\d+) месяца?$/, "$1 months"],
    [/^(\d+) ч$/, "$1 h"],
    [/^До вашей цели ещё (.+) мл$/, "$1 ml remaining to your goal"],
    [/^Добавить (.+) мл воды$/, "Add $1 ml of water"],
    [
      /^Вода (.+) из (.+) мл\. Добавить (.+) мл$/,
      "Water $1 of $2 ml. Add $3 ml",
    ],
    [/^Настроение: (\d+) из 5$/, "Mood: $1 out of 5"],
    [/^Энергия: (\d+) из 5$/, "Energy: $1 out of 5"],
    [/^Стресс: (\d+) из 5$/, "Stress: $1 out of 5"],
  ];
  for (const [pattern, replacement] of rules)
    if (pattern.test(value)) return value.replace(pattern, replacement);
  // Translate only the UI prefix; never translate the user's title after it.
  for (const [ru, en] of [
    ["Действия с записью: ", "Entry actions: "],
    ["Действия с задачей: ", "Task actions: "],
    ["Завершить задачу: ", "Complete task: "],
    ["Вернуть задачу: ", "Reopen task: "],
    ["Открыть все упражнения: ", "Open all exercises: "],
    ["Отметить тренировку: ", "Mark workout: "],
    ["Переместить упражнение: ", "Move exercise: "],
    ["Выполнить упражнение: ", "Complete exercise: "],
    ["Вернуть упражнение: ", "Reopen exercise: "],
    ["Изменить задачу: ", "Edit task: "],
    ["Назначить дату и время: ", "Schedule date and time: "],
    ["Перенести задачу: ", "Move task: "],
    ["Перетащить в расписание: ", "Drag into schedule: "],
    ["Изменить событие: ", "Edit event: "],
    ["Изменить длительность: ", "Change duration: "],
    ["Перенести время: ", "Move time: "],
    ["Этап задачи: ", "Task stage: "],
    ["Запланировано: ", "Scheduled: "],
    ["Удалить мысль: ", "Delete thought: "],
    ["Не сохранено: ", "Not saved: "],
    ["Сохранить в: ", "Save to: "],
    ["Распознано: ", "Recognized: "],
    ["Открыть: ", "Open: "],
    ["Оценить: ", "Rate: "],
    ["Убрать файл: ", "Remove file: "],
    ["Действия с мыслью: ", "Thought actions: "],
    ["Действия с операцией: ", "Transaction actions: "],
    ["Удалить категорию: ", "Delete category: "],
    ["Удалить шаблон: ", "Delete template: "],
    ["Добавить порцию: ", "Add portion: "],
    ["Изменить блюдо: ", "Edit meal: "],
    ["Удалить блюдо: ", "Delete meal: "],
    ["Удалить тренировку: ", "Delete workout: "],
    ["Вернуть в план: ", "Return to plan: "],
    ["Отметить выполненной: ", "Mark as completed: "],
    ["Удалить цель: ", "Delete goal: "],
    ["Новый результат: ", "New result: "],
    ["Открыть запись: ", "Open entry: "],
    ["Файл сохранён: ", "File saved: "],
  ])
    if (value.startsWith(ru)) return en + value.slice(ru.length);
  // Dynamic control captions combine a label with a value or formatted date.
  for (const separator of [": ", " · "]) {
    if (!value.includes(separator)) continue;
    const parts = value.split(separator),
      translated = parts.map((part) => translate(part) || part);
    if (translated.some((part, i) => part !== parts[i]))
      return translated.join(separator);
  }
  if (/\d/.test(value)) {
    const next = value.replace(/\b(\d+(?:[.,]\d+)?)\s*мл\b/gu, "$1 ml");
    // Cyrillic units have no ASCII word boundary on the right.
    const units = next
      .replace(/(\d(?:[\d\s.,]*\d)?)\s*ккал(?=\s|$|[.,/·])/gu, (_, amount) =>
        caloriesText(amount),
      )
      .replace(/(\d(?:[\d\s.,]*\d)?)\s*кг(?=\s|$|[.,/·])/gu, "$1 kg")
      .replace(/(\d(?:[\d\s.,]*\d)?)\s*г(?=\s|$|[.,/·])/gu, "$1 g")
      .replace(/(\d(?:[\d\s.,]*\d)?)\s*ч(?=\s|$|[.,/·])/gu, "$1 h")
      .replace(/(\d(?:[\d\s.,]*\d)?)\s*км(?=\s|$|[.,/·])/gu, "$1 km")
      .replace(/(\d(?:[\d\s.,]*\d)?)\s*раз(?=\s|$|[.,/·])/gu, "$1 reps")
      .replace(
        /(\d(?:[\d\s.,]*\d)?)\s*подход(?:а|ов)?(?=\s|$|[.,/·])/gu,
        "$1 sets",
      )
      .replace(
        /(\d(?:[\d\s.,]*\d)?)\s*шаг(?:а|ов)?(?=\s|$|[.,/·])/gu,
        "$1 steps",
      )
      .replace(/(\d(?:[\d\s.,]*\d)?)\s*с(?=\s|$|[.,/·])/gu, "$1 s")
      .replace(/(\d(?:[\d\s.,]*\d)?)\s*КБ(?=\s|$|[.,/·])/gu, "$1 KB")
      .replace(/(\d(?:[\d\s.,]*\d)?)\s*МБ(?=\s|$|[.,/·])/gu, "$1 MB")
      .replace(/(\d+(?:[.,]\d+)?)\s*мл(?=\s|$|[.,/])/gu, "$1 ml")
      .replace(/(\d+)\s*мин(?=\s|$|[.,/])/gu, "$1 min");
    // Other Russian words around the number mean a person's own sentence.
    if (units !== value && !/[а-яё]/i.test(units)) return units;
  }
  return null;
}

Object.assign(englishLabels, {
  пн: "Mon",
  вт: "Tue",
  ср: "Wed",
  чт: "Thu",
  пт: "Fri",
  сб: "Sat",
  вс: "Sun",
});
Object.assign(englishLabels, {
  "День начинается в полночь. Можно выбрать своё время, например 22:00.":
    "Your day starts at midnight. Choose another time if you prefer, for example 10 PM.",
  "Среднее вне болезни": "Average excluding illness",
  "+ Бег": "+ Running",
  "+ Подтягивания": "+ Pull-ups",
  "+ Приседания": "+ Squats",
  "Не удалось удалить шрифт. Попробуйте ещё раз.":
    "Could not remove the font. Please try again.",
  "Файл слишком большой.": "The file is too large.",
  "Выберите TTF, OTF, WOFF или WOFF2 размером до 5 МБ.":
    "Choose a TTF, OTF, WOFF or WOFF2 file up to 5 MB.",
  "Можно добавить до 10 шрифтов. Удалите ненужный.":
    "You can add up to 10 fonts. Remove one you no longer need.",
  "Шрифт добавлен на это устройство. На другом устройстве его нужно добавить отдельно.":
    "Font added to this device. Add it separately on your other devices.",
  "Не удалось прочитать или сохранить шрифт. Проверьте файл.":
    "Could not read or save the font. Check the file.",
  "Хранилище своих шрифтов недоступно.": "Custom font storage is unavailable.",
});
