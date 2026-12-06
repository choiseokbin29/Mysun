import {env} from 'cloudflare:workers';
import {cookies} from 'next/headers';
import {getChatGPTUser} from '../chatgpt-auth';
export const COOKIE='__Host-consult';
export const db=()=>env.DB!;
export const stamp=()=>new Date().toISOString();
export async function digest(v:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))).map(v=>v.toString(16).padStart(2,'0')).join('')}
export const secret=()=>crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
export async function manager(){const u=await getChatGPTUser();return u?.email.toLowerCase()==='a01050451732@gmail.com'?u:null}
export async function row(id:string,kind:string){const r=await db().prepare('SELECT id,owner,data,created FROM records WHERE id=? AND kind=?').bind(id,kind).first<any>();return r?{...r,value:JSON.parse(r.data)}:null}
export async function access(room:any){const u=await manager();if(u&&room.owner===u.userId)return {role:'manager',name:'담당자',sessionId:'manager',approved:true};const c=(await cookies()).get(COOKIE)?.value;if(!c||!/^[a-f0-9]{64}$/.test(c))return null;const s=await row('consult-session-'+await digest(c),'consult-session');if(!s||s.value.roomId!==room.id||s.value.expires<Date.now()||s.value.inviteVersion!==room.value.inviteVersion)return null;return {role:'customer',name:s.value.name,sessionId:s.id,approved:s.value.approved===true};}
export function publicRoom(room:any){const {name,address,capacity,revision,currentVersion,stage}=room.value;return {id:room.id,name,address,capacity,revision,currentVersion,stage};}
