(() => {
  const root = document.documentElement;
  const key = 'calendar-color-theme';
  try {
    if (localStorage.getItem(key) === 'dark') root.dataset.theme = 'dark';
  } catch {}

  document.addEventListener('DOMContentLoaded', () => {
    const toggle = document.getElementById('theme-toggle');
    const icon = toggle.querySelector('.theme-icon');
    const name = toggle.querySelector('.theme-name');

    function setTheme(theme) {
      root.dataset.theme = theme;
      const destination = theme === 'dark' ? 'Light' : 'Dark';
      toggle.setAttribute('aria-label', 'Switch to ' + destination.toLowerCase() + ' mode');
      icon.textContent = theme === 'dark' ? '☀' : '☾';
      name.textContent = destination;
      document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#0f1422' : '#f7f5ef';
    }

    setTheme(root.dataset.theme || 'light');
    toggle.addEventListener('click', () => {
      const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      setTheme(theme);
      try { localStorage.setItem(key, theme); } catch {}
    });
  });
})();
