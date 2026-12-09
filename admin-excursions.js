'use strict';
(() => {
 let generation=0,busy=false,host;
 const {esc,date,states,html:roster}=window.excursionRoster;
 async function api(path,body){const response=await fetch('/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(20000)});const data=await response.json();if(!response.ok)throw Error(data.error||'Não foi possível atualizar os grupos.');return data;}
 async function render(container){
  host=container;const request=++generation;container.innerHTML='<div class="panel"><p>Carregando grupos e excursões…</p></div>';
  try{const data=await api('admin-excursions');if(request!==generation||!document.querySelector('[data-tab="excursions"]')?.classList.contains('active'))return;
   container.innerHTML=`<div class="booking-history-head"><h2>Grupos e excursões</h2><button type="button" class="btn secondary" data-excursion-refresh>Atualizar</button></div>${data.groups.length?data.groups.map(group=>`<section class="panel excursion-admin-card"><div class="panel-head"><h2 translate="no">${esc(group.name)}</h2><span class="badge ${esc(group.status)}">${esc(states[group.status]||group.status)}</span></div><p>${date(group.start)} a ${date(group.end)} · ${group.guest_count} pessoas · ${group.room_count} quartos</p><p>Responsável: <span translate="no">${esc(group.guest)} · ${esc(group.phone)}</span></p>${roster(group,true)}<div class="excursion-admin-actions">${group.status!=='cancelada'&&group.status!=='confirmada'?`<button type="button" class="btn" data-excursion-action="confirm" data-excursion-id="${esc(group.id)}">Confirmar grupo</button>`:''}${group.status==='confirmada'?`<button type="button" class="btn secondary" data-excursion-action="manifest" data-excursion-id="${esc(group.id)}">Gerar lista de check-in</button>`:''}${group.status!=='cancelada'?`<button type="button" class="btn danger" data-excursion-action="cancel" data-excursion-id="${esc(group.id)}">Cancelar grupo</button>`:''}</div></section>`).join(''):'<div class="panel"><p>Nenhuma solicitação de grupo por aqui.</p><a href="/grupos" target="_blank" rel="noopener">Ver página de grupos e excursões ↗</a></div>'}`;
  }catch(error){if(request===generation)container.innerHTML=`<div class="panel"><p role="alert">${esc(error.message)}</p><button class="btn secondary" type="button" data-excursion-refresh>Tentar novamente</button></div>`;}
 }
 async function open(id){
  let dialog=document.getElementById('excursion-details-dialog');
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='excursion-details-dialog';dialog.className='booking-details-dialog excursion-details-dialog';dialog.setAttribute('aria-labelledby','excursion-details-title');document.body.append(dialog);
   dialog.addEventListener('close',()=>{document.querySelector(`[data-excursion-open="${CSS.escape(dialog.dataset.excursionId||'')}"]`)?.focus();});
   dialog.addEventListener('click',event=>{
    if(event.target.closest('[data-excursion-close]'))dialog.close();
    const assign=event.target.closest('[data-assign]');if(assign){dialog.close();document.dispatchEvent(new CustomEvent('lotus:admin-booking-open',{detail:{id:Number(assign.dataset.assign)}}));}
   });
  }
  dialog.dataset.excursionId=id;dialog.innerHTML='<h2 id="excursion-details-title">Carregando pedido do grupo…</h2>';if(!dialog.open)dialog.showModal();
  try{
   const data=await api('admin-excursions');if(!dialog.open||dialog.dataset.excursionId!==id)return;
   const group=data.groups.find(item=>String(item.id)===id);if(!group)throw Error('Pedido não encontrado. Atualize a lista.');
   dialog.innerHTML=`<div class="panel-head"><h2 id="excursion-details-title">${esc(group.name)}</h2><button type="button" class="close" data-excursion-close aria-label="Fechar pedido do grupo">×</button></div><div class="booking-detail-scroll"><p><span class="badge ${esc(group.status)}">${esc(states[group.status]||group.status)}</span></p><p>${date(group.start)} a ${date(group.end)} · ${group.guest_count} pessoas · ${group.room_count} quartos</p><p>Responsável: <strong>${esc(group.guest)}</strong><br>${esc(group.phone)}</p>${Number.isFinite(group.total)?`<p><strong>Total do grupo: ${new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(group.total/100)}</strong></p>`:''}${roster(group,true)}</div><p data-excursion-error role="alert"></p><div class="excursion-admin-actions">${group.status==='confirmada'?`<button type="button" class="btn secondary" data-excursion-action="manifest" data-excursion-id="${esc(id)}">Imprimir lista de check-in</button>`:''}${!['confirmada','cancelada'].includes(group.status)?`<button type="button" class="btn" data-excursion-action="confirm" data-excursion-id="${esc(id)}">Confirmar grupo inteiro</button>`:''}${group.status!=='cancelada'?`<button type="button" class="btn danger" data-excursion-action="cancel" data-excursion-id="${esc(id)}">Cancelar grupo</button>`:''}</div>`;
  }catch(error){dialog.innerHTML=`<div class="panel-head"><h2 id="excursion-details-title">Pedido do grupo</h2><button class="close" data-excursion-close aria-label="Fechar">×</button></div><p role="alert">${esc(error.message)}</p>`;}
 }
 document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-excursion-action],[data-excursion-refresh],[data-excursion-open]');if(!button||busy||window.adminBookingBulk?.busy)return;
  if(button.dataset.excursionOpen){open(button.dataset.excursionOpen);return;}
  if(button.hasAttribute('data-excursion-refresh')){render(host);return;}
  const action=button.dataset.excursionAction,id=button.dataset.excursionId;
  if(action==='manifest'){try{await window.excursionRoster.print('/api/admin-excursions/'+id+'/manifest');}catch(error){window.notify(error.message,true);}return;}
  if(!await window.lotusDialog.confirm(action==='confirm'?'Confirmar todas as reservas ativas deste grupo?':'Cancelar todas as reservas ativas deste grupo e liberar as datas?',{title:action==='confirm'?'Confirmar grupo?':'Cancelar grupo?',confirmLabel:action==='confirm'?'Sim, confirmar grupo':'Sim, cancelar grupo',danger:action!=='confirm'}))return;
  busy=true;button.disabled=true;document.querySelectorAll('[data-excursion-action]').forEach(item=>item.disabled=true);
  try{await api('admin-excursions/'+id+'/'+action,{});document.getElementById('excursion-details-dialog')?.close();busy=false;document.dispatchEvent(new Event('lotus:admin-refresh'));window.notify(action==='confirm'?'Grupo confirmado. A lista de check-in está disponível.':'Grupo cancelado. As datas foram liberadas.');}
  catch(error){window.notify(error.message,true);const errorBox=document.querySelector('[data-excursion-error]');if(errorBox)errorBox.textContent=error.message;}finally{busy=false;button.disabled=false;document.querySelectorAll('[data-excursion-action]').forEach(item=>item.disabled=false);}
 });
 window.excursionAdmin={render,open,get busy(){return busy;}};
})();
