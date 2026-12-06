const fs=require('fs'),path=require('path'),Module=require('module'),ts=require('typescript'),assert=require('node:assert/strict');
function compile(file,extra={}){const p=path.resolve(file),m=new Module(p);m.require=id=>extra[id]||require(id);m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,p);return m.exports}
(async()=>{
global.window={};for(const k of ['localStorage','sessionStorage'])Object.defineProperty(window,k,{get(){throw Error('Storage denied')}});
const storage=compile('app/safe-storage.ts');storage.safeLocal.setItem('pair-device','device');assert.equal(storage.safeLocal.getItem('pair-device'),'device');storage.safeSession.setItem('pair-locked','1');storage.safeSession.removeItem('pair-locked');assert.equal(storage.safeSession.getItem('pair-locked'),null);
const react={useEffect:()=>{},useRef:v=>({current:v}),useState:v=>[v,()=>{}]};const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};const browser=compile('app/browser-entry.tsx',{react,'react/jsx-runtime':jsx,'lucide-react':{}});const child={login:true};assert.equal(browser.default({children:child}),child);
let effects=[],updates=[],calls=[];react.useEffect=f=>effects.push(f);react.useState=v=>[v,n=>updates.push(n)];global.fetch=async(url)=>{calls.push(url);return Response.json({configured:true,authenticated:false})};
window.addEventListener=()=>{};window.removeEventListener=()=>{};
const gate=compile('app/password-gate.tsx',{react,'react/jsx-runtime':jsx,'lucide-react':{},'./pair-chat':()=>null,'./browser-entry':browser,'./safe-storage':storage});gate.default();effects[0]();for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));assert.ok(calls.includes('/api/auth'));assert.ok(updates.some(x=>x?.configured===true));
console.log('PASS: blocked browser storage cannot stop auth loading; login mounts immediately without in-app Chrome wall; manual lock preference supports fallback.');
})().catch(e=>{console.error(e);process.exit(1)});
