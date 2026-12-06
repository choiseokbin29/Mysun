'use client';
import {useEffect,useState} from 'react';
import {ExternalLink,Copy,Smartphone,MessageCircle} from 'lucide-react';
export const CHROME_STORE='https://play.google.com/store/apps/details?id=com.android.chrome';
export function chromeIntent(origin:string){const u=new URL('/',origin);if(u.protocol!=='https:'&&u.protocol!=='http:')throw Error('Invalid origin');return `intent://${u.host}/#Intent;scheme=${u.protocol.slice(0,-1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(CHROME_STORE)};end`;}
export function BrowserHelp({expanded=false}:{expanded?:boolean}){
 const [url,setUrl]=useState(''),[android,setAndroid]=useState(false),[note,setNote]=useState('');
 useEffect(()=>{setUrl(location.origin+'/');setAndroid(/Android/i.test(navigator.userAgent))},[]);
 async function copy(){try{await navigator.clipboard.writeText(url);setNote('주소를 복사했어요. Chrome 주소창에 붙여넣으세요.')}catch{setNote('아래 주소를 길게 눌러 복사한 뒤 Chrome에 붙여넣으세요.')}}
 const body=<><p>카카오톡 대신 Chrome에서 열고, 홈 화면에 바로가기를 추가해 사용하세요.</p><div className="browser-actions">{url&&android&&<a className="browser-primary" href={chromeIntent(url)}><ExternalLink size={17}/> Chrome으로 열기</a>}<button type="button" className="browser-copy" disabled={!url} onClick={copy}><Copy size={16}/> 메신저 주소 복사</button><a className="browser-download" href={CHROME_STORE} target="_blank" rel="noreferrer">Chrome 설치 / 업데이트</a></div>{url&&<input className="browser-address" aria-label="메신저 주소" readOnly value={url}/>}<ol><li>Chrome에서 메신저 주소를 엽니다.</li><li>비밀번호로 접속하고 각자 ①·② 프로필을 선택합니다.</li><li>Chrome의 <b>⋮ → 설치 및 바로가기 만들기 → 바로가기 만들기</b>를 누릅니다. 버전에 따라 ‘홈 화면에 추가’로 표시됩니다.</li><li>이름을 ‘우리 사이’로 정하고 추가합니다.</li></ol><small>Chrome으로 옮기면 비밀번호를 한 번 다시 입력할 수 있어요. 열기 버튼이 막히면 주소를 복사해 Chrome에 직접 붙여넣으세요.</small>{note&&<p className="browser-note" role="status">{note}</p>}</>;
 return expanded?<section className="browser-help expanded">{body}</section>:<details className="browser-help"><summary><Smartphone size={16}/> Chrome으로 열기 · 홈 화면에 추가</summary>{body}</details>
}
// Browser guidance remains available on the login/settings screens; it must not block login.
export default function BrowserEntry({children}:{children:React.ReactNode}){return children;}
