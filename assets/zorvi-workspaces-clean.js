'use strict';
/* Layout only. Existing authorization and data handlers own all controls. */
(()=>{
 if(location.hostname.toLowerCase()!=='zorvi.onrender.com')return;
 const init=()=>{
  const admin=document.getElementById('overviewPage'),staff=document.getElementById('zscApp');
  if(!admin&&!staff)return;
  const root=document.documentElement;
  if(root.classList.contains('z-workspace-clean'))return;
  root.classList.add('z-workspace-clean',admin?'z-workspace-admin':'z-workspace-staff');
  const id=x=>document.getElementById(x);
  const disclosure=(name,nodes,open=false)=>{
   nodes=nodes.filter(Boolean);if(!nodes.length)return null;
   const details=document.createElement('details');details.className='zw-detail';details.open=open;
   const summary=document.createElement('summary');summary.textContent=name;details.append(summary);
   const body=document.createElement('div');body.className='zw-detail-body';details.append(body);
   nodes[0].before(details);nodes.forEach(n=>body.append(n));return details;
  };
  const rename=(selector,value)=>{
   const el=document.querySelector(selector);if(!el)return;
   const node=[...el.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
   if(node)node.textContent=' '+value+' ';
  };
  if(admin){
   const stats=admin.querySelector('.stat-grid'),engagement=admin.querySelector('.content-grid');
   const health=id('systemHealthPanel');
   if(stats&&engagement)stats.after(engagement);
   if(engagement&&health)engagement.after(health);
   const usage=id('interfaceUsage'),history=id('interfaceHistory'),client=id('clientHealth'),top=id('topContent')?.closest('section');
   disclosure('Appearance & device analytics',[usage,history]);
   disclosure('Application diagnostics',[client]);
   disclosure('Content insights',[top,admin.querySelector('.disclaimer')]);
   const metrics=id('systemHealthMetrics');
   if(metrics)disclosure('Health checks',[metrics]);
   const audit=id('adminAuditPanel');
   if(audit&&id('usersPage')){
    id('usersPage').append(audit);
    const detail=disclosure('Owner activity log',[audit]);if(detail){detail.classList.add('zw-owner-log');const sync=()=>{detail.hidden=audit.hidden;};sync();new MutationObserver(sync).observe(audit,{attributes:true,attributeFilter:['hidden']});}
   }
   rename('[data-tab="users"]','Users');
   rename('[data-tab="homepage"]','Homepage');
   rename('#zscStaffLink','Staff');
   const labels=admin.querySelectorAll('.stat-top>span:first-child');
   if(labels[1])labels[1].textContent='TOTAL AUDIENCE';
   const note=document.querySelector('.admin-ident small');if(note)note.textContent='Admin access';
   const nav=document.querySelector('#adminNav');if(nav)nav.setAttribute('aria-label','Admin pages');
  }
  if(staff){
   const panels=staff.querySelectorAll('#viewDashboard .zsc-layout-2 > .zsc-panel');
   if(panels.length===2)disclosure('Staff guide',[panels[1]]);
   if(!id('workQueueNav'))rename('[data-view="cases"]','Tasks');
   rename('[data-source="member_report"]','Reports');
   rename('[data-view="requests"]','Requests');
   rename('[data-view="playback"]','Playback');
   rename('[data-view="team"]','Team');
   rename('[data-view="activity"]','Activity log');
   const adminLink=staff.querySelector('.zsc-sidebar-bottom a[href="/admin"]');
   if(adminLink)adminLink.textContent='← Admin studio';
   const unused=staff.querySelector('#policyAdvanced input[disabled]');
   if(unused?.closest('label'))unused.closest('label').classList.add('zw-redundant');
   const search=staff.querySelector('#caseSearch')?.closest('label');
   if(search)search.classList.add('zw-search');
  }
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
