// Runs before the panel's code and before the first paint (a classic script in <head>: the page's policy allows no
// inline script).

// The saved theme (src/theme.ts); anything unreadable follows the device.
(function () {
  var saved;
  try {
    saved = localStorage.getItem('eden.tema');
  } catch (e) {}
  document.documentElement.dataset.theme = saved === 'dia' || saved === 'noche' ? saved : 'auto';
})();

// Android's install offer can come before the app has loaded: keep it for Ajustes > App en el móvil.
window.addEventListener('beforeinstallprompt', function (event) {
  event.preventDefault();
  window.edenInstall = event;
});
