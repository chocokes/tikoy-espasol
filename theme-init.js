(function () {
  var theme = null;
  try {
    theme = localStorage.getItem('tikoy-espasol-theme');
  } catch (e) {
    /* Storage can be blocked. Fall through to the device setting. */
  }
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.dataset.theme = theme;
})();

// First launch only: fetch the welcome picture early. The app itself sets this flag.
(function () {
  try {
    if (localStorage.getItem('tikoyEspasol_introSeen_v1')) return;
  } catch (e) {
    return;
  }
  var link = document.createElement('link');
  link.rel = 'preload';
  link.as = 'image';
  link.type = 'image/avif';
  link.href = window.matchMedia('(orientation:landscape)').matches ? '/assets/intro-landscape-35a6a0a6.avif' : '/assets/intro-portrait-40a04d88.avif';
  document.head.appendChild(link);
})();
