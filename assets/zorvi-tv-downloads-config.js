/* Central TV install/download targets: only the public verified Fire TV release is offered as an app file.
   Android TV, mobile, Fire tablets and Chromebook entries use that same TV APK as experimental installs.
   No old beta APK, WGT, IPK or developer ZIP is exposed as a ready-made consumer application. */
(function () {
  'use strict';
  var apk = 'https://github.com/zorvilive/Zorvi-TV-Downloads/releases/latest/download/Zorvi-TV.apk';
  window.ZORVI_TV_PACKAGES = {
    fire: apk, android: apk, mobile: apk, firetablet: apk, box: apk, chromebook: apk,
    samsung: null, lg: null, roku: null, apple: null, vega: null, vidaa: null, vizio: null, xumo: null
  };
  var path = '/assets/tv.html#';
  window.ZORVI_TV_INSTALL_GUIDES = {
    fire: path + 'fireos', fireos: path + 'fireos', android: path + 'android', mobile: path + 'mobile',
    firetablet: path + 'firetablet', box: path + 'box', chromebook: path + 'chromebook',
    samsung: path + 'samsung', lg: path + 'lg', roku: path + 'roku', apple: path + 'apple',
    vega: path + 'vega', vidaa: path + 'other', vizio: path + 'other', xumo: path + 'other', other: path + 'other'
  };
})();
