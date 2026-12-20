/* Установка как приложение: service worker, автообновление */
(() => {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  let hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; } // первая установка: перезагружать не нужно
    if (reloading) return;
    reloading = true;
    try { sessionStorage.setItem('zh-updated', '1'); } catch {}
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      const check = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      setInterval(check, 60 * 60 * 1000);
    }).catch(() => {});
    try {
      if (sessionStorage.getItem('zh-updated')) {
        sessionStorage.removeItem('zh-updated');
        if (typeof toast === 'function') toast('Приложение обновилось до новой версии');
      }
    } catch {}
  });
})();
