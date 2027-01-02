// List templates: a parent task with subtasks, inserted at the end of the list in one tap.
// Built-in ones live here, own ones are kept by the server.
// [level, ru, uk, en]
const BUILT_IN = [
  [[0, 'Приседания', 'Присідання', 'Squats'], ...[1, 2, 3, 4].map((n) => [1, `Подход ${n}: 10 приседаний`, `Підхід ${n}: 10 присідань`, `Set ${n}: 10 squats`])],
  [[0, 'Утренняя разминка', 'Ранкова розминка', 'Morning warm-up'], [1, 'Наклоны головы', 'Нахили голови', 'Neck tilts'],
    [1, 'Круги плечами', 'Кола плечима', 'Shoulder circles'], [1, 'Наклоны корпуса', 'Нахили тулуба', 'Torso bends'],
    [1, '10 приседаний', '10 присідань', '10 squats'], [1, 'Потянуться', 'Потягнутися', 'Stretch']],
  [[0, 'Омлет', 'Омлет', 'Omelette'], [1, 'Взбить 3 яйца с молоком и солью', 'Збити 3 яйця з молоком і сіллю', 'Beat 3 eggs with milk and salt'],
    [1, 'Разогреть сковороду с маслом', 'Розігріти пательню з маслом', 'Heat a pan with butter'],
    [1, 'Вылить смесь, накрыть крышкой', 'Вилити суміш, накрити кришкою', 'Pour in and cover'],
    [1, 'Готовить 5 минут на слабом огне', 'Готувати 5 хвилин на слабкому вогні', 'Cook 5 minutes on low heat']],
  [[0, 'Сборы в поездку', 'Збори в поїздку', 'Packing for a trip'], [1, 'Документы и деньги', 'Документи й гроші', 'Documents and money'],
    [1, 'Зарядки и наушники', 'Зарядки й навушники', 'Chargers and headphones'], [1, 'Одежда', 'Одяг', 'Clothes'],
    [1, 'Гигиена и лекарства', 'Гігієна та ліки', 'Toiletries and medicines'], [1, 'Выключить свет и воду', 'Вимкнути світло й воду', 'Turn off lights and water']],
  [[0, 'Уборка комнаты', 'Прибирання кімнати', 'Room cleaning'], [1, 'Собрать вещи по местам', 'Розкласти речі по місцях', 'Put things away'],
    [1, 'Вытереть пыль', 'Витерти пил', 'Dust'], [1, 'Пропылесосить', 'Пропилососити', 'Vacuum'], [1, 'Вынести мусор', 'Винести сміття', 'Take out the rubbish']],
];
const builtIn = () => BUILT_IN.map((rows) => {
  const i = Math.max(['ru', 'uk', 'en'].indexOf(lang), 0) + 1;
  const items = rows.map((row) => ({ level: row[0], name: row[i] }));
  return { name: items[0].name, items };
});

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
  $('templateList').replaceChildren(...shown.map((template) => {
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
