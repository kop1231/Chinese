/* Экзамен по уровню в формате HSK 3.0: аудирование 20 + чтение 20, 35 минут, проходной 120 из 200.
   Задания собираются из уроков уровня, поэтому новые уроки попадают в экзамен сами. */
(() => {
  const C = window.COURSE, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const han = s => String(s).replace(/[^\p{Script=Han}]/gu, '');
  const tone = s => ['āēīōūǖ', 'áéíóúǘ', 'ǎěǐǒǔǚ', 'àèìòùǜ'].findIndex(m => [...s].some(c => m.includes(c))) + 1 || 5;
  const pyH = py => String(py).split(/\s+/).filter(Boolean).map(s => `<span class="t${tone(s)}">${esc(s)}</span>`).join(' ');
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const uniq = (a, key) => [...new Map(a.map(x => [key(x), x])).values()];
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const NAMES = ['Аудирование 1: верно или нет', 'Аудирование 2: что сказали', 'Аудирование 3: что ответить', 'Аудирование 4: диалог', 'Чтение 1: слово', 'Чтение 2: верно или нет', 'Чтение 3: что ответить', 'Чтение 4: пропущенное слово'];
  const MIN = 35, level = 1;
  let X = null, timer = 0, py = false;

  function build() {
    const ls = C.lessons.filter(l => (l.hsk || 1) === level);
    const words = uniq(ls.flatMap(l => [...l.words, ...(l.extra || [])]), w => w.w);
    const lines = uniq(ls.flatMap(l => l.lines), x => han(x.zh));
    const pairs = shuffle(ls.flatMap(l => l.lines.slice(1).map((b, i) => [l.lines[i], b]).filter(([a, b]) => a.who !== b.who && /[？?]\s*$/.test(a.zh))));
    const used = new Set(), take = (pool, n, key) => { const out = []; for (const x of shuffle(pool)) { const k = key(x); if (used.has(k)) continue; used.add(k); out.push(x); if (out.length === n) break; } return out; };
    const others = (pool, x, n, f) => { const out = [], seen = new Set([f(x)]); for (const y of shuffle(pool)) { if (seen.has(f(y))) continue; seen.add(f(y)); out.push(y); if (out.length === n) break; } return out; };
    const choice = (pool, x, n, f) => shuffle([x, ...others(pool, x, n - 1, f)]);
    const tf = (x, pool) => { const yes = Math.random() < .5; return { shown: yes ? x.ru : others(pool, x, 1, v => v.ru)[0].ru, correct: yes ? 0 : 1 }; };
    const q = [];
    const L = x => ({ zh: x.zh, py: x.py, ru: x.ru });
    const lk = x => han(x.zh);
    take(lines.filter(x => han(x.zh).length <= 8), 5, lk).forEach(x => { const t = tf(x, lines); q.push({ part: 0, audio: [x.zh], prompt: `Услышанная фраза значит: «${t.shown}»`, opts: ['Верно', 'Неверно'], correct: t.correct, src: L(x) }); });
    take(lines, 5, lk).forEach(x => { const o = choice(lines, x, 3, v => v.ru); q.push({ part: 1, audio: [x.zh], prompt: 'Что значит фраза, которую ты услышал(а)?', opts: o.map(v => v.ru), correct: o.indexOf(x), src: L(x) }); });
    const replies = pairs.map(p => p[1]);
    const used3 = new Set(), pickPairs = n => { const out = []; for (const p of pairs) { const k = han(p[0].zh); if (used3.has(k) || used.has(han(p[1].zh))) continue; used3.add(k); used.add(han(p[1].zh)); out.push(p); if (out.length === n) break; } return out; };
    const zhOpt = v => ({ zh: v.zh, py: v.py });
    pickPairs(5).forEach(([a, b]) => { const o = choice(replies, b, 3, v => han(v.zh)); q.push({ part: 2, audio: [a.zh], prompt: 'Выбери подходящий ответ на то, что услышал(а).', opts: o.map(zhOpt), correct: o.indexOf(b), src: L(a), ans: L(b) }); });
    pickPairs(5).forEach(([a, b]) => { const o = choice(replies, b, 3, v => v.ru); q.push({ part: 3, audio: [a.zh, b.zh], prompt: 'Послушай диалог. Что отвечает второй человек?', opts: o.map(v => v.ru), correct: o.indexOf(b), src: L(a), ans: L(b) }); });
    take(words, 5, w => w.w).forEach(w => { const o = choice(words, w, 4, v => v.ru); q.push({ part: 4, zh: w.w, zpy: w.py, prompt: 'Что значит слово?', opts: o.map(v => v.ru), correct: o.indexOf(w), src: { zh: w.w, py: w.py, ru: w.ru } }); });
    take(lines, 5, lk).forEach(x => { const t = tf(x, lines); q.push({ part: 5, zh: x.zh, zpy: x.py, prompt: `Это значит: «${t.shown}»`, opts: ['Верно', 'Неверно'], correct: t.correct, src: L(x) }); });
    pickPairs(5).forEach(([a, b]) => { const o = choice(replies, b, 3, v => han(v.zh)); q.push({ part: 6, zh: a.zh, zpy: a.py, prompt: 'Выбери подходящий ответ.', opts: o.map(zhOpt), correct: o.indexOf(b), src: L(a), ans: L(b) }); });
    const wmap = new Map(words.map(w => [w.w, w]));
    const gaps = shuffle(lines.filter(x => x.blocks && x.blocks.length > 2)).map(x => ({ x, hits: x.blocks.map((b, i) => [i, wmap.get(han(b.zh))]).filter(h => h[1]) })).filter(g => g.hits.length);
    let n = 0;
    for (const { x, hits } of gaps) {
      if (n === 5) break; if (used.has(lk(x))) continue; used.add(lk(x)); n++;
      const [i, w] = shuffle(hits)[0], o = choice(words, w, 4, v => v.w);
      q.push({ part: 7, zh: x.blocks.map((b, k) => k === i ? '＿＿' + b.zh.replace(/[\p{Script=Han}]/gu, '') : b.zh).join(''), prompt: `Вставь слово. Перевод фразы: «${x.ru}»`, opts: o.map(v => ({ zh: v.w, py: v.py })), correct: o.indexOf(w), src: L(x) });
    }
    return q;
  }

  async function playQ() {
    const q = X.q[X.i], S = window.zhSound; if (!q.audio || X.plays[X.i] >= 2 || X.busy) return;
    X.plays[X.i] = (X.plays[X.i] || 0) + 1; X.busy = true; const run = X; render();
    S.quiet = true; S.normal = true;
    for (const t of q.audio) { if (X !== run || X.done || X.q[X.i] !== q) break; await S.play(t); await new Promise(r => setTimeout(r, 350)); }
    S.quiet = false; S.normal = false; run.busy = false; if (X === run && !X.done) render();
  }

  const stats = () => load('zh-exam', { best: 0, tries: 0 });
  function intro() {
    const ls = C.lessons.filter(l => (l.hsk || 1) === level), done = load('zh-done', []), n = ls.filter(l => done.includes(l.id)).length, s = stats();
    return `<div class="panel"><h2>Контрольная HSK ${level}</h2>
      <p>Построена как настоящий экзамен HSK 3.0 первого уровня: <b>20 заданий на слух</b> и <b>20 на чтение</b>, ${MIN} минут. Каждую запись можно прослушать два раза. Ответы проверяются только в конце. Чтобы сдать, нужно <b>120 из 200</b>.</p>
      <p class="hint">Задания тренировочные: они составлены из твоих уроков, это не официальные вопросы. Пройдено уроков: ${n} из ${ls.length}. Уровень ещё дописывается, и новые уроки будут попадать в контрольную сами.</p>
      ${s.tries ? `<p>Лучший результат: <b>${s.best} из 200</b> · попыток: ${s.tries}</p>` : ''}
      <button class="btn pri" data-xstart style="width:100%">Начать контрольную</button></div>`;
  }
  const left = () => Math.max(0, Math.round((X.end - Date.now()) / 1000));
  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const optHtml = (o, showPy) => typeof o === 'string' ? `<span class="rru">${esc(o)}</span>` : `${showPy ? `<span class="py">${pyH(o.py)}</span>` : ''}<span class="zh">${esc(o.zh)}</span>`;
  function view() {
    const q = X.q[X.i], a = X.a[X.i], plays = X.plays[X.i] || 0;
    return `<div class="panel">
      <div style="display:flex;justify-content:space-between;gap:10px;font-weight:600"><span>${X.i + 1} / ${X.q.length}</span><span id="xtime">${clock(left())}</span></div>
      <div class="bar"><div style="width:${(X.i + 1) / X.q.length * 100}%;height:100%;background:var(--acc);border-radius:9px"></div></div>
      <p class="plabel">${NAMES[q.part]}</p>
      <div class="quiz rq"><div class="qp">${esc(q.prompt)}</div>
        ${q.audio ? `<div style="display:flex;justify-content:center;margin:6px 0 14px"><button class="btn pri" data-xplay ${plays >= 2 || X.busy ? 'disabled' : ''} style="padding:10px 22px">🔊 ${X.busy ? 'Играет…' : plays ? (plays >= 2 ? 'Прослушано 2 раза' : 'Ещё раз') : 'Послушать'}</button></div>` : ''}
        ${q.zh ? `<div style="text-align:center;margin:8px 0 14px">${py && q.zpy ? `<div class="py">${pyH(q.zpy)}</div>` : ''}<span class="zh" style="font-size:30px;line-height:1.4">${esc(q.zh)}</span></div>` : ''}
        <div class="opts ru one">${q.opts.map((o, k) => `<button class="opt" data-xo="${k}" aria-pressed="${a === k}" style="${a === k ? 'outline:3px solid var(--acc);outline-offset:2px' : ''}">${optHtml(o, py)}</button>`).join('')}</div></div>
      <div class="stepnav"><button class="btn" data-xprev ${X.i ? '' : 'disabled'}>← Назад</button><button class="btn sm" data-xpy aria-pressed="${py}">Пиньинь</button><button class="btn pri" data-xnext>${X.i + 1 < X.q.length ? 'Дальше →' : 'Сдать работу'}</button></div></div>`;
  }
  function result() {
    const ok = i => X.a[i] === X.q[i].correct, score = from => X.q.reduce((n, q, i) => n + (from(q) && ok(i) ? 5 : 0), 0);
    const li = score(q => q.part < 4), re = score(q => q.part >= 4), total = li + re, pass = total >= 120;
    const line = s => s ? `<div><span class="zh" style="font-size:20px">${esc(s.zh)}</span> <span class="py">${pyH(s.py)}</span><div class="ru" style="display:block">${esc(s.ru)}</div></div>` : '';
    const miss = X.q.map((q, i) => ok(i) ? '' : `<div class="card"><p class="plabel">${i + 1}. ${NAMES[q.part]}</p><div>${esc(q.prompt)}</div>${line(q.src)}${q.ans ? '<div class="plabel">Ответ:</div>' + line(q.ans) : ''}<div>Правильно: <b>${typeof q.opts[q.correct] === 'string' ? esc(q.opts[q.correct]) : esc(q.opts[q.correct].zh)}</b>${X.a[i] == null ? ' · без ответа' : ''}</div></div>`).join('');
    return `<div class="panel" style="text-align:center"><h2>${pass ? 'Сдано! 恭喜' : 'Пока не сдано'}</h2><p style="font-size:44px;font-weight:700;margin:6px 0">${total} / 200</p><p>Аудирование ${li} из 100 · Чтение ${re} из 100<br>Проходной балл: 120</p><button class="btn pri" data-xstart style="width:100%">Пройти ещё раз</button></div>${miss ? `<h2 style="margin:20px 0 0">Разбор ошибок</h2>${miss}` : ''}`;
  }
  function render() { const el = $('v-exam'); el.innerHTML = !X ? intro() : X.done ? result() : view(); }
  function finish() {
    clearInterval(timer); X.done = true; window.zhSound.stop(); window.zhSound.quiet = false;
    const total = X.q.reduce((n, q, i) => n + (X.a[i] === q.correct ? 5 : 0), 0), s = stats();
    try { localStorage.setItem('zh-exam', JSON.stringify({ best: Math.max(s.best, total), tries: s.tries + 1 })); } catch {}
    render(); $('v-exam').scrollIntoView();
  }
  function start() {
    const q = build(); X = { q, i: 0, a: Array(q.length).fill(null), plays: [], end: Date.now() + MIN * 60000, done: false };
    clearInterval(timer);
    timer = setInterval(() => { if (!X || X.done) return; if (!left()) return finish(); const t = $('xtime'); if (t) t.textContent = clock(left()); }, 500);
    render(); $('v-exam').scrollIntoView();
  }
  $('v-exam').addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-xstart]')) return start();
    if (!X || X.done) return;
    const o = t.closest('[data-xo]');
    if (o) { X.a[X.i] = +o.dataset.xo; return render(); }
    if (t.closest('[data-xplay]')) return playQ();
    if (t.closest('[data-xpy]')) { py = !py; return render(); }
    if (t.closest('[data-xprev]')) { window.zhSound.stop(); X.i--; return render(); }
    if (t.closest('[data-xnext]')) {
      window.zhSound.stop();
      if (X.i + 1 < X.q.length) { X.i++; render(); return $('v-exam').scrollIntoView(); }
      const empty = X.a.filter(a => a == null).length;
      if (empty && !X.warned) { X.warned = true; const b = t.closest('[data-xnext]'); b.textContent = `Без ответа: ${empty}. Сдать всё равно`; return; }
      finish();
    }
  });
  $('t-exam').addEventListener('click', () => { if (!X) render(); });
})();
