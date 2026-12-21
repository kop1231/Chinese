/* Оформление: фон («мир») и материал костей. Выбор хранится в localStorage zh-look. */
(() => {
  const WORLDS = [['ink', 'Тушь и луна'], ['porcelain', 'Фарфор'], ['lantern', 'Фонари'], ['plain', 'Без картинки']];
  const MATS = [['porcelain', 'Фарфор'], ['jade', 'Нефрит'], ['lacquer', 'Красный лак'], ['obsidian', 'Обсидиан'], ['bamboo', 'Бамбук'], ['ice', 'Лёд'], ['ivory', 'Слоновая кость']];
  const COLORS = [['#1F4E9C', 'Синий'], ['#2F8C69', 'Нефритовый'], ['#C0392B', 'Красный'], ['#D9A23A', 'Золотой'], ['#E07B22', 'Фонарный'], ['#7B4FC9', 'Фиолетовый'], ['#D0527F', 'Сакура'], ['#12A0A8', 'Бирюза'], ['#2B2A33', 'Чёрный']];
  const look = { w: 'ink', m: 'porcelain', e: '', a: '' };   // e: край кости, a: цвет кнопок; '' = как задумано
  try { Object.assign(look, JSON.parse(localStorage.getItem('zh-look'))); } catch {}
  const root = document.documentElement;
  const meta = () => document.querySelectorAll('meta[name=theme-color]');
  function apply() {
    root.dataset.world = look.w; root.dataset.mat = look.m;
    const set = (k, v) => v ? root.style.setProperty(k, v) : root.style.removeProperty(k);
    set('--e', look.e); set('--d', look.e && `color-mix(in srgb, ${look.e} 65%, #000)`);
    set('--acc', look.a); set('--accsoft', look.a && `color-mix(in srgb, ${look.a} 22%, var(--card))`);
    const c = { ink: '#0D1122', porcelain: '#F7FAFF', lantern: '#140F1C' }[look.w];
    meta().forEach(x => { x.dataset.def ||= x.content; x.content = c || x.dataset.def; });
  }
  apply();
  function init() {
    const snd = document.getElementById('snd'); if (!snd) return;
    const btn = document.createElement('button');
    btn.className = 'snd lookbtn'; btn.textContent = '🎨 Оформление'; snd.after(btn);
    const dlg = document.createElement('dialog'); dlg.id = 'look';
    dlg.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2>Оформление</h2><button class="btn sm" data-lclose>Готово</button></div>
      <h3>Фон</h3><div class="lgrid">${WORLDS.map(([k, n]) => `<button class="lworld" data-w="${k}">${n}</button>`).join('')}</div>
      <h3>Кости</h3><div class="lgrid">${MATS.map(([k, n]) => `<button class="lmat" data-m="${k}"><span class="lbone">好</span>${n}</button>`).join('')}</div>`;
    const swatches = (key, none, title) => `<h3>${title}</h3><div class="lsw" data-key="${key}"><button class="ldot lauto" data-c="">${none}</button>${COLORS.map(([c, n]) => `<button class="ldot" data-c="${c}" style="background:${c}" title="${n}" aria-label="${n}"></button>`).join('')}<label class="ldot lown" title="Свой цвет"><input type="color" aria-label="Свой цвет"></label></div>`;
    dlg.insertAdjacentHTML('beforeend', swatches('e', 'как у кости', 'Цвет края костей') + swatches('a', 'как у фона', 'Цвет кнопок'));
    document.body.append(dlg);
    const mark = () => dlg.querySelectorAll('[data-w],[data-m]').forEach(x => x.setAttribute('aria-pressed', x.dataset.w ? x.dataset.w === look.w : x.dataset.m === look.m));
    const markC = () => dlg.querySelectorAll('.lsw').forEach(row => {
      const v = look[row.dataset.key], dots = [...row.querySelectorAll('button')], own = !!v && !dots.some(d => d.dataset.c === v);
      dots.forEach(d => d.setAttribute('aria-pressed', d.dataset.c === v));
      const l = row.querySelector('.lown'); l.setAttribute('aria-pressed', own); l.style.background = own ? v : '';
    });
    const save = () => { try { localStorage.setItem('zh-look', JSON.stringify(look)); } catch {} apply(); mark(); markC(); };
    dlg.addEventListener('input', e => { if (e.target.type !== 'color') return; look[e.target.closest('.lsw').dataset.key] = e.target.value; save(); });
    btn.addEventListener('click', () => { mark(); markC(); dlg.showModal(); });
    dlg.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target === dlg || e.target.closest('[data-lclose]')) return dlg.close();
      const c = e.target.closest('[data-c]');
      if (c) { look[c.closest('.lsw').dataset.key] = c.dataset.c; return save(); }
      const w = e.target.closest('[data-w]'), m = e.target.closest('[data-m]');
      if (!w && !m) return;
      if (w) look.w = w.dataset.w; else look.m = m.dataset.m;
      save();
    });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
