// Interface texts shared by the server and the Mini App. Every entry is [Russian, Ukrainian, English].
(function (root) {
  const LANGS = ['ru', 'uk', 'en']; // order of the translations in every entry
  const DEFAULT = 'en';
  const TIPS = typeof module !== 'undefined' ? require('./js/tips') : root.TIPS;
  const TIP_COUNT = TIPS.length; // built-in advice: keys tip1, tip2, ...
  const NAME_LIMIT = 500; // the longest name of a task
  const TASK_LIMIT = 1000; // the most tasks in the list of a user
  const TIP_LIMIT = 500; // the longest list of advice and notes of a user
  const T = {
    locale: ['ru-RU', 'uk-UA', 'en-GB'],
    appName: ['Мои дела', 'Мої справи', 'My tasks'],
    loading: ['Загрузка…', 'Завантаження…', 'Loading…'],
    undo: ['Отменить', 'Скасувати', 'Undo'],
    redo: ['Вернуть', 'Повернути', 'Redo'],
    settings: ['Настройки', 'Налаштування', 'Settings'],
    groupGeneral: ['Общие', 'Загальні', 'General'],
    groupChat: ['Сообщения в чате', 'Повідомлення в чаті', 'Chat messages'],
    groupLook: ['Внешний вид', 'Вигляд', 'Appearance'],
    groupTasks: ['Управление задачами', 'Керування справами', 'Working with tasks'],
    groupData: ['Данные и музыка', 'Дані та музика', 'Data and music'],
    add: ['Добавить', 'Додати', 'Add'],
    namePlaceholder: ['Что нужно сделать', 'Що треба зробити', 'What needs to be done'],
    asTask: ['Задача', 'Завдання', 'Task'],
    asFirst: ['Подзадача в начало', 'Підзавдання на початок', 'Subtask at the start'],
    asSub: ['Подзадача в конец', 'Підзавдання в кінець', 'Subtask at the end'],
    toStart: ['В начало списка', 'На початок списку', 'To the top of the list'],
    toEnd: ['В конец списка', 'У кінець списку', 'To the end of the list'],
    cancel: ['Отмена', 'Скасувати', 'Cancel'],
    remove: ['Удалить', 'Видалити', 'Delete'],
    everyDays: ['Каждые … дней', 'Кожні … днів', 'Every … days'],
    monthdaysTitle: ['Дни месяца', 'Дні місяця', 'Days of the month'],
    fromEnd: ['Считать с конца месяца', 'Рахувати з кінця місяця', 'Count from the end of the month'],
    monthdaysHint: ['-1 — последний день. Если такого дня в месяце нет, берётся ближайший. Невыполненное дело остаётся в списке.', '-1 — останній день. Якщо такого дня в місяці немає, береться найближчий. Невиконана справа залишається в списку.', '-1 is the last day. A month without the chosen day uses the closest one. An unfinished task stays in the list.'],
    monthShort: ['мес', 'міс', 'mo'],
    dayToday: ['сег', 'сьо', 'tod'],
    dayTomorrow: ['зав', 'зав', 'tom'],
    weekdaysTitle: ['Дни недели', 'Дні тижня', 'Weekdays'],
    dateTime: ['Дата и/или время', 'Дата та/або час', 'Date and/or time'],
    date: ['Дата', 'Дата', 'Date'],
    time: ['Время', 'Час', 'Time'],
    assign: ['Назначить', 'Призначити', 'Set'],
    done: ['Готово', 'Готово', 'Done'],
    disable: ['Отключить', 'Вимкнути', 'Turn off'],
    keepTitle: ['Хранить историю, дней', 'Зберігати історію, днів', 'Keep history, days'],
    keepNote: ['Более старая история удаляется без возможности восстановления.', 'Старіша історія видаляється без можливості відновлення.', 'Older history is deleted permanently.'],
    backupTitle: ['Бэкап в чат', 'Резервна копія в чат', 'Backup to the chat'],
    zonesOption: ['Зоны перетаскивания', 'Зони перетягування', 'Drag zones'],
  zonesTitle: ['Ширина зон перетаскивания, % экрана', 'Ширина зон перетягування, % екрана', 'Drag zone width, % of screen'],
    zone: ['Зона', 'Зона', 'Zone'],
    tipEveryTitle: ['Советы в чат', 'Поради в чат', 'Advice in the chat'],
    tipIdleTitle: ['Совет, если вас долго нет', 'Порада, якщо вас довго немає', 'Advice when you are away'],
    hours3: ['3 часа', '3 години', '3 hours'],
    hours6: ['6 часов', '6 годин', '6 hours'],
    hours12: ['12 часов', '12 годин', '12 hours'],
    treeTitle: ['Линии дерева', 'Лінії дерева', 'Tree lines'],
    tree_square: ['Прямые углы', 'Прямі кути', 'Sharp corners'],
    tree_corner: ['Скруглён нижний', 'Заокруглений нижній', 'Round bottom'],
    tree_round: ['Всё скруглено', 'Усе заокруглено', 'All round'],
    tipSoundOption: ['Звук у советов', 'Звук у порад', 'Advice with sound'],
    weeks2: ['2 недели', '2 тижні', '2 weeks'],
    tipsFull: ['Список полон: удалите лишний совет', 'Список повний: видаліть зайву пораду', 'The list is full: delete a tip first'],
    listFull: ['Список полон: не больше {n} дел. Удалите лишние.', 'Список повний: не більше {n} справ. Видаліть зайві.', 'The list is full: {n} tasks at most. Delete some first.'],
    notAdded: ['Не добавлено: «{name}»', 'Не додано: «{name}»', 'Not added: “{name}”'],
    reminders: ['Напоминания в чат', 'Нагадування в чат', 'Reminders in the chat'],
    on: ['Вкл', 'Увімк', 'On'],
    vibrationTitle: ['Вибрация', 'Вібрація', 'Vibration'],
    vibration_light: ['Слабая', 'Слабка', 'Light'],
    vibration_medium: ['Средняя', 'Середня', 'Medium'],
    vibration_heavy: ['Сильная', 'Сильна', 'Strong'],
    removeAsk: ['У этого дела есть подзадачи. Что удалить?', 'У цієї справи є підзавдання. Що видалити?', 'This task has subtasks. What to delete?'],
    removeAll: ['Вместе с подзадачами', 'Разом із підзавданнями', 'With its subtasks'],
    removeOne: ['Только это дело', 'Лише цю справу', 'Only this task'],
    tapModeTitle: ['Тап по названию дела', 'Тап по назві справи', 'Tap on a task name'],
    tapMode_fold: ['Сворачивает', 'Згортає', 'Collapses'],
    tapMode_edit: ['Открывает редактор', 'Відкриває редактор', 'Opens editor'],
    leafTapTitle: ['Тап по делу без подзадач', 'Тап по справі без підзавдань', 'Tap on a task without subtasks'],
    leafTap_edit: ['Открывает редактор', 'Відкриває редактор', 'Opens editor'],
    leafTap_none: ['Ничего', 'Нічого', 'Nothing'],
    slotColorTitle: ['Цвет мест по уровням', 'Колір місць за рівнями', 'Place colors by level'],
    slotColor_hue: ['Оттенки', 'Відтінки', 'Hues'],
    slotColor_huedim: ['Оттенки с затуханием', 'Відтінки зі згасанням', 'Fading hues'],
    slotColor_huefade: ['Перелив оттенков', 'Перелив відтінків', 'Hue gradient'],
    slotColor_flat: ['Яркость', 'Яскравість', 'Brightness'],
    slotColor_light: ['Перелив', 'Перелив', 'Gradient'],
    backdropOption: ['Фон приложения', 'Фон застосунку', 'App background'],
    tapPlacesOption: ['Места новых задач в редакторе', 'Місця нових справ у редакторі', 'New task places in the editor'],
    plusOption: ['Кнопка + у задач', 'Кнопка + біля справ', 'The + button on tasks'],
    plusOn: ['Включены кнопки + у задач', 'Увімкнено кнопки + біля справ', 'The + buttons are on'],
    tapPlacesOn: ['Включены места по тапу', 'Увімкнено місця за тапом', 'Places on tap are on'],
    foldOption: ['Сворачивать подзадачи', 'Згортати підзавдання', 'Collapse subtasks'],
    pausedOption: ['Кнопка скрытия пауз', 'Кнопка приховування пауз', 'Button to hide paused'],
    collapse: ['Свернуть', 'Згорнути', 'Collapse'],
    expand: ['Развернуть', 'Розгорнути', 'Expand'],
    collapseAll: ['Свернуть все', 'Згорнути все', 'Collapse all'],
    expandAll: ['Развернуть все', 'Розгорнути все', 'Expand all'],
    hidePaused: ['Скрыть паузы ({n})', 'Сховати паузи ({n})', 'Hide paused ({n})'],
    showPaused: ['Показать паузы ({n})', 'Показати паузи ({n})', 'Show paused ({n})'],
    hideUndone: ['Только выполненные ({n})', 'Лише виконані ({n})', 'Completed only ({n})'],
    showUndone: ['Показать все (выполнено: {n})', 'Показати всі (виконано: {n})', 'Show all (completed: {n})'],
    noneDone: ['Выполненных задач нет', 'Виконаних справ немає', 'No completed tasks'],
    gripOption: ['Значок ≡ у дела', 'Значок ≡ біля справи', 'The ≡ handle on tasks'],
    chainOption: ['Следующее дело после ввода', 'Наступна справа після введення', 'Next task after entering one'],
    mascotOption: ['Маскот', 'Маскот', 'Mascot'],
    duplicate: ['Дублировать', 'Дублювати', 'Duplicate'],
    tips: ['Советы и заметки', 'Поради та нотатки', 'Tips and notes'],
    tipPlaceholder: ['Ваша заметка или правило', 'Ваша нотатка або правило', 'Your note or rule'],
    music: ['Музыка и ИИ', 'Музика та ШІ', 'Music and AI'],
    tabMusic: ['Музыка', 'Музика', 'Music'],
    tabAi: ['ИИ помощник', 'ШІ помічник', 'AI helper'],
    aiAsk: ['Что спросить', 'Що запитати', 'What to ask'],
    aiGo: ['Спросить', 'Запитати', 'Ask'],
    aiCustom: ['Свой вопрос (вместо выбранного)', 'Своє запитання (замість обраного)', 'Your own question (instead of the chosen one)'],
    aiLength: ['Длина ответа', 'Довжина відповіді', 'Answer length'],
    aiShortName: ['Очень коротко', 'Дуже коротко', 'Very short'],
    aiShort: ['Ответь очень коротко: не больше 5 пунктов, каждый до 10 слов. Без вступления, пояснений, выводов и встречных вопросов.', 'Відповідай дуже коротко: не більше 5 пунктів, кожен до 10 слів. Без вступу, пояснень, висновків і зустрічних запитань.', 'Answer very briefly: at most 5 points of up to 10 words each. No introduction, explanations, summary or follow-up questions.'],
    aiMediumName: ['Средне', 'Середньо', 'Medium'],
    aiMedium: ['Ответь по делу, не длиннее 120 слов, без вступления и общих советов.', 'Відповідай по суті, не довше 120 слів, без вступу й загальних порад.', 'Keep to the point, within 120 words, without an introduction or general advice.'],
    aiFullName: ['Подробно', 'Докладно', 'Detailed'],
    aiFull: ['', '', ''],
    aiMode: ['Открывать в режиме ИИ', 'Відкривати в режимі ШІ', 'Open in AI Mode'],
    aiModeHint: ['Выключите, если телефон спрашивает «Продолжить поиск?»: откроется обычный поиск Google, где тоже может быть ответ ИИ. Запоминается на этом устройстве.', 'Вимкніть, якщо телефон запитує, чи продовжити пошук: відкриється звичайний пошук Google, де теж може бути відповідь ШІ. Запам’ятовується на цьому пристрої.', 'Turn off if your phone asks whether to continue the search: a regular Google search opens, which may show an AI answer too. Remembered on this device.'],
    aiHint: ['Название дела и дел над ним уходит в Google. Не используйте это для личных дел.', 'Назва справи та справ над нею надсилається в Google. Не використовуйте це для особистих справ.', 'The name of the task and of the tasks above it goes to Google. Do not use it for personal tasks.'],
    aiTask: ['Мне нужно выполнить задачу', 'Мені потрібно виконати завдання', 'I need to do this task:'],
    aiContext: ['Это часть дела:', 'Це частина справи:', 'It is a part of:'],
    aiAdviceName: ['Подсказать, что делать', 'Підказати, що робити', 'Suggest what to do'],
    aiAdvice: ['Я сомневаюсь и не знаю, что делать. Предложи несколько простых вариантов и скажи, с чего начать.', 'Я вагаюся й не знаю, що робити. Запропонуй кілька простих варіантів і скажи, з чого почати.', 'I am not sure what to do. Suggest a few simple options and tell me where to start.'],
    aiStepsName: ['Разбить на шаги', 'Розбити на кроки', 'Split into steps'],
    aiSteps: ['Разбей эту задачу на короткие понятные шаги.', 'Розбий це завдання на короткі зрозумілі кроки.', 'Split this task into short clear steps.'],
    aiIdeasName: ['Предложить идеи', 'Запропонувати ідеї', 'Give ideas'],
    aiIdeas: ['Предложи разные интересные идеи, как это сделать.', 'Запропонуй різні цікаві ідеї, як це зробити.', 'Suggest different interesting ideas for doing it.'],
    musicStyles: ['Стили (добавляются в поиск)', 'Стилі (додаються в пошук)', 'Styles (added to the search)'],
    musicCustom: ['Свой стиль или исполнитель', 'Свій стиль або виконавець', 'Your own style or artist'],
    musicHint: ['Запрос уходит в YouTube Music. С переводом название дела получает ещё и сервис MyMemory: не включайте его для личных дел.', 'Запит надсилається в YouTube Music. З перекладом назву справи отримує ще й сервіс MyMemory: не вмикайте його для особистих справ.', 'The search goes to YouTube Music. With translation the task name also goes to the MyMemory service: do not use it for personal tasks.'],
    musicFind: ['Музыка и ИИ', 'Музика та ШІ', 'Music and AI'],
    musicUseName: ['Искать по названию дела', 'Шукати за назвою справи', 'Search by the task name'],
    musicWestern: ['Западная музыка (перевод названия)', 'Західна музика (переклад назви)', 'Western music (translate the name)'],
    musicInstrumental: ['Только без слов', 'Лише без слів', 'Instrumental only'],
    musicMood: ['Настроение', 'Настрій', 'Mood'],
    moodAny: ['Любое', 'Будь-який', 'Any'],
    moodEnergetic: ['Бодрое', 'Бадьорий', 'Energetic'],
    moodCalm: ['Спокойное', 'Спокійний', 'Calm'],
    moodFocus: ['Для концентрации', 'Для концентрації', 'For focus'],
    musicSearch: ['Искать', 'Шукати', 'Search'],
    moodHappy: ['Радостное', 'Радісний', 'Happy'],
    moodMotivational: ['Мотивирующее', 'Мотивуючий', 'Motivational'],
    moodWorkout: ['Тренировка', 'Тренування', 'Workout'],
    moodRelaxing: ['Расслабление', 'Розслаблення', 'Relaxing'],
    moodSleep: ['Сон', 'Сон', 'Sleep'],
    moodMorning: ['Утро', 'Ранок', 'Morning'],
    moodEpic: ['Эпичное', 'Епічний', 'Epic'],
    opacity: ['Прозрачность', 'Прозорість', 'Opacity'],
    copyToday: ['Скопировать в сегодня', 'Скопіювати в сьогодні', 'Copy to today'],
    copied: ['Скопировано в сегодня', 'Скопійовано в сьогодні', 'Copied to today'],
    help: ['Подсказка', 'Підказка', 'Help'],
    sample1: ['Отметьте это дело галочкой', 'Позначте цю справу', 'Check this task off'],
    sample2: ['Нажмите +, чтобы добавить своё дело', 'Натисніть +, щоб додати свою справу', 'Press + to add your own task'],
    sample3: ['Это подзадача. Примеры можно удалить', 'Це підзавдання. Приклади можна видалити', 'This is a subtask. You can delete the samples'],
    toToday: ['Сегодня', 'Сьогодні', 'Today'],
    language: ['Язык', 'Мова', 'Language'],
    feedback: ['💬 Отзыв', '💬 Відгук', '💬 Feedback'],
    tutorial: ['❓ Обучение', '❓ Навчання', '❓ Tour'],
    close: ['Закрыть', 'Закрити', 'Close'],
    feedbackPlaceholder: ['Что понравилось, а чего не хватает?', 'Що сподобалося, а чого бракує?', 'What do you like and what is missing?'],
    feedbackNote: ['Автор бота получит текст, ваше имя и ID в Telegram.', 'Автор бота отримає текст, ваше імʼя та ID у Telegram.', 'The bot author will get the text, your name and Telegram ID.'],
    send: ['Отправить', 'Надіслати', 'Send'],
    welcome: ['Показать, как пользоваться приложением? Позже обучение можно запустить в настройках ⚙.', 'Показати, як користуватися застосунком? Пізніше навчання можна запустити в налаштуваннях ⚙.', 'Show how to use the app? You can start the tour later in settings ⚙.'],
    notNow: ['Не сейчас', 'Не зараз', 'Not now'],
    show: ['Показать', 'Показати', 'Show'],
    back: ['Назад', 'Назад', 'Back'],
    next: ['Далее', 'Далі', 'Next'],
    title: ['Название', 'Назва', 'Title'],
    notePlaceholder: ['Описание (необязательно)', 'Опис (необовʼязково)', 'Description (optional)'],
    save: ['Сохранить', 'Зберегти', 'Save'],
    error: ['Ошибка: {m} (строка {n})', 'Помилка: {m} (рядок {n})', 'Error: {m} (line {n})'],
    reopen: ['Закройте и откройте список из бота.', 'Закрийте та відкрийте список із бота.', 'Close the list and open it from the bot again.'],
    serverError: ['Ошибка сервера.', 'Помилка сервера.', 'Server error.'],
    tooMany: ['Слишком частые запросы. Подождите несколько секунд.', 'Занадто часті запити. Зачекайте кілька секунд.', 'Too many requests. Wait a few seconds.'],
    noResponse: ['Сервер не отвечает. Проверьте интернет и откройте список снова.', 'Сервер не відповідає. Перевірте інтернет і відкрийте список знову.', 'The server is not responding. Check your connection and reopen the list.'],
    failed: ['Не удалось выполнить.', 'Не вдалося виконати.', 'The action failed.'],
    daysShort: ['дн', 'дн', 'd'],
    addAfter: ['Добавить после этой', 'Додати після цього', 'Add after this one'],
    configure: ['Настроить задачу', 'Налаштувати завдання', 'Task settings'],
    holdToDrag: ['Удерживайте, чтобы перетащить', 'Утримуйте, щоб перетягнути', 'Hold to drag'],
    gripHint: ['Нажмите, чтобы выбрать место, или удерживайте, чтобы перетащить', 'Натисніть, щоб вибрати місце, або утримуйте, щоб перетягнути', 'Tap to choose a place, or hold to drag'],
    move: ['Переместить', 'Перемістити', 'Move'],
    moveHere: ['Сюда', 'Сюди', 'Here'],
    level: ['уровень {n}', 'рівень {n}', 'level {n}'],
    nowhere: ['Переместить некуда', 'Перемістити нікуди', 'There is nowhere to move it'],
    empty: ['Пока пусто. Добавьте дело внизу.', 'Поки порожньо. Додайте справу внизу.', 'Nothing yet. Add a task below.'],
    after: ['После «{name}»', 'Після «{name}»', 'After “{name}”'],
    quoted: ['«{name}»', '«{name}»', '“{name}”'],
    newTask: ['Новая задача', 'Нове завдання', 'New task'],
    days: ['Вс Пн Вт Ср Чт Пт Сб', 'Нд Пн Вт Ср Чт Пт Сб', 'Su Mo Tu We Th Fr Sa'],
    months: ['янв фев мар апр мая июн июл авг сен окт ноя дек', 'січ лют бер кві тра чер лип сер вер жов лис гру', 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'],
    resume: ['Вернуть', 'Повернути', 'Resume'],
    postpone: ['Отложить', 'Відкласти', 'Postpone'],
    all: ['Всё', 'Усе', 'All'],
    off: ['Выкл', 'Вимк', 'Off'],
    day: ['День', 'День', 'Day'],
    days3: ['3 дня', '3 дні', '3 days'],
    week: ['Неделя', 'Тиждень', 'Week'],
    month: ['Месяц', 'Місяць', 'Month'],
    sendFailed: ['Не удалось отправить. Попробуйте позже.', 'Не вдалося надіслати. Спробуйте пізніше.', 'Could not send. Try again later.'],
    example: ['Пример дела', 'Приклад справи', 'Sample task'],

    tourDate: ['Дата', 'Дата', 'Date'],
    tourDateText: ['День, список которого вы видите. Нажатие на дату открывает календарь, свайп по верхней панели листает дни.', 'День, список якого ви бачите. Натискання на дату відкриває календар, свайп верхньою панеллю гортає дні.', 'The day you are looking at. Tap the date for the calendar, swipe the top panel to turn the days.'],
    tourTask: ['Дело', 'Справа', 'Task'],
    tourTaskText: ['Мигает следующее по очереди. Подзадачи показываются с отступом под своим делом.', 'Блимає наступна за чергою. Підзавдання показані з відступом під своєю справою.', 'The next one in line blinks. Subtasks are indented under their task.'],
    tourBox: ['Галочка', 'Позначка', 'Checkbox'],
    tourBoxText: ['Отмечает дело выполненным. Разовое исчезнет на следующий день, повторяющееся дождётся своего дня.', 'Позначає справу виконаною. Разова зникне наступного дня, повторювана дочекається свого дня.', 'Marks the task done. A one-off task disappears the next day, a repeating one waits for its day.'],
    tourName: ['Название', 'Назва', 'Name'],
    tourNameText: ['Нажатие сворачивает и разворачивает подзадачи, а у дела без них открывает редактор. Левая четверть не реагирует.', 'Натискання згортає й розгортає підзавдання, а у справи без них відкриває редактор. Ліва чверть не реагує.', 'Tap to collapse or expand subtasks; a task without them opens the editor. The left quarter ignores taps.'],
    tourNameTextEdit: ['Нажатие открывает редактор названия и описания. Левая четверть не реагирует.', 'Натискання відкриває редактор назви й опису. Ліва чверть не реагує.', 'Tap to edit the name and description. The left quarter ignores taps.'],
    tourDrag: ['Перетаскивание', 'Перетягування', 'Dragging'],
    tourDragText: ['Тяните за название или место правее (на телефоне сначала удержите). Зона 1 — верхний уровень, зона 2 — второй, правее — по месту; задержитесь на середине дела, чтобы сделать подзадачей. Без перетаскивания: нажмите ≡ или долго держите «+».', 'Тягніть за назву або місце правіше (на телефоні спершу утримайте). Зона 1 — верхній рівень, зона 2 — другий, правіше — за місцем; затримайтеся на середині справи, щоб зробити підзавданням. Без перетягування: натисніть ≡ або довго тримайте «+».', 'Drag by the name or anywhere to its right (on a phone, hold first). Zone 1 is the top level, zone 2 the second, further right places freely; rest on the middle of a task to make a subtask. Without dragging: tap ≡ or hold “+”.'],
    tourSettings: ['Настройки дела', 'Налаштування справи', 'Task settings'],
    tourSettingsText: ['Нажатие открывает редактор названия и описания: музыка, пауза, удаление. Долгое нажатие сразу открывает все настройки: повтор, дату и время; туда же ведёт кнопка подтверждения, пока ничего не изменено.', 'Натискання відкриває редактор назви й опису: музика, пауза, видалення. Довге натискання одразу відкриває всі налаштування: повтор, дату й час; туди ж веде кнопка підтвердження, поки нічого не змінено.', 'Tap for the editor of the name and description: music, pause, delete. Hold to open all settings at once: repeat, date and time; the confirm button leads there too while nothing is changed.'],
    tourSettingsTextEdit: ['Все настройки дела: название, описание, повтор, дата и время, пауза, удаление.', 'Усі налаштування справи: назва, опис, повтор, дата й час, пауза, видалення.', 'All settings of the task: name, description, repeat, date and time, pause, delete.'],
    tourPlus: ['Добавить рядом', 'Додати поруч', 'Add next to it'],
    tourPlusText: ['Новое дело того же уровня или подзадача в начало или конец.', 'Нова справа того ж рівня або підзавдання на початок чи в кінець.', 'A new task on the same level, or a subtask at the start or end.'],
    tourAdd: ['Новое дело', 'Нова справа', 'New task'],
    newItem: ['Новое дело', 'Нова справа', 'New task'],
    copyText: ['Копировать текст', 'Копіювати текст', 'Copy text'],
    tourAddText: ['Добавляет дело в начало или конец списка.', 'Додає справу на початок або в кінець списку.', 'Adds a task to the top or the end of the list.'],
    tourUndo: ['Отмена', 'Скасування', 'Undo'],
    tourUndoText: ['↶ отменяет последнее изменение, а соседняя ↷ возвращает его.', '↶ скасовує останню зміну, а сусідня ↷ повертає її.', '↶ undoes the last change and ↷ brings it back.'],
    tourDays: ['Другие дни', 'Інші дні', 'Other days'],
    tourDaysText: ['Свайп по верхней панели листает дни, а нажатие на дату открывает календарь. В прошлом дне можно ставить и снимать галочки, а на будущий день можно планировать дела: сегодня они будут на паузе.', 'Свайп верхньою панеллю гортає дні, а натискання на дату відкриває календар. У минулому дні можна ставити й знімати позначки, а на майбутній день можна планувати справи: сьогодні вони будуть на паузі.', 'Swipe the top panel to switch days, or tap the date to open the calendar. On a past day you can check and uncheck tasks; you can plan tasks for a future day, and they stay paused today.'],
    tourOptionsText: ['Срок хранения истории, частота бэкапа, ширина зон, язык, напоминания и это обучение.', 'Термін зберігання історії, частота копій, ширина зон, мова, нагадування та це навчання.', 'History length, backup frequency, zone width, language, reminders and this tour.'],

    phone: ['📱 Список', '📱 Список', '📱 List'],
    pc: ['💻 Список', '💻 Список', '💻 List'],
    helpButton: ['❓ Справка', '❓ Довідка', '❓ Help'],
    cmdAdd: ['Добавить дело', 'Додати справу', 'Add a task'],
    addHow: ['Напишите дело после команды, например: /add Купить хлеб 18:00', 'Напишіть справу після команди, наприклад: /add Купити хліб 18:00', 'Write the task after the command, for example: /add Buy bread 18:00'],
    added: ['Добавлено: {name}', 'Додано: {name}', 'Added: {name}'],
    remDone: ['✅ Готово', '✅ Готово', '✅ Done'],
    remHour: ['⏰ Через час', '⏰ Через годину', '⏰ In an hour'],
    remDay: ['📅 Завтра', '📅 Завтра', '📅 Tomorrow'],
    remDoneOk: ['✅ Выполнено', '✅ Виконано', '✅ Completed'],
    remHourOk: ['⏰ Напомню через час', '⏰ Нагадаю через годину', '⏰ I will remind you in an hour'],
    remDayMoved: ['📅 Перенесено на завтра', '📅 Перенесено на завтра', '📅 Moved to tomorrow'],
    remDayRepeat: ['📅 Напомню завтра, повтор не меняется', '📅 Нагадаю завтра, повтор не змінюється', '📅 I will remind you tomorrow, the repeat stays as it is'],
    remGone: ['Этого дела уже нет в списке.', 'Цієї справи вже немає в списку.', 'This task is no longer in the list.'],
    remAlready: ['✅ Уже выполнено', '✅ Уже виконано', '✅ Already completed'],
    remOld: ['Это напоминание за прошлый день.', 'Це нагадування за минулий день.', 'This reminder is from a past day.'],
    forwardAsk: ['Добавить это в список дел?', 'Додати це до списку справ?', 'Add this to your tasks?'],
    forwardAdd: ['➕ Сделать делом', '➕ Зробити справою', '➕ Make it a task'],
    forwardGone: ['Исходное сообщение недоступно.', 'Початкове повідомлення недоступне.', 'The original message is not available.'],
    earlyTitle: ['Напомнить заранее (нужно время)', 'Нагадати заздалегідь (потрібен час)', 'Remind in advance (needs a time)'],
    before10: ['За 10 минут', 'За 10 хвилин', '10 minutes before'],
    before60: ['За час', 'За годину', '1 hour before'],
    before1440: ['За день', 'За день', '1 day before'],
    early10: ['Через 10 минут', 'Через 10 хвилин', 'In 10 minutes'],
    early60: ['Через час', 'Через годину', 'In an hour'],
    early1440: ['Завтра', 'Завтра', 'Tomorrow'],
    chatList: ['Список в чате', 'Список у чаті', 'List in the chat'],
    chatList_full: ['Полный', 'Повний', 'Full'],
    chatList_app: ['Как в приложении', 'Як у застосунку', 'As in the app'],
    showTimes: ['Показать время отметок', 'Показати час позначок', 'Show check times'],
    hideTimes: ['Скрыть время отметок', 'Сховати час позначок', 'Hide check times'],
    digestTitle: ['Утренняя сводка в чат', 'Ранкове зведення в чат', 'Morning summary in the chat'],
    search: ['Поиск дел', 'Пошук справ', 'Search tasks'],
    searchPlaceholder: ['Название или описание', 'Назва або опис', 'Name or description'],
    findNone: ['Ничего не найдено.', 'Нічого не знайдено.', 'Nothing found.'],
    findHow: ['Напишите хотя бы две буквы после команды, например: /find хлеб', 'Напишіть принаймні дві літери після команди, наприклад: /find хліб', 'Write at least two letters after the command, for example: /find bread'],
    cmdFind: ['Найти дело', 'Знайти справу', 'Find a task'],
    cmdList: ['Список для телефона', 'Список для телефона', 'List for phone'],
    cmdListPc: ['Список для ПК', 'Список для ПК', 'List for PC'],
    cmdBackup: ['Прислать бэкап', 'Надіслати резервну копію', 'Send a backup'],
    groupWeb: ['Вход в браузере', 'Вхід у браузері', 'Open in a browser'],
    webOpen: ['Открыть в браузере', 'Відкрити в браузері', 'Open in the browser'],
    webCopy: ['Скопировать ссылку', 'Скопіювати посилання', 'Copy a link'],
    webExit: ['Выйти', 'Вийти', 'Sign out'],
    webOut: ['Выйти в браузерах', 'Вийти в браузерах', 'Sign out of all browsers'],
    webHint: ['Ссылка работает один раз в течение 5 минут. Вход действует 30 дней. Никому не передавайте ссылку.', 'Посилання працює один раз протягом 5 хвилин. Вхід діє 30 днів. Нікому не передавайте посилання.', 'A link works once, within 5 minutes. You stay signed in for 30 days. Do not give the link to anyone.'],
    webCopied: ['Ссылка скопирована', 'Посилання скопійовано', 'The link is copied'],
    webSelect: ['Выделите ссылку и скопируйте её', 'Виділіть посилання та скопіюйте його', 'Select the link and copy it'],
    webOutDone: ['Все входы в браузерах завершены', 'Усі входи в браузерах завершено', 'All browsers are signed out'],
    webGate: ['Чтобы открыть список здесь, получите ссылку: команда /web в чате с ботом.', 'Щоб відкрити список тут, отримайте посилання: команда /web у чаті з ботом.', 'To open the list here, get a link: send /web to the bot.'],
    webNoUrl: ['Вход в браузере не настроен: нет адреса https.', 'Вхід у браузері не налаштований: немає адреси https.', 'Opening in a browser is not set up: there is no https address.'],
    webMessage: ['Откройте в нужном браузере (ссылку можно скопировать долгим нажатием). Она работает один раз, 5 минут. Никому её не передавайте.\n{url}', 'Відкрийте в потрібному браузері (посилання можна скопіювати довгим натисканням). Воно працює один раз, 5 хвилин. Нікому його не передавайте.\n{url}', 'Open in the browser you need (press and hold to copy). It works once, for 5 minutes. Do not give it to anyone.\n{url}'],
    cmdWeb: ['Открыть в браузере', 'Відкрити в браузері', 'Open in a browser'],
    cmdHelp: ['Справка', 'Довідка', 'Help'],
    statsButton: ['📊 Статистика', '📊 Статистика', '📊 Statistics'],
    cmdStats: ['Статистика', 'Статистика', 'Statistics'],
    myStats: ['📈 Ваши дела', '📈 Ваші справи', '📈 Your tasks'],
    statsDone: ['Выполнено: сегодня {today}, за 7 дней {week}, за 30 дней {month}', 'Виконано: сьогодні {today}, за 7 днів {week}, за 30 днів {month}', 'Completed: today {today}, in 7 days {week}, in 30 days {month}'],
    statsActive: ['Дней с выполненными делами за 30: {n}, в среднем по {average}', 'Днів із виконаними справами за 30: {n}, у середньому по {average}', 'Days with completed tasks in 30: {n}, {average} on average'],
    statsBest: ['Лучший день: {date} — {n}', 'Найкращий день: {date} — {n}', 'Best day: {date} — {n}'],
    statsWeekday: ['Самый продуктивный день недели: {day}', 'Найпродуктивніший день тижня: {day}', 'Most productive weekday: {day}'],
    statsTotal: ['Всего выполнено за сохранённую историю: {n}', 'Усього виконано за збережену історію: {n}', 'Completed in the kept history: {n}'],
    statsList: ['Сейчас в списке: осталось {open}, повторяющихся {repeat}, на паузе {paused}', 'Зараз у списку: залишилося {open}, повторюваних {repeat}, на паузі {paused}', 'In the list now: {open} to do, {repeat} repeating, {paused} paused'],
    statsTitle: ['Статистика', 'Статистика', 'Statistics'],
    statsToday: ['Сегодня', 'Сьогодні', 'Today'],
    statsWeek: ['7 дней', '7 днів', '7 days'],
    statsMonth: ['30 дней', '30 днів', '30 days'],
    statsTotalShort: ['Всего', 'Усього', 'Total'],
    statsStreak: ['Серия дней', 'Серія днів', 'Streak'],
    statsBestStreak: ['Лучшая серия', 'Найкраща серія', 'Best streak'],
    statsLast14: ['Последние 14 дней', 'Останні 14 днів', 'Last 14 days'],
    statsHeatmap: ['Активность за 12 недель', 'Активність за 12 тижнів', 'Last 12 weeks activity'],
    statsByWeekday: ['По дням недели', 'За днями тижня', 'By weekday'],
    statsByHour: ['По часам суток', 'За годинами доби', 'By hour of the day'],
    statsBestHour: ['Чаще всего: {from}–{to}', 'Найчастіше: {from}–{to}', 'Most often: {from}–{to}'],
    statsHabits: ['Повторяющиеся за 30 дней', 'Повторювані за 30 днів', 'Repeating, last 30 days'],
    statsWeekMore: ['За 7 дней: {n}, на {diff} больше, чем за 7 до них', 'За 7 днів: {n}, на {diff} більше, ніж за 7 до них', 'Last 7 days: {n}, {diff} more than the 7 before'],
    statsWeekLess: ['За 7 дней: {n}, на {diff} меньше, чем за 7 до них', 'За 7 днів: {n}, на {diff} менше, ніж за 7 до них', 'Last 7 days: {n}, {diff} fewer than the 7 before'],
    statsWeekSame: ['За 7 дней: {n}, столько же, сколько за 7 до них', 'За 7 днів: {n}, стільки ж, скільки за 7 до них', 'Last 7 days: {n}, the same as the 7 before'],
    statsSummary: ['Итоги', 'Підсумки', 'Summary'],
    statsOpenLabel: ['Осталось', 'Залишилося', 'To do'],
    statsRepeatLabel: ['Повторы', 'Повтори', 'Repeating'],
    statsPausedLabel: ['На паузе', 'На паузі', 'Paused'],
    statsBestDayLabel: ['Лучший день', 'Найкращий день', 'Best day'],
    statsAvgLabel: ['В среднем за день (30 дн)', 'У середньому за день (30 дн)', 'Daily avg (30d)'],
    statsActiveLabel: ['Активных дней (30 дн)', 'Активних днів (30 дн)', 'Active days (30d)'],
    statsCompletedCount: ['{date}: выполнено {n}', '{date}: виконано {n}', '{date}: {n} completed'],
    statsOpenDay: ['Открыть день', 'Відкрити день', 'Open day'],
    statsNoHistory: ['Пока нет выполненных задач. Отметьте первое дело — здесь появятся графики!', 'Поки немає виконаних завдань. Позначте першу справу — тут зʼявляться графіки!', 'No completed tasks yet. Check off your first task to see charts here!'],
    nothingToday: ['На сегодня дел нет.', 'На сьогодні справ немає.', 'No tasks for today.'],
    noFeedback: ['Отзывы пока не настроены.', 'Відгуки поки не налаштовані.', 'Feedback is not set up yet.'],
    emptyFeedback: ['Напишите текст отзыва.', 'Напишіть текст відгуку.', 'Write your feedback text.'],
    feedbackLimit: ['На сегодня лимит отзывов исчерпан, напишите завтра.', 'Ліміт відгуків на сьогодні вичерпано, напишіть завтра.', 'Daily feedback limit reached, please write tomorrow.'],
    feedbackSent: ['Спасибо, отзыв отправлен!', 'Дякуємо, відгук надіслано!', 'Thank you, your feedback was sent!'],
    feedbackHow: ['Напишите отзыв после команды, например: /feedback Не хватает поиска', 'Напишіть відгук після команди, наприклад: /feedback Бракує пошуку', 'Write your feedback after the command, for example: /feedback I miss search'],
    stale: ['Этот запрос устарел. Отправьте файл ещё раз.', 'Цей запит застарів. Надішліть файл ще раз.', 'This request has expired. Send the file again.'],
    restoreCancelled: ['Восстановление отменено.', 'Відновлення скасовано.', 'Restore cancelled.'],
    restored: ['Задачи восстановлены. Копия прежнего списка — в файле выше.', 'Завдання відновлено. Копія попереднього списку — у файлі вище.', 'Tasks restored. A copy of the previous list is in the file above.'],
    badFile: ['Не удалось прочитать файл. Нужен бэкап этого бота (JSON до 20 МБ).', 'Не вдалося прочитати файл. Потрібна резервна копія цього бота (JSON до 20 МБ).', 'Could not read the file. A backup from this bot is needed (JSON up to 20 MB).'],
    confirmRestore: ['Заменить текущие задачи и историю данными из бэкапа от {date}? Задач в нём: {n}.', 'Замінити поточні завдання та історію даними з копії від {date}? Завдань у ній: {n}.', 'Replace current tasks and history with the backup from {date}? Tasks in it: {n}.'],
    tipsReplaced: ['Настройки, советы и заметки из файла тоже заменят текущие.', 'Налаштування, поради та нотатки з файлу теж замінять поточні.', 'Settings, tips and notes from the file will replace the current ones too.'],
    textCopied: ['Текст скопирован', 'Текст скопійовано', 'Text copied'],
    checkStyle: ['Стиль галочки', 'Стиль галочки', 'Checkbox style'],
    tintTitle: ['Яркость зон', 'Яскравість зон', 'Zone brightness'],
    check_classic: ['Классика', 'Класика', 'Classic'],
    check_square: ['Квадрат', 'Квадрат', 'Square'],
    check_blue: ['Синяя', 'Синя', 'Blue'],
    check_purple: ['Фиолетовая', 'Фіолетова', 'Purple'],
    check_gold: ['Золотая', 'Золота', 'Gold'],
    check_outline: ['Контур', 'Контур', 'Outline'],
    check_cross: ['Крестик', 'Хрестик', 'Cross'],
    check_star: ['Звезда', 'Зірка', 'Star'],
    check_heart: ['Сердце', 'Серце', 'Heart'],
    check_dot: ['Точка', 'Крапка', 'Dot'],
    check_diamond: ['Ромб', 'Ромб', 'Diamond'],
    check_fire: ['Огонёк', 'Вогник', 'Fire'],
    check_red: ['Красная', 'Червона', 'Red'],
    check_pink: ['Розовая', 'Рожева', 'Pink'],
    check_teal: ['Бирюзовая', 'Бірюзова', 'Teal'],
    check_indigo: ['Индиго', 'Індиго', 'Indigo'],
    check_graphite: ['Графит', 'Графіт', 'Graphite'],
    check_sunset: ['Закат', 'Захід сонця', 'Sunset'],
    check_ocean: ['Океан', 'Океан', 'Ocean'],
    check_rainbow: ['Радуга', 'Веселка', 'Rainbow'],
    check_leaf: ['Лепесток', 'Пелюстка', 'Petal'],
    check_drop: ['Капля', 'Крапля', 'Drop'],
    check_dashed: ['Пунктир', 'Пунктир', 'Dashed'],
    check_double: ['Двойное кольцо', 'Подвійне кільце', 'Double ring'],
    check_minus: ['Черта', 'Риска', 'Dash'],
    check_plus: ['Плюс', 'Плюс', 'Plus'],
    check_exclaim: ['Восклицание', 'Знак оклику', 'Exclamation'],
    templates: ['Шаблоны', 'Шаблони', 'Templates'],
    builtIn: ['Встроенные', 'Вбудовані', 'Built-in'],
    ownTemplates: ['Мои', 'Мої', 'Mine'],
    templateAdd: ['Добавить', 'Додати', 'Add'],
    templateSure: ['Точно удалить?', 'Точно видалити?', 'Really delete?'],
    saveTemplate: ['Сохранить как шаблон', 'Зберегти як шаблон', 'Save as a template'],
    templateSaved: ['Шаблон сохранён', 'Шаблон збережено', 'Template saved'],
    noTemplates: ['Своих шаблонов пока нет. Откройте настройки дела и нажмите «Сохранить как шаблон».', 'Власних шаблонів поки немає. Відкрийте налаштування справи й натисніть «Зберегти як шаблон».', 'No templates of your own yet. Open the settings of a task and tap “Save as a template”.'],
    templateLong: ['В шаблоне может быть до 50 дел', 'У шаблоні може бути до 50 справ', 'A template holds up to 50 tasks'],
    templatesFull: ['Можно сохранить до 20 шаблонов', 'Можна зберегти до 20 шаблонів', 'Up to 20 templates can be saved'],
    check_sparkle: ['Искра', 'Іскра', 'Sparkle'],
    check_flower: ['Цветок', 'Квітка', 'Flower'],
    check_clover: ['Клевер', 'Конюшина', 'Clover'],
    check_note: ['Нота', 'Нота', 'Music note'],
    check_sun: ['Солнце', 'Сонце', 'Sun'],
    check_snow: ['Снежинка', 'Сніжинка', 'Snowflake'],
    check_lightning: ['Молния', 'Блискавка', 'Lightning'],
    check_rocket: ['Ракета', 'Ракета', 'Rocket'],
    check_party: ['Праздник', 'Свято', 'Party'],
    replace: ['Заменить', 'Замінити', 'Replace'],
    yourId: ['Ваш ID: {id}', 'Ваш ID: {id}', 'Your ID: {id}'],
    keyboardRemoved: ['Клавиатура внизу убрана.', 'Клавіатуру внизу прибрано.', 'The bottom keyboard was removed.'],
    addHint: ['Задачи добавляются в «Мои дела» кнопкой «+» или командой /add. Обычные сообщения здесь остаются вашими заметками.', 'Завдання додаються в «Мої справи» кнопкою «+» або командою /add. Звичайні повідомлення тут залишаються вашими нотатками.', 'Add tasks in “My tasks” with the “+” button or the /add command. Ordinary messages here stay as your notes.'],
    help: [
      `<b>Список дел: справка</b>

<b>Чат</b>
/add Купить хлеб завтра 18:00 — добавить дело в конец списка. Дата и время необязательны: сегодня, завтра, послезавтра, в пятницу, 25.01
Перешлите боту сообщение — он предложит сделать его делом. Под напоминанием есть кнопки «Готово», «Через час» и «Завтра»
/find хлеб — найти дело в списке и в истории (в приложении — кнопка 🔍). Напоминание заранее задаётся в настройках дела, утренняя сводка — в настройках ⚙
/list или «📱 Список» — дела на сегодня для телефона
/listpc или «💻 Список» — то же для ПК
/backup — прислать бэкап (файл JSON без шифрования)
/stats — статистика
/feedback текст — отправить отзыв автору бота (он увидит ваше имя)
Чтобы восстановить список, отправьте боту файл бэкапа и подтвердите замену
/help или «❓ Справка» — эта справка
/start — показать кнопки заново
Обычные сообщения остаются заметками.

В списке: ✅ сделано сегодня, 👉 следующее дело, в скобках время.

<b>Приложение «Мои дела»</b> (кнопка у поля ввода)
• Галочка — отметить дело. Мигает следующее по очереди.
• Название — свернуть или развернуть подзадачи; дело без них открывает редактор. Левая четверть названия не реагирует на нажатие.
• Название и всё правее него, включая кнопки, — перетащить (на телефоне удержать).
• При перетаскивании: зона 1 — верхний уровень, зона 2 — второй, правая часть — по месту; задержитесь на середине дела, чтобы сделать подзадачей.
• Кнопка настроек дела — редактор под строкой: название и описание, копирование текста, музыка, пауза, удаление. Пока ничего не изменено, его кнопка подтверждения открывает все настройки: пауза, удаление, повтор через 1–7 дней или по дням недели, дата и время, отключение расписания, дублирование.
• ▾ у дела — свернуть подзадачи. ⊟ у даты сворачивает или разворачивает все. Ещё одна кнопка там же скрывает дела на паузе. Обе функции отключаются в ⚙.
• + у дела — дело того же уровня или подзадача в начало или конец. Если поле пустое, кнопка открывает строку ввода прямо в дереве.
• 💡 у даты — советы и ваши заметки. Новые встают в начало, порядок меняется перетаскиванием за ≡. Бот присылает случайные из них в чат (частота настраивается в ⚙).
• В прошлом дне можно поставить или снять галочку: забытая отметка получает время 23:59, а возвращённая — своё прежнее.
• В прошлом дне нажатие на название дела без подзадач копирует текст, ⧉ копирует дело в сегодня.

<b>Нижняя панель</b>
↶ ↷ — отменить и вернуть
Свайп по верхней панели — прошлые и будущие дни; нажатие на дату открывает календарь. В будущем дне можно добавлять дела, у любых менять название и описание, копировать и перетаскивать их, а запланированные на этот день — ещё и удалять, и менять время. Перестановка действует с этого дня и не меняет сегодняшний список, кнопки отмены там управляют этими изменениями. Сегодня они стоят на паузе и включаются в свой день
⚙ — язык, напоминания, стиль галочек, музыка, маскот, срок хранения истории, частота бэкапа, ширина зон и обучение. Бэкап приходит после 9:00 без звука, если список изменился
+ — новое дело в начало или конец списка

<b>Клавиши на ПК</b>
Enter — того же уровня (внизу: в конец)
Alt+Enter — подзадача в конец
Ctrl+Enter — подзадача в начало (внизу: в начало)

<b>Правила</b>
Выполненные разовые дела исчезают на следующий день. Повторяющиеся остаются и ждут своего дня на паузе. Дела с будущей датой тоже на паузе. Если у дела указано время, бот пришлёт напоминание в чат (отключается в ⚙).

Часовой пояс берётся с устройства, на котором открыто приложение. После переезда откройте приложение, чтобы обновить его и в чате.`,
      `<b>Список справ: довідка</b>

<b>Чат</b>
/add Купити хліб завтра 18:00 — додати справу в кінець списку. Дата й час необовʼязкові: сьогодні, завтра, післязавтра, у пʼятницю, 25.01
Перешліть боту повідомлення — він запропонує зробити його справою. Під нагадуванням є кнопки «Готово», «Через годину» та «Завтра»
/find хліб — знайти справу в списку та в історії (у застосунку — кнопка 🔍). Нагадування заздалегідь задається в налаштуваннях справи, ранкове зведення — в налаштуваннях ⚙
/list або «📱 Список» — справи на сьогодні для телефона
/listpc або «💻 Список» — те саме для ПК
/backup — надіслати резервну копію (файл JSON без шифрування)
/stats — статистика
/feedback текст — надіслати відгук автору бота (він побачить ваше імʼя)
Щоб відновити список, надішліть боту файл копії та підтвердьте заміну
/help або «❓ Довідка» — ця довідка
/start — показати кнопки знову
Звичайні повідомлення залишаються нотатками.

У списку: ✅ зроблено сьогодні, 👉 наступна справа, у дужках час.

<b>Застосунок «Мої справи»</b> (кнопка біля поля введення)
• Позначка — відмітити справу. Блимає наступна за чергою.
• Назва — згорнути або розгорнути підзавдання; справа без них відкриває редактор. Ліва чверть назви не реагує на натискання.
• Назва й усе правіше від неї, включно з кнопками, — перетягнути (на телефоні утримати).
• Під час перетягування: зона 1 — верхній рівень, зона 2 — другий, права частина — за місцем; затримайтеся на середині справи, щоб зробити підзавданням.
• Кнопка налаштувань справи — редактор під рядком: назва та опис, копіювання тексту, музика, пауза, видалення. Поки нічого не змінено, його кнопка підтвердження відкриває всі налаштування: пауза, видалення, повтор через 1–7 днів або за днями тижня, дата й час, вимкнення розкладу, дублювання.
• ▾ біля справи — згорнути підзавдання. ⊟ біля дати згортає або розгортає все. Ще одна кнопка там само ховає справи на паузі. Обидві функції вимикаються в ⚙.
• + біля справи — справа того ж рівня або підзавдання на початок чи в кінець. Якщо поле порожнє, кнопка відкриває рядок введення прямо в дереві.
• 💡 біля дати — поради та ваші нотатки. Нові стають на початок, порядок змінюється перетягуванням за ≡. Бот надсилає випадкові з них у чат (частота налаштовується в ⚙).
• У минулому дні можна поставити або зняти позначку: забута отримує час 23:59, а повернута — свій колишній.
• У минулому дні натискання на назву справи без підзавдань копіює текст, ⧉ копіює справу в сьогодні.

<b>Нижня панель</b>
↶ ↷ — скасувати та повернути
Свайп верхньою панеллю — минулі й майбутні дні; натискання на дату відкриває календар. У майбутньому дні можна додавати справи, у будь-яких змінювати назву й опис, копіювати та перетягувати їх, а заплановані на цей день — ще й видаляти та змінювати час. Сьогодні вони на паузі та вмикаються у свій день. Перетягувати там можна будь-які справи: новий порядок діє з того дня і не змінює сьогоднішній список.
⚙ — мова, нагадування, стиль позначок, музика, маскот, термін зберігання історії, частота копій, ширина зон і навчання. Копія надходить після 9:00 без звуку, якщо список змінився
+ — нова справа на початок або в кінець списку

<b>Клавіші на ПК</b>
Enter — того ж рівня (внизу: в кінець)
Alt+Enter — підзавдання в кінець
Ctrl+Enter — підзавдання на початок (внизу: на початок)

<b>Правила</b>
Виконані разові справи зникають наступного дня. Повторювані залишаються й чекають свого дня на паузі. Справи з майбутньою датою теж на паузі. Якщо у справи вказано час, бот надішле нагадування в чат (вимикається в ⚙).

Часовий пояс береться з пристрою, на якому відкрито застосунок. Після переїзду відкрийте застосунок, щоб оновити його і в чаті.`,
      `<b>To-do list: help</b>

<b>Chat</b>
/add Buy bread tomorrow 18:00 — add a task to the end of the list. The date and time are optional: today, tomorrow, on friday, 25.01
Forward a message to the bot to make it a task. A reminder has the buttons “Done”, “In an hour” and “Tomorrow”
/find bread — search the list and the history (the 🔍 button in the app). An advance reminder is set in the task settings, the morning summary in ⚙
/list or “📱 List” — today’s tasks for a phone
/listpc or “💻 List” — the same for a PC
/backup — get a backup (unencrypted JSON file)
/stats — statistics
/feedback text — send feedback to the bot author (they will see your name)
To restore the list, send the bot a backup file and confirm the replacement
/help or “❓ Help” — this help
/start — show the buttons again
Ordinary messages stay as notes.

In the list: ✅ done today, 👉 next task, time in brackets.

<b>The “My tasks” app</b> (button next to the message field)
• Checkbox — mark a task done. The next one in line blinks.
• Name — collapses or expands the subtasks; a task without them opens its editor. The left quarter of the name ignores taps.
• The name and everything to its right, buttons included — drag (on a phone, hold first).
• While dragging: zone 1 is the top level, zone 2 the second, the right part places freely; rest on the middle of a task to make a subtask.
• Task settings button — opens the editor under the row: name and description, copy text, music, pause, delete. While nothing is changed, its confirm button opens all settings: repeat every 1–7 days, on weekdays or days of the month, date and time, turn the schedule off, duplicate.
• ▾ next to a task — collapse subtasks. ⊟ by the date collapses or expands all. Another button there hides paused tasks. Both can be turned off in ⚙.
• + next to a task — a task on the same level, or a subtask at the start or end. If the field is empty, the button opens a typing row right in the tree.
• 💡 by the date — advice and your own notes. New ones go to the top, drag ≡ to reorder. The bot sends random ones to the chat (set how often in ⚙).
• On a past day you can check or uncheck a task: a late check mark gets the time 23:59, a restored one gets its own time back.
• On a past day a tap on the name of a task without subtasks copies its text, ⧉ copies the task to today.

<b>Bottom bar</b>
↶ ↷ — undo and redo
A swipe on the top panel — past and future days; a tap on the date opens the calendar. On a future day you can add tasks and rename, describe, copy or drag any of them; those planned for that day can also be deleted and timed. The new order applies from that day and leaves today’s list as it is; undo there takes these changes back. They stay paused today and start on their day
⚙ — language, reminders, checkbox style, music, mascot, history length, backup frequency, zone width and the tour. A backup arrives silently after 9:00 if the list has changed
+ — a new task at the top or end of the list

<b>PC keys</b>
Enter — same level (bottom button: to the end)
Alt+Enter — subtask at the end
Ctrl+Enter — subtask at the start (bottom button: to the top)

<b>Rules</b>
Done one-off tasks disappear the next day. Repeating ones stay and wait, paused, for their day. Tasks with a future date are paused too. If a task has a time, the bot sends a reminder to the chat (can be turned off in ⚙).

The time zone comes from the device where the app is open. After moving, open the app to update it in the chat as well.`,
    ],
  };
  TIPS.forEach((tip, i) => { T[`tip${i + 1}`] = tip; });
  // returns a translator for the language; {name} placeholders are filled from vars
  const translator = (lang) => {
    const i = LANGS.indexOf(LANGS.includes(lang) ? lang : DEFAULT);
    return (key, vars = {}) => T[key][i].replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  };
  const api = { LANGS, DEFAULT, TIP_COUNT, TIP_LIMIT, NAME_LIMIT, TASK_LIMIT, translator };
  if (typeof module !== 'undefined') module.exports = api;
  else root.I18N = api;
})(this);
