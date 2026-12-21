/* Оформление: фон («мир») и материал костей. Выбор хранится в localStorage zh-look. */
(() => {
  const WORLDS = [['ink', 'Тушь и луна'], ['porcelain', 'Фарфор'], ['lantern', 'Фонари'], ['plain', 'Без картинки']];
  const MATS = [['porcelain', 'Фарфор'], ['jade', 'Нефрит'], ['lacquer', 'Красный лак'], ['obsidian', 'Обсидиан'], ['bamboo', 'Бамбук'], ['ice', 'Лёд'], ['ivory', 'Слоновая кость']];
  const look = { w: 'ink', m: 'porcelain' };
  try { Object.assign(look, JSON.parse(localStorage.getItem('zh-look'))); } catch {}
  const root = document.documentElement;
  const meta = () => document.querySelectorAll('meta[name=theme-color]');
  function apply() {
    root.dataset.world = look.w; root.dataset.mat = look.m;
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
    document.body.append(dlg);
    const mark = () => dlg.querySelectorAll('[data-w],[data-m]').forEach(x => x.setAttribute('aria-pressed', x.dataset.w ? x.dataset.w === look.w : x.dataset.m === look.m));
    btn.addEventListener('click', () => { mark(); dlg.showModal(); });
    dlg.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target === dlg || e.target.closest('[data-lclose]')) return dlg.close();
      const w = e.target.closest('[data-w]'), m = e.target.closest('[data-m]');
      if (!w && !m) return;
      if (w) look.w = w.dataset.w; else look.m = m.dataset.m;
      try { localStorage.setItem('zh-look', JSON.stringify(look)); } catch {}
      apply(); mark();
    });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
