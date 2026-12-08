import {handleRequest} from './handler.ts';
const key=(group:string,legacy:string)=>{try{const keys=JSON.parse(Deno.env.get(group)||'{}');return keys.default||Object.values(keys)[0]||Deno.env.get(legacy)||'';}catch{return Deno.env.get(legacy)||'';}};
Deno.serve((request:Request)=>handleRequest(request,{url:Deno.env.get('SUPABASE_URL')||'',anonKey:key('SUPABASE_PUBLISHABLE_KEYS','SUPABASE_ANON_KEY'),serviceKey:key('SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY'),fetch}));
