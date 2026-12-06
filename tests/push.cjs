const fs=require('fs'),path=require('path'),Module=require('module'),ts=require('typescript'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..'),db=new DatabaseSync(':memory:');db.exec('CREATE TABLE records(id TEXT PRIMARY KEY,owner TEXT,kind TEXT,parent TEXT,data TEXT,created TEXT)');
let current=null,calls=[],httpStatus=201,authVersion='v1';
const env={DB:{prepare(sql){
 let args=[];return {
 bind(...v){args=v;return this},
 async first(){return db.prepare(sql).get(...args)||null},
 async all(){return {results:db.prepare(sql).all(...args)}},
 async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}
 };
}}};
env.DB.batch=async statements=>{for(const s of statements)await s.run()};
const auth={session:async()=>current,AUTH_ID:'auth',readRecord:async()=>({version:authVersion}),hash:async s=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex')};
function compile(file,extra={}){const p=path.join(root,file),m=new Module(p);m.require=id=>id==='cloudflare:workers'?{env}:extra[id]||require(id);m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p);return m.exports}
const push=compile('app/pair-push.ts',{'./pair-auth':auth}),api=compile('app/api/push/route.ts',{'../../pair-auth':auth,'../../pair-push':push});
const unread=compile('app/pair-unread.ts'),badge=compile('app/api/push/badge/route.ts',{'../../../pair-auth':auth,'../../../pair-unread':unread});
const badgePost=(token,origin='https://pair.test')=>badge.POST(new Request('https://pair.test/api/push/badge',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({token})}));
const post=b=>api.POST(new Request('https://pair.test/api/push',{method:'POST',headers:{origin:'https://pair.test','Content-Type':'application/json'},body:JSON.stringify(b)}));
(async()=>{
const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);const jwk=await crypto.subtle.exportKey('jwk',keys.privateKey),raw=await crypto.subtle.exportKey('raw',keys.publicKey);env.PAIR_WEB_PUSH_VAPID=JSON.stringify({privateKeyJwk:jwk,publicKey:Buffer.from(raw).toString('base64url'),subject:'https://pair.test'});
const authorization=await push.pushAuthorization('https://fcm.googleapis.com/fcm/send/test',push.pushConfig());const jwt=authorization.match(/^vapid t=([^,]+)/)[1],parts=jwt.split('.');assert.equal(JSON.parse(Buffer.from(parts[1],'base64url')).aud,'https://fcm.googleapis.com');assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},keys.publicKey,Buffer.from(parts[2],'base64url'),new TextEncoder().encode(parts[0]+'.'+parts[1])),true);
assert.equal(push.allowedPushEndpoint('https://fcm.googleapis.com.attacker.test/a'),false);assert.equal(push.allowedPushEndpoint('http://127.0.0.1/a'),false);assert.equal(push.allowedPushEndpoint('https://fcm.googleapis.com:444/a'),false);
assert.equal((await api.GET()).status,401);assert.equal((await post({action:'subscribe'})).status,401);current={role:'owner',deviceId:'device-a',version:'v1',expires:null};assert.equal((await post({action:'subscribe',subscription:{endpoint:'https://example.com/test'}})).status,400);
const endpointA='https://fcm.googleapis.com/fcm/send/device-a',endpointB='https://fcm.googleapis.com/fcm/send/device-b';assert.equal((await post({action:'subscribe',subscription:{endpoint:endpointA}})).status,200);assert.equal((await(await api.GET()).json()).enabled,true);current={...current,role:'partner',deviceId:'device-b'};await post({action:'subscribe',subscription:{endpoint:endpointB}});
global.fetch=async(url,options)=>{calls.push({url,options});return new Response('',{status:httpStatus})};await push.notifyOtherDevices({role:'owner',deviceId:'device-a'},'recipient');assert.equal(calls.length,1);assert.equal(calls[0].url,endpointB);assert.equal(calls[0].options.body.byteLength,0);assert.ok(calls[0].options.headers.Authorization.startsWith('vapid t='));assert.equal(calls[0].options.redirect,'manual');
// A PC with a third device ID must still route by person, not send back to the owner's phone.
let direction=await push.notifyOtherDevices({role:'partner',deviceId:'partner-pc'});assert.equal(direction.targets,1);assert.equal(calls.at(-1).url,endpointA);
direction=await push.notifyOtherDevices({role:'owner',deviceId:'owner-pc'});assert.equal(direction.targets,1);assert.equal(calls.at(-1).url,endpointB);
const beforeBoth=calls.length;const both=await push.notifyOtherDevices({role:'owner',deviceId:'device-a'},'both');assert.equal(both.targets,2);assert.equal(both.accepted,2);assert.equal(calls.length-beforeBoth,2);
assert.equal((await post({action:'test'})).status,200);assert.equal((await post({action:'test'})).status,429);const state=await(await api.GET()).json();assert.equal(state.lastStatus,201);await post({action:'subscribe',subscription:{endpoint:endpointB}});assert.equal((await(await api.GET()).json()).lastStatus,201);assert.equal(JSON.stringify(state).includes('privateKey'),false);assert.equal(JSON.stringify(state).includes(endpointB),false);
// Count-only credential works without a login cookie, but cannot read messages.
const reg=await(await post({action:'subscribe',subscription:{endpoint:endpointB}})).json();assert.match(reg.badgeToken,/^[a-f0-9]{64}$/);const subscriber=JSON.parse(db.prepare("SELECT data FROM records WHERE id=?").get(await push.pushId(endpointB)).data);assert.notEqual(subscriber.badgeTokenHash,reg.badgeToken);
for(const [id,device] of [['m1','device-a'],['m2','device-a'],['mine','device-b']])db.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run(id,'pair-owner','pair-message','pair-room-v1',JSON.stringify({type:'text',text:'private body',sender:'owner',senderDevice:device}),'2026-01-01');
const saved=current;current=null;let counted=await(await badgePost(reg.badgeToken)).json();assert.deepEqual(counted,{unread:2});assert.equal((await badgePost('f'.repeat(64))).status,403);assert.equal((await badgePost(reg.badgeToken,'https://evil.test')).status,403);
db.prepare('INSERT INTO records VALUES(?,?,?,?,?,?)').run('pair-read-device-device-b','pair-owner','pair-read','pair-room-v1',JSON.stringify({messageTime:'2026-01-01',messageId:'m2'}),'2026');assert.deepEqual(await(await badgePost(reg.badgeToken)).json(),{unread:0});authVersion='changed';assert.equal((await badgePost(reg.badgeToken)).status,403);authVersion='v1';current=saved;
const sameToken=await(await post({action:'subscribe',subscription:{endpoint:endpointB},badgeToken:reg.badgeToken})).json();assert.equal(sameToken.badgeToken,reg.badgeToken);assert.equal((await badgePost(reg.badgeToken)).status,200);
const replaced=await(await post({action:'subscribe',subscription:{endpoint:endpointB}})).json();assert.equal((await badgePost(reg.badgeToken)).status,403);assert.equal((await badgePost(replaced.badgeToken)).status,200);
console.log('PASS: unread badge 2→0 without login cookie; scoped hashed token, rotation, origin and password-version revocation; no message contents returned.');
httpStatus=410;await push.notifyOtherDevices({role:'owner',deviceId:'device-a'},'recipient');assert.equal((await(await api.GET()).json()).enabled,false);
current={...current,deviceId:'device-a'};await post({action:'disable'});assert.equal(db.prepare("SELECT COUNT(*) n FROM records WHERE kind='pair-push'").get().n,0);
console.log('PASS: ES256 VAPID signature verified, endpoint allowlist, authenticated device-scoped subscriptions, same-role other-device delivery, zero private payload, self exclusion, test throttling, expired endpoint cleanup, disable and no secret/endpoint response exposure. Mock push service only.');
})().catch(e=>{console.error(e);process.exit(1)});
