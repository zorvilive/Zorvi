(function () {
  'use strict';
  if (window.__zorviSilkBridgeInstalled || !document.documentElement.classList.contains('zorvi-tv')) return;
  window.__zorviSilkBridgeInstalled = true;

  // Fire TV WebView 152 can decode H.264 and output sound without delivering
  // pictures. Silk has been verified by the device owner to play the same
  // source correctly. Preserve Zorvi's browser UI instead of extracting a
  // third-party media URL.
  window.addEventListener('click', function (event) {
    if (!event.target.closest || !event.target.closest('#detailWatch')) return;
    // Run AFTER the site's existing click-capture handler sets currentDetail
    // and episode, and after the player handler opens the player.
    setTimeout(function () {
      const key = typeof currentDetail === 'string' ? currentDetail : '';
      if (!/^(?:movie|tv)-[1-9][0-9]{0,9}$/.test(key)) return;
      const validNumber = number => Number.isInteger(number) && number >= 1 && number <= 500 ? number : 1;
      const season = validNumber(typeof currentSeason === 'number' ? currentSeason : 1);
      const episode = validNumber(typeof currentEpisode === 'number' ? currentEpisode : 1);
      const route = 'https://zorvi.live/__zorvi_native_silk?media=' + encodeURIComponent(key) +
        '&season=' + season + '&episode=' + episode;
      window.location.assign(route);
    }, 0);
  }, true);
})();
