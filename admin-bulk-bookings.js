'use strict';
(() => {
 const selected=new Set();let rows=[],callbacks={},busy=false,activeAction='';
 const labels={confirm:'Confirmar',cancel:'Cancelar',delete:'Excluir'};
 const toolbar=()=>`<div class="booking-bulk"><label class="booking-bulk-select-all"><input type="checkbox" data-booking-select-all data-booking-select-scope="all">Selecionar todas</label><p data-bulk-count role="status">0 reservas selecionadas</p><div class="booking-bulk-actions"><button type="button" class="btn" data-booking-bulk="confirm" disabled>Confirmar selecionadas</button><button type="button" class="btn danger" data-booking-bulk="cancel" disabled>Cancelar selecionadas</button><button type="button" class="btn danger" data-booking-bulk="delete" disabled>Excluir selecionadas</button><button type="button" class="btn secondary" data-booking-clear disabled>Limpar seleção</button></div><p class="hint" data-bulk-hint role="status" aria-live="polite">Selecione reservas para confirmar, cancelar ou excluir. Até 100 reservas por ação.</p><button type="button" class="btn secondary" data-booking-assign-selected hidden>Definir quartos pendentes</button></div>`;
 const chosen=()=>rows.filter(b=>selected.has(Number(b.id)));
 const unassigned=()=>chosen().filter(b=>b.status==='pendente'&&b.room_assigned===false);
 const eligible=action=>chosen().filter(b=>action==='confirm'?b.status==='pendente'&&b.room_assigned!==false:action==='cancel'?['pendente','confirmada'].includes(b.status):b.status==='cancelada');
 const inputIds=input=>(input.dataset.bookingIds||input.value).split(',').map(Number);
 function scopeIds(input){
  const root=input.dataset.bookingSelectScope==='all'?document.querySelector('#content'):input.closest('table');
  return [...(root?.querySelectorAll('[data-booking-select]')||[])].flatMap(inputIds);
 }
 function sync(){
  const host=document.querySelector('.booking-bulk');if(!host)return;
  const locked=busy||Boolean(callbacks.isBusy?.());
  document.querySelectorAll('[data-booking-select]').forEach(input=>{const ids=inputIds(input),count=ids.filter(id=>selected.has(id)).length;input.checked=count===ids.length;input.indeterminate=count>0&&count<ids.length;input.disabled=locked;input.closest('tr').classList.toggle('booking-selected',input.checked);});
  document.querySelectorAll('[data-booking-select-all]').forEach(input=>{
   const ids=scopeIds(input),count=ids.filter(id=>selected.has(id)).length;
   input.checked=ids.length>0&&count===ids.length;input.indeterminate=count>0&&count<ids.length;input.disabled=locked||!ids.length;
  });
  host.querySelector('[data-bulk-count]').textContent=`${selected.size} reserva${selected.size===1?'':'s'} selecionada${selected.size===1?'':'s'}`;
  host.setAttribute('aria-busy',String(locked));
  host.querySelectorAll('[data-booking-bulk]').forEach(button=>{
   const action=button.dataset.bookingBulk,count=eligible(action).length,needsRoom=action==='confirm'&&unassigned().length>0;
   button.disabled=locked||(!needsRoom&&(count===0||count>100));
   button.textContent=busy&&activeAction===action?'Processando…':`${labels[action]} selecionadas${count&&!needsRoom?' ('+count+')':''}`;
   button.title=action==='confirm'?'Confirma somente pendentes com quarto definido.':action==='cancel'?'Cancela pendentes ou confirmadas e libera as datas.':'Exclui definitivamente somente reservas já canceladas.';
  });
  const pending=unassigned().length,assign=host.querySelector('[data-booking-assign-selected]');
  assign.hidden=!pending;assign.disabled=locked;assign.textContent=`Definir quartos pendentes (${pending})`;
  const hints=[];
  if(pending)hints.push(`${pending} reserva(s) selecionada(s) precisam de um quarto definido antes da confirmação. Use “Definir quartos pendentes”.`);
  if(Object.keys(labels).some(action=>eligible(action).length>100))hints.push('Selecione no máximo 100 reservas elegíveis por ação.');
  hints.push('Cancelar mantém o histórico. Excluir está disponível somente para reservas canceladas.');
  host.querySelector('[data-bulk-hint]').textContent=hints.join(' ');
  host.querySelector('[data-booking-clear]').disabled=locked||!selected.size;
  document.querySelectorAll('#content [data-confirm],#content [data-cancel],#content [data-assign],#content [data-booking-details],#content [data-excursion-action],#content [data-excursion-open],#content #refresh').forEach(button=>{
   if(locked&&!button.hasAttribute('data-bulk-disabled')){button.dataset.bulkDisabled=String(button.disabled);button.disabled=true;}
   else if(!locked&&button.hasAttribute('data-bulk-disabled')){button.disabled=button.dataset.bulkDisabled==='true';delete button.dataset.bulkDisabled;}
  });
 }
 function mount(bookings,handlers){rows=bookings;callbacks=handlers;const existing=new Set(rows.map(b=>Number(b.id)));for(const id of selected)if(!existing.has(id))selected.delete(id);sync();}
 function clear(){selected.clear();sync();}
 document.addEventListener('change',event=>{
  if(busy||callbacks.isBusy?.())return;
  if(event.target.matches('[data-booking-select]')){
   inputIds(event.target).forEach(id=>{if(event.target.checked)selected.add(id);else selected.delete(id);});sync();
  }else if(event.target.matches('[data-booking-select-all]')){
   scopeIds(event.target).forEach(id=>{if(event.target.checked)selected.add(id);else selected.delete(id);});sync();
  }
 });
 document.addEventListener('click',async event=>{
  const button=event.target.closest('[data-booking-bulk],[data-booking-clear],[data-booking-assign-selected]');if(!button||busy||callbacks.isBusy?.())return;
  if(button.hasAttribute('data-booking-clear')){clear();callbacks.notify?.('Seleção limpa.');return;}
  if(button.hasAttribute('data-booking-assign-selected')){const booking=unassigned()[0];if(booking)document.dispatchEvent(new CustomEvent('lotus:admin-booking-open',{detail:{id:Number(booking.id)}}));return;}
  const action=button.dataset.bookingBulk;if(!Object.hasOwn(labels,action))return;
  if(action==='confirm'&&unassigned().length){
   await window.lotusDialog.alert('Selecione o quarto para confirmação da reserva',{title:'Quarto ainda não definido'});
   return;
  }
  const applicable=eligible(action),ids=applicable.map(b=>Number(b.id));
  if(!ids.length||ids.length>100)return;
  const question=action==='delete'?`Excluir definitivamente ${ids.length} reserva(s) cancelada(s)? Elas sairão do histórico e da área do hóspede. Esta ação não pode ser desfeita.`:action==='cancel'?`Cancelar ${ids.length} reserva(s) selecionada(s) e liberar as datas?${applicable.some(b=>b.romance_id)?' As decorações vinculadas também serão canceladas.':''} O histórico será mantido.`:`Confirmar ${ids.length} reserva(s) selecionada(s) com quarto definido?`;
  if(!await window.lotusDialog.confirm(question,{title:action==='delete'?'Excluir reservas?':action==='cancel'?'Cancelar reservas?':'Confirmar reservas?',confirmLabel:action==='delete'?'Sim, excluir':action==='cancel'?'Sim, cancelar':'Sim, confirmar',danger:action!=='confirm'}))return;
  busy=true;activeAction=action;sync();let completed=false;
  try{
   const response=await fetch('/api/bookings/bulk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,ids}),signal:AbortSignal.timeout(20000)});
   const result=await response.json();if(!response.ok)throw Error(result.error||'Não foi possível concluir a ação.');
   completed=true;ids.forEach(id=>selected.delete(id));
   await callbacks.refresh();
   callbacks.notify(`${result.count} reserva(s) ${{confirm:'confirmada(s)',cancel:'cancelada(s)',delete:'excluída(s)'}[action]}.`);
  }catch(error){callbacks.notify(completed?'A ação foi concluída, mas não foi possível atualizar a lista. Clique em Atualizar.':['TimeoutError','AbortError'].includes(error.name)?'A resposta demorou. Atualize a lista para conferir o resultado antes de tentar novamente.':error.message,true);}
  finally{busy=false;activeAction='';sync();}
 });
 window.adminBookingBulk={toolbar,mount,clear,sync,get busy(){return busy;}};
})();
