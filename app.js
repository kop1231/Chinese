/* Китайский по шагам: урок = 3 шага (слова → фразы → в жизни + мини-тест),
   разбор иероглифа в шторке, личный словарь, надёжная озвучка.
   Данные: window.COURSE (data-zh.js). Встроенные записи голоса: audio/0..15.json. */
{
const C = window.COURSE;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const HAN = /\p{Script=Han}/u;
const hanOnly = s => String(s).replace(/[^\p{Script=Han}]/gu, '');

/* ---------- тоны ---------- */
const MARKS = { 1: 'āēīōūǖ', 2: 'áéíóúǘ', 3: 'ǎěǐǒǔǚ', 4: 'àèìòùǜ' };
function toneOf(syl) { for (const t of [1, 2, 3, 4]) if ([...String(syl)].some(c => MARKS[t].includes(c))) return t; return 5; }
const pyHtml = py => String(py).split(/\s+/).filter(Boolean).map(s => `<span class="t${toneOf(s)}">${esc(s)}</span>`).join(' ');
function toneSvg(t) {
  const c = C.tones[t].curve, w = 44, h = 30, n = c.length;
  const pts = c.map((v, i) => [n === 1 ? w / 2 : 8 + i * (w - 16) / (n - 1), h - 4 - (v - 1) * (h - 8) / 4]);
  const d = n === 1 ? `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="3" fill="currentColor"/>`
    : `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<svg viewBox="0 0 ${w} ${h}" class="t${t}" aria-hidden="true">${d}</svg>`;
}

/* ---------- пиньинь и разметка китайского текста ---------- */
function pinyinOf(run) {
  if ([...run].length === 1 && C.dict[run]) return [C.dict[run].p];
  try { return window.pinyinPro ? pinyinPro.pinyin(run, { type: 'array' }) : []; } catch { return []; }
}
// один знак с пиньинем над ним; всегда кнопка
function rb(c, py, cls = 'rb') {
  return `<button class="${cls}" data-c="${esc(c)}" aria-label="${esc(c)} ${esc(py || '')}"><span class="py t${toneOf(py || '')}">${esc(py || '')}</span><span class="g zh">${esc(c)}</span></button>`;
}
// слово целиком, не разрывается при переносе
function word(w, py, cls) {
  const cs = [...w], ps = py ? py.split(/\s+/) : pinyinOf(w);
  return `<span class="run">${cs.map((c, i) => rb(c, ps[i], cls)).join('')}</span>`;
}
// фраза: делится на куски по знакам препинания, кусок никогда не переносится
function phrase(zh, py, cls = 'ch') {
  const ps = String(py).split(/\s+/); let k = 0, out = '<span class="run">';
  [...zh].forEach(c => {
    if (HAN.test(c)) out += rb(c, ps[k++], cls);
    else out += `<span class="pun zh">${esc(c)}</span></span><span class="run">`;
  });
  return `<span class="zhline">${out}</span></span>`;
}
// русский текст, внутри которого могут быть иероглифы; **так** = жирным
function rich(text) { return String(text).split('**').map((p, i) => i % 2 ? `<b>${richPlain(p)}</b>` : richPlain(p)).join(''); }
function richPlain(text) {
  const parts = String(text).split(/(\p{Script=Han}+)/u);
  let out = '';
  for (let k = 0; k < parts.length; k++) {
    if (k % 2) { const m = (parts[k + 1] || '').match(/^[,.;:!?)»…]+/); const t = m ? m[0] : ''; out += word(parts[k]).replace(/<\/span>$/, esc(t) + '</span>'); if (t) parts[k + 1] = parts[k + 1].slice(t.length); }
    else out += esc(parts[k]);
  }
  return out;
}

/* ---------- медленная речь ----------
   playbackRate у Web Audio понижает голос и портит тоны, поэтому растягиваем сами (WSOLA):
   куски по 40 мс накладываются внахлёст, сдвиг подбирается по совпадению волны. */
const RATES = [[1, 'Обычно'], [0.75, 'Медленно'], [0.55, 'Очень медленно']];
function stretch(x, sr, rate) {
  const hop = Math.round(sr * 0.02), len = hop * 2, seek = Math.round(sr * 0.012);
  const out = new Float32Array(Math.ceil(x.length / rate) + len * 2);
  const win = Float32Array.from({ length: len }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / len));
  let prev = 0, o = 0;
  for (let k = 0; ; k++, o += hop) {
    const ideal = Math.round(k * hop * rate);
    if (ideal >= x.length) break;
    let best = ideal;
    if (k) {
      const want = prev + hop; let top = -Infinity;
      const score = p => {
        let c = 0, e = 1e-9;
        for (let i = 0; i < hop; i += 2) { const v = x[p + i] || 0; c += v * (x[want + i] || 0); e += v * v; }
        const q = c / Math.sqrt(e);
        if (q > top) { top = q; best = p; }
      };
      // сначала грубо через 4 отсчёта, потом уточняем рядом с лучшим: на телефоне в разы быстрее
      for (let p = Math.max(0, ideal - seek); p <= ideal + seek; p += 4) score(p);
      const c0 = best;
      for (let p = Math.max(0, c0 - 3); p <= c0 + 3; p++) if (p !== c0) score(p);
    }
    for (let i = 0; i < len; i++) out[o + i] += (x[best + i] || 0) * (k || i >= hop ? win[i] : 1);
    prev = best;
  }
  return out.subarray(0, o + hop);
}

/* ---------- озвучка ----------
   1) голос устройства (speechSynthesis, zh-CN → zh-TW → zh-HK), скорость 0.85;
   2) если голоса нет или он не заговорил за 1,5 с — встроенная запись из audio/*.json;
   3) если и её нет — сообщение. */
const Sound = {
  voice: null, packs: {}, audio: new Audio(), seq: 0, timer: 0,
  rate: store.get('zh-rate', 1), normal: false, // normal: экзамен всегда в обычном темпе
  speed() { return this.normal ? 1 : this.rate; },
  mode: store.get('zh-snd2', 'clip'), // clip: сначала встроенная запись | tts: сначала голос телефона
  pick() {
    if (!('speechSynthesis' in window)) return;
    const vs = speechSynthesis.getVoices();
    const f = re => vs.find(v => re.test(v.lang.replace('_', '-')));
    this.voice = f(/^zh-CN/i) || f(/^cmn/i) || f(/^zh-TW/i) || f(/^zh-HK/i) || f(/^zh/i) || null;
  },
  bucket(k) { let s = 0; for (const c of k) s += c.codePointAt(0); return s % 16; },
  pack(b) {
    return this.packs[b] ||= fetch(`audio/${b}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(e => { delete this.packs[b]; throw e; });
  },
  prefetch() { for (let b = 0; b < 16; b++) this.pack(b).catch(() => {}); },
  async clipOf(key) { try { return (await this.pack(this.bucket(key)))[key] || null; } catch { return null; } },
  stop() {
    this.seq++; clearTimeout(this.timer);
    try { speechSynthesis.cancel(); } catch {}
    try { this.audio.pause(); } catch {}
    try { if (this.src) { this.src.onended = null; this.src.stop(); } } catch {} this.src = null;
    this.wave(false);
  },
  wave(on, text) {
    const w = $('wave'), host = $('sheet').open ? $('sheet') : document.body;
    if (w.parentNode !== host) host.appendChild(w);
    w.hidden = !on;
    if (on) $('wave-t').textContent = this.quiet ? '🎧' : text;
    document.querySelectorAll('.playing').forEach(x => x.classList.remove('playing'));
    if (on && this.btn) this.btn.classList.add('playing');
  },
  tts(text, seq) {
    return new Promise(res => {
      if (!this.voice || !('speechSynthesis' in window)) return res(false);
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = this.voice; u.lang = this.voice.lang; u.rate = 0.85 * this.speed(); u.volume = Math.min(1, this.vol);
      let started = false;
      const t = setTimeout(() => { if (!started) { speechSynthesis.cancel(); res(false); } }, 1500);
      u.onstart = () => { started = true; clearTimeout(t); res(true); };
      u.onend = u.onerror = () => { clearTimeout(t); if (!started) res(false); else if (seq === this.seq) this.wave(false); };
      speechSynthesis.speak(u);
      // на некоторых телефонах onend не приходит: прячем волну по таймеру
      this.timer = setTimeout(() => { if (seq === this.seq) this.wave(false); }, 1500 + [...text].length * 450 / this.speed());
    });
  },
  // 1) Web Audio: не зависит от правил загрузки медиа и после первого нажатия играет всегда
  ctx: null, src: null, bufs: {}, gain: null,
  vol: store.get('zh-vol', 1),
  gainNode() { if (!this.gain) { this.gain = this.ctx.createGain(); const k = this.ctx.createDynamicsCompressor(); k.threshold.value = -6; k.knee.value = 6; k.ratio.value = 12; k.attack.value = 0.003; k.release.value = 0.15; this.gain.connect(k); k.connect(this.ctx.destination); } this.gain.gain.value = this.vol; return this.gain; },
  setVol(v) { this.vol = v; store.set('zh-vol', v); if (this.gain) this.gain.gain.value = v; try { this.audio.volume = Math.min(1, v); } catch {} },
  unlock() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) this.ctx = new AC();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
      const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
      s.buffer = b; s.connect(this.ctx.destination); s.start(0);
    } catch {}
  },
  bytes(b64) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; },
  async webaudio(b64, seq) {
    const c = this.ctx; if (!c) return false;
    try {
      if (c.state !== 'running') await Promise.race([c.resume(), new Promise(r => setTimeout(r, 600))]);
      if (c.state !== 'running') return false;
      const buf = this.bufs[b64] ||= await c.decodeAudioData(this.bytes(b64).buffer);
      if (seq !== this.seq) return false;
      const rate = this.speed();
      let play = buf;
      if (rate !== 1) {
        play = this.bufs[rate + ':' + b64];
        if (!play) {
          const d = stretch(buf.getChannelData(0), buf.sampleRate, rate);
          play = this.bufs[rate + ':' + b64] = c.createBuffer(1, d.length, buf.sampleRate);
          play.getChannelData(0).set(d);
        }
      }
      return await new Promise(res => {
        const s = c.createBufferSource(); s.buffer = play; s.connect(this.gainNode());
        s.onended = () => res(true); this.src = s; s.start(0);
      });
    } catch { return false; }
  },
  // 2) обычный <audio> из blob
  html(b64, seq) {
    return new Promise(res => {
      if (seq !== this.seq) return res(false);
      const a = this.audio, url = URL.createObjectURL(new Blob([this.bytes(b64)], { type: 'audio/mpeg' }));
      const done = v => { URL.revokeObjectURL(url); res(v); };
      a.onended = () => done(true); a.onerror = () => done(false);
      a.src = url; a.volume = Math.min(1, this.vol);
      a.preservesPitch = true; a.defaultPlaybackRate = a.playbackRate = this.speed();
      a.play().catch(() => done(false));
    });
  },
  async playData(b64, seq) {
    if (await this.webaudio(b64, seq)) return true;
    if (seq !== this.seq) return false;
    return this.html(b64, seq);
  },
  async clip(key, seq) {
    const whole = await this.clipOf(key);
    if (whole) return this.playData(whole, seq);
    // нет записи целиком: читаем по одному знаку
    let any = false;
    for (const c of [...key]) {
      const d = await this.clipOf(c);
      if (seq !== this.seq) return any;
      if (d && await this.playData(d, seq)) any = true;
    }
    return any;
  },
  async play(text, btn) {
    const key = hanOnly(text); if (!key) return;
    this.unlock();
    this.stop(); const seq = this.seq; this.btn = btn || null;
    this.wave(true, text.replace(/[^\p{Script=Han}，。？！、…]/gu, ''));
    const ttsText = text.replace(/[^\p{Script=Han}，。？！]/gu, '');
    let ok = false;
    if (this.mode === 'tts' && await this.tts(ttsText, seq)) return;
    if (seq !== this.seq) return;
    ok = await this.clip(key, seq);
    if (seq !== this.seq) return;
    if (!ok && this.mode !== 'tts' && await this.tts(ttsText, seq)) return;
    if (seq !== this.seq) return;
    this.wave(false);
    if (!ok) toast('Звук не воспроизвёлся' + (this.ctx ? ` (аудио: ${this.ctx.state})` : ' (нет Web Audio)') + '. Проверь громкость и нажми ещё раз.');
  },
};
if ('speechSynthesis' in window) { Sound.pick(); speechSynthesis.onvoiceschanged = () => Sound.pick(); }
// звук включается в момент нажатия (так требуют браузеры), записи грузятся сразу
for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) document.addEventListener(ev, () => Sound.unlock(), { capture: true });
Sound.prefetch();
let toastT = 0;
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 4200); }

/* ---------- состояние ---------- */
const S = {
  lesson: store.get('zh-lesson2', C.lessons[0].id),
  step: store.get('zh-step', 0),
  py: store.get('zh-py', true),
  ru: store.get('zh-ru', true),
  saved: store.get('zh-dict', []),
  done: store.get('zh-done', []),
};
if (!C.lessons.some(l => l.id === S.lesson)) S.lesson = C.lessons[0].id;
const SB = { li: -1, bi: -1 }; // выбранный смысловой блок
const Q = {}; // ответы на вопросы: Q[урок][номер] = {placed:[...], picked, ok}
const L = () => C.lessons.find(l => l.id === S.lesson);
const qs = () => (Q[S.lesson] ||= L().quiz.map(() => ({ placed: [], picked: null, ok: null })));

/* ---------- иконки ---------- */
const SPEAK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 010 7"/></svg>';
function cmpList(list) {
  if (!list || !list.length) return '';
  return `<ul class="cmp">${list.map(([zh, py, ru, when]) => `<li><div class="cz">${phrase(zh, py, 'rb')}${sayBtn(zh, 'mini', 'Озвучить ' + zh)}</div><div class="cr">— ${rich(ru)}${when ? `<small>${rich(when)}</small>` : ''}</div></li>`).join('')}</ul>`;
}
const sayBtn = (text, cls = 'say', label = 'Озвучить') => `<button class="${cls}" data-say="${esc(text)}" aria-label="${esc(label)}">${SPEAK}</button>`;
const STEPS = [['Слова', 'Новые слова по одному'], ['Фразы', 'Слова складываются в диалог'], ['В жизни', 'Как это говорят и мини-тест']];

/* ---------- пиньинь в заданиях ----------
   Один переключатель на всё приложение (zh-py). В заданиях прячет подсказку до ответа, после ответа пиньинь виден. */
const pySwitch = () => `<button type="button" class="sw pysw" data-pysw aria-pressed="${S.py}">Пиньинь</button>`;
document.addEventListener('click', e => {
  if (!e.target.closest('[data-pysw]')) return;
  S.py = !S.py; store.set('zh-py', S.py);
  const inRev = !$('v-rev').hidden;
  render(); if (R.cur) renderRev();
  document.querySelector(`${inRev ? '#rev' : '#step'} [data-pysw]`)?.focus({ preventScroll: true });
});

/* ---------- темы: уроки собраны по группам ---------- */
const TOPICS = [
  ['👋', 'Знакомство', ['meet', 'country', 'family', 'friends']],
  ['🛒', 'Кафе и магазин', ['coffee', 'shop', 'food', 'clothes']],
  ['⏰', 'Мой день', ['time', 'date', 'day', 'school']],
  ['🏠', 'Город и дом', ['where', 'transport', 'home', 'phone']],
  ['🎬', 'Отдых и здоровье', ['hobby', 'together', 'weather', 'health']],
  ['💬', 'Разговор и грамматика', ['movie', 'cancan', 'ask', 'doing', 'order', 'review']]
].map(([icon, name, ids]) => ({ icon, name, list: ids.map(id => C.lessons.find(l => l.id === id)).filter(Boolean) }));
const rest = C.lessons.filter(l => !TOPICS.some(t => t.list.includes(l)));
if (rest.length) TOPICS.push({ icon: '✨', name: 'Новое', list: rest });
const topicOf = l => TOPICS.find(t => t.list.includes(l));
const ORDER = TOPICS.flatMap(t => t.list);
const LW = new Map(); // новые слова уроков, см. lessonWords
const topicsBox = document.createElement('div');
topicsBox.className = 'topics'; $('lessons').before(topicsBox);
topicsBox.addEventListener('click', e => {
  const b = e.target.closest('[data-topic]'); if (!b) return;
  const t = TOPICS[+b.dataset.topic];
  if (t === topicOf(L())) return;
  const n = t.list.find(l => !S.done.includes(l.id)) || t.list[0];
  S.lesson = n.id; store.set('zh-lesson2', S.lesson); SB.li = -1; go(0, false);
});

const speedRow = () => `<div class="speed" role="group" aria-label="Скорость речи"><span>Речь:</span>${RATES.map(([r, t]) => `<button type="button" data-rate="${r}" aria-pressed="${r === Sound.rate}">${t}</button>`).join('')}</div>`;

/* ---------- урок ---------- */
function render() {
  const l = L();
  const topic = topicOf(l);
  topicsBox.innerHTML = TOPICS.map((t, i) => {
    const n = t.list.filter(x => S.done.includes(x.id)).length;
    return `<button class="topic" data-topic="${i}" aria-pressed="${t === topic}"><em aria-hidden="true">${t.icon}</em><b>${esc(t.name)}</b><small>${n} из ${t.list.length} пройдено</small></button>`;
  }).join('');
  $('lessons').innerHTML = topic.list.map((x, i) => `<button class="lsn" data-l="${esc(x.id)}" aria-pressed="${x.id === S.lesson}">
    <i><em class="hsk">HSK ${x.hsk || 1}</em>Урок ${i + 1}${S.stars && S.stars[x.id] ? ` <span class="lstars">${'★'.repeat(S.stars[x.id])}${'☆'.repeat(3 - S.stars[x.id])}</span>` : S.done.includes(x.id) ? ' · пройден ✓' : ''}</i><b>${esc(x.title)}</b><span>${esc(x.sub)}</span></button>`).join('');
  const sel = $('lessons').querySelector('[aria-pressed="true"]');
  if (sel) $('lessons').scrollLeft = sel.offsetLeft - $('lessons').firstElementChild.offsetLeft;
  $('ltitle').textContent = l.title;
  $('steps').innerHTML = STEPS.map(([t], i) => `<button role="tab" data-step="${i}" aria-selected="${i === S.step}"><b>${i + 1}</b>${t}</button>`).join('');
  $('progress').style.width = ((S.step + 1) / 3 * 100) + '%';
  $('plabel').textContent = `Шаг ${S.step + 1} из 3 · ${STEPS[S.step][1]}`;
  $('step').innerHTML = [step1, step2, step3][S.step](l);
  $('panel').classList.toggle('no-py', !S.py);
  $('panel').classList.toggle('no-ru', !S.ru);
  $('prevStep').hidden = S.step === 0;
  $('nextStep').innerHTML = S.step < 2 ? `Дальше: ${STEPS[S.step + 1][0]} →` : (nextLesson() ? 'Следующий урок →' : 'К началу курса →');
}
const nextLesson = () => ORDER[ORDER.indexOf(L()) + 1];

function legend() {
  return `<div class="legend">${[1, 2, 3, 4, 5].map(t => `<span><i class="dot t${t}"></i>${esc(C.tones[t].name)}</span>`).join('')}</div>`;
}
function step1(l) {
  return `<p class="hint">Нажми на иероглиф: он прозвучит и откроется разбор. Цвет пиньиня показывает тон.</p>${legend()}
  <div class="wgrid">${l.words.map((w, i) => {
    const cs = [...w.w], ps = w.py.split(/\s+/);
    return `<div class="wcard">
      <div class="wbig">${cs.map((c, k) => `<button class="wc zh t${toneOf(ps[k])}" data-c="${esc(c)}" aria-label="${esc(c)} ${esc(ps[k])}">${esc(c)}</button>`).join('')}</div>
      <div class="wpy">${pyHtml(w.py)}</div>
      <div class="wru">${esc(w.ru)}</div>
      <div class="wacts">${sayBtn(w.w, 'btn sm', 'Озвучить слово').replace('</svg>', '</svg>Слушать')}
        <button class="btn sm" data-break="${i}">Разобрать иероглиф</button></div>
      <div class="pickc" id="pick-${i}" hidden><small>Какой знак разобрать?</small>${cs.map((c, k) => rb(c, ps[k])).join('')}</div>
    </div>`;
  }).join('')}</div>
  ${extraHtml(l)}
  ${l.numbers ? `<div class="card nums"><div class="h3">Числа от 0 до 10: нажми на любое</div><p class="hint" style="margin:0">Ноль — ${rich("零")}. Нужен в годах: ${rich("二零二六年")} — 2026 год, и в номерах телефонов. В числах вроде 105 тоже говорят: ${rich("一百零五")}.</p><div class="numrow">${word(l.numbers.zh, l.numbers.py, 'ch')}</div>${sayBtn(l.numbers.zh, 'btn sm', 'Озвучить числа').replace('</svg>', '</svg>Послушать все')}</div>` : ''}`;
}
function step2(l) {
  return `<div class="toggles">
      <button class="sw" data-tg="py" aria-pressed="${S.py}">Пиньинь</button>
      <button class="sw" data-tg="ru" aria-pressed="${S.ru}">Перевод</button></div>
    ${speedRow()}
    <p class="hint"><b>Уровень 1.</b> Каждая фраза разбита на смысловые блоки. Нажми на блок: он прозвучит, и появится подсказка, зачем он во фразе.<br><b>Уровень 2.</b> В выбранном блоке нажми на иероглиф, и откроется подробный разбор.</p>
    <div class="dlg">${l.lines.map((x, li) => `<div class="line">${x.who ? `<span class="who ${x.who}">${x.who}</span>` : ''}
      <div class="body">${blocks(x, li)}<div class="sub">${sayBtn(x.zh, 'say', 'Озвучить фразу')}<span class="ru">${esc(x.ru)}</span></div></div></div>`).join('')}</div>`;
}
function blocks(x, li) {
  if (!x.blocks) return phrase(x.zh, x.py);
  const ps = x.py.split(/\s+/); let k = 0, role = '';
  const html = x.blocks.map((b, bi) => {
    const n = [...b.zh].filter(c => HAN.test(c)).length, py = ps.slice(k, k + n).join(' '); k += n;
    const sel = SB.li === li && SB.bi === bi;
    if (sel) role = `<div class="role"><b>${esc(b.zh.replace(/[，。？！、…]/g, ''))} — «${esc(b.ru)}».</b> ${rich(b.role)}<small>Нажми на иероглиф в выделенном блоке, чтобы открыть разбор.</small></div>`;
    return `<div class="blk${sel ? ' sel' : ''}" data-li="${li}" data-bi="${bi}" role="button" tabindex="0" aria-label="Блок: ${esc(b.ru)}">${phrase(b.zh, py)}<span class="bru">${esc(b.ru)}</span></div>`;
  }).join('<span class="plus">+</span>');
  return `<div class="blocks">${html}</div>${role}`;
}
function step3(l) {
  const st = qs();
  const quiz = l.quiz.map((q, i) => {
    const s = st[i];
    let body = '';
    if (q.type === 'order') {
      const placed = s.placed.map(t => `<button class="tile in" data-q="${i}" data-u="${t}"><span class="py">${pyHtml(q.tiles[t].py)}</span><span class="zh">${esc(q.tiles[t].zh)}</span></button>`).join('');
      const pool = q.tiles.map((t, k) => s.placed.includes(k) ? `<span class="tile ph"></span>` : `<button class="tile" data-q="${i}" data-t="${k}"><span class="py">${pyHtml(t.py)}</span><span class="zh">${esc(t.zh)}</span></button>`).join('');
      body = `<div class="ans ${s.ok === true ? 'ok' : s.ok === false ? 'no' : ''}">${placed || '<span class="ph-t">Нажимай на плитки по порядку</span>'}</div>
        <div class="pool">${pool}</div>
        <div class="qacts"><button class="btn sm" data-reset="${i}">Сначала</button><button class="btn sm pri" data-check="${i}" ${s.placed.length === q.tiles.length ? '' : 'disabled'}>Проверить</button></div>
        ${s.ok === true ? `<div class="fb ok">Верно! ${phrase(q.answer, pinyinOf(q.answer).join(' '), 'rb')} ${sayBtn(q.answer, 'mini')}</div>` : s.ok === false ? '<div class="fb no">Пока не так. Нажми на плитку в ответе, чтобы вернуть её, и попробуй ещё.</div>' : ''}`;
    } else {
      body = `<div class="opts">${q.options.map((o, k) => {
        const cls = s.picked == null ? '' : k === q.correct ? (s.picked === k || s.ok ? 'ok' : '') : s.picked === k ? 'no' : '';
        return `<button class="opt ${cls}" data-q="${i}" data-o="${k}"><span class="py">${pyHtml(o.py)}</span><span class="zh">${esc(o.zh)}</span></button>`;
      }).join('')}</div>
        ${s.ok === true ? `<div class="fb ok">Верно! ${rich(q.explain)}</div>` : s.ok === false ? `<div class="fb no">Не тот. Попробуй другой вариант.</div>` : ''}`;
    }
    return `<div class="quiz"><div class="qp"><b>${i + 1}.</b> ${rich(q.prompt)}</div>${body}</div>`;
  }).join('');
  const won = st.every(s => s.ok === true);
  return `<div class="h3">Как это говорят в жизни</div>
    <div class="ulist">${l.usage.map(u => `<div class="ucard">${phrase(u.zh, u.py)}
      <div class="sub">${sayBtn(u.zh, 'say', 'Озвучить')}<span class="uru">${esc(u.ru)}</span></div>
      <p class="uhint">${rich(u.hint)}</p></div>`).join('')}</div>
    ${l.note ? `<div class="note"><b>Заметка</b><p>${rich(l.note)}</p>${cmpList(l.noteCmp)}</div>` : ''}
    <div class="h3" style="margin-top:22px">Проверь себя</div>
    ${testHtml(l)}`;
}

/* ---------- словарь ---------- */
function renderDict() {
  $('dcount').textContent = S.saved.length || '';
  const list = S.saved.filter(c => C.dict[c]);
  $('dict').innerHTML = list.length
    ? `<p class="hint">${list.length} ${plural(list.length)} в словаре. Нажми, чтобы повторить.</p><div class="dgrid">` + list.map(c => {
        const e = C.dict[c];
        return `<button class="dcard" data-c="${esc(c)}"><span class="zh">${esc(c)}</span><b class="t${toneOf(e.p)}">${esc(e.p)}</b><small>${esc(e.ru)}</small></button>`;
      }).join('') + '</div>'
    : `<div class="empty"><span class="zh">字</span><p>Здесь пока пусто. Открой иероглиф в уроке и нажми «Добавить в мой словарь».</p></div>`;
}
function plural(n) { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'иероглиф' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'иероглифа' : 'иероглифов'; }

/* ---------- шторка разбора ---------- */
let cur = null, stack = [], writer = null, mode = 'idle';
function entry(c) {
  if (C.dict[c]) return C.dict[c];
  return { p: pinyinOf(c)[0] || '?', ru: 'разбор этого знака пока не добавлен', parts: [], assoc: 'Пиньинь, озвучка и порядок черт работают.', ex: [] };
}
function openChar(c, push) {
  const e = entry(c);
  if (push && cur && cur !== c) stack.push(cur);
  if (!push) stack = [];
  cur = c; if ($('strk')) $('strk').hidden = true; if (window.__zh && window.__zh.ASK) askRender();
  const t = toneOf(e.p), T = C.tones[t];
  $('s-char').textContent = c;
  $('s-py').textContent = e.p; $('s-py').className = 'pin t' + t;
  $('s-ru').innerHTML = rich(e.ru);
  $('s-tone').innerHTML = `${toneSvg(t)}<span><b>${esc(T.name)}</b>: ${esc(T.hint)}</span>`;
  const parts = e.parts || [];
  $('s-parts-sec').hidden = !parts.length;
  $('s-parts').innerHTML = parts.map(([p, py, m]) => `<button class="part" data-c="${esc(p)}"><span class="py t${toneOf(py)}">${esc(py)}</span><span class="zh">${esc(p)}</span><small>${esc(m)}</small></button>`).join('<span class="op">+</span>')
    + (parts.length ? `<span class="op">=</span><div class="part" style="border-color:var(--acc)"><span class="py t${t}">${esc(e.p)}</span><span class="zh">${esc(c)}</span><small>${esc(e.ru.split(/[,;]/)[0])}</small></div>` : '');
  $('s-assoc').innerHTML = rich(e.assoc);
  const cx = e.ctx;
  $('s-ctx-sec').hidden = !cx;
  if (cx) $('s-ctx').innerHTML = `<span class="cbadge k-${cx.k}">${{ a: 'Работает почти всегда', m: 'Основное значение + особые случаи', h: 'Такой смысл только в этом слове' }[cx.k]}</span><p>${rich(cx.t)}</p>${cmpList(cx.cmp)}`;
  $('s-ex').parentNode.hidden = !e.ex.length;
  $('s-ex').innerHTML = e.ex.map(([w, py, m]) => `<li>${word(w, py)}<span class="mean">${esc(m)}</span>${sayBtn(w, 'mini', 'Озвучить ' + w)}</li>`).join('');
  $('back').hidden = !stack.length;
  $('voice').textContent = '';
  updateSave();
  if (!$('sheet').open) $('sheet').showModal();
  $('sheet').scrollTop = 0;
  makeWriter();
}
function tapChar(c, btn) {
  Sound.play(c, btn);
  openChar(c, $('sheet').open && $('sheet').contains(btn));
}
function updateSave() {
  const on = S.saved.includes(cur);
  $('s-save').setAttribute('aria-pressed', on);
  $('s-save').innerHTML = on
    ? '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12v18l-6-4-6 4z"/></svg>В моём словаре'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4-6 4z"/></svg>Добавить в мой словарь';
}

/* ---------- порядок черт (Hanzi Writer, данные в папке d/) ---------- */
const cache = {};
function loadChar(ch, ok, fail) {
  const b = ch.codePointAt(0) % 128;
  (cache[b] ||= fetch(`d/${b}.json`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }))
    .then(d => d[ch] ? ok(d[ch]) : fail(new Error('нет данных')))
    .catch(err => { delete cache[b]; fail(err); });
}
function colorOf(v) { const p = $('status'); const old = p.style.color; p.style.color = `var(${v})`; const c = getComputedStyle(p).color; p.style.color = old; return c; }
function makeWriter() {
  $('hw').innerHTML = ''; $('msg').textContent = ''; $('status').textContent = ''; mode = 'idle';
  if (!window.HanziWriter) { $('msg').textContent = 'Анимация не загрузилась. Проверь интернет.'; writer = null; return; }
  const size = $('stage').clientWidth - 3 || 240;
  writer = HanziWriter.create('hw', cur, {
    width: size, height: size, padding: 16, showOutline: true,
    strokeColor: colorOf('--ink'), outlineColor: colorOf('--line'), radicalColor: colorOf('--acc'),
    highlightColor: colorOf('--acc'), drawingColor: colorOf('--acc'), drawingWidth: 20,
    strokeAnimationSpeed: 1, delayBetweenStrokes: 250, charDataLoader: loadChar,
    onLoadCharDataError: () => { $('msg').textContent = 'Для этого знака нет анимации черт.'; },
  });
}
function animate() {
  if (!writer) return; if (mode !== 'idle') makeWriter();
  mode = 'anim'; $('status').textContent = 'Смотри, в каком порядке пишутся черты';
  writer.animateCharacter({ onComplete: () => { if (mode === 'anim') $('status').textContent = 'Теперь попробуй написать сам'; } });
}
function quiz() {
  if (!writer) return; makeWriter(); mode = 'quiz';
  $('status').textContent = 'Пиши черты по порядку пальцем в клетке';
  writer.quiz({
    showHintAfterMisses: 2, leniency: 1.1,
    onMistake: s => { $('status').textContent = `Не та черта, попробуй ещё (ошибок: ${s.totalMistakes})`; },
    onCorrectStroke: s => { $('status').textContent = `Черта ${s.strokeNum + 1} верно, осталось ${s.strokesRemaining}`; },
    onComplete: s => { $('status').textContent = s.totalMistakes ? `Готово! Ошибок: ${s.totalMistakes}` : 'Отлично, без ошибок!'; },
  });
}

/* ---------- навигация ---------- */
function showTab(t) {
  for (const k of ['lessons', 'rev', 'words', 'dict', 'exam']) { $('t-' + k).setAttribute('aria-selected', t === k); $('v-' + k).hidden = t !== k; }
  if (t === 'dict') renderDict();
  if (t === 'rev') { if (!R.cur) renderRev(); }
  if (t === 'lessons') revBadge();
  if (t === 'words') renderWords();
}
function go(step, scroll = true) {
  S.step = Math.max(0, Math.min(2, step)); store.set('zh-step', S.step); render();
  if (scroll) $('panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function sndLabel() { $('snd').textContent = Sound.mode === 'clip' ? 'Голос: встроенный' : 'Голос: телефона'; }

/* ---------- события ---------- */
$('t-lessons').onclick = () => showTab('lessons');
$('t-dict').onclick = () => showTab('dict');
$('t-rev').onclick = () => showTab('rev');
$('t-words').onclick = () => showTab('words');
$('t-exam').onclick = () => showTab('exam');
window.zhSound = Sound;
$('snd').onclick = () => { Sound.mode = Sound.mode === 'clip' ? 'tts' : 'clip'; store.set('zh-snd2', Sound.mode); sndLabel(); Sound.play('你好'); };
$('lessons').addEventListener('click', e => {
  const b = e.target.closest('.lsn'); if (!b) return;
  S.lesson = b.dataset.l; store.set('zh-lesson2', S.lesson); SB.li = -1; go(0, false);
});
$('steps').addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) go(+b.dataset.step, false); });
$('prevStep').onclick = () => go(S.step - 1);
$('nextStep').onclick = () => {
  if (S.step < 2) return go(S.step + 1);
  const n = nextLesson() || C.lessons[0];
  S.lesson = n.id; store.set('zh-lesson2', S.lesson); SB.li = -1; go(0);
};
$('step').addEventListener('click', e => {
  const t = e.target;
  if (t.closest('.tbox')) return; // большая проверка — свой обработчик
  const bk = t.closest('.blk');
  if (bk) {
    const li = +bk.dataset.li, bi = +bk.dataset.bi, b = L().lines[li].blocks[bi];
    const charBtn = t.closest('button[data-c]');
    if (bk.classList.contains('sel') && charBtn) return; // уровень 2: разбор знака (общий обработчик)
    e.stopPropagation();
    SB.li = li; SB.bi = bi; render();
    const nb = document.querySelector(`.blk[data-li="${li}"][data-bi="${bi}"]`);
    Sound.play(b.zh, nb); return;
  }
  const tg = t.closest('[data-tg]');
  if (tg) { S[tg.dataset.tg] = !S[tg.dataset.tg]; store.set('zh-' + tg.dataset.tg, S[tg.dataset.tg]); render(); return; }
  const br = t.closest('[data-break]');
  if (br) {
    const w = L().words[+br.dataset.break];
    if ([...w.w].length === 1) return tapChar(w.w, br);
    const p = $('pick-' + br.dataset.break); p.hidden = !p.hidden; return;
  }
  const l = L(), st = qs();
  const tile = t.closest('.tile[data-t]');
  if (tile) { const i = +tile.dataset.q, s = st[i]; s.placed.push(+tile.dataset.t); s.ok = null; Sound.play(l.quiz[i].tiles[+tile.dataset.t].zh); render(); return; }
  const back = t.closest('.tile[data-u]');
  if (back) { const s = st[+back.dataset.q]; s.placed = s.placed.filter(x => x !== +back.dataset.u); s.ok = null; render(); return; }
  const rs = t.closest('[data-reset]');
  if (rs) { st[+rs.dataset.reset] = { placed: [], picked: null, ok: null }; render(); return; }
  const ck = t.closest('[data-check]');
  if (ck) {
    const i = +ck.dataset.check, q = l.quiz[i], s = st[i];
    s.ok = s.placed.map(k => q.tiles[k].zh).join('') === q.answer;
    if (s.ok) Sound.play(q.answer); finish(); render(); return;
  }
  const op = t.closest('.opt');
  if (op) {
    const i = +op.dataset.q, k = +op.dataset.o, q = l.quiz[i], s = st[i];
    if (s.ok) return;
    s.picked = k; s.ok = k === q.correct; Sound.play(q.options[k].zh); finish(); render(); return;
  }
});
function finish() {
  if (qs().every(s => s.ok === true) && !S.done.includes(S.lesson)) { S.done.push(S.lesson); store.set('zh-done', S.done); revBadge(); toast('Слова урока добавлены в «Повторение»'); }
}
// любой иероглиф и любая кнопка озвучки на странице
document.addEventListener('click', e => {
  const s = e.target.closest('[data-say]');
  if (s) { Sound.play(s.dataset.say, s); return; }
  const c = e.target.closest('button.rb[data-c], button.ch[data-c], button.wc[data-c], button.part[data-c], button.dcard[data-c]');
  if (c) tapChar(c.dataset.c, c);
});
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) $('sheet').close(); });
$('back').onclick = () => { const c = stack.pop(); if (c) { const rest = stack.slice(); openChar(c, false); stack = rest; $('back').hidden = !stack.length; } };
$('close').onclick = () => $('sheet').close();
$('sheet').addEventListener('close', () => { Sound.stop(); stack = []; });
$('s-say').onclick = () => Sound.play(cur, $('s-say'));
$('s-save').onclick = () => {
  S.saved = S.saved.includes(cur) ? S.saved.filter(c => c !== cur) : [...S.saved, cur];
  store.set('zh-dict', S.saved); updateSave(); renderDict();
};
$('s-anim').onclick = animate;
$('s-quiz').onclick = quiz;


/* ---------- повторение через интервалы ----------
   Слова и фразы пройденных уроков (zh-done) попадают в zh-srs сами.
   Этап s: 0 → сразу, потом 1, 3, 7, 14, 30, 60 дней. Ошибка: этап 0, вернётся через 10 минут
   и ещё раз в конце этой же тренировки. */
const DAY = 864e5, IVL = [0, 1, 3, 7, 14, 30, 60];
const R = { srs: store.get('zh-srs', {}), queue: [], i: 0, cur: null, ans: null, ok: null, right: 0, wrong: 0, practice: false, placed: [], typed: '' };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const allWords = () => C.lessons.flatMap(l => [...l.words, ...(l.extra || [])].map(w => ({ ...w, lesson: l.id })));
function revItems() {
  const out = [];
  const seen = new Set(), add = it => { if (!seen.has(it.key)) { seen.add(it.key); out.push(it); } };
  for (const l of C.lessons) {
    const done = S.done.includes(l.id);
    lessonWords(l).forEach(w => { if (done || R.srs['w:' + w.w]) add({ key: 'w:' + w.w, kind: 'w', w, l }); });
    if (done) l.lines.forEach(x => { if (x.blocks && x.blocks.length >= 3) add({ key: 'l:' + x.zh, kind: 'l', x, l }); });
  }
  return out;
}
function revSync() {
  let ch = false; const now = Date.now();
  for (const it of revItems()) if (!R.srs[it.key]) { R.srs[it.key] = { s: 0, due: now }; ch = true; }
  if (ch) store.set('zh-srs', R.srs);
}
const revDue = () => revItems().filter(it => R.srs[it.key] && R.srs[it.key].due <= Date.now());
function revBadge() {
  revSync(); const n = revDue().length;
  $('rcount').textContent = n || '';
  const bar = $('revbar');
  if (!revItems().length) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.innerHTML = n
    ? `<div><b>Сегодня к повторению: ${n}</b><span>Слова и фразы из пройденных уроков</span></div><button class="btn sm pri" data-rev-go>Повторить</button>`
    : `<div><b>На сегодня всё повторено ✓</b><span>${nextDueText()}</span></div>`;
}
function nextDueText() {
  const ds = revItems().map(it => R.srs[it.key]?.due).filter(Boolean).filter(d => d > Date.now());
  if (!ds.length) return '';
  const d = Math.min(...ds), days = Math.ceil((d - Date.now()) / DAY);
  return days <= 1 ? 'Следующие слова — завтра' : `Следующие слова — через ${days} ${days < 5 ? 'дня' : 'дней'}`;
}
// тип задания зависит от того, насколько хорошо слово уже знакомо
function pickType(it) {
  if (it.kind === 'l') return 'order';
  const s = R.srs[it.key]?.s || 0;
  const pool = s === 0 ? ['mean', 'tozh'] : s === 1 ? ['mean', 'tozh', 'ear'] : ['ear', 'tozh', 'py', 'mean', 'py'];
  return pool[Math.floor(Math.random() * pool.length)];
}
function revStart(practice) {
  revSync();
  const due = practice ? shuffle(revItems()).slice(0, 12) : shuffle(revDue()).slice(0, 20);
  R.practice = practice; R.queue = due.map(it => ({ ...it, type: pickType(it) })); R.i = 0; R.right = 0; R.wrong = 0;
  revNext(true);
}
function revNext(first) {
  if (!first) R.i++;
  R.cur = R.queue[R.i] || null; R.ans = null; R.ok = null; R.placed = []; R.typed = '';
  if (R.cur) {
    const it = R.cur;
    if (it.type === 'mean' || it.type === 'tozh' || it.type === 'ear') {
      const others = shuffle(allWords().filter(w => w.w !== it.w.w && w.ru !== it.w.ru && w.w.length > 0));
      const seen = new Set([it.w.w]), opts = [it.w];
      for (const w of others) { if (opts.length >= 4) break; if (!seen.has(w.w)) { seen.add(w.w); opts.push(w); } }
      it.opts = shuffle(opts);
    }
    if (it.type === 'order') {
      const ps = it.x.py.split(/\s+/); let k = 0;
      it.tiles = it.x.blocks.map(b => { const z = hanOnly(b.zh), n = [...z].length, py = ps.slice(k, k + n).join(' '); k += n; return { zh: z, py }; });
      it.order = shuffle(it.tiles.map((_, i) => i));
      if (it.order.every((v, i) => v === i)) it.order.reverse();
    }
  }
  renderRev();
  if (R.cur && R.cur.type === 'ear') { const c = R.cur; setTimeout(() => { if (R.cur === c) Sound.play(c.w.w); }, 250); }
}
function grade(ok) {
  const it = R.cur; R.ok = ok; ok ? R.right++ : R.wrong++;
  if (!R.practice) {
    const r = R.srs[it.key] ||= { s: 0, due: 0 };
    if (ok && !it.again) { r.s = Math.min(r.s + 1, IVL.length - 1); r.due = Date.now() + IVL[r.s] * DAY - 36e5; }
    else if (ok) { r.due = Date.now() + DAY - 36e5; }              // исправился в этой же тренировке: завтра ещё раз
    else { r.s = 0; r.due = Date.now() + 6e5; }
    store.set('zh-srs', R.srs);
  }
  if (!ok && !it.again) R.queue.push({ ...it, type: it.kind === 'l' ? 'order' : 'mean', again: true });
  Sound.play(it.kind === 'l' ? it.x.zh : it.w.w);
  renderRev(); revBadge();
}
const normPy = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ü|v/g, 'u').replace(/[^a-z]/g, '');
const stageText = s => s >= IVL.length - 1 ? 'выучено' : ['новое', 'через день', 'через 3 дня', 'через неделю', 'через 2 недели', 'через месяц'][s] || '';
function renderRev() {
  const el = $('rev'); revSync();
  const items = revItems();
  if (!items.length) {
    el.innerHTML = `<div class="empty"><span class="zh">习</span><p>Здесь появятся слова и фразы из уроков, которые ты прошёл. Урок считается пройденным, когда все задания в шаге 3 решены верно.</p></div>`;
    return;
  }
  if (!R.cur) {
    const due = revDue().length, done = R.right + R.wrong;
    const lvl = items.reduce((a, it) => { const s = R.srs[it.key]?.s || 0; a[s >= 4 ? 2 : s >= 1 ? 1 : 0]++; return a; }, [0, 0, 0]);
    el.innerHTML = `${done ? `<div class="win">Готово! Верно ${R.right} из ${done}.${R.wrong ? ' Ошибки вернутся раньше, чем остальные.' : ''}</div>` : ''}
      <div class="card revsum">
        <div class="h3">Твоя память</div>
        <div class="rstat"><span><b>${lvl[0]}</b>новые</span><span><b>${lvl[1]}</b>запоминаются</span><span><b>${lvl[2]}</b>выучены</span></div>
        <p class="hint">Слово возвращается через 1, 3, 7, 14 и 30 дней. Ответил верно — следующий раз позже. Ошибся — слово вернётся уже сегодня.</p>
        ${due ? `<button class="btn pri" data-rev-start>Повторить сейчас: ${due}</button>` : `<p class="rnext">На сегодня всё ✓ ${esc(nextDueText())}</p>`}
        <button class="btn" data-rev-practice style="margin-top:8px">Просто потренироваться (не сдвигает расписание)</button>
      </div>`;
    return;
  }
  const it = R.cur, n = R.queue.length, done = R.ok !== null;
  const head = `<div class="bar"><div style="width:${(R.i + (done ? 1 : 0)) / n * 100}%;height:100%;background:var(--acc);border-radius:9px"></div></div>
    <div class="rhead"><p class="plabel">${R.i + 1} из ${n}${R.practice ? ' · тренировка' : ''}${it.again ? ' · ещё раз' : ''}</p>${pySwitch()}</div>`;
  let body = '';
  const optBtn = (w, k, show) => {
    const cls = !done ? '' : w.w === it.w.w ? 'ok' : R.ans === k ? 'no' : '';
    return `<button class="opt ${cls}" data-ro="${k}" ${done ? 'disabled' : ''}>${show(w)}</button>`;
  };
  if (it.type === 'mean') {
    body = `<div class="qp">Что значит это слово?</div><div class="rbig">${done ? word(it.w.w, it.w.py) : [...it.w.w].map(c => `<span class="zh rz">${esc(c)}</span>`).join('')}</div>
      <div class="opts ru">${it.opts.map((w, k) => optBtn(w, k, w => `<span class="rru">${esc(w.ru)}</span>`)).join('')}</div>`;
  } else if (it.type === 'tozh') {
    body = `<div class="qp">Как это по-китайски: <b>«${esc(it.w.ru)}»</b>?</div>
      <div class="opts">${it.opts.map((w, k) => optBtn(w, k, w => `<span class="py">${done ? pyHtml(w.py) : ''}</span><span class="zh">${esc(w.w)}</span>`)).join('')}</div>`;
  } else if (it.type === 'ear') {
    body = `<div class="qp">Послушай и выбери, что прозвучало</div><div class="rbig">${sayBtn(it.w.w, 'btn pri', 'Послушать ещё раз').replace('</svg>', '</svg>Послушать ещё раз')}</div>
      <div class="opts">${it.opts.map((w, k) => optBtn(w, k, w => `<span class="py">${done ? pyHtml(w.py) : ''}</span><span class="zh">${esc(w.w)}</span>`)).join('')}</div>`;
  } else if (it.type === 'py') {
    body = `<div class="qp">Напиши пиньинь этого слова. Тоны можно не ставить.</div><div class="rbig">${[...it.w.w].map(c => `<span class="zh rz">${esc(c)}</span>`).join('')}</div>
      <form class="rpy" data-rpy><input id="rpy" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="пиньинь латиницей" value="${esc(R.typed)}" ${done ? 'disabled' : ''}><button class="btn pri" ${done ? 'disabled' : ''}>Проверить</button></form>
      ${!done ? '<button class="btn sm" data-rpy-skip style="margin-top:8px">Не помню</button>' : ''}`;
  } else {
    const placed = R.placed.map(t => `<button class="tile in" data-ru="${t}" ${done ? 'disabled' : ''}><span class="py">${pyHtml(it.tiles[t].py)}</span><span class="zh">${esc(it.tiles[t].zh)}</span></button>`).join('');
    const pool = it.order.map(k => R.placed.includes(k) ? `<span class="tile ph"></span>` : `<button class="tile" data-rt="${k}"><span class="py">${pyHtml(it.tiles[k].py)}</span><span class="zh">${esc(it.tiles[k].zh)}</span></button>`).join('');
    body = `<div class="qp">Собери фразу: <b>«${esc(it.x.ru)}»</b></div>
      <div class="ans ${R.ok === true ? 'ok' : R.ok === false ? 'no' : ''}">${placed || '<span class="ph-t">Нажимай на плитки по порядку</span>'}</div>
      ${done ? '' : `<div class="pool">${pool}</div><div class="qacts"><button class="btn sm" data-rr>Сначала</button><button class="btn sm pri" data-rc ${R.placed.length === it.tiles.length ? '' : 'disabled'}>Проверить</button></div>`}`;
  }
  let fb = '';
  if (done) {
    const z = it.kind === 'l' ? it.x.zh : it.w.w, py = it.kind === 'l' ? it.x.py : it.w.py, ru = it.kind === 'l' ? it.x.ru : it.w.ru;
    const r = R.srs[it.key];
    fb = `<div class="fb ${R.ok ? 'ok' : 'no'}"><b>${R.ok ? 'Верно!' : 'Не так. Правильно:'}</b><div class="cz">${phrase(z, py, 'rb')}${sayBtn(z, 'mini')}</div><div>— ${esc(ru)}</div>
      <small class="rwhen">${R.practice ? 'Тренировка: расписание не меняется' : R.ok ? (it.again ? 'Исправился! Повторим завтра.' : 'Следующий раз: ' + stageText(r.s)) : 'Вернётся в конце тренировки и сегодня ещё раз'}</small></div>
      <button class="btn pri" data-rnext style="width:100%;margin-top:10px">${R.i + 1 < R.queue.length ? 'Дальше →' : 'Закончить'}</button>`;
  }
  el.innerHTML = `${head}<div class="quiz rq${S.py || done ? '' : ' hidepy'}">${body}${fb}</div>`;
  if (it.type === 'py' && !done) { const i = $('rpy'); i && i.focus({ preventScroll: true }); }
}
$('rev').addEventListener('click', e => {
  const t = e.target, it = R.cur;
  if (t.closest('[data-rev-start]')) return revStart(false);
  if (t.closest('[data-rev-practice]')) return revStart(true);
  if (t.closest('[data-rnext]')) { revNext(false); $('v-rev').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  if (!it || R.ok !== null) return;
  const o = t.closest('[data-ro]');
  if (o) { R.ans = +o.dataset.ro; return grade(it.opts[R.ans].w === it.w.w); }
  if (t.closest('[data-rpy-skip]')) return grade(false);
  const tl = t.closest('[data-rt]');
  if (tl) { R.placed.push(+tl.dataset.rt); Sound.play(it.tiles[+tl.dataset.rt].zh); return renderRev(); }
  const bk = t.closest('[data-ru]');
  if (bk) { R.placed = R.placed.filter(x => x !== +bk.dataset.ru); return renderRev(); }
  if (t.closest('[data-rr]')) { R.placed = []; return renderRev(); }
  if (t.closest('[data-rc]')) return grade(R.placed.map(k => it.tiles[k].zh).join('') === hanOnly(it.x.zh));
});
$('rev').addEventListener('input', e => { if (e.target.id === 'rpy') R.typed = e.target.value; });
$('rev').addEventListener('submit', e => {
  e.preventDefault(); const it = R.cur; if (!it || R.ok !== null || !R.typed.trim()) return;
  grade(normPy(R.typed) === normPy(it.w.py));
});
$('revbar').addEventListener('click', e => { if (e.target.closest('[data-rev-go]')) { showTab('rev'); revStart(false); } });

/* ---------- все слова курса ---------- */
const hskOf = w => (C.hsk || {})[w];
const hskTag = w => hskOf(w) ? `<em class="hsk">HSK ${hskOf(w)}</em>` : '';
/* Новые слова урока: ключевые, «ещё слова» и всё из фраз, чего не было в уроках выше.
   Порядок уроков = ORDER (темы на экране), поэтому после перестановки тем списки пересчитаются сами. */
const PHRASES = l => [...l.lines, ...l.usage].map(x => x.zh);
const VOCAB = new Map(), NAMES = new Set((C.names || []).map(n => n[0]));
for (const l of C.lessons) for (const w of [...l.words, ...(l.extra || [])]) if (!VOCAB.has(w.w)) VOCAB.set(w.w, w);
const VLIST = [...VOCAB.keys(), ...NAMES].sort((a, b) => b.length - a.length);
// фраза → слова курса: самое длинное совпадение первым
function wordsIn(texts) {
  const out = new Set();
  for (const run of texts.join('|').match(/\p{Script=Han}+/gu) || [])
    for (let i = 0; i < run.length;) { const w = VLIST.find(v => run.startsWith(v, i)); if (w) out.add(w); i += w ? w.length : 1; }
  return [...out];
}
function lessonWords(l) {
  if (!LW.size) {
    const seen = new Set(), nums = new Set();
    for (const k of ORDER) {
      const key = k.words.map(w => ({ ...w, key: true })), own = new Set(k.words.map(w => w.w));
      if (k.numbers) for (const c of k.numbers.zh) nums.add(c);
      const add = [...(k.extra || []), ...wordsIn(PHRASES(k)).filter(w => !NAMES.has(w) && !nums.has(w)).map(w => VOCAB.get(w))]
        .filter(w => !seen.has(w.w) && !own.has(w.w) && own.add(w.w)).map(({ w, py, ru }) => ({ w, py, ru }));
      LW.set(k, [...key, ...add]);
      for (const w of own) seen.add(w);
    }
  }
  return LW.get(l);
}
function courseWords() {
  const seen = new Map();
  // слово показываем в уроке, где оно ключевое, иначе там, где встретилось впервые
  for (const key of [true, false]) for (const l of ORDER) for (const w of lessonWords(l)) if (!!w.key === key && !seen.has(w.w)) seen.set(w.w, { ...w, lesson: l });
  return [...seen.values()];
}
const tipHtml = w => { const t = (C.tips || {})[w.w]; return t ? `<div class="note tip"><b>${word(w.w, w.py, 'rb')}<span>${esc(w.ru)}</span></b><p>${rich(t.t)}</p>${cmpList(t.cmp)}</div>` : ''; };
const chip = (w, py, ru) => `<button class="kchip" data-say="${esc(w)}"><span class="kz"><span class="py">${pyHtml(py)}</span><span class="zh">${esc(w)}</span></span><small>${esc(ru)}</small></button>`;
function extraHtml(l) {
  const W = lessonWords(l), mine = new Set(W.map(w => w.w)), ex = W.filter(w => !w.key);
  // откуда слово известно: урок выше в этой же теме или уже пройденный; остальные честно подписываем отдельно
  const at = ORDER.indexOf(l), topic = topicOf(l), known = [], other = [], names = [];
  for (const w of wordsIn(l.lines.map(x => x.zh))) {
    if (NAMES.has(w)) { names.push(C.names.find(n => n[0] === w)); continue; }
    if (mine.has(w)) continue;
    const from = ORDER.filter(k => k !== l && lessonWords(k).some(v => v.w === w));
    if (!from.length) continue; // цифры: у них своя карточка
    (from.some(k => S.done.includes(k.id) || (topicOf(k) === topic && ORDER.indexOf(k) < at)) ? known : other).push(VOCAB.get(w));
  }
  const chips = (title, list) => list.length ? `<div class="h3" style="margin-top:18px">${title}</div><div class="kchips">${list.map(w => chip(w.w, w.py, w.ru.split(/[,;(]/)[0])).join('')}</div>` : '';
  return `${ex.length ? `<div class="h3" style="margin-top:22px">Ещё новые слова из фраз урока</div>
    <div class="xgrid">${ex.map(w => `<div class="xcard"><div class="xz">${word(w.w, w.py, 'rb')}</div><div class="xr">${esc(w.ru)}</div>${hskTag(w.w)}${sayBtn(w.w, 'mini', 'Озвучить ' + w.w)}</div>`).join('')}</div>` : ''}
    ${W.map(tipHtml).join('')}
    ${chips('Уже знакомые из прошлых уроков', known)}
    ${chips('Слова из других уроков: пригодятся в диалоге', other)}
    ${names.length ? `<div class="h3" style="margin-top:18px">Имена в диалоге</div><div class="kchips">${names.map(n => chip(...n)).join('')}</div>` : ''}`;
}
const WV = { q: '', f: 'all' };
function wordStatus(w) {
  const r = R.srs['w:' + w];
  if (!r) return ['none', 'не в повторении'];
  if (r.s >= IVL.length - 2 && r.due > Date.now()) return ['done', 'выучено'];
  if (r.due <= Date.now()) return ['due', 'повторить сегодня'];
  const d = Math.ceil((r.due - Date.now()) / DAY);
  return ['wait', d <= 1 ? 'повтор завтра' : `повтор через ${d} ${d < 5 ? 'дня' : 'дней'}`];
}
function renderWords() {
  const all = courseWords();
  const q = normPy(WV.q), qr = WV.q.trim().toLowerCase();
  const match = w => !WV.q.trim() || w.w.includes(WV.q.trim()) || (q && normPy(w.py).startsWith(q)) || (q && normPy(w.py).includes(q) && q.length > 2) || w.ru.toLowerCase().includes(qr);
  const okF = w => WV.f === 'all' || wordStatus(w.w)[0] === WV.f;
  const h1 = new Set(all.filter(w => hskOf(w.w) === 1).map(w => w.w)).size;
  const cnt = f => all.filter(w => wordStatus(w.w)[0] === f).length;
  const groups = ORDER.map(l => {
    const ws = all.filter(w => w.lesson === l && match(w) && okF(w));
    if (!ws.length) return '';
    const notIn = lessonWords(l).some(w => !R.srs['w:' + w.w]);
    return `<div class="wgroup"><div class="wgh"><b>${esc(topicOf(l).name)}: ${esc(l.title)}</b><em class="hsk">HSK ${l.hsk || 1}</em>
      ${notIn ? `<button class="btn sm" data-addrev="${esc(l.id)}">В повторение</button>` : ''}</div>
      ${ws.map(w => { const [k, t] = wordStatus(w.w); return `<div class="wrow"><div class="wz">${word(w.w, w.py, 'rb')}</div>
        <div class="wm"><span>${esc(w.ru)}</span><small>${w.key ? 'ключевое · ' : ''}<i class="st st-${k}">${t}</i></small></div>${hskTag(w.w)}${sayBtn(w.w, 'mini', 'Озвучить ' + w.w)}</div>`; }).join('')}</div>`;
  }).join('');
  const F = [['all', 'Все', all.length], ['due', 'К повторению', cnt('due')], ['wait', 'Запоминаются', cnt('wait')], ['done', 'Выучены', cnt('done')], ['none', 'Не начаты', cnt('none')]];
  $('words').innerHTML = `<div class="card wtop"><div class="whsk"><b>${h1}</b> из ${C.hskList ? C.hskList[1] : 500} слов HSK 1 уже есть в уроках<div class="bar"><div style="width:${h1 / 500 * 100}%;height:100%;background:var(--acc);border-radius:9px"></div></div></div>
    <input id="wq" type="search" placeholder="Поиск: иероглиф, пиньинь или по-русски" value="${esc(WV.q)}" autocomplete="off">
    <div class="wf">${F.map(([f, t, n]) => `<button class="wfb" data-wf="${f}" aria-pressed="${WV.f === f}">${t} <span>${n}</span></button>`).join('')}</div></div>
    ${groups || '<p class="hint" style="text-align:center;margin-top:20px">Ничего не найдено</p>'}`;
}
$('words').addEventListener('click', e => {
  const f = e.target.closest('[data-wf]'); if (f) { WV.f = f.dataset.wf; renderWords(); return; }
  const ad = e.target.closest('[data-addrev]');
  if (ad) { const l = C.lessons.find(x => x.id === ad.dataset.addrev); for (const w of lessonWords(l)) R.srs['w:' + w.w] ||= { s: 0, due: Date.now() }; store.set('zh-srs', R.srs); revBadge(); renderWords(); toast('Слова урока добавлены в «Повторение»'); }
});
$('words').addEventListener('input', e => { if (e.target.id === 'wq') { WV.q = e.target.value; const pos = e.target.selectionStart; renderWords(); const i = $('wq'); i.focus(); i.setSelectionRange(pos, pos); } });

/* ---------- большая проверка в конце урока ----------
   Все слова урока (ключевые + из диалога) вперемешку, разные задания,
   ошибки возвращаются в конце, серия верных подряд, звёзды и итог. */
const T = { timed: store.get('zh-timed', false), pts: 0, t0: 0, lesson: null, tasks: [], i: 0, ans: null, ok: null, streak: 0, best: 0, first: 0, total: 0, wrong: [], placed: [], typed: '', pr: null };
S.stars = store.get('zh-stars', {});
const VOW = 'aoeiuü', TM = { a: 'āáǎà', o: 'ōóǒò', e: 'ēéěè', i: 'īíǐì', u: 'ūúǔù', 'ü': 'ǖǘǚǜ' };
const bare = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').replace(/u\u0308/g, 'ü');
function setTone(syl, t) {
  const b = bare(syl); if (t === 5) return b;
  let k = b.search(/[ae]/); if (k < 0) k = b.indexOf('ou'); if (k < 0) { for (let j = b.length - 1; j >= 0; j--) if (VOW.includes(b[j])) { k = j; break; } }
  if (k < 0) return b;
  return b.slice(0, k) + TM[b[k]][t - 1] + b.slice(k + 1);
}
function toneVariants(py) {
  const sy = py.split(/\s+/), out = new Set([py]), toned = sy.map((s, i) => toneOf(s) < 5 ? i : -1).filter(i => i >= 0);
  if (!toned.length) return null;
  for (let n = 0; n < 40 && out.size < 4; n++) {
    const v = sy.slice(), i = toned[Math.floor(Math.random() * toned.length)], cur = toneOf(v[i]);
    let t; do t = 1 + Math.floor(Math.random() * 4); while (t === cur);
    v[i] = setTone(v[i], t);
    if (sy.length > 1 && Math.random() < 0.4 && toned.length > 1) { const j = toned.find(x => x !== i); let u; do u = 1 + Math.floor(Math.random() * 4); while (u === toneOf(sy[j])); v[j] = setTone(v[j], u); }
    out.add(v.join(' '));
  }
  return out.size >= 3 ? shuffle([...out]) : null;
}
const blockPy = x => { const ps = x.py.split(/\s+/); let k = 0; return x.blocks.map(b => { const n = [...hanOnly(b.zh)].length, p = ps.slice(k, k + n).join(' '); k += n; return p; }); };
function buildTest(l) {
  const W = lessonWords(l), extra = W.filter(w => !w.key), others = shuffle(allWords().filter(w => !W.some(v => v.w === w.w)));
  const pickOpts = (w, n = 4) => { const o = [w], pool = [...shuffle(W.filter(v => v.w !== w.w && v.ru !== w.ru)), ...others]; for (const v of pool) { if (o.length >= n) break; if (!o.some(x => x.w === v.w || x.ru === v.ru)) o.push(v); } return shuffle(o); };
  const tasks = [];
  // 1. пары: все слова урока по 5
  const sw = shuffle(W); for (let i = 0; i < sw.length; i += 5) { let g = sw.slice(i, i + 5); if (g.length < 3) g = [...g, ...shuffle(W.filter(w => !g.includes(w))).slice(0, 3 - g.length)]; tasks.push({ t: 'pairs', items: g, L: shuffle(g.map((_, k) => k)), R: shuffle(g.map((_, k) => k)) }); }
  // 2. по слову: ключевые + несколько слов из диалога
  const ws = [...l.words.map(w => ({ ...w, key: true })), ...[...shuffle(extra.filter(w => (C.tips || {})[w.w])), ...shuffle(extra.filter(w => !(C.tips || {})[w.w]))].slice(0, 3)];
  const kinds = ['tozh', 'ear', 'mean', 'tone', 'py', 'ear', 'tozh', 'tone'];
  ws.forEach((w, i) => {
    let t = kinds[i % kinds.length];
    if (t === 'tone') { const v = toneVariants(w.py); if (v) { tasks.push({ t, w, opts: v }); return; } t = 'ear'; }
    if (t === 'py') return tasks.push({ t, w });
    tasks.push({ t, w, opts: pickOpts(w) });
  });
  // 3. фразы диалога: собрать (с лишними плитками) или вставить пропущенное слово
  const lines = shuffle(l.lines.filter(x => x.blocks && x.blocks.length >= 3)).slice(0, 4);
  const foreign = shuffle(C.lessons.filter(k => k !== l).flatMap(k => k.lines.flatMap(x => x.blocks ? x.blocks.map((b, bi) => ({ zh: hanOnly(b.zh), py: blockPy(x)[bi] })) : [])));
  lines.forEach((x, n) => {
    const bp = blockPy(x), Wset = new Set(W.map(w => w.w));
    const gi = x.blocks.map((b, i) => Wset.has(hanOnly(b.zh)) ? i : -1).filter(i => i >= 0);
    if (n % 2 && gi.length) {
      const bi = gi[Math.floor(Math.random() * gi.length)], zh = hanOnly(x.blocks[bi].zh), w = W.find(v => v.w === zh);
      tasks.push({ t: 'gap', x, bi, bp, w, opts: pickOpts(w) });
    } else {
      const tiles = x.blocks.map((b, i) => ({ zh: hanOnly(b.zh), py: bp[i] }));
      const extra = foreign.filter(f => f.zh && !tiles.some(t => t.zh === f.zh)).slice(0, x.blocks.length > 4 ? 1 : 2);
      tasks.push({ t: 'order', prompt: `Собери фразу: **«${x.ru}»**`, tiles: [...tiles, ...extra], need: tiles.length, answer: hanOnly(x.zh), x });
    }
  });
  // 3б. читать без пиньиня: фраза только иероглифами → смысл
  const allLines = C.lessons.flatMap(k => k.lines);
  shuffle(l.lines.filter(x => !lines.includes(x) && hanOnly(x.zh).length >= 3)).slice(0, 2).forEach(x => {
    const opts = [x], pool = shuffle([...l.lines, ...allLines].filter(y => y.ru !== x.ru));
    for (const y of pool) { if (opts.length >= 3) break; if (!opts.some(o => o.ru === y.ru)) opts.push(y); }
    tasks.push({ t: 'read', x, opts: shuffle(opts) });
  });
  // 4. вопросы, написанные к уроку
  l.quiz.forEach(q => tasks.push(q.type === 'order'
    ? { t: 'order', prompt: q.prompt, tiles: q.tiles, need: q.tiles.length, answer: q.answer }
    : { t: 'qc', q }));
  // не больше 20 заданий: лишние задания по словам из диалога убираем (пары их уже проверили)
  while (tasks.length > 20) { const j = tasks.findIndex(t => t.w && !t.w.key && t.t !== 'gap'); if (j < 0) break; tasks.splice(j, 1); }
  // пары первыми, остальное вперемешку без двух одинаковых подряд
  const head = tasks.filter(t => t.t === 'pairs'), rest = shuffle(tasks.filter(t => t.t !== 'pairs'));
  for (let i = 1; i < rest.length; i++) if (rest[i].t === rest[i - 1].t) { const j = rest.findIndex((r, k) => k > i && r.t !== rest[i].t); if (j > 0) [rest[i], rest[j]] = [rest[j], rest[i]]; }
  const mid = Math.ceil(rest.length / 2);
  return [head[0], ...rest.slice(0, mid), ...head.slice(1), ...rest.slice(mid)].filter(Boolean).map(t => ({ ...t, order: t.tiles ? shuffle(t.tiles.map((_, k) => k)) : null }));
}
function testStart(l) {
  Object.assign(T, { pts: 0, t0: Date.now(), lesson: l.id, tasks: buildTest(l), i: 0, ans: null, ok: null, streak: 0, best: 0, first: 0, wrong: [], placed: [], typed: '', pr: null, done: false });
  T.total = T.tasks.length; testSay(); render();
  document.querySelector('.tbox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function testSay() { const c = T.tasks[T.i]; if (c && (c.t === 'ear' || c.t === 'tone')) setTimeout(() => { if (T.tasks[T.i] === c) Sound.play(c.w.w); }, 300); }
function addPts(ok, c) {
  if (!T.timed || !ok || c.again) return; const sec = (Date.now() - T.t0) / 1000;
  T.last = 10 + Math.max(0, Math.round(10 - sec / (c.t === 'pairs' || c.t === 'order' ? 2 : 1))); T.pts += T.last;
}
function testGrade(ok, sayText) {
  const c = T.tasks[T.i]; T.ok = ok; addPts(ok, c);
  if (ok) { T.streak++; T.best = Math.max(T.best, T.streak); if (!c.again) T.first++; }
  else { T.streak = 0; if (!c.again) T.wrong.push(c); if ((c.tries || 0) < 2) T.tasks.push({ ...c, again: true, tries: (c.tries || 0) + 1, order: c.tiles ? shuffle(c.tiles.map((_, k) => k)) : null, opts: c.opts ? shuffle(c.opts) : c.opts }); }
  if (sayText) Sound.play(sayText);
  render();
}
function testNext() {
  T.i++; T.ans = null; T.ok = null; T.placed = []; T.typed = ''; T.pr = null; T.t0 = Date.now(); T.last = 0;
  if (T.i >= T.tasks.length) {
    T.done = true;
    const stars = T.wrong.length === 0 ? 3 : T.wrong.length <= 2 ? 2 : 1;
    T.stars = stars;
    if ((S.stars[T.lesson] || 0) < stars) { S.stars[T.lesson] = stars; store.set('zh-stars', S.stars); }
    if (T.timed) { const bp = store.get('zh-best-pts', {}); T.newBest = T.pts > (bp[T.lesson] || 0); if (T.newBest) { bp[T.lesson] = T.pts; store.set('zh-best-pts', bp); } T.bestPts = bp[T.lesson]; }
    if (!S.done.includes(T.lesson)) { S.done.push(T.lesson); store.set('zh-done', S.done); toast('Слова урока добавлены в «Повторение»'); }
    revBadge();
  }
  testSay(); render();
  document.querySelector('.tbox')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
const tTxt = c => c.w ? [c.w.w, c.w.py, c.w.ru] : c.x ? [c.x.zh, c.x.py, c.x.ru] : c.q ? [c.q.options[c.q.correct].zh, c.q.options[c.q.correct].py, ''] : [c.answer, c.tiles ? (() => { let s = c.answer, o = []; while (s) { const t = c.tiles.find(x => x.zh && s.startsWith(x.zh)); if (!t) break; o.push(t.py); s = s.slice(t.zh.length); } return o.join(' '); })() : '', ''];
function testHtml(l) {
  const best = S.stars[l.id] || 0, starStr = n => '★'.repeat(n) + '☆'.repeat(3 - n);
  if (T.lesson !== l.id || (!T.tasks.length)) {
    const n = lessonWords(l).length;
    return `<div class="tbox tstart"><div class="tst">${best ? `<span class="stars">${starStr(best)}</span>` : '<span class="zh" style="font-size:44px">考</span>'}</div>
      <p>Проверка по <b>всем ${n} словам урока</b> и фразам диалога: пары, на слух, тоны, пропущенное слово, сборка фраз. Ошибки вернутся в конце. Примерно 5 минут.</p>
      <button class="sw" data-ttimed aria-pressed="${T.timed}" style="margin:0 auto 12px">На время: очки за скорость</button>
      <button class="btn pri" data-tgo>${best ? 'Пройти ещё раз' : 'Начать проверку'}</button></div>`;
  }
  if (T.done) {
    return `<div class="tbox tend"><div class="stars big">${starStr(T.stars)}</div>
      ${T.timed ? `<div class="tpts"><b>${T.pts}</b> очков${T.newBest ? ' · новый рекорд!' : ` · рекорд ${T.bestPts}`}</div>` : ''}
      <div class="tres"><span><b>${T.first}</b>верно с первого раза</span><span><b>${T.wrong.length}</b>ошибок</span><span><b>${T.best}🔥</b>лучшая серия</span></div>
      ${T.wrong.length ? `<div class="h3" style="margin-top:14px">Где были ошибки</div><ul class="cmp">${T.wrong.map(c => { const [z, p, r] = tTxt(c); return c.t === 'pairs' ? c.items.map(w => `<li><div class="cz">${phrase(w.w, w.py, 'rb')}${sayBtn(w.w, 'mini')}</div><div class="cr">— ${esc(w.ru)}</div></li>`).join('') : `<li><div class="cz">${phrase(z, p, 'rb')}${sayBtn(z, 'mini')}</div>${r ? `<div class="cr">— ${esc(r)}</div>` : ''}</li>`; }).join('')}</ul>` : '<p class="win">Без единой ошибки! ✓</p>'}
      <div class="qacts" style="justify-content:stretch"><button class="btn" data-tgo style="flex:1">Ещё раз</button>${nextLesson() ? '<button class="btn pri" data-tnextl style="flex:1">Следующий урок →</button>' : ''}</div></div>`;
  }
  const c = T.tasks[T.i], done = T.ok !== null;
  const head = `<div class="thead"><div class="bar"><div style="width:${T.i / T.tasks.length * 100}%;height:100%;background:var(--acc);border-radius:9px;transition:width .3s"></div></div>
    <span class="tcnt">${T.i + 1}/${T.tasks.length}</span>${T.timed ? `<span class="tpt">${T.pts}${done && T.last ? ` <small>+${T.last}</small>` : ''}</span><span class="ttime" id="ttime"></span>` : ''}${T.streak >= 2 ? `<span class="streak">🔥 ${T.streak}</span>` : ''}${pySwitch()}</div>${c.again ? '<p class="plabel">Ещё раз то, где была ошибка</p>' : ''}`;
  const opt = (k, html, isOk) => `<button class="opt${/class="zh">[^<]{4,}</.test(html) ? ' long' : ''} ${done ? (isOk ? 'ok' : T.ans === k ? 'no' : '') : ''}" data-to="${k}" ${done ? 'disabled' : ''}>${html}</button>`;
  let body = '';
  if (c.t === 'pairs') {
    const pr = T.pr ||= { m: [], sel: null, bad: null, miss: 0 };
    const cell = (side, k) => { const w = c.items[k], m = pr.m.includes(k), s = pr.sel && pr.sel[0] === side && pr.sel[1] === k, b = pr.bad && pr.bad.some(x => x[0] === side && x[1] === k);
      return `<button class="pc ${side}${m ? ' m' : ''}${s ? ' s' : ''}${b ? ' b' : ''}" data-tp="${side}${k}" ${m ? 'disabled' : ''}>${side === 'L' ? `<span class="zh">${esc(w.w)}</span>${m ? `<small>${esc(w.py)}</small>` : ''}` : `<span>${esc(w.ru.split(/[;]/)[0])}</span>`}</button>`; };
    body = `<div class="qp">Найди пары: иероглиф и перевод</div><div class="pairs"><div>${c.L.map(k => cell('L', k)).join('')}</div><div>${c.R.map(k => cell('R', k)).join('')}</div></div>`;
  } else if (c.t === 'mean') {
    body = `<div class="qp">Что значит это слово?</div><div class="rbig">${done ? word(c.w.w, c.w.py) : [...c.w.w].map(z => `<span class="zh rz">${esc(z)}</span>`).join('')}</div>
      <div class="opts ru">${c.opts.map((w, k) => opt(k, `<span class="rru">${esc(w.ru)}</span>`, w.w === c.w.w)).join('')}</div>`;
  } else if (c.t === 'tozh' || c.t === 'ear') {
    body = c.t === 'tozh' ? `<div class="qp">Как это по-китайски: <b>«${esc(c.w.ru)}»</b>?</div>` : `<div class="qp">Послушай и выбери, что прозвучало</div><div class="rbig">${sayBtn(c.w.w, 'btn pri', 'Послушать').replace('</svg>', '</svg>Послушать ещё раз')}</div>`;
    body += `<div class="opts">${c.opts.map((w, k) => opt(k, `<span class="py">${done ? pyHtml(w.py) : ''}</span><span class="zh">${esc(w.w)}</span>`, w.w === c.w.w)).join('')}</div>`;
  } else if (c.t === 'tone') {
    body = `<div class="qp">Послушай: какие здесь тоны?</div><div class="rbig"><span class="zh rz">${esc(c.w.w)}</span></div><div style="display:flex;justify-content:center;margin:-6px 0 12px">${sayBtn(c.w.w, 'btn sm', 'Послушать').replace('</svg>', '</svg>Послушать')}</div>
      <div class="opts">${c.opts.map((p, k) => opt(k, `<span class="tpy">${pyHtml(p)}</span>`, p === c.w.py)).join('')}</div>`;
  } else if (c.t === 'py') {
    body = `<div class="qp">Напиши пиньинь. Тоны можно не ставить.</div><div class="rbig">${[...c.w.w].map(z => `<span class="zh rz">${esc(z)}</span>`).join('')}</div>
      <form class="rpy" data-tpy><input id="tpy" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="пиньинь латиницей" value="${esc(T.typed)}" ${done ? 'disabled' : ''}><button class="btn pri" ${done ? 'disabled' : ''}>Проверить</button></form>
      ${done ? '' : '<button class="btn sm" data-tskip style="margin-top:8px">Не помню</button>'}`;
  } else if (c.t === 'gap') {
    const parts = c.x.blocks.map((b, i) => i === c.bi
      ? `<span class="gapb">${done ? phrase(hanOnly(b.zh), c.bp[i], 'rb') : '<span class="gap">？</span>'}</span>`
      : phrase(b.zh, c.bp[i], 'rb')).join(' ');
    body = `<div class="qp">Вставь пропущенное слово</div><div class="gline">${parts}</div><p class="hint" style="margin:6px 0 12px">«${esc(c.x.ru)}»</p>
      <div class="opts">${c.opts.map((w, k) => opt(k, `<span class="py">${pyHtml(w.py)}</span><span class="zh">${esc(w.w)}</span>`, w.w === c.w.w)).join('')}</div>`;
  } else if (c.t === 'read') {
    body = `<div class="qp">Прочитай без пиньиня. Что это значит?</div><div class="rline">${done ? phrase(c.x.zh, c.x.py, 'rb') : `<span class="zh">${esc(c.x.zh)}</span>`}</div>
      <div class="opts ru one">${c.opts.map((y, k) => opt(k, `<span class="rru">${esc(y.ru)}</span>`, y.ru === c.x.ru)).join('')}</div>`;
  } else if (c.t === 'qc') {
    const q = c.q;
    body = `<div class="qp">${rich(q.prompt)}</div><div class="opts">${q.options.map((o, k) => opt(k, `<span class="py">${pyHtml(o.py)}</span><span class="zh">${esc(o.zh)}</span>`, k === q.correct)).join('')}</div>`;
  } else {
    const placed = T.placed.map(t => `<button class="tile in" data-tu="${t}" ${done ? 'disabled' : ''}><span class="py">${pyHtml(c.tiles[t].py)}</span><span class="zh">${esc(c.tiles[t].zh)}</span></button>`).join('');
    const pool = c.order.map(k => T.placed.includes(k) ? `<span class="tile ph"></span>` : `<button class="tile" data-tt="${k}"><span class="py">${pyHtml(c.tiles[k].py)}</span><span class="zh">${esc(c.tiles[k].zh)}</span></button>`).join('');
    body = `<div class="qp">${rich(c.prompt)}${c.tiles.length > c.need ? '<small class="xtra">Есть лишние плитки</small>' : ''}</div>
      <div class="ans ${T.ok === true ? 'ok' : T.ok === false ? 'no' : ''}">${placed || '<span class="ph-t">Нажимай на плитки по порядку</span>'}</div>
      ${done ? '' : `<div class="pool">${pool}</div><div class="qacts"><button class="btn sm" data-treset>Сначала</button><button class="btn sm pri" data-tcheck ${T.placed.length ? '' : 'disabled'}>Проверить</button></div>`}`;
  }
  let fb = '';
  if (done && c.t !== 'pairs') {
    const [z, p, r] = tTxt(c), ex = c.q && c.q.explain;
    fb = `<div class="fb ${T.ok ? 'ok' : 'no'}"><b>${T.ok ? (T.streak >= 3 ? `Верно! Серия ${T.streak} 🔥` : 'Верно!') : 'Не так. Правильно:'}</b>
      <div class="cz">${phrase(z, p, 'rb')}${sayBtn(z, 'mini')}</div>${r ? `<div>— ${esc(r)}</div>` : ''}${ex ? `<div>${rich(ex)}</div>` : ''}
      ${T.ok ? '' : '<small class="rwhen">Это задание вернётся в конце</small>'}</div>
      <button class="btn pri" data-tnext style="width:100%;margin-top:10px">${T.i + 1 < T.tasks.length ? 'Дальше →' : 'Итог'}</button>`;
  }
  return `<div class="tbox">${head}<div class="quiz rq${S.py || done ? '' : ' hidepy'}">${body}${fb}</div></div>`;
}
$('step').addEventListener('click', e => {
  const t = e.target;
  if (t.closest('[data-tgo]')) return testStart(L());
  if (t.closest('[data-ttimed]')) { T.timed = !T.timed; store.set('zh-timed', T.timed); return render(); }
  if (t.closest('[data-tnextl]')) { const n = nextLesson(); if (n) { S.lesson = n.id; store.set('zh-lesson2', S.lesson); SB.li = -1; go(0); } return; }
  if (t.closest('[data-tnext]')) return testNext();
  const c = T.tasks[T.i]; if (!c || T.done || T.lesson !== S.lesson) return;
  const pc = t.closest('[data-tp]');
  if (pc && c.t === 'pairs') {
    const pr = T.pr, side = pc.dataset.tp[0], k = +pc.dataset.tp.slice(1);
    pr.bad = null;
    if (side === 'L') Sound.play(c.items[k].w);
    if (!pr.sel || pr.sel[0] === side) { pr.sel = [side, k]; return render(); }
    const [s0, k0] = pr.sel; pr.sel = null;
    if (k0 === k) { pr.m.push(k); if (side === 'R') Sound.play(c.items[k].w); }
    else { pr.miss++; pr.bad = [[s0, k0], [side, k]]; T.streak = 0; setTimeout(() => { if (T.pr === pr) { pr.bad = null; render(); } }, 700); }
    if (pr.m.length === c.items.length) {
      const ok = pr.miss === 0; addPts(ok, c); if (ok) { T.streak++; T.best = Math.max(T.best, T.streak); if (!c.again) T.first++; } else if (!c.again) T.wrong.push(c);
      render(); setTimeout(() => { if (T.tasks[T.i] === c) testNext(); }, 650); return;
    }
    return render();
  }
  if (T.ok !== null) return;
  const o = t.closest('[data-to]');
  if (o) {
    const k = +o.dataset.to; T.ans = k;
    if (c.t === 'tone') return testGrade(c.opts[k] === c.w.py, c.w.w);
    if (c.t === 'qc') return testGrade(k === c.q.correct, c.q.options[k].zh);
    if (c.t === 'read') return testGrade(c.opts[k].ru === c.x.ru, c.x.zh);
    return testGrade(c.opts[k].w === c.w.w, c.t === 'gap' ? c.x.zh : c.w.w);
  }
  if (t.closest('[data-tskip]')) return testGrade(false, c.w.w);
  const tt = t.closest('[data-tt]');
  if (tt) { T.placed.push(+tt.dataset.tt); Sound.play(c.tiles[+tt.dataset.tt].zh); return render(); }
  const tu = t.closest('[data-tu]');
  if (tu) { T.placed = T.placed.filter(x => x !== +tu.dataset.tu); return render(); }
  if (t.closest('[data-treset]')) { T.placed = []; return render(); }
  if (t.closest('[data-tcheck]')) return testGrade(T.placed.map(k => c.tiles[k].zh).join('') === c.answer, c.x ? c.x.zh : c.answer);
});
$('step').addEventListener('input', e => { if (e.target.id === 'tpy') T.typed = e.target.value; });
$('step').addEventListener('submit', e => {
  if (!e.target.closest('[data-tpy]')) return; e.preventDefault();
  const c = T.tasks[T.i]; if (!c || T.ok !== null || !T.typed.trim()) return;
  testGrade(normPy(T.typed) === normPy(c.w.py), c.w.w);
});
setInterval(() => { const el = document.getElementById('ttime'); if (el && T.timed && !T.done && T.ok === null) el.textContent = Math.floor((Date.now() - T.t0) / 1000) + ' с'; }, 250);

/* ---------- порядок черт по шагам: какая черта и по какому правилу ---------- */
const SK = { ch: null, d: null, i: 0, info: [] };
const SNAME = {
  h: ['горизонтальная', '横', 'héng', 'слева направо'], s: ['вертикальная', '竖', 'shù', 'сверху вниз'],
  p: ['откидная влево', '撇', 'piě', 'сверху вниз-влево'], n: ['откидная вправо', '捺', 'nà', 'сверху вниз-вправо'],
  d: ['точка', '点', 'diǎn', 'короткий нажим вниз'], t: ['восходящая', '提', 'tí', 'снизу вверх-вправо'],
  z: ['с изломом', '折', 'zhé', 'одним движением, не отрывая кисть на углу'], g: ['с крючком', '钩', 'gōu', 'в конце резкий крючок'],
};
const RULES = [
  ['top', 'Сверху вниз', '三', 'Что выше, пишут раньше.'],
  ['left', 'Слева направо', '川', 'Что левее, пишут раньше.'],
  ['hv', 'Горизонтальная перед вертикальной', '十', 'Если черты пересекаются, сначала горизонтальная.'],
  ['pn', 'Сначала влево (撇), потом вправо (捺)', '人', 'Из двух откидных первой идёт левая.'],
  ['out', 'Сначала рамка, потом то, что внутри', '月', 'Сначала строят «коробку», потом заполняют.'],
  ['close', 'Рамку закрывают в самом конце', '日', 'Нижняя черта рамки идёт последней, после того, что внутри.'],
  ['mid', 'Сначала середина, потом бока', '小', 'Если по бокам симметрично, начинают с центральной черты.'],
  ['dot', 'Маленькую точку часто пишут последней', '我', 'Особенно точку справа вверху.'],
];
function geom(med) {
  const P = med.map(([x, y]) => [x, 900 - y]); // экранные координаты: y вниз
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  box.cx = (box.x0 + box.x1) / 2; box.cy = (box.y0 + box.y1) / 2;
  let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  // излом: точка, которая дальше всего от прямой «начало–конец»
  let turn = -1, far = 0; const [ax, ay] = P[0], [bx, by] = P[P.length - 1], ch = Math.hypot(bx - ax, by - ay) || 1;
  for (let i = 1; i < P.length - 1; i++) { const dd = Math.abs((bx - ax) * (ay - P[i][1]) - (ax - P[i][0]) * (by - ay)) / ch; if (dd > far) { far = dd; turn = i; } }
  if (!(far > 70 && far > 0.22 * ch)) turn = -1;
  const [x0, y0] = P[0], [xn, yn] = P[P.length - 1], dx = xn - x0, dy = yn - y0;
  let k;
  if (turn > 0) { const tail = Math.hypot(xn - P[turn][0], yn - P[turn][1]); k = tail < 0.25 * len ? 'g' : 'z'; }
  else if (len < 170) k = dy < -20 && dx > 0 ? 't' : 'd';
  else if (Math.abs(dy) < 0.4 * Math.abs(dx)) k = dx > 0 ? 'h' : 'p';
  else if (Math.abs(dx) < 0.4 * Math.abs(dy)) k = dy > 0 ? 's' : 't';
  else if (dy > 0) k = dx < 0 ? 'p' : 'n';
  else k = 't';
  return { P, box, k, len };
}
const over = (a, b, ax0, ax1) => Math.min(a[ax1], b[ax1]) - Math.max(a[ax0], b[ax0]);
function ruleFor(G, i) {
  const c = G[i], p = G[i - 1], prev = G.slice(0, i), nxt = G.slice(i + 1, i + 3);
  if ((c.k === 's' || c.k === 'g') && nxt.length === 2 && nxt.some(g => g.box.cx < c.box.cx - 60) && nxt.some(g => g.box.cx > c.box.cx + 60) && c.box.x1 - c.box.x0 < 220 && nxt.every(g => g.len < 400)) return ['mid', ''];
  if (i === 0) return ['', c.box.cy < 450 || c.box.cx < 450 ? 'Начинаем с самой верхней и левой черты.' : 'Первая черта этого знака.'];
  if (i === G.length - 1 && c.k === 'd' && c.box.cx > 520 && c.box.cy < 420) return ['dot', ''];
  // рамка закрывается снизу
  if (c.k === 'h' && prev.length >= 2) {
    const left = prev.find(g => g.k === 's' && g.box.x0 <= c.box.x0 + 60), right = prev.find(g => (g.k === 'z' || g.k === 'g') && g.box.x1 >= c.box.x1 - 60);
    if (left && right && c.box.cy >= Math.max(left.box.y1, right.box.y1) - 130 && prev.filter(g => g.k === 'h').every(g => g.box.cy < c.box.cy)) return ['close', ''];
  }
  // пересечение: горизонтальная, потом вертикальная
  if ((c.k === 's' || c.k === 'p' || c.k === 'g') && p.k === 'h' && c.box.y0 < p.box.cy && c.box.y1 > p.box.cy + 20 && c.box.cx > p.box.x0 && c.box.cx < p.box.x1) return ['hv', ''];
  if (c.k === 'n' && p.k === 'p' && over(c.box, p.box, 'y0', 'y1') > 0 && c.box.cx > p.box.cx) return ['pn', ''];
  // середина, потом бока
  if ((c.k === 's' || c.k === 'g') && nxt.length === 2 && nxt.some(g => g.box.cx < c.box.cx - 60) && nxt.some(g => g.box.cx > c.box.cx + 60) && c.box.x1 - c.box.x0 < 120) return ['mid', ''];
  // снаружи внутрь: черта внутри уже построенной коробки
  const fr = prev.filter(g => g.k === 'z' || g.k === 'g');
  if (fr.length && prev.some(g => g.k === 's' || g.k === 'p')) {
    const B = { x0: Math.min(...prev.map(g => g.box.x0)), x1: Math.max(...prev.map(g => g.box.x1)), y0: Math.min(...prev.map(g => g.box.y0)), y1: Math.max(...prev.map(g => g.box.y1)) };
    if (c.box.x0 > B.x0 + 20 && c.box.x1 < B.x1 - 20 && c.box.y0 > B.y0 + 20 && c.box.y1 < B.y1 + 10 && B.x1 - B.x0 > 300) return ['out', ''];
  }
  if (c.box.x0 > p.box.cx + 30 && over(c.box, p.box, 'y0', 'y1') > -40) return ['left', ''];
  if (c.box.cy > p.box.cy + 30) return ['top', ''];
  if (c.box.cx > p.box.cx + 40) return ['left', ''];
  return ['', 'Так принято для этого знака: правила работают не всегда, иногда порядок просто нужно запомнить.'];
}
function strokeStart(ch) {
  SK.ch = ch; SK.i = 0; $('strk').hidden = false; $('strk-svg').innerHTML = ''; $('strk-cap').textContent = 'Загружаю…';
  loadChar(ch, d => { if (SK.ch !== ch) return; SK.d = d; const G = d.medians.map(geom); SK.info = G.map((g, i) => ({ g, r: ruleFor(G, i) })); strokeShow(); },
    () => { $('strk-cap').textContent = 'Для этого знака нет данных о чертах.'; });
}
function strokeShow() {
  const d = SK.d, i = SK.i, n = d.strokes.length, { g, r } = SK.info[i];
  const ink = colorOf('--ink'), acc = colorOf('--acc'), line = colorOf('--line');
  const paths = d.strokes.map((s, k) => `<path d="${s}" fill="${k < i ? ink : k === i ? acc : line}"/>`).join('');
  const m = d.medians[i], a = m[0], z = m[m.length - 1];
  const pl = m.map(p => p.join(',')).join(' ');
  $('strk-svg').innerHTML = `<svg viewBox="0 0 1024 1024"><g transform="translate(0,900) scale(1,-1)">${paths}
    <polyline points="${pl}" fill="none" stroke="#fff" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="1 40" opacity=".95"/>
    <circle cx="${a[0]}" cy="${a[1]}" r="46" fill="${ink}"/><g transform="translate(${a[0]},${a[1]}) scale(1,-1)"><text text-anchor="middle" dy="22" font-size="64" font-weight="700" fill="#fff">${i + 1}</text></g>
    <circle cx="${z[0]}" cy="${z[1]}" r="18" fill="#fff" stroke="${ink}" stroke-width="8"/></g></svg>`;
  const [nm, zh, py, how] = SNAME[g.k], R = RULES.find(x => x[0] === r[0]);
  $('strk-cap').innerHTML = `<b>Черта ${i + 1} из ${n}: ${nm}</b> <span class="zh">${zh}</span> <small>${py}</small><br><span class="mute">Пишется ${how}. Чёрная точка — начало, белый кружок — конец.</span>
    <div class="srule">${R ? `<b>Почему сейчас:</b> ${esc(R[1])}. <small>${esc(R[3])}</small>` : esc(r[1])}</div>`;
  $('strk-prev').disabled = i === 0; $('strk-next').textContent = i < n - 1 ? 'Следующая черта →' : 'Сначала';
}
$('s-strk').onclick = () => { if ($('strk').hidden || SK.ch !== cur) strokeStart(cur); else $('strk').hidden = true; };
$('strk-prev').onclick = () => { if (SK.i > 0) { SK.i--; strokeShow(); } };
$('strk-next').onclick = () => { SK.i = SK.i < SK.d.strokes.length - 1 ? SK.i + 1 : 0; strokeShow(); };
$('strk-rules').innerHTML = RULES.map(([, t, ex, d]) => `<li><button class="rb rex" data-c="${ex}"><span class="g zh">${ex}</span></button><div><b>${esc(t)}</b><small>${esc(d)}</small></div></li>`).join('');

/* ---------- «Спросить Claude» в разборе знака ---------- */
const ASK = { sample: null, hist: {}, busy: null };
(async () => { try { ASK.sample = window.claude ? await window.claude.use('sample') : null; } catch { ASK.sample = null; } if (ASK.sample) $('s-ask-sec').hidden = false; })();
const ASKQ = ['Где и когда используют этот знак?', 'Дай 3 простые фразы с ним', 'С чем его легко перепутать?', 'Как его лучше запомнить?'];
function askRender() {
  const h = ASK.hist[cur] || [];
  $('s-askq').innerHTML = ASKQ.map(q => `<button class="kchip" data-ask="${esc(q)}">${esc(q)}</button>`).join('');
  $('s-askout').innerHTML = h.map(m => m.role === 'user' ? `<p class="aq">${esc(m.content.split('\n').pop().replace(/^Вопрос: /, ''))}</p>`
    : `<div class="aa">${m.content.split(/\n+/).filter(Boolean).map(p => `<p>${rich(p.replace(/^[-*•]\s*/, '• '))}</p>`).join('')}</div>`).join('');
}
async function ask(q) {
  if (!ASK.sample || !q.trim() || ASK.busy) return;
  const ch = cur, e = entry(ch), l = L();
  const h = ASK.hist[ch] ||= [];
  const sys = `Ты помогаешь школьнику из Эстонии, который учит китайский с нуля (уровень HSK 1, урок «${l.title}»). Отвечай по-русски, коротко (до 120 слов), простыми словами.
Знак: ${ch} (${e.p}) — ${e.ru}.
Правила: только упрощённые иероглифы. Не пиши пиньинь: приложение само подпишет его над каждым иероглифом. Главное выдели **жирным**. Примеры давай отдельными строками в виде: китайская фраза — «перевод» — когда так говорят. Используй в примерах простые слова уровня HSK 1–2. Без заголовков и таблиц.`;
  const um = { role: 'user', content: h.length ? q : sys + '\n\nВопрос: ' + q }, msgs = [...h, um];
  h.push(um); const ans = { role: 'assistant', content: '…' }; h.push(ans);
  ASK.busy = ch; askRender(); $('s-askin').value = '';
  try {
    const r = await ASK.sample(msgs, { cache: false, modelTier: 'default', onText: ({ text }) => { ans.content = text || '…'; if (cur === ch) askRender(); } });
    ans.content = r.text || 'Пустой ответ, попробуй спросить иначе.';
  } catch (err) {
    ans.content = err && err.code === 'rate_limited' ? 'Слишком много вопросов подряд. Подожди минуту.' : err && err.code === 'not_granted' ? 'Нет доступа к Claude из приложения.' : 'Не получилось получить ответ. Попробуй ещё раз.';
    if (err && err.code === 'not_granted') $('s-ask-sec').hidden = true;
  }
  ASK.busy = null; if (cur === ch) askRender();
}
$('s-askq').addEventListener('click', e => { const b = e.target.closest('[data-ask]'); if (b) ask(b.dataset.ask); });
$('s-askf').addEventListener('submit', e => { e.preventDefault(); ask($('s-askin').value); });

window.__zh = { Sound, S, Q, go, R, T, SK, ASK, stretch };
document.querySelector('.volrow').insertAdjacentHTML('afterend', speedRow());
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rate]'); if (!b) return;
  Sound.rate = +b.dataset.rate; store.set('zh-rate', Sound.rate);
  document.querySelectorAll('[data-rate]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.rate === Sound.rate));
  Sound.play('很高兴认识你');
});
sndLabel();
{ const r = $('vol'), out = $('vol-v');
  const show = () => { out.textContent = Math.round(Sound.vol * 100) + '%'; r.style.setProperty('--p', (Sound.vol / 2 * 100) + '%'); };
  r.value = Sound.vol; show();
  r.addEventListener('input', () => { Sound.setVol(+r.value); show(); });
  r.addEventListener('change', () => Sound.play('你好')); }
render();
renderDict();
revBadge();

/* ---------- перетаскивание уже поставленных плиток в «Собери фразу» ---------- */
(() => {
  let d = null;
  const ids = box => [...box.querySelectorAll('.tile.in')].map(el => +(el.dataset.u ?? el.dataset.tu ?? el.dataset.ru));
  const swallow = e => { e.stopPropagation(); e.preventDefault(); };
  document.addEventListener('pointerdown', e => {
    const tile = e.target.closest('.ans .tile.in');
    if (!tile || tile.disabled || e.button || d) return;
    const r = tile.getBoundingClientRect();
    d = { id: e.pointerId, tile, box: tile.closest('.ans'), x: e.clientX, y: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, ghost: null };
  });
  document.addEventListener('pointermove', e => {
    if (!d || e.pointerId !== d.id) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      d.ghost = d.tile.cloneNode(true); d.ghost.classList.add('ghost'); document.body.append(d.ghost);
      d.tile.classList.add('drag');
    }
    d.ghost.style.left = e.clientX - d.ox + 'px'; d.ghost.style.top = e.clientY - d.oy + 'px';
    const over = document.elementFromPoint(e.clientX, e.clientY);
    const other = over && over.closest('.tile.in');
    if (other && other !== d.tile && other.parentElement === d.box) {
      const r = other.getBoundingClientRect();
      other[e.clientX < r.left + r.width / 2 ? 'before' : 'after'](d.tile);
    } else if (over === d.box) {
      const last = [...d.box.querySelectorAll('.tile.in')].pop().getBoundingClientRect();
      if (e.clientY > last.bottom || (e.clientY > last.top && e.clientX > last.right)) d.box.append(d.tile);
    }
  });
  const end = e => {
    if (!d || e.pointerId !== d.id) return;
    const { box, tile, ghost } = d; d = null;
    if (!ghost) return;                       // обычное нажатие: плитка убирается, как раньше
    ghost.remove(); tile.classList.remove('drag');
    document.addEventListener('click', swallow, true);
    setTimeout(() => document.removeEventListener('click', swallow, true), 0);
    box.dispatchEvent(new CustomEvent('reorder', { bubbles: true, detail: ids(box) }));
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  $('rev').addEventListener('reorder', e => { R.placed = e.detail; renderRev(); });
  $('step').addEventListener('reorder', e => {
    if (e.target.closest('.tbox')) T.placed = e.detail;
    else { const s = qs()[+e.target.querySelector('.tile.in').dataset.q]; s.placed = e.detail; s.ok = null; }
    render();
  });
})();

}
