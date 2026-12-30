# Todo Bot

**Try it in Telegram: [@AgendaMyBot](https://t.me/AgendaMyBot)**

Home page: https://gregory812.github.io/todo-bot/

[English](#english) · [Русский](#русский)

## English

A personal to-do list in Telegram: a Mini App plus chat commands. Plain Node.js, no npm dependencies, interface in English, Russian and Ukrainian.

<table>
  <tr>
    <td width="25%" valign="top"><img src="docs/check-en.gif" alt="A finished task gets fireworks; the bigger the task, the bigger the show."><br><sub>A finished task gets fireworks; the bigger the task, the bigger the show.</sub></td>
    <td width="25%" valign="top"><img src="docs/drag-en.gif" alt="Drag a task and rest it on another to make it a subtask."><br><sub>Drag a task and rest it on another to make it a subtask.</sub></td>
    <td width="25%" valign="top"><img src="docs/fold-en.gif" alt="A tap on a name folds and unfolds its subtasks."><br><sub>A tap on a name folds and unfolds its subtasks.</sub></td>
    <td width="25%" valign="top"><img src="docs/days-en.gif" alt="Tap the date to open any day from the calendar."><br><sub>Tap the date to open any day from the calendar.</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="25%" valign="top"><img src="docs/list-en.png" alt="The list: subtasks, times and repeating tasks."><br><sub>The list: subtasks, times and repeating tasks.</sub></td>
    <td width="25%" valign="top"><img src="docs/dark-en.png" alt="The dark theme."><br><sub>The dark theme.</sub></td>
    <td width="25%" valign="top"><img src="docs/places-en.png" alt="“+” shows where a new task can go, coloured by level."><br><sub>“+” shows where a new task can go, coloured by level.</sub></td>
    <td width="25%" valign="top"><img src="docs/task-en.png" alt="A task opens right in the list, with its description."><br><sub>A task opens right in the list, with its description.</sub></td>
  </tr>
  <tr>
    <td width="25%" valign="top"><img src="docs/repeat-en.png" alt="Repeats, date, time and advance reminders."><br><sub>Repeats, date, time and advance reminders.</sub></td>
    <td width="25%" valign="top"><img src="docs/calendar-en.png" alt="The calendar shows how much was done each day."><br><sub>The calendar shows how much was done each day.</sub></td>
    <td width="25%" valign="top"><img src="docs/search-en.png" alt="Search over the list and the history."><br><sub>Search over the list and the history.</sub></td>
    <td width="25%" valign="top"><img src="docs/stats-en.png" alt="Statistics: streaks and activity."><br><sub>Statistics: streaks and activity.</sub></td>
  </tr>
  <tr>
    <td width="25%" valign="top"><img src="docs/tips-en.png" alt="Advice and your own notes."><br><sub>Advice and your own notes.</sub></td>
    <td width="25%" valign="top"><img src="docs/settings-en.png" alt="The look and behaviour are set up to taste."><br><sub>The look and behaviour are set up to taste.</sub></td>
    <td width="25%" valign="top"><img src="docs/checks-en.png" alt="36 checkbox styles."><br><sub>36 checkbox styles.</sub></td>
  </tr>
</table>

### Features

- Tasks with subtasks (up to three nested levels), descriptions, drag and drop, undo and redo
- Repeating tasks (every 1–7 days, on weekdays or days of the month) with a countdown to the next turn, dates, times and chat reminders, pause; an unfinished monthly task stays in the list until it is done
- History of past days and planning of future days
- Search over tasks and history, advance reminders (10 minutes, an hour or a day) and an optional morning summary
- A 🕒 button shows when each done task was checked
- The list in the chat can be full or follow the collapsed tasks of the app
- Music search for a task in YouTube Music and AI help in Google search
- 36 checkbox styles, a soft app background (can be turned off), an optional dancing mascot
- Advice and your own notes: built-in advice is shown one at a time in random order, notes are reordered by dragging; the bot also sends both to the chat on schedule or after you have been away (can be turned off)
- Automatic and manual backups sent to the chat, restore from a file
- Encrypted database, sync between devices

### Requirements

- Node.js 22.13 or newer
- A bot token from [@BotFather](https://t.me/BotFather)
- An HTTPS address that leads to the server (needed for the Mini App)

### Installation

1. Get the code: `git clone https://github.com/gregory812/todo-bot.git`
2. Copy `config.example.json` to `config.json` and fill it in.
3. Generate the database key and put it into `DATA_KEY`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Run `npm start`. There is nothing to install.

| Setting | Meaning |
|---|---|
| `BOT_TOKEN` | Token from BotFather |
| `WEBAPP_URL` | Public HTTPS address of the Mini App |
| `TIMEZONE` | Default time zone, e.g. `Europe/Kyiv` |
| `ADMIN_ID` | Your Telegram ID (send `/id` to the bot); feedback goes there. Optional |
| `DATA_KEY` | 64 hex characters, the encryption key |

`BOT_TOKEN`, `WEBAPP_URL`, `ADMIN_ID` and `DATA_KEY` can also be set as environment variables. The port is taken from `SERVER_PORT` or `PORT` (default 3000). `MYMEMORY_EMAIL` (optional variable) is passed to the translation service. Each user may send it up to 1000 characters a day.

**On [bot-hosting.net](https://bot-hosting.net/):** create a Node.js server (version 22.13+), upload the project files, create `config.json`, set `server.js` as the start file and start the server. Point `WEBAPP_URL` to an HTTPS address that leads to the server port.

### Maintenance

- **Update:** stop the bot, replace the code, start it again. Keep `config.json` and `tasks.db*`.
- **Server backup:** stop the bot and copy `tasks.db*`. Keep a copy of `DATA_KEY` somewhere else: without it the database cannot be read.
- **Daily copy:** the running bot writes `backup/tasks.db` once a day, if the disk has room. To recover from it, stop the bot, move `tasks.db*` aside (do not delete), copy `backup/tasks.db` to `tasks.db` and start. Changes made after the copy are lost. It is on the same disk, so it does not replace a copy kept elsewhere.
- **Copy in Telegram:** with `ADMIN_ID` set, every new daily copy is also sent to the owner: seven messages, one per day of the week, updated in place. To recover, download the file, name it `tasks.db` and follow the steps above. Telegram accepts up to 50 MB from a bot.
- **History compression:** the history is stored compressed, one record per week. After an update from an earlier version the bot converts the old records in the background and then shrinks the database. Earlier versions do not see the converted history, so before that update stop the bot and save a copy of `tasks.db*` outside the server.
- **Lost key:** stop the bot, move `tasks.db*` aside (do not delete), set a new key and start. Users restore their data by sending the bot their last backup file.
- **Mascot:** the model is `public/mascot.glb` (animations from [Mixamo](https://www.mixamo.com/)). Without it a built-in figure dances. While it dances, the letters of the task name fall off the wall to the floor, and the line is struck through after the dance; when a mark is taken off, they fly back up. `LETTERS` in `public/js/effects.js` brings back the earlier way. The three.js files are kept in `public/vendor/`.
- **Deployed version:** after an update restart the server and compare the build number in the settings (⚙) with `git log -1 --oneline`.
- **Code:** `server.js` starts the bot; the server modules are in `src/`, the Mini App is in `public/`.
- **Tests:** `npm test`
- **Browser tests:** the main actions in the past, today and the future, tapped in a real browser. Once: `npm install --no-save playwright-core`, then `npm run test:browser`. It uses the installed Chrome or Edge.

Never commit `config.json` or the database.

### Using the bot

Send `/start`, then open the app with the button next to the message field.

| Command | Action |
|---|---|
| `/add Buy bread tomorrow 18:00` | Add a task. Date and time are optional: `today`, `tomorrow`, `on friday`, `25.01` |
| `/list`, `/listpc` | Today’s list for a phone or a PC |
| `/find bread` | Search the list and the history |
| `/backup` | Get a backup file |
| `/feedback text` | Message the bot author (they see your name) |
| `/help` | Full help |
| `/id` | Your Telegram ID |
| `/stats` | Your statistics. The owner (`ADMIN_ID`) also sees the number of other users, their activity and tasks, with a button for new user messages |

In the app:

- Tap a checkbox to complete a task. Tap a name to collapse or expand the subtasks (a task without them opens its editor, or nothing happens, as chosen in `⚙`). The task settings button at the right edge opens the editor: edit the name and description or copy their text, pause or delete the task, or find music; while nothing is changed, its confirm button opens all the settings; a long press on the task settings button opens them at once. In `⚙` the earlier way can be chosen instead: a tap on a name opens the editor, the task settings button opens all the settings. Opening the editor also shows where a new task can go around it (can be turned off in `⚙`); the color of a place tells the level of the new task, by hue or brightness, even, fading along the row or as a gradient running through the levels, as chosen in `⚙`. The `+` next to each task can be hidden there too; one of the two always stays on. A description is added in the task settings; a task without one has no field for it in the editor.
- The task settings set pause, repeat, date and time, and duplicates the task.
- Drag a task (on a phone, hold first). Zone 1 is the top level, zone 2 the second, the right part places freely; hover over a task to make a subtask.
- To move without dragging, tap `≡`, long-press `+` or use the move button in the task settings, then tap the place. The subtasks move along.
- `+` adds a task, `↶ ↷` undo and redo, a swipe on the top panel switches days, a tap on the date opens the calendar, `⚙` opens the settings.

Forward a message to the bot to make it a task. A reminder has the buttons to complete the task, to be reminded in an hour or to move it to tomorrow.

To restore, send the bot a backup `.json` file and confirm.

### Privacy

The database is encrypted with AES-256-GCM, but whoever runs the server can read the data. **Backup files are not encrypted.** A music search sends the query to YouTube Music, AI help sends the task names to Google; with translation turned on, task names also go to MyMemory. Do not use it for personal tasks.

---

## Русский

**Попробовать в Telegram: [@AgendaMyBot](https://t.me/AgendaMyBot)**

Страница бота: https://gregory812.github.io/todo-bot/

Личный список дел в Telegram: Mini App и команды в чате. Чистый Node.js без npm-зависимостей, интерфейс на русском, украинском и английском.

<table>
  <tr>
    <td width="25%" valign="top"><img src="docs/check-ru.gif" alt="Выполненное дело встречает салют: чем крупнее дело, тем ярче."><br><sub>Выполненное дело встречает салют: чем крупнее дело, тем ярче.</sub></td>
    <td width="25%" valign="top"><img src="docs/drag-ru.gif" alt="Перетащите дело и задержите над другим, чтобы сделать подзадачей."><br><sub>Перетащите дело и задержите над другим, чтобы сделать подзадачей.</sub></td>
    <td width="25%" valign="top"><img src="docs/fold-ru.gif" alt="Нажатие на название сворачивает и раскрывает подзадачи."><br><sub>Нажатие на название сворачивает и раскрывает подзадачи.</sub></td>
    <td width="25%" valign="top"><img src="docs/days-ru.gif" alt="Нажмите на дату и откройте любой день из календаря."><br><sub>Нажмите на дату и откройте любой день из календаря.</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="25%" valign="top"><img src="docs/list-ru.png" alt="Список: подзадачи, время и повторяющиеся дела."><br><sub>Список: подзадачи, время и повторяющиеся дела.</sub></td>
    <td width="25%" valign="top"><img src="docs/dark-ru.png" alt="Тёмная тема."><br><sub>Тёмная тема.</sub></td>
    <td width="25%" valign="top"><img src="docs/places-ru.png" alt="«+» показывает, куда поставить новое дело; уровни различаются цветом."><br><sub>«+» показывает, куда поставить новое дело; уровни различаются цветом.</sub></td>
    <td width="25%" valign="top"><img src="docs/task-ru.png" alt="Дело открывается прямо в списке, вместе с описанием."><br><sub>Дело открывается прямо в списке, вместе с описанием.</sub></td>
  </tr>
  <tr>
    <td width="25%" valign="top"><img src="docs/repeat-ru.png" alt="Повторы, дата, время и напоминание заранее."><br><sub>Повторы, дата, время и напоминание заранее.</sub></td>
    <td width="25%" valign="top"><img src="docs/calendar-ru.png" alt="Календарь показывает, сколько сделано за каждый день."><br><sub>Календарь показывает, сколько сделано за каждый день.</sub></td>
    <td width="25%" valign="top"><img src="docs/search-ru.png" alt="Поиск по списку и истории."><br><sub>Поиск по списку и истории.</sub></td>
    <td width="25%" valign="top"><img src="docs/stats-ru.png" alt="Статистика: серии дней и активность."><br><sub>Статистика: серии дней и активность.</sub></td>
  </tr>
  <tr>
    <td width="25%" valign="top"><img src="docs/tips-ru.png" alt="Советы и ваши заметки."><br><sub>Советы и ваши заметки.</sub></td>
    <td width="25%" valign="top"><img src="docs/settings-ru.png" alt="Вид и поведение настраиваются под себя."><br><sub>Вид и поведение настраиваются под себя.</sub></td>
    <td width="25%" valign="top"><img src="docs/checks-ru.png" alt="36 стилей галочки."><br><sub>36 стилей галочки.</sub></td>
  </tr>
</table>

### Возможности

- Дела с подзадачами (до трёх уровней вложенности), описаниями, перетаскиванием, отменой и повтором действий
- Кнопка 🕒 показывает, во сколько отмечено каждое выполненное дело
- Список в чате может быть полным или повторять свёрнутые дела приложения
- Повторы (каждые 1–7 дней, по дням недели или месяца) с отсчётом до следующего раза, даты, время и напоминания в чат, пауза; невыполненное месячное дело остаётся в списке до выполнения
- История прошлых дней и планирование будущих
- Поиск по делам и истории, напоминания заранее (за 10 минут, час или день) и утренняя сводка по желанию
- Поиск музыки к делу в YouTube Music и помощь ИИ в поиске Google
- 36 стилей галочки, танцующий маскот (по желанию)
- Советы и свои заметки: встроенные советы листаются по одному в случайном порядке, порядок заметок меняется перетаскиванием; бот присылает и те и другие в чат по расписанию или после долгого отсутствия (отключается)
- Автоматический и ручной бэкап в чат, восстановление из файла
- Зашифрованная база, синхронизация между устройствами

### Что нужно

- Node.js 22.13 или новее
- Токен бота от [@BotFather](https://t.me/BotFather)
- HTTPS-адрес, ведущий на сервер (нужен для Mini App)

### Установка

1. Получите код: `git clone https://github.com/gregory812/todo-bot.git`
2. Скопируйте `config.example.json` в `config.json` и заполните.
3. Создайте ключ базы и впишите его в `DATA_KEY`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Запустите `npm start`. Устанавливать ничего не нужно.

| Параметр | Значение |
|---|---|
| `BOT_TOKEN` | Токен от BotFather |
| `WEBAPP_URL` | Публичный HTTPS-адрес Mini App |
| `TIMEZONE` | Часовой пояс по умолчанию, например `Europe/Kyiv` |
| `ADMIN_ID` | Ваш Telegram ID (отправьте боту `/id`), туда приходят отзывы. Необязательно |
| `DATA_KEY` | 64 hex-символа, ключ шифрования |

`BOT_TOKEN`, `WEBAPP_URL`, `ADMIN_ID` и `DATA_KEY` можно задать и переменными окружения. Порт берётся из `SERVER_PORT` или `PORT` (по умолчанию 3000). Необязательная переменная `MYMEMORY_EMAIL` передаётся сервису перевода. Каждый пользователь может отправить на перевод до 1000 символов в сутки.

**На [bot-hosting.net](https://bot-hosting.net/):** создайте сервер Node.js (версия 22.13+), загрузите файлы проекта, создайте `config.json`, укажите `server.js` стартовым файлом и запустите. В `WEBAPP_URL` впишите HTTPS-адрес, ведущий на порт сервера.

### Обслуживание

- **Обновление:** остановите бота, замените код и запустите снова. `config.json` и `tasks.db*` не трогайте.
- **Копия на сервере:** остановите бота и скопируйте `tasks.db*`. Копию `DATA_KEY` храните отдельно: без него базу не прочитать.
- **Ежедневная копия:** работающий бот раз в сутки пишет `backup/tasks.db`, если на диске есть место. Чтобы восстановиться из неё, остановите бота, перенесите `tasks.db*` в другое место (не удаляйте), скопируйте `backup/tasks.db` в `tasks.db` и запустите. Изменения после копии будут потеряны. Она лежит на том же диске и не заменяет копию в другом месте.
- **Копия в Telegram:** если задан `ADMIN_ID`, каждая новая ежедневная копия отправляется и владельцу: семь сообщений по дням недели, файл в них обновляется. Чтобы восстановиться, скачайте файл, назовите его `tasks.db` и действуйте как выше. Боту Telegram позволяет отправить не больше 50 МБ.
- **Сжатие истории:** история хранится сжатой. После обновления с прежней версии бот в фоне переводит старые записи в новый вид и затем уменьшает базу. Прежние версии сжатые записи не читают, поэтому перед таким обновлением остановите бота и сохраните копию `tasks.db*` вне сервера.
- **Потерян ключ:** остановите бота, перенесите `tasks.db*` в другое место (не удаляйте), задайте новый ключ и запустите. Пользователи восстанавливают данные, отправив боту последний файл бэкапа.
- **Маскот:** модель лежит в `public/mascot.glb` (анимации из [Mixamo](https://www.mixamo.com/)). Без неё танцует встроенная фигурка. Пока она танцует, буквы названия задачи осыпаются со стены на пол, а зачёркивание появляется после танца; когда галочку снимают, буквы взлетают обратно. Прежний вариант включается константой `LETTERS` в `public/js/effects.js`. Файлы three.js лежат в `public/vendor/`.
- **Запущенная версия:** после обновления перезапустите сервер и сравните номер сборки в настройках (⚙) с `git log -1 --oneline`.
- **Код:** `server.js` запускает бота; модули сервера лежат в `src/`, Mini App — в `public/`.
- **Тесты:** `npm test`
- **Браузерные тесты:** основные действия в прошлом, сегодня и будущем, нажатиями в настоящем браузере. Один раз: `npm install --no-save playwright-core`, затем `npm run test:browser`. Используется установленный Chrome или Edge.

Не добавляйте в git `config.json` и базу.

### Как пользоваться

Отправьте `/start` и откройте приложение кнопкой рядом с полем ввода.

| Команда | Действие |
|---|---|
| `/add Купить хлеб завтра 18:00` | Добавить дело. Дата и время необязательны: `сегодня`, `завтра`, `в пятницу`, `25.01` |
| `/list`, `/listpc` | Список на сегодня для телефона или ПК |
| `/find хлеб` | Поиск в списке и истории |
| `/backup` | Получить файл бэкапа |
| `/feedback текст` | Написать автору бота (он увидит ваше имя) |
| `/help` | Полная справка |
| `/id` | Ваш Telegram ID |
| `/stats` | Ваша статистика. Владелец (`ADMIN_ID`) видит также число других пользователей, их активность и дела и кнопку сообщений о новых |

В приложении:

- Галочка отмечает дело выполненным. Тап по названию сворачивает и разворачивает подзадачи (дело без них открывает редактор или не делает ничего — выбирается в `⚙`). Кнопка настроек дела у правого края открывает редактор: можно изменить название и описание или скопировать их текст, поставить дело на паузу, удалить его и найти музыку; пока ничего не изменено, его кнопка подтверждения открывает все настройки; долгое нажатие на кнопку настроек дела открывает их сразу. В `⚙` можно вернуть прежний вариант: тап по названию открывает редактор, а кнопка настроек дела — все настройки. При открытии редактора видно, куда рядом можно добавить новое дело (отключается в `⚙`); цвет места показывает уровень нового дела — оттенком или яркостью, ровно, с затуханием к концу строки или переливом по уровням, по выбору в `⚙`. Кнопки `+` у дел там тоже можно скрыть; один из двух способов всегда остаётся включённым. Описание добавляется в настройках дела; если его нет, поля описания в редакторе тоже нет.
- В настройках дела задаются пауза, повтор, дата и время; там же дело можно дублировать.
- Дело можно перетащить (на телефоне сначала удержите). Зона 1 — верхний уровень, зона 2 — второй, правая часть — по месту; наведите на дело, чтобы сделать подзадачу.
- `+` добавляет дело, `↶ ↷` отменяют и возвращают действие, свайп по верхней панели листает дни, нажатие на дату открывает календарь, `⚙` открывает настройки.

Перешлите боту сообщение, чтобы сделать его делом. Под напоминанием есть кнопки: выполнить, напомнить через час, перенести на завтра.

Для восстановления отправьте боту файл бэкапа `.json` и подтвердите замену.

### Приватность

База зашифрована AES-256-GCM, но тот, кто управляет сервером, может прочитать данные. **Файлы бэкапа не зашифрованы.** При поиске музыки запрос уходит в YouTube Music, при обращении к ИИ названия дел уходят в Google, а с включённым переводом названия дел получает ещё и MyMemory. Не используйте это для личных дел.
