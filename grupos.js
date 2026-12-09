'use strict';
(() => {
 const $=selector=>document.querySelector(selector),{esc,html:roster,date,states}=window.excursionRoster;
 const form=$('#group-form'),roomState=new Map();let rooms=[],quote=null,draftVersion=0,availabilitySequence=0,availabilityKey='',user=null,sessionSequence=0,mineSequence=0,sending=false,requestId=null;
 const editor=$('#group-room-editor'),editorForm=$('#group-room-editor-form');let editingRoomId=null;
 const money=value=>(Number(value)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const phone=$('#group-phone');
 function formatPhone(){
  const cursor=phone.selectionStart??phone.value.length,digitsBefore=phone.value.slice(0,cursor).replace(/[^0-9]/g,'').length;
  const digits=phone.value.replace(/[^0-9]/g,'').slice(0,11);
  let formatted=digits.length?'('+digits.slice(0,2):'';
  if(digits.length>2){const local=digits.slice(2);formatted+=') '+(local.length>8?local[0]+' '+local.slice(1,5)+'-'+local.slice(5):local.slice(0,4)+(local.length>4?'-'+local.slice(4):''));}
  phone.value=formatted;
  let position=0,count=0;while(position<formatted.length&&count<digitsBefore){if(/[0-9]/.test(formatted[position]))count++;position++;}
  phone.setSelectionRange(position,position);
 }
 phone.addEventListener('input',formatPhone);
 phone.addEventListener('change',formatPhone);
 const tomorrow=new Date(today+'T12:00:00Z');tomorrow.setUTCDate(tomorrow.getUTCDate()+1);
 $('#group-start').value=today;$('#group-start').min=today;$('#group-end').value=tomorrow.toISOString().slice(0,10);$('#group-end').min=tomorrow.toISOString().slice(0,10);
 function message(text,error=false){const box=$('#group-message');box.hidden=!text;box.textContent=text;box.classList.toggle('error',error);}
 async function api(path,body){const response=await fetch('/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(20000)});const data=await response.json();if(!response.ok){const error=Error(data.error||'Não foi possível concluir a solicitação.');error.status=response.status;throw error;}return data;}
 function invalidate(){draftVersion++;quote=null;requestId=null;$('#group-submit').hidden=true;$('#group-quote-summary').hidden=true;}
 function selectedRooms(){return rooms.filter(room=>roomState.get(room.id)?.selected);}
 function count(){const selected=selectedRooms();$('#group-counter').textContent=`${selected.reduce((sum,room)=>sum+roomState.get(room.id).count,0)} pessoas · ${selected.length} quartos`;}
 function peopleHTML(room,state){return Array.from({length:state.count},(_,index)=>{const person=state.people[index]||{name:'',age:null};state.people[index]=person;return `<div class="group-person"><label>Nome completo · pessoa ${index+1}<input data-person-name="${room.id}" data-person-index="${index}" value="${esc(person.name)}" maxlength="120" required autocomplete="off"></label><label>Tipo<select data-person-type="${room.id}" data-person-index="${index}"><option value="adult" ${person.age===null?'selected':''}>Adulto</option><option value="child" ${person.age!==null?'selected':''}>Criança</option></select></label>${person.age!==null?`<label>Idade na entrada<select data-person-age="${room.id}" data-person-index="${index}" required><option value="" disabled ${person.age===''?'selected':''}>Selecione</option>${Array.from({length:18},(_,age)=>`<option value="${age}" ${person.age===age?'selected':''}>${age} anos</option>`).join('')}</select></label>`:''}</div>`;}).join('');}
 function ensurePeople(state){for(let i=0;i<state.count;i++)state.people[i]??={name:'',age:null};}
 function roomComplete(room,state){
  const people=state.people.slice(0,state.count);
  return Number.isInteger(state.count)&&state.count>=1&&state.count<=room.capacity&&people.length===state.count&&people.every(p=>p.name.trim()&&(p.age===null||Number.isInteger(p.age)&&p.age>=0&&p.age<=17))&&people.some(p=>p.age===null);
 }
 function paintRooms(){
  $('#group-rooms').innerHTML=['terreo','superior'].map(floor=>{const rows=rooms.filter(room=>room.floor===floor);return `<div class="group-floor"><h3>${floor==='terreo'?'Térreo':'Piso superior'}</h3>${rows.length?`<div class="group-room-grid">${rows.map(room=>{const state=roomState.get(room.id);if(state.selected)ensurePeople(state);const complete=roomComplete(room,state);return `<article class="group-room ${state.selected?'is-selected':''} ${!room.available?'is-unavailable':''}"><label class="group-room-choice"><input type="checkbox" data-room-select="${room.id}" ${state.selected?'checked':''} ${!room.available&&!state.selected?'disabled':''}>Quarto ${esc(room.name)}</label><p class="group-room-meta"><span>${floor==='terreo'?'Térreo':'Piso superior'} · Até ${room.capacity} pessoas</span><span class="group-room-status ${room.available?'available':'unavailable'}">${room.available?'Disponível':'Indisponível no período'}</span></p>${state.selected?`<div class="group-room-compact"><p class="group-room-party">${state.count} ${state.count===1?'pessoa':'pessoas'}<span class="${complete?'is-complete':'is-pending'}">${complete?'Hóspedes preenchidos':'Dados dos hóspedes pendentes'}</span></p><button type="button" class="group-btn secondary" data-room-edit="${room.id}" aria-haspopup="dialog" aria-controls="group-room-editor">${complete?'Editar hóspedes':'Preencher hóspedes'}</button></div>`:''}</article>`;}).join('')}</div>`:'<p>Nenhum quarto ativo neste andar.</p>'}</div>`;}).join('');count();
 }
 function paintEditor(){
  const room=rooms.find(r=>r.id===editingRoomId);if(!room)return;const state=roomState.get(room.id);ensurePeople(state);
  $('#group-editor-title').textContent=`Quarto ${room.name}`;
  $('#group-editor-meta').textContent=`${room.floor==='terreo'?'Térreo':'Piso superior'} · Até ${room.capacity} pessoas`;
  $('#group-editor-fields').innerHTML=`<label class="group-room-count">Pessoas neste quarto<input type="number" min="1" max="${room.capacity}" value="${state.count}" data-room-count="${room.id}" required autofocus></label><div class="group-people">${peopleHTML(room,state)}</div>`;
  $('#group-editor-error').hidden=true;
 }
 function openRoom(id){
  editingRoomId=id;paintEditor();if(!editor.open){editor.showModal();document.body.classList.add('group-room-editing');}
 }
 $('#group-rooms').addEventListener('click',event=>{const button=event.target.closest('[data-room-edit]');if(button)openRoom(Number(button.dataset.roomEdit));});
 editor.querySelectorAll('[data-room-editor-close]').forEach(button=>button.addEventListener('click',()=>editor.close()));
 editor.addEventListener('close',()=>{document.body.classList.remove('group-room-editing');paintRooms();$(`[data-room-edit="${editingRoomId}"]`)?.focus({preventScroll:true});$('#group-editor-fields').innerHTML='';editingRoomId=null;});
 editorForm.addEventListener('input',event=>{
  const input=event.target;if(input.dataset.personName)roomState.get(editingRoomId).people[Number(input.dataset.personIndex)].name=input.value;
  invalidate();$('#group-editor-error').hidden=true;
 });
 editorForm.addEventListener('change',event=>{
  const input=event.target,state=roomState.get(editingRoomId);invalidate();
  if(input.dataset.roomCount){if(!input.reportValidity())return;state.count=Number(input.value);paintEditor();editor.querySelector('[data-room-count]').focus();}
  if(input.dataset.personType){const index=Number(input.dataset.personIndex);state.people[index].age=input.value==='adult'?null:'';paintEditor();editor.querySelector(`[${input.value==='child'?'data-person-age':'data-person-type'}][data-person-index="${index}"]`)?.focus();}
  if(input.dataset.personAge)state.people[Number(input.dataset.personIndex)].age=input.value===''?'':Number(input.value);
 });
 editorForm.addEventListener('submit',event=>{
  event.preventDefault();if(!editorForm.reportValidity())return;
  const room=rooms.find(r=>r.id===editingRoomId),state=roomState.get(editingRoomId);
  if(!roomComplete(room,state)){$('#group-editor-error').textContent='Preencha os nomes, as idades das crianças e inclua pelo menos um adulto no quarto.';$('#group-editor-error').hidden=false;editor.querySelector('[data-person-type]')?.focus();return;}
  editor.close();
 });
 async function availability(){
  const start=$('#group-start'),end=$('#group-end');if(!start.reportValidity()||!end.reportValidity())return;
  if(end.value<=start.value){message('A saída deve ser depois da entrada.',true);return;}
  const sequence=++availabilitySequence,key=start.value+'|'+end.value;$('#group-availability').disabled=true;
  message('Consultando disponibilidade…');
  try{const data=await api('excursions/rooms?'+new URLSearchParams({start:start.value,end:end.value}));if(sequence!==availabilitySequence||key!==$('#group-start').value+'|'+$('#group-end').value)return;
   rooms=data.rooms||[];for(const room of rooms)if(!roomState.has(room.id))roomState.set(room.id,{selected:false,count:1,people:[]});
   availabilityKey=key;invalidate();paintRooms();message('');
  }catch(error){message(error.message,true);}finally{$('#group-availability').disabled=false;}
 }
 function payload(){return {start:$('#group-start').value,end:$('#group-end').value,name:$('#group-name').value.trim(),guest:$('#group-leader').value.trim(),phone:$('#group-phone').value.trim(),rooms:selectedRooms().map(room=>{const state=roomState.get(room.id);return {room_id:room.id,people:state.people.slice(0,state.count).map(person=>({name:person.name.trim(),age:person.age}))};})};}
 form.addEventListener('input',event=>{
  if(event.target.dataset.personName){const state=roomState.get(Number(event.target.dataset.personName));state.people[Number(event.target.dataset.personIndex)].name=event.target.value;}
  invalidate();
 });
 form.addEventListener('change',event=>{
  const input=event.target;invalidate();
  if(input.dataset.roomSelect){const id=Number(input.dataset.roomSelect);roomState.get(id).selected=input.checked;paintRooms();if(input.checked)openRoom(id);}
  if(input.id==='group-start'&&input.value){const next=new Date(input.value+'T12:00:00Z');next.setUTCDate(next.getUTCDate()+1);$('#group-end').min=next.toISOString().slice(0,10);}
 });
 $('#group-availability').onclick=availability;form.addEventListener('lotus:dates-applied',availability);
 form.onsubmit=async event=>{
  event.preventDefault();if(!form.reportValidity())return;
  const incomplete=selectedRooms().find(room=>!roomComplete(room,roomState.get(room.id)));
  if(incomplete){message('Complete os hóspedes dos quartos selecionados antes de conferir o orçamento.',true);openRoom(incomplete.id);editorForm.reportValidity();return;}
  const data=payload();if(!data.rooms.length){message('Selecione pelo menos um quarto.',true);return;}
  if(data.rooms.length>19){message('Selecione até 19 quartos.',true);return;}
  if(availabilityKey!==data.start+'|'+data.end){message('Atualize a disponibilidade após mudar as datas.',true);return;}
  if(selectedRooms().some(room=>!room.available)){message('Desmarque os quartos sem disponibilidade para este período.',true);return;}
  const version=draftVersion;$('#group-quote').disabled=true;message('Conferindo o orçamento…');
  try{const result=await api('excursions/quote',data);if(version!==draftVersion)return;
   quote={data,total:result.total,version};requestId=crypto.randomUUID();
   const people=result.rooms.reduce((sum,room)=>sum+room.guests,0);
   $('#group-quote-summary').innerHTML=`<dl class="group-quote-metrics"><div><dt>Noites</dt><dd>${result.nights}</dd></div><div><dt>Hóspedes</dt><dd>${people}</dd></div><div><dt>Quartos</dt><dd>${result.rooms.length}</dd></div></dl><div class="group-quote-total"><p>Total da solicitação</p><strong class="group-quote-price">${esc(money(result.total))}</strong></div><p>Confira os nomes e a distribuição antes de enviar.</p>`;
   $('#group-quote-summary').hidden=false;$('#group-submit').hidden=false;message('Orçamento conferido. Envie para a pousada analisar.');
  }catch(error){message(error.message,true);}finally{$('#group-quote').disabled=false;}
 };
 $('#group-submit').onclick=async()=>{
  if(sending||!quote||quote.version!==draftVersion)return;
  if(!user){openLogin();return;}
  const controls=[...form.elements].map(element=>[element,element.disabled]);controls.forEach(([element])=>element.disabled=true);sending=true;message('Enviando solicitação do grupo…');
  try{const result=await api('excursions',{...quote.data,expected_total:quote.total,request_id:requestId});
   const receipt=document.createElement('section');receipt.className='group-box';receipt.innerHTML=`<h2>Solicitação do grupo recebida</h2><p><strong translate="no">${esc(result.name)}</strong> · ${result.guest_count} pessoas · ${result.room_count} quartos</p><p>Aguarde a confirmação da pousada. Consulte a distribuição e o andamento em Meus grupos e excursões.</p><a class="group-btn secondary" href="/grupos">Organizar outro grupo</a>`;form.before(receipt);form.hidden=true;await loadMine();receipt.scrollIntoView({behavior:'smooth',block:'center'});
  }catch(error){message(error.message,true);if(error.status===401){user=null;openLogin();}}finally{sending=false;controls.forEach(([element,disabled])=>element.disabled=disabled);}
 };
 async function loadMine(){
  const sequence=++mineSequence;
  if(!user){$('#group-mine').hidden=true;$('#group-mine-list').innerHTML='';return;}
  try{const data=await api('excursions/mine');if(sequence!==mineSequence||!user)return;
   $('#group-mine').hidden=false;$('#group-mine-list').innerHTML=data.groups.length?data.groups.map(group=>`<details class="group-mine-card"><summary><span translate="no">${esc(group.name)}</span> · ${esc(states[group.status]||group.status)}</summary><p>${date(group.start)} a ${date(group.end)} · ${group.guest_count} pessoas · ${group.room_count} quartos</p>${roster(group)}${group.status==='confirmada'?`<button type="button" class="group-btn" data-group-print="${esc(group.id)}">Gerar lista de check-in</button>`:'<p class="group-print-status">A lista para check-in será liberada após a confirmação do grupo.</p>'}</details>`).join(''):'<p>Você ainda não enviou uma solicitação de grupo.</p>';
  }catch(error){if(sequence!==mineSequence)return;$('#group-mine').hidden=false;$('#group-mine-list').textContent=error.message;}
 }
 $('#group-refresh-mine').onclick=loadMine;
 $('#group-mine').onclick=async event=>{const button=event.target.closest('[data-group-print]');if(!button)return;try{await window.excursionRoster.print('/api/excursions/'+button.dataset.groupPrint+'/manifest');}catch(error){message(error.message,true);}};
 async function refreshSession(){
  const sequence=++sessionSequence;
  try{const response=await fetch('/api/guest/session',{cache:'no-store'});if(!response.ok)throw Error('Não foi possível verificar sua conta.');const data=await response.json();if(sequence!==sessionSequence)return;user=data.user||null;
   $('#group-login').disabled=data.google_enabled===false;$('#group-login-form').hidden=Boolean(user);$('#group-refresh-session').hidden=Boolean(user);$('#group-account').hidden=!user;
   $('#group-organizer-name').hidden=!user;$('#group-organizer-name').textContent=user?.name||'';
   $('#group-session-status').textContent=user?'Conta conectada. Você pode enviar a solicitação.':'Entre com Google para enviar e acompanhar seu grupo. O acesso abre em outra aba.';
   if(user&&$('#group-login-dialog').open){$('#group-login-dialog').close();$('#group-submit').focus();}
   if(user&&!$('#group-leader').value)$('#group-leader').value=user.name||'';await loadMine();
  }catch(error){if(sequence!==sessionSequence)return;user=null;$('#group-login-form').hidden=true;$('#group-refresh-session').hidden=false;$('#group-account').hidden=true;$('#group-organizer-name').hidden=true;$('#group-organizer-name').textContent='';$('#group-session-status').textContent=error.message;await loadMine();}
 }
 function openLogin(){const dialog=$('#group-login-dialog');if(!dialog.open)dialog.showModal();refreshSession();}
 $('[data-group-login-close]').onclick=()=>$('#group-login-dialog').close();
 $('#group-login-form').addEventListener('submit',()=>{try{sessionStorage.setItem('lotus-booking-login',String(Date.now()));}catch{}});
 try{const channel=new BroadcastChannel('lotus-booking-login');channel.onmessage=event=>{if(event.data==='complete')refreshSession();};}catch{}
 window.addEventListener('storage',event=>{if(event.key==='lotus-booking-login-complete')refreshSession();});
 $('#group-refresh-session').onclick=refreshSession;window.addEventListener('focus',()=>{if(!sending)refreshSession();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!sending)refreshSession();});
 refreshSession();availability();
})();
