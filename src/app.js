(() => {
// ---------- 資料：115 學年度第 1 學期全校修課資料表 ----------
const RAW=JSON.parse(document.getElementById('course-data').textContent);
// 課程列表的更新日期（原型暫用建置日，正式版由資料表帶入）
const DATA_UPDATED='2026/11/14';
const TIMES=['08:10–09:00','09:10–10:00','10:10–11:00','11:10–12:00','12:40–13:30','13:40–14:30','14:40–15:30','15:40–16:30','16:40–17:30','17:40–18:30','18:35–19:25','19:30–20:20','20:25–21:15','21:20–22:10'];
const DAYN=['','一','二','三','四','五','六','日'];
const DEPTN={'11':'護理系','13':'高齡健康照護系','1C':'助產及婦女健康照護系','1D':'醫護教育暨數位學習系','20':'健康科技學院','21':'健康事業管理系','22':'資訊管理系','23':'休閒產業與健康促進系','24':'長期照護系','25':'語言治療與聽力學系','31':'嬰幼兒保育系','32':'運動保健系','33':'生死與健康心理諮商系','41':'高齡健康照護系（技優）','42':'人工智慧與健康大數據研究所（學士）','43':'人工智慧與健康大數據研究所'};
const SYSN={'1':'二專','2':'二技','3':'二技（三年制）','4':'四技','5':'學士後','6':'碩士班','7':'博士班','8':'學位學程','9':'學士後'};
const COURSES=RAW.map((r,i)=>{const [code,grp,cls,name,en,dept,grade,type,cr,n,wk,hr,teach,meets,note,abs]=r;
  return {id:'c'+i,code,grp,cls,name,en,dept,grade,type,credits:cr,n,wk,hr,teach,meets,note,abs,
    deptName:DEPTN[dept.slice(0,2)]||('系所 '+dept),sys:SYSN[dept[3]]||'其他',
    keys:meets.flatMap(([d,ps])=>ps.map(p=>d+'-'+p))};});
const byId=Object.fromEntries(COURSES.map(c=>[c.id,c]));
const DEPTS=[...new Set(COURSES.map(c=>c.deptName))];
const runs=ps=>{const s=[...ps].sort((a,b)=>a-b),o=[];let a=s[0],b=s[0];for(const p of s.slice(1)){if(p===b+1)b=p;else{o.push([a,b]);a=b=p}}o.push([a,b]);return o};
const meetText=([d,ps])=>`週${DAYN[d]} `+runs(ps).map(([a,b])=>a===b?a:a+'–'+b).join('、')+' 節';
const timeText=c=>c.meets.length?c.meets.map(meetText).join('、'):'未排定';
const rooms=c=>[...new Set(c.meets.map(m=>m[2]).filter(Boolean))].join('、')||'未定';
const segs=c=>c.meets.flatMap(([d,ps,room])=>runs(ps).map(([a,b])=>({d,a,b,room})));

// ---------- 示範學生（原型用） ----------
const STUDENT={id:'111123045',name:'林小安',dept:'護理系',deptCode:'11',sys:'四技',grade:2,cls:'護四二Ａ',email:'xiaoan.lin@student.example'};
const PASSED=new Set(COURSES.filter(c=>c.dept==='11140'&&c.grade===1).map(c=>c.name));
const GRAD=[['專業必修',30,84],['專業選修',2,16],['通識',14,30],['自由選修',4,10]];
const CREDIT_CAP=25;
const catOf=c=>c.type.startsWith('通識')?'通識':c.dept.slice(0,2)!==STUDENT.deptCode?'自由選修':c.type;
const find=(name,cls)=>COURSES.find(c=>c.name===name&&c.cls.includes(cls)&&c.dept==='11140');

// ---------- 狀態 ----------
const LS='dabiaoge-proto-v4';
const CHUNK=10; // 每段載入的課程數
const saved=(()=>{try{return JSON.parse(localStorage.getItem(LS)||'null')}catch(e){return null}})();
const ok=ids=>(ids||[]).filter(id=>byId[id]);
const defPlan=[find('病理學','二Ａ'),find('藥理學','二Ａ'),find('基本護理學與實作','二Ａ'),find('身體評估與實作','二Ｂ'),find('環境教育','二Ａ')].filter(Boolean).map(c=>c.id);
const defFav=COURSES.filter(c=>c.dept==='11140'&&c.type==='專業選修'&&c.grade>=2&&!PASSED.has(c.name)&&c.meets.length).slice(0,3).map(c=>c.id);
const S={
  user:saved&&saved.user===null?null:STUDENT, view:'query', lastView:null,
  f:{term:'115-1',dept:['護理系'],sys:['四技'],grade:['2 年級'],type:[],slots:[],mode:'all',kw:''},
  favPend:[], sort:'name', icc:'all', shown:CHUNK, list:[], otab:{}, emptySlotFilter:null,
  favs:saved?ok(saved.favs):defFav,
  plans:saved&&saved.plans?Object.fromEntries(Object.entries(saved.plans).map(([k,v])=>[k,ok(v)])):{'方案 A':defPlan,'方案 B':defPlan.slice(0,3)},
  plan:saved?.plan||'方案 A', mday:4, flash:null, popId:null, bump:false
};
if(!S.plans[S.plan]) S.plan=Object.keys(S.plans)[0];
const persist=()=>{try{localStorage.setItem(LS,JSON.stringify({user:S.user?'s':null,favs:S.favs,plans:S.plans,plan:S.plan}))}catch(e){}};
const planIds=()=>S.plans[S.plan]||[];
const planC=()=>planIds().map(id=>byId[id]).filter(Boolean);
const conflictsOf=(c,list=planC())=>list.filter(o=>o.id!==c.id&&o.keys.some(k=>c.keys.includes(k)));
function conflictCount(){const m={};planC().forEach(c=>c.keys.forEach(k=>m[k]=(m[k]||0)+1));return Object.values(m).filter(v=>v>1).length}
const credits=()=>planC().reduce((s,c)=>s+c.credits,0);
function gradState(c){
  if(!S.user) return {text:'登入後可看此課對畢業門檻的貢獻',cls:'mu',rank:0};
  if(PASSED.has(c.name)) return {text:'已修畢，不重複計入',cls:'mu',rank:-1};
  const cat=catOf(c), g=GRAD.find(x=>x[0]===cat), need=g[2]-g[1];
  if(need<=0) return {text:`${cat}已修滿`,cls:'mu',rank:0};
  return {text:`可計入${cat}，尚缺 ${need} 學分`,cls:'ok',rank:need};
}

// ---------- 篩選 ----------
function results(){
  const f=S.f, kw=f.kw.trim().toLowerCase();
  let list=COURSES.filter(c=>{
    if(kw){ if(!(c.name.toLowerCase().includes(kw)||c.teach.includes(f.kw.trim())||c.code.includes(kw)||rooms(c).toLowerCase().includes(kw)||c.cls.includes(f.kw.trim())||c.en.toLowerCase().includes(kw))) return false; }
    else {
      if(f.dept.length&&!f.dept.includes(c.deptName)) return false;
      if(f.sys.length&&!f.sys.includes(c.sys)) return false;
      if(f.grade.length&&!f.grade.some(g=>parseInt(g)===c.grade)) return false;
    }
    if(f.type.length&&!f.type.includes(c.type)) return false;
    if(f.mode==='pick'&&f.slots.length&&!(c.keys.length&&c.keys.every(k=>f.slots.includes(k)))) return false;
    if(f.mode==='free'&&S.user&&(conflictsOf(c).length||!c.keys.length)) return false;
    if(S.emptySlotFilter&&!c.keys.includes(S.emptySlotFilter.join('-'))) return false;
    return true;
  });
  const s=S.sort, first=c=>c.meets.length?c.meets[0][0]*100+Math.min(...c.meets[0][1]):999;
  list.sort((a,b)=> s==='name'? a.name.localeCompare(b.name,'zh-Hant')||first(a)-first(b) : s==='grad'? gradState(b).rank-gradState(a).rank||first(a)-first(b)
    : s==='time'? first(a)-first(b) : s==='count'? a.n-b.n : b.credits-a.credits);
  return list;
}

// ---------- 圖示 ----------
const P={
 undo:'<path d="M7 4.5 3.5 8 7 11.5"/><path d="M4 8h8a4 4 0 0 1 0 8H8"/>',
 eye:'<path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.5"/>',
 eyeOff:'<path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10z"/><circle cx="10" cy="10" r="2.5"/><path d="M3.5 3.5l13 13"/>',
 square:'<rect x="3.5" y="3.5" width="13" height="13" rx="3"/>',
 crown:'<path d="M3 7l3.5 3L10 4l3.5 6L17 7l-1.5 9h-11z"/>',
 pause:'<path d="M7 4.5v11M13 4.5v11"/>',
 play:'<path d="M6.5 4.5v11l9-5.5z"/>',
 search:'<circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2 17 17"/>',
 cal:'<rect x="3" y="4.5" width="14" height="12.5" rx="2"/><path d="M3 8.5h14M7 3v3M13 3v3M7 12h2M11 12h2M7 14.5h2"/>',
 heart:'<path d="M10 16.5s-6-3.7-6-8.1A3.4 3.4 0 0 1 10 6.3a3.4 3.4 0 0 1 6 2.1c0 4.4-6 8.1-6 8.1z"/>',
 user:'<circle cx="10" cy="7" r="3.2"/><path d="M4 17c.8-3.2 3.2-4.8 6-4.8s5.2 1.6 6 4.8"/>',
 book:'<path d="M3 5.5c2.5-1 4.5-1 7 .5 2.5-1.5 4.5-1.5 7-.5v10c-2.5-1-4.5-1-7 .5-2.5-1.5-4.5-1.5-7-.5z"/><path d="M10 6v10"/>',
 folder:'<path d="M3 6.5a1.5 1.5 0 0 1 1.5-1.5h3.2l1.6 1.8h6.2A1.5 1.5 0 0 1 17 8.3V15a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15z"/><path d="M7 11.5h6"/>',
 x:'<path d="M5 5l10 10M15 5 5 15"/>',
 doc:'<path d="M5.5 2.8h6l3 3v11.4h-9z"/><path d="M11.5 2.8v3h3M8 10h5M8 13h5"/>',
 calPlus:'<rect x="3" y="4.5" width="14" height="12.5" rx="2"/><path d="M3 8.5h14M7 3v3M13 3v3M10 10.5v4.5M7.75 12.75h4.5"/>',
 calMinus:'<rect x="3" y="4.5" width="14" height="12.5" rx="2"/><path d="M3 8.5h14M7 3v3M13 3v3M7.75 12.75h4.5"/>',
 copy:'<rect x="7" y="7" width="10" height="10" rx="1.6"/><path d="M13 4.5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h.5"/>',
 check:'<path d="M4 10.5 8 14.5 16 6"/>',
 swap:'<path d="M4 7h11l-3-3M16 13H5l3 3"/>',
 clock:'<circle cx="10" cy="10" r="7"/><path d="M10 6v4.3l2.8 1.7"/>',
 layers:'<path d="M10 3 17 7l-7 4-7-4z"/><path d="M3 10.5l7 4 7-4M3 14l7 4 7-4"/>',
 sort:'<path d="M6 4v12M3.5 13.5 6 16l2.5-2.5M14 16V4M11.5 6.5 14 4l2.5 2.5"/>',
 login:'<path d="M11 4h4a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 15 16h-4M3.5 10h8.5M9 7l3 3-3 3"/>',
 logout:'<path d="M9 4H5a1.5 1.5 0 0 0-1.5 1.5v9A1.5 1.5 0 0 0 5 16h4M8 10h8.5M13.5 7l3 3-3 3"/>',
 trash:'<path d="M4 6h12M8 6V4h4v2M5.5 6l.8 10.5h7.4L14.5 6"/>',
 mail:'<rect x="3" y="5" width="14" height="10" rx="1.5"/><path d="M3.5 6 10 11l6.5-5"/>',
 key:'<circle cx="7" cy="12" r="3.2"/><path d="M9.3 9.8 16 3.5M13.5 6l2 2"/>'
};
const ic=(n,s=20,fill=false)=>`<svg width="${s}" height="${s}" viewBox="0 0 20 20" aria-hidden="true" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${P[n]}</svg>`;
const TRI='<svg class="tri" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 3h8L5 8z" fill="currentColor"/></svg>';
const PAGES={query:['查課','search'],plan:['預選課表','cal'],favs:['我的最愛','heart'],account:['我的帳號','user'],iclass:['iClass','book'],folio:['e-profolio','folder'],login:['登入','login']};
const esc=s=>String(s).replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
let toastT; function toast(msg){let t=document.querySelector('.toast'); if(t)t.remove(); t=document.createElement('div');t.className='toast';t.dataset.page=document.getElementById('main')?.dataset.page||'query';t.setAttribute('role','status');t.textContent=msg;document.body.appendChild(t); clearTimeout(toastT); toastT=setTimeout(()=>t.remove(),2800)}

// ---------- 整頁背景：主色＋頁面圖示花紋 ----------
function pattern(icon,col){
  const g=(x,y,r)=>`<g transform="translate(${x} ${y}) rotate(${r} 10 10)" fill="none" stroke="${col}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${P[icon]}</g>`;
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72">${g(8,8,-12)}${g(44,44,12)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
function paintBg(page,icon){
  // 花紋是遮罩，顏色由 CSS 的 --b1 決定，所以與背景色同步漸變
  const bg=document.getElementById('bg'); bg.dataset.page=page;
  const bg0=getComputedStyle(document.getElementById('main')).getPropertyValue('--bg0').trim();
  document.documentElement.style.backgroundColor=bg0; document.querySelectorAll('meta[name=theme-color]').forEach(m=>m.setAttribute('content',bg0));
  if(bg.dataset.icon!==icon){bg.dataset.icon=icon; bg.style.setProperty('--pat',pattern(icon,'#000'))}
}
// 花紋自己在背景緩慢漂移，不跟著頁面滾動；每次進入頁面（載入、切換頁面）方向順時針轉 45 度
let _st=0; try{_st=(parseInt(localStorage.getItem('bgstep')||'-1')+1)%8; localStorage.setItem('bgstep',_st)}catch(e){}
const drift={x:0,y:0,a:_st*Math.PI/4,ta:_st*Math.PI/4,t:performance.now()};
const newDir=()=>{drift.ta+=Math.PI/4};   // 每次進入／切換頁面，方向順時針轉 45 度
function driftTick(t){
  const dt=Math.min(.1,(t-drift.t)/1000); drift.t=t; drift.a+=(drift.ta-drift.a)*Math.min(1,dt*5);
  drift.x=(drift.x+Math.cos(drift.a)*7*dt)%72; drift.y=(drift.y+Math.sin(drift.a)*7*dt)%72;
  const st=document.getElementById('bg').style; st.setProperty('--dx',drift.x.toFixed(2)+'px'); st.setProperty('--dy',drift.y.toFixed(2)+'px');
  requestAnimationFrame(driftTick);
}
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)requestAnimationFrame(driftTick);

// ---------- 畫面 ----------
const OPTS={ term:['115-1'], dept:[...DEPTS], sys:['四技','二技','二技（三年制）','二專','學士後','碩士班','博士班','學位學程'],
  grade:['1 年級','2 年級','3 年級','4 年級'], type:['專業必修','專業選修','通識必修','通識選修'] };
const MULTI=new Set(['dept','sys','grade','type']);
const selText=k=>{const a=S.f[k]; return !MULTI.has(k)?a : !a.length?'全部' : a.length===1?a[0] : `${a[0]} 等 ${a.length} 項`};
const LABEL={term:'學期',dept:'系所',sys:'學制',grade:'年級',type:'課別'};
function slotSummary(){
  const sl=S.f.slots; if(!sl.length) return '';
  const by={}; sl.forEach(k=>{const[d,p]=k.split('-').map(Number);(by[d]=by[d]||[]).push(p)});
  const parts=Object.keys(by).sort().map(d=>meetText([+d,by[d]]));
  return parts.length>2? `${sl.length} 個時段` : parts.join('；');
}
const timeLabel=()=>S.f.mode==='free'?'只看我的空堂':S.f.mode==='pick'&&S.f.slots.length?slotSummary():'不限';

// 頁首：頁面圖示、名稱、附註
function phead(view,sub,extra='',title){
  const [t,icon]=PAGES[view];
  return `<header class="phead"><div class="ico">${ic(icon,24)}</div><div class="txt"><h1>${esc(title??t)}</h1><p>${sub}</p></div>${extra}</header>`;
}
function searchBlock(){
  const f=S.f;
  const tile=(k,v,act,extra='')=>`<button class="tile" data-act="${act}" ${extra}><span class="kvv"><span class="k">${k}</span><span class="v">${esc(v)}</span></span>${TRI}</button>`;
  const sel=(k)=>tile(LABEL[k],selText(k),'select',`data-k="${k}" aria-haspopup="listbox" aria-expanded="false"`);
  // 動線：先找什麼課（搜尋），再依常改動的程度排條件：系所、年級 → 時段、課別 → 學制、學期
  return `<section class="blk" aria-label="查詢條件">
    <label class="sfield">${ic('search')}<input id="kw" type="search" placeholder="搜尋課名、教師、教室或班級" value="${esc(f.kw)}" autocomplete="off" aria-label="搜尋課名、教師、教室或班級"></label>
    <div class="tiles">
      ${sel('dept')}${sel('grade')}
      ${tile('上課時段',timeLabel(),'picker','aria-haspopup="dialog"')}
      ${sel('type')}${sel('sys')}${sel('term')}
    </div>
    <div class="status">課程列表更新日期：<span class="num">${DATA_UPDATED}</span></div></section>`;
}
function course(c){
  const fav=S.favs.includes(c.id), inPlan=planIds().includes(c.id), g=gradState(c), cf=S.user?conflictsOf(c):[];
  const status = cf.length? `<div class="cb-s x">與 ${esc(cf.map(x=>x.name).join('、'))} 衝堂</div>` : `<div class="cb-s ${g.cls}">${esc(g.text)}</div>`;
  const add = !S.user? `<button class="btn f4" data-act="tologin">${ic('login',18)}登入後加入</button>`
    : inPlan? `<button class="btn" data-act="remove" data-id="${c.id}">${ic('calMinus',18)}移出課表</button>`
    : `<button class="btn f4" data-act="add" data-id="${c.id}">${ic('calPlus',18)}加入課表</button>`;
  return `<article class="cb" aria-labelledby="cn-${c.id}">
    <header class="cb-h"><div class="t"><h3 class="cb-name" id="cn-${c.id}">${esc(c.name)}</h3><div class="cb-meta">${esc(c.type)}　${esc(c.cls)}</div><div class="cb-meta">${esc(c.teach)}</div></div>
      <button class="heart ${S.popId===c.id?'popping':''}" data-act="fav" data-id="${c.id}" aria-pressed="${fav}" aria-label="${fav?'取消收藏':'收藏'} ${esc(c.name)}">${ic('heart',22,fav)}</button></header>
    <div class="cb-f num"><div><span>時間</span><b>${c.meets.length?c.meets.map(meetText).join('<br>'):'未排定'}</b></div><div><span>教室</span><b>${esc(rooms(c))}</b></div><div><span>學分</span><b>${c.credits}</b></div><div><span>修課</span><b>${c.n} 人</b></div></div>
    ${status}
    <div class="cb-a"><button class="btn f2" data-act="open" data-id="${c.id}" aria-haspopup="dialog">${ic('doc',18)}詳細資料</button>${add}</div>
  </article>`;
}
// 結果：一級區塊（標題列）→ 二級（每門課）→ 三級（欄位）。分段載入，到底給提示。
const endRow=(shown,n)=> shown<n
  ? `<div class="endnote" id="more" role="status">已顯示 <span class="num">${shown} / ${n}</span> 門，往下滑載入更多</div>`
  : `<div class="endnote" role="status">已經到底了，共 <span class="num">${n}</span> 門課</div>`;
function resultsBlock(){
  const list=S.list=results(), n=list.length, shown=Math.min(S.shown,n);
  const es=S.emptySlotFilter?`<button class="chip" data-act="clearslot">週${DAYN[S.emptySlotFilter[0]]}第 ${S.emptySlotFilter[1]} 節 ${ic('x',14)}</button>`:'';
  const body=n? `<div class="rlist" id="rlist">${list.slice(0,shown).map(course).join('')}</div>${endRow(shown,n)}`
    : `<div class="empty">沒有符合的課程。${S.f.mode!=='all'?'可把上課時段改為「不限」。':S.f.grade.length?'可清除年級條件。':''}</div>`;
  return `<section class="blk" id="res"><div class="res-h"><h2>課程</h2><span class="sm mu num">${n} 門</span><span class="grow"></span>${es}
     <button class="chip" data-act="select" data-k="sort" aria-haspopup="listbox" aria-expanded="false">${ic('sort',16)}${({name:'名稱',grad:'門檻貢獻',time:'上課時段',count:'修課人數少',credits:'學分多'})[S.sort]}${TRI}</button></div>${body}</section>`;
}
let io=null;
function watchMore(){
  if(io){io.disconnect();io=null}
  const m=document.getElementById('more'); if(!m)return;
  io=new IntersectionObserver(es=>{if(es.some(x=>x.isIntersecting))loadMore()},{rootMargin:'0px 0px 600px 0px'});
  io.observe(m);
}
function loadMore(){
  const list=S.list, rl=document.getElementById('rlist'); if(!rl||S.shown>=list.length)return;
  const from=S.shown; S.shown=Math.min(list.length,S.shown+CHUNK);
  rl.insertAdjacentHTML('beforeend',list.slice(from,S.shown).map(course).join(''));
  document.getElementById('more').outerHTML=endRow(S.shown,list.length);
  watchMore();
}
function statsBlock(){const cc=conflictCount(),cr=credits();
  return `<div class="stats num ${S.bump?'bump':''}"><div><b>${planC().length}</b><span>門課</span></div><div class="${cr>CREDIT_CAP?'x':''}"><b>${cr}</b><span>學分／上限 ${CREDIT_CAP}</span></div><div class="${cc?'x':''}"><b>${cc}</b><span>節衝堂</span></div></div>`}
function miniTT(){
  if(!S.user) return `<aside class="side side-wide blk" data-page="plan"><div class="blk-h">${ic('cal')}<h2>我的課表</h2></div><p class="sm mu pp">登入後，加入的課會排進週課表並標出衝堂。</p><button class="btn f4 full" data-act="tologin">${ic('login',18)}登入</button></aside>`;
  const occ={}; planC().forEach(c=>c.keys.forEach(k=>(occ[k]=occ[k]||[]).push(c)));
  const maxP=Math.max(9,...planC().flatMap(c=>c.meets.flatMap(m=>m[1])));
  let rows='';
  for(let p=1;p<=maxP;p++){ rows+=`<tr><td class="pn num">${p}</td>`;
    for(let d=1;d<=5;d++){const o=occ[d+'-'+p]||[];
      if(!o.length) rows+=`<td><button data-act="slotfind" data-d="${d}" data-p="${p}" aria-label="找週${DAYN[d]}第${p}節可修的課"></button></td>`;
      else if(o.length>1) rows+=`<td class="x" title="${esc(o.map(x=>x.name).join('、'))}">衝堂</td>`;
      else {const c=o[0]; const first=!(occ[d+'-'+(p-1)]||[]).includes(c); rows+=`<td class="on ${S.flash===c.id?'flash':''}" title="${esc(c.name)}">${first?esc(c.name):''}</td>`}
    } rows+='</tr>'}
  return `<aside class="side side-wide blk" data-page="plan" aria-label="我的課表">
    <div class="blk-h">${ic('cal')}<h2>我的課表</h2><span class="sm mu">${esc(S.plan)}</span><span class="grow"></span><button class="btn link" data-act="view" data-v="plan">開啟</button></div>
    ${statsBlock()}
    <div class="minit"><table class="mini"><thead><tr><th class="pn"></th>${[1,2,3,4,5].map(d=>`<th>${DAYN[d]}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
    <p class="xs mu" style="padding:6px 6px 0">點空白格，列出那一節能修的課。</p></div></aside>`;
}
function queryView(){
  const total=COURSES.length;
  return `${phead('query',`115 學年度第 1 學期，全校 ${total.toLocaleString()} 門課`)}<div class="wide q3"><div class="qcol">${searchBlock()}</div><div class="stack">${resultsBlock()}</div>${miniTT()}</div>`;
}

function planView(){
  if(!S.user) return loginView('登入後才能排預選課表。');
  const cs=planC();
  const allP=cs.flatMap(c=>c.meets.flatMap(m=>m[1])); const maxP=Math.max(9,...allP); const days=Math.max(5,...cs.flatMap(c=>c.meets.map(m=>m[0])));
  let grid=`<div class="board" style="--days:${days}" id="board"><div class="corner"></div>${Array.from({length:days},(_,i)=>`<div class="dh">週${DAYN[i+1]}</div>`).join('')}
   <div>${Array.from({length:maxP},(_,i)=>`<div class="pt num"><span>第 ${i+1} 節</span><span>${TIMES[i].split('–')[0]}</span></div>`).join('')}</div>`;
  for(let d=1;d<=days;d++){
    const sg=cs.flatMap(c=>segs(c).filter(s=>s.d===d).map(s=>({...s,c})));
    grid+=`<div class="daycol" data-day="${d}">${Array.from({length:maxP},(_,i)=>{const p=i+1;return `<button class="slot" data-act="emptyslot" data-d="${d}" data-p="${p}" aria-haspopup="dialog" aria-label="週${DAYN[d]}第${p}節，找可修的課"></button>`}).join('')}
     ${sg.map(s=>{const ov=sg.filter(o=>o.c!==s.c&&o.a<=s.b&&s.a<=o.b);const grp=[s,...ov].sort((x,y)=>x.c.id<y.c.id?-1:1);const lane=grp.indexOf(s),lanes=grp.length;
       return `<button class="cblk ${ov.length?'x':''} ${S.flash===s.c.id?'flash':''}" data-blk="${s.c.id}" data-a="${s.a}" style="top:calc(var(--row) * ${s.a-1} + 2px);height:calc(var(--row) * ${s.b-s.a+1} - 4px);left:calc(${lane/lanes*100}% + 2px);width:calc(${100/lanes}% - 4px)" aria-label="${esc(s.c.name)}，週${DAYN[d]}第 ${s.a} 到 ${s.b} 節，按 Enter 換班或移除"><span class="bn">${esc(s.c.name)}</span><span class="br">${esc(s.room)}</span>${ov.length?'<span class="br">衝堂</span>':''}</button>`}).join('')}</div>`;
  }
  grid+='</div>';
  // 手機：單日時間軸
  const md=S.mday;
  const daySeg=cs.flatMap(c=>segs(c).filter(s=>s.d===md).map(s=>({...s,c}))).sort((x,y)=>x.a-y.a);
  const dayTabs=`<div class="days" role="group" aria-label="星期">${[1,2,3,4,5].map(d=>{const n=new Set(cs.filter(c=>c.meets.some(m=>m[0]===d)).map(c=>c.id));const x=cs.some(c=>c.meets.some(m=>m[0]===d)&&conflictsOf(c,cs).some(o=>o.keys.some(k=>k.startsWith(d+'-')&&c.keys.includes(k))));return `<button data-act="mday" data-v="${d}" aria-pressed="${md===d}">${DAYN[d]}<small class="${x?'bad':''}">${x?'衝堂':n.size?n.size+' 門':'空'}</small></button>`}).join('')}</div>`;
  let tl=''; let p=1; const lastP=Math.max(9,...daySeg.map(s=>s.b));
  while(p<=lastP){
    const st=daySeg.filter(s=>s.a===p);
    if(st.length){ let grp=[...st], end=Math.max(...grp.map(s=>s.b)), grew=true;
      while(grew){grew=false; daySeg.forEach(s=>{if(!grp.includes(s)&&s.a<=end&&s.a>=p){grp.push(s);end=Math.max(end,s.b);grew=true}})}
      tl+=`<div class="row"><div class="pt num">第 ${p}${end>p?'–'+end:''} 節<br>${TIMES[p-1].split('–')[0]}</div><div>${grp.map(s=>{const x=grp.length>1;return `<div class="crs ${x?'x':''} ${S.flash===s.c.id?'flash':''}"><b>${esc(s.c.name)}</b><div class="xs mu">第 ${s.a}${s.b>s.a?'–'+s.b:''} 節　${esc(s.room)}　${esc(s.c.cls)}</div>${x?`<div class="xs bad">與 ${esc(grp.filter(o=>o!==s).map(o=>o.c.name).join('、'))} 衝堂</div>`:''}<div class="r"><button class="btn sm f3" data-act="move" data-id="${s.c.id}">${ic('swap',16)}換班</button><button class="btn sm" data-act="remove" data-id="${s.c.id}">${ic('calMinus',16)}移除</button></div></div>`}).join('')}</div></div>`;
      p=end+1; continue; }
    if(daySeg.some(s=>s.a<p&&s.b>=p)){p++;continue}
    tl+=`<div class="row"><div class="pt num">第 ${p} 節<br>${TIMES[p-1].split('–')[0]}</div><button class="free" data-act="emptyslot" data-d="${md}" data-p="${p}" aria-haspopup="dialog">${ic('search',16)}空堂，找可修的課</button></div>`;
    p++;
  }
  const prog=GRAD.map(([k,have,need])=>{const add=cs.filter(c=>!PASSED.has(c.name)&&catOf(c)===k).reduce((s,c)=>s+c.credits,0);const a=Math.min(have,need),b=Math.min(add,Math.max(0,need-have));
    return `<div><div class="pr"><span>${k}</span><span class="num">${have}${add?`<b> ＋${add}</b>`:''} <span class="mu">／${need}</span></span></div><div class="bar" role="img" aria-label="${k} 已修 ${have}，本次預選 ${add}，應修 ${need}"><i style="width:${a/need*100}%"></i><i class="add" style="width:${b/need*100}%"></i></div></div>`}).join('');
  const tabs=Object.keys(S.plans);
  // 動線：選方案、看總覽 → 排課表 ｜ 畢業門檻 → 匯出 → 最後才是刪除／清空
  const left=`<div class="stack">
    <section class="blk"><div class="planrow" role="group" aria-label="方案">${tabs.map(t=>`<button data-act="plan" data-v="${esc(t)}" aria-pressed="${S.plan===t}">${esc(t)}</button>`).join('')}<button data-act="newplan">${ic('copy',16)}複製成新方案</button></div>${statsBlock()}</section>
    <section class="blk"><div class="blk-h">${ic('cal')}<h2>${esc(S.plan)}</h2><span class="grow"></span><span class="xs mu side-wide">拖曳課程可換到同科目的其他班</span></div><div class="mday">${dayTabs}<div class="tl">${tl}</div></div>${grid}</section></div>`;
  const right=`<div class="stack">
    <section class="blk"><div class="blk-h">${ic('layers')}<h2>畢業門檻</h2><span class="sm mu">含本次預選</span></div><div class="prog">${prog}<div class="legend"><span><i style="background:var(--acc)"></i>已修</span><span><i style="background:var(--ink)"></i>本次預選</span></div><p class="proto">（原型示範學生資料，正式版由 e-Portfolio 帶入）</p></div></section>
    <section class="blk"><div class="blk-h">${ic('copy')}<h2>匯出到選課系統</h2></div><textarea class="codebox num" id="codes" readonly aria-label="科目代碼清單">${esc(cs.map(c=>`${c.code} ${c.grp} ${c.name}`).join('\n'))}</textarea>
     <button class="btn f4 full" data-act="copy">${ic('copy',18)}複製課號</button><p class="xs mu pp">預選不等於正式加選，請到選課系統貼上課號完成選課。</p></section>
    <section class="blk"><div class="wrap">${tabs.length>1?`<button class="btn d sm" data-act="delplan">${ic('trash',16)}刪除${esc(S.plan)}</button>`:''}<button class="btn sm" data-act="clearplan">${ic('calMinus',16)}清空${esc(S.plan)}</button></div></section></div>`;
  return `${phead('plan',`${esc(S.plan)}　${cs.length} 門課　${credits()} 學分`)}<div class="wide pl">${left}${right}</div>`;
}
function favsView(){
  if(!S.user) return loginView('登入後才能收藏課程。');
  const list=S.favs.map(id=>byId[id]).filter(Boolean), pend=S.favPend.filter(id=>S.favs.includes(id)), live=list.filter(c=>!pend.includes(c.id));
  const purge=pend.length?`<button class="btn sm" data-act="favpurge">${ic('trash',16)}永久刪除 ${pend.length}</button>`:'';
  const row=c=>{const p=pend.includes(c.id), inP=planIds().includes(c.id), cf=conflictsOf(c);
    return `<div class="it ${p?'pend':''}"><div class="grow"><b>${esc(c.name)}</b><div class="xs mu num">${timeText(c)}　${esc(rooms(c))}　${c.credits} 學分</div><div class="xs ${p?'mu':inP?'ok':cf.length?'bad':'mu'}">${p?'待移除':inP?'已在課表':cf.length?'與 '+esc(cf[0].name)+' 衝堂':esc(gradState(c).text)}</div></div>${inP||p?'':`<button class="btn f2 sm" data-act="add" data-id="${c.id}">${ic('calPlus',16)}加入</button>`}${p?`<button class="iconbtn" data-act="favundo" data-id="${c.id}" aria-label="復原 ${esc(c.name)}">${ic('undo',18)}</button>`:`<button class="iconbtn" data-act="favpend" data-id="${c.id}" aria-label="移除 ${esc(c.name)}">${ic('x',18)}</button>`}</div>`};
  return `${phead('favs',`${live.length} 門候選課程`,purge)}
   <section class="blk">${list.length?`<div class="list">${list.map(row).join('')}</div>
     ${live.length?`<div class="pair"><button class="btn f3" data-act="alladd">${ic('calPlus',18)}全部加入課表</button><button class="btn f4" data-act="copyfav">${ic('copy',18)}複製課號</button></div>`:''}`:`<div class="empty">還沒有收藏。在查課結果點愛心即可收藏。</div>`}</section>
   <p class="proto">收藏是候選清單，不代表正式加選。</p>`;
}
function accountView(){
  if(!S.user) return loginView('登入後可管理個人帳號。');
  return `${phead('account',`${STUDENT.name}　${STUDENT.cls}`)}
   <section class="blk"><div class="blk-h">${ic('user')}<h2>個人資料</h2></div><div class="list"><div class="kv"><span>學號</span><span class="num">${STUDENT.id}</span></div><div class="kv"><span>姓名</span><span>${STUDENT.name}</span></div><div class="kv"><span>系所</span><span>${STUDENT.dept}</span></div><div class="kv"><span>班級</span><span>${STUDENT.cls}</span></div></div><p class="proto pp">（原型示範學生資料）學籍資料由教務處維護，如有錯誤請洽課務組。</p></section>
   <section class="blk"><div class="blk-h">${ic('mail')}<h2>聯絡信箱</h2></div><form class="form" data-form="email"><label class="lab" for="em">課程異動通知會寄到這裡</label><div class="formrow"><input class="field" id="em" type="email" value="${esc(S.email||STUDENT.email)}" required><button class="btn f3">儲存</button></div><div class="err" id="em-err" role="alert"></div></form></section>
   <section class="blk"><div class="blk-h">${ic('key')}<h2>修改密碼</h2></div><form class="form" data-form="pw" novalidate>
     <label class="lab" for="pw0">目前密碼</label>${pwf("pw0","current-password")}
     <label class="lab" for="pw1">新密碼（至少 8 碼，含英文與數字）</label>${pwf("pw1","new-password")}
     <label class="lab" for="pw2">再輸入一次新密碼</label>${pwf("pw2","new-password")}
     <div class="err" id="pw-err" role="alert"></div><button class="btn f4 full">${ic('check',18)}更新密碼</button></form></section>
   <section class="blk"><button class="btn d full" data-act="logout">${ic('logout',18)}登出</button></section>`;
}
// iClass：課程入口＋事件、公告、討論、教材（原型示範資料）
const ICL=[
 {id:'ethics',name:'護理倫理學',
  events:[['2026-11-20','個案報告 第 2 次繳交'],['2026-12-11','期末分組報告'],['2026-12-25','倫理議題反思繳交']],
  notices:[['2026-11-12','【成績公告】期中考',1],['2026-10-30','個案報告格式說明',0],['2026-10-18','10/27(二) 改採 Teams 線上「非同步」授課',1]],
  talks:[['2026-11-10','倫理兩難：是否告知病情？',6]],
  mats:[['2026-11-13','W10-醫療倫理決策模式','ppt'],['2026-11-06','W09-告知後同意','ppt'],['2026-10-30','個案報告範本','doc']]},
 {id:'anat',name:'解剖生理學',
  events:[['2026-11-21','第 10 週線上測驗'],['2026-12-04','實驗操作測驗'],['2027-01-08','期末考']],
  notices:[['2026-11-09','【成績公告】期中考',1],['2026-10-25','實驗課分組名單',0]],
  talks:[],
  mats:[['2026-11-12','W10-循環系統','ppt'],['2026-11-05','W09-呼吸系統','ppt'],['2026-10-29','解剖圖譜練習題','doc']]},
 {id:'hp',name:'健康促進概論',
  events:[['2026-12-02','健康促進方案計畫書繳交'],['2026-12-16','期末成果簡報']],
  notices:[['2026-11-13','新教材上傳：第 9 章簡報',0],['2026-10-28','期中報告順序',1],['2026-10-05','期中報告題型與注意事項',1]],
  talks:[['2026-11-05','校園裡最想改善的健康議題是什麼？',9]],
  mats:[['2026-11-13','W09-健康促進方案設計','ppt'],['2026-11-06','W08-行為改變理論','ppt'],['2026-10-23','Lesson 5 Course Content','doc']]}
];
function iclassView(){
  const all=S.icc==='all', cur=ICL.find(c=>c.id===S.icc);
  if(!all&&!cur){S.icc='all';return iclassView()}
  const cs=all?ICL:[cur], lim=all?5:9;
  const item=(c,lead,title,tail='')=>{
    const body=`<span class="d num">${lead}</span><span class="tt">${esc(title)}${all?`<span class="cn">${esc(c.name)}</span>`:''}</span>${tail}`;
    return all?`<button class="it" data-act="icgo" data-id="${c.id}">${body}</button>`:`<div class="it">${body}</div>`;
  };
  const md=d=>d.slice(5);
  const block=(t,rows,empty)=>`<section class="blk"><div class="blk-h"><h2>${t}</h2></div><div class="list">${rows.length?rows.join(''):`<div class="it">${empty}</div>`}</div></section>`;
  const ev=cs.flatMap(c=>c.events.map(e=>({c,e}))).sort((a,b)=>a.e[0]<b.e[0]?-1:1).slice(0,lim).map(({c,e})=>item(c,md(e[0]),e[1],ic('doc',16)));
  const nt=cs.flatMap(c=>c.notices.map(e=>({c,e}))).sort((a,b)=>a.e[0]<b.e[0]?1:-1).slice(0,lim).map(({c,e})=>item(c,md(e[0]),e[1],e[2]?'<span class="hot">HOT</span>':''));
  const tk=cs.flatMap(c=>c.talks.map(e=>({c,e}))).sort((a,b)=>a.e[0]<b.e[0]?1:-1).slice(0,lim).map(({c,e})=>item(c,md(e[0]),e[1],`<span class="xs">${e[2]} 則回覆</span>`));
  const mt=cs.flatMap(c=>c.mats.map(e=>({c,e}))).sort((a,b)=>a.e[0]<b.e[0]?1:-1).slice(0,lim).map(({c,e},i)=>item(c,(i+1)+'.',e[1],ic(e[2]==='ppt'?'layers':'doc',16)));
  const blocks=`<div class="ic4">${block('最近事件',ev,'目前沒有事件')}${block('最新公告',nt,'目前沒有公告')}${block('最新討論',tk,'目前沒有討論')}${block('最新教材',mt,'目前沒有教材')}</div>`;
  if(!all) return `${phead('iclass',`事件 ${cur.events.length}　公告 ${cur.notices.length}　教材 ${cur.mats.length}`,`<button class="btn sm" data-act="icback">${ic('swap',16)}全部課程</button>`,cur.name)}${blocks}<p class="proto">（原型示範資料；正式版讀取 iClass 該課程的事件、公告、討論與教材）</p>`;
  const entry=`<section class="blk"><div class="blk-h"><h2>我的課程</h2></div><div class="cgrid">${ICL.map(c=>`<button class="it cent" data-act="icgo" data-id="${c.id}"><b>${esc(c.name)}</b><span class="xs">事件 ${c.events.length}　公告 ${c.notices.length}　教材 ${c.mats.length}</span></button>`).join('')}</div></section>`;
  return `${phead('iclass',`${ICL.length} 門課，近期 ${ICL.reduce((a,c)=>a+c.events.length,0)} 項事件`)}${entry}${blocks}<p class="proto">（原型示範資料；正式版沿用大表哥的登入狀態，讀取 iClass 的事件、公告、討論與教材）</p>`;
}

// e-profolio：校務系統入口。名稱「@」後面是原型中可以直接跳轉的頁面，其餘顯示提示。
const EPF=[
 ['學生歷程資料',[
  ['個人資訊',['基本資料','缺曠','獎懲','獎學金','助學金','服務時數','證照','競賽','班級幹部','參與社團','參與學會','校代表隊','參與活動']],
  ['學習資訊',['我的課表@plan','個人修課明細','學期成績','歷年成績','TRANSCRIPT','TRANSCRIPT OF RECORD','預警']],
  ['其他',['基本資料修改@account','變更密碼@account','Web-mail','表單流程','簽核系統']]]],
 ['學習地圖',[['學習地圖',['個人地圖']]]],
 ['教務區資訊',[['',['課程查詢系統@query','課表查詢@plan','課程摘要@query','選課專區@plan','教學計畫','教學計畫（112 學年前）','教學評量','個人履歷','在學證明']]]],
 ['學務區資訊',[['',['請假系統','服務時數','活動護照','健康門診','假宿申請','住宿申請','學雜費減免申請','不利處境助學金申請','就學貸款申請','諮商關懷','校內外獎助學金','畢業生就業推介','班級導師幹部','國內證照補助','國際證照補助','租屋資訊網','二手書拍賣網']]]],
 ['總務區資訊',[['',['水電木工修繕','各項給付查詢','車輛通行證申請','師長資訊']]]],
 ['宿網專區',[['',['違規名單公告','校園授權軟體','常見問題']]]]
];
function folioView(){
  const n=EPF.reduce((a,[,gs])=>a+gs.reduce((b,[,ls])=>b+ls.length,0),0);
  return `${phead('folio',`校務系統入口，共 ${n} 項功能`)}`+EPF.map(([area,gs])=>
    `<section class="blk"><div class="blk-h"><h2>${esc(area)}</h2></div>${gs.map(([g,ls])=>
      `<div class="grp">${g&&g!==area?`<div class="grp-t">${esc(g)}</div>`:''}<div class="links">${ls.map(l=>{const [t,go]=l.split('@');return `<button class="lnk" data-act="epf" data-t="${esc(t)}" data-go="${go||''}">${esc(t)}</button>`}).join('')}</div></div>`).join('')}</section>`).join('');
}
function loginView(msg){
  return `${phead('login','國立臺北護理健康大學 課程查詢與預選')}
    <section class="blk"><form class="form" data-form="login" novalidate>
     ${msg?`<p class="sm pp">${esc(msg)}</p>`:''}
     <label class="lab" for="uid">學號或教職員編號</label><input class="field num" id="uid" value="${STUDENT.id}" autocomplete="username">
     <label class="lab" for="upw">密碼</label>${pwf("upw","current-password","demo-2026")}
     <div class="err" id="login-err" role="alert"></div>
     <button class="btn f4 full">${ic('login',18)}登入</button>
     <button type="button" class="btn f1 full" data-act="guest">以訪客身分查課</button></form></section>
    <p class="proto">（原型不連線學校帳號，任何密碼都會登入示範學生林小安）</p>`;
}
const pwf=(id,ac,val)=>`<span class="pwf"><input class="field" id="${id}" type="password" ${val?`value="${val}" `:''}autocomplete="${ac}"><button type="button" class="iconbtn" data-eye="${id}" aria-pressed="false" aria-label="顯示密碼">${ic('eye',20)}</button></span>`;
const pageOf=v=>(S.user||!['plan','favs','account'].includes(v))?v:'login';
function setBar(){
  const bar=document.getElementById('bar');
  const items=['query','plan','favs','iclass','folio','account'];
  if(!bar.dataset.ready){
    bar.innerHTML=`<span class="ind"></span>`+items.map(k=>`<button data-act="view" data-v="${k}"><span class="bi">${ic(PAGES[k][1],22)}</span><span>${({query:'查課',plan:'課表',favs:'最愛',iclass:'iClass',folio:'e-profolio',account:'帳號'})[k]}</span><span class="badge" hidden></span></button>`).join('');
    bar.dataset.ready='1';
  }
  bar.dataset.page=pageOf(S.view);
  const idx=items.indexOf(S.view);
  const ind=bar.querySelector('.ind'); ind.classList.toggle('hide',idx<0); if(idx>=0)bar.style.setProperty('--i',idx);
  bar.querySelectorAll('button').forEach((b,i)=>{
    const k=items[i], on=S.view===k; on?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current');
    const bd=b.querySelector('.badge');
    if(k==='plan'&&S.user&&conflictCount()){bd.hidden=false;bd.className='badge';bd.textContent='衝';bd.setAttribute('aria-label','有衝堂')}
    else if(k==='favs'&&S.user&&S.favs.length){bd.hidden=false;bd.className='badge h';bd.textContent=S.favs.length}
    else bd.hidden=true;
  });
  bar.hidden=S.view==='login';
}

// 頁面轉場：舊畫面與新畫面一起左右滑動，背景色同時漸變
const NAV=['query','plan','favs','iclass','folio','account'];
let _slide=0;   // 進行中的轉場數；轉場可隨時被新的切換打斷，從目前位置接著換方向
function slideTo(change,dir){
  const root=document.getElementById('root'), old=document.getElementById('main'), de=document.documentElement;
  if(EGG.on||!old||!root.animate||matchMedia('(prefers-reduced-motion: reduce)').matches){change();return}
  const y=scrollY, st=document.getElementById('stage').getBoundingClientRect();
  let rx=0; try{rx=new DOMMatrix(getComputedStyle(root).transform).m41||0}catch(e){}   // 目前畫面被滑到哪裡
  root.getAnimations().forEach(a=>{a.oncancel=null;a.onfinish=null;a.cancel()});
  const ghost=document.createElement('div'); ghost.className='ghost'; ghost.setAttribute('aria-hidden','true'); ghost.inert=true;
  ghost.style.left=st.left+'px'; ghost.style.width=st.width+'px';
  const g=old.cloneNode(true); g.removeAttribute('id'); g.classList.remove('enter'); g.style.transform=`translateY(${-y}px)`; ghost.appendChild(g);
  document.body.appendChild(ghost);
  S.noEnter=true; change(); S.noEnter=false; scrollTo(0,0);
  de.classList.add('xit'); _slide++;
  const done=()=>{ghost.remove(); if(--_slide<=0){_slide=0;de.classList.remove('xit')}};
  const o={duration:420,easing:'cubic-bezier(.2,.8,.2,1)',fill:'both'};
  const ga=ghost.animate([{transform:`translateX(${rx}px)`},{transform:`translateX(${-dir*st.width}px)`}],o);
  ga.onfinish=done; ga.oncancel=done;
  const a=root.animate([{transform:`translateX(${dir*st.width}px)`},{transform:'translateX(0)'}],o);
  a.onfinish=()=>a.cancel();
}
function render(){
  if(EGG.on)return;
  const root=document.getElementById('root');
  const ae=document.activeElement, focusId=ae&&ae.id, caret=ae&&ae.selectionStart;
  const v=S.view; let main;
  if(v==='login') main=loginView('');
  else if(v==='plan') main=planView();
  else if(v==='favs') main=favsView();
  else if(v==='account') main=accountView();
  else if(v==='iclass') main=iclassView();
  else if(v==='folio') main=folioView();
  else main=queryView();
  const page=pageOf(v);
  const changed=S.lastView!==v; S.lastView=v; if(changed)newDir();
  root.innerHTML=`<main class="page gut ${changed&&!S.noEnter?'enter':''}" id="main" data-page="${page}">${main}<p class="foot">（原型：課程資料取自 115 學年度第 1 學期全校修課資料表，學生、收藏與修課紀錄為示範資料）</p></main>`;
  paintBg(page,PAGES[v][1]);
  if(focusId){const el=document.getElementById(focusId); if(el){el.focus({preventScroll:true}); if(caret!=null&&el.setSelectionRange){try{el.setSelectionRange(caret,caret)}catch(e){}}}}
  setBar(); persist(); watchMore();
  if(S.flash||S.popId||S.bump){setTimeout(()=>{S.flash=null;S.popId=null;S.bump=false},1300)}
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',()=>{const b=document.getElementById('bg'); delete b.dataset.sig; render()});

// ---------- 下拉選單 ----------
let pop=null;
function closePop(refocus=true){
  if(!pop)return; const {el,trigger:t}=pop; pop=null; el.remove(); t.setAttribute('aria-expanded','false');
  if(refocus&&t.isConnected)t.focus({preventScroll:true});
}
function openSelect(trigger,k){
  closePop(false);
  const multi=MULTI.has(k);
  const opts= k==='sort'? [['name','名稱'],['grad','門檻貢獻'],['time','上課時段'],['count','修課人數少'],['credits','學分多']]
    : multi? [['__all','全部'],...OPTS[k].map(v=>[v,v])] : OPTS[k].map(v=>[v,v]);
  const ckIcon=on=> on?ic('check',16):'';
  const isOn=v=> k==='sort'? S.sort===v : multi? (v==='__all'?!S.f[k].length:S.f[k].includes(v)) : S.f[k]===v;
  const el=document.createElement('div'); el.className='pop'; el.setAttribute('role','listbox'); el.tabIndex=-1; el.setAttribute('aria-label',LABEL[k]||'排序'); if(multi)el.setAttribute('aria-multiselectable','true');
  el.dataset.page=document.getElementById('main')?.dataset.page||'query';
  el.innerHTML=opts.map(([v,t],i)=>`<div role="option" id="opt-${i}" data-v="${esc(v)}" aria-selected="${isOn(v)}"><span class="ck">${ckIcon(isOn(v))}</span><span class="tx">${esc(t)}</span></div>`).join('')+(k==='term'?'<div class="proto cap">（原型僅有 115-1 資料）</div>':'');
  document.body.appendChild(el);
  const r=trigger.getBoundingClientRect(); const w=Math.max(r.width,220);
  const sg=document.getElementById('stage').getBoundingClientRect(); el.style.minWidth=Math.min(w,sg.width-16)+'px'; el.style.left=Math.max(sg.left+8,Math.min(r.left,sg.right-el.offsetWidth-8))+'px';
  const below=innerHeight-r.bottom; if(below<260&&r.top>below){el.style.bottom=(innerHeight-r.top+6)+'px';el.style.transformOrigin='bottom'}else{el.style.top=(r.bottom+6)+'px'}
  trigger.setAttribute('aria-expanded','true');
  let act=Math.max(0,opts.findIndex(o=>isOn(o[0])));
  const mark=()=>{[...el.querySelectorAll('[role=option]')].forEach((c,i)=>c.classList.toggle('act',i===act)); el.setAttribute('aria-activedescendant','opt-'+act); el.querySelector('#opt-'+act)?.scrollIntoView({block:'nearest'})};
  const paint=()=>[...el.querySelectorAll('[role=option]')].forEach((d,i)=>{const on=isOn(opts[i][0]); d.setAttribute('aria-selected',on); d.querySelector('.ck').innerHTML=ckIcon(on)});
  const choose=(v,tog)=>{
    if(multi&&tog){ // 多選：選項保持開啟，可連續勾選
      const a=S.f[k]; S.f[k]= v==='__all'?[] : a.includes(v)?a.filter(x=>x!==v):[...a,v];
      S.emptySlotFilter=null; S.shown=CHUNK; render();
      const nt=document.querySelector(`[data-act="select"][data-k="${k}"]`); if(nt&&pop){pop.trigger=nt; nt.setAttribute('aria-expanded','true')}
      paint(); return }
    pop=null; el.remove(); if(k==='sort'){S.sort=v}else{S.f[k]=multi?(v==='__all'?[]:[v]):v; S.emptySlotFilter=null} S.shown=CHUNK; render(); document.querySelector(`[data-act="select"][data-k="${k}"]`)?.focus({preventScroll:true}); };
  el.addEventListener('click',e=>{const o=e.target.closest('[role=option]'); if(o)choose(o.dataset.v,!!e.target.closest('.ck'))});
  el.addEventListener('keydown',e=>{ if(e.key==='ArrowDown'){act=Math.min(opts.length-1,act+1);mark();e.preventDefault()} else if(e.key==='ArrowUp'){act=Math.max(0,act-1);mark();e.preventDefault()} else if(e.key==='Enter'||e.key===' '){choose(opts[act][0],e.key===' ');e.preventDefault()} else if(e.key==='Escape'||e.key==='Tab'){closePop();e.preventDefault()} });
  pop={el,trigger,t:performance.now()}; mark(); el.focus({preventScroll:true});
}
function openMove(trigger,id){
  closePop(false); const c=byId[id];
  const alts=COURSES.filter(o=>o.name===c.name&&o.id!==id&&o.dept===c.dept&&o.grade===c.grade&&o.meets.length);
  const el=document.createElement('div'); el.className='pop'; el.setAttribute('role','menu'); el.dataset.page='plan';
  el.innerHTML=`<div class="xs mu cap">${esc(c.name)}　目前 ${esc(c.cls)}</div>`+(alts.length?alts.map(a=>`<button class="mi" role="menuitem" data-to="${a.id}">${ic('swap',16)}換到 ${esc(a.cls)}　${timeText(a)}${conflictsOf(a,planC().filter(x=>x.id!==id)).length?'<span class="xs bad">　會衝堂</span>':''}</button>`).join(''):'<div class="mi mu">沒有其他開課班別</div>')+`<button class="mi bad" role="menuitem" data-rm="1">${ic('calMinus',16)}從課表移除</button>`;
  document.body.appendChild(el); const r=trigger.getBoundingClientRect(); el.style.top=Math.max(8,Math.min(r.bottom+6,innerHeight-el.offsetHeight-8))+'px'; {const sg=document.getElementById('stage').getBoundingClientRect(); el.style.left=Math.max(sg.left+8,Math.min(r.left,sg.right-el.offsetWidth-8))+'px'}
  trigger.setAttribute('aria-expanded','true');
  el.addEventListener('click',e=>{const b=e.target.closest('button'); if(!b)return; if(b.dataset.to){pop=null;el.remove();swap(id,b.dataset.to)} else if(b.dataset.rm){pop=null;el.remove();S.plans[S.plan]=planIds().filter(x=>x!==id); S.bump=true; render(); toast(`已移除 ${c.name}`)}});
  el.addEventListener('keydown',e=>{const items=[...el.querySelectorAll('button')];const i=items.indexOf(document.activeElement);if(e.key==='ArrowDown'){items[(i+1)%items.length].focus();e.preventDefault()}else if(e.key==='ArrowUp'){items[(i-1+items.length)%items.length].focus();e.preventDefault()}else if(e.key==='Escape')closePop()});
  pop={el,trigger,t:performance.now()}; (el.querySelector('button')||el).focus({preventScroll:true});
}
function swap(fromId,toId){const a=byId[fromId],b=byId[toId]; S.plans[S.plan]=planIds().map(x=>x===fromId?toId:x); S.flash=toId; S.bump=true; render(); const cf=conflictsOf(b); toast(`${a.name} 改為 ${b.cls}（${timeText(b)}）${cf.length?'，仍與 '+cf[0].name+' 衝堂':''}`)}
function copyText(t,msg){
  const fallback=()=>{const ta=document.getElementById('codes'); if(ta){ta.focus();ta.select();toast('已選取課號，請按複製')} else toast('無法自動複製，請手動選取')};
  try{ navigator.clipboard.writeText(t).then(()=>toast(msg),fallback) }catch(e){fallback()}
}

// ---------- 彈窗：需要細看或另外操作的內容都用彈窗，不在頁面裡展開 ----------
let sheet=null;
function closeSheet(){
  if(!sheet)return; const s=sheet; sheet=null; s.el.remove(); document.documentElement.classList.remove('lock');
  if(s.opener&&s.opener.isConnected)s.opener.focus({preventScroll:true});
}
function openSheet({icon,title,sub,body,foot,act,opener,focus}){
  closePop(false); closeSheet();
  const el=document.createElement('div'); el.className='shade'; el.dataset.page=document.getElementById('main')?.dataset.page||'query';
  el.innerHTML=`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-h">
    <div class="sheet-h">${icon?ic(icon,22):''}<div class="grow"><h2 id="sh-h">${esc(title)}</h2>${sub?`<div class="xs mu">${esc(sub)}</div>`:''}</div><span class="sh-a" id="sh-a">${act||''}</span><button class="iconbtn" data-sc aria-label="關閉">${ic('x')}</button></div>
    <div class="sheet-b" id="sh-b">${body}</div>${foot!==undefined?`<div class="sheet-f" id="sh-f">${foot}</div>`:''}</div>`;
  document.body.appendChild(el); document.documentElement.classList.add('lock');
  el.addEventListener('click',e=>{ if(e.target===el||e.target.closest('[data-sc]'))closeSheet() });
  sheet={el,opener}; (el.querySelector(focus||'[data-sc]')||el.querySelector('[data-sc]')).focus({preventScroll:true});
  return sheet;
}
function openOutline(id,opener){
  const c=byId[id], tabs=[['abs','課程摘要'],['note','課表備註'],['info','課程資訊']];
  const lk=v=>`<button class="lk" data-kw="${esc(v)}">${esc(v)}</button>`;
  const teachers=c.teach.split(/[、,，]/).map(x=>x.trim()).filter(Boolean);
  const roomList=[...new Set(c.meets.flatMap(m=>(m[2]||'').split(/[,，、\s]+/)).filter(Boolean))];
  const panel=t=> t==='abs'?`<p class="otext">${esc(c.abs||'此課程未提供摘要。')}</p>`
    : t==='note'?`<p class="otext">${esc(c.note||'此課程沒有課表備註。')}</p>`
    : `<dl class="olist"><dt>英文名稱</dt><dd>${esc(c.en)}</dd><dt>科目代碼</dt><dd class="num">${c.code}</dd><dt>開課班級</dt><dd>${lk(c.cls)}（班組 ${esc(c.grp)}）</dd><dt>授課教師</dt><dd>${teachers.length?teachers.map(lk).join('、'):'未定'}</dd><dt>上課週次</dt><dd>${esc(c.wk)}，每週 ${esc(c.hr)} 小時</dd><dt>上課地點</dt><dd>${roomList.length?roomList.map(lk).join('、'):'未定'}</dd></dl>`;
  // 加入課表按鈕放在關閉鈕左邊
  const act=()=> !S.user? `<button class="btn f4" data-act="tologin">${ic('login',18)}登入後加入</button>`
    : planIds().includes(id)? `<button class="btn" data-act="remove" data-id="${id}">${ic('calMinus',18)}移出課表</button>`
    : `<button class="btn f4" data-act="add" data-id="${id}">${ic('calPlus',18)}加入課表</button>`;
  const cur=()=>S.otab[id]||'abs';
  const s=openSheet({icon:'doc',title:c.name,sub:`${c.type}　${c.cls}　${c.teach}`,opener,focus:'[aria-selected="true"]',act:act(),
    body:`<div class="seg" role="tablist">${tabs.map(([k,t])=>`<button role="tab" data-ot="${k}" aria-selected="${cur()===k}">${t}</button>`).join('')}</div><div class="otab-body" role="tabpanel" id="ot-body">${panel(cur())}</div>`});
  s.el.addEventListener('click',e=>{
    const k=e.target.closest('[data-kw]');
    if(k){const v=k.dataset.kw; closeSheet(); S.view='query'; S.f.kw=v; S.emptySlotFilter=null; S.shown=CHUNK; render(); scrollTo(0,0); toast(`已用「${v}」搜尋`); return}
    const b=e.target.closest('[data-ot]'); if(!b)return; S.otab[id]=b.dataset.ot;
    s.el.querySelectorAll('[data-ot]').forEach(x=>x.setAttribute('aria-selected',x===b)); s.el.querySelector('#ot-body').innerHTML=panel(cur())});
  s.refresh=()=>{s.el.querySelector('#sh-a').innerHTML=act()};
}
function openSlot(d,p,opener){
  const cs=planC(), key=d+'-'+p;
  const opts=COURSES.filter(c=>c.keys.includes(key)&&!planIds().includes(c.id)&&!conflictsOf(c,cs).length&&(c.dept.slice(0,2)===STUDENT.deptCode||c.type.startsWith('通識'))).sort((a,b)=>gradState(b).rank-gradState(a).rank).slice(0,8);
  openSheet({icon:'clock',title:`週${DAYN[d]}第 ${p} 節可修的課`,sub:TIMES[p-1],opener,
    body:`<div class="list">${opts.length?opts.map(c=>{const g=gradState(c);return `<div class="it"><div class="grow"><b>${esc(c.name)}</b><div class="xs mu num">${c.credits} 學分　${timeText(c)}　${esc(c.cls)}</div><div class="xs ${g.cls}">${esc(g.text)}</div></div><button class="btn f3 sm" data-act="add" data-id="${c.id}" data-close="1">${ic('calPlus',16)}加入</button></div>`}).join(''):'<div class="it mu sm">本系與通識在這一節沒有不衝堂的課，試試相鄰的節次。</div>'}</div>`});
}

// ---------- 節次選擇器 ----------
function openPicker(opener){
  let sel=new Set(S.f.slots), mode=S.f.mode==='all'&&S.f.slots.length?'pick':S.f.mode, drag=null;
  const s=openSheet({icon:'clock',title:'上課時段',opener,focus:'#pk-mode [aria-pressed="true"]',
    body:`<div class="seg" role="group" aria-label="時段條件" id="pk-mode"></div><p class="sm mu hint" id="pk-hint"></p><div class="pick" id="pick"></div>`,
    foot:`<div class="pfoot"><button class="btn f1" data-pk="clear">清除</button><button class="btn f4" data-pk="apply">${ic('check',18)}套用</button></div>`});
  const sh=s.el, grid=sh.querySelector('#pick'), modeEl=sh.querySelector('#pk-mode'), hint=sh.querySelector('#pk-hint');
  const drawMode=()=>{modeEl.innerHTML=[['all','不限'],['free','我的空堂'],['pick','指定時段']].map(([k,t])=>`<button data-mode="${k}" aria-pressed="${mode===k}" ${k==='free'&&!S.user?'disabled':''}>${t}</button>`).join('');
    hint.textContent= mode==='pick'?'點格子選取，再點一次取消；拖曳可連選；點星期全選整天。': mode==='free'?'只列出不會和目前預選課表衝堂的課。':'不限制上課時段。';
    grid.classList.toggle('off',mode!=='pick')};
  const inRect=(d,p)=>{const[d0,p0]=drag.a,[d1,p1]=drag.b;return d>=Math.min(d0,d1)&&d<=Math.max(d0,d1)&&p>=Math.min(p0,p1)&&p<=Math.max(p0,p1)};
  const draw=()=>{
    let h='<div></div>'+[1,2,3,4,5,6,7].map(d=>`<button class="dh" data-day="${d}" aria-label="全選週${DAYN[d]}">${DAYN[d]}</button>`).join('');
    TIMES.forEach((t,i)=>{const p=i+1; h+=`<div class="pl num">${String(p).padStart(2,'0')}<span class="t">&nbsp;${t}</span></div>`;
      for(let d=1;d<=7;d++){const k=d+'-'+p; let cls=sel.has(k)?'on':''; if(drag&&inRect(d,p)){cls='pv'+(drag.remove?' un':'')}
        h+=`<button class="pc ${cls}" data-k="${k}" aria-pressed="${sel.has(k)}" aria-label="週${DAYN[d]}第${p}節"></button>`}});
    grid.innerHTML=h;
  };
  const cellAt=(x,y)=>{const el=document.elementFromPoint(x,y);return el&&el.classList.contains('pc')?el.dataset.k.split('-').map(Number):null};
  grid.addEventListener('pointerdown',e=>{const c=e.target.closest('.pc'); if(!c)return; e.preventDefault(); const k=c.dataset.k.split('-').map(Number); drag={a:k,b:k,remove:sel.has(c.dataset.k)}; draw();});
  sh.addEventListener('pointermove',e=>{if(!drag)return; const k=cellAt(e.clientX,e.clientY); if(k&&(k[0]!==drag.b[0]||k[1]!==drag.b[1])){drag.b=k;draw()}});
  sh.addEventListener('pointerup',()=>{if(!drag)return; for(let d=1;d<=7;d++)for(let p=1;p<=14;p++) if(inRect(d,p)){const k=d+'-'+p; drag.remove?sel.delete(k):sel.add(k)} drag=null; draw();});
  grid.addEventListener('click',e=>{const h=e.target.closest('.dh'); if(!h)return; const d=+h.dataset.day; const all=TIMES.every((_,i)=>sel.has(d+'-'+(i+1))); TIMES.forEach((_,i)=>all?sel.delete(d+'-'+(i+1)):sel.add(d+'-'+(i+1))); draw()});
  grid.addEventListener('keydown',e=>{const c=e.target.closest('.pc'); if(c&&(e.key==='Enter'||e.key===' ')){e.preventDefault(); const k=c.dataset.k; sel.has(k)?sel.delete(k):sel.add(k); draw(); grid.querySelector(`[data-k="${k}"]`).focus()}});
  modeEl.addEventListener('click',e=>{const b=e.target.closest('[data-mode]'); if(!b)return; mode=b.dataset.mode; drawMode();});
  sh.addEventListener('click',e=>{const b=e.target.closest('[data-pk]'); if(!b)return;
    if(b.dataset.pk==='apply'){S.f.slots=[...sel]; S.f.mode=mode==='pick'&&!sel.size?'all':mode; S.shown=CHUNK; S.emptySlotFilter=null; closeSheet(); render()}
    if(b.dataset.pk==='clear'){sel.clear(); mode='all'; drawMode(); draw()}});
  drawMode(); draw();
}

// ---------- 週課表拖曳（寬螢幕） ----------
let bdrag=null;
document.addEventListener('pointerdown',e=>{
  const b=e.target.closest('.cblk'); if(!b||e.button!==0)return;
  const r=b.getBoundingClientRect(); bdrag={id:b.dataset.blk,el:b,dx:e.clientX-r.left,dy:e.clientY-r.top,sx:e.clientX,sy:e.clientY,moved:false,ghost:null,target:null};
});
document.addEventListener('pointermove',e=>{
  if(!bdrag)return;
  if(!bdrag.moved&&Math.hypot(e.clientX-bdrag.sx,e.clientY-bdrag.sy)<6)return;
  if(!bdrag.moved){bdrag.moved=true; const g=bdrag.el.cloneNode(true); g.classList.add('ghost'); const r=bdrag.el.getBoundingClientRect(); Object.assign(g.style,{position:'fixed',width:r.width+'px',height:r.height+'px',left:r.left+'px',top:r.top+'px',pointerEvents:'none'}); document.body.appendChild(g); bdrag.ghost=g; bdrag.el.style.opacity='.35'}
  bdrag.ghost.style.left=(e.clientX-bdrag.dx)+'px'; bdrag.ghost.style.top=(e.clientY-bdrag.dy)+'px';
  document.querySelectorAll('.slot.drop').forEach(s=>s.classList.remove('drop'));
  const under=document.elementFromPoint(e.clientX,e.clientY-bdrag.dy+12); const slot=under&&under.closest('.slot');
  bdrag.target=null;
  if(slot){const d=+slot.dataset.d,p=+slot.dataset.p, c=byId[bdrag.id];
    const alt=COURSES.find(o=>o.name===c.name&&o.dept===c.dept&&o.grade===c.grade&&segs(o).some(s=>s.d===d&&s.a===p));
    bdrag.target={d,p,alt}; const col=slot.parentElement; const len=alt?segs(alt).find(s=>s.d===d&&s.a===p).b-p+1:1;
    for(let i=0;i<len;i++){const s=col.querySelector(`.slot[data-p="${p+i}"]`); s&&s.classList.add('drop')}}
});
document.addEventListener('pointerup',()=>{
  if(!bdrag)return; const d=bdrag; bdrag=null;
  if(!d.moved){ if(pop&&pop.trigger===d.el){closePop();return} openMove(d.el,d.id); return }
  d.ghost&&d.ghost.remove(); d.el.style.opacity='';
  document.querySelectorAll('.slot.drop').forEach(s=>s.classList.remove('drop'));
  if(!d.target)return;
  const c=byId[d.id];
  if(d.target.alt&&d.target.alt.id!==c.id) swap(c.id,d.target.alt.id);
  else if(!d.target.alt) toast(`${c.name} 在週${DAYN[d.target.d]}第 ${d.target.p} 節沒有開課，已放回原位`);
});

// ---------- 事件 ----------
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'); if(!b)return;
  // 再點一次同一個選單入口＝關閉
  if(pop&&pop.trigger===b){closePop();return}
  if(pop&&!pop.el.contains(b))closePop(false);
  const a=b.dataset.act, id=b.dataset.id, v=b.dataset.v;
  switch(a){
    case 'icgo': S.icc=id; render(); scrollTo(0,0); break;
    case 'icback': S.icc='all'; render(); scrollTo(0,0); break;
    case 'view': closeSheet();
      if(b.closest('#bar')){
        if(v===S.view){ if(scrollY>4)scrollTo({top:0,behavior:'smooth'}); else if(v==='iclass'&&S.icc!=='all')slideTo(()=>{S.icc='all';render()},-1); break }
        slideTo(()=>{S.view=v; if(v==='iclass')S.icc='all'; S.shown=CHUNK; render()}, NAV.indexOf(v)>NAV.indexOf(S.view)?1:-1); break }
      S.view=v; if(v==='iclass')S.icc='all'; S.shown=CHUNK; render(); scrollTo(0,0); break;
    case 'select': openSelect(b,b.dataset.k); return;
    case 'picker': openPicker(b); return;
    case 'open': openOutline(id,b); return;
    case 'fav': { if(!S.user){toast('登入後才能收藏');return} const on=S.favs.includes(id); S.favs=on?S.favs.filter(x=>x!==id):[...S.favs,id]; S.favPend=S.favPend.filter(x=>x!==id); S.popId=on?null:id; render(); toast(on?'已取消收藏':`已收藏 ${byId[id].name}`); break; }
    case 'add': { const c=byId[id]; S.plans[S.plan]=[...planIds().filter(x=>!(byId[x].name===c.name&&byId[x].dept===c.dept)),id]; S.flash=id; S.bump=true; const cf=conflictsOf(c); render(); toast(cf.length?`已加入 ${c.name}，與 ${cf[0].name} 衝堂`:`已加入 ${c.name}`); break; }
    case 'remove': S.plans[S.plan]=planIds().filter(x=>x!==id); S.bump=true; render(); toast(`已移除 ${byId[id].name}`); break;
    case 'clearplan': S.plans[S.plan]=[]; S.bump=true; render(); toast(`${S.plan}已清空`); break;
    case 'slotfind': S.emptySlotFilter=[+b.dataset.d,+b.dataset.p]; S.f.mode='free'; S.shown=CHUNK; render(); break;
    case 'clearslot': S.emptySlotFilter=null; S.f.mode='all'; S.shown=CHUNK; render(); break;
    case 'emptyslot': openSlot(+b.dataset.d,+b.dataset.p,b); return;
    case 'plan': S.plan=v; S.bump=true; render(); break;
    case 'newplan': { const nm='方案 '+String.fromCharCode(65+Object.keys(S.plans).length); S.plans[nm]=[...planIds()]; S.plan=nm; render(); toast(`已建立${nm}`); break; }
    case 'delplan': { const old=S.plan; delete S.plans[old]; S.plan=Object.keys(S.plans)[0]; render(); toast(`已刪除${old}`); break; }
    case 'move': openMove(b,id); return;
    case 'mday': S.mday=+v; render(); break;
    case 'copy': copyText(planC().map(c=>`${c.code} ${c.grp} ${c.name}`).join('\n'),'已複製課號，可貼到選課系統'); break;
    case 'favpend': S.favPend=[...S.favPend,id]; render(); break;
    case 'favundo': S.favPend=S.favPend.filter(x=>x!==id); render(); break;
    case 'favpurge': { const ids=S.favPend.filter(x=>S.favs.includes(x));
      openSheet({icon:'trash',title:'永久移除收藏',sub:`${ids.length} 門課程`,opener:b,body:`<div class="list">${ids.map(x=>`<div class="it"><b>${esc(byId[x].name)}</b><span class="xs grow">${esc(byId[x].cls)}</span></div>`).join('')}</div><p class="sm">移除後需重新到查課頁收藏。</p>`,foot:`<div class="pfoot"><button class="btn f1" data-close="1">取消</button><button class="btn f4" data-act="favdel" data-close="1">${ic('trash',18)}確定移除</button></div>`}); break; }
    case 'favdel': { const n=S.favPend.length; S.favs=S.favs.filter(x=>!S.favPend.includes(x)); S.favPend=[]; render(); toast(`已移除 ${n} 門收藏`); break; }
    case 'alladd': {let k=0; S.favs.filter(x=>!S.favPend.includes(x)).forEach(x=>{if(!planIds().includes(x)){S.plans[S.plan]=[...planIds().filter(y=>!(byId[y].name===byId[x].name&&byId[y].dept===byId[x].dept)),x];k++}}); S.bump=true; render(); toast(k?`已把 ${k} 門收藏加入${S.plan}`:'收藏的課都已在課表中'); break;}
    case 'copyfav': copyText(S.favs.filter(x=>!S.favPend.includes(x)).map(x=>`${byId[x].code} ${byId[x].grp} ${byId[x].name}`).join('\n'),'已複製收藏課號'); break;
    case 'epf': { if(b.dataset.go){S.view=b.dataset.go; S.shown=CHUNK; render(); scrollTo(0,0)} else toast(`原型：正式版會開啟「${b.dataset.t}」`); break; }
    case 'tologin': closeSheet(); S.view='login'; render(); scrollTo(0,0); document.getElementById('uid')?.focus(); break;
    case 'guest': S.user=null; S.view='query'; S.f.mode='all'; S.shown=CHUNK; render(); toast('以訪客身分查課，登入後才能收藏與排課'); break;
    case 'logout': S.user=null; S.view='login'; render(); break;
  }
  if(b.dataset.close)closeSheet(); else if(sheet&&sheet.refresh)sheet.refresh();
});
// 點選單以外的地方、或開始滾動頁面，下拉選單就關閉
document.addEventListener('mousedown',e=>{ if(pop&&!pop.el.contains(e.target)&&!e.target.closest('[data-act="select"],[data-act="move"],.cblk'))closePop(false) });
addEventListener('scroll',e=>{ if(pop&&!pop.el.contains(e.target)&&performance.now()-pop.t>150)closePop(false) },true);
addEventListener('resize',()=>{ if(pop) closePop(false) });
// 搜尋框：只更新結果區，不重建輸入框，才不會打斷中文輸入法的組字（選字、注音、倉頡等）
const kwApply=v=>{ S.f.kw=v; S.shown=CHUNK; const st=S.view==='query'&&document.querySelector('#main .stack'); if(st){st.innerHTML=resultsBlock(); watchMore(); persist()} else render() };
document.addEventListener('input',e=>{ if(e.target.id!=='kw'||e.isComposing)return; const v=e.target.value; clearTimeout(S.kwT); S.kwT=setTimeout(()=>kwApply(v),150) });
document.addEventListener('compositionend',e=>{ if(e.target.id==='kw'){ clearTimeout(S.kwT); kwApply(e.target.value) } });
document.addEventListener('keydown',e=>{
  const b=e.target.closest&&e.target.closest('.cblk'); if(b&&(e.key==='Enter'||e.key===' ')){e.preventDefault(); openMove(b,b.dataset.blk); return}
  if(!sheet)return;
  if(e.key==='Escape'){closeSheet();return}
  if(e.key==='Tab'){const f=[...sheet.el.querySelectorAll('button:not([disabled]),input,textarea,[tabindex="0"]')]; if(!f.length)return; const i=f.indexOf(document.activeElement);
    if(e.shiftKey&&i<=0){f[f.length-1].focus();e.preventDefault()} else if(!e.shiftKey&&i===f.length-1){f[0].focus();e.preventDefault()}}
});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-eye]'); if(!b)return; const f=document.getElementById(b.dataset.eye), on=f.type==='password'; f.type=on?'text':'password'; b.setAttribute('aria-pressed',on); b.setAttribute('aria-label',on?'隱藏密碼':'顯示密碼'); b.innerHTML=ic(on?'eyeOff':'eye',20)});
document.addEventListener('submit',e=>{
  e.preventDefault(); const f=e.target.dataset.form;
  if(f==='login'){const id=document.getElementById('uid').value.trim(),pw=document.getElementById('upw').value; const er=document.getElementById('login-err');
    if(!id||!pw){er.textContent=!id?'請輸入學號或教職員編號':'請輸入密碼'; return}
    S.user=STUDENT; S.view='query'; S.shown=CHUNK; render(); scrollTo(0,0); toast('已登入 林小安'); }
  if(f==='email'){const v=document.getElementById('em').value.trim(),er=document.getElementById('em-err');
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)){er.textContent='信箱格式不正確，例如 name@example.com'; return}
    S.email=v; render(); toast('聯絡信箱已儲存'); }
  if(f==='pw'){const a=document.getElementById('pw0').value,b=document.getElementById('pw1').value,c=document.getElementById('pw2').value,er=document.getElementById('pw-err');
    const msg=!a?'請輸入目前密碼':b.length<8||!/[A-Za-z]/.test(b)||!/\d/.test(b)?'新密碼需至少 8 碼，並包含英文與數字':b!==c?'兩次輸入的新密碼不一致':b===a?'新密碼不能與目前密碼相同':'';
    if(msg){er.textContent=msg; return}
    e.target.reset(); er.textContent=''; toast('密碼已更新（原型：不會真的變更密碼）'); }
});

// ---------- 彩蛋：長按頁面大圖示 2 秒 ----------
// 區塊滑出畫面，留下的空白變成小遊戲。操作：滑動、單點、長按，圖示單色，關卡無限。
let _b={}; try{_b=JSON.parse(localStorage.getItem('egg-best')||'{}')||{}}catch(e){}
const EGG={on:false,pt:null,best:_b,over:null,paused:false};
function eggMsg(t1,t2){
  let m=document.getElementById('egg-msg');
  if(!t1){m&&m.remove(); if(EGG.cv)EGG.cv.style.opacity=''; return}
  if(!m){m=document.createElement('div'); m.id='egg-msg'; m.setAttribute('role','status'); document.body.appendChild(m)}
  m.innerHTML=`<b>${t1}</b><span>${t2}</span>`; EGG.cv.style.opacity='.25';
}
function eggPause(on){
  if(EGG.over)return; EGG.paused=on; const b=document.getElementById('egg-pause');
  if(b){b.innerHTML=ic(on?'play':'pause',20); b.setAttribute('aria-label',on?'繼續':'暫停')}
  if(on){if(EGG.pt&&EGG.pt.held){EGG.pt.held=false;EGG.game.hold&&EGG.game.hold(false)} eggMsg('已暫停','點擊畫面以繼續')} else eggMsg();
}
function eggRestart(){
  EGG.over=null; EGG.paused=false; eggMsg(); EGG.c.set(0); EGG.p.textContent=EGG.hint; EGG.game=EGG.make(EGG.c);
}
const HINTS={query:'滑動帶著放大鏡移動，找到書後點一下它',plan:'左右滑動帶著課表移動，點一下開護盾',favs:'圈縮到愛心大小時點一下',account:'滑動帶著人移動吃鑰匙，原地長按放慢危險',iclass:'點兩張牌，找出相同圖示',folio:'點一下放下資料夾，越疊越高',login:'左右滑動帶著擋板移動，點一下發球'};
const rnd=(a,b)=>a+Math.random()*(b-a);
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const iconCache={};
function iconImg(name,col,fill){
  const k=name+'|'+col+(fill?'f':''); if(iconCache[k])return iconCache[k];
  const im=new Image();
  im.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 20 20" fill="${fill?col:'none'}" stroke="${col}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${P[name]}</svg>`);
  return iconCache[k]=im;
}
function makeCtx(cv,col,top){
  const g=cv.getContext('2d'), c={g,col,top,W:cv.clientWidth,H:cv.clientHeight,d:null,score:0};
  c.set=n=>{c.score=n;EGG.h1.textContent=n;
    const pg=EGG.main.dataset.page; if(n>(EGG.best[pg]||0)){EGG.best[pg]=n; try{localStorage.setItem('egg-best',JSON.stringify(EGG.best))}catch(e){}}
    if(n>=3)EGG.p.innerHTML=`<span class="best">${ic('crown',14,true)}${EGG.best[pg]}</span>`};
  c.end=()=>{ if(EGG.over||EGG.paused)return; EGG.over={t:performance.now()}; eggMsg('遊戲結束','點擊畫面以重新開始') };
  c.icon=(name,x,y,s,o={})=>{const im=iconImg(name,col,o.fill); if(!im.complete||!im.naturalWidth)return;
    g.save(); g.globalAlpha=Math.max(0,Math.min(1,o.a??1)); g.translate(x,y); if(o.rot)g.rotate(o.rot); g.scale(o.sx??1,o.sy??1); g.drawImage(im,-s/2,-s/2,s,s); g.restore()};
  c.rect=(name,x,y,w,h,a=1,fill)=>{const im=iconImg(name,col,fill); if(!im.complete||!im.naturalWidth)return; g.save(); g.globalAlpha=a; g.drawImage(im,x-w/2,y-h/2,w,h); g.restore()};
  c.lives=n=>{for(let i=0;i<n;i++)c.icon('heart',c.W-24-i*24,top-12,18,{fill:true,a:.9})};
  return c;
}

// 1 查課：放大鏡找書
function gLens(c){
  let level=1,items=[],ti=0,T=0,lx=c.W/2,ly=c.H/2,flash=0;
  const R=84;
  function setup(){
    const n=Math.min(120,16+level*5); items=[];
    for(let i=0;i<n;i++)items.push({x:rnd(30,c.W-30),y:rnd(c.top+24,c.H-30),z:Math.random()});
    ti=Math.floor(Math.random()*n); T=Math.max(9,26-level);
  }
  setup();
  return {
    update(dt){
      if(c.d){lx=Math.max(10,Math.min(c.W-10,lx+c.d.x)); ly=Math.max(c.top,Math.min(c.H-10,ly+c.d.y))}
      T-=dt; flash=Math.max(0,flash-dt);
      if(T<=0)c.end()
    },
    draw(){
      items.forEach((it,i)=>{
        const d=Math.hypot(it.x-lx,it.y-ly), k=Math.max(0,1-d/R), base=14+it.z*14;
        c.icon(k>0&&i===ti?'book':'doc',it.x,it.y,base*(1+1.7*k),{a:.3+.35*it.z+.4*k});
      });
      c.icon('search',lx+4,ly+4,72,{a:.95});
      for(let i=0;i<Math.ceil(T/2);i++)c.icon('clock',18+i*17,c.top-12,15,{a:.8});
      if(flash>0)c.icon('x',lx,ly,60+flash*40,{a:flash});
    },
    tap(){
      const it=items[ti];
      if(Math.hypot(it.x-lx,it.y-ly)<R*.6){c.set(c.score+1);level++;setup()}
      else{T-=3;flash=.6}
    }
  };
}
// 2 課表：透視車道接課表
function gCatch(c){
  let level=1,good=0,lives=3,px=0,items=[],sp=0,shield=0,cd=0,hit=0;
  const proj=(l,t)=>{const k=.2+.8*t;return {x:c.W/2+l*c.W*.19*k,y:c.top+40+(c.H*.84-c.top-40)*Math.pow(t,1.5),s:14+56*t}};
  return {
    update(dt){
      if(c.d){px=Math.max(-2.4,Math.min(2.4,px+c.d.x/(c.W*.19)))} shield=Math.max(0,shield-dt); cd=Math.max(0,cd-dt); hit=Math.max(0,hit-dt);
      sp-=dt; if(sp<=0){items.push({l:Math.floor(rnd(-2,3)),t:0,bad:Math.random()<Math.min(.45,.2+level*.02)});sp=Math.max(.35,1.1-level*.05)}
      const v=.28+level*.035;
      items.forEach(it=>it.t+=dt*v);
      items=items.filter(it=>{
        if(it.t<1)return true;
        if(Math.abs(it.l-px)<.62){
          if(it.bad){if(shield<=0){lives--;hit=.5}}
          else{good++;c.set(c.score+1);if(good%12===0)level++}
        }
        return it.t<1.0&&false;
      });
      if(lives<=0)c.end()
    },
    draw(){
      [...items].sort((a,b)=>a.t-b.t).forEach(it=>{const p=proj(it.l,it.t);c.icon(it.bad?'calMinus':'calPlus',p.x,p.y,p.s,{a:.35+.65*it.t})});
      const p=proj(px,1);
      if(shield>0)c.icon('cal',p.x,p.y,92,{a:.3+.2*Math.sin(shield*18)});
      c.icon('cal',p.x,p.y,62,{a:hit>0?.4:1,rot:Math.sin(hit*30)*.15});
      c.lives(lives);
      if(cd<=0)c.icon('check',20,c.top-12,16,{a:.8});
    },
    tap(){if(cd<=0){shield=1.2;cd=4}}
  };
}
// 3 最愛：愛心節拍
function gBeat(c){
  let level=1,hits=0,lives=3,rings=[],next=0,fl=[];
  const D=()=>Math.max(.7,1.5-level*.06), N=()=>Math.min(4,1+Math.floor(level/3));
  return {
    update(dt){
      rings.forEach(r=>r.age+=dt); fl.forEach(f=>f.t-=dt); fl=fl.filter(f=>f.t>0);
      next-=dt;
      if(rings.length<N()&&next<=0){rings.push({x:rnd(60,c.W-60),y:rnd(c.top+60,c.H-90),age:0});next=D()*.55}
      rings=rings.filter(r=>{if(r.age>D()*1.14){lives--;return false}return true});
      if(lives<=0)c.end()
    },
    draw(){
      rings.forEach(r=>{const ratio=1+2.4*Math.max(0,1-r.age/D());
        c.icon('heart',r.x,r.y,46,{fill:true,a:.85});
        c.icon('heart',r.x,r.y,46*ratio,{a:.25+.45/ratio})});
      fl.forEach(f=>c.icon('heart',f.x,f.y,46+(1-f.t/.5)*70,{fill:true,a:f.t/.5}));
      c.lives(lives);
    },
    tap(){
      let best=null,bd=1e9; rings.forEach(r=>{const d=Math.abs(r.age-D());if(d<bd){bd=d;best=r}});
      if(!best)return;
      if(bd<D()*.15){rings=rings.filter(r=>r!==best);fl.push({x:best.x,y:best.y,t:.5});hits++;c.set(c.score+1);if(hits%10===0)level++}
      else{lives--;best.age=D()*1.2}
    }
  };
}
// 4 帳號：吃鑰匙、閃危險
function gRoam(c){
  let level=1,lives=3,inv=0,energy=1,slow=false,p={x:c.W/2,y:c.H*.65},keys=[],haz=[];
  const persp=y=>.6+.75*Math.max(0,(y-c.top)/(c.H-c.top));
  const rp=()=>({x:rnd(30,c.W-30),y:rnd(c.top+30,c.H-30)});
  function setup(){
    keys=Array.from({length:3+Math.min(level,4)},rp);
    haz=[];for(let i=0;i<2+level;i++){let q=rp();while(Math.hypot(q.x-p.x,q.y-p.y)<150)q=rp();const a=rnd(0,6.28),v=70+level*10;haz.push({x:q.x,y:q.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v})}
  }
  setup();
  return {
    hold(on){slow=on},
    update(dt){
      if(c.d){p.x+=c.d.x; p.y+=c.d.y}
      p.x=Math.max(14,Math.min(c.W-14,p.x)); p.y=Math.max(c.top,Math.min(c.H-14,p.y));
      const f=slow&&energy>0?.3:1; energy=Math.max(0,Math.min(1,energy+(slow?-.45:.2)*dt)); inv=Math.max(0,inv-dt);
      haz.forEach(h=>{h.x+=h.vx*dt*f;h.y+=h.vy*dt*f;if(h.x<12||h.x>c.W-12)h.vx*=-1;if(h.y<c.top||h.y>c.H-12)h.vy*=-1;
        if(inv<=0&&Math.hypot(h.x-p.x,h.y-p.y)<24*persp(p.y)){lives--;inv=1.2}});
      keys=keys.filter(k=>{if(Math.hypot(k.x-p.x,k.y-p.y)<30*persp(p.y)){c.set(c.score+1);return false}return true});
      if(!keys.length){level++;setup()}
      if(lives<=0)c.end()
    },
    draw(){
      const all=[...keys.map(k=>({...k,n:'key'})),...haz.map(h=>({...h,n:'x'})),{x:p.x,y:p.y,n:'user'}].sort((a,b)=>a.y-b.y);
      all.forEach(o=>{const s=(o.n==='user'?46:34)*persp(o.y); c.icon(o.n,o.x,o.y,s,{a:o.n==='user'&&inv>0?.4+.3*Math.sin(inv*30):1})});
      c.lives(lives);
      for(let i=0;i<5;i++)c.icon('clock',18+i*17,c.top-12,15,{a:energy>(i+.5)/5?.9:.2});
    }
  };
}
// 5 iClass：翻牌配對
function gMemory(c){
  const ICONS=['search','cal','heart','user','folder','doc','clock','mail','key','trash','swap','copy','sort','check','calPlus','calMinus','login','logout','layers','book'];
  let level=1,cards=[],sel=[],pre=0,next=0,mt=0;
  function setup(){
    const pairs=Math.min(2+level,12), names=shuf(ICONS).slice(0,pairs), deck=shuf([...names,...names]), n=deck.length;
    const aw=c.W-24, ah=c.H-c.top-24; let best={s:0,cols:2};
    for(let cols=2;cols<=6;cols++){const rows=Math.ceil(n/cols), s=Math.min(aw/cols,ah/rows); if(s>best.s)best={s,cols}}
    const rows=Math.ceil(n/best.cols), s=Math.min(best.s,110), ox=(c.W-best.cols*s)/2, oy=c.top+(ah-rows*s)/2+6;
    cards=deck.map((name,i)=>({name,x:ox+(i%best.cols+.5)*s,y:oy+(Math.floor(i/best.cols)+.5)*s,s,flip:1,want:1,m:false}));
    pre=Math.max(.7,2.4-level*.12); sel=[]; next=0; mt=0;
  }
  const closeSel=()=>{sel.forEach(k=>k.want=0); sel=[]; mt=0};
  setup();
  return {
    update(dt){
      cards.forEach(k=>{k.flip+=Math.sign(k.want-k.flip)*Math.min(Math.abs(k.want-k.flip),dt*9)});
      if(pre>0){pre-=dt;if(pre<=0)cards.forEach(k=>k.want=0)}
      if(mt>0){mt-=dt;if(mt<=0&&sel.length===2)closeSel()}   // 不配對的兩張過一會兒自己蓋回去，也可以直接點第三張
      if(next>0){next-=dt;if(next<=0){level++;setup()}}
    },
    draw(){
      cards.forEach(k=>{const sx=Math.abs(Math.cos(k.flip*Math.PI)), up=k.flip>.5, sz=k.s*.72;
        c.icon(up?k.name:'square',k.x,k.y,sz,{sx:Math.max(.04,sx),a:k.m?.25:up?1:.7})});
    },
    tap(x,y){
      if(pre>0||next>0)return;
      const k=cards.find(k=>!k.m&&k.want===0&&Math.abs(x-k.x)<k.s/2&&Math.abs(y-k.y)<k.s/2); if(!k)return;
      if(sel.length===2)closeSel();                      // 已有兩張未配對：立刻蓋回，再翻第三張
      k.want=1; sel.push(k);
      if(sel.length===2){const [a,b]=sel;
        if(a.name===b.name){a.m=b.m=true;sel=[];c.set(c.score+1); if(cards.every(q=>q.m))next=.45}
        else mt=1.1}
    }
  };
}
// 6 e-profolio：疊資料夾
function gStack(c){
  const BH=34, base={x:c.W/2,w:Math.min(220,c.W*.6)};
  let level=1,drops=0,blocks=[{...base}],cam=0,cur,dir=1,over=0;
  const nextBlock=w=>({x:w/2+10,w});
  cur=nextBlock(base.w);
  const wy=i=>c.H-90-i*BH*.92;
  return {
    update(dt){
      over=Math.max(0,over-dt);
      cur.x+=dir*(170+level*28)*dt;
      if(cur.x>c.W-cur.w/2-10){cur.x=c.W-cur.w/2-10;dir=-1}
      if(cur.x<cur.w/2+10){cur.x=cur.w/2+10;dir=1}
      const target=Math.max(0,(blocks.length)*BH*.92-(c.H*.42));
      cam+=(target-cam)*Math.min(1,dt*5);
    },
    draw(){
      blocks.forEach((b,i)=>{const y=wy(i)+cam; if(y>-60&&y<c.H+60)c.rect('folder',b.x,y,b.w*1.43,BH*1.75,.45+.55*Math.min(1,(i+1)/blocks.length))});
      c.rect('folder',cur.x,wy(blocks.length)+cam,cur.w*1.43,BH*1.75,.9);
    },
    tap(){
      const t=blocks[blocks.length-1], l=Math.max(cur.x-cur.w/2,t.x-t.w/2), r=Math.min(cur.x+cur.w/2,t.x+t.w/2), ow=r-l;
      if(ow<=6){c.end();return}
      const perfect=Math.abs(cur.x-t.x)<6, w=perfect?cur.w:ow, x=perfect?t.x:(l+r)/2;
      blocks.push({x,w}); drops++; c.set(c.score+1); if(drops%8===0)level++;
      cur=nextBlock(w); cur.x=dir>0?cur.w/2+10:c.W-cur.w/2-10;
    }
  };
}
// 7 登入：打磚塊
function gBreak(c){
  let level=1,lives=3,pad={x:c.W/2,w:112},ball={x:0,y:0,vx:0,vy:0,stuck:true},bricks=[];
  const py=c.H-70, sp=()=>300+level*22;
  function setup(){
    const rows=Math.min(3+Math.floor(level/2),7), cols=Math.min(9,Math.floor((c.W-24)/40)), bw=(c.W-24)/cols; bricks=[];
    for(let r=0;r<rows;r++)for(let k=0;k<cols;k++)if((r*7+k*3+level)%5!==0)bricks.push({x:12+bw*(k+.5),y:c.top+34+r*34,w:bw,h:30,r});
    ball.stuck=true;
  }
  setup();
  return {
    update(dt){
      if(c.d)pad.x+=c.d.x;
      pad.x=Math.max(pad.w/2,Math.min(c.W-pad.w/2,pad.x));
      if(ball.stuck){ball.x=pad.x;ball.y=py-20;return}
      ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
      if(ball.x<10){ball.x=10;ball.vx=Math.abs(ball.vx)} if(ball.x>c.W-10){ball.x=c.W-10;ball.vx=-Math.abs(ball.vx)}
      if(ball.y<c.top-6){ball.y=c.top-6;ball.vy=Math.abs(ball.vy)}
      if(ball.vy>0&&ball.y>py-24&&ball.y<py-4&&Math.abs(ball.x-pad.x)<pad.w/2+8){
        const o=(ball.x-pad.x)/(pad.w/2), a=o*1.0, v=Math.min(sp()*1.4,Math.hypot(ball.vx,ball.vy)); ball.vx=Math.sin(a)*v; ball.vy=-Math.cos(a)*v}
      for(const b of bricks){
        if(Math.abs(ball.x-b.x)<b.w/2+8&&Math.abs(ball.y-b.y)<b.h/2+8){
          const ox=b.w/2+8-Math.abs(ball.x-b.x), oy=b.h/2+8-Math.abs(ball.y-b.y);
          if(ox<oy)ball.vx*=-1;else ball.vy*=-1; bricks=bricks.filter(q=>q!==b); c.set(c.score+1); break}
      }
      if(!bricks.length){level++;setup()}
      if(ball.y>c.H+20){lives--;ball.stuck=true;if(lives<=0)c.end()}
    },
    draw(){
      bricks.forEach(b=>{const k=.82+b.r*.03;c.icon('doc',b.x,b.y,b.h*1.15*k,{a:.5+.1*Math.min(5,b.r)})});
      for(let i=0;i<4;i++)c.icon('swap',pad.x-pad.w/2+pad.w/8+i*pad.w/4,py,28,{a:.95});
      c.icon('clock',ball.x,ball.y,22);
      c.lives(lives);
    },
    tap(){if(ball.stuck){ball.stuck=false;const a=rnd(-.35,.35);ball.vx=Math.sin(a)*sp();ball.vy=-Math.cos(a)*sp()}}
  };
}
const GAMES={query:gLens,plan:gCatch,favs:gBeat,account:gRoam,iclass:gMemory,folio:gStack,login:gBreak};

function enterEgg(){
  if(EGG.on)return; const main=document.getElementById('main'); if(!main)return;
  const make=GAMES[main.dataset.page]; if(!make)return;
  closePop(false); closeSheet(); EGG.on=true;
  scrollTo(0,0);
  const ph=main.querySelector('.phead'); EGG.h1=ph.querySelector('h1'); EGG.p=ph.querySelector('p'); EGG.saved=[EGG.h1.textContent,EGG.p.textContent];
  EGG.h1.textContent='0'; EGG.hint=HINTS[main.dataset.page]||''; EGG.p.textContent=EGG.hint; EGG.over=null; EGG.paused=false; EGG.make=make; EGG.main=main;
  ph.insertAdjacentHTML('beforeend',`<button class="iconbtn" id="egg-pause" aria-label="暫停">${ic('pause',20)}</button>`); document.getElementById('egg-pause').addEventListener('click',()=>eggPause(!EGG.paused));
  document.documentElement.classList.add('egg','lock'); main.classList.add('egg-on'); EGG.main=main;
  const probe=document.createElement('span'); probe.style.color='var(--acc-t)'; main.appendChild(probe); const col=getComputedStyle(probe).color; probe.remove();
  const cv=document.createElement('canvas'); cv.id='egg'; const dpr=Math.min(2,devicePixelRatio||1);
  document.getElementById('bg').after(cv); cv.width=Math.round(cv.clientWidth*dpr); cv.height=Math.round(cv.clientHeight*dpr); cv.getContext('2d').setTransform(dpr,0,0,dpr,0,0);
  const top=Math.ceil(ph.getBoundingClientRect().bottom)+22;
  const c=makeCtx(cv,col,top); EGG.cv=cv; EGG.c=c; EGG.game=make(c);
  let last=performance.now();
  const tick=t=>{ if(!EGG.on)return; const dt=Math.min(.05,(t-last)/1000); last=t;
    c.d=EGG.pt&&(EGG.pt.dx||EGG.pt.dy)?{x:EGG.pt.dx,y:EGG.pt.dy}:null; if(EGG.pt){EGG.pt.dx=0;EGG.pt.dy=0} if(!EGG.paused&&!EGG.over)EGG.game.update&&EGG.game.update(dt); c.g.clearRect(0,0,c.W,c.H); EGG.game.draw(); EGG.raf=requestAnimationFrame(tick)};
  EGG.raf=requestAnimationFrame(tick);
  try{location.hash='egg'}catch(e){}
}
function exitEgg(){
  if(!EGG.on)return; EGG.on=false; cancelAnimationFrame(EGG.raf); clearTimeout(EGG.holdT);
  EGG.cv&&EGG.cv.remove(); EGG.pt=null; eggMsg(); document.getElementById('egg-pause')?.remove(); EGG.over=null; EGG.paused=false;
  document.documentElement.classList.remove('egg','lock'); EGG.main&&EGG.main.classList.remove('egg-on');
  if(EGG.h1&&EGG.h1.isConnected){EGG.h1.textContent=EGG.saved[0];EGG.p.textContent=EGG.saved[1]}
  if(location.hash==='#egg'){try{history.back()}catch(e){}}
}
// PWA：能註冊 Service Worker 的環境（自行部署時）才啟用離線快取；沙盒預覽中會被略過
try{ if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(()=>{}) }catch(e){}
// 單擊大圖示進入；彩蛋中再點一下圖示、返回手勢或 Esc 離開
document.addEventListener('click',e=>{
  const ico=e.target.closest&&e.target.closest('.phead .ico'); if(!ico)return;
  if(EGG.on)exitEgg(); else enterEgg();
});
document.addEventListener('contextmenu',e=>{if(e.target.closest&&e.target.closest('.phead .ico'))e.preventDefault()});
addEventListener('hashchange',()=>{if(EGG.on&&location.hash!=='#egg')exitEgg()});
// 遊戲輸入：拖曳＝隱形搖桿，單點＝tap，原地按住＝hold
document.addEventListener('pointerdown',e=>{
  if(!EGG.on||(e.target.closest&&e.target.closest('.phead .ico,#egg-pause')))return;
  const pt=EGG.pt={x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,dx:0,dy:0,moved:false,held:false,t0:performance.now()};
  clearTimeout(EGG.holdT); EGG.holdT=setTimeout(()=>{if(EGG.pt===pt&&!pt.moved&&!EGG.over&&!EGG.paused){pt.held=true;EGG.game.hold&&EGG.game.hold(true)}},450);
});
document.addEventListener('pointermove',e=>{
  const pt=EGG.pt; if(!EGG.on||!pt)return;
  pt.dx+=e.clientX-pt.x; pt.dy+=e.clientY-pt.y; pt.x=e.clientX; pt.y=e.clientY; const dx=e.clientX-pt.sx, dy=e.clientY-pt.sy;
  if(!pt.moved&&Math.hypot(dx,dy)>12){pt.moved=true;clearTimeout(EGG.holdT);if(pt.held){pt.held=false;EGG.game.hold&&EGG.game.hold(false)}}
});
const eggUp=e=>{
  const pt=EGG.pt; if(!EGG.on||!pt)return; clearTimeout(EGG.holdT); EGG.pt=null;
  if(EGG.over||EGG.paused){ if(e.type==='pointerup'&&!pt.moved&&!e.target.closest('#egg-pause')){ if(EGG.paused)eggPause(false); else if(performance.now()-EGG.over.t>600)eggRestart() } return }
  if(pt.held){EGG.game.hold&&EGG.game.hold(false)}
  else if(!pt.moved&&e.type==='pointerup'&&performance.now()-pt.t0<450)EGG.game.tap&&EGG.game.tap(e.clientX-EGG.cv.getBoundingClientRect().left,e.clientY);
};
['pointerup','pointercancel'].forEach(t=>document.addEventListener(t,eggUp));
document.addEventListener('keydown',e=>{if(EGG.on&&e.key==='Escape')exitEgg()});


// 導覽列指示器：可左右滑動，放手時吸附到最近的頁面並切換
(()=>{
  const bar=document.getElementById('bar'), ITEMS=['query','plan','favs','iclass','folio','account']; let d=null, sw=0;
  bar.addEventListener('pointerdown',e=>{ if(e.button>0||EGG.on)return; const r=bar.getBoundingClientRect(); d={x:e.clientX,id:e.pointerId,cw:(r.width-12)/6,l:r.left+6,moved:false,cur:null,i:parseFloat(bar.style.getPropertyValue('--i'))||0} });
  bar.addEventListener('pointermove',e=>{
    if(!d||e.pointerId!==d.id)return;
    if(!d.moved){ if(Math.abs(e.clientX-d.x)<8)return; d.moved=true; bar.classList.add('drag'); try{bar.setPointerCapture(e.pointerId)}catch(x){} bar.querySelector('.ind').classList.remove('hide'); if(typeof closePop==='function')closePop(false) }
    d.cur=Math.max(0,Math.min(5,(e.clientX-d.l)/d.cw-.5)); bar.style.setProperty('--i',d.cur.toFixed(3));
  });
  const end=e=>{
    if(!d||e.pointerId!==d.id)return; const m=d.moved, i=Math.round(d.cur??d.i); d=null; if(!m)return;
    bar.classList.remove('drag'); sw=performance.now(); bar.style.setProperty('--i',i);
    if(ITEMS[i]!==S.view) bar.querySelectorAll('button')[i].click(); else setBar();
  };
  bar.addEventListener('pointerup',end); bar.addEventListener('pointercancel',end);
  bar.addEventListener('click',e=>{ if(e.isTrusted&&sw&&performance.now()-sw<500){e.stopPropagation();e.preventDefault();sw=0} },true);
})();
render();
})();
