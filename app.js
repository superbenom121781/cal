'use strict';
const $=i=>document.getElementById(i),{url:URL0,key:KEY}=window.CONFIG;
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const pad=n=>String(n).padStart(2,'0'),iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const days=(a,b)=>Math.round((Date.UTC(b.getFullYear(),b.getMonth(),b.getDate())-Date.UTC(a.getFullYear(),a.getMonth(),a.getDate()))/864e5);
let ses=store.get('ses'),data=store.get('data')||{events:[],members:[]},sel=iso(new Date()),view=new Date(new Date().getFullYear(),new Date().getMonth(),1),edit=null,timer,refreshing=null,picUrl=null,picNo=0;
function say(t){$('msg').textContent=t;$('msg').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('msg').hidden=true,3500)}
function el(t,p,...k){const e=Object.assign(document.createElement(t),p);e.append(...k.filter(x=>x!=null));return e}

/* 서버 */
class Fail extends Error{constructor(s){super('요청 실패');this.status=s}}
async function auth(type,body){const r=await fetch(`${URL0}/auth/v1/token?grant_type=${type}`,{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw new Fail(r.status);const j=await r.json();ses={at:j.access_token,rt:j.refresh_token,exp:Date.now()+j.expires_in*1000,uid:j.user.id};store.set('ses',ses)}
const refresh=()=>refreshing||=auth('refresh_token',{refresh_token:ses.rt}).catch(e=>{if(e.status>=400&&e.status<500&&e.status!==429)logout();throw e}).finally(()=>refreshing=null);
async function api(path,method='GET',body,again){if(!ses)throw new Fail(401);if(ses.exp-Date.now()<60000)await refresh();
  const r=await fetch(`${URL0}/rest/v1/${path}`,{method,headers:{apikey:KEY,Authorization:`Bearer ${ses.at}`,'Content-Type':'application/json',Prefer:'return=representation'},body:body&&JSON.stringify(body)});
  if(r.status===401&&!again){await refresh();return api(path,method,body,true)}
  if(!r.ok)throw new Fail(r.status);const j=await r.json();if(method!=='GET'&&!j.length)throw new Fail(404);return j}
async function sync(loud){if(!ses)return;const who=ses.uid;try{const[events,members]=await Promise.all([api('events?select=*&order=date,time&limit=1000'),api('members?select=*')]);if(!ses||ses.uid!==who)return;
    data={events,members};store.set('data',data);draw()}catch(e){if(loud&&ses)say('인터넷 연결이 안 돼서 마지막으로 받은 일정을 보여주고 있어.')}}
async function write(f,ok){try{await f();say(ok);await sync();return true}catch(e){say(e.status===404?'이미 지워진 일정이야.':'저장 못 했어. 연결을 확인하고 다시 눌러줘.');if(e.status===404)sync();return false}}
function logout(){ses=null;edit=null;data={events:[],members:[]};store.set('ses',null);store.set('data',null);show()}

/* 화면 */
function show(){$('login').hidden=!!ses;$('cal').hidden=!ses;if(ses){draw();photo();sync(true)}}
const yearlyDay=(e,y)=>{const[,m,d]=e.date.split('-').map(Number);return new Date(y,m-1,Math.min(d,new Date(y,m,0).getDate()))};
const on=(e,s)=>e.date===s||(e.yearly&&s>e.date&&iso(yearlyDay(e,+s.slice(0,4)))===s);
function next(e){const t=parse(iso(new Date()));let d=parse(e.date);if(e.yearly&&d<t){d=yearlyDay(e,t.getFullYear());if(d<t)d=yearlyDay(e,t.getFullYear()+1)}return{d,n:days(t,d)}}
const nameOf=id=>data.members.find(m=>m.id===id)?.name||'';
function draw(){const y=view.getFullYear(),m=view.getMonth(),today=iso(new Date());$('ym').textContent=`${y}년 ${m+1}월`;
  const cells=[...'일월화수목금토'].map(x=>el('span',{textContent:x}));for(let i=0;i<view.getDay();i++)cells.push(el('div',{}));
  for(let d=1,n=new Date(y,m+1,0).getDate();d<=n;d++){const s=iso(new Date(y,m,d)),ev=data.events.filter(e=>on(e,s)),dots=el('i',{});
    ev.slice(0,3).forEach(e=>dots.append(el('u',{className:e.kind==='dday'?'d':e.by===ses?.uid?'':'b'})));
    cells.push(el('button',{type:'button',className:[s===sel?'sel':'',s===today?'today':'',new Date(y,m,d).getDay()?'':'sun'].join(' '),ariaLabel:`${m+1}월 ${d}일, 일정 ${ev.length}개`,onclick:()=>{sel=s;stop();draw()}},String(d),dots))}
  $('grid').replaceChildren(...cells);
  const sd=parse(sel);$('dt').textContent=`${sd.getMonth()+1}월 ${sd.getDate()}일 ${'일월화수목금토'[sd.getDay()]}요일`;
  const L=data.events.filter(e=>on(e,sel));$('list').replaceChildren(...(L.length?L.map(row):[el('li',{textContent:'아직 일정이 없어.'})]));
  const D=data.events.filter(e=>e.kind==='dday').map(e=>({e,...next(e)})).sort((a,b)=>(a.n<0)-(b.n<0)||Math.abs(a.n)-Math.abs(b.n));
  $('dd').replaceChildren(...(D.length?D.map(({e,d,n})=>el('li',{},el('div',{},e.title,el('small',{textContent:iso(d).replaceAll('-','.')+(e.yearly?' · 매년':'')})),el('strong',{textContent:n===0?'오늘':n>0?`D-${n}`:`${1-n}일째`}))):[el('li',{textContent:'날짜를 누르고 종류를 기념일로 바꿔서 추가해.'})]));
  if(document.activeElement!==$('name'))$('name').value=nameOf(ses?.uid)}
function row(e){let sure=false;const del=el('button',{type:'button',textContent:'삭제',onclick:async()=>{if(!sure){sure=true;del.textContent='정말?';setTimeout(()=>{sure=false;del.textContent='삭제'},3000);return}
    del.disabled=true;if(edit===e.id)stop();if(!await write(()=>api(`events?id=eq.${encodeURIComponent(e.id)}`,'DELETE'),'지웠어'))del.disabled=false}});
  return el('li',{},el('div',{},e.title,el('small',{textContent:[e.time?.slice(0,5),nameOf(e.by),e.yearly?'매년':''].filter(Boolean).join(' · ')})),
    el('button',{type:'button',textContent:'수정',onclick:()=>{edit=e.id;$('title').value=e.title;$('kind').value=e.kind;$('time').value=e.time?.slice(0,5)||'';$('yearly').checked=e.yearly;$('save').textContent='수정 저장';$('cancel').hidden=false;$('title').focus()}}),del)}
function stop(){edit=null;$('ef').reset();$('save').textContent='추가';$('cancel').hidden=true}
$('cancel').onclick=stop;
$('ef').onsubmit=async v=>{v.preventDefault();const title=$('title').value.trim();if(!title)return;const id=edit,b={kind:$('kind').value,title,time:$('time').value||null,yearly:$('yearly').checked};if(!id)b.date=sel;
  $('save').disabled=true;if(await write(()=>id?api(`events?id=eq.${encodeURIComponent(id)}`,'PATCH',b):api('events','POST',b),'저장했어'))stop();$('save').disabled=false};
$('nf').onsubmit=v=>{v.preventDefault();const name=$('name').value.trim();if(name){$('name').blur();write(()=>api(`members?id=eq.${ses.uid}`,'PATCH',{name}),'이름 바꿨어')}};
$('lf').onsubmit=async v=>{v.preventDefault();const b=v.target.querySelector('button');b.disabled=true;try{await auth('password',{email:$('email').value.trim(),password:$('pw').value});$('pw').value='';show()}catch(e){say(e.status===400?'이메일이나 비밀번호가 달라.':e.status===429?'너무 여러 번 시도했어. 잠깐 뒤에 다시 해줘.':'연결이 안 돼. 잠깐 뒤에 다시 해줘.')}b.disabled=false};
$('out').onclick=()=>{const t=ses?.at;if(t)fetch(`${URL0}/auth/v1/logout?scope=local`,{method:'POST',headers:{apikey:KEY,Authorization:`Bearer ${t}`}}).catch(()=>{});logout()};
const move=n=>{view=new Date(view.getFullYear(),view.getMonth()+n,1);const t=new Date();sel=iso(view.getFullYear()===t.getFullYear()&&view.getMonth()===t.getMonth()?t:view);stop();draw();photo()};
$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);

/* 달력 사진: 이 폰의 브라우저에만 저장 */
const idb=(mode,f)=>new Promise((ok,no)=>{const q=indexedDB.open('couple-cal',1);q.onupgradeneeded=()=>q.result.createObjectStore('pic');q.onerror=()=>no(q.error);q.onsuccess=()=>{const t=q.result.transaction('pic',mode),r=f(t.objectStore('pic'));t.oncomplete=()=>{q.result.close();ok(r.result)};t.onerror=t.onabort=()=>{q.result.close();no(t.error)}}});
const mk=()=>iso(view).slice(0,7);
async function photo(){const n=++picNo;let b=null;try{b=await idb('readonly',s=>s.get(mk()))}catch{}if(n!==picNo)return;if(picUrl)URL.revokeObjectURL(picUrl);picUrl=b?URL.createObjectURL(b):null;$('pic').hidden=!b;if(b)$('pic').src=picUrl;else $('pic').removeAttribute('src')}
$('pf').onchange=async v=>{const f=v.target.files[0],k=mk();v.target.value='';if(!f)return;const u=URL.createObjectURL(f);try{const i=new Image();i.src=u;await i.decode();const r=Math.min(1,1800/Math.max(i.naturalWidth,i.naturalHeight)),c=document.createElement('canvas');c.width=i.naturalWidth*r;c.height=i.naturalHeight*r;c.getContext('2d').drawImage(i,0,0,c.width,c.height);
    const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.88));c.width=c.height=0;if(!b)throw 0;await idb('readwrite',s=>s.put(b,k));photo()}catch{say('이 사진은 저장하지 못했어. 다른 사진으로 해줘.')}finally{URL.revokeObjectURL(u)}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});setInterval(()=>{if(!document.hidden)sync()},30000);
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js');
show();
