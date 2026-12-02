'use strict';

const PAGES = {market:'市场全貌',funds:'资金供求',etf:'ETF 申赎',industry:'行业与风格',short:'题材与短线',sources:'来源与口径'};
const VIEWS = {close:'12 月 1 日 18:00',morning:'12 月 2 日 08:15'};
const content = document.getElementById('content');
const snapshots = new Map();
const state = {page:'market',view:'morning',selectedIndex:null,etfCategory:'境内股票',etfQuery:'',etfSort:'estimatedFlow',etfDescending:true,etfCode:null,industryCode:null,industrySort:'change',industryDescending:true,sectorQuery:'',board:'',direction:'up',theme:'',cohortFilter:'全部'};
let data = null;
let navigationId = 0;
const esc = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const num = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
function fmt(value,precision=2){return num(value)?Number(value).toLocaleString('en-US',{minimumFractionDigits:precision,maximumFractionDigits:precision}):'—';}
function signed(value,precision=2){return num(value)?(Number(value)>0?'+':'')+fmt(value,precision):'—';}
function colored(value,suffix='',precision=2){return num(value)?'<span class="'+(value>0?'up':value<0?'down':'un')+'">'+signed(value,precision)+suffix+'</span>':'—';}
function safeUrl(url){try{const value=new URL(url);return ['http:','https:'].includes(value.protocol)?esc(value.href):'';}catch{return '';}}
function link(name,url){const href=safeUrl(url);return href?'<a target="_blank" rel="noopener noreferrer" href="'+href+'">'+esc(name)+'</a>':esc(name);}
function panel(title,body,meta='',id=''){return '<section class="panel"'+(id?' id="'+esc(id)+'"':'')+'><div class="panel-head"><h2>'+esc(title)+'</h2><span class="metadata">'+meta+'</span></div>'+body+'</section>';}
function info(label,body){return '<details><summary>'+esc(label)+'</summary><div class="note">'+body+'</div></details>';}
function metric(title,value,extra=''){return '<div class="metric"><small>'+esc(title)+'</small><b>'+value+'</b>'+(extra?'<em>'+extra+'</em>':'')+'</div>';}
function note(s){return '<p class="note">'+s+'</p>';}
function pick(label,act,key,code=''){return '<button type="button" class="pick" data-act="'+esc(act)+'" data-key="'+esc(key)+'">'+esc(label)+'</button>'+(code?'<span class="code">'+esc(code)+'</span>':'');}
function table(headers,body,scroll=false){return '<div class="tablebox'+(scroll?' scroll':'')+'" tabindex="0" aria-label="可滚动的数据表"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';}
function row(cells){return '<tr>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';}
function empty(message){return '<p class="note">'+esc(message)+'</p>';}
function sorted(rows,key,desc=true){return rows.slice().sort((a,b)=>{const av=a[key],bv=b[key];if(!num(av))return !num(bv)?0:1;if(!num(bv))return -1;return desc?bv-av:av-bv;});}
function sortHead(title,key,type){const prefix=type==='sector'?'industry':type;const current=state[prefix+'Sort']===key;return '<button class="sortable" data-act="'+type+'Sort" data-key="'+key+'">'+esc(title)+(current?(state[prefix+'Descending']?' ↓':' ↑'):' ↕')+'</button>';}
function closeDetail(act){return '<button class="dismiss" data-act="'+act+'" data-key="">收起</button>';}
function groupSources(arr){return (arr||[]).map(s=>typeof s==='string'?link('原始来源',s):link(s.name||s.title||s.id||'原始来源',s.url)).join(' · ');}
function grade(row){return row.visibility?.[state.view]||'unverified';}
function labelTiming(r){const g=grade(r);if(g==='pending')return '待披露';if(g==='unverified')return '历史回查 · 披露时刻未核';return r.evidenceTime?String(r.evidenceTime).slice(5,16).replace('T',' '):'已披露';}

let charts=[];
function plot(series,opts={}){
 const rows=series.filter(p=>num(p.value));if(!rows.length)return empty('该观察期未取得连续数据。');
 const id=charts.length;charts.push({rows,opts});const w=620,h=opts.height||180,L=62,R=12,T=10,B=25,pw=w-L-R,ph=h-T-B;
 const refs=(opts.refs||[]).filter(r=>num(r.value));
 let lo=Math.min(...rows.map(p=>+p.value),...refs.map(r=>+r.value)),hi=Math.max(...rows.map(p=>+p.value),...refs.map(r=>+r.value));
 if(opts.bars){lo=Math.min(0,lo);hi=Math.max(0,hi);}else{const pad=(hi-lo)*.10||Math.max(Math.abs(lo)*.01,0.01);lo-=pad;hi+=pad;}
 if(hi===lo){hi+=1;}const y=v=>T+(hi-v)/(hi-lo)*ph;
 const step=pw/rows.length,x=i=>L+step*(i+.5);
 const coord=v=>Number(v).toFixed(2);
 let svg='';
 for(let j=0;j<4;j++){const v=lo+(hi-lo)*j/3,cy=y(v);svg+='<line x1="'+L+'" x2="'+(w-R)+'" y1="'+coord(cy)+'" y2="'+coord(cy)+'" stroke="#e4e9ef"/><text x="'+(L-7)+'" y="'+coord(cy+4)+'" text-anchor="end">'+esc(fmt(v,opts.axisPrecision??0))+'</text>';}
 if(opts.bars){rows.forEach((p,i)=>{const v=+p.value;svg+='<rect x="'+coord(x(i)-step*.32)+'" y="'+coord(Math.min(y(v),y(0)))+'" width="'+coord(Math.max(step*.64,1))+'" height="'+coord(Math.max(Math.abs(y(0)-y(v)),1))+'" rx="1.2" fill="'+(opts.signedBars?(v<0?'#168663':'#bd4148'):(i===rows.length-1?'#284f91':'#92abc9'))+'"/>';});}
 else{const path=rows.map((p,i)=>(i?'L':'M')+coord(x(i))+' '+coord(y(+p.value))).join(' ');svg+='<path d="'+path+' L'+coord(x(rows.length-1))+' '+(h-B)+' L'+coord(x(0))+' '+(h-B)+' Z" fill="#e9f0fa"/><path d="'+path+'" fill="none" stroke="#315c9f" stroke-width="2.5"/>'; }
 refs.forEach(ref=>svg+='<line x1="'+L+'" x2="'+(w-R)+'" y1="'+coord(y(ref.value))+'" y2="'+coord(y(ref.value))+'" stroke="'+ref.color+'" stroke-width="1.5" stroke-dasharray="5 4"/>');
 Array.from(new Set([0,Math.floor((rows.length-1)/3),Math.floor(2*(rows.length-1)/3),rows.length-1])).forEach(i=>{svg+='<text x="'+coord(x(i))+'" y="'+(h-5)+'" text-anchor="middle">'+esc(String(rows[i].date).slice(5))+'</text>';});
 return '<div class="chart-wrap" data-chart="'+id+'"><svg class="chart" tabindex="0" role="img" aria-label="'+esc(opts.title||'历史走势')+'" viewBox="0 0 '+w+' '+h+'">'+svg+'</svg><div class="chart-note">'+esc(rows[rows.length-1].date)+'　'+esc(opts.label||'')+' '+fmt(rows[rows.length-1].value,opts.precision??2)+' '+esc(opts.unit||'')+'</div></div>';
}
function showPoint(el,ratio){
 const ch=charts[Number(el.dataset.chart)];if(!ch)return;
 const index=Math.max(0,Math.min(ch.rows.length-1,Math.floor(ratio*ch.rows.length))),p=ch.rows[index];el.dataset.index=index;
 el.querySelector('.chart-note').textContent=p.date+'　'+(ch.opts.label||'')+' '+fmt(p.value,ch.opts.precision??2)+' '+(ch.opts.unit||'');
}
content.addEventListener('pointermove',e=>{const svg=e.target.closest('.chart');if(svg){const rect=svg.getBoundingClientRect();showPoint(svg.parentElement,((e.clientX-rect.left)/rect.width*620-62)/546);}});
content.addEventListener('pointerdown',e=>{const svg=e.target.closest('.chart');if(svg){const rect=svg.getBoundingClientRect();showPoint(svg.parentElement,((e.clientX-rect.left)/rect.width*620-62)/546);}});
content.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key)||!e.target.matches('.chart'))return;
 e.preventDefault();const el=e.target.parentElement,ch=charts[+el.dataset.chart],i=Number(el.dataset.index??(ch.rows.length-1));showPoint(el,(i+(e.key==='ArrowLeft'?-1:1)+.5)/ch.rows.length);});

function render(){
 charts=[];document.getElementById('cutoff').textContent='北京时间 · 截至 '+(state.view==='close'?'12/1 18:00':'12/2 08:15');document.getElementById('title').textContent=PAGES[state.page];document.title=PAGES[state.page]+' · A 股资金面观察站';
 document.querySelectorAll('nav a,.source-nav').forEach(a=>{a.classList.toggle('on',a.hash==='#'+state.page);if(a.hash==='#'+state.page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 document.querySelectorAll('[data-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===state.view)));
 const pages={market:marketPage,funds:fundsPage,etf:etfPage,industry:industryPage,short:shortPage,sources:sourcesPage};
 content.innerHTML=pages[state.page]();
}
async function navigate(){
 const step=++navigationId;const hash=new URLSearchParams(location.hash.slice(1).replace(/^([^&=]+)(&|$)/,'page=$1$2'));
 const page=hash.get('page')||'market',view=hash.get('view')||sessionStorage.getItem('flow-view')||'morning';state.page=PAGES[page]?page:'market';state.view=VIEWS[view]?view:'morning';
 if(hash.has('view'))sessionStorage.setItem('flow-view',state.view);
 try{if(!snapshots.has(state.view)){const res=await fetch('data/2026-12-01/'+state.view+'.json');if(!res.ok)throw Error('HTTP '+res.status);const incoming=await res.json();snapshots.set(incoming.view,incoming);}
 if(step!==navigationId)return;data=snapshots.get(state.view);render();
 }catch(e){if(step===navigationId)content.innerHTML='<p class="loading">当期数据读取失败。<button data-act="reload">重新读取</button></p>';console.error(e);}
}
document.querySelector('nav').innerHTML=Object.entries(PAGES).filter(([key])=>key!=='sources').map(([key,label])=>'<a href="#'+key+'">'+label+'</a>').join('');
document.addEventListener('click',e=>{
 const jump=e.target.closest('[data-jump]');if(jump){document.getElementById(jump.dataset.jump)?.scrollIntoView({block:'start'});return;}
 const view=e.target.closest('[data-view]');if(view){if(view.dataset.view===state.view)return;sessionStorage.setItem('flow-view',view.dataset.view);location.hash=state.page+'&view='+view.dataset.view;return;}
 const linkEl=e.target.closest('nav a,.source-nav,.brand,footer a');if(linkEl){window.scrollTo(0,0);}
 const node=e.target.closest('[data-act]');if(!node)return;const act=node.dataset.act,key=node.dataset.key||'';
 if(act==='reload'){navigate();return;}
 if(act==='index'){state.selectedIndex=key===state.selectedIndex?null:key;}
 if(act==='clearIndex'){state.selectedIndex=null;}
 if(act==='etfCategory'){state.etfCategory=key;state.etfCode=null;state.etfQuery='';}
 if(act==='etf'){state.etfCode=key===state.etfCode?null:key;}
 if(act==='sector'){state.industryCode=key===state.industryCode?null:key;}
 if(act==='etfSort'||act==='sectorSort'){const pre=act==='etfSort'?'etf':'industry';state[pre+'Descending']=state[pre+'Sort']===key?!state[pre+'Descending']:true;state[pre+'Sort']=key;}
 if(act==='limit'){const [board,dir]=key.split('|');state.board=board;state.direction=dir;state.page='short';if(!location.hash.startsWith('#short')){location.hash='short&view='+state.view;return;}}
 if(act==='theme'){state.theme=key===state.theme?'':key;}
 if(act==='cohortFilter'){state.cohortFilter=key;}
 const oldY=window.scrollY;const oldBoxes=Array.from(content.querySelectorAll('.tablebox')).map(box=>[box.scrollTop,box.scrollLeft]);
 render();content.querySelectorAll('.tablebox').forEach((box,i)=>{if(oldBoxes[i]){box.scrollTop=oldBoxes[i][0];box.scrollLeft=oldBoxes[i][1];}});window.scrollTo(0,oldY);
 if(['index','etf','sector','theme'].includes(act)&&key){const target=document.getElementById('focus-detail');if(target)target.scrollIntoView({block:'nearest'});}

});
window.addEventListener('hashchange',navigate);
window.addEventListener('DOMContentLoaded',navigate);

