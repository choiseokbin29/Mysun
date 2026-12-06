import {env} from 'cloudflare:workers';
import {hash,readRecord,AUTH_ID} from './pair-auth';
const ROOM='pair-room-v1';
const enc=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
const json64=(x:any)=>enc(new TextEncoder().encode(JSON.stringify(x)));
export function allowedPushEndpoint(endpoint:string){try{const u=new URL(endpoint);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(u.hostname)&&u.pathname.length>1}catch{return false}}
export function pushConfig(){try{const c=JSON.parse((env as any).PAIR_WEB_PUSH_VAPID||'null');return c?.publicKey&&c?.privateKeyJwk&&c?.subject?c:null}catch{return null}}
export async function pushAuthorization(endpoint:string,c:any){if(!allowedPushEndpoint(endpoint))throw Error('Unsupported push endpoint');const unsigned=json64({typ:'JWT',alg:'ES256'})+'.'+json64({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:c.subject});const key=await crypto.subtle.importKey('jwk',c.privateKeyJwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,new TextEncoder().encode(unsigned));return 'vapid t='+unsigned+'.'+enc(new Uint8Array(sig))+', k='+c.publicKey;}
export const PUSH_DELIVERY_MODE:'both'|'recipient'='recipient'; // Deliver only to the other profile, including messages sent from a PC.
function safeError(e:any){return {name:String(e?.name||'Error').slice(0,60),detail:String(e?.message||'unknown').replace(/https?:\/\/[^\s]+/g,'[url]').replace(/(?:vapid|Bearer)\s+[^\s]+/gi,'[credential]').slice(0,220)}}
export async function deliverPush(row:{id:string,data:string}){
 const config=pushConfig();const subscription=JSON.parse(row.data);let stage='config';
 try{
  if(!config)throw Error('Push configuration missing');if(!allowedPushEndpoint(subscription.endpoint))throw Error('Unsupported endpoint');
  stage='sign';const authorization=await pushAuthorization(subscription.endpoint,config);
  stage='fetch';const response=await fetch(subscription.endpoint,{method:'POST',redirect:'manual',headers:{Authorization:authorization,TTL:'86400',Urgency:'high','Content-Length':'0'},body:new Uint8Array(0),signal:AbortSignal.timeout(10000)});
  const error=response.ok?null:{name:'PushServiceRejected',detail:'HTTP '+response.status};
  const next={...subscription,lastAttempt:new Date().toISOString(),lastStatus:response.status,lastError:error,lastStage:'response'};
  if(response.status===404||response.status===410){await env.DB!.prepare("DELETE FROM records WHERE id=? AND kind='pair-push'").bind(row.id).run()}
  else await env.DB!.prepare("UPDATE records SET data=? WHERE id=? AND kind='pair-push'").bind(JSON.stringify(next),row.id).run();
  if(error)console.error('pair-push-failed',JSON.stringify({stage:'response',status:response.status}));
  return {accepted:response.ok,status:response.status,stage:'response',error};
 }catch(e){const error=safeError(e);console.error('pair-push-failed',JSON.stringify({stage,...error}));await env.DB!.prepare("UPDATE records SET data=? WHERE id=? AND kind='pair-push'").bind(JSON.stringify({...subscription,lastAttempt:new Date().toISOString(),lastStatus:0,lastStage:stage,lastError:error}),row.id).run();return {accepted:false,status:0,stage,error}}
}
export async function notifyOtherDevices(sender:{role:string;deviceId?:string},mode:'both'|'recipient'=PUSH_DELIVERY_MODE){
 try{const auth=await readRecord(AUTH_ID);const r=await env.DB!.prepare("SELECT id,data FROM records WHERE kind='pair-push' AND parent=? LIMIT 30").bind(ROOM).all<any>();const targets=r.results.filter(row=>{const p=JSON.parse(row.data);return p.version===auth?.version&&(p.expires===null||p.expires>Date.now())&&(mode==='both'||(p.role!==sender.role&&(!sender.deviceId||p.deviceId!==sender.deviceId)))});const results=await Promise.all(targets.map(deliverPush));return {mode,targets:targets.length,accepted:results.filter(x=>x.accepted).length,failed:results.filter(x=>!x.accepted).length,results};}catch(e){const error=safeError(e);console.error('pair-push-dispatch-failed',JSON.stringify(error));return {mode,targets:0,accepted:0,failed:0,error,results:[]}}
}
export async function pushId(endpoint:string){return 'pair-push-'+await hash(endpoint)}
// Await delivery so the message response reports real per-request failures.
export async function schedulePush(sender:{role:string;deviceId?:string}){return notifyOtherDevices(sender)}
