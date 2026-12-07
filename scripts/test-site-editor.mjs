// Real Next.js routes + browser editor against an isolated fake Supabase.
// Production Postgres permissions are separately tested with a rollback transaction.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
const defaults=JSON.parse(await readFile('src/lib/site-content-defaults.json','utf8'));
const languageShowcases=process.argv.includes('--language-regressions-only')?structuredClone((await import('../src/lib/showcase-defaults.ts')).showcaseDefaults):[];
for(const row of languageShowcases.filter(row=>row.slug==='triplo-standard'))row.features=[{icon:'minibar',label:'Para conservar bebidas e alimentos.'},{icon:'wardrobe',label:'Espaço para seus pertences.'},{icon:'tv',label:'Entretenimento para seu descanso.'}];
let document={content:structuredClone(defaults),revision:1};const history=[];const stored=new Map();
if(process.argv.includes('--romance-only')){delete document.content.romance;document.content.layout.order=document.content.layout.order.replace('romance\n','');}
if(process.argv.includes('--fishing-only')){delete document.content.fishing;document.content.layout.order=document.content.layout.order.replace('fishing\n','');}
if(process.argv.includes('--public-shell-only')){
 document.content.operations.contactEmail='contato@example.invalid';
 // Public editorial wording reported in production; differs from the starter copy.
 document.content.fishing.visible=true;
 document.content.fishing.photos=[{url:'/img Pousada/frentepousada.jpg',alt:'Fachada da Pousada Flor de Lótus em Itacaré'}];
 document.content.fishing.title='A pescaria termina. As boas mentiras começam.';
 document.content.fishing.highlight='Freezer disponível para armazenamento dos peixes.';
}
const inventoryMode=process.argv.includes('--inventory-only');
const fixtureId='00000000-0000-4000-8000-000000000019';
const fixtureToken=Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:fixtureId,exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000),role:'authenticated'})).toString('base64url')+'.test';
const fixtureUser={id:fixtureId,aud:'authenticated',role:'authenticated',email:'inventory-test@example.invalid',created_at:new Date().toISOString(),app_metadata:{provider:'google',providers:['google']},user_metadata:{},identities:[{id:fixtureId,user_id:fixtureId,provider:'google',identity_data:{full_name:'Hóspede de teste'}}]};
const fixtureCookie='base64-'+Buffer.from(JSON.stringify({access_token:fixtureToken,refresh_token:'test-refresh',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user:fixtureUser})).toString('base64url');
const physicalRooms=Array.from({length:19},(_,i)=>({id:i+1,name:String(i+1),type:'casal',capacity:2,price:20000,active:1,floor:i<11?'terreo':'superior',family_enabled:false,presentation_slug:'duplo',showcase_slug:'duplo'}));
const physicalBookings=[];
const physicalShowcases=[{slug:'duplo',title:'Quarto Standard',description:'Quartos da pousada',photos:Array.from({length:3},()=>({url:'/img casal/casal.jpg',alt:'Quarto de teste'})),features:[]}];
const alertFixtures=[];const readAlerts=new Set();let alertRecipient='';
const alertData=()=>({viewer:fixtureId,unread_count:alertFixtures.filter(a=>!readAlerts.has(a.booking_id)).length,alerts:[...alertFixtures].reverse().map(a=>({...a,is_read:readAlerts.has(a.booking_id)})),whatsapp_recipient:alertRecipient,whatsapp_status:'awaiting_setup',whatsapp_waiting:alertFixtures.length});
const mock=createServer(async(req,res)=>{
 const chunks=[];for await(const part of req)chunks.push(part);const bytes=Buffer.concat(chunks);
 const token=req.headers.authorization?.replace('Bearer ','');
 const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'});res.end(JSON.stringify(value));};
 if(process.argv.includes('--alerts-only')&&req.url==='/__test__/new-alert'){
  const number=JSON.parse(bytes.toString()).id;alertFixtures.push({booking_id:number,created_at:new Date().toISOString(),start:'2030-01-10',end:'2030-01-12',guests:2,total:40000,status:'pendente',room_name:'1',room_floor:'terreo'});return json(200,{ok:true});
 }
 if(req.url==='/rest/v1/rpc/lotus_admin_alert_api'){
  if(token!=='admin-test')return json(401,{code:'PT401',message:'Entre no painel.'});
  const payload=JSON.parse(bytes.toString()),d=payload.p_data;
  if(payload.p_operation==='mark_read')readAlerts.add(d.id);
  if(payload.p_operation==='read_all')alertFixtures.filter(a=>a.booking_id<=d.through).forEach(a=>readAlerts.add(a.booking_id));
  if(payload.p_operation==='configure')alertRecipient=d.whatsapp_recipient;
  return json(200,alertData());
 }
 if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'PUT,GET,OPTIONS','Access-Control-Allow-Headers':'content-type,x-upsert'});res.end();return;}
 if(req.url.startsWith('/storage/v1/object/upload/sign/')){
  if(req.method==='POST'){assert.equal(token,'admin-test');return json(200,{url:req.url.replace('/storage/v1','')+'?token=signed-test'});}
  assert.equal(new URL(req.url,'http://localhost').searchParams.get('token'),'signed-test');stored.set(req.url.split('?')[0].split('/').pop(),{bytes,type:req.headers['content-type']});return json(200,{ok:true});
 }
 if(req.url.startsWith('/storage/v1/object/public/lotus-site/')){const item=stored.get(req.url.split('/').pop());if(!item)return json(404,{});res.writeHead(200,{'Content-Type':item.type,'Access-Control-Allow-Origin':'*'});res.end(item.bytes);return;}
 const data=bytes.length?JSON.parse(bytes):{};
 if(req.url.startsWith('/auth/v1/token'))return json(200,{access_token:data.email==='admin@example.invalid'?'admin-test':'guest-test',refresh_token:'refresh-test',expires_in:3600});
 if(req.url==='/auth/v1/logout?scope=local')return json(200,{});
 if(inventoryMode&&req.url==='/auth/v1/user'&&token===fixtureToken)return json(200,fixtureUser);
 if(inventoryMode&&['/rest/v1/rpc/lotus_api','/rest/v1/rpc/lotus_guest_booking_api'].includes(req.url)&&data.p_operation==='book'){
  assert.ok(token==='admin-test'||token===fixtureToken);const d=data.p_data,room=physicalRooms.find(r=>r.id===d.room_id);
  if(!room||room.capacity<d.guests||d.floor&&d.floor!==room.floor)return json(409,{code:'PT409',message:'Quarto indisponível.'});
  if(physicalBookings.some(b=>b.room_id===room.id&&b.start<d.end&&b.end>d.start))return json(409,{code:'PT409',message:'Quarto reservado.'});
  const result={id:100+physicalBookings.length,room_id:room.id,start:d.start,end:d.end,total:room.price,status:'pendente',floor:room.floor};physicalBookings.push(result);return json(200,result);
 }
 if(inventoryMode&&req.url==='/rest/v1/rpc/lotus_room_catalog_api'){
  const d=data.p_data||{};
  if(data.p_operation==='save_room'){assert.equal(token,'admin-test');const room=physicalRooms.find(r=>r.id===d.id);Object.assign(room,d);return json(200,{id:room.id});}
  if(data.p_operation==='availability')return json(200,{nights:1,rooms:physicalRooms.filter(r=>r.active&&r.capacity>=d.guests&&(!d.floor||r.floor===d.floor)&&!physicalBookings.some(b=>b.room_id===r.id&&b.start<d.end&&b.end>d.start)).map(r=>({...r,total:r.price}))});
  return json(200,{rooms:physicalRooms,packages:[],bookings:[],showcases:physicalShowcases});
 }
 if(req.url==='/rest/v1/rpc/lotus_api')return json(200,{authenticated:token==='admin-test'});
 if(req.url==='/rest/v1/rpc/lotus_room_catalog_api')return json(200,{rooms:[],packages:[],bookings:[]});
 if(req.url==='/rest/v1/rpc/lotus_showcase_api')return json(200,{showcases:languageShowcases});
 if(req.url==='/rest/v1/rpc/lotus_policy_api')return json(200,{policies:{},revision:1});
 if(req.url==='/rest/v1/rpc/lotus_site_api'){
  const op=data.p_operation,d=data.p_data;
  if(op==='read')return json(200,document);
  if(token!=='admin-test')return json(401,{code:'PT401',message:'Entre no painel.'});
  if(op==='history')return json(200,{versions:history.map(v=>({revision:v.revision,published_at:new Date().toISOString()})).reverse()});
  if(d.revision!==document.revision)return json(409,{code:'PT409',message:'O site foi alterado em outra janela. Recarregue antes de publicar.'});
  const content=op==='restore'?history.find(v=>v.revision===d.target)?.content:d.content;
  history.push(structuredClone(document));document={content,revision:document.revision+1};return json(200,document);
 }
 return json(404,{});
});
mock.listen(0,'127.0.0.1');await once(mock,'listening');const backend=`http://127.0.0.1:${mock.address().port}`;
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,SUPABASE_URL:backend,LOTUS_BACKEND:'supabase',NEXT_TELEMETRY_DISABLED:'1'},stdio:'ignore'});
const base=`http://127.0.0.1:${port}`;
async function request(path,data,auth=true,method){return fetch(base+'/api/'+path,{method:method||(data?'POST':'GET'),headers:{...(auth?{Cookie:'lotus_access=admin-test'}:{}),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});}
try{
 for(let i=0;i<100;i++){if(app.exitCode!==null)throw Error('Next.js failed to start');try{if((await fetch(base+'/api/session',{signal:AbortSignal.timeout(1000)})).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 console.log('Editor integration server ready');
 if(process.argv.includes('--language-regressions-only')){for(const script of ['scripts/test-romance-language-browser.py','scripts/test-language-regressions-browser.py']){const browser=spawn('python',[script,base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}}else if(process.argv.includes('--romance-language-only')){const browser=spawn('python',['scripts/test-romance-language-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--reviews-only')){const browser=spawn('python',['scripts/test-reviews-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--public-shell-only')){const browser=spawn('python',['scripts/test-public-shell-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--beach-photos-only')){const browser=spawn('python',['scripts/test-beach-photo-editor-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--alerts-only')){assert.equal((await request('admin-alerts',undefined,false)).status,401);assert.equal((await fetch(base+'/api/admin-alerts',{method:'POST',headers:{Cookie:'lotus_access=admin-test',Origin:'https://malicious.invalid','Content-Type':'application/json'},body:JSON.stringify({operation:'read_all',through:0})})).status,403);const browser=spawn('python',['scripts/test-admin-alerts-browser.py',base,backend],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--editor-controls-only')){const browser=spawn('python',['scripts/test-site-editor-controls-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(inventoryMode){const browser=spawn('python',['scripts/test-room-inventory-browser.py',base,fixtureCookie],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--booking-only')){const browser=spawn('python',['scripts/test-booking-flow-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--fishing-only')){const browser=spawn('python',['scripts/test-fishing-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--romance-only')){const browser=spawn('python',['scripts/test-romance-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--instagram-only')){const browser=spawn('python',['scripts/test-instagram-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--leisure-only')){const browser=spawn('python',['scripts/test-leisure-scroll-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--crop-only')){const invalidSource=structuredClone(defaults);invalidSource.about.imageSource='https://untrusted.invalid/photo.jpg';assert.equal((await request('site-preview',{content:invalidSource})).status,400);assert.equal((await request('site-preview',{content:defaults})).status,200);const browser=spawn('python',['scripts/test-photo-crop-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--glow-only')){const browser=spawn('python',['scripts/test-review-glow-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--scroll-only')){const browser=spawn('python',['scripts/test-explore-scroll-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--cover-only')){const browser=spawn('python',['scripts/test-cover-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--guide-only')){const browser=spawn('python',['scripts/test-itacare-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--gallery-only')){const browser=spawn('python',['scripts/test-gallery-sizing-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--upload-only')){const browser=spawn('python',['scripts/test-large-photo-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--about-only')){const browser=spawn('python',['scripts/test-about-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else if(process.argv.includes('--contact-only')){const browser=spawn('python',['scripts/test-contact-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);}else{
 assert.equal((await request('site-content',undefined,false)).status,401);
 assert.equal((await request('site-upload',{type:'video/mp4',size:100},false)).status,401);
 const legacyReviews=structuredClone(defaults);legacyReviews.reviews={visible:true,title:'Título personalizado',description:'Texto mantido',moreLabel:'Ver mais',items:defaults.reviews.items.slice(0,3).map(r=>({name:r.name,description:r.description,source:r.source,rating:5}))};
 const legacyReviewPreview=await request('site-preview',{content:legacyReviews,page:'avaliacoes'});assert.equal(legacyReviewPreview.status,200);const legacyHtml=(await legacyReviewPreview.json()).html;assert.ok(legacyHtml.includes('Rita'));assert.ok(legacyHtml.includes('Ramon'));
 for(const change of [c=>c.reviews.platforms[0].score='11',c=>c.reviews.platforms[0].scale=7,c=>c.reviews.items[0].description='',c=>c.reviews.items[0].date='2026-02-30',c=>c.reviews.items[0].sourceUrl='javascript:alert(1)']){const invalid=structuredClone(defaults);change(invalid);assert.equal((await request('site-preview',{content:invalid,page:'avaliacoes'})).status,400);}
 const emptyReviews=structuredClone(defaults);emptyReviews.reviews.items=[];const emptyPreview=await request('site-preview',{content:emptyReviews,page:'avaliacoes'});assert.equal(emptyPreview.status,200);assert.ok(!(await emptyPreview.json()).html.includes('data-review-source='));
 const oldContact=structuredClone(defaults);for(const key of ['eyebrow','description','formTitle','intro','buttonLabel','defaultMessage'])delete oldContact.contact[key];oldContact.contact.title='Converse com a pousada';const contactPreview=await request('site-preview',{content:oldContact});assert.equal(contactPreview.status,200);const contactHtml=(await contactPreview.json()).html;assert.ok(contactHtml.includes('Converse com a pousada'));assert.ok(contactHtml.includes('data-default-message='));
 const oldAbout=structuredClone(defaults);for(const key of ['eyebrow','lead','secondaryImage','secondaryAlt','caption','buttonLabel','locationLabel'])delete oldAbout.about[key];oldAbout.about.description='Texto personalizado.\n\nOutra informação <script>não executar</script>.';const aboutPreview=await request('site-preview',{content:oldAbout});assert.equal(aboutPreview.status,200);const aboutHtml=(await aboutPreview.json()).html;assert.ok(aboutHtml.includes('Texto personalizado.'));assert.ok(aboutHtml.includes('&lt;script&gt;não executar&lt;/script&gt;'));
 const validation=await request('site-preview',{content:defaults});if(validation.status!==200)throw Error(JSON.stringify(await validation.json()));
 const read=await(await request('site-content')).json();assert.ok(read.content,read.error);assert.equal(read.content.hero.limit,5);assert.equal(read.sections.length,Object.keys(defaults).length);
 let invalid=structuredClone(defaults);invalid.hero.video='javascript:alert(1)';assert.equal((await request('site-content',{content:invalid,revision:1},true,'PUT')).status,400);
 invalid=structuredClone(defaults);invalid.gallery.photos=[];assert.equal((await request('site-content',{content:invalid,revision:1},true,'PUT')).status,400);
 invalid=structuredClone(defaults);invalid.layout.order='about\nabout';assert.equal((await request('site-content',{content:invalid,revision:1},true,'PUT')).status,400);
 assert.equal((await request('site-upload',{type:'text/html',size:100})).status,400);
 assert.equal((await request('site-upload',{type:'video/mp4',size:51*1024*1024})).status,400);
 const ticket=await(await request('site-upload',{type:'video/mp4',size:100})).json();assert.ok(ticket.uploadUrl.startsWith(backend+'/storage/v1/object/upload/sign/lotus-site/'));assert.ok(ticket.url.endsWith('.mp4'));
 const changed=structuredClone(defaults);changed.about.title='Minha pousada de teste';changed.gallery.photos=changed.gallery.photos.slice(0,2);changed.leisure.items[0].title='Sinuca de teste';changed.beaches.items[0].photos[0].alt='Praia de teste';changed.catalog.heading='Escolha seu descanso';changed.layout.blocks=[{id:'oferta-teste',visible:true,title:'Bloco de teste',description:'Texto <script>alert(1)</script>',image:'',alt:'',button:'Conheça',url:'/quartos',after:'about',tone:'areia',position:'direita'}];
 const before=JSON.stringify(document);
 const preview=await request('site-preview',{content:changed});assert.equal(preview.status,200);const previewHtml=(await preview.json()).html;assert.ok(previewHtml.includes('Minha pousada de teste'));assert.ok(previewHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert.equal(JSON.stringify(document),before);
 assert.equal((await request('site-content',{content:changed,revision:1},true,'PUT')).status,200);
 assert.equal((await request('site-content',{content:changed,revision:1},true,'PUT')).status,409);
 const publicHtml=await(await fetch(base+'/')).text();assert.ok(publicHtml.includes('Minha pousada de teste'));assert.ok(publicHtml.includes('href="/itacare"'));assert.ok(!publicHtml.includes('id="praias-select"'));assert.ok(publicHtml.includes('extra-oferta-teste'));
 const guide=await(await fetch(base+'/itacare')).text();assert.ok(guide.includes('Praia de teste'));assert.ok(guide.includes('4 praias + cachoeira'));assert.ok(guide.includes('Jeribucaçu, Usina e Arruda'));assert.ok(guide.includes('Agosto e setembro'));
 const old=structuredClone(defaults);for(const key of ['eyebrow','description','moreLabel','cover','pageTitle','pageDescription','toursTitle','toursDescription','tours'])delete old.beaches[key];for(const item of old.beaches.items)for(const key of ['category','featured','description','highlights'])delete item[key];
 const oldPreview=await request('site-preview',{content:old,page:'itacare'});assert.equal(oldPreview.status,200);assert.ok((await oldPreview.json()).html.includes('Agosto e setembro'));
 const catalog=await(await fetch(base+'/quartos')).text();assert.ok(catalog.includes('Escolha seu descanso'));
 assert.equal((await request('site-restore',{revision:2,target:1})).status,200);assert.deepEqual(document.content,defaults);
 const aboutBrowser=spawn('python',['scripts/test-about-browser.py',base],{stdio:'inherit'});await once(aboutBrowser,'exit');assert.equal(aboutBrowser.exitCode,0);
 const contactBrowser=spawn('python',['scripts/test-contact-browser.py',base],{stdio:'inherit'});await once(contactBrowser,'exit');assert.equal(contactBrowser.exitCode,0);
 const exploreBrowser=spawn('python',['scripts/test-itacare-browser.py',base],{stdio:'inherit'});await once(exploreBrowser,'exit');assert.equal(exploreBrowser.exitCode,0);
 const reviewsBrowser=spawn('python',['scripts/test-reviews-browser.py',base],{stdio:'inherit'});await once(reviewsBrowser,'exit');assert.equal(reviewsBrowser.exitCode,0);
 document={content:structuredClone(defaults),revision:document.revision+1};
 const browser=spawn('python',['scripts/test-site-editor-browser.py',base],{stdio:'inherit'});await once(browser,'exit');assert.equal(browser.exitCode,0);
 const professionalBrowser=spawn('python',['scripts/test-professional-browser.py',base],{stdio:'inherit'});await once(professionalBrowser,'exit');assert.equal(professionalBrowser.exitCode,0);
 const largePhotoBrowser=spawn('python',['scripts/test-large-photo-browser.py',base],{stdio:'inherit'});await once(largePhotoBrowser,'exit');assert.equal(largePhotoBrowser.exitCode,0);
 const galleryBrowser=spawn('python',['scripts/test-gallery-sizing-browser.py',base],{stdio:'inherit'});await once(galleryBrowser,'exit');assert.equal(galleryBrowser.exitCode,0);
 const scrollBrowser=spawn('python',['scripts/test-explore-scroll-browser.py',base],{stdio:'inherit'});await once(scrollBrowser,'exit');assert.equal(scrollBrowser.exitCode,0);
 const glowBrowser=spawn('python',['scripts/test-review-glow-browser.py',base],{stdio:'inherit'});await once(glowBrowser,'exit');assert.equal(glowBrowser.exitCode,0);
 console.log('Site editor API, preview, uploads, publication, history and browser flow: passed.');
 }
}finally{app.kill('SIGTERM');mock.closeAllConnections();await new Promise(r=>mock.close(r));}
