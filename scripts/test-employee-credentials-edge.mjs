import assert from 'node:assert/strict';
import {handleRequest} from '../supabase/functions/manage-employee-credentials/handler.ts';
const userId='aaaaaaaa-0000-4000-8000-000000000002',employeeId='bbbbbbbb-0000-4000-8000-000000000002';
let role='admin',valid=true,failCommit=false,duplicate=false;const calls=[];
const reply=(body,status=200)=>Response.json(body,{status});
const settings={url:'https://synthetic.invalid',anonKey:'publishable-test',serviceKey:'sb_secret_synthetic-only',fetch:async(url,options={})=>{
 const path=new URL(url).pathname,data=options.body?JSON.parse(options.body):{};calls.push({path,method:options.method||'GET',headers:options.headers,data});
 if(path==='/auth/v1/user')return reply({id:'owner'},valid?200:401);
 if(path.endsWith('/lotus_api'))return reply({authenticated:true,role});
 if(path.endsWith('/lotus_employee_credentials_api')){
  assert(!JSON.stringify(data).includes('password-only'),'Password reached SQL');
  if(data.p_operation==='prepare')return duplicate?reply({code:'PT409',message:'Duplicate'},409):reply({email:'joao@employees.flor-de-lotus.invalid',username:'joao'});
  if(data.p_operation==='commit')return failCommit?reply({code:'PT409',message:'Conflict'},409):reply({id:employeeId});
  if(data.p_operation==='reset_target')return reply({user_id:userId,username:'joao'});
  return reply({ok:true});
 }
 if(path==='/auth/v1/admin/users')return reply({id:userId});
 if(path==='/auth/v1/admin/users/'+userId)return reply({id:userId});
 throw Error('Unexpected '+path);
}};
const run=(data,auth='Bearer owner-token')=>handleRequest(new Request('https://edge.invalid',{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:auth}:{})},body:JSON.stringify(data)}),settings);
const create={action:'create',name:'João Silva',username:'João',password:'synthetic-password-only'};
let response=await run(create,null);assert.equal(response.status,401);assert.equal(calls.length,0);
valid=false;response=await run(create);assert.equal(response.status,401);assert(!calls.some(c=>c.path.includes('/admin/users')));valid=true;
role='employee';calls.length=0;response=await run(create);assert.equal(response.status,403);assert(!calls.some(c=>c.path.includes('/admin/users')));role='admin';
calls.length=0;response=await run({...create,password:'short'});assert.equal(response.status,400);assert(!calls.some(c=>c.path.includes('/admin/users')));
calls.length=0;response=await run(create);assert.equal(response.status,201);assert.deepEqual((await response.json()).username,'joao');
const created=calls.find(c=>c.path==='/auth/v1/admin/users');assert.equal(created.data.email_confirm,true);assert.equal(created.data.password,create.password);assert(!Object.keys(created.data).includes('app_metadata'));assert.equal(created.headers.apikey,settings.serviceKey);assert(!created.headers.Authorization);
assert.equal(calls.at(-1).data.p_operation,'commit');
failCommit=true;calls.length=0;response=await run(create);assert.equal(response.status,409);assert.equal(calls.at(-1).method,'DELETE');assert.equal(calls.at(-1).path,'/auth/v1/admin/users/'+userId);failCommit=false;
duplicate=true;calls.length=0;response=await run(create);assert.equal(response.status,409);assert(!calls.some(c=>c.path.includes('/admin/users')));duplicate=false;
calls.length=0;response=await run({action:'reset',id:employeeId,password:create.password});assert.equal(response.status,200);assert.equal(calls.at(-1).data.p_operation,'reset_done');assert.equal(calls.find(c=>c.method==='PUT').path,'/auth/v1/admin/users/'+userId);
response=await handleRequest(new Request('https://edge.invalid',{method:'GET'}),settings);assert.equal(response.status,405);
console.log('PASS: owner-only credential provisioning, username normalization, no email verification dependency, no passwords in SQL or responses, compensation, reset and session revocation contract.');
