// Music search for a task
// music for a task: a search in YouTube Music by the task name and the chosen styles
const MUSIC_STYLES = {
  groupFocus: ['Lo-fi', 'Chillhop', 'Classical', 'Piano', 'Jazz', 'Ambient', 'Post-rock', 'Soundtrack'],
  groupActive: ['Rock', 'Pop', 'Electronic', 'Hip-hop', 'House', 'Drum and Bass', 'Funk', 'Disco', 'Metal'],
  groupRest: ['Chillout', 'Bossa Nova', 'Acoustic', 'New Age'],
  groupMood: ['Indie', 'Soul', 'Blues', 'Synthwave', 'Reggae', '80s'],
};
const MUSIC_MOODS = ['energetic', 'calm', 'focus', 'happy', 'motivational', 'workout', 'relaxing', 'sleep', 'morning', 'epic'];
const MUSIC_FLAGS = [['musicAsk', 'ask'], ['musicUseName', 'useName'], ['musicWestern', 'western'], ['musicInstrumental', 'instrumental']];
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
  $('musicOn').checked = music.on;
  $('musicCustom').value = music.custom;
  $('musicStyleList').replaceChildren(...Object.entries(MUSIC_STYLES).map(([group, styles]) => {
    const chosen = styles.filter((x) => music.styles.includes(x)).length;
    const grid = el('div', { className: 'choices' });
    grid.append(...styles.map((style) => {
      const on = music.styles.includes(style);
      return el('button', { textContent: style, className: on ? 'active' : '', ariaPressed: String(on), onclick: () => {
        saveMusic({ styles: on ? music.styles.filter((x) => x !== style) : [...music.styles, style] });
        fillMusic();
      } });
    }));
    const box = el('div');
    box.append(el('p', { className: 'title', textContent: t(group) + (chosen ? ` (${chosen})` : '') }), grid);
    return box;
  }));
}
// from the settings the window only changes the settings, from a task it also starts the search
function openMusic(search) {
  fillMusic();
  $('musicGo').hidden = !search;
  $('musicDialog').showModal();
}
$('musicOpen').onclick = () => openMusic(false);
$('musicClose').onclick = () => $('musicDialog').close();
for (const [id, key] of MUSIC_FLAGS) $(id).onchange = () => saveMusic({ [key]: $(id).checked });
$('musicMood').onchange = () => saveMusic({ mood: $('musicMood').value });
// English text of the task name, or the name itself if the translation is not available
async function translated(name) {
  try {
    const r = await fetch('/api', { method: 'POST', signal: AbortSignal.timeout(4000), body: JSON.stringify({ initData: tg.initData, action: 'translate', text: name }) });
    return (await r.json()).text || name;
  } catch {
    return name;
  }
}
$('musicOn').onchange = () => saveMusic({ on: $('musicOn').checked });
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
$('musicFind').onclick = () => (music.ask ? openMusic(true) : findMusic());
$('musicGo').onclick = () => {
  $('musicDialog').close();
  findMusic();
};
async function findMusic() {
  // a subtask is searched together with the tasks above it, from the top one down
  let names = music.useName === false ? [] : [...parentNames(edited.id), $('editName').value.trim()].filter(Boolean);
  if (music.western) names = await Promise.all(names.map(translated)); // one by one: each name is cached
  const name = names.join(' ');
  const query = [name, ...music.styles, music.custom, music.mood, music.instrumental ? 'instrumental' : '', music.western ? 'english' : '']
    .filter(Boolean).join(' ') || 'music';
  const url = 'https://music.youtube.com/search?q=' + encodeURIComponent(query);
  // openLink hands the address to the phone, which can open it in the YouTube Music app
  if (window.Telegram?.WebApp?.openLink) window.Telegram.WebApp.openLink(url);
  else window.open(url, '_blank', 'noopener');
}
