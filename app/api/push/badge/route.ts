import {env} from 'cloudflare:workers';
import {AUTH_ID,readRecord,hash} from '../../../pair-auth';
import {unreadForDevice} from '../../../pair-unread';
export const dynamic='force-dynamic';
const reply=(data:any,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
// A scoped, revocable token exposes only this device's unread count, never messages.
// It works while the password gate is locked and its login cookie has been cleared.
export async function POST(req:Request){try{
 if(req.headers.get('origin')&&req.headers.get('origin')!==new URL(req.url).origin)return reply({},403);
 const body=await req.text();if(body.length>256)return reply({},400);const {token}=JSON.parse(body);
 if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return reply({},403);
 const row=await env.DB!.prepare("SELECT data FROM records WHERE kind='pair-push' AND parent='pair-room-v1' AND json_extract(data,'$.badgeTokenHash')=? LIMIT 1").bind(await hash(token)).first<{data:string}>();
 if(!row)return reply({},403);const p=JSON.parse(row.data),auth=await readRecord(AUTH_ID);
 if(!p.deviceId||p.version!==auth?.version||(p.expires!==null&&!(p.expires>Date.now())))return reply({},403);
 return reply({unread:await unreadForDevice(p.deviceId,p.role)});
}catch{return reply({},400)}}
