import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const source = await readFile(new URL('../public/supabase-client.js',import.meta.url),'utf8');
function sandbox() {
 const state = { session:{access_token:'test-token-a'}, rpc:{error:null,status:200}, logouts:[], redirects:[], events:[], alerts:[] };
 const auth = {
   getSession:async()=>({data:{session:state.session},error:state.authError||null}),
   signOut:async options=>{state.logouts.push(options.scope);state.session=null;},
   onAuthStateChange:()=>{}
 };
 const context=vm.createContext({
   supabase:{createClient:()=>({auth,rpc:async()=>typeof state.rpc==='function'?state.rpc():state.rpc})},
   location:{pathname:'/login.html',replace:p=>state.redirects.push(p)},
   document:{addEventListener(){}}, window:{dispatchEvent:e=>state.events.push(e.type),addEventListener(){}},
   Event:class {constructor(type){this.type=type;}}, alert:m=>state.alerts.push(m), setInterval(){}, setTimeout(){}
 });
 vm.runInContext(source,context);
 return {state, run:expr=>vm.runInContext(expr,context)};
}
test('client checks server, no logout on 503 / 403, logout local on confirmed 401',async()=>{
 const {state,run}=sandbox();
 assert.equal((await run('checkPlatformSession()')).state,'active');
 state.rpc={status:503,error:{message:'offline'}};
 assert.equal((await run('checkPlatformSession()')).state,'unavailable');
 await assert.rejects(run('requireLogin()'),/verification unavailable/);
 assert.equal(state.logouts.length,0);
 state.rpc={status:403,error:{message:'forbidden'}};
 assert.equal((await run('checkPlatformSession()')).state,'unavailable');
 state.rpc={status:401,error:{code:'PT401'}};
 assert.equal(await run('requireLogin()'),null);
 assert.deepEqual(state.logouts,['local']);
 assert.deepEqual(state.redirects,['login.html?kicked=1']);
 assert.deepEqual(state.events,['platform:session-ended']);
});
test('client missing protected session redirects, guest poll does not',async()=>{
 const {state,run}=sandbox();
 state.session=null;
 assert.equal(await run('validatePageSession()'),null);
 assert.deepEqual(state.redirects,[]);
 assert.equal(await run('requireLogin()'),null);
 assert.deepEqual(state.redirects,['login.html']);
});
test('a stale 401 must not sign out a new token',async()=>{
 const {state,run}=sandbox();
 state.rpc=async()=>{state.session={access_token:'test-token-b'};return {status:401,error:{code:'PT401'}};};
 assert.equal((await run('checkPlatformSession()')).state,'retry');
 assert.equal(state.logouts.length,0);
 assert.deepEqual(state.redirects,[]);
});
