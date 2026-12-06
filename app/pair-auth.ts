import {env} from 'cloudflare:workers';
import {cookies} from 'next/headers';
export const AUTH_ID='pair-password-auth';
export const SESSION_COOKIE='__Host-pair';
export const OWNER_EMAIL='a01050451732@gmail.com';
export async function readRecord(id:string){const r=await env.DB!.prepare('SELECT data FROM records WHERE id=?').bind(id).first<{data:string}>();return r?JSON.parse(r.data):null;}
export async function writeRecord(id:string,kind:string,data:any){await env.DB!.prepare("INSERT INTO records(id,owner,kind,parent,data,created) VALUES(?,'pair-auth',?,'pair-room-v1',?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data").bind(id,kind,JSON.stringify(data),new Date().toISOString()).run();}
export const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,'0')).join('');
export async function hash(t:string){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));}
export async function passwordHash(password:string,salt:string){const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:100000,salt:new TextEncoder().encode(salt)},key,256));}
export function equal(a:string,b:string){let v=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)v|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return v===0;}
export async function session(){const raw=(await cookies()).get(SESSION_COOKIE)?.value;if(!raw)return null;const a=await readRecord(AUTH_ID);if(!a)return null;const s=await readRecord('pair-session-'+await hash(raw));return s&&(s.expires===null||s.expires>Date.now())&&s.version===a.version?s:null;}
export async function createSession(role:string,version:string,deviceId?:string){const token=crypto.randomUUID()+crypto.randomUUID();await writeRecord('pair-session-'+await hash(token),'pair-session',{role,version,deviceId,expires:null});return token;}
