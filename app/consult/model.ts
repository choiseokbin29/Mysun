export const STEPS=['상담','배치 초안','현장 실측','구조 검토','인허가 검토','계통 확인','시공 준비','시공','사용전검사','완료'];
export const COSTS=[['modulePrice','모듈 단가 / 장'],['inverter','인버터 합계'],['structure','구조물·보강'],['demolition','철거·폐기'],['labor','시공 인건비'],['grid','계통·전기공사'],['design','설계·검토'],['other','기타']] as const;
export type Panel={id:string;x:number;y:number;turn:number;group?:string};
export type Layout={imageId:string;scale:number;moduleW:number;length:number;width:number;panels:Panel[];region:{x:number;y:number;w:number;h:number}|null;costs:Record<string,string>;vat:number;stage:string;note:string;title:string};
export const emptyLayout:Layout={imageId:'',scale:0,moduleW:730,length:2.384,width:1.303,panels:[],region:null,costs:Object.fromEntries(COSTS.map(([k])=>[k,''])),vat:10,stage:'상담',note:'',title:'첫 배치안'};
export function panelSize(l:Layout,p:Panel){const w=l.width/l.scale,h=l.length/l.scale;return p.turn===90?{w:h,h:w}:{w,h}}
export function inside(l:Layout,p:Panel){if(!(l.scale>0))return false;const s=panelSize(l,p);return p.x-s.w/2>=0&&p.x+s.w/2<=1000&&p.y-s.h/2>=0&&p.y+s.h/2<=700}
export function estimate(l:Layout){const count=l.panels.length,kw=count*l.moduleW/1000;const complete=COSTS.every(([k])=>l.costs[k]!==''&&Number.isFinite(Number(l.costs[k]))&&Number(l.costs[k])>=0);const supply=complete?COSTS.reduce((v,[k])=>v+Number(l.costs[k])*(k==='modulePrice'?count:1),0):null;return {count,kw,supply,vat:supply===null?null:supply*l.vat/100,total:supply===null?null:supply*(1+l.vat/100)}}
export function validateLayout(p:any):Layout{
 if(!p||typeof p.imageId!=='string'||p.imageId.length>100||!Number.isFinite(p.scale)||p.scale<0||p.scale>10||!Number.isFinite(p.moduleW)||p.moduleW<=0||p.moduleW>2000||!Number.isFinite(p.length)||p.length<.5||p.length>5||!Number.isFinite(p.width)||p.width<.5||p.width>3||![0,10].includes(p.vat)||!STEPS.includes(p.stage)||!Array.isArray(p.panels)||p.panels.length>500)throw Error('배치 설정을 확인하세요. 최대 500장입니다.');
 if(typeof p.title!=='string'||p.title.trim().length<1||p.title.length>100||typeof p.note!=='string'||p.note.length>2000)throw Error('배치안 제목과 설명을 확인하세요.');
 const panels:Panel[]=p.panels.map((x:any)=>{if(!x||typeof x.id!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(x.id)||!Number.isFinite(x.x)||!Number.isFinite(x.y)||![0,90].includes(x.turn))throw Error('패널 좌표를 확인하세요.');if(x.group!==undefined&&(typeof x.group!=='string'||!/^[a-zA-Z0-9-]{8,80}$/.test(x.group)))throw Error('배열을 확인하세요.');return {id:x.id,x:x.x,y:x.y,turn:x.turn,group:x.group}});
 if(new Set(panels.map(x=>x.id)).size!==panels.length)throw Error('패널 ID가 중복됐어요.');if(panels.length&&(!p.imageId||p.scale<=0||panels.some(x=>!inside(p,x))))throw Error('사진·축척·사진 영역 안의 패널 위치를 확인하세요.');
 const costs:Record<string,string>={};for(const [k] of COSTS){const v=p.costs?.[k];if(typeof v!=='string'||v.length>20||v!==''&&(!Number.isFinite(Number(v))||Number(v)<0||Number(v)>1e12))throw Error('비용은 원 단위로 입력하세요. 미확인 항목은 비워두세요.');costs[k]=v}
 let region=null;if(p.region){const {x,y,w,h}=p.region;if(![x,y,w,h].every(Number.isFinite)||x<0||y<0||w<=0||h<=0||x+w>1000||y+h>700)throw Error('검토 영역을 확인하세요.');region={x,y,w,h}}
 return {imageId:p.imageId,scale:p.scale,moduleW:p.moduleW,length:p.length,width:p.width,panels,region,costs,vat:p.vat,stage:p.stage,note:p.note,title:p.title.trim()};
}
