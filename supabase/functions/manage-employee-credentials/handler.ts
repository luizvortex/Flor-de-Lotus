type Settings={url:string;anonKey:string;serviceKey:string;fetch:typeof fetch};
class Failure extends Error{status:number;constructor(status:number,message:string){super(message);this.status=status;}}
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
// Pure handler: tests inject HTTP and keys; privileged credentials stay in Edge env.
export async function handleRequest(request:Request,settings:Settings):Promise<Response>{
 if(request.method!=='POST')return json({error:'Método não permitido.'},405);
 const authorization=request.headers.get('authorization');
 if(!authorization?.startsWith('Bearer '))return json({error:'Entre como administrador para continuar.'},401);
 if(!settings.url||!settings.anonKey||!settings.serviceKey)return json({error:'Não foi possível acessar o serviço de usuários.'},503);
 const base=settings.url.replace(/\/$/,'');
 const userHeaders={apikey:settings.anonKey,Authorization:authorization,'Content-Type':'application/json'};
 const adminHeaders={apikey:settings.serviceKey,...(settings.serviceKey.startsWith('sb_')?{}:{Authorization:`Bearer ${settings.serviceKey}`}),'Content-Type':'application/json'};
 async function rpc(operation:string,data:Record<string,unknown>){
  const response=await settings.fetch(base+'/rest/v1/rpc/lotus_employee_credentials_api',{method:'POST',headers:userHeaders,body:JSON.stringify({p_operation:operation,p_data:data}),signal:AbortSignal.timeout(15000)});
  const result=await response.json();if(!response.ok)throw new Failure(/^PT(400|401|403|404|409)$/.test(result.code||'')?Number(result.code.slice(2)):503,result.message||'Não foi possível atualizar o acesso do funcionário.');return result;
 }
 try{
  // Both checks precede privileged Auth calls. Neither JWT contents supplied by
  // a caller nor user_metadata authorize management of accounts.
  const user=await settings.fetch(base+'/auth/v1/user',{headers:userHeaders,signal:AbortSignal.timeout(15000)});
  if(!user.ok)throw new Failure(401,'Entre como administrador para continuar.');
  const sessionResponse=await settings.fetch(base+'/rest/v1/rpc/lotus_api',{method:'POST',headers:userHeaders,body:JSON.stringify({p_operation:'session',p_data:{}}),signal:AbortSignal.timeout(15000)});
  const session=await sessionResponse.json();
  if(!sessionResponse.ok||!session.authenticated||session.role!=='admin')throw new Failure(403,'Somente o administrador pode criar usuários e redefinir senhas.');
  if(Number(request.headers.get('content-length')||0)>8192)throw new Failure(413,'Dados muito grandes.');
  const reader=request.body?.getReader();if(!reader)throw new Failure(400,'Preencha os dados do funcionário.');
  let text='',size=0;const decoder=new TextDecoder();
  while(true){const chunk=await reader.read();if(chunk.done)break;size+=chunk.value.byteLength;if(size>8192){await reader.cancel();throw new Failure(413,'Dados muito grandes.');}text+=decoder.decode(chunk.value,{stream:true});}
  text+=decoder.decode();let data:Record<string,unknown>;try{data=JSON.parse(text);}catch{throw new Failure(400,'Dados inválidos.');}
  if(!data||Array.isArray(data)||typeof data!=='object')throw new Failure(400,'Dados inválidos.');
  const password=data.password;
  if(typeof password!=='string'||password.length<12)throw new Failure(400,'Use uma senha com pelo menos 12 caracteres.');
  if(new TextEncoder().encode(password).length>72)throw new Failure(400,'A senha ficou muito longa. Reduza o tamanho, mantendo pelo menos 12 caracteres.');
  if(data.action==='create'){
   const name=typeof data.name==='string'?data.name.trim():'';
   const username=typeof data.username==='string'?data.username.normalize('NFKD').replace(/\p{Diacritic}/gu,'').trim().toLowerCase():'';
   if(!name||name.length>120||!/^[a-z][a-z0-9._-]{2,39}$/.test(username))throw new Failure(400,'Informe o nome e um usuário de 3 a 40 caracteres, sem acentos ou espaços.');
   const prepared=await rpc('prepare',{name,username});
   const response=await settings.fetch(base+'/auth/v1/admin/users',{method:'POST',headers:adminHeaders,body:JSON.stringify({email:prepared.email,password,email_confirm:true}),signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw new Failure(response.status>=500?503:409,response.status>=500?'O serviço de usuários está indisponível. Tente novamente.':'Não foi possível criar este usuário. Confira a senha ou escolha outro nome de usuário.');
   const created=await response.json();const userId=created.id||created.user?.id;if(typeof userId!=='string')throw new Failure(503,'Não foi possível confirmar a criação do usuário.');
   try{await rpc('commit',{name,username,user_id:userId});}
   catch(error){
    // Only the identity created by THIS request is eligible for compensation.
    try{await settings.fetch(base+'/auth/v1/admin/users/'+encodeURIComponent(userId),{method:'DELETE',headers:adminHeaders,signal:AbortSignal.timeout(15000)});}catch{}
    throw error;
   }
   return json({ok:true,username,message:'Funcionário criado. Ele já pode entrar com o usuário e a senha cadastrados.'},201);
  }
  if(data.action==='reset'){
   if(typeof data.id!=='string'||!/^[0-9a-f-]{36}$/i.test(data.id))throw new Failure(400,'Selecione o funcionário.');
   const target=await rpc('reset_target',{id:data.id});
   const response=await settings.fetch(base+'/auth/v1/admin/users/'+encodeURIComponent(target.user_id),{method:'PUT',headers:adminHeaders,body:JSON.stringify({password}),signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw new Failure(503,'Não foi possível redefinir a senha. Tente novamente.');
   await rpc('reset_done',{id:data.id,user_id:target.user_id});
   return json({ok:true,message:'Senha redefinida. As sessões anteriores foram encerradas.'});
  }
  throw new Failure(400,'Selecione criar usuário ou redefinir senha.');
 }catch(error){return json({error:error instanceof Failure?error.message:'Não foi possível concluir. Atualize a lista antes de tentar novamente.'},error instanceof Failure?error.status:503);}
}
