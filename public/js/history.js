// Animated undo, redo, adding and deletion
// rows that kept their relative order (they were not "dragged")
function stayed(a, b) {
  const m = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      m[i][j] = a[i] === b[j] ? m[i + 1][j + 1] + 1 : Math.max(m[i + 1][j], m[i][j + 1]);
    }
  }
  const same = new Set();
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { same.add(a[i]); i++; j++; }
    else if (m[i + 1][j] >= m[i][j + 1]) i++;
    else j++;
  }
  return same;
}

// Animated undo and redo: items are "dragged" back to their places
// The first place on the screen that undo or redo is going to change, found before it is drawn:
// nothing if one of the changes can already be seen.
function changeTop(data) {
  const rows = new Map(visibleRows().map((x) => [x.dataset.id, x]));
  const was = new Map(shownTasks.map((x) => [x.id, JSON.stringify(x)]));
  const is = new Map(data.tasks.map((x) => [x.id, JSON.stringify(x)]));
  const order = stayed([...was.keys()].filter((id) => is.has(id)), [...is.keys()].filter((id) => was.has(id)));
  const rects = [];
  let before; // the closest row above, where a restored task is going to appear
  for (const task of data.tasks) {
    const row = rows.get(task.id);
    if (was.get(task.id) !== is.get(task.id) || !order.has(task.id)) {
      const rect = (row || before || rows.values().next().value)?.getBoundingClientRect();
      if (rect) rects.push(rect);
    }
    if (row) before = row;
  }
  for (const [id, row] of rows) if (!is.has(id)) rects.push(row.getBoundingClientRect());
  const top = document.querySelector('.head').getBoundingClientRect().bottom;
  const bottom = document.querySelector('footer').getBoundingClientRect().top;
  return rects.length && !rects.some((r) => r.bottom > top && r.top < bottom) ? rects[0].top : null;
}
// scrolls softly and resolves when the screen has arrived
function glideTo(target) {
  const start = scrollY;
  const end = Math.max(0, Math.min(target, document.documentElement.scrollHeight - innerHeight));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return scrollTo(0, end);
  const time = Math.min(1100, 450 + Math.abs(end - start) / 3);
  return new Promise((done) => {
    let began;
    const step = (now) => {
      began ??= now;
      const x = Math.min(1, (now - began) / time);
      scrollTo(0, start + (end - start) * (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2));
      if (x < 1) requestAnimationFrame(step);
      else setTimeout(done, 150); // a short pause to look at the place
    };
    requestAnimationFrame(step);
  });
}
// Keeps a moving row on the screen until it lands. A touch or the wheel gives the screen back.
function follow(node, time) {
  let stopped = false;
  const stop = () => { stopped = true; };
  addEventListener('touchstart', stop, { once: true, passive: true });
  addEventListener('wheel', stop, { once: true, passive: true });
  const began = performance.now();
  const step = (now) => {
    if (stopped || !node.isConnected) return;
    const r = node.getBoundingClientRect();
    const low = innerHeight * 0.3, high = innerHeight * 0.6;
    const off = r.top < low ? r.top - low : r.top > high ? r.top - high : 0;
    const late = now - began > time;
    if (off) scrollBy(0, late ? off : Math.sign(off) * Math.ceil(Math.abs(off) * 0.3));
    if (!late) return requestAnimationFrame(step);
    removeEventListener('touchstart', stop);
    removeEventListener('wheel', stop);
  };
  requestAnimationFrame(step);
}
// one undo after another, so that quick taps do not overtake each other
let replaying = Promise.resolve();
function scrollAndReplay(data) {
  replaying = replaying.then(async () => {
    data = { ...data, tasks: withPending(data.tasks) };
    const top = changeTop(data);
    if (top !== null) await glideTo(scrollY + top - innerHeight * 0.4);
    if (draft) held = data; // a field was opened in the meantime
    else replay(data);
  }).catch((e) => console.error(e));
  return replaying;
}
function replay(data) {
  const snapshot = () => new Map(visibleRows().map((x) => [x.dataset.id, {
    rect: x.getBoundingClientRect(), level: +x.dataset.level, node: x,
    state: x.className.replace('next', '').trim() + x.querySelector('.name').textContent + x.querySelector('.repeat').innerHTML + x.querySelector('.repeat').className,
  }]));
  const before = snapshot();
  render(data);
  const after = snapshot();
  const same = stayed([...before.keys()].filter((id) => after.has(id)),
                      [...after.keys()].filter((id) => before.has(id)));
  // the task that has travelled the farthest: the screen goes with it if its new place is out of sight
  const travel = (id) => Math.abs(before.get(id).rect.top - after.get(id).rect.top);
  const moved = [...after.keys()].filter((id) => before.has(id) && !same.has(id))
    .sort((a, b) => travel(b) - travel(a))[0];
  const place = after.get(moved)?.rect;
  const hidden = place && (place.top < document.querySelector('.head').getBoundingClientRect().bottom
    || place.bottom > document.querySelector('footer').getBoundingClientRect().top);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (hidden) scrollBy(0, place.top - innerHeight * 0.4);
    return;
  }
  const time = { duration: 550, easing: 'cubic-bezier(.4,0,.2,1)' };
  let landed = false;

  for (const [id, now] of after) {
    const old = before.get(id);
    if (!old) { // restored task
      now.node.animate([{ opacity: 0, transform: 'translateX(-40px) rotate(3deg)' }, { opacity: 1, transform: 'none' }], time);
      landed = true;
      continue;
    }
    const x = (old.level - now.level) * 22;
    const y = old.rect.top - now.rect.top;
    const dragged = !same.has(id) || x !== 0;
    if (dragged) {
      landed = true;
      now.node.style.position = 'relative';
      now.node.style.zIndex = 5;
      const lifted = 'rotate(3deg) scale(1.04)';
      const shadow = '0 14px 32px rgba(0,0,0,.3)';
      now.node.animate([
        { transform: `translate(${x}px, ${y}px)`, boxShadow: 'none' },
        { transform: `translate(${x}px, ${y}px) ${lifted}`, boxShadow: shadow, opacity: 0.65, offset: 0.2 },
        { transform: `translate(0, 0) ${lifted}`, boxShadow: shadow, opacity: 0.65, offset: 0.8 },
        { transform: 'none', boxShadow: 'none' },
      ], { ...time, duration: 700 }).onfinish = () => { now.node.style.position = now.node.style.zIndex = ''; };
    } else if (y) {
      now.node.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], time);
    }
    if (old.state !== now.state) { // checkbox, name or type
      // no last frame: the flash fades into what the row has by itself, the blinking or the background of the app
      now.node.animate([{ backgroundColor: 'rgba(46,182,103,.35)', offset: 0 }], { duration: 700 });
    }
  }

  for (const [id, old] of before) {
    if (after.has(id)) continue; // task that no longer exists
    const copy = old.node.cloneNode(true);
    copy.dataset.check = $('list').dataset.check; // the copy is outside the list: the same checkbox style
    Object.assign(copy.style, { position: 'fixed', left: old.rect.left + 'px', top: old.rect.top + 'px',
      width: old.rect.width + 'px', pointerEvents: 'none' });
    document.body.append(copy);
    copy.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(60px) rotate(3deg)' }], time)
      .onfinish = () => copy.remove();
  }
  if (hidden) follow(after.get(moved).node, 700); // as long as the row is flying
  if (landed) setTimeout(() => click(800, 0.18), 550);
}
