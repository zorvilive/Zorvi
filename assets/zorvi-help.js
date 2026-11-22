'use strict';

(() => {
  const topics = [
    {
      title: 'Video won’t play',
      pattern: /\b(buffer\w*|black screen|blank screen|loading|playback|won.t play|not playing|stuck|freez\w*|source|server)\b/i,
      steps: ['Reopen the movie or episode and try another source from the player’s server menu.',
        'Check whether another title plays. If it does, try the original title again later.',
        'If several titles fail, reload Zorvi and check your connection.']
    },
    {
      title: 'Wrong episode or missing progress',
      pattern: /\b(continue watching|watch history|resume|progress|wrong episode|last episode|missing episode)\b/i,
      steps: ['Sign in to the same Zorvi account you used to watch the episode.',
        'Open the episode you want, then go back to Home or Profile and check Continue Watching.',
        'If an embedded player cannot report playback time, Zorvi can still remember the episode you opened.']
    },
    {
      title: 'Sign-in trouble',
      pattern: /\b(log[ -]?in|sign[ -]?in|sign[ -]?up|password|register|registration|account|logged out)\b/i,
      steps: ['Open the sign-in page and check that you’re using the email you registered with.',
        'If you’re signed out again after signing in, allow cookies for Zorvi and try a regular browser tab.',
        'If the page says registration is temporarily unavailable, try again later.']
    },
    {
      title: 'Audio or subtitles',
      pattern: /\b(audio|sound|mute\w*|volume|subtitle\w*|caption\w*|language|dub\w*)\b/i,
      steps: ['Check that the player and your device are unmuted.',
        'Open the player’s audio or captions menu and choose an available track.',
        'If the track is missing or out of sync, try another playback source.']
    },

    {
      title: 'Premium Servers are locked',
      pattern: /\b(premium|locked server|unlock|greyed? out|grayed? out|free account required)\b/i,
      steps: ['Premium Servers require a free Zorvi account and an active sign-in.',
        'Select Account, choose Create account or Sign in, then return to the title and open Change Source.',
        'If a premium choice still appears locked after signing in, reload Zorvi and check that the Account menu shows you as signed in.']
    },
    {
      title: 'Source says content not found',
      pattern: /\b(content not found|couldn.t find|unavailable|not available|no working source|find working source)\b/i,
      steps: ['An external source may not carry the selected title, even when it appears in Zorvi search.',
        'Select Change Source or Find working source for me in the movie player and try another accessible server.',
        'A source loading does not guarantee playback. If all configured sources fail, that title may not be playable here yet.']
    },
    {
      title: 'How personalized recommendations work',
      pattern: /\b(recommend\w*|for you|personaliz\w*|suggest\w*|why this movie|picked for you)\b/i,
      steps: ['Sign in and open titles to build your viewing history.',
        'Zorvi uses recent titles in your account history and their genres or similar-title data to order the existing category shelves.',
        'Christmas, Trending and Just Released keep their category rules; new accounts see the standard catalog until enough viewing history is available.']
    },
    {
      title: 'Christmas Mode and snowfall',
      pattern: /\b(christmas mode|snowfall|snow|holiday theme|festive|holiday mode|turn off christmas)\b/i,
      steps: ['Select the Christmas Mode button beside Help to turn the holiday design on or off.',
        'The preference is remembered on this device, and choosing it again restores the original Zorvi theme.',
        'Snow animation is disabled when your device requests reduced motion, for accessibility.']
    },
    {
      title: 'Mobile playback or full screen',
      pattern: /\b(mobile|phone|android|iphone|ipad|tablet|touch|full.?screen|rotate)\b/i,
      steps: ['Open the player in a current mobile browser and rotate your device for a wider view.',
        'Use Zorvi’s Fullscreen button if supported; on iPhones some embedded players use their own controls.',
        'If a provider does not support mobile playback, change to another authorized source.']
    },
    {
      title: 'Laptop or Fire TV mirroring quality',
      pattern: /\b(mirror\w*|miracast|cast\w*|blurry|pixelated|laggy|resolution|hdmi|tv quality)\b/i,
      steps: ['Screen mirroring may reduce quality because video is compressed over Wi-Fi.',
        'Try a strong 5 GHz connection and adjust your laptop display to a TV-supported resolution.',
        'A direct HDMI connection or playback in a compatible TV app generally avoids mirroring compression.']
    },
    {
      title: 'Christmas shelf and new releases',
      pattern: /\b(coming soon|just released|new releases|christmas collection|when will|release date)\b/i,
      steps: ['The site uses movie and TV release metadata to display Coming Soon and Just Released titles.',
        'Release dates can vary by country and do not guarantee a movie is available to watch.',
        'If a new title appears but does not play, use Change Source or try again later.']
    },
    {
      title: 'My List and favorites',
      pattern: /\b(watchlist|my list|favo\w*|save movie|saved title|bookmark)\b/i,
      steps: ['Open a title and choose Watchlist or Add to My List to save it.',
        'Signed-in users can access their account watchlist on other devices.',
        'Guest watchlists stay in the current browser and do not automatically merge into an account.']
    },
    {
      title: 'Account registration is free',
      pattern: /\b(free account|subscription|billing|payment|pay|credit card|price|cost)\b/i,
      steps: ['Creating a Zorvi account is free and does not require a payment card.',
        'Premium Servers are account-gated options, not a paid subscription in the current site.',
        'Movie availability still depends on the individual playback source.']
    },
    {
      title: 'Password reset email missing',
      pattern: /\b(forgot password|reset email|email not received|reset link|verification email|spam)\b/i,
      steps: ['Open Forgot password from the sign-in screen and check that you entered the right address.',
        'Look in Spam, Junk and Promotions; email delivery can take time or be blocked by mail providers.',
        'If no email arrives, contact the site administrator. Avoid repeatedly submitting reset requests.']
    },
    {
      title: 'Settings or recommendations not syncing',
      pattern: /\b(sync\w*|different device|new device|another device|lost settings|history not showing)\b/i,
      steps: ['Check that both devices use the same signed-in Zorvi account.',
        'Watch-history-based recommendations come from account activity; Christmas Mode is a separate device-level preference.',
        'Try refreshing after signing in. Guest browser history is not synced to an account automatically.']
    },
    {
      title: 'How to clear site cache',
      pattern: /\b(cache|cached|old version|outdated|refresh browser|update website|hard reload)\b/i,
      steps: ['Refresh the page to fetch the latest site content.',
        'On Windows, try Ctrl + Shift + R. On mobile, close the browser tab and reopen Zorvi.',
        'If you still see an older interface, clear only Zorvi’s cached site files. Clearing all site data may sign you out or remove guest lists.']
    },
    {
      title: 'Streaming uses data',
      pattern: /\b(data usage|wifi|internet|slow connection|bandwidth|low quality|buffering constantly)\b/i,
      steps: ['Check your internet connection and avoid overloaded Wi-Fi networks.',
        'Some players offer quality settings; reduce the quality if video repeatedly buffers.',
        'The source controls available resolutions, so Zorvi cannot force a higher-quality stream.']
    },
    {
      title: 'Privacy and viewing history',
      pattern: /\b(privacy|tracking|private|delete history|clear watch history|data collected)\b/i,
      steps: ['Signed-in viewing history is associated with your Zorvi account for features such as Continue Watching and recommendations.',
        'Christmas Mode only stores an on/off preference on the current device.',
        'For account-data or deletion requests, refer to Zorvi’s published privacy policy or contact its administrator.']
    },
    {
      title: 'Live TV or sports',
      pattern: /\b(live tv|live sport\w*|sport\w*|channel|ppv|region|country|itvx|geo.block\w*)\b/i,
      steps: ['Check the event’s scheduled start time and reopen the channel once the event begins.',
        'Try another listed feed if one is available. Some feeds only work in supported regions.',
        'If the feed still fails, check whether another channel loads to see whether the issue is specific to that feed.']
    },
    {
      title: 'Fire TV remote or app',
      pattern: /\b(fire[ -]?tv|firestick|fire stick|remote|d.pad|tv app)\b/i,
      steps: ['Press Back to return to the TV browsing screen, then reopen the title.',
        'Use More in the player to retry playback or select another available source.',
        'If the app stops responding, close and reopen it from the Fire TV home screen.']
    },
    {
      title: 'Search can’t find a title',
      pattern: /\b(search|find|can.t find|missing title|no results)\b/i,
      steps: ['Search for the title with fewer words and remove the year or punctuation.',
        'Check the Movies, Series, or Anime page for the right category.',
        'If search fails for several titles, reload Zorvi and try again.']
    }
  ];

  function create(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function buildHelp(host, prefix) {
    const form = create('form', '', 'zhelp-form');
    const label = create('label', 'What’s going wrong?');
    const field = create('textarea');
    field.id = prefix + '-issue';
    field.rows = 3;
    field.maxLength = 500;
    field.required = true;
    field.placeholder = 'Example: My series keeps buffering';
    label.htmlFor = field.id;
    const submit = create('button', 'Get advice', 'zhelp-submit');
    submit.type = 'submit';
    const result = create('div', '', 'zhelp-result');
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('aria-atomic', 'true');

    function show(matches) {
      result.replaceChildren();
      if (!matches.length) {
        result.append(create('p', 'Try describing what failed and where it happened. Include any error message or choose a topic below.'));
        return;
      }
      for (const topic of matches) {
        const heading = create('h3', topic.title);
        const steps = create('ol');
        for (const step of topic.steps) steps.append(create('li', step));
        result.append(heading, steps);
      }
    }

    form.append(label, field, submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const issue = field.value.trim();
      const matches = topics.filter(topic => topic.pattern.test(issue));
      const words = issue.toLowerCase().match(/[a-z]+/g) || [];
      const moreSpecific = matches.filter(topic => topic !== topics[0]);
      const playback = matches.includes(topics[0]) && words.some(word => /^(buffer|freez|black|blank|playback|stuck|loading)/.test(word));
      show((moreSpecific.length && !playback ? moreSpecific : matches).slice(0, 2));
    });

    const shortcuts = create('div', '', 'zhelp-topics');
    const more = create('button', 'Show all help topics', 'zhelp-more');
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    let expanded = false;
    const updateButtons = () => {
      [...shortcuts.children].forEach((button, index) => { button.hidden = !expanded && index >= 8; });
      more.textContent = expanded ? 'Show fewer topics' : 'Show all help topics';
      more.setAttribute('aria-expanded', String(expanded));
    };
    for (const topic of topics) {
      const button = create('button', topic.title);
      button.type = 'button';
      button.addEventListener('click', () => {
        show([topic]);
        result.scrollIntoView({ block: 'nearest' });
      });
      shortcuts.append(button);
    }
    more.addEventListener('click', () => { expanded = !expanded; updateButtons(); });
    updateButtons();
    host.append(form, result, create('h3', 'Common questions'), shortcuts, more);
    host.append(create('p', 'Your description stays in this browser and isn’t sent to support.', 'zhelp-privacy'));
  }

  const center = document.getElementById('zorvi-help-center');
  if (center) {
    buildHelp(center, 'zhelp-center');
    return;
  }

  const widget = create('aside', '', 'zhelp-widget');
  const toggle = create('button', 'Help', 'zhelp-toggle');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  const panel = create('section', '', 'zhelp-card zhelp-panel');
  panel.id = 'zhelp-panel';
  panel.hidden = true;
  toggle.setAttribute('aria-controls', panel.id);
  panel.setAttribute('aria-labelledby', 'zhelp-title');
  const header = create('header', '', 'zhelp-header');
  const heading = create('h2', 'Zorvi Help');
  heading.id = 'zhelp-title';
  const close = create('button', '×', 'zhelp-close');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close help');
  header.append(heading, close);
  panel.append(header);
  buildHelp(panel, 'zhelp-widget');
  const link = create('a', 'Open Help Center', 'zhelp-center-link');
  link.href = '/help';
  panel.append(link);
  const support = create('a', 'Donate', 'zhelp-donate');
  support.href = '/support';
  support.setAttribute('aria-label', 'Leave an optional tip to support Zorvi');
  widget.append(support, toggle, panel);
  document.body.append(widget);

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    (open ? panel.querySelector('textarea') : toggle).focus();
  }
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  close.addEventListener('click', () => setOpen(false));
  widget.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || panel.hidden) return;
    event.stopPropagation();
    setOpen(false);
  });
})();
