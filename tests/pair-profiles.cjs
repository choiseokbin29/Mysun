const fs=require('fs'),path=require('path'),Module=require('module'),ts=require('typescript'),assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const root=path.resolve(__dirname,'..'),db=new DatabaseSync(':memory:');db.exec('CREATE TABLE records(id TEXT PRIMARY KEY,owner TEXT,kind TEXT,parent TEXT,data TEXT,created TEXT)');let token='',user={userId:'test-owner',email:'a01050451732@gmail.com'};
const env={DB:{prepare(sql){
 let args=[];
 return {
 bind(...v){args=v;return this},
 async first(){return db.prepare(sql).get(...args)||null},
 async all(){return {results:db.prepare(sql).all(...args)}},
 async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}
 };
}}};
function compile(file,extra={}){const p=path.join(root,file),m=new Module(p);m.require=id=>id==='cloudflare:workers'?{env}:id==='next/headers'?{cookies:async()=>({get:()=>token?{value:token}:undefined})}:id.includes('chatgpt-auth')?{getChatGPTUser:async()=>user}:extra[id]||require(id);m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,p);return m.exports}
const receipts=compile('app/pair-receipts.ts');
const core=compile('app/pair-auth.ts'),auth=compile('app/api/auth/route.ts',{'../../pair-auth':core}),chat=compile('app/api/chat/route.ts',{'../../pair-auth':core,'../../pair-receipts':receipts,'../../pair-push':{schedulePush:async()=>{}}});
function req(body,api='auth'){return new Request('https://pair.test/api/'+api,{method:'POST',headers:{origin:'https://pair.test','Content-Type':'application/json'},body:JSON.stringify(body)})}
const post=b=>auth.POST(req(b)),keep=r=>{token=r.headers.get('set-cookie').split(';')[0].split('=')[1]};
(async()=>{
assert.equal((await post({action:'switch-profile',role:'partner'})).status,401);
let r=await post({action:'setup',password:'isolated-test-only-password'});assert.equal(r.status,200);keep(r);const phoneA=token;user=null;
r=await post({action:'login',password:'isolated-test-only-password',role:'owner'});assert.equal(r.status,200);keep(r);const wrongPhoneB=token;
assert.equal((await post({action:'switch-profile',role:'bad'})).status,400);
r=await post({action:'switch-profile',role:'partner'});assert.equal(r.status,200);keep(r);const phoneB=token;assert.equal((await core.session()).role,'partner');token=wrongPhoneB;assert.equal(await core.session(),null);
token=phoneA;assert.equal((await core.session()).role,'owner');assert.equal((await(await auth.GET()).json()).role,'owner');r=await chat.POST(req({action:'send',text:'OWNER TEST',clientId:'owner-test-id-00001'},'chat'));assert.equal(r.status,200);
token=phoneB;r=await chat.POST(req({action:'send',text:'PARTNER TEST',clientId:'partner-test-id-0001'},'chat'));assert.equal(r.status,200);let b=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.equal(b.role,'partner');assert.equal(b.messages.length,2);assert.equal(b.messages.filter(m=>m.sender===b.role).length,1);assert.equal(b.messages.filter(m=>m.sender!==b.role).length,1);
token=phoneA;let a=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.equal(a.role,'owner');assert.equal(a.messages.filter(m=>m.sender===a.role).length,1);assert.equal(a.messages.filter(m=>m.sender!==a.role).length,1);assert.equal(db.prepare("SELECT COUNT(*) n FROM records WHERE kind='pair-message'").get().n,2);
// Reading must change the other phone's receipt and clear incoming unread count.
assert.equal(a.unreadCount,1);assert.equal(b.unreadCount,1);
const ownerMessage=b.messages.find(m=>m.sender==='owner');token=phoneB;
assert.equal((await chat.POST(req({action:'seen',messageId:ownerMessage.id},'chat'))).status,200);
b=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.equal(b.unreadCount,0);
token=phoneA;a=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();const partnerRead=a.reads.find(x=>x.role==='partner');assert.ok(partnerRead.messageTime>=ownerMessage.created);
const partnerMessage=a.messages.find(m=>m.sender==='partner');await chat.POST(req({action:'seen',messageId:partnerMessage.id},'chat'));
a=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.equal(a.unreadCount,0);
console.log('PASS: each incoming count starts at 1; recipient seen clears it; other profile receives the read cursor for sent-message receipts.');
token=phoneB;r=await post({action:'switch-profile',role:'owner'});assert.equal(r.status,200);keep(r);assert.equal((await core.session()).role,'owner');token=phoneA;assert.equal((await core.session()).role,'owner');
// Regression: two phones intentionally use the SAME role. Device identity must still split directions and receipts.
token=phoneA;assert.equal((await post({action:'bind-device',device:'a'.repeat(32)})).status,200);
r=await post({action:'login',password:'isolated-test-only-password',role:'owner'});keep(r);const sameRolePhone=token;assert.equal((await post({action:'bind-device',device:'b'.repeat(32)})).status,200);
token=phoneA;const msgId=(await(await chat.POST(req({action:'send',text:'DEVICE A',clientId:'device-a-test-00001'},'chat'))).json()).id;
token=sameRolePhone;let viewB=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.equal(viewB.role,'owner');assert.equal(viewB.messages.find(m=>m.id===msgId).isOwn,false);assert.equal(viewB.unreadCount,2);
assert.equal((await chat.POST(req({action:'seen',messageId:msgId},'chat'))).status,200);
viewB=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.equal(viewB.unreadCount,0);
token=phoneA;let viewA=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.equal(viewA.messages.find(m=>m.id===msgId).isOwn,true);assert.equal(viewA.messages.find(m=>m.id===msgId).readByOther,true);
token=sameRolePhone;const replyId=(await(await chat.POST(req({action:'send',text:'DEVICE B',clientId:'device-b-test-00001'},'chat'))).json()).id;
token=phoneA;viewA=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.equal(viewA.messages.find(m=>m.id===replyId).isOwn,false);assert.equal(viewA.unreadCount,2);await chat.POST(req({action:'seen',messageId:replyId},'chat'));
token=sameRolePhone;viewB=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.equal(viewB.messages.find(m=>m.id===replyId).isOwn,true);assert.equal(viewB.messages.find(m=>m.id===replyId).readByOther,true);
assert.equal(receipts.readByOther({id:'b',created:'same',senderDevice:'x'},[{deviceId:'y',messageTime:'same',messageId:'a'}]),false);assert.equal(receipts.readByOther({id:'a',created:'same',senderDevice:'x'},[{deviceId:'y',messageTime:'same',messageId:'b'}]),true);assert.equal(receipts.readByOther({id:'a',created:'same',senderDevice:'x'},[{deviceId:'x',messageTime:'same',messageId:'z'}]),false);
console.log('PASS: SAME-PROFILE two-phone regression: device A/B own/incoming split, incoming count, reciprocal seen receipt, same-millisecond ordering and self-read exclusion.');
console.log('PASS: unauthenticated switch denied; invalid role denied; two independent phone sessions; switch replaces only current token; owner/partner messages persist and each side sees one own/one incoming; old messages untouched. Isolated DB only.');
// Deletion removes content, synchronizes both devices, excludes search and keeps auth intact.
const authBefore=db.prepare("SELECT COUNT(*) n FROM records WHERE kind LIKE '%session%'").get().n;
assert.equal((await chat.POST(req({action:'delete-message',messageId:msgId},'chat'))).status,200);
let deleted=JSON.parse(db.prepare('SELECT data FROM records WHERE id=?').get(msgId).data);assert.equal(deleted.type,'deleted');assert.equal(deleted.text,'');assert.equal(deleted.clientId,undefined);
token=phoneA;let cleared=await(await chat.GET(new Request('https://pair.test/api/chat'))).json();assert.ok(cleared.deletedIds.includes(msgId));assert.equal(cleared.messages.find(m=>m.id===msgId).type,'deleted');
let searched=await(await chat.GET(new Request('https://pair.test/api/chat?q=DEVICE%20A'))).json();assert.equal(searched.messages.length,0);
assert.equal((await chat.POST(req({action:'delete-message',messageId:msgId},'chat'))).status,200);
assert.equal((await chat.POST(req({action:'delete-message',messageId:'pair-config'},'chat'))).status,404);
assert.equal(db.prepare("SELECT COUNT(*) n FROM records WHERE kind LIKE '%session%'").get().n,authBefore);
// Shared story shelf persists outside chat and both profiles can reopen it.
const storyId='pair-story-'+crypto.randomUUID(),novel='자기를 위한 이야기.\n다음 문단입니다.\n'.repeat(6000);
let sr=await chat.POST(req({action:'save-story',id:storyId,title:'테스트 소설',chapter:'1화',text:novel},'chat'));assert.equal(sr.status,200);
let shelf=await(await chat.GET(new Request('https://pair.test/api/chat?stories=1'))).json();assert.equal(shelf.stories[0].title,'테스트 소설');assert.equal(shelf.stories[0].text,undefined);
r=await post({action:'login',password:'isolated-test-only-password',role:'partner'});assert.equal(r.status,200);keep(r);let reopened=await(await chat.GET(new Request('https://pair.test/api/chat?story='+storyId))).json();assert.equal(reopened.story.text,novel);assert.equal(reopened.story.chapter,'1화');
assert.equal((await chat.POST(req({action:'save-story',id:storyId,title:'테스트 소설',chapter:'2화',text:'수정 본문'},'chat'))).status,200);
reopened=await(await chat.GET(new Request('https://pair.test/api/chat?story='+storyId))).json();assert.equal(reopened.story.text,'수정 본문');assert.equal(db.prepare("SELECT COUNT(*) n FROM records WHERE kind='pair-story'").get().n,1);
assert.equal((await chat.POST(req({action:'save-story',id:storyId,title:'테스트',text:'가'.repeat(300001)},'chat'))).status,400);
const validToken=token;token='';assert.equal((await chat.GET(new Request('https://pair.test/api/chat?stories=1'))).status,403);assert.equal((await chat.GET(new Request('https://pair.test/api/chat?story='+storyId))).status,403);assert.equal((await chat.POST(req({action:'save-story',id:storyId,title:'테스트',text:'본문'},'chat'))).status,403);token=validToken;
const foreignStory=new Request('https://pair.test/api/chat',{method:'POST',headers:{origin:'https://evil.test','Content-Type':'application/json'},body:JSON.stringify({action:'save-story',id:storyId,title:'외부',text:'본문'})});assert.equal((await chat.POST(foreignStory)).status,403);
console.log('PASS: shared shelf create/list/reopen/update, Korean paragraphs, length limit, session and origin checks.');
const savedToken=token;token='';assert.equal((await chat.POST(req({action:'delete-message',messageId:replyId},'chat'))).status,403);token=savedToken;
const bad=new Request('https://pair.test/api/chat',{method:'POST',headers:{origin:'https://evil.test','Content-Type':'application/json'},body:JSON.stringify({action:'delete-message',messageId:replyId})});assert.equal((await chat.POST(bad)).status,403);
let removedKeys=[];env.BUCKET={delete:async key=>removedKeys.push(key)};
for(const kind of ['photo','file']){const aid='delete-'+kind;const mid='message-'+aid;const value={sender:'owner',senderDevice:'test',type:kind,[kind==='photo'?'photoId':'fileId']:aid,text:'',name:'private-name'};db.prepare("INSERT INTO records VALUES(?,?,?,?,?,?)").run(aid,'pair-owner','pair-'+kind,'pair-room-v1','{}','2026');db.prepare("INSERT INTO records VALUES(?,?,?,?,?,?)").run(mid,'pair-owner','pair-message','pair-room-v1',JSON.stringify(value),'2026');assert.equal((await chat.POST(req({action:'delete-message',messageId:mid},'chat'))).status,200);assert.equal(db.prepare('SELECT id FROM records WHERE id=?').get(aid),undefined);assert.equal(JSON.parse(db.prepare('SELECT data FROM records WHERE id=?').get(mid).data).name,undefined);}
assert.deepEqual(removedKeys,['pair/delete-photo','pair/files/delete-file']);
const authConfig=await core.readRecord(core.AUTH_ID);token=await core.createSession('owner',authConfig.version);const clock=Date.now;Date.now=()=>clock()+50*365*86400000;assert.equal((await core.session()).role,'owner');Date.now=clock;await core.writeRecord(core.AUTH_ID,'pair-auth',{...authConfig,version:'revoked-test'});assert.equal(await core.session(),null);await core.writeRecord(core.AUTH_ID,'pair-auth',authConfig);console.log('PASS: no time-based session expiry; password-version revocation still ends sessions.');
console.log('PASS: deletion auth/origin, text/search removal, two-device synchronization, idempotency, file/photo cleanup and configuration protection.');
})().catch(e=>{console.error(e);process.exit(1)});
