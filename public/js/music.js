// Music search and AI help for a task
// music for a task: a search in YouTube Music by the task name and the chosen styles
const MUSIC_STYLES = ['Pop', 'Rock', 'Hip-hop', 'Electronic', 'Lo-fi', 'Classical', 'Jazz', 'Chillout', 'Soundtrack'];
// what the AI is asked about a task; the texts are in i18n.js
const AI_PROMPTS = ['aiAdvice', 'aiSteps', 'aiIdeas'];
// how long the answer may be: a demand added to the question, the texts are in i18n.js
const AI_LENGTHS = { short: 'aiShort', medium: 'aiMedium', full: 'aiFull' };
const MUSIC_MOODS = ['energetic', 'calm', 'focus', 'happy', 'motivational', 'workout', 'relaxing', 'sleep', 'morning', 'epic'];
const MUSIC_FLAGS = [['musicUseName', 'useName'], ['musicWestern', 'western'], ['musicInstrumental', 'instrumental']];
const saveMusic = (change) => {
  music = { ...music, ...change };
  send('settings', { music });
};
function fillMusic() {
  for (const [id, key] of MUSIC_FLAGS) $(id).checked = key === 'useName' ? music.useName !== false : !!music[key];
  $('musicMood').replaceChildren(...['', ...MUSIC_MOODS].map((value) => {
    const key = 'mood' + (value ? value[0].toUpperCase() + value.slice(1) : 'Any');
    return el('option', { value, textContent: t(key), selected: value === (music.mood || '') });
  }));
  $('musicCustom').value = music.custom;
  const grid = el('div', { className: 'choices' });
  grid.append(...MUSIC_STYLES.map((style) => {
    const on = music.styles.includes(style);
    return el('button', { textContent: style, className: on ? 'active' : '', ariaPressed: String(on), onclick: () => {
      saveMusic({ styles: on ? music.styles.filter((x) => x !== style) : [...music.styles, style] });
      fillMusic();
    } });
  }));
  $('musicStyleList').replaceChildren(grid);
  $('aiLength').replaceChildren(...Object.keys(AI_LENGTHS).map((value) =>
    el('option', { value, textContent: t(AI_LENGTHS[value] + 'Name'), selected: value === (music.aiLength || 'short') })));
  $('aiPrompt').replaceChildren(...AI_PROMPTS.map((value) =>
    el('option', { value, textContent: t(value + 'Name'), selected: value === (music.aiPrompt || AI_PROMPTS[0]) })));
  $('aiCustom').value = music.aiCustom || '';
}
// the window has two pages; the button at the bottom searches on the open one
let searching = false;
function showTab(ai) {
  $('musicPanel').hidden = ai;
  $('aiPanel').hidden = !ai;
  $('tabMusic').setAttribute('aria-pressed', !ai);
  $('tabAi').setAttribute('aria-pressed', ai);
  $('musicGo').hidden = !searching || ai;
  $('aiGo').hidden = !searching || !ai;
}
// from the settings the window only changes the settings, from a task it also starts the search
function openMusic(search, ai = false) {
  fillMusic();
  searching = search;
  showTab(ai);
  $('musicDialog').showModal();
  if (!ai) startMascot();
}
// while searching for music, the mascot dances on the line above the buttons
function startMascot() {
  if (searching && features.mascot && !calm()) Dancer.showOnLine($('musicDialog').querySelector('.row'));
}
$('musicDialog').onclose = () => Dancer.stop();
$('tabMusic').onclick = () => {
  const switched = $('musicPanel').hidden; // a tap on the open page does not restart the wait
  showTab(false);
  if (switched) startMascot();
};
$('tabAi').onclick = () => {
  Dancer.stop();
  showTab(true);
};
$('musicOpen').onclick = () => openMusic(false);
$('musicClose').onclick = () => $('musicDialog').close();
for (const [id, key] of MUSIC_FLAGS) $(id).onchange = () => saveMusic({ [key]: $(id).checked });
$('musicMood').onchange = () => saveMusic({ mood: $('musicMood').value });
// AI mode is remembered on this device only: a phone may ask to confirm such a link while a PC does not
let aiMode = true;
try { aiMode = localStorage.getItem('aiMode') !== 'off'; } catch {}
$('aiMode').checked = aiMode;
$('aiMode').onchange = () => {
  aiMode = $('aiMode').checked;
  try { localStorage.setItem('aiMode', aiMode ? 'on' : 'off'); } catch {}
};
// English text of the task name, or the name itself if the translation is not available
async function translated(name) {
  try {
    const r = await fetch('/api', { method: 'POST', signal: AbortSignal.timeout(4000), body: JSON.stringify({ initData: tg.initData, action: 'translate', text: name }) });
    return (await r.json()).text || name;
  } catch {
    return name;
  }
}
$('aiLength').onchange = () => saveMusic({ aiLength: $('aiLength').value });
$('aiPrompt').onchange = () => saveMusic({ aiPrompt: $('aiPrompt').value });
$('aiCustom').onchange = () => saveMusic({ aiCustom: $('aiCustom').value.trim() });
$('musicCustom').onchange = () => saveMusic({ custom: $('musicCustom').value.trim() });
function parentNames(id) {
  const names = [];
  const i = shownTasks.findIndex((task) => task.id === id);
  let level = shownTasks[i]?.level || 0;
  for (let j = i - 1; j >= 0 && level > 0; j--) {
    if (shownTasks[j].level < level) { names.unshift(shownTasks[j].name); level = shownTasks[j].level; }
  }
  return names;
}
// one button for both: the music page at first, later the one that was used last
$('musicFind').onclick = () => openMusic(true, music.tab === 'ai');
const used = (tab) => { if ((music.tab || 'music') !== tab) saveMusic({ tab }); };
$('musicGo').onclick = () => {
  $('musicDialog').close();
  used('music');
  findMusic();
};
async function findMusic() {
  // a subtask is searched together with the tasks above it, from the top one down
  let names = music.useName === false ? [] : [...parentNames(edited.id), $('editName').value.trim()].filter(Boolean);
  if (music.western) names = await Promise.all(names.map(translated)); // one by one: each name is cached
  const name = names.join(' ');
  const query = [name, ...music.styles.filter((x) => MUSIC_STYLES.includes(x)), music.custom, music.mood, music.instrumental ? 'instrumental' : '', music.western ? 'english' : '']
    .filter(Boolean).join(' ') || 'music';
  // the address opens in the YouTube Music app if the phone has it
  openAddress('https://music.youtube.com/search?q=' + encodeURIComponent(query));
}
// Google search gets the task and the question as the search text.
// udm=50 opens its AI mode; without it this is a regular search, which may show an AI answer too.
$('aiGo').onclick = () => {
  $('musicDialog').close();
  const names = [...parentNames(edited.id), $('editName').value.trim()].filter(Boolean);
  if (!names.length) return;
  used('ai');
  // the user's own question replaces the chosen one; a subtask brings the tasks above it
  const question = $('aiCustom').value.trim() || t(AI_PROMPTS.includes($('aiPrompt').value) ? $('aiPrompt').value : AI_PROMPTS[0]);
  const context = names.length > 1 ? ` ${t('aiContext')} ${names.slice(0, -1).join(' → ')}.` : '';
  const length = t(AI_LENGTHS[$('aiLength').value] || AI_LENGTHS.short);
  const text = `${t('aiTask')} «${names.at(-1)}».${context} ${question} ${length}`.trim();
  const mode = aiMode ? 'udm=50&' : '';
  openAddress(`https://www.google.com/search?${mode}hl=${lang}&q=${encodeURIComponent(text)}`);
};
function openAddress(url) {
  // openLink hands the address to the phone
  if (window.Telegram?.WebApp?.openLink) window.Telegram.WebApp.openLink(url);
  else window.open(url, '_blank', 'noopener');
}
