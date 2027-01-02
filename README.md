# Orvim

<details>
<summary><strong>Читать на русском</strong></summary>

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/assets/readme/hero-mobile-ru.png" />
    <img src="docs/assets/readme/hero-ru.png" alt="Orvim. Ordo vitae meae — порядок моей жизни" width="1200" />
  </picture>
</p>

<p align="center">
  Задачи, проекты, мысли и личные записи — в одном локальном пространстве.<br />
  Основные разделы работают без аккаунта и интернета.
</p>

<p align="center">
  <a href="docs/INSTALLATION.md#windows"><img src="docs/assets/readme/windows.svg" alt="Windows" height="30" /></a>
  <a href="docs/INSTALLATION.md#android"><img src="docs/assets/readme/android.svg" alt="Android" height="30" /></a>
  <a href="docs/PRIVACY.md"><img src="docs/assets/readme/sqlite.svg" alt="Локальная SQLite" height="30" /></a>
  <a href="LICENSE"><img src="docs/assets/readme/license.svg" alt="Лицензия Apache 2.0" height="30" /></a>
</p>

<p align="center">
  <strong>Orvim 0.4.66</strong><br />
  <a href="https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Windows-x64-setup.exe"><strong>Скачать Windows EXE</strong></a> &nbsp; · &nbsp;
  <a href="https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Android-arm64.apk"><strong>Скачать Android APK</strong></a><br />
  <a href="https://github.com/Adeptus-Amohus/orvim/releases/tag/v0.4.66">Релиз</a> &nbsp; / &nbsp;
  <a href="https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/SHA256SUMS.txt">SHA-256</a> &nbsp; / &nbsp;
  <a href="docs/INSTALLATION.md">Установка и первый запуск</a> &nbsp; / &nbsp;
  <a href="https://adeptus-amohus.github.io/orvim/?lang=ru">Сайт Orvim</a> &nbsp; / &nbsp;
  <a href="https://www.youtube.com/@orvimapp">YouTube</a> &nbsp; / &nbsp;
  <a href="https://boosty.to/orvim/donate">Поддержать</a> &nbsp; / &nbsp;
  <a href="#интерфейс">Интерфейс</a> &nbsp; / &nbsp;
  <a href="#возможности">Возможности</a> &nbsp; / &nbsp;
  <a href="#разработка">Запуск</a> &nbsp; / &nbsp;
  <a href="docs/README.md">Документация</a>
</p>

## Интерфейс

Ваш день в одном окне. Расписание и задачи рядом.

<picture>
  <source media="(max-width: 740px)" srcset="site/assets/tour/home-mobile-full.webp" />
  <img src="site/assets/tour/home-desktop-full.webp" alt="Расписание и задачи на главной Orvim" width="1280" />
</picture>

<details>
<summary><strong>Мобильная версия</strong></summary>

- [Главная](site/assets/tour/home-mobile-full.webp) — Расписание и задачи рядом. Выберите день и отмечайте выполненные дела.
- [Жизнь](site/assets/tour/life-mobile-full.webp) — Отмечайте самочувствие, сон, питание и тренировки. Смотрите, как меняются ваши записи со временем.
- [Мысли](site/assets/tour/thoughts-mobile-full.webp) — Запишите мысль отдельно от списка дел. Возвращайтесь к заметкам, когда захотите развить идею.
- [Проекты](site/assets/tour/projects-mobile-full.webp) — Описание, материалы и задачи собраны в одном месте. На доске видно, что запланировано, в работе или готово.
- [База данных](site/assets/tour/database-mobile-full.webp) — Собирайте книги, фильмы и другие записи в коллекции. Добавляйте статусы, оценки и заметки.

</details>

<details>
<summary><strong>ПК-версия</strong></summary>

- [Главная](site/assets/tour/home-desktop-full.webp) — Расписание и задачи рядом. Выберите день и отмечайте выполненные дела.
- [Жизнь](site/assets/tour/life-desktop-full.webp) — Отмечайте самочувствие, сон, питание и тренировки. Смотрите, как меняются ваши записи со временем.
- [Мысли](site/assets/tour/thoughts-desktop-full.webp) — Запишите мысль отдельно от списка дел. Возвращайтесь к заметкам, когда захотите развить идею.
- [Проекты](site/assets/tour/projects-desktop-full.webp) — Описание, материалы и задачи собраны в одном месте. На доске видно, что запланировано, в работе или готово.
- [База данных](site/assets/tour/database-desktop-full.webp) — Собирайте книги, фильмы и другие записи в коллекции. Добавляйте статусы, оценки и заметки.

</details>

[Листать экраны на сайте Orvim](https://adeptus-amohus.github.io/orvim/?lang=ru#tour)

<sub>Снимки интерфейса Orvim 0.4.65 в браузере с демонстрационными записями.</sub>

## Возможности

| Раздел                     | Что внутри                                                                                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Главная**                | Расписание и задачи на выбранный день, выполнение и отмена выполнения.                                                                                       |
| **Проекты и мысли**        | Задачи проекта, материалы, самостоятельные заметки, поиск и редактирование.                                                                                  |
| **Жизнь**                  | Личный день, самочувствие, сон, питание, вода, вес, тренировки, упражнения, цели, шаги, финансы и статистика.                                                |
| **База данных**            | Пользовательские коллекции, обложки, оценки и архив завершённых дел.                                                                                         |
| **Данные и оформление**    | Зашифрованная локальная база, переносимые копии с паролем, автоматические снимки, русский и английский интерфейс, темы и звуки.                              |
| **На устройстве**          | Android-виджеты расписания/задач, мысли и питания; системный трей и настройка закрытия окна Windows.                                                         |
| **Подключения по желанию** | ИИ с вручную выбранными данными и подтверждением изменений, календарь, Health Connect, обмен между ПК и телефоном по локальной сети со сравнением изменений. |

Аккаунт Orvim не требуется. Подключённые сервисы могут требовать свои аккаунты, ключи, разрешения и оплату. Данные, отправленные сервису, обрабатываются по его условиям. [Данные и приватность](docs/PRIVACY.md).

Изменения и проверки текущего выпуска описаны в [заметках Orvim 0.4.66](docs/releases/0.4.66.md).

## Установка и сохранность данных

В версии **0.4.66** в чат с ИИ можно прикрепить выписку банка, чеки, документы и постеры, а в записях хранить любые файлы до 2 ГБ. [Заметки выпуска](docs/releases/0.4.66.md) · [Установка и обновление](docs/INSTALLATION.md).

Скачивание и инструкции доступны без аккаунта GitHub. Среда разработки для установки не нужна. Файлы находятся в [выпуске v0.4.66](https://github.com/Adeptus-Amohus/orvim/releases/tag/v0.4.66):

| Файл                                                                                                                        | Назначение                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| [Скачать Windows EXE](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Windows-x64-setup.exe) | Установщик Windows 10/11 x64; нужен WebView2. При отсутствии runtime установщик скачивает его через интернет. |
| [Скачать Android APK](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Android-arm64.apk)     | Android 7.0/API 24+, ARM64, актуальный Android WebView. Отдельных x86 и 32-битных ARM APK нет.                |

Точный исходный commit APK и EXE указан в `build-info.json` рядом со сборками. Сведения о проверках и SHA-256 входят в выпуск.

Установленные 0.4.46 и 0.4.47 с ошибкой 404 обновите вручную поверх прежней версии. Начиная с 0.4.50 обновляйтесь в приложении: **Настройки → Данные → Приложение → Проверить обновление**. Windows EXE не подписан Authenticode. Если Windows покажет предупреждение, нажмите «Подробнее», затем «Выполнить в любом случае». [Все шаги установки](docs/INSTALLATION.md).

Перед обновлением создайте и проверьте **копию с паролем** вне приватной папки приложения. **Обновление с тестовых APK до 0.4.45 требует переустановки.** До удаления тестовой установки проверьте восстановление копии на отдельном устройстве. [Безопасный переход](docs/INSTALLATION.md#переход-со-старого-тестового-apk). Следующие release APK должны сохранять новый постоянный сертификат. Windows обновляется обычным установщиком поверх прежней версии. [Копии и восстановление](docs/BACKUPS.md).

Порядок перехода с тестового APK: переносимая копия с паролем → проверка восстановления → переустановка → восстановление данных. Автоматический снимок с ключом устройства и CSV не заменяют полную переносимую копию. [Сохранение существующего ключа подписи](docs/ANDROID_SIGNING.md).

### Подделки и ответственность

Настоящий Orvim скачивается только с [официального сайта](https://adeptus-amohus.github.io/orvim/?lang=ru) и из этого репозитория. Файлы из других мест мы не проверяем: в них могли добавить вредоносный код. Orvim бесплатный и не просит данные банковской карты, коды из SMS или оплату за установку и обновление.

Orvim распространяется по лицензии [Apache-2.0](LICENSE) «как есть», без гарантий. В пределах, допустимых законом, автор не отвечает за потерю данных и другой ущерб, в том числе от поддельных или изменённых копий. Регулярно делайте резервную копию.

## Разработка

Orvim использует **Tauri 2**, **React 19**, **JavaScript/TypeScript**, **Vite** и **Rust**. Нативное хранилище — SQLite/SQLCipher; Android-часть использует также Kotlin и Gradle. Зависимости закреплены `package-lock.json` и `src-tauri/Cargo.lock`.

Для Windows нужны Node.js **22.12+** (в CI используется 24), npm, Rust stable с MSVC, C++ Build Tools с Windows SDK и WebView2. Команды выполняются из корня репозитория:

```powershell
npm ci
npm run desktop:dev
```

Просмотр в браузере:

```powershell
npm run dev
```

Vite использует порт 1420. Браузерный режим хранит отдельные данные в IndexedDB и не подтверждает работу нативных функций EXE/APK.

### Android

Android требует **JDK 21**, SDK Platform 36, Build Tools 35.0.0 и 36.0.0, NDK и переменные `JAVA_HOME`, `ANDROID_HOME`, `NDK_HOME`:

```powershell
npm run android:check
npm run android:dev -- --host 127.0.0.1
```

Полная настройка, эмулятор, USB и APK: [ANDROID.md](docs/ANDROID.md). Инструкции используют окружение разработчика; .artifacts не требуется.

## Проверки и сборки

<details>
<summary><strong>Команды проверки и сборки Windows / Android</strong></summary>

```powershell
npm run format:check
npm run build
npm run test:ui
npm run rust:fmt
npm run rust:check
npm run rust:lint
npm run rust:test
npm run licenses:check
node scripts/verify-site.mjs
node scripts/verify-doc-links.mjs
```

```powershell
npm run desktop:build
npm run tauri -- build --bundles nsis
npm run android:build -- --apk --target aarch64 --ci
```

`desktop:build` создаёт EXE без установщика. Android release APK подписывается постоянным ключом. Подробности проверки файлов доступны в [отчёте выпуска](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Verification.md) и [GitHub CI](https://github.com/Adeptus-Amohus/orvim/actions). [Разработка](docs/DEVELOPMENT.md), [порядок выпуска](docs/RELEASING.md).

DOM-тесты используют синтетические сервисы. Обновление на 0.4.66 проверено на Motorola moto g84 5G. Все OEM-лаунчеры, чистая Windows без WebView2 и внешние интеграции отдельно не проверялись. См. [заметки выпуска 0.4.66](docs/releases/0.4.66.md).

</details>

## Структура

<details>
<summary><strong>Как устроен репозиторий</strong></summary>

```text
src/app/                     React/Tauri оболочка
src/features/workspace/      основной интерфейс, логика, адаптеры
src/assets/                  шрифты и исходники значков
src-tauri/src/               IPC, SQLite, копии, обмен, подключения
src-tauri/migrations/        миграции SQLite
src-tauri/gen/android/       Gradle, Kotlin, ресурсы и wrapper
tests/                       DOM, данные, браузерные сценарии
scripts/                     среда, лицензии, подготовка ресурсов
docs/                        инструкции, архитектура и история
site/                        сайт GitHub Pages
distribution/                происхождение и проверки готовых файлов
third-party/                 сторонние лицензии и уведомления
```

Интерфейс запускается через src/app/FullApp.tsx; текущая модель описана в [архитектуре](docs/ARCHITECTURE.md). Идентификатор local.lifeos.client и старые технические имена остаются для совместимости установок и копий.

Статистика языков зависит от фактического состава файлов: прежний публичный репозиторий содержал только HTML/CSS/JS сайта; теперь учитываются также JavaScript/TypeScript приложения, Rust, Kotlin, тесты и инструменты. Атрибуты Linguist ради процентов не меняются. [Состав файлов](docs/REPOSITORY.md#языки-и-состав-файлов).

</details>

## Документация и участие

| Для пользователя                              | Для разработчика                        |
| --------------------------------------------- | --------------------------------------- |
| [Данные и приватность](docs/PRIVACY.md)       | [Архитектура](docs/ARCHITECTURE.md)     |
| [Копии и восстановление](docs/BACKUPS.md)     | [Настройка Android](docs/ANDROID.md)    |
| [Синхронизация](docs/SYNC_0_4.md)             | [Участие в проекте](CONTRIBUTING.ru.md) |
| [Health Connect](docs/HEALTH_CONNECT.md)      | [Безопасность](SECURITY.ru.md)          |
| [Обновления](docs/INSTALLATION.md#обновление) | [История изменений](CHANGELOG.md)       |

[Открыть всю документацию →](docs/README.md)

### Обратная связь

[Напишите автору](mailto:a.baimurzinov1@gmail.com), если хотите задать вопрос или поделиться отзывом. Для [сообщения об ошибке на GitHub](https://github.com/Adeptus-Amohus/orvim/issues/new?template=bug.yml) понадобится аккаунт. Укажите версию Orvim, версию Windows или Android и шаги, на которых возникает ошибка. Личные записи, копии базы и ключи оставляйте за пределами публичного отчёта. [Как отправить отзыв](CONTRIBUTING.ru.md#отзывы-и-сообщения-об-ошибках).

### Поддержать проект

Orvim бесплатный. Если он вам помогает, [поддержите разработку на Boosty](https://boosty.to/orvim/donate) любой суммой. Поддержка добровольная и ничего дополнительно не открывает. Для доната понадобится войти в Boosty.

## Лицензия

Собственный код, документация и оригинальные ресурсы проекта распространяются под **Apache-2.0**, кроме компонентов с отдельно указанными условиями. См. [LICENSE](LICENSE), [NOTICE](NOTICE) и [разбор лицензий](docs/LICENSES.md). Шрифты сохраняют SIL OFL 1.1; зависимости и пользовательские материалы не перелицензируются.

Полные сторонние тексты: [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt). Подготовка и проверка: `npm run licenses:generate` и `npm run licenses:check`; область покрытия описана в [third-party/README.md](third-party/README.md).

</details>

<p align="center">
  <picture>
    <source media="(max-width: 600px)" srcset="docs/assets/readme/hero-mobile.png" />
    <img src="docs/assets/readme/hero.png" alt="Orvim. Ordo vitae meae — the order of my life" width="1200" />
  </picture>
</p>

<p align="center">
  Orvim is a personal planner and journal for Windows and Android.<br />
  See your schedule and tasks together, organize projects, capture ideas, and keep records of daily life.<br />
  Core features work offline and without an Orvim account.
</p>

<p align="center">
  <a href="docs/INSTALLATION.en.md#windows"><img src="docs/assets/readme/windows.svg" alt="Windows" height="30" /></a>
  <a href="docs/INSTALLATION.en.md#android"><img src="docs/assets/readme/android.svg" alt="Android" height="30" /></a>
  <a href="docs/PRIVACY.en.md#what-stays-on-your-device"><img src="docs/assets/readme/sqlite.svg" alt="Local SQLite database" height="30" /></a>
  <a href="LICENSE"><img src="docs/assets/readme/license.svg" alt="Apache 2.0 license" height="30" /></a>
</p>

<p align="center">
  <strong>Orvim 0.4.66</strong><br />
  <a href="https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Windows-x64-setup.exe"><strong>Download for Windows (EXE)</strong></a> &nbsp; · &nbsp;
  <a href="https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Android-arm64.apk"><strong>Download for Android (APK)</strong></a><br />
  <a href="https://github.com/Adeptus-Amohus/orvim/releases/tag/v0.4.66">Release</a> &nbsp; / &nbsp;
  <a href="https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/SHA256SUMS.txt">SHA-256 checksums</a> &nbsp; / &nbsp;
  <a href="docs/INSTALLATION.en.md">Installation guide</a> &nbsp; / &nbsp;
  <a href="https://adeptus-amohus.github.io/orvim/?lang=en">Website</a> &nbsp; / &nbsp;
  <a href="https://www.youtube.com/@orvimapp">YouTube</a> &nbsp; / &nbsp;
  <a href="https://ko-fi.com/orvim">Support</a> &nbsp; / &nbsp;
  <a href="#interface">Interface</a> &nbsp; / &nbsp;
  <a href="#features">Features</a> &nbsp; / &nbsp;
  <a href="#feedback">Feedback</a>
</p>

## Interface

Your day at a glance. See your schedule and tasks together.

<picture>
  <source media="(max-width: 740px)" srcset="site/assets/tour/home-mobile-en-full.webp" />
  <img src="site/assets/tour/home-desktop-en-full.webp" alt="Schedule and tasks on Orvim Home" width="1280" />
</picture>

<details>
<summary><strong>Mobile version</strong></summary>

- [Home](site/assets/tour/home-mobile-en-full.webp) — See your schedule and tasks together. Pick a date and check off tasks as you go.
- [Life](site/assets/tour/life-mobile-en-full.webp) — Log how you feel, your sleep, meals, and workouts. Look back at your records over time.
- [Thoughts](site/assets/tour/thoughts-mobile-en-full.webp) — Capture a thought outside your task list. Come back to your notes when you want to develop an idea.
- [Projects](site/assets/tour/projects-mobile-en-full.webp) — Keep the brief, reference materials, and tasks together. The board shows what’s planned, in progress, and done.
- [Database](site/assets/tour/database-mobile-en-full.webp) — Organize books, films, and other records into collections. Add statuses, ratings, and notes.

</details>

<details>
<summary><strong>Desktop version</strong></summary>

- [Home](site/assets/tour/home-desktop-en-full.webp) — See your schedule and tasks together. Pick a date and check off tasks as you go.
- [Life](site/assets/tour/life-desktop-en-full.webp) — Log how you feel, your sleep, meals, and workouts. Look back at your records over time.
- [Thoughts](site/assets/tour/thoughts-desktop-en-full.webp) — Capture a thought outside your task list. Come back to your notes when you want to develop an idea.
- [Projects](site/assets/tour/projects-desktop-en-full.webp) — Keep the brief, reference materials, and tasks together. The board shows what’s planned, in progress, and done.
- [Database](site/assets/tour/database-desktop-en-full.webp) — Organize books, films, and other records into collections. Add statuses, ratings, and notes.

</details>

[Open the interactive gallery on the Orvim website](https://adeptus-amohus.github.io/orvim/?lang=en#tour)

<sub>Orvim 0.4.65 interface captured in a browser with sample records.</sub>

## Features

| Where                     | What you can do                                                                                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Home**                  | Pick a date, see your schedule and tasks together, and mark tasks complete or reopen them.                                                                                                  |
| **Projects and Thoughts** | Keep project tasks and reference materials together, or jot down ideas separately. Search and edit your records.                                                                            |
| **Life**                  | Log wellbeing, sleep, meals, water, weight, workouts, exercises, goals, steps, and finances. Review your statistics over time.                                                              |
| **Database**              | Build your own collections with covers and ratings, and browse archived tasks.                                                                                                              |
| **Data and appearance**   | Use a locally encrypted database, create portable backups protected by a password, and choose English or Russian, themes, and sounds.                                                       |
| **On your device**        | Add Android widgets for your schedule and tasks, thoughts, or nutrition. On Windows, choose whether closing the window keeps Orvim in the system tray.                                      |
| **Optional connections**  | Connect an AI provider, calendar, or Health Connect, or sync your PC and phone over a local network. Choose the records you share with AI and review proposed changes before applying them. |

External services can require their own account, API key, permissions, or payment. Their terms apply to data you send them. [How Orvim handles your data](docs/PRIVACY.en.md).

## Installation and backups

In **0.4.66**, you can attach bank statements, receipts, documents and posters to the AI chat, and keep any files up to 2 GB in your entries.

You can download and install Orvim without a GitHub account or a development environment.

| Download                                                                                                            | Requirements                                                                               |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [Windows EXE](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Windows-x64-setup.exe) | Windows 10 or 11 (x64). If WebView2 is missing, the installer downloads it from Microsoft. |
| [Android APK](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Orvim-0.4.66-Android-arm64.apk)     | Android 7.0 (API 24) or later, an ARM64 device, and an up-to-date Android WebView.         |

Open the downloaded file and follow the installation prompts. The EXE is unsigned: if Windows shows a warning, click **More info**, then **Run anyway**. On Android, turn on **Allow from this source** if your phone asks. After installation, open **Home** to add your first task. [Installation and first launch](docs/INSTALLATION.en.md).

**Updating?** Before installing a new version, create an encrypted backup outside the app folder and test that you can restore it. If **Check GitHub** returns a 404 in 0.4.46 or 0.4.47, install 0.4.66 manually over the current release. Android 0.4.49 also requires a one-time manual update. Starting with 0.4.50, update inside the app: **Settings → Data → Application → Check for updates**. [Release notes](docs/releases/0.4.66.en.md) · [Backups and recovery](docs/BACKUPS.en.md).

**Coming from a test APK up to 0.4.45?** Android requires a reinstall because the release APK uses a different signing certificate. Before uninstalling, save a portable password-protected backup and confirm that it restores successfully on another device or installation. Automatic device-key backups and CSV exports cannot replace it. [Upgrade from an older test APK](docs/INSTALLATION.en.md#migrating-from-an-older-test-apk) · [Backups and recovery](docs/BACKUPS.en.md).

The exact source commit for the APK and EXE is recorded in `build-info.json` beside the packages, together with build provenance and SHA-256 checksums.

### Fakes and liability

Genuine Orvim is available only from the [official site](https://adeptus-amohus.github.io/orvim/?lang=en) and this repository. We do not check files from anywhere else: malicious code may have been added to them. Orvim is free and does not ask for bank card details, SMS codes, or payment for installation or updates.

Orvim is distributed under the [Apache-2.0](LICENSE) license “as is”, without warranties. To the extent permitted by law, the author is not liable for data loss or other damage, including damage from fake or modified copies. Back up your data regularly.

## Development

Orvim uses **Tauri 2**, **React 19**, **JavaScript/TypeScript**, **Vite**, and **Rust**. The installed app uses SQLite/SQLCipher. Android also uses Kotlin and Gradle. Dependency versions are pinned in `package-lock.json` and `src-tauri/Cargo.lock`.

On Windows, install Node.js **22.12+** (CI uses 24), npm, stable Rust with the MSVC toolchain, C++ Build Tools with the Windows SDK, and WebView2. Run these commands from the repository root:

```powershell
npm ci
npm run desktop:dev
```

To preview the app in a browser:

```powershell
npm run dev
```

Vite uses port 1420. The browser preview keeps separate data in IndexedDB and does not exercise the native features of the EXE or APK.

### Android

Android development requires **JDK 21**, SDK Platform 36, Build Tools 35.0.0 and 36.0.0, the NDK, and the `JAVA_HOME`, `ANDROID_HOME`, and `NDK_HOME` environment variables.

```powershell
npm run android:check
npm run android:dev -- --host 127.0.0.1
```

The [Android developer guide (Russian)](docs/ANDROID.md) covers setup, the emulator, USB, and APK builds. The instructions use your developer environment and do not require `.artifacts`.

## Checks and builds

<details>
<summary><strong>Windows and Android verification and build commands</strong></summary>

```powershell
npm run format:check
npm run build
npm run test:ui
npm run rust:fmt
npm run rust:check
npm run rust:lint
npm run rust:test
npm run licenses:check
node scripts/verify-site.mjs
node scripts/verify-doc-links.mjs
```

```powershell
npm run desktop:build
npm run tauri -- build --bundles nsis
npm run android:build -- --apk --target aarch64 --ci
```

`desktop:build` produces a standalone EXE. Release APKs use Orvim’s persistent Android signing key. See the [published verification report](https://github.com/Adeptus-Amohus/orvim/releases/download/v0.4.66/Verification.md), [GitHub CI](https://github.com/Adeptus-Amohus/orvim/actions), [development guide (Russian)](docs/DEVELOPMENT.md), and [release process (Russian)](docs/RELEASING.md).

DOM tests use simulated services. The 0.4.66 APK was tested on a Motorola moto g84 5G. Release testing did not cover every Android launcher, a clean Windows machine without WebView2, or live accounts for optional integrations. See the [0.4.66 release notes](docs/releases/0.4.66.en.md) and the verification report for the scope of the native checks.

</details>

## Repository layout

<details>
<summary><strong>Source, documentation, and distribution files</strong></summary>

```text
src/app/                     React/Tauri app shell
src/features/workspace/      Main interface, logic, and adapters
src/assets/                  Fonts and icon source assets
src-tauri/src/               IPC, SQLite, backups, transfers, and integrations
src-tauri/migrations/        SQLite migrations
src-tauri/gen/android/       Gradle, Kotlin, resources, and wrapper
tests/                       DOM, data, and browser tests
scripts/                     Tooling, licenses, and asset preparation
docs/                        Guides, architecture, and project history
site/                        GitHub Pages website
distribution/                Build provenance and verification
third-party/                 Third-party licenses and notices
```

The UI starts in `src/app/FullApp.tsx`. The app ID `local.lifeos.client` and some older internal names remain for compatibility with existing installations and backups. See [Architecture (Russian)](docs/ARCHITECTURE.md) and [Repository contents (Russian)](docs/REPOSITORY.md#языки-и-состав-файлов).

</details>

## Documentation and contributing

| Using Orvim                                                                                                 | Working on Orvim                                         |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| [Installation and first launch](docs/INSTALLATION.en.md)                                                    | [Architecture (Russian)](docs/ARCHITECTURE.md)           |
| [Data and privacy](docs/PRIVACY.en.md)                                                                      | [Android development (Russian)](docs/ANDROID.md)         |
| [Backups and recovery](docs/BACKUPS.en.md)                                                                  | [Contributing](CONTRIBUTING.md#contributing-to-orvim)    |
| [Sync](docs/SYNC_0_4.en.md) and [Health Connect](docs/HEALTH_CONNECT.en.md)                                 | [Security policy](SECURITY.md#reporting-a-vulnerability) |
| [Updates](docs/INSTALLATION.en.md#updates-and-verification) and [release notes](docs/releases/0.4.66.en.md) | [Changelog (Russian)](CHANGELOG.md)                      |

[Browse the documentation](docs/README.en.md).

### Feedback

[Email the maintainer](mailto:a.baimurzinov1@gmail.com) to ask a question or share feedback. You can also [report a bug on GitHub](https://github.com/Adeptus-Amohus/orvim/issues/new?template=bug-en.yml) with a GitHub account. Include your Orvim version, Windows or Android version, and the steps to reproduce it. Leave personal records, backups, and keys out of public reports. [How to send feedback](CONTRIBUTING.md#feedback-and-bug-reports).

### Support the project

Orvim is free. If it helps you, you can [support it on Ko-fi](https://ko-fi.com/orvim) with any amount, using PayPal or a card. [Boosty](https://boosty.to/orvim/donate) works too, but asks you to sign in. Support is voluntary and does not unlock anything extra.

## License

Orvim’s own code, documentation, and original assets are under **Apache-2.0**, except where separate terms are noted. See [LICENSE](LICENSE), [NOTICE](NOTICE), and [license details (Russian)](docs/LICENSES.md). Fonts retain their SIL OFL 1.1 terms. Dependencies and user content keep their own terms.

See [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt) for third-party license texts. Run `npm run licenses:generate` and `npm run licenses:check` to generate and verify the inventory. [Third-party license coverage (Russian)](third-party/README.md).
