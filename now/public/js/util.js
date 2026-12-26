// 前端共用的小工具：跳脫、Markdown（GitHub 風格的常用語法）、圖示、日期。
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const ic = (n, s = 20) => `<svg width="${s}" height="${s}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
export const DAY = '日一二三四五六日';
export const nf = t => String(t || '').normalize('NFKC').toLowerCase();
const at = t => new Date(/Z|[+-]\d\d:\d\d$/.test(t) ? t : t + (t.length > 10 ? '' : 'T00:00'));
export const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => ymd(new Date());
export const rel = t => { const d = at(t), m = (Date.now() - d) / 6e4; return m < 0 || m >= 10080 ? `${d.getMonth() + 1}/${d.getDate()}` : m < 1 ? '剛剛' : m < 60 ? `${Math.floor(m)} 分鐘前` : m < 1440 ? `${Math.floor(m / 60)} 小時前` : `${Math.floor(m / 1440)} 天前`; };
export const dayName = k => { const x = new Date(k.slice(0, 10) + 'T00:00'); return `${x.getMonth() + 1}/${x.getDate()}（${DAY[x.getDay() || 7]}）`; };
export const hm = t => (t && t.length > 10 ? t.slice(11, 16) : '');
export const clock = t => { if (!t) return ''; const d = at(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const left = k => { const n = Math.round((new Date(k.slice(0, 10) + 'T00:00') - new Date(today() + 'T00:00')) / 864e5); return n === 0 ? '今天' : n === 1 ? '明天' : n > 0 ? `${n} 天後` : `${-n} 天前`; };
export const size = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
export const greet = () => { const h = new Date().getHours(); return h >= 5 && h < 11 ? '早安' : h >= 11 && h < 18 ? '午安' : '晚安'; };
// 列表上只顯示文字，不帶樣式記號
export const plain = t => String(t || '').replace(/```[\s\S]*?```/g, '').replace(/^[#>\-*\d.|\s[\]x]+/gm, '').replace(/[*_~`|]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();

// Markdown：和原型同一套規則（標題、粗體、斜體、刪除線、程式碼、連結、清單、待辦、引言、表格、分隔線）
export
function md(src){
  const inl=t=>{const k=[],hold=h=>`\u0001${k.push(h)-1}\u0001`,A=(u,x)=>hold(`<a href="${u}" target="_blank" rel="noopener">${x}</a>`);return esc(t).replace(/`([^`]+)`/g,(_,c)=>hold(`<code>${c}</code>`)).replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g,(_,x,u)=>A(u,x)).replace(/https?:\/\/[^\s<，。、）]+/g,u=>A(u,u)).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)/g,'$1<em>$2</em>').replace(/~~([^~]+)~~/g,'<s>$1</s>').replace(/\u0001(\d+)\u0001/g,(_,i)=>k[i])};
  const sub=()=>{const s=[];while(/^\s{2,}\S/.test(L[i]||''))s.push(L[i++].replace(/^ {2,4}/,''));return s.length?md(s.join('\n')):''};
  const L=src.split('\n');let out='',i=0;
  while(i<L.length){
    const l=L[i];
    if(!l.trim()){i++;continue}
    let m;
    if(/^```/.test(l)){const c=[];i++;while(i<L.length&&!/^```/.test(L[i]))c.push(L[i++]);i++;out+=`<pre><code>${esc(c.join('\n'))}</code></pre>`;continue}
    if(/^> ?/.test(l)){const c=[];while(/^> ?/.test(L[i]||''))c.push(L[i++].replace(/^> ?/,''));out+=`<blockquote>${md(c.join('\n'))}</blockquote>`;continue}
    if(/^(-{3,}|\*{3,})$/.test(l.trim())){out+='<div class="brk"></div>';i++;continue}
    if(m=l.match(/^#{1,6}\s+(.*)/)){out+=`<h3>${inl(m[1])}</h3>`;i++;continue}
    if(/^\|/.test(l)&&/^\|[\s:|-]+$/.test(L[i+1]||'')){
      const row=r=>r.trim().replace(/^\||\|$/g,'').split('|').map(x=>inl(x.trim()));
      out+=`<div class="tw"><table><tr>${row(l).map(x=>`<th>${x}</th>`).join('')}</tr>`;i+=2;
      while(/^\|/.test(L[i]||''))out+=`<tr>${row(L[i++]).map(x=>`<td>${x}</td>`).join('')}</tr>`;
      out+='</table></div>';continue}
    if(/^[-*] \[[ x]\] /i.test(l)){out+='<ul class="task">';while(m=(L[i]||'').match(/^[-*] \[([ x])\] (.*)/i)){out+=`<li><i class="${m[1]===' '?'':'on'}">${m[1]===' '?'':ic('check',12)}</i><span>${m[1]===' '?'':'<span class="vh">已完成：</span>'}${inl(m[2])}</span></li>`;i++}out+='</ul>';continue}
    if(/^[-*] /.test(l)){out+='<ul>';while(/^[-*] (?!\[[ x]\])/i.test(L[i]||''))out+=`<li>${inl(L[i++].slice(2))}${sub()}</li>`;out+='</ul>';continue}
    if(/^\d+\. /.test(l)){out+='<ol>';while(/^\d+\. /.test(L[i]||''))out+=`<li>${inl(L[i++].replace(/^\d+\. /,''))}${sub()}</li>`;out+='</ol>';continue}
    const p=[];while(L[i]?.trim()&&(!p.length||!/^(#{1,6}\s|[-*] |\d+\. |\||```|> ?)/.test(L[i])))p.push(inl(L[i++]));
    out+=`<p>${p.join('<br>')}</p>`;
  }
  return out;
}
