// Search window: tasks of the list and finished ones of past days
let searchTimer;
let searchAsked = 0; // only the answer to the last question is shown

async function runSearch() {
  const text = $('searchText').value.trim();
  const asked = ++searchAsked;
  if (text.length < 2) return $('searchList').replaceChildren();
  let found;
  try {
    const r = await fetch('/api', { method: 'POST', signal: AbortSignal.timeout?.(20000), body: JSON.stringify({ initData: tg.initData, tz, action: 'search', text }) });
    if (!r.ok) throw new Error(r.status);
    ({ found } = await r.json());
  } catch { return toast(t('failed')); }
  if (asked !== searchAsked) return;
  const date = new Intl.DateTimeFormat(t('locale'), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const marks = { open: '▫️', planned: '📅', done: '✅' };
  $('searchList').replaceChildren(...found.map((x) => {
    const button = el('button', { type: 'button', onclick: () => {
      $('searchDialog').close();
      if (x.offset !== offset) travel(x.offset);
    } });
    button.append(el('span', { textContent: `${marks[x.status]} ${x.name}` }),
      el('small', { textContent: x.date ? date.format(new Date(x.date)) : '' }));
    const li = el('li');
    li.append(button);
    return li;
  }));
  if (!found.length) $('searchList').replaceChildren(el('li', { className: 'empty', textContent: t('findNone') }));
}
$('searchOpen').onclick = () => {
  $('searchText').value = '';
  $('searchList').replaceChildren();
  $('searchDialog').showModal();
  $('searchText').focus();
};
$('searchText').oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(runSearch, 300);
};
$('searchClose').onclick = () => $('searchDialog').close();
