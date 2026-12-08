'use strict';
const $ = s => document.querySelector(s);
const types = {solteiro:'Single',casal:'Duplo',casal_mais_um:'Triplo',quadruplo:'Quádruplo',familia:'Família'};
const floors={terreo:'Térreo',superior:'Piso superior',nao_informado:'Andar a definir'};
const bookingCategoryNames={duplo:'Standard',triplo:'Superior','triplo-standard':'Triplo Standard','triplo-superior':'Triplo Superior',familia:'Família','familia-superior':'Família Superior'};
const money = n => (n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const dateLabel = s => s.split('-').reverse().join('/');
let romanceOnly=false;
let state={rooms:[],packages:[],bookings:[]}, tab=location.hash==='#avaliacoes'?'reviews':location.hash==='#praias-passeios'?'site':'overview', edit=null;
const labels={excursions:["Grupos e excursões","Todos juntos, tudo organizado.","Confira os hóspedes por quarto, confirme o grupo e gere a lista de check-in."],reports:["Relatórios e recebimentos","Acompanhe os resultados da pousada.","Filtre as reservas por entrada e os recebimentos pela data em que o dinheiro entrou."],rates:['Diárias e temporadas','Valores para cada estadia.','Defina preços por acomodação e período.'],setup:['Configuração e pendências','Seu site pronto para receber.','Complete informações e acompanhe as integrações externas.'],reviews:['Avaliações','A voz de quem já se hospedou.','Gerencie os relatos, os destaques e as notas de cada plataforma.'],experiences:['Praias e passeios','Edite as fotos das praias e passeios.','Escolha uma praia ou cachoeira para trocar as imagens, ou edite a capa do guia e os passeios.'],site:['Editar site','Seu site, do seu jeito.','Atualize fotos, vídeos, textos e seções sem editar código.'],policies:['Políticas da pousada','Informações para receber bem.','Atualize as regras exibidas na página de quartos.'],showcases:['Conteúdo dos quartos','Acomodações, do seu jeito.','Edite fotos, títulos, descrições e comodidades que aparecem no site.'],overview:['Visão geral','Um novo dia no paraíso.','Tudo o que você precisa para receber bem.'],rooms:['Quartos','Acomodações, do seu jeito.','Edite fotos, descrições e comodidades e gerencie as unidades da pousada em um só lugar.'],calendar:['Calendário de reservas','Agenda de reservas.','Consulte o período, acompanhe os hóspedes e confira os andares de cada unidade.'],bookings:['Reservas','Seus próximos hóspedes.','Confirme solicitações, registre reservas e gerencie cancelamentos.'],packages:['Pacotes','Motivos para ficar mais.','Crie experiências para o Réveillon, Carnaval, Natal e outras datas.']};
async function api(path,body,method='POST'){const r=await fetch('/api/'+path,{method:body?method:'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await r.json();if(!r.ok){if(r.status===401&&path!=='login'){showLogin();}throw Error(data.error||'Não foi possível concluir.');}return data;}
function notify(text,error=false){$('#message').textContent=text;$('#message').className=error?'error':'success';}
function showLogin(){window.lotusPanelRole=null;window.lotusDialog.close();document.querySelectorAll('#booking-cancel-dialog,#booking-details-dialog,#assignment-dialog,#rate-dialog,#excursion-details-dialog').forEach(dialog=>{dialog.close();dialog.replaceChildren();});window.adminBookingBulk.clear();window.adminCalendar.clear();$('#app').hidden=true;$('#login').hidden=false;document.dispatchEvent(new CustomEvent('lotus:admin-session',{detail:{authenticated:false}}));}
const employeeTabs=new Set(['overview','bookings','calendar','rates','packages']);
async function load(){state=await api('admin');window.lotusPanelRole=state.role||'admin';$('#app').dataset.panelRole=window.lotusPanelRole;
 document.querySelectorAll('[data-tab]').forEach(button=>button.hidden=window.lotusPanelRole==='employee'&&!employeeTabs.has(button.dataset.tab));
 $('#account').textContent=window.lotusPanelRole==='employee'?'Alterar minha senha':'E-mail e senha';$('#app').hidden=false;$('#login').hidden=true;render();document.dispatchEvent(new CustomEvent('lotus:admin-session',{detail:{authenticated:true,role:window.lotusPanelRole}}));}

const badge = status => `<span class="badge ${esc(status)}">${esc(status)}</span>`;
function empty(text){return `<div class="empty">${text}</div>`;}
// Keep physical bookings for stock/calendar; present each excursion as one request.
function bookingEntries(bookings){
 const entries=[],groups=new Map();
 for(const b of bookings){
  if(!b.excursion_id){entries.push(b);continue;}
  if(groups.has(b.excursion_id))continue;
  const members=state.bookings.filter(row=>row.excursion_id===b.excursion_id),active=members.filter(row=>row.status!=='cancelada'),included=active.length?active:members;
  const entry={...b,_group:members,status:active.length?(active.every(row=>row.status==='confirmada')?'confirmada':'pendente'):'cancelada',
   total:included.reduce((sum,row)=>sum+Number(row.total||0),0),total_guests:included.reduce((sum,row)=>sum+Number(row.total_guests??row.guests??0),0),
   start:members.map(row=>row.start).sort()[0],end:members.map(row=>row.end).sort().at(-1),
   created:members.map(row=>row.created).filter(Boolean).sort().at(-1),room_name:`${included.length} quartos`,room_floor:'',room_assigned:active.every(row=>row.room_assigned!==false)};
  groups.set(b.excursion_id,entry);entries.push(entry);
 }
 return entries;
}
function excursionBookingRow(b,selectable){
 const ids=b._group.map(row=>row.id),active=b._group.filter(row=>row.status!=='cancelada');
 return `<tr data-excursion-row="${esc(b.excursion_id)}">${selectable?`<td class="booking-selection"><input type="checkbox" data-booking-select data-booking-ids="${ids.join(',')}" value="${b.id}" aria-label="Selecionar todos os quartos do grupo de ${esc(b.guest)}"></td>`:''}<td data-label="Hóspede / contato"><strong>${esc(b.guest)}</strong><br><small>Pedido de grupo / excursão</small><br><small>${esc(b.phone)} · ${b.total_guests} hóspede(s)</small></td><td data-label="Quarto"><strong>${active.length||b._group.length} quartos</strong><br><small>Veja a distribuição no pedido</small></td><td data-label="Estadia">${dateLabel(b.start)} → ${dateLabel(b.end)}</td><td data-label="Total">${money(b.total)}<br><small>Total do grupo</small></td><td data-label="Status">${badge(b.status)}${active.some(row=>row.status==='confirmada')&&b.status==='pendente'?'<br><small>Confirmação parcial</small>':''}</td><td class="booking-actions-cell" data-label="Ações">${window.lotusPanelRole==='employee'?'<small>Grupo sob gestão do administrador</small>':''}<div class="booking-row-actions"><button type="button" class="btn secondary" data-excursion-open="${esc(b.excursion_id)}">Ver pedido · ${b._group.length} quartos</button>${b.status==='pendente'?`<button type="button" class="btn" data-excursion-action="confirm" data-excursion-id="${esc(b.excursion_id)}">Confirmar grupo</button>`:''}${b.status!=='cancelada'?`<button type="button" class="btn danger" data-excursion-action="cancel" data-excursion-id="${esc(b.excursion_id)}">Cancelar grupo</button>`:''}</div></td></tr>`;
}
function bookingActions(b,details=false){
 return `<div class="booking-row-actions">${details?'':`<button type="button" class="btn secondary" data-booking-details="${b.id}">Ver reserva</button>`}${b.romance_id?`<button type="button" class="btn secondary" data-open-romance data-romance-order="${esc(b.romance_id)}">Ver decoração</button>`:''}${['pendente','confirmada'].includes(b.status)?`<button type="button" class="btn secondary" data-assign="${b.id}">${b.room_assigned===false?'Definir quarto':'Alterar quarto'}</button>`:''}${b.status==='pendente'&&b.room_assigned!==false?`<button type="button" class="btn" data-confirm="${b.id}">Confirmar</button>`:''}${b.status!=='cancelada'?`<button type="button" class="btn danger" data-cancel="${b.id}">Cancelar</button>`:''}</div>${b.status==='pendente'&&b.room_assigned===false?'<p class="booking-assignment-hint">Defina o quarto para confirmar.</p>':''}`;
}
function bookingTable(bookings,selectable=false){
 if(!bookings.length)return empty('Nenhuma reserva por aqui. As novas solicitações aparecerão nesta lista.');
 return `<div class="table-wrap"><table class="booking-table"><thead><tr>${selectable?'<th class="booking-selection"><input type="checkbox" data-booking-select-all aria-label="Selecionar todas as reservas deste painel"></th>':''}<th>Hóspede / contato</th><th class="booking-room">Quarto</th><th class="booking-stay">Estadia</th><th class="booking-total">Total</th><th class="booking-status">Status</th><th class="booking-actions-cell">Ações</th></tr></thead><tbody>${bookingEntries(bookings).map(b=>b._group?excursionBookingRow(b,selectable):`<tr data-booking-row="${b.id}">${selectable?`<td class="booking-selection"><input type="checkbox" data-booking-select value="${b.id}" aria-label="Selecionar reserva de ${esc(b.guest)}"></td>`:''}<td class="booking-guest" data-label="Hóspede / contato"><strong>${esc(b.guest)}</strong><br><small>Reserva #${b.id}</small>${b.romance_id?'<br><small>Decoração personalizada</small>':''}${b.excursion_id?'<br><small>Grupo / excursão</small>':''}${b.status==='pendente'&&b.created&&Date.now()-Date.parse(b.created)>86400000?'<br><span class="pending-age">Pendente há mais de 24h</span>':''}<br><small>${esc(b.phone)} · ${b.total_guests??b.guests} hóspede(s)</small></td><td data-label="Quarto">${b.room_assigned===false?'A definir pela pousada':esc(b.room_name)}<br><small>${esc(floors[b.room_floor]||'Andar não registrado')}</small></td><td data-label="Estadia">${dateLabel(b.start)} → ${dateLabel(b.end)}</td><td data-label="Total">${money(b.total)}${b.romance_id?`<br><small>Hospedagem: ${money(b.romance_stay_total)}<br>Adicionais: ${money(b.romance_decoration_total)}</small>`:''}</td><td data-label="Status">${badge(b.status)}${b.romance_id?`<br><small>${esc(romanceStatus(b.romance_operational))}</small>`:''}</td><td class="booking-actions-cell" data-label="Ações">${bookingActions(b)}</td></tr>`).join('')}</tbody></table></div>`;
}
function romanceStatus(status){return ({aguardando_confirmacao:'Decoração aguardando confirmação',confirmado:'Decoração confirmada',em_preparacao:'Em preparação',preparado:'Preparado',concluido:'Concluído',cancelado:'Cancelado'})[status]||status||'Não informado';}
function openBookingDetails(id){
 const b=state.bookings.find(item=>item.id===id);if(!b){notify('Esta reserva não está mais disponível. Atualize a lista.',true);return;}
 let dialog=$('#booking-details-dialog');
 if(!dialog){
  dialog=document.createElement('dialog');dialog.id='booking-details-dialog';dialog.className='booking-details-dialog';dialog.setAttribute('aria-labelledby','booking-details-title');document.body.append(dialog);
  dialog.addEventListener('click',event=>{
   const button=event.target.closest('button');if(!button)return;
   if(button.hasAttribute('data-booking-close'))dialog.close();
   else if(button.hasAttribute('data-open-romance'))dialog.close();
   else bookingAction(button);
  });
  dialog.addEventListener('close',()=>{
   if(dialog.open)return;dialog.replaceChildren();
   if(!document.querySelector('dialog[open]'))(document.querySelector(`[data-calendar-booking="${dialog.dataset.bookingId}"]`)||document.querySelector(`[data-booking-details="${dialog.dataset.bookingId}"]`))?.focus();
  });
 }
 const field=(title,value)=>`<div><dt>${title}</dt><dd>${value}</dd></div>`;
 const children=Array.isArray(b.children_ages)?b.children_ages:[],phone=String(b.phone||'').replace(/\D/g,''),nights=Math.round((Date.parse(b.end)-Date.parse(b.start))/86400000);
 dialog.dataset.bookingId=String(id);
 dialog.innerHTML=`<div class="booking-detail-heading"><div class="panel-head"><h2 id="booking-details-title">Reserva #${id}</h2><button type="button" class="close" data-booking-close aria-label="Fechar detalhes da reserva">×</button></div><h3 class="booking-detail-guest">${esc(b.guest)}</h3></div><div class="booking-detail-scroll"><dl class="booking-detail-grid">${field('Situação',badge(b.status))}${field('Quarto',b.room_assigned===false?'A definir pela pousada':esc(b.room_name))}${field('Andar',esc(floors[b.room_floor]||'Não informado'))}${b.requested_category?field('Categoria solicitada',esc(bookingCategoryNames[b.requested_category]||b.requested_category)):''}${field('Entrada',dateLabel(b.start))}${field('Saída',dateLabel(b.end))}${Number.isFinite(nights)?field('Noites',nights):''}${field('Hóspedes',esc(b.total_guests??b.guests))}${b.party_adults!=null?field('Adultos',esc(b.party_adults))+field('Crianças',children.length)+field('Idades das crianças',children.length?children.map(age=>esc(age)+' ano(s)').join(', '):'Sem crianças'):''}${b.paying_guests!=null?field('Pagantes',esc(b.paying_guests)):''}${field('Telefone / WhatsApp',phone?`<a href="tel:${phone.startsWith('55')&&phone.length>=12?'+':''}${phone}">${esc(b.phone)}</a>`:'Não informado')}${b.created?field('Solicitação recebida',esc(new Date(b.created).toLocaleString('pt-BR',{timeZone:'America/Bahia'}))):''}${b.group_room_count>1?field('Quarto no grupo',`${b.group_room_index} de ${b.group_room_count}`):''}${b.excursion_id?field('Grupo / excursão',esc(b.excursion_id)):''}${b.package_id?field('Pacote',esc(state.packages.find(p=>p.id===b.package_id)?.name||'#'+b.package_id)):''}${b.romance_id?field('Hospedagem',money(b.romance_stay_total))+field('Decoração e adicionais',money(b.romance_decoration_total))+field('Preparação da decoração',esc(romanceStatus(b.romance_operational))):''}${field('Total da reserva',`<strong>${money(b.total)}</strong>`)}</dl></div>${b.status==='pendente'&&b.end<=today()?'<p class="hint">O período terminou, mas esta solicitação permaneceu pendente.</p>':''}<p class="booking-detail-error" role="alert"></p><div class="booking-detail-actions">${bookingActions(b,true)}</div>`;
 if(!dialog.open)dialog.showModal();
}
function confirmBookingCancellation(id){
 const b=state.bookings.find(item=>item.id===id),kind=b?.status==='bloqueio'?'bloqueio':'reserva';
 return window.lotusDialog.confirm('Ao confirmar, as datas serão liberadas e o registro ficará no histórico como cancelado.',{id:'booking-cancel-dialog',title:`Cancelar ${kind}?`,reference:`Reserva #${id}${b?' · '+b.guest:''}`,confirmLabel:`Sim, cancelar ${kind}`,danger:true});
}
let bookingBusy=false;
async function bookingAction(button){
 if(bookingBusy||window.adminBookingBulk.busy||window.excursionAdmin?.busy)return;
 if(button.dataset.bookingDetails)return openBookingDetails(Number(button.dataset.bookingDetails));
 if(button.dataset.assign){const details=$('#booking-details-dialog'),reopen=Boolean(details?.open);if(reopen)details.close();return openAssignment(Number(button.dataset.assign),reopen);}
 if(!button.dataset.confirm&&!button.dataset.cancel)return;
 const id=Number(button.dataset.confirm||button.dataset.cancel),status=button.dataset.confirm?'confirmada':'cancelada',details=$('#booking-details-dialog');
 bookingBusy=true;window.adminBookingBulk.sync?.();button.disabled=true;
 if(details?.open)details.querySelectorAll('button').forEach(item=>item.disabled=true);
 try{
  if(status==='cancelada'&&!await confirmBookingCancellation(id))return;
  await api('bookings/'+id,{status},'PUT');await load();
  if(details?.open)openBookingDetails(id);
  notify('Reserva atualizada.');
 }catch(error){notify(error.message,true);if(details?.open)details.querySelector('[role="alert"]').textContent=error.message;}
 finally{bookingBusy=false;button.disabled=false;if(details?.open)details.querySelectorAll('button').forEach(item=>item.disabled=false);window.adminBookingBulk.sync?.();if(status==='cancelada'&&button.isConnected)button.focus();}
}
const bookingRoomOrder=new Intl.Collator('pt-BR',{numeric:true,sensitivity:'base'});
function compareBookingRooms(a,b){
 if((a.room_assigned===false)!==(b.room_assigned===false))return a.room_assigned===false?1:-1;
 const left=Number(String(a.room_name??'').match(/\d+/)?.[0]??Infinity),right=Number(String(b.room_name??'').match(/\d+/)?.[0]??Infinity);
 if(left!==right)return left<right?-1:1;
 return bookingRoomOrder.compare(String(a.room_name??''),String(b.room_name??''))||String(a.start).localeCompare(String(b.start))||a.id-b.id;
}
function bookingHistory(){
 const blocks=state.bookings.filter(b=>b.status==='bloqueio');
 const groups=[['pendente','Reservas pendentes','Nenhuma reserva pendente.'],['confirmada','Reservas confirmadas','Nenhuma reserva confirmada.'],['cancelada','Reservas canceladas','Nenhuma reserva cancelada.']];
 return `<div class="booking-history-head"><h2>Histórico de reservas</h2><button type="button" class="btn secondary" data-open-romance>Decoração personalizada</button><label><input type="checkbox" data-romance-only ${romanceOnly?'checked':''}> Somente com decoração</label><button class="btn secondary" id="refresh">Atualizar</button></div>${window.adminBookingBulk.toolbar()}`+groups.map(([status,title,emptyText])=>{
  const bookings=bookingEntries(state.bookings).filter(b=>b.status===status&&(!romanceOnly||b.romance_id));
  if(status==='confirmada')bookings.sort(compareBookingRooms);
  const holds=status==='confirmada'&&blocks.length?`<details class="booking-blocks"><summary>Bloqueios de disponibilidade (${blocks.length})</summary>${bookingTable(blocks)}</details>`:'';
  return `<section class="panel booking-status-panel" data-booking-status="${status}" aria-labelledby="booking-${status}-title"><div class="panel-head"><h2 id="booking-${status}-title">${title}</h2><span class="booking-status-count ${status}" aria-label="${bookings.length} reserva(s)">${bookings.length}</span></div>${bookings.length?bookingTable(bookings,true):empty(emptyText)}${holds}</section>`;
 }).join('');
}
function render(){if(window.lotusPanelRole==='employee'&&!employeeTabs.has(tab))tab='overview';if(tab==='showcases')tab='rooms';const l=labels[tab];$('#breadcrumb').textContent=l[0];$('#page-title').textContent=l[1];$('#page-description').textContent=l[2];document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));$('#primary').textContent=tab==='rooms'?'+ Cadastrar quarto':tab==='packages'?'+ Criar pacote':tab==='calendar'?'+ Bloquear período':'+ Nova reserva';let html='';
$('#primary').hidden=tab==='excursions'||tab==='reports'||tab==='rates'||tab==='setup'||tab==='showcases'||tab==='policies'||tab==='site'||tab==='experiences'||tab==='reviews';
if(tab==='excursions'){window.excursionAdmin.render($('#content'));return;}
if(tab==='reports'){window.adminReports.render($('#content'));return;}
if(tab==='rates'){window.rateEditor.render($('#content'));return;}
if(tab==='setup'){window.setupPanel.render($('#content'));return;}
if(tab==='reviews'){window.siteEditor.render($('#content'),'reviews');return;}
if(tab==='site'){window.siteEditor.render($('#content'),location.hash==='#praias-passeios'?'beaches':undefined);return;}
if(tab==='policies'){window.policyEditor.render($('#content'));return;}
if(tab==='overview'){const arrivals=state.bookings.filter(b=>b.status==='confirmada'&&b.start===today()),departures=state.bookings.filter(b=>b.status==='confirmada'&&b.end===today()),oldPending=bookingEntries(state.bookings).filter(b=>b.status==='pendente'&&b.created&&Date.now()-Date.parse(b.created)>86400000);const active=state.rooms.filter(r=>r.active);const occupied=active.filter(r=>state.bookings.some(b=>b.room_id===r.id&&b.status!=='cancelada'&&b.start<=today()&&b.end>today())).length;html=`<div class="stats"><div class="stat"><span>Quartos cadastrados</span><strong>${state.rooms.length}</strong><small>${active.length} disponíveis para venda</small></div><div class="stat"><span>Ocupação hoje</span><strong>${active.length?Math.round(100*occupied/active.length):0}%</strong><small>${occupied} quarto(s) reservado(s) ou bloqueado(s)</small></div><div class="stat"><span>Aguardando confirmação</span><strong>${bookingEntries(state.bookings).filter(b=>b.status==='pendente').length}</strong><small>As datas já estão bloqueadas</small></div><div class="stat"><span>Pacotes ativos</span><strong>${state.packages.filter(p=>p.active&&p.end>today()).length}</strong><small>Experiências para os hóspedes</small></div></div>${oldPending.length?`<div class="notice"><strong>${oldPending.length} solicitação(ões) pendente(s) há mais de 24 horas.</strong> Confira com os hóspedes: as datas continuam bloqueadas até confirmar ou cancelar.</div>`:''}<div class="setup-grid"><div class="panel"><h2>Entradas de hoje</h2>${arrivals.length?bookingTable(arrivals):empty('Nenhuma entrada confirmada hoje.')}</div><div class="panel"><h2>Saídas de hoje</h2>${departures.length?bookingTable(departures):empty('Nenhuma saída confirmada hoje.')}</div></div>${!state.rooms.length?'<div class="notice">Comece cadastrando os quartos da pousada na aba <strong>Quartos</strong>. Cada cadastro representa um quarto físico; o total é atualizado automaticamente.</div>':''}<div class="panel"><div class="panel-head"><h2>Reservas para acompanhar</h2><button class="btn secondary" data-go="bookings">Ver todas →</button></div>${bookingTable(bookingEntries(state.bookings).filter(b=>b.status==='pendente'||b.end>=today()).sort((a,b)=>(Date.parse(b.created)||0)-(Date.parse(a.created)||0)||Number(b.id)-Number(a.id)).slice(0,8))}</div>`;}
if(tab==='rooms'){
 const contentHeight=$('[data-unified-room-content]')?.getBoundingClientRect().height||0;
 const units=state.rooms.length?`<div class="cards">${state.rooms.map(r=>`<article class="card"><img class="showcase-admin-preview" src="${esc((state.showcases||[]).find(s=>s.slug===(r.presentation_slug||r.showcase_slug))?.photos?.[0]?.url||'img%20Pousada/'+(r.type==='casal_mais_um'?'quartotriplo.jpg':'quartocasal.jpg'))}" alt="Quarto ${esc(r.name)}"><div class="card-body"><h3>${esc(r.name)}</h3><p class="sub">Até ${r.capacity} hóspede(s) · ${esc(types[r.type])} · ${esc(floors[r.floor]||floors.nao_informado)}</p>${r.family_enabled?'<p>Apto para configuração família</p>':''}<p>No site: ${esc((state.showcases||[]).find(s=>s.slug===(r.presentation_slug||r.showcase_slug))?.title||'Apresentação padrão do tipo')}</p><p><button type="button" class="btn secondary" data-go="rates">Definir diárias e temporadas</button></p><div class="card-footer">${badge(r.active?'ativo':'inativo')}<div class="room-actions"><button type="button" class="btn secondary" data-edit-room="${r.id}">Editar quarto</button><button type="button" class="btn secondary" data-room-toggle="${r.id}">${r.active?'Desativar quarto':'Ativar quarto'}</button></div>${r.active?'':'<p class="hint room-inactive-note">Indisponível para novas reservas até ser reativado.</p>'}</div></div></article>`).join('')}</div>`:empty('Sua pousada começa aqui. Cadastre um quarto para definir tipo, capacidade e diária.');

 $('#content').innerHTML=`<div class="panel unified-room-tools"><p class="sub">Fotos e descrições por categoria; disponibilidade e manutenção por unidade. <strong>${state.rooms.length} unidade(s) cadastrada(s), ${state.rooms.filter(r=>r.active).length} ativa(s).</strong></p><div class="unified-room-shortcuts"><button type="button" class="btn secondary" data-room-section="admin-room-content">Fotos e descrições</button><button type="button" class="btn secondary" data-room-section="admin-room-units">Unidades e disponibilidade</button><button type="button" class="btn secondary" data-go="rates">Diárias e temporadas</button></div></div><section id="admin-room-content" class="unified-room-section"><h2 tabindex="-1">Fotos e descrições</h2><div data-unified-room-content></div></section><section id="admin-room-units" class="unified-room-section"><h2 tabindex="-1">Unidades e disponibilidade</h2><p class="sub">Cada número representa um quarto físico. Cadastre, edite ou desative unidades em manutenção; as reservas existentes são preservadas.</p>${units}</section>`;
 const contentRoot=$('[data-unified-room-content]');if(contentHeight)contentRoot.style.minHeight=contentHeight+'px';
 window.showcaseEditor.render(contentRoot,{onSaved:load});return;
}
if(tab==='packages')html=`<div class="notice">O valor é o total do pacote por quarto. Defina a quantidade de <strong>noites</strong>: 5 dias com saída no quinto dia equivalem a 4 noites. O hóspede precisa selecionar exatamente as noites do pacote dentro do período.</div>`+(state.packages.length?`<div class="cards">${state.packages.map(p=>`<article class="card"><div class="card-body"><div class="package-mark">Uma estadia especial</div><h2 style="margin-top:15px">${esc(p.name)}</h2><p class="sub">${dateLabel(p.start)} a ${dateLabel(p.end)}<br>${p.nights} noites · ${p.nights+1} dias · ${esc(types[p.type])}</p><div class="price">${money(p.price)} <small>/ pacote por quarto</small></div><div class="card-footer">${badge(p.active?'ativo':'inativo')}<div class="package-actions"><button type="button" class="btn secondary" data-edit-package="${p.id}">Editar pacote</button><button type="button" class="btn secondary" data-package-toggle="${p.id}">${p.active?'Desativar pacote':'Ativar pacote'}</button><button type="button" class="btn danger" data-owner-only data-package-delete="${p.id}">Excluir pacote</button></div></div></div></article>`).join('')}</div>`:empty('Ainda não há pacotes. Crie o primeiro para uma data especial.'));
if(tab==='bookings')html=bookingHistory();
if(tab==='calendar'){window.adminCalendar.render($('#content'),state,{today:today(),refresh:load,details:openBookingDetails});return;}$('#content').innerHTML=html;if(tab==='bookings')window.adminBookingBulk.mount(state.bookings.filter(b=>b.status!=='bloqueio'&&(!romanceOnly||b.romance_id)),{refresh:load,notify,isBusy:()=>bookingBusy||Boolean(window.excursionAdmin?.busy)});
}
const field=(name,label,type='text',value='',extra='')=>`<div><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${extra} required></div>`;
const select=(name,label,options)=>`<div><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}">${options}</select></div>`;
function openEditor(kind,id=null){const r=kind==='rooms'?state.rooms.find(r=>r.id===id):state.packages.find(p=>p.id===id);edit={kind,id};$('#editor-error').textContent='';$('#editor-title').textContent=kind==='rooms'?(id?'Editar quarto':'Cadastrar quarto'):kind==='packages'?(id?'Editar pacote':'Criar pacote'):kind==='block'?'Bloquear período':'Nova reserva';let fields='';if(kind==='rooms'||kind==='packages'){fields=field('name',kind==='rooms'?'Nome / número do quarto':'Nome do pacote','text',r?.name||'','maxlength="120"')+select('type','Tipo de acomodação',Object.entries(types).map(([v,l])=>`<option value="${v}" ${(r?.type||(kind==='rooms'?'casal':'solteiro'))===v?'selected':''}>${l}</option>`).join(''));if(kind==='rooms')fields+=select('floor','Andar',Object.entries(floors).map(([value,label])=>`<option value="${value}" ${(r?.floor||'nao_informado')===value?'selected':''}>${label}</option>`).join(''))+select('family_enabled','Esta unidade permite configuração família?',`<option value="false" ${!r?.family_enabled?'selected':''}>Não</option><option value="true" ${r?.family_enabled?'selected':''}>Sim · uma das duas unidades de família</option>`)+field('capacity','Capacidade máxima da configuração atual','number',r?.capacity||2,'min="1" max="20"')+select('showcase_slug','Fotos e descrição no catálogo','<option value="">Padrão do tipo de acomodação</option>'+(state.showcases||[]).map(s=>`<option value="${esc(s.slug)}" ${r?.showcase_slug===s.slug?'selected':''}>${esc(s.title)}</option>`).join(''));else fields+=field('start','Início do período','date',r?.start||today())+field('end','Fim do período (saída máxima)','date',r?.end||'')+field('nights','Quantidade de noites','number',r?.nights||4,'min="1" max="730"');fields+=field('price',kind==='rooms'?'Diária legada (R$) · preços do site em Diárias e temporadas':'Preço total do pacote (R$)','number',r?r.price/100:'','min="0.01" step="0.01" max="1000000"')+select('active','Disponível para venda',`<option value="1" ${r?.active!==0?'selected':''}>Sim</option><option value="0" ${r?.active===0?'selected':''}>Não</option>`);}else{if(!state.rooms.some(r=>r.active)){notify('Cadastre um quarto ativo antes de registrar reservas.',true);return;}fields=select('room_id','Quarto físico',state.rooms.filter(r=>r.active).map(r=>`<option value="${r.id}">${esc(r.name)} · ${esc(types[r.type])}</option>`).join(''))+field('guest',kind==='block'?'Motivo do bloqueio':'Nome do hóspede','text','','maxlength="120"')+field('phone','Telefone de contato','tel','','maxlength="40"')+field('guests','Hóspedes','number',1,'min="1" max="20"')+field('start','Entrada','date',today(),`min="${today()}"`)+field('end','Saída','date','',`min="${today()}"`);if(kind!=='block')fields+=select('status','Status','<option value="pendente">Pendente</option><option value="confirmada">Confirmada</option>')+select('package_id','Tarifa','<option value="">Diária padrão</option>'+state.packages.filter(p=>p.active).map(p=>`<option value="${p.id}">${esc(p.name)} · ${p.nights} noites</option>`).join(''));}$('#editor-fields').innerHTML=fields;$('#editor').showModal();}
$('#login-form').onsubmit=async e=>{e.preventDefault();try{await api('login',{email:$('#email').value,password:$('#password').value});$('#password').value='';await load();}catch(e){$('#login-error').textContent=e.message;}};
$('#logout').onclick=async()=>{try{await api('logout',{});window.siteEditor?.clear();showLogin();}catch(e){notify(e.message,true);}};
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;if(tab==='rooms')window.scrollTo({top:0,behavior:'instant'});if(tab==='reviews')history.replaceState(null,'','#avaliacoes');else if(['#praias-passeios','#avaliacoes'].includes(location.hash))history.replaceState(null,'',location.pathname+location.search);$('#message').textContent='';render();});
$('#primary').onclick=()=>openEditor(tab==='rooms'?'rooms':tab==='packages'?'packages':tab==='calendar'?'block':'bookings');
$('#close-editor').onclick=$('#cancel-editor').onclick=()=>$('#editor').close();
$('#editor-fields').addEventListener('change', e => {
    if (e.target.name === 'type' && edit?.kind === 'rooms') {
        $('#f-capacity').value = {solteiro:1, casal:2, casal_mais_um:3, quadruplo:4, familia:5}[e.target.value];
    }
});
$('#editor-form').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{const d=Object.fromEntries(new FormData(e.target));for(const k of ['capacity','active','nights','guests','room_id'])if(k in d)d[k]=Number(d[k]);if('family_enabled'in d)d.family_enabled=d.family_enabled==='true';if('price'in d)d.price=Math.round(Number(d.price)*100);if('package_id'in d)d.package_id=d.package_id?Number(d.package_id):null;if(edit.kind==='block')d.status='bloqueio';await api((edit.kind==='block'?'bookings':edit.kind)+(edit.id?'/'+edit.id:''),d,edit.id?'PUT':'POST');$('#editor').close();await load();notify('Salvo com sucesso. A disponibilidade foi atualizada.');}catch(e){$('#editor-error').textContent=e.message;}finally{button.disabled=false;}};
let roomBusy=false;
async function roomAction(button){
 if(roomBusy)return;const id=Number(button.dataset.roomToggle),room=state.rooms.find(r=>r.id===id);if(!room)return;
 roomBusy=true;
 try{
  const pending=state.bookings.filter(b=>b.room_id===id&&['pendente','confirmada'].includes(b.status)&&b.end>today()).length;
  if(room.active&&!await window.lotusDialog.confirm(`Desativar o quarto ${room.name}? Ele ficará indisponível para novas reservas até você reativá-lo. As reservas já registradas serão mantidas.${pending?` Há ${pending} reserva(s) pendente(s) ou confirmada(s) com estadia atual ou futura neste quarto.`:''}`,{title:'Desativar quarto?',confirmLabel:'Sim, desativar quarto'}))return;
  document.querySelectorAll('[data-room-toggle],[data-edit-room]').forEach(b=>b.disabled=true);
  // Reuse the existing authorized room editor and its inventory protections.
  const data={name:room.name,type:room.type,capacity:room.capacity,price:room.price,active:room.active?0:1,floor:room.floor,family_enabled:Boolean(room.family_enabled)};
  if(typeof room.showcase_slug==='string')data.showcase_slug=room.showcase_slug;
  await api('rooms/'+id,data,'PUT');await load();
  document.querySelector(`[data-room-toggle="${id}"]`)?.focus({preventScroll:true});
  notify(room.active?'Quarto desativado. Ele não receberá novas reservas.':'Quarto ativado. Ele voltou a ficar disponível nas datas livres.');
 }catch(error){await window.lotusDialog.alert(error.message);}
 finally{roomBusy=false;document.querySelectorAll('[data-room-toggle],[data-edit-room]').forEach(b=>b.disabled=false);}
}
let packageBusy=false;
async function packageAction(button){
 if(packageBusy)return;const id=Number(button.dataset.packageToggle||button.dataset.packageDelete),p=state.packages.find(p=>p.id===id);if(!p)return;
 const removing=Boolean(button.dataset.packageDelete);packageBusy=true;
 try{
  if(removing&&!await window.lotusDialog.confirm(`Excluir o pacote “${p.name}”? Essa ação não pode ser desfeita. Pacotes vinculados a reservas devem ser desativados para preservar o histórico.`,{title:'Excluir pacote?',confirmLabel:'Sim, excluir pacote',danger:true}))return;
  document.querySelectorAll('[data-package-toggle],[data-package-delete],[data-edit-package]').forEach(b=>b.disabled=true);
  await api('packages/'+id+(removing?'':'/status'),{expected_active:p.active,...(removing?{}:{active:p.active?0:1})},removing?'DELETE':'POST');
  await load();notify(removing?'Pacote excluído.':p.active?'Pacote desativado. As reservas existentes foram preservadas.':'Pacote ativado.');
 }catch(error){await window.lotusDialog.alert(error.message);}
 finally{packageBusy=false;document.querySelectorAll('[data-package-toggle],[data-package-delete],[data-edit-package]').forEach(b=>b.disabled=false);}
}
$('#content').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||packageBusy||roomBusy)return;if(b.dataset.roomToggle)return roomAction(b);if(b.dataset.roomSection){const section=document.getElementById(b.dataset.roomSection);section?.scrollIntoView({block:'start',behavior:'instant'});section?.querySelector('h2')?.focus({preventScroll:true});return;}if(b.dataset.packageToggle||b.dataset.packageDelete)return packageAction(b);if(b.dataset.bookingDetails||b.dataset.assign||b.dataset.confirm||b.dataset.cancel)return bookingAction(b);if(b.dataset.editRoom)return openEditor('rooms',Number(b.dataset.editRoom));if(b.dataset.editPackage)return openEditor('packages',Number(b.dataset.editPackage));if(b.dataset.go){tab=b.dataset.go;return render();}try{if(b.id==='refresh')await load();}catch(e){notify(e.message,true);}});

setInterval(()=>{if(!roomBusy&&!packageBusy&&!window.rateEditor?.busy&&!window.lotusDialog.busy&&!bookingBusy&&!document.querySelector('#booking-details-dialog')?.open&&!document.querySelector('#excursion-details-dialog')?.open&&!document.querySelector('#assignment-dialog')?.open&&!window.romanceAdmin?.busy&&!window.adminBookingBulk.busy&&!window.excursionAdmin?.busy&&!window.adminReports?.busy&&tab!=='rooms'&&tab!=='excursions'&&tab!=='reports'&&tab!=='setup'&&tab!=='policies'&&tab!=='site'&&tab!=='experiences'&&tab!=='reviews'&&!$('#app').hidden&&!$('#editor').open&&!document.querySelector('#showcase-editor')?.open)load().catch(e=>notify(e.message,true));},15000);
function initializeAdmin(){api('session').then(s=>s.authenticated?load():showLogin()).catch(e=>{$('#login-error').textContent='Não foi possível conectar ao painel. '+e.message;});}
if(document.readyState==='complete')initializeAdmin();else window.addEventListener('DOMContentLoaded',initializeAdmin,{once:true});

$('#account').onclick=async()=>{try{const account=await api('account');$('#account-form').reset();$('#account-email').placeholder=account.email;$('#account-email').hidden=window.lotusPanelRole==='employee';document.querySelector('label[for="account-email"]').hidden=window.lotusPanelRole==='employee';$('#account-message').textContent='';$('#account-dialog').showModal();}catch(e){notify(e.message,true);}};
$('#close-account').onclick=()=>$('#account-dialog').close();
$('#account-form').onsubmit=async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{const result=await api('account',{current_password:$('#current-password').value,email:$('#account-email').value,password:$('#new-password').value},'PUT');$('#account-form').reset();$('#account-message').textContent=result.message;}catch(e){$('#account-message').textContent=e.message;}finally{button.disabled=false;}};

document.addEventListener('lotus:admin-refresh',()=>{if(!roomBusy&&!packageBusy&&!window.rateEditor?.busy&&!window.lotusDialog.busy&&!bookingBusy&&!document.querySelector('#booking-details-dialog')?.open&&!document.querySelector('#excursion-details-dialog')?.open&&!document.querySelector('#assignment-dialog')?.open&&!window.romanceAdmin?.busy&&!window.adminBookingBulk.busy&&!window.excursionAdmin?.busy&&!window.adminReports?.busy&&!$('#app').hidden&&!$('#editor').open)load().catch(e=>notify(e.message,true));});

function assignmentCategory(room,guests){
 if(!Number.isInteger(guests)||guests<1||guests>5||!['terreo','superior'].includes(room.floor)||room.capacity<guests)return '';
 if(guests<=2&&room.capacity<=3)return room.floor==='terreo'?'duplo':'triplo';
 if(guests===3&&room.capacity===3)return room.floor==='terreo'?'triplo-standard':'triplo-superior';
 if(guests>=4&&room.capacity>=4)return room.floor==='terreo'?'familia':'familia-superior';
 return '';
}
function openAssignment(id,reopenDetails=false){
 const booking=state.bookings.find(b=>b.id===id);if(!booking)return;
 const guests=Number(booking.total_guests??booking.guests);
 const rooms=state.rooms.filter(r=>r.active&&assignmentCategory(r,guests)&&!state.bookings.some(b=>b.id!==id&&b.room_id===r.id&&b.status!=='cancelada'&&b.start<booking.end&&b.end>booking.start)).sort((a,b)=>bookingRoomOrder.compare(a.name,b.name));
 const options=Object.entries(bookingCategoryNames).map(([category,title])=>{
  const matches=rooms.filter(r=>assignmentCategory(r,guests)===category);
  return matches.length?`<optgroup label="${esc(title)}">${matches.map(r=>`<option value="${r.id}">${esc(title)} · Quarto ${esc(r.name)} · para ${guests} pessoa${guests===1?'':'s'}</option>`).join('')}</optgroup>`:'';
 }).join('');
 let dialog=document.getElementById('assignment-dialog');if(!dialog){dialog=document.createElement('dialog');dialog.id='assignment-dialog';dialog.className='editor';document.body.append(dialog);}
 dialog.innerHTML=`<form><h2>${booking.room_assigned===false?'Definir quarto':'Alterar quarto'} · reserva #${id}</h2><p>${esc(booking.guest)} · ${guests} hóspede(s)</p><p class="hint">Escolha uma unidade compatível com a ocupação do pedido. O valor original da reserva será mantido.</p><label>Quarto disponível<select name="room_id" required>${options||'<option value="">Nenhum quarto compatível disponível</option>'}</select></label>${rooms.length?'':`<p class="hint">Não há quartos disponíveis para ${guests} pessoa(s) nas datas deste pedido.</p>`}<p role="alert"></p><button type="submit" class="btn" ${rooms.length?'':'disabled'}>Salvar atribuição</button><button type="button" class="btn secondary" data-close>Fechar</button></form>`;
 const closeAssignment=()=>{dialog.close();if(reopenDetails)openBookingDetails(id);};dialog.querySelector('[data-close]').onclick=closeAssignment;dialog.oncancel=event=>{event.preventDefault();closeAssignment();};dialog.querySelector('form').onsubmit=async event=>{event.preventDefault();const button=event.submitter;button.disabled=true;try{await api('bookings/'+id+'/assignment',{room_id:Number(new FormData(event.target).get('room_id'))},'PUT');dialog.close();await load();notify('Quarto definido. O valor da reserva foi preservado.');if(reopenDetails)openBookingDetails(id);}catch(error){const message=dialog.querySelector('[role="alert"]');if(message)message.textContent=error.message;else notify(error.message,true);}finally{button.disabled=false;}};dialog.showModal();
}

document.addEventListener('change',event=>{if(event.target.matches('[data-romance-only]')){romanceOnly=event.target.checked;render();}});

document.addEventListener('lotus:admin-booking-open',async event=>{const id=Number(event.detail?.id);if(!Number.isSafeInteger(id)||id<1||bookingBusy||window.adminBookingBulk.busy)return;try{tab='bookings';romanceOnly=false;await load();openBookingDetails(id);}catch(error){notify(error.message,true);}});
