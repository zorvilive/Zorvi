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
    for (const topic of topics) {
      const button = create('button', topic.title);
      button.type = 'button';
      button.addEventListener('click', () => {
        show([topic]);
        result.scrollIntoView({ block: 'nearest' });
      });
      shortcuts.append(button);
    }
    host.append(form, result, create('h3', 'Common issues'), shortcuts);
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
  widget.append(toggle, panel);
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
