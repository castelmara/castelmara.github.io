/* Optional enhancement: registration failures never block ATLAS. */
(() => {
  'use strict';
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return;

  const script = document.currentScript;
  if (!script) return;
  const workerURL = new URL('../sw.js', script.src);
  const scopeURL = new URL('./', workerURL);
  if (workerURL.origin !== location.origin) return;

  navigator.serviceWorker.register(workerURL.href, {
    scope: scopeURL.href,
    updateViaCache: 'none'
  }).then(registration => {
    // Browser manages the waiting worker. Never reload active sessions or drafts.
    // Check again when a long-lived app returns to the foreground.
    let lastCheck = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' ||
          Date.now() - lastCheck < 60 * 60 * 1000) return;
      lastCheck = Date.now();
      registration.update().catch(() => {});
    });
  }).catch(error => console.warn('ATLAS PWA registration:', error));
})();
