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
