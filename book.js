'use strict';

const book = [
 {num:'01', label:'第一章', page:'market', title:'市场全貌', steps:[
  ['indices','1.1','指数行情'], ['activity','1.2','中证全指成交额'], ['participation','1.3','市场宽度与涨跌停']]},
 {num:'02', label:'第二章', page:'funds', title:'资金供求', steps:[
  ['leverage','2.1','融资融券'], ['subscriptions','2.2','ETF 申赎','etf'], ['connect','2.3','互联互通'], ['supply','2.4','股份供给与回购']]},
 {num:'03', label:'第三章', page:'industry', title:'行业与风格', steps:[
  ['industries','3.1','行业强弱与成交'], ['subindustries','3.2','行业内部分化'], ['styles','3.3','成长与价值']]},
 {num:'04', label:'第四章', page:'themes', title:'收盘题材', steps:[
  ['theme-sample','4.1','收盘样本'], ['theme-members','4.2','题材与成员']]},
 {num:'05', label:'第五章', page:'short', title:'短线接力', steps:[
  ['ladder','5.1','收盘梯队与名单'], ['follow-through','5.2','前日强势股的去向'], ['failed','5.3','触板与炸板']]},
];
const etfSteps = [['subscriptions','2.2','分类与申赎'],['published','','已披露净值'],['national','','国家队跟踪组合'],['products','','单只 ETF']];
const appendix = {num:'附',label:'附录',page:'sources',title:'来源与口径',steps:[['catalog','','指标来源'],['downloads','','快照与下载']]};
function activeChapter(){return book.find(c=>c.page===state.page || (state.page==='etf'&&c.page==='funds')) || appendix;}
function pageSteps(){return state.page==='etf'?etfSteps.filter(([id])=>id!=='published'||(state.view==='morning'&&state.etfMode!=='review')):activeChapter().steps;}
function stepLabel(id) {return pageSteps().find(s=>s[0]===id);}
function sectionLink(page,id, values = defaults){
 return routeHash(page,state.view,{...values,section:id});
}
function stepLink(page,id,title, current=false){
 return '<a href="'+esc(sectionLink(page,id,page===state.page?state:defaults))+'" data-section="'+esc(id)+'" data-section-page="'+page+'"'+(current?' aria-current="location"':'')+'>'+esc(title)+'</a>';
}
function sectionBlock(id, html){
 const step=stepLabel(id);
 if (!step) return html;
 const after=id==='leverage'?'<a class="parallel-section" href="'+esc(sectionLink('etf','subscriptions'))+'"><b>2.2</b> ETF 申赎 <span>查看份额、净申赎与单只产品 →</span></a>':'';
 return '<section class="reading-step" data-step="'+id+'" id="step-'+id+'"><div class="step-title"><span class="step-number">'+esc(step[1])+'</span><h2>'+
  esc(step[2])+'</h2><a aria-label="链接到'+esc(step[2])+'" class="permalink" data-section="'+id+'" data-section-page="'+state.page+'" href="'+esc(sectionLink(state.page,id,state))+'">#</a></div>'+html+'</section>'+after;
}

function buildDirectory(){
 const current=activeChapter();
 document.getElementById('chapter-label').innerHTML=esc(state.page==='etf'?'第二章　/　资金供求':current.label)+'<time class="mobile-date" datetime="2026-12-01">交易日 2026.12.01</time>';
 const nav=document.getElementById('book-nav');
 nav.innerHTML='<div class="contents-title">本期目录</div>'+book.map(c=>{
  const active=c===current;
  const main='<a class="chapter-link'+(active?' active':'')+'" href="#'+c.page+'"'+(state.page===c.page?' aria-current="page"':'')+'><span>'+c.num+'</span>'+c.title+'</a>';
  const steps=c.steps.filter(s=>active||s[3]==='etf').map(([id,num,title,other])=>{
   const page=other||c.page;
   if(page==='etf'&&state.page!=='etf') return '<a href="#etf" class="subpage"><small>'+num+'</small> '+title+'</a>';
   const top=stepLink(page,id,num+'　'+title);
   if(id==='subscriptions'&&state.page==='etf')return top+'<div class="local-steps">'+pageSteps().slice(1).map(([sub,,label])=>stepLink('etf',sub,label)).join('')+'</div>';
   return top;
  }).join('');
  return '<div class="chapter-entry">'+main+(steps?'<div class="chapter-steps">'+steps+'</div>':'')+'</div>';
 }).join('')+'<a class="appendix-link" href="#sources"'+(state.page==='sources'?' aria-current="page"':'')+'>附录　来源与口径</a>';
 document.querySelector('.source-nav').toggleAttribute('data-current',state.page==='sources');
 if(state.page==='sources')document.querySelector('.source-nav').setAttribute('aria-current','page');
 else document.querySelector('.source-nav').removeAttribute('aria-current');
 const visible=pageSteps().filter(s=>!s[3] || s[3]===state.page);
 document.getElementById('mobile-waypoints').innerHTML=visible.map(([id,n,title])=>stepLink(state.page,id,title)).join('');
}

function leadLink(id,text){return '<a data-section="'+id+'" data-section-page="'+state.page+'" href="'+esc(sectionLink(state.page,id,state))+'">'+esc(text)+'</a>';}
function chapterLead(){
 if (state.page==='market'){
  const m=data.market, sh=m.indices.find(r=>r.code==='000001'), star=m.indices.find(r=>r.name==='科创50'), t=m.turnover, b=m.breadth;
  return leadLink('indices','上证指数 '+signed(sh.changePct)+'%，科创50 '+signed(star.changePct)+'%')+'。中证全指成交较前日'+(t.deltaYi<0?'减少':'增加')+leadLink('activity',fmt(Math.abs(t.deltaYi))+' 亿元')+'，上涨股票从 '+fmt(b.previous.up,0)+' 只降至 '+leadLink('participation',fmt(b.up,0)+' 只')+'。';
 }
 if(state.page==='funds'){
  const f=data.flows,row=f.margin.rows.find(r=>r.market==='沪市'),south=f.connect.rows.filter(r=>r.direction==='南向');
  return '沪深两融最近可核统计日为 '+leadLink('leverage',row.date.slice(5).replace('-',' 月 ')+' 日')+'。12 月 1 日南向净买入 '+leadLink('connect',fmt(sumRows(south,'net',2))+' 亿港元')+'。';
 }
 if(state.page==='etf'){
  const e=data.etfs;
  if(state.etfMode==='review') return '历史回查覆盖 '+fmt(e.products,0)+' 只产品。其中 '+leadLink('subscriptions',fmt(e.rows.filter(r=>num(r.review?.estimatedFlow)).length,0)+' 只')+'可用同日净值和可比份额估算净申赎。';
  return '本期收录 '+leadLink('products',fmt(e.products,0)+' 只 ETF')+'。'+(state.view==='close'?'盘后可核的最近份额日期为 11 月 30 日。':'截至 08:15，'+leadLink('published',fmt(e.navCount,0)+' 只产品的同日净值')+'可从申赎清单核对。');
 }
 if(state.page==='industry'){
  const rows=data.sectors.rows.filter(r=>r.level===1), a=sorted(rows,'change')[0], b=sorted(rows,'change',false)[0];
  return '申万 '+rows.length+' 个一级行业中，'+leadLink('industries',a.name+' '+signed(a.change)+'%')+'，'+esc(b.name)+' '+signed(b.change)+'%。可向下核对 '+leadLink('subindustries',data.sectors.rows.filter(r=>r.level===2).length+' 个二级行业')+'。';
 }
 if(state.page==='themes'){
  const c=data.market.themeCoverage;
  return '同花顺沪深涨停池的 '+leadLink('theme-sample',c.allClosedUp+' 只股票')+'均有逐股标签，其中 '+leadLink('theme-members',c.classifiedMembers+' 只')+'与其他涨停股出现相同标签。';
 }
 if(state.page==='short'){
  const c=data.market.cohort,f=data.market.failedLimits;
  const first=data.market.ladder.find(r=>r.streak===1);
  return '当日收盘有 '+leadLink('ladder',first.count+' 只首板')+'。前一日 '+c.previousCount+' 只涨停股里，今天有 '+leadLink('follow-through',c.continued+' 只继续涨停')+'。当日触板样本中有 '+leadLink('failed',f.failed+' 只收盘未封住')+'。';
 }
 return '按指标查原表、披露时刻和样本范围。'+leadLink('downloads','下载当前观察时点的完整数据')+'。';
}
function renderBook(){
 buildDirectory();
 document.getElementById('chapter-lead').innerHTML=chapterLead();
 const next={market:['funds','第二章','资金供求'],funds:['industry','第三章','行业与风格'],etf:['funds','2.3','互联互通','connect'],industry:['themes','第四章','收盘题材'],themes:['short','第五章','短线接力'],short:['sources','附录','来源与口径']}[state.page];
 document.getElementById('chapter-next').innerHTML=next?'<a href="'+esc(sectionLink(next[0],next[3]||''))+'"><span>继续阅读　'+next[1]+'</span><b>'+next[2]+'　→</b></a>':'';
 // A section title carries the heading when a panel has exactly the same name.
 for (const section of content.querySelectorAll('.reading-step')){
  const heading=section.querySelector('.step-title h2');
  for (const sub of section.querySelectorAll('.panel-head>h2')){
   const title=document.createElement('h3');title.textContent=sub.textContent;sub.replaceWith(title);
   if(title.textContent===heading.textContent) title.className='visually-hidden';
  }
 }
 updateWaypoint();
}
function updateWaypoint(){
 const bar=document.getElementById('mobile-waypoints');
 const offset=bar.offsetHeight?bar.getBoundingClientRect().height+document.querySelector('header').offsetHeight+20:105;
 const steps=[...content.querySelectorAll('.reading-step')];
 let current=steps[0]?.dataset.step;
 for(const step of steps){if(step.getBoundingClientRect().top<=offset)current=step.dataset.step;}
 for(const a of document.querySelectorAll('#book-nav [data-section],#mobile-waypoints a')){
  const active=a.dataset.sectionPage===state.page && a.dataset.section===current;
  if(active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');
 }
 const selected=bar.querySelector('[aria-current]');
 if(selected && bar.clientWidth){
  if(selected.offsetLeft<bar.scrollLeft||selected.offsetLeft+selected.offsetWidth>bar.scrollLeft+bar.clientWidth)bar.scrollLeft=selected.offsetLeft-12;
 }
}
let scrollUpdate=false;
window.addEventListener('scroll',()=>{if(!scrollUpdate){scrollUpdate=true;requestAnimationFrame(()=>{scrollUpdate=false;updateWaypoint();});}},{passive:true});
const tocButton=document.getElementById('toc-toggle');
function closeToc(){tocButton.setAttribute('aria-expanded','false');document.getElementById('book-sidebar').classList.remove('open');}
tocButton.addEventListener('click',()=>{
 const open=tocButton.getAttribute('aria-expanded')!=='true';
 tocButton.setAttribute('aria-expanded',String(open));
 document.getElementById('book-sidebar').classList.toggle('open',open);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&tocButton.getAttribute('aria-expanded')==='true'){closeToc();tocButton.focus();}});
document.addEventListener('click',e=>{if(!e.target.closest('#toc-toggle,#book-sidebar')||e.target.closest('#book-nav a')) closeToc();});
