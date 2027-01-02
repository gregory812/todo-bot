// List templates: a parent task with subtasks, inserted at the end of the list in one tap.
// Built-in ones live here, own ones are kept by the server.
// sections: [ru, uk, en], templates of rows [level, ru, uk, en]
const BUILT_IN = [
[['Спорт', 'Спорт', 'Sport'], [
  [[0, 'Приседания', 'Присідання', 'Squats'], ...[1, 2, 3, 4].map((n) => [1, `Подход ${n}: 10 приседаний`, `Підхід ${n}: 10 присідань`, `Set ${n}: 10 squats`])],
  [[0, 'Утренняя разминка', 'Ранкова розминка', 'Morning warm-up'], [1, 'Наклоны головы', 'Нахили голови', 'Neck tilts'],
    [1, 'Круги плечами', 'Кола плечима', 'Shoulder circles'], [1, 'Наклоны корпуса', 'Нахили тулуба', 'Torso bends'],
    [1, '10 приседаний', '10 присідань', '10 squats'], [1, 'Потянуться', 'Потягнутися', 'Stretch']],
  [[0, 'Растяжка после тренировки', 'Розтяжка після тренування', 'Stretching after a workout'],
    [1, 'Шея и плечи', 'Шия та плечі', 'Neck and shoulders'],
    [1, 'Спина', 'Спина', 'Back'],
    [1, 'Передняя поверхность бедра', 'Передня поверхня стегна', 'Front of the thighs'],
    [1, 'Задняя поверхность бедра', 'Задня поверхня стегна', 'Back of the thighs'],
    [1, 'Икры', 'Литки', 'Calves']],
]],
[['Рецепты', 'Рецепти', 'Recipes'], [
  [[0, 'Омлет', 'Омлет', 'Omelette'], [1, 'Взбить 3 яйца с молоком и солью', 'Збити 3 яйця з молоком і сіллю', 'Beat 3 eggs with milk and salt'],
    [1, 'Разогреть сковороду с маслом', 'Розігріти пательню з маслом', 'Heat a pan with butter'],
    [1, 'Вылить смесь, накрыть крышкой', 'Вилити суміш, накрити кришкою', 'Pour in and cover'],
    [1, 'Готовить 5 минут на слабом огне', 'Готувати 5 хвилин на слабкому вогні', 'Cook 5 minutes on low heat']],
  [[0, 'Гречка', 'Гречка', 'Buckwheat'],
    [1, 'Промыть 1 стакан крупы', 'Промити 1 склянку крупи', 'Rinse 1 cup of buckwheat'],
    [1, 'Залить 2 стаканами воды, посолить', 'Залити 2 склянками води, посолити', 'Add 2 cups of water and salt'],
    [1, 'Довести до кипения', 'Довести до кипіння', 'Bring to the boil'],
    [1, 'Варить под крышкой 20 минут', 'Варити під кришкою 20 хвилин', 'Simmer covered for 20 minutes']],
  [[0, 'Паста с томатным соусом', 'Паста з томатним соусом', 'Pasta with tomato sauce'],
    [1, 'Вскипятить воду и посолить', 'Закипʼятити воду й посолити', 'Boil salted water'],
    [1, 'Отварить пасту по времени на упаковке', 'Відварити пасту за часом на упаковці', 'Cook the pasta as the packet says'],
    [1, 'Обжарить чеснок в масле', 'Обсмажити часник в олії', 'Fry garlic in oil'],
    [1, 'Добавить томаты и тушить 10 минут', 'Додати томати й тушкувати 10 хвилин', 'Add tomatoes and simmer 10 minutes'],
    [1, 'Смешать пасту с соусом', 'Змішати пасту з соусом', 'Mix the pasta with the sauce']],
]],
[['Дом', 'Дім', 'Home'], [
  [[0, 'Уборка комнаты', 'Прибирання кімнати', 'Room cleaning'], [1, 'Собрать вещи по местам', 'Розкласти речі по місцях', 'Put things away'],
    [1, 'Вытереть пыль', 'Витерти пил', 'Dust'], [1, 'Пропылесосить', 'Пропилососити', 'Vacuum'], [1, 'Вынести мусор', 'Винести сміття', 'Take out the rubbish']],
  [[0, 'Уборка кухни', 'Прибирання кухні', 'Kitchen cleaning'],
    [1, 'Помыть посуду', 'Помити посуд', 'Wash the dishes'],
    [1, 'Протереть плиту и столы', 'Протерти плиту та столи', 'Wipe the stove and counters'],
    [1, 'Проверить холодильник', 'Перевірити холодильник', 'Check the fridge'],
    [1, 'Помыть пол', 'Помити підлогу', 'Mop the floor']],
]],
[['Поездки и выход из дома', 'Поїздки та вихід із дому', 'Trips and going out'], [
  [[0, 'Сборы в поездку', 'Збори в поїздку', 'Packing for a trip'], [1, 'Документы и деньги', 'Документи й гроші', 'Documents and money'],
    [1, 'Зарядки и наушники', 'Зарядки й навушники', 'Chargers and headphones'], [1, 'Одежда', 'Одяг', 'Clothes'],
    [1, 'Гигиена и лекарства', 'Гігієна та ліки', 'Toiletries and medicines'], [1, 'Выключить свет и воду', 'Вимкнути світло й воду', 'Turn off lights and water']],
  [[0, 'Перед выходом из дома', 'Перед виходом із дому', 'Before leaving home'],
    [1, 'Ключи, телефон, кошелёк', 'Ключі, телефон, гаманець', 'Keys, phone, wallet'],
    [1, 'Выключить плиту и утюг', 'Вимкнути плиту та праску', 'Turn off the stove and the iron'],
    [1, 'Закрыть окна', 'Зачинити вікна', 'Close the windows'],
    [1, 'Запереть дверь', 'Замкнути двері', 'Lock the door']],
]],
];
const builtIn = () => {
  const i = Math.max(['ru', 'uk', 'en'].indexOf(lang), 0);
  return BUILT_IN.map(([titles, templates]) => ({ title: titles[i], templates: templates.map((rows) => {
    const items = rows.map((row) => ({ level: row[0], name: row[i + 1] }));
    return { name: items[0].name, items };
  }) }));
};
const openSections = new Set(); // stay open while the list is drawn anew

let ownTab = false;
let ownTemplates = []; // as the server last told; null while it could not be read
async function askTemplates(action, extra = {}) {
  const r = await fetch('/api', { method: 'POST', signal: AbortSignal.timeout?.(20000), body: JSON.stringify({ initData: tg.initData, tz, action, ...extra }) });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

function showTemplates(open) {
  $('templatesBuiltIn').ariaPressed = !ownTab;
  $('templatesOwn').ariaPressed = ownTab;
  const shown = ownTab ? ownTemplates : builtIn();
  if (!shown?.length) {
    return $('templateList').replaceChildren(el('p', { className: 'statsEmpty', textContent: t(shown ? 'noTemplates' : 'failed') }));
  }
  const draw = (template) => {
    const box = el('div', { className: 'template' });
    const head = el('button', { type: 'button', className: 'templateName', textContent: template.name, ariaExpanded: template.name === open,
      onclick: () => showTemplates(template.name === open ? null : template.name) });
    box.append(head);
    if (template.name !== open) return box;
    for (const item of template.items.slice(1)) {
      const line = el('p', { textContent: item.name });
      line.style.paddingLeft = item.level * 16 + 'px';
      box.append(line);
    }
    const row = el('div', { className: 'row' });
    row.append(el('button', { type: 'button', className: 'add', textContent: t('templateAdd'), onclick: () => {
      $('templates').close();
      placeTemplate(template);
    } }));
    if (ownTab) {
      const remove = el('button', { type: 'button', className: 'danger', textContent: t('remove') });
      remove.onclick = async () => { // the second tap confirms
        if (!remove.dataset.sure) { remove.dataset.sure = '1'; remove.textContent = t('templateSure'); return; }
        try { ownTemplates = (await askTemplates('templateDelete', { template: template.id })).templates; } catch { return toast(t('failed')); }
        showTemplates();
      };
      row.append(remove);
    }
    box.append(row);
    return box;
  };
  $('templateList').replaceChildren(...shown.map((entry) => {
    if (ownTab) return draw(entry);
    const section = el('details', { className: 'templateSection', open: openSections.has(entry.title) });
    section.ontoggle = () => openSections[section.open ? 'add' : 'delete'](entry.title);
    section.append(el('summary', { textContent: entry.title }), ...entry.templates.map(draw));
    return section;
  }));
}
// shows every place of the list, a tap on one inserts the template there
function placeTemplate(template) {
  if (![...$('list').children].some((x) => x.dataset.id)) return send('template', { items: template.items });
  placing = template;
  openPick(null, $('add'));
  placing = null;
  if (pick) pick.template = template;
}
async function openTemplates() {
  if (draft) draft.close(true);
  closePick();
  showTemplates();
  $('templates').showModal();
  try { ownTemplates = (await askTemplates('templates')).templates; } catch { ownTemplates = null; }
  showTemplates();
}
async function saveTemplate(id) {
  await queue; // the task may still be on its way to the server
  try {
    const { error, templates } = await askTemplates('templateSave', { id });
    if (error) return toast(t(error));
    ownTemplates = templates;
    toast(t('templateSaved'));
  } catch { toast(t('failed')); }
}

$('templatesBuiltIn').onclick = () => { ownTab = false; showTemplates(); };
$('templatesOwn').onclick = () => { ownTab = true; showTemplates(); };
$('templatesClose').onclick = () => $('templates').close();
$('templatesOpen').onclick = openTemplates;
$('saveTemplate').onclick = async () => {
  const { id } = repeated;
  $('repeat').close();
  await saveFields();
  saveTemplate(id);
};
// the button is on the screen while a place or a name of a new task is chosen
new MutationObserver(() => {
  $('templatesOpen').hidden = offset < 0 || !((pick && !pick.move && !pick.template) || (draft && !draft.editor));
}).observe($('list'), { childList: true });
