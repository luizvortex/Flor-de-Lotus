'use strict';
(() => {
 const money=n=>(n/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const floors={terreo:'Standard',superior:'Superior'},names={1:'Single · 1 pessoa',2:'Duplo · 2 pessoas',3:'Triplo · 3 pessoas',4:'Família · 4 pessoas',5:'Família · 5 pessoas'};
 const date=s=>s.split('-').reverse().join('/');
 const shift=(s,n)=>{const d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
 let rates=[],busy=false,generation=0;
 async function request(method='GET',data){const response=await fetch('/api/rates',{method,headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined});const result=await response.json();if(!response.ok)throw Error(result.error||'Não foi possível salvar os preços.');rates=result.rates;return rates;}
 const rowsFor=(start,end)=>rates.filter(r=>start?r.start===start&&r.end===end:!r.start).filter(r=>r.guests<=5);
 function table(rows,base=false){return `<div class="rate-table-wrap"><table class="rate-summary"><thead><tr><th>Acomodação</th><th>Standard</th><th>Superior</th></tr></thead><tbody>${Object.entries(names).map(([g,label])=>`<tr><th>${label}</th>${Object.keys(floors).map(f=>{
   const r=rows.find(r=>r.floor===f&&r.guests===Number(g)),standard=rates.find(r=>r.floor===f&&r.guests===Number(g)&&!r.start),active=r?.active!==false;
   return `<td data-rate-cell="${f}:${g}" ${r&&!active?'class="rate-disabled"':''}>${r?`<span class="rate-saved-price">${money(r.amount)}</span>${r.example?'<small>Exemplo · não reservável</small>':''}${base?'':`<span class="rate-state ${active?'is-active':'is-inactive'}">${active?'Ativo':'Desativado'}</span>${active?'':`<small>Aplicando diária padrão: ${standard?money(standard.amount):'não definida'}</small>`}<button type="button" class="btn secondary rate-toggle" data-toggle-rate="${r.id}" role="switch" aria-checked="${active}" aria-label="Valor do período para ${floors[f]} ${label}">${active?'Desativar':'Ativar'}</button>`}`:`<span class="hint">${base?'Não definido':'Usa a diária padrão'}</span>`}</td>`;
  }).join('')}</tr>`).join('')}</tbody></table></div>`;}
 window.rateEditor={get busy(){return busy||Boolean(document.querySelector('#rate-dialog')?.open);},async render(root){const token=++generation;root.innerHTML='<p>Carregando preços…</p>';try{await request();if(token===generation&&document.querySelector('[data-tab="rates"].active'))paint(root);}catch(e){if(token===generation)root.textContent=e.message;}}};
 function paint(root){
  const groups=[...new Map(rates.filter(r=>r.start&&r.guests<=5).sort((a,b)=>a.start.localeCompare(b.start)).map(r=>[r.start+'/'+r.end,{start:r.start,end:r.end}])).values()];
  root.innerHTML=`<div class="notice">Cadastre a diária <strong>por quarto e por noite</strong>. Escolha um período e informe os valores de cada acomodação. Fora das temporadas ou quando o valor do período está desativado, vale a diária padrão. Reservas já feitas mantêm seu valor.</div><section class="panel rate-base"><div class="panel-head"><div><h2>Diárias padrão</h2><p class="hint">Valores utilizados quando não há uma temporada cadastrada.</p></div><button type="button" class="btn secondary" data-edit-base>Editar valores padrão</button></div>${table(rowsFor(),true)}</section><section class="panel"><div class="panel-head"><div><h2>Valores por período</h2><p class="hint">Organize férias, feriados e outras datas em uma tabela por período.</p></div><button type="button" class="btn" data-new-season>+ Cadastrar período</button></div>${groups.length?groups.map((group,i)=>`<article class="rate-season"><div class="panel-head"><div><h3>${date(group.start)} a ${date(shift(group.end,-1))}</h3><p class="hint">Diárias para as noites desse intervalo, incluindo o último dia.</p></div><div class="rate-season-actions"><button type="button" class="btn secondary" data-edit-period="${i}">Editar período</button><button type="button" class="btn danger" data-delete-period="${i}">Excluir período</button></div></div>${table(rowsFor(group.start,group.end))}</article>`).join(''):'<div class="rate-empty"><h3>Seu próximo período começa aqui</h3><p>Escolha a primeira e a última noite e cadastre os preços de Standard, Superior e Família.</p><button type="button" class="btn secondary" data-new-season>Cadastrar meu primeiro período</button></div>'}</section><p class="hint">Single, duplo e triplo correspondem a 1, 2 e 3 pessoas. Família tem valores separados para 4 e 5 pessoas. As regras atuais de crianças e de cálculo da reserva continuam valendo.</p>`;
  root.onclick=async event=>{
   const button=event.target.closest('button');if(!button||busy)return;
   if(button.dataset.toggleRate){
    const rate=rates.find(r=>r.id===Number(button.dataset.toggleRate));if(!rate)return;
    const target=rate.active===false;busy=true;button.disabled=true;
    const scroll=window.scrollY;
    try{await request('POST',{id:rate.id,revision:rate.revision,active:target});paint(root);window.scrollTo({top:scroll,behavior:'instant'});root.querySelector(`[data-toggle-rate="${rate.id}"]`)?.focus({preventScroll:true});window.notify(target?'Valor do período ativado.':'Valor do período desativado. A diária padrão está valendo.');}
    catch(error){await window.lotusDialog.alert(error.message);}finally{busy=false;if(button.isConnected)button.disabled=false;}
    return;
   }
   if(button.hasAttribute('data-edit-base'))return edit(root,null,false);
   if(button.hasAttribute('data-new-season'))return edit(root,null,true);
   if(button.dataset.editPeriod!==undefined)return edit(root,groups[Number(button.dataset.editPeriod)],true);
   if(button.dataset.deletePeriod!==undefined){
    const group=groups[Number(button.dataset.deletePeriod)],entries=rowsFor(group.start,group.end);
    if(!await window.lotusDialog.confirm(`Excluir os preços de ${date(group.start)} a ${date(shift(group.end,-1))}? As diárias padrão voltarão a valer nessas datas. Reservas existentes mantêm o valor registrado.`,{title:'Excluir período?',confirmLabel:'Sim, excluir período',danger:true}))return;
    busy=true;button.disabled=true;try{await request('DELETE',{entries});paint(root);window.notify('Período excluído.');}catch(e){await window.lotusDialog.alert(e.message);}finally{busy=false;button.disabled=false;}
   }
  };
 }
 function edit(root,group,season){
  const existing=rowsFor(group?.start,group?.end).filter(r=>!season||Boolean(group));
  let dialog=document.getElementById('rate-dialog');if(!dialog){dialog=document.createElement('dialog');dialog.id='rate-dialog';dialog.className='rate-editor-dialog';dialog.setAttribute('aria-labelledby','rate-editor-title');document.body.append(dialog);}
  dialog.innerHTML=`<form><div class="panel-head"><div><h2 id="rate-editor-title">${season?group?'Editar período':'Cadastrar período':'Editar diárias padrão'}</h2><p class="hint">Preencha somente as acomodações que deseja ${season?'incluir neste período':'atualizar'}. Valores em branco não são alterados.</p></div><button type="button" class="close" data-close aria-label="Fechar editor de valores">×</button></div>${season?`<div class="rate-period-fields"><label>Primeira noite<input type="date" name="start" required value="${esc(group?.start||'')}"></label><label>Última noite (incluída)<input type="date" name="last" required value="${esc(group?shift(group.end,-1):'')}"></label></div><p class="hint">Exemplo: de 6 a 10 inclui as noites dos dias 6, 7, 8, 9 e 10. A saída é no dia 11.</p>`:''}<div class="rate-input-grid">${Object.entries(floors).map(([floor,label])=>`<fieldset><legend>${label}</legend>${Object.entries(names).map(([g,name])=>{const row=existing.find(r=>r.floor===floor&&r.guests===Number(g));return `<div class="rate-price-row"><label for="rate-${floor}-${g}">${name}<span class="rate-price-input"><span aria-hidden="true">R$</span><input id="rate-${floor}-${g}" data-rate-input="${floor}:${g}" type="number" min="0.01" max="1000000" step="0.01" inputmode="decimal" ${row?'required':''} value="${row?row.amount/100:''}" placeholder="Não alterar" aria-label="${label} ${name}, valor por quarto por noite"></span></label><label class="rate-example" ${row?.example?'':'hidden'}><input type="checkbox" data-rate-example="${floor}:${g}" ${row?.example?'checked':''}> Apenas exemplo (não permite reserva)</label></div>`;}).join('')}</fieldset>`).join('')}</div><p class="rate-editor-error" role="alert"></p><div class="rate-editor-actions"><button type="button" class="btn secondary" data-close>Voltar</button><button type="submit" class="btn">${season?'Salvar período':'Salvar diárias padrão'}</button></div></form>`;
  dialog.querySelectorAll('[data-close]').forEach(button=>button.onclick=()=>{if(!busy)dialog.close();});
  dialog.oncancel=event=>{if(busy)event.preventDefault();};
  if(season){
   const first=dialog.querySelector('[name="start"]'),last=dialog.querySelector('[name="last"]');
   const syncDates=()=>{
    last.min=first.value;
    if(first.value&&last.value&&last.value<first.value){last.value='';dialog.querySelector('[role="alert"]').textContent='Escolha uma última noite igual ou posterior à primeira.';}
   };
   first.addEventListener('input',syncDates);first.addEventListener('change',syncDates);syncDates();
  }
  dialog.querySelector('form').onsubmit=async event=>{
   event.preventDefault();if(busy)return;const form=event.target,error=dialog.querySelector('[role="alert"]');error.textContent='';
   const start=season?form.elements.start.value:null,last=season?form.elements.last.value:null;
   if(season&&last<start){error.textContent='A última noite deve ser igual ou posterior à primeira.';form.elements.last.focus();return;}
   const entries=[...dialog.querySelectorAll('[data-rate-input]')].filter(input=>input.value!=='').map(input=>{const[floor,g]=input.dataset.rateInput.split(':'),guests=Number(g),old=existing.find(r=>r.floor===floor&&r.guests===guests);return {floor,guests,amount:Math.round(Number(input.value)*100),example:dialog.querySelector(`[data-rate-example="${floor}:${g}"]`).checked,...(season?{start,end:shift(last,1)}:{}),...(old?{id:old.id,revision:old.revision}:{})};});
   if(!entries.length){error.textContent='Preencha pelo menos um valor para salvar.';dialog.querySelector('[data-rate-input]').focus();return;}
   busy=true;dialog.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{await request('POST',{entries});dialog.close();paint(root);window.notify(season?'Período salvo.':'Diárias padrão salvas.');}catch(e){error.textContent=e.message;}finally{busy=false;dialog.querySelectorAll('button').forEach(b=>b.disabled=false);}
  };dialog.showModal();
 }
})();
