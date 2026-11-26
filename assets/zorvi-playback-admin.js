'use strict';
// Read-only admin playback diagnostics; no raw user identifiers displayed.
(() => {
  const $ = id => document.getElementById(id);
  const number = n => Number.isFinite(Number(n)) ? Number(n).toLocaleString() : '—';
  const set = (id,value) => { const el=$(id); if(el) el.textContent = String(value); };
  const columns = [
    ['provider','Server'],['device','Device'],['selections','Selections'],
    ['confirmed_starts','Confirmed starts'],['confirmed_rate','Confirmed rate'],['failed_attempts','Failed before start'],['unverified_attempts','Unverified'],['errors_after_start','Errors after start'],['user_confirmations','Viewer confirmed'],
    ['provider_errors','Provider errors'],['viewer_reports','Viewer reports'],
    ['retries','Retries'],['average_start_ms','Avg. confirmed start']
  ];
  let loading = false;
  async function loadPlayback() {
    if (loading) return;
    loading = true;
    set('playbackUpdated','Loading playback diagnostics…');
    try {
      const days = $('playbackDays')?.value === '30' ? 30 : 7;
      const response = await fetch(`/api/admin/playback?days=${days}`,
        {credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000)});
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
      set('pbSelections',number(data.totals?.source_selections || 0));
      set('pbStarted',number(data.totals?.confirmed_starts || 0));
      set('pbErrors',number(data.totals?.provider_errors || 0));
      set('pbReports',number(data.totals?.viewer_reports || 0));
      set('pbRecovery',number(data.totals?.retries || 0));
      set('pbMembers',number(data.totals?.reporting_members || 0));
      const head=$('playbackTableHead'),body=$('playbackTableBody');
      head.replaceChildren(); body.replaceChildren();
      const headings=document.createElement('tr');
      for (const [,label] of columns) {
        const th=document.createElement('th');th.textContent=label;headings.append(th);
      }
      head.append(headings);
      if (!Array.isArray(data.providers) || data.providers.length === 0) {
        const tr=document.createElement('tr');const td=document.createElement('td');
        td.colSpan=columns.length;td.textContent='No playback events yet. Metrics appear as members and guests use the updated player.';
        tr.append(td);body.append(tr);
      } else {
        for (const item of data.providers) {
          const tr=document.createElement('tr');
          for (const [key] of columns) {
            const td=document.createElement('td');
            td.textContent= key==='confirmed_rate' ? (Number(item.observed_attempts)>0?Math.round(100*Number(item.confirmed_attempts||0)/Number(item.observed_attempts))+'%':'—') : key === 'average_start_ms' ? (item[key] == null ? 'Not measurable' : `${number(item[key])} ms`)
              : ['provider','device'].includes(key) ? String(item[key] || '—').replaceAll('_',' ')
              : number(item[key]);
            tr.append(td);
          }
          body.append(tr);
        }
      }
      if(location.hostname==='zorvi.onrender.com'){
        let panel=$('nativePlaybackIssues');
        if(!panel){panel=document.createElement('section');panel.id='nativePlaybackIssues';panel.className='panel top-content';$('playbackPage').append(panel);}
        panel.replaceChildren();const h=document.createElement('h2');h.textContent='Native playback issues';panel.append(h);
        const items=Array.isArray(data.native_issues)?data.native_issues:[];
        if(!items.length){const p=document.createElement('p');p.textContent='No reported native playback failures in this period. This does not establish playback availability.';panel.append(p);}
        for(const item of items){const p=document.createElement('p');p.className='metric-row';p.textContent=(item.media_type==='tv'?'Series':'Movie')+' #'+item.media_id+(item.media_type==='tv'?' · S'+item.season+' E'+item.episode:'')+' · '+item.failures+' failed attempts / '+item.starts+' observed starts. Check the authorized media file or manifest.';panel.append(p);}
      }
      set('playbackUpdated',`Updated ${new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(data.as_of))} · ${days} days`);
    } catch (error) {
      set('playbackUpdated',`Unable to load playback diagnostics: ${error.message}`);
    } finally {loading=false;}
  }
  window.zorviLoadPlayback = loadPlayback;
  $('playbackDays')?.addEventListener('change', () => {void loadPlayback();});
  $('playbackRefresh')?.addEventListener('click', () => {void loadPlayback();});
})();
