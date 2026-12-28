// Interface texts shared by the server and the Mini App. Every entry is [Russian, Ukrainian, English].
(function (root) {
  const LANGS = ['ru', 'uk', 'en']; // order of the translations in every entry
  const DEFAULT = 'en';
  const TIP_COUNT = 24; // built-in advice: keys tip1..tip24
  const TIP_LIMIT = 50; // the longest list of advice and notes of a user
  const T = {
    locale: ['ru-RU', 'uk-UA', 'en-GB'],
    appName: ['Мои дела', 'Мої справи', 'My tasks'],
    loading: ['Загрузка…', 'Завантаження…', 'Loading…'],
    undo: ['Отменить', 'Скасувати', 'Undo'],
    redo: ['Вернуть', 'Повернути', 'Redo'],
    settings: ['Настройки', 'Налаштування', 'Settings'],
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
    zonesTitle: ['Ширина зон перетаскивания, % экрана', 'Ширина зон перетягування, % екрана', 'Drag zone width, % of screen'],
    zone: ['Зона', 'Зона', 'Zone'],
    tipEveryTitle: ['Советы в чат', 'Поради в чат', 'Advice in the chat'],
    tipIdleTitle: ['Совет, если вас долго нет', 'Порада, якщо вас довго немає', 'Advice when you are away'],
    weeks2: ['2 недели', '2 тижні', '2 weeks'],
    tipsFull: ['Список полон: удалите лишний совет', 'Список повний: видаліть зайву пораду', 'The list is full: delete a tip first'],
    reminders: ['Напоминания в чат', 'Нагадування в чат', 'Reminders in the chat'],
    on: ['Вкл', 'Увімк', 'On'],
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
    mascotOption: ['Маскот', 'Маскот', 'Mascot'],
    duplicate: ['Дублировать', 'Дублювати', 'Duplicate'],
    tips: ['Советы и заметки', 'Поради та нотатки', 'Tips and notes'],
    tipPlaceholder: ['Ваша заметка или правило', 'Ваша нотатка або правило', 'Your note or rule'],
    tip1: ['Начинайте день с самого важного дела, пока есть силы. Остальное подождёт.', 'Починайте день з найважливішої справи, поки є сили. Решта зачекає.', 'Start the day with the most important task while you have energy. The rest can wait.'],
    tip2: ['Большое дело разбейте на шаги. Первый шаг сделайте таким маленьким, чтобы его было легко начать прямо сейчас.', 'Велику справу розбийте на кроки. Перший крок зробіть таким малим, щоб його було легко почати просто зараз.', 'Break a big task into steps. Make the first one so small that it is easy to start right now.'],
    tip3: ['Новую привычку привязывайте к старой: «после утреннего кофе — 10 минут чтения». Пропустили день — вернитесь на следующий.', 'Нову звичку прив’язуйте до старої: «після ранкової кави — 10 хвилин читання». Пропустили день — поверніться наступного.', 'Attach a new habit to an old one: “after morning coffee, 10 minutes of reading”. Missed a day? Come back the next one.'],
    tip4: ['Дело занимает меньше двух минут? Сделайте его сразу, не откладывая в список.', 'Справа займає менше двох хвилин? Зробіть її одразу, не відкладаючи в список.', 'Does it take less than two minutes? Do it right away instead of listing it.'],
    tip5: ['Выберите на день не больше трёх главных дел. Остальное — по возможности.', 'Оберіть на день не більше трьох головних справ. Решта — за можливості.', 'Pick no more than three main tasks for the day. The rest is a bonus.'],
    tip6: ['Начинайте название задачи с глагола: не «Врач», а «Записаться к врачу».', 'Починайте назву завдання з дієслова: не «Лікар», а «Записатися до лікаря».', 'Start a task name with a verb: not “Doctor” but “Book a doctor’s appointment”.'],
    tip7: ['Поработайте 25 минут без отвлечений, потом отдохните 5.', 'Попрацюйте 25 хвилин без відволікань, потім відпочиньте 5.', 'Work for 25 minutes without distractions, then rest for 5.'],
    tip8: ['Похожие мелкие дела — звонки, письма, оплаты — делайте одним блоком.', 'Схожі дрібні справи — дзвінки, листи, оплати — робіть одним блоком.', 'Batch similar small tasks, such as calls, emails and payments.'],
    tip9: ['Оставляйте в дне свободное время: дела часто занимают больше, чем кажется.', 'Залишайте в дні вільний час: справи часто займають більше, ніж здається.', 'Leave free time in your day: tasks often take longer than expected.'],
    tip10: ['Вечером потратьте пять минут на план на завтра, и утром будет проще начать.', 'Увечері приділіть п’ять хвилин плану на завтра, і вранці буде легше почати.', 'Spend five minutes in the evening planning tomorrow to make the morning easier.'],
    tip11: ['Раз в неделю просматривайте список: лишнее удалите, важному назначьте дату.', 'Раз на тиждень переглядайте список: зайве видаліть, важливому призначте дату.', 'Review the list once a week: delete what is not needed and date what matters.'],
    tip12: ['Задача откладывается уже который день? Разбейте её, перенесите на дату или честно удалите.', 'Завдання відкладається вже котрий день? Розбийте його, перенесіть на дату або чесно видаліть.', 'Has a task been put off for days? Split it, give it a date or delete it.'],
    tip13: ['Сначала сделайте неприятное дело: после него остальное кажется легче.', 'Спершу зробіть неприємну справу: після неї решта здається легшою.', 'Do the unpleasant task first: everything else feels easier after it.'],
    tip14: ['Не хочется начинать? Договоритесь с собой всего на пять минут. Часто дальше идёт само.', 'Не хочеться починати? Домовтеся із собою лише на п’ять хвилин. Часто далі йде саме.', 'Do not feel like starting? Promise yourself just five minutes. Often you will keep going.'],
    tip15: ['Уберите телефон в другую комнату, пока заняты важным делом.', 'Приберіть телефон в іншу кімнату, поки зайняті важливою справою.', 'Leave your phone in another room while you do important work.'],
    tip16: ['Одно дело за раз: переключение между задачами отнимает время и внимание.', 'Одна справа за раз: перемикання між завданнями забирає час і увагу.', 'One thing at a time: switching between tasks costs time and attention.'],
    tip17: ['Заранее решите, что значит «готово», чтобы не доделывать бесконечно.', 'Заздалегідь вирішіть, що означає «готово», щоб не доробляти безкінечно.', 'Decide in advance what “done” means, so you do not polish forever.'],
    tip18: ['Записывайте идеи и поручения сразу: голова нужна, чтобы думать, а не помнить.', 'Записуйте ідеї та доручення одразу: голова потрібна, щоб думати, а не пам’ятати.', 'Write ideas and requests down at once: your head is for thinking, not for remembering.'],
    tip19: ['Сложные задачи ставьте на то время дня, когда у вас больше всего сил.', 'Складні завдання ставте на той час дня, коли у вас найбільше сил.', 'Put hard tasks at the time of day when you have the most energy.'],
    tip20: ['Умейте отказываться: новое дело отнимает время у тех, что уже в списке.', 'Умійте відмовлятися: нова справа забирає час у тих, що вже в списку.', 'Learn to say no: a new task takes time from those already on the list.'],
    tip21: ['Отдых тоже дело. Запланируйте его так же, как работу.', 'Відпочинок теж справа. Заплануйте його так само, як роботу.', 'Rest is a task too. Plan it just like work.'],
    tip22: ['В конце дня отметьте, что получилось. Это мотивирует лучше, чем список несделанного.', 'Наприкінці дня відзначте, що вдалося. Це мотивує краще, ніж список незробленого.', 'At the end of the day note what worked out. It motivates more than a list of what did not.'],
    tip23: ['Если ждёте чьего-то ответа, назначьте дату, когда напомнить о себе.', 'Якщо чекаєте на чиюсь відповідь, призначте дату, коли нагадати про себе.', 'Waiting for someone’s reply? Set a date to follow up.'],
    tip24: ['Приготовьте всё нужное заранее: так начать намного проще.', 'Приготуйте все потрібне заздалегідь: так почати набагато простіше.', 'Get everything ready in advance: it makes starting much easier.'],
    music: ['Музыка к делам', 'Музика до справ', 'Music for tasks'],
    musicButton: ['Кнопка 🎵 в окне задачи', 'Кнопка 🎵 у вікні завдання', '🎵 button in the task window'],
    musicStyles: ['Стили (добавляются в поиск)', 'Стилі (додаються в пошук)', 'Styles (added to the search)'],
    musicCustom: ['Свой стиль или исполнитель', 'Свій стиль або виконавець', 'Your own style or artist'],
    musicHint: ['Запрос уходит в YouTube Music. С переводом название дела получает ещё и сервис MyMemory: не включайте его для личных дел.', 'Запит надсилається в YouTube Music. З перекладом назву справи отримує ще й сервіс MyMemory: не вмикайте його для особистих справ.', 'The search goes to YouTube Music. With translation the task name also goes to the MyMemory service: do not use it for personal tasks.'],
    musicFind: ['Найти музыку', 'Знайти музику', 'Find music'],
    musicUseName: ['Искать по названию дела', 'Шукати за назвою справи', 'Search by the task name'],
    musicWestern: ['Западная музыка (перевод названия)', 'Західна музика (переклад назви)', 'Western music (translate the name)'],
    musicInstrumental: ['Только без слов', 'Лише без слів', 'Instrumental only'],
    musicMood: ['Настроение', 'Настрій', 'Mood'],
    moodAny: ['Любое', 'Будь-який', 'Any'],
    moodEnergetic: ['Бодрое', 'Бадьорий', 'Energetic'],
    moodCalm: ['Спокойное', 'Спокійний', 'Calm'],
    moodFocus: ['Для концентрации', 'Для концентрації', 'For focus'],
    musicAsk: ['Открывать это окно перед поиском', 'Відкривати це вікно перед пошуком', 'Open this window before searching'],
    musicSearch: ['Искать', 'Шукати', 'Search'],
    groupFocus: ['Для концентрации', 'Для концентрації', 'For focus'],
    groupActive: ['Для спорта и уборки', 'Для спорту та прибирання', 'For sport and cleaning'],
    groupRest: ['Для отдыха', 'Для відпочинку', 'For rest'],
    groupMood: ['Для настроения', 'Для настрою', 'For the mood'],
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
    noResponse: ['Сервер не отвечает. Проверьте интернет и откройте список снова.', 'Сервер не відповідає. Перевірте інтернет і відкрийте список знову.', 'The server is not responding. Check your connection and reopen the list.'],
    failed: ['Не удалось выполнить.', 'Не вдалося виконати.', 'The action failed.'],
    daysShort: ['дн', 'дн', 'd'],
    addAfter: ['Добавить после этой', 'Додати після цього', 'Add after this one'],
    configure: ['Настроить задачу', 'Налаштувати завдання', 'Task settings'],
    holdToDrag: ['Удерживайте, чтобы перетащить', 'Утримуйте, щоб перетягнути', 'Hold to drag'],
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
    tourNameText: ['Нажмите, чтобы открыть дело: название, описание (📝), пауза, музыка, удаление. Левая треть не реагирует на нажатие.', 'Натисніть, щоб відкрити справу: назва, опис (📝), пауза, музика, видалення. Ліва третина не реагує на натискання.', 'Tap to open the task: name, description (📝), pause, music, delete. The left third ignores taps.'],
    tourDrag: ['Перетаскивание', 'Перетягування', 'Dragging'],
    tourDragText: ['Тяните за название или место правее (на телефоне сначала удержите). Зона 1 — верхний уровень, зона 2 — второй, правее — по месту; наведите на дело, чтобы сделать подзадачей.', 'Тягніть за назву або місце правіше (на телефоні спершу утримайте). Зона 1 — верхній рівень, зона 2 — другий, правіше — за місцем; наведіть на справу, щоб зробити підзавданням.', 'Drag by the name or anywhere to its right (on a phone, hold first). Zone 1 is the top level, zone 2 the second, further right places freely; hover over a task to make a subtask.'],
    tourSettings: ['Настройки дела', 'Налаштування справи', 'Task settings'],
    tourSettingsText: ['Пауза, удаление, повтор через несколько дней или по дням недели, дата и время, дублирование.', 'Пауза, видалення, повтор через кілька днів або за днями тижня, дата й час, дублювання.', 'Pause, delete, repeat every few days or on weekdays, date and time, duplicate.'],
    tourPlus: ['Добавить рядом', 'Додати поруч', 'Add next to it'],
    tourPlusText: ['Новое дело того же уровня или подзадача в начало или конец.', 'Нова справа того ж рівня або підзавдання на початок чи в кінець.', 'A new task on the same level, or a subtask at the start or end.'],
    tourAdd: ['Новое дело', 'Нова справа', 'New task'],
    newItem: ['Новое дело', 'Нова справа', 'New task'],
    copyText: ['Копировать текст', 'Копіювати текст', 'Copy text'],
    tourAddText: ['Добавляет дело в начало или конец списка.', 'Додає справу на початок або в кінець списку.', 'Adds a task to the top or the end of the list.'],
    tourUndo: ['Отмена', 'Скасування', 'Undo'],
    tourUndoText: ['↶ отменяет последнее изменение, а соседняя ↷ возвращает его.', '↶ скасовує останню зміну, а сусідня ↷ повертає її.', '↶ undoes the last change and ↷ brings it back.'],
    tourDays: ['Другие дни', 'Інші дні', 'Other days'],
    tourDaysText: ['Свайп по верхней панели листает дни, а нажатие на дату открывает календарь. Прошлое только для просмотра, а на будущий день можно планировать дела: сегодня они будут на паузе.', 'Свайп верхньою панеллю гортає дні, а натискання на дату відкриває календар. Минуле лише для перегляду, а на майбутній день можна планувати справи: сьогодні вони будуть на паузі.', 'Swipe the top panel to switch days, or tap the date to open the calendar. The past is read-only; you can plan tasks for a future day, and they stay paused today.'],
    tourOptionsText: ['Срок хранения истории, частота бэкапа, ширина зон, язык, напоминания и это обучение.', 'Термін зберігання історії, частота копій, ширина зон, мова, нагадування та це навчання.', 'History length, backup frequency, zone width, language, reminders and this tour.'],

    phone: ['📱 Список', '📱 Список', '📱 List'],
    pc: ['💻 Список', '💻 Список', '💻 List'],
    helpButton: ['❓ Справка', '❓ Довідка', '❓ Help'],
    cmdAdd: ['Добавить дело', 'Додати справу', 'Add a task'],
    addHow: ['Напишите дело после команды, например: /add Купить хлеб 18:00', 'Напишіть справу після команди, наприклад: /add Купити хліб 18:00', 'Write the task after the command, for example: /add Buy bread 18:00'],
    added: ['Добавлено: {name}', 'Додано: {name}', 'Added: {name}'],
    cmdList: ['Список для телефона', 'Список для телефона', 'List for phone'],
    cmdListPc: ['Список для ПК', 'Список для ПК', 'List for PC'],
    cmdBackup: ['Прислать бэкап', 'Надіслати резервну копію', 'Send a backup'],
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
    badFile: ['Не удалось прочитать файл. Нужен бэкап этого бота (JSON до 5 МБ).', 'Не вдалося прочитати файл. Потрібна резервна копія цього бота (JSON до 5 МБ).', 'Could not read the file. A backup from this bot is needed (JSON up to 5 MB).'],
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
/add Купить хлеб 18:00 — добавить дело в конец списка (время необязательно)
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
• Название — открыть дело под строкой: название и описание (📝), копирование текста, пауза, музыка, удаление. Левая треть названия не реагирует на нажатие.
• Название и всё правее него, включая кнопки, — перетащить (на телефоне удержать).
• При перетаскивании: зона 1 — верхний уровень, зона 2 — второй, правая часть — по месту; наведите на дело, чтобы сделать подзадачей.
• Кнопка настроек дела — пауза, удаление, повтор через 1–7 дней или по дням недели, дата и время, отключение расписания, дублирование.
• ▾ у дела — свернуть подзадачи. ⊟ у даты сворачивает или разворачивает все. Ещё одна кнопка там же скрывает дела на паузе. Обе функции отключаются в ⚙.
• + у дела — дело того же уровня или подзадача в начало или конец. Если поле пустое, кнопка открывает строку ввода прямо в дереве.
• 💡 у даты — советы и ваши заметки. Новые встают в начало, порядок меняется перетаскиванием за ≡. Бот присылает их в чат по очереди сверху (частота настраивается в ⚙).
• В прошлом дне нажатие на название копирует текст, ⧉ копирует дело в сегодня.

<b>Нижняя панель</b>
↶ ↷ — отменить и вернуть
Свайп по верхней панели — прошлые и будущие дни; нажатие на дату открывает календарь. В будущем дне можно добавлять дела, запланированные на этот день — изменять и удалять, а перетаскивать любые. Перестановка действует с этого дня и не меняет сегодняшний список, кнопки отмены там управляют этими изменениями. Сегодня они стоят на паузе и включаются в свой день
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
/add Купити хліб 18:00 — додати справу в кінець списку (час необовʼязковий)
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
• Назва — відкрити справу під рядком: назва та опис (📝), копіювання тексту, пауза, музика, видалення. Ліва третина назви не реагує на натискання.
• Назва й усе правіше від неї, включно з кнопками, — перетягнути (на телефоні утримати).
• Під час перетягування: зона 1 — верхній рівень, зона 2 — другий, права частина — за місцем; наведіть на справу, щоб зробити підзавданням.
• Кнопка налаштувань справи — пауза, видалення, повтор через 1–7 днів або за днями тижня, дата й час, вимкнення розкладу, дублювання.
• ▾ біля справи — згорнути підзавдання. ⊟ біля дати згортає або розгортає все. Ще одна кнопка там само ховає справи на паузі. Обидві функції вимикаються в ⚙.
• + біля справи — справа того ж рівня або підзавдання на початок чи в кінець. Якщо поле порожнє, кнопка відкриває рядок введення прямо в дереві.
• 💡 біля дати — поради та ваші нотатки. Нові стають на початок, порядок змінюється перетягуванням за ≡. Бот надсилає їх у чат по черзі згори (частота налаштовується в ⚙).
• У минулому дні натискання на назву копіює текст, ⧉ копіює справу в сьогодні.

<b>Нижня панель</b>
↶ ↷ — скасувати та повернути
Свайп верхньою панеллю — минулі й майбутні дні; натискання на дату відкриває календар. У майбутньому дні можна додавати справи, а заплановані на цей день — змінювати, видаляти та перетягувати. Сьогодні вони на паузі та вмикаються у свій день. Перетягувати там можна будь-які справи: новий порядок діє з того дня і не змінює сьогоднішній список.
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
/add Buy bread 18:00 — add a task to the end of the list (time is optional)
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
• Name — opens the task under its row: name and description (📝), copy text, pause, music, delete. The left third of the name ignores taps.
• The name and everything to its right, buttons included — drag (on a phone, hold first).
• While dragging: zone 1 is the top level, zone 2 the second, the right part places freely; hover over a task to make a subtask.
• Task settings button — pause, delete, repeat every 1–7 days or on weekdays, date and time, turn the schedule off, duplicate.
• ▾ next to a task — collapse subtasks. ⊟ by the date collapses or expands all. Another button there hides paused tasks. Both can be turned off in ⚙.
• + next to a task — a task on the same level, or a subtask at the start or end. If the field is empty, the button opens a typing row right in the tree.
• 💡 by the date — advice and your own notes. New ones go to the top, drag ≡ to reorder. The bot sends them to the chat in turn from the top (set how often in ⚙).
• On a past day a tap on a name copies its text, ⧉ copies the task to today.

<b>Bottom bar</b>
↶ ↷ — undo and redo
A swipe on the top panel — past and future days; a tap on the date opens the calendar. On a future day you can add tasks, edit and delete those planned for it, and drag any task. The new order applies from that day and leaves today’s list as it is; undo there takes these changes back. They stay paused today and start on their day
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
  // returns a translator for the language; {name} placeholders are filled from vars
  const translator = (lang) => {
    const i = LANGS.indexOf(LANGS.includes(lang) ? lang : DEFAULT);
    return (key, vars = {}) => T[key][i].replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  };
  const api = { LANGS, DEFAULT, TIP_COUNT, TIP_LIMIT, translator };
  if (typeof module !== 'undefined') module.exports = api;
  else root.I18N = api;
})(this);
