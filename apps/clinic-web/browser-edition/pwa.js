(() => {
  let deferredInstallPrompt = null;

  function notifyInstallStateChange() {
    window.dispatchEvent(new Event('sajilo-pwa-statechange'));
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    notifyInstallStateChange();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyInstallStateChange();
  });

  window.SajiloDentalPWA = Object.freeze({
    canPromptInstall() {
      return deferredInstallPrompt !== null;
    },
    isStandalone() {
      return window.navigator.standalone === true
        || window.matchMedia('(display-mode: standalone)').matches;
    },
    async promptInstall() {
      const installPrompt = deferredInstallPrompt;
      if (!installPrompt) return 'unavailable';

      deferredInstallPrompt = null;
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      notifyInstallStateChange();
      return choice?.outcome ?? 'dismissed';
    },
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/service-worker.js', { scope: '/' }).catch(() => {
        // The browser's built-in install and Add to Home Screen actions remain available.
      });
    }, { once: true });
  }
})();
