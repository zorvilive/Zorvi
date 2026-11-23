/* Zorvi install failure guide: test-hostname only. Production receives no UI changes. */
(function () {
  'use strict';
  if (window.location.hostname !== 'zorvi.onrender.com') return;
  function init() {
    var anchor = document.querySelector('.zi-bottom');
    if (!anchor || document.getElementById('ziTrouble')) return;
    var items = {
      update: {
        title: 'An older Zorvi is installed',
        subtitle: 'The APK downloaded, but Android refuses to update Zorvi.',
        steps: [
          'Open Settings → Applications → Manage Installed Applications → Zorvi. Check whether a Zorvi version is already present.',
          'Retry installing the official APK. If the installer reports an update or package conflict, the existing Zorvi build may have been signed with a different certificate.',
          'If the old version was a test build, uninstall that older Zorvi app only and install the latest official APK. You may need to sign in again, and locally saved app data may be erased.'
        ],
        note: 'Do not uninstall unrelated streaming apps. Android permits different apps side by side unless their package identities or other OS restrictions genuinely conflict.'
      },
      first: {
        title: 'First time installing Zorvi',
        subtitle: 'No older Zorvi version is installed on this device.',
        steps: [
          'Confirm the device uses Android or Android-based Fire OS. Samsung Tizen, LG webOS, Roku and Amazon Vega OS do not support this Android APK.',
          'Make sure the full APK finished downloading; delete incomplete copies and download it again from the official Zorvi source.',
          'Check free storage and restart the device before retrying. The installer may need extra temporary space beyond the size of the download.',
          'If installation still fails, record the exact error shown and the device model for the Zorvi team.'
        ],
        note: 'A website cannot test an installed app, device architecture, or Android system policy remotely. The error message is important.'
      },
      permission: {
        title: 'Installation is blocked',
        subtitle: 'The device says installation from this app is not allowed.',
        steps: [
          'On Fire TV, open Settings → My Fire TV (or Device & Software) → Developer Options → Install Unknown Apps.',
          'Allow the Downloader app to install unknown apps, then return to Downloader and retry the APK. Some models show this setting only after opening Downloader once.',
          'On other Android devices, allow installation from the specific browser or file manager opening the APK. You can revoke this permission after installation.'
        ],
        note: 'Use the official Downloader method and code 6361974 on Fire TV. Do not enter that code into the Silk browser.'
      },
      storage: {
        title: 'Not enough space or corrupted file',
        subtitle: 'Installation stops, fails without detail, or says the package is invalid.',
        steps: [
          'Delete any partly downloaded Zorvi installer files, not the existing app.',
          'Free extra storage on the device, then restart it.',
          'Use Downloader code 6361974 on Fire TV to get a fresh copy; avoid downloads interrupted by a poor connection.',
          'If the same file fails again, send Zorvi the exact installer wording and Fire OS/Android version.'
        ],
        note: 'Do not disable security protections or install unofficial modified APKs as a workaround.'
      },
      incompatible: {
        title: 'App not compatible with this device',
        subtitle: 'The APK is rejected because of the operating system or device requirements.',
        steps: [
          'Verify the device runs Android or Android-based Fire OS rather than Vega OS or another TV operating system.',
          'Check Settings → About for the device model and software version.',
          'Use the Zorvi website in a supported browser if this TV cannot install Android APK files.',
          'Report the exact device model and error before attempting a different APK.'
        ],
        note: 'Installing a different streaming app normally does not change Android version or hardware compatibility.'
      }
    };
    var labels = [
      ['update', 'Already installed', 'Older Zorvi version'],
      ['first', 'First installation', 'Never installed Zorvi'],
      ['permission', 'Install blocked', 'Permissions needed'],
      ['storage', 'Download or storage', 'Invalid or incomplete file'],
      ['incompatible', 'Not compatible', 'Device restrictions']
    ];
    var section = document.createElement('section');
    section.id = 'ziTrouble';
    section.className = 'zi-trouble';
    section.setAttribute('aria-labelledby', 'ziTroubleTitle');
    section.innerHTML = [
      '<div class="zi-trouble-heading">',
        '<div><span class="zi-section-counter">03 / NEED HELP?</span>',
          '<h2 id="ziTroubleTitle">Downloaded Zorvi, but it won’t install?</h2>',
          '<p>Find the right fix without uninstalling other apps or changing anything unnecessary on your TV.</p></div>',
        '<span class="zi-trouble-label">INSTALL SUPPORT</span>',
      '</div>',
      '<div class="zi-trouble-grid">',
        '<div class="zi-trouble-options" role="group" aria-label="Select your installation problem"></div>',
        '<div class="zi-trouble-answer" id="ziTroubleAnswer" role="region" aria-live="polite" aria-atomic="true"></div>',
      '</div>',
      '<div class="zi-trouble-footer">',
        '<div><strong>Still unable to install?</strong><span>Copy the details we need to investigate your device.</span></div>',
        '<button type="button" id="ziTroubleCopy">Copy support checklist</button>',
      '</div>',
      '<p id="ziTroubleMessage" class="zi-trouble-message" role="status" aria-live="polite"></p>'
    ].join('');
    anchor.parentNode.insertBefore(section, anchor);
    var style = document.createElement('style');
    style.textContent = [
      '.zi-trouble{margin-top:26px;padding:clamp(18px,2.6vw,30px);border:1px solid #634978;border-radius:22px;background:radial-gradient(ellipse 60% 80% at 100% 0%,#51306a30,transparent),linear-gradient(135deg,#22182e,#17111f);box-shadow:0 12px 40px #05030d45}',
      '.zi-trouble-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;margin-bottom:21px}',
      '.zi-trouble-heading h2{font-size:clamp(22px,2.8vw,31px);line-height:1.18;letter-spacing:-.035em;margin:7px 0 9px}',
      '.zi-trouble-heading p{font-size:13px;line-height:1.6;color:#c5b5d4;max-width:690px;margin:0}',
      '.zi-trouble-label{flex:0 0 auto;font-size:10px;letter-spacing:.1em;font-weight:800;color:#e8caff;background:#553670;border:1px solid #80619a;border-radius:99px;padding:7px 10px}',
      '.zi-trouble-grid{display:grid;grid-template-columns:minmax(185px, .7fr) minmax(0,1.6fr);gap:13px}',
      '.zi-trouble-options{display:grid;align-content:start;gap:7px}',
      '.zi-trouble-option{padding:12px 12px;border:1px solid #534063;background:#281d36;color:#ebdff5;text-align:left;border-radius:11px;display:flex;align-items:center;justify-content:space-between;gap:9px;cursor:pointer;min-width:0}',
      '.zi-trouble-option strong{font-size:12px;line-height:1.28;display:block;font-weight:780}',
      '.zi-trouble-option small{display:block;font-size:10.5px;color:#b9a7ca;line-height:1.35;margin-top:4px}',
      '.zi-trouble-option[aria-pressed=true]{background:linear-gradient(110deg,#51376b,#37264d);border-color:#c394f2;box-shadow:inset 0 0 0 1px #a77dd44d}',
      '.zi-trouble-option:hover{border-color:#a982c3}',
      '.zi-trouble-option:focus-visible,.zi-trouble-footer button:focus-visible{outline:3px solid #dfbaff;outline-offset:3px}',
      '.zi-trouble-chevron{font-size:15px;color:#d7a9f9}',
      '.zi-trouble-answer{border:1px solid #483554;background:#1b1426;border-radius:14px;padding:clamp(15px,2vw,23px)}',
      '.zi-trouble-answer h3{font-size:19px;margin:0 0 6px;letter-spacing:-.02em}',
      '.zi-trouble-answer>p{font-size:12.5px;color:#cbbbd7;margin:0 0 17px;line-height:1.55}',
      '.zi-trouble-answer ol{list-style:none;margin:0;padding:0;counter-reset:fix;display:grid;gap:11px}',
      '.zi-trouble-answer li{counter-increment:fix;position:relative;padding:0 0 0 35px;font-size:12.5px;color:#e8ddef;line-height:1.58}',
      '.zi-trouble-answer li:before{content:counter(fix);position:absolute;left:0;top:0;width:24px;height:24px;display:grid;place-items:center;background:#443054;border:1px solid #7c5b94;border-radius:7px;color:#f6e8ff;font-size:11px;font-weight:760}',
      '.zi-trouble-note{margin-top:17px;padding:12px 14px;border-left:3px solid #c79de9;border-radius:0 8px 8px 0;background:#2c2039;font-size:11.5px;line-height:1.55;color:#d4c3e1}',
      '.zi-trouble-footer{margin-top:16px;padding-top:16px;border-top:1px solid #493656;display:flex;justify-content:space-between;align-items:center;gap:14px}',
      '.zi-trouble-footer strong,.zi-trouble-footer span{display:block}',
      '.zi-trouble-footer strong{font-size:13px}',
      '.zi-trouble-footer span{font-size:11.5px;color:#b9a6c7;margin-top:3px}',
      '.zi-trouble-footer button{padding:11px 16px;font-size:12px;font-weight:800;border-radius:10px;border:1px solid #d7b0f7;color:#281431;background:#e1bbfa;cursor:pointer}',
      '.zi-trouble-footer button:hover{filter:brightness(1.06)}',
      '.zi-trouble-message{margin:8px 0 0;font-size:12px;color:#e5c5ff;min-height:0}.zi-trouble-message:empty{display:none}',
      '@media(max-width:820px){.zi-trouble-grid{grid-template-columns:1fr}.zi-trouble-options{grid-template-columns:repeat(2,minmax(0,1fr))}.zi-trouble-label{display:none}}',
      '@media(max-width:560px){.zi-trouble-options{grid-template-columns:1fr}.zi-trouble-footer{align-items:stretch;flex-direction:column}.zi-trouble-footer button{width:100%}}'
    ].join('');
    document.head.appendChild(style);
    var buttons = section.querySelector('.zi-trouble-options');
    var answer = document.getElementById('ziTroubleAnswer');
    var selected = 'update';
    labels.forEach(function (x) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'zi-trouble-option';
      button.dataset.issue = x[0];
      var inner = document.createElement('span');
      var title = document.createElement('strong');
      title.textContent = x[1];
      var small = document.createElement('small');
      small.textContent = x[2];
      inner.appendChild(title); inner.appendChild(small);
      var arrow = document.createElement('span');
      arrow.className = 'zi-trouble-chevron';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '›';
      button.appendChild(inner); button.appendChild(arrow);
      button.addEventListener('click', function () { selectIssue(x[0]); });
      buttons.appendChild(button);
    });
    function selectIssue(key) {
      selected = key;
      var current = items[key];
      buttons.querySelectorAll('button').forEach(function (button) {
        button.setAttribute('aria-pressed', String(button.dataset.issue === key));
      });
      while (answer.firstChild) answer.removeChild(answer.firstChild);
      var heading = document.createElement('h3'); heading.textContent = current.title; answer.appendChild(heading);
      var p = document.createElement('p'); p.textContent = current.subtitle; answer.appendChild(p);
      var list = document.createElement('ol');
      current.steps.forEach(function (s) { var li = document.createElement('li'); li.textContent = s; list.appendChild(li); });
      answer.appendChild(list);
      var note = document.createElement('div'); note.className = 'zi-trouble-note'; note.textContent = current.note; answer.appendChild(note);
      document.getElementById('ziTroubleMessage').textContent = '';
    }
    selectIssue(selected);
    document.getElementById('ziTroubleCopy').addEventListener('click', function () {
      var msg = [
        'Zorvi installation issue',
        'Problem: ' + items[selected].title,
        'Device make/model: ',
        'Fire OS / Android version: ',
        'Is an older Zorvi app installed? (yes/no/unknown): ',
        'Exact installer error message: ',
        'Installed Zorvi version, if known: ',
        'Downloaded APK from: ',
        'Available storage, if known: '
      ].join('\n');
      var feedback = document.getElementById('ziTroubleMessage');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(msg).then(function () {
          feedback.textContent = 'Checklist copied. Send the filled-in details to Zorvi support.';
        }, function () { feedback.textContent = 'Copy not available here. Take a screenshot or write down the error message.'; });
      } else {
        feedback.textContent = 'Copy not available here. Take a screenshot or write down the error message.';
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();