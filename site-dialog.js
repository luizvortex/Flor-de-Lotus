'use strict';
(() => {
 let pending=Promise.resolve(),active=null;
 function show(message,options={},alertOnly=false){
  const run=()=>new Promise(resolve=>{
   const trigger=document.activeElement,dialog=document.createElement('dialog');active=dialog;
   dialog.id=options.id||'lotus-dialog';dialog.className='lotus-dialog';
   dialog.setAttribute('aria-labelledby','lotus-dialog-title');dialog.setAttribute('aria-describedby','lotus-dialog-message');
   dialog.innerHTML='<div class="lotus-dialog-heading"><h2 id="lotus-dialog-title"></h2><button type="button" class="lotus-dialog-close" data-dialog-cancel aria-label="Fechar">×</button></div><p class="lotus-dialog-reference" hidden></p><p id="lotus-dialog-message"></p><div class="lotus-dialog-actions"><button type="button" class="lotus-dialog-button secondary" data-dialog-cancel data-keep-booking>Voltar</button><button type="button" class="lotus-dialog-button" data-dialog-confirm data-confirm-cancellation></button></div>';
   dialog.querySelector('h2').textContent=options.title||(alertOnly?'Confira as informações':'Confirmar ação');
   dialog.querySelector('#lotus-dialog-message').textContent=String(message);
   const reference=dialog.querySelector('.lotus-dialog-reference');if(options.reference){reference.hidden=false;reference.textContent=options.reference;}
   const yes=dialog.querySelector('[data-dialog-confirm]'),no=dialog.querySelector('[data-keep-booking]');
   yes.textContent=options.confirmLabel||(alertOnly?'Entendi':'Confirmar');yes.classList.toggle('danger',Boolean(options.danger));
   no.textContent=options.cancelLabel||'Voltar';no.hidden=alertOnly;(alertOnly?yes:no).autofocus=true;
   let accepted=false;
   dialog.addEventListener('click',event=>{if(event.target.closest('[data-dialog-confirm]')){accepted=true;dialog.close();}else if(event.target.closest('[data-dialog-cancel]'))dialog.close();});
   dialog.addEventListener('close',()=>{dialog.remove();active=null;if(trigger?.isConnected&&!trigger.disabled)trigger.focus({preventScroll:true});resolve(accepted);},{once:true});
   document.body.append(dialog);dialog.showModal();
  });
  const result=pending.then(run);pending=result.catch(()=>{});return result;
 }
 window.lotusDialog={confirm:(message,options)=>show(message,options),alert:(message,options)=>show(message,options,true),close:()=>active?.close(),get busy(){return Boolean(active);}};
})();
