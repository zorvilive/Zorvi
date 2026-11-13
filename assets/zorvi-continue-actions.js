'use strict';

(() => {
  const dialog = document.createElement('dialog');
  dialog.className = 'zcontinue-options';
  dialog.setAttribute('aria-labelledby', 'zcontinue-options-title');
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  window.zorviContinueActions = (card, row, refresh) => {
    const wrap = document.createElement('div');
    wrap.className = 'zcontinue-card-wrap';
    const trigger = element('button', '•••');
    trigger.type = 'button';
    trigger.className = 'zcontinue-trigger';
    trigger.setAttribute('aria-label', 'Continue Watching options for ' + row.title);
    trigger.setAttribute('aria-haspopup', 'dialog');
    wrap.append(card, trigger);

    trigger.addEventListener('click', () => {
      if (!dialog.isConnected) document.body.append(dialog);
      const panel = document.createElement('div');
      const heading = element('h2', row.title || 'Continue Watching');
      heading.id = 'zcontinue-options-title';
      const close = element('button', '×');
      close.type = 'button';
      close.className = 'zcontinue-close';
      close.setAttribute('aria-label', 'Close options');
      close.addEventListener('click', () => dialog.close());
      const header = document.createElement('header');
      header.append(heading, close);

      const series = row.media_type === 'tv';
      const details = element('a', 'View details');
      details.href = '/' + (series ? 'series' : 'movie') + '/' + row.media_id;
      const copy = element('button', series ? 'Copy episode link' : 'Copy movie link');
      copy.type = 'button';
      const remove = element('button', 'Remove from Continue Watching');
      remove.type = 'button';
      remove.className = 'zcontinue-remove';
      const status = document.createElement('p');
      status.setAttribute('role', 'status');

      copy.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(card.href);
          status.textContent = 'Link copied.';
        } catch {
          const link = document.createElement('input');
          link.readOnly = true;
          link.value = card.href;
          link.setAttribute('aria-label', 'Link to copy');
          status.replaceChildren(link);
          link.select();
        }
      });

      remove.addEventListener('click', async () => {
        remove.disabled = true;
        status.textContent = 'Removing…';
        try {
          const response = await fetch('/api/progress/continue/' + row.media_type + '/' + row.media_id, {
            method: 'DELETE', credentials: 'same-origin', signal: AbortSignal.timeout(8000)
          });
          if (!response.ok) throw new Error(response.status === 401 ? 'Sign in to remove this title.' : 'Could not remove this title.');
          dialog.close();
          const nearby = wrap.nextElementSibling || wrap.previousElementSibling;
          wrap.remove();
          nearby?.querySelector('.zcontinue-trigger')?.focus();
          await refresh();
        } catch (error) {
          status.textContent = error.message || 'Could not remove this title.';
          remove.disabled = false;
        }
      });
      panel.append(header, details, copy, remove, status);
      dialog.replaceChildren(panel);
      dialog.showModal();
    });
    return wrap;
  };
})();
