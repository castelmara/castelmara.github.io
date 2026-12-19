(() => {
  const app = document.getElementById('atlas-app');
  if (!app) return;
  const bar = document.createElement('nav');
  bar.id = 'atlas-mobile-bar';
  bar.setAttribute('aria-label', 'Быстрая навигация');
  const items = [
    ['menu', 'Меню', '.atlas-menu-btn', 'M3 5h18M3 12h18M3 19h12'],
    ['account', 'Аккаунт', '#atlasAccountButton', 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 6 0 0 1 16 0'],
    ['mine', 'Мой ATLAS', '.atlas-nav-item[data-page="mi-atlas"]', 'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1z'],
    ['characters', 'Персонажи', '.atlas-nav-item[data-page="personajes"]', 'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20a7 5 0 0 1 14 0M16 4a4 4 0 0 1 0 8M18 15q4 1 4 5'],
    ['direct', 'Директ', '.atlas-chat-shortcut', 'M21 3 9.5 14.5M21 3l-7 18-4.5-6.5L3 10z']
  ];
  for (const [name, label, selector, path] of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = name;
    button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>${label}`;
    button.addEventListener('click', event => {
      // Keep the original tap out of the sidebar's outside-click handler.
      event.stopPropagation();
      if (name === 'account') {
        const id = window.ATLAS_CURRENT_SESSION?.user?.id;
        if (id && typeof window.atlasOpenPlayerProfile === 'function') {
          window.atlasOpenPlayerProfile(id);
          return;
        }
      }
      app.querySelector(selector)?.click();
    });
    bar.append(button);
  }
  app.append(bar);
})();
