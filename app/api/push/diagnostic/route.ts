import {env} from 'cloudflare:workers';
import {hash,equal} from '../../../pair-auth';
import {notifyOtherDevices} from '../../../pair-push';
export async function POST(req:Request){try{const c=JSON.parse((env as any).PAIR_PUSH_DIAGNOSTIC||'null');if(!c||c.expires<Date.now())return Response.json({}, {status:404});const given=req.headers.get('authorization')||'';if(!equal(await hash(given),await hash('Bearer '+c.token)))return Response.json({}, {status:403});const result=await notifyOtherDevices({role:'diagnostic'},'both');return Response.json(result,{headers:{'Cache-Control':'no-store'}})}catch{return Response.json({}, {status:500})}}
