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
function pageSteps(){
 if(state.page!=='etf')return activeChapter().steps;
 return etfSteps.filter(([id])=>id!=='published'||(dailyEdition ? data?.sections.some(s=>s.page==='etf'&&s.step==='published') : state.view==='morning'&&state.etfMode!=='review'));
}
function stepLabel(id) {return pageSteps().find(s=>s[0]===id);}
function sectionLink(page,id, values = defaults){
 return routeHash(page,state.view,{...values,section:id});
}
function stepLink(page,id,title, current=false){
 return '<a href="'+esc(sectionLink(page,id,page===state.page?state:defaults))+'" data-section="'+esc(id)+'" data-section-page="'+page+'"'+(current?' aria-current="location"':'')+'>'+esc(title)+'</a>';
}
function sectionBlock(id, html, title){
 const step=stepLabel(id);
 if (!step) return html;
 const after=id==='leverage'?'<a class="parallel-section" href="'+esc(sectionLink('etf','subscriptions'))+'"><b>2.2</b> ETF 申赎 <span>查看份额、净申赎与单只产品 →</span></a>':'';
 return '<section class="reading-step" data-step="'+id+'" id="step-'+id+'"><div class="step-title"><span class="step-number">'+esc(step[1])+'</span><h2>'+
  stepLink(state.page,id,title||step[2])+'</h2></div>'+html+'</section>'+after;
}

const chapterNav=document.getElementById('chapter-nav');
const sectionNav=document.getElementById('section-nav');
const etfNav=document.getElementById('etf-nav');
const siteHeader=document.querySelector('header');

function navLinks(nav, links){
 // Retain the focused link when a view, filter or chapter changes.
 links.forEach(({page,id,number,title,pageStart},i)=>{
  const a=nav.children[i]||nav.appendChild(document.createElement('a'));
  a.dataset.page=page;
  a.setAttribute('href',id&&!pageStart?sectionLink(page,id,page===state.page?state:defaults):routeHash(page,state.view,defaults));
  a.toggleAttribute('data-page-start',Boolean(pageStart));
  if(id){a.dataset.section=id;a.dataset.sectionPage=page;}
  if(a.textContent!==(number?number+' ':'')+title){
   a.replaceChildren();
   if(number){const n=document.createElement('small');n.textContent=number+' ';a.append(n);}
   a.append(title);
  }
 });
 while(nav.children.length>links.length)nav.lastElementChild.remove();
}
function revealLink(nav,link){
 if(!link)return;
 const box=nav.getBoundingClientRect(), tab=link.getBoundingClientRect();
 if(tab.left<box.left)nav.scrollLeft+=tab.left-box.left;
 else if(tab.right>box.right)nav.scrollLeft+=tab.right-box.right;
}
for(const nav of [chapterNav,sectionNav,etfNav]){
 nav.addEventListener('focusin',event=>revealLink(nav,event.target.closest('a')));
}
function markNav(nav, target, current){
 const old=nav.querySelector('[aria-current]');
 if(old===target)return;
 old?.removeAttribute('aria-current');
 if(!target)return;
 target.setAttribute('aria-current',current);
 // Reveal an offscreen selection without moving the document vertically.
 if(!nav.contains(document.activeElement))revealLink(nav,target);
}
function buildDirectory(){
 const current=activeChapter();
 document.getElementById('chapter-label').textContent=state.page==='etf'?'第二章　/　资金供求':current.label;
 navLinks(chapterNav,[...book,appendix]);
 markNav(chapterNav,chapterNav.querySelector('[data-page="'+current.page+'"]'),'page');
 navLinks(sectionNav,current.steps.map(([id,number,title,page])=>({id,number,title,page:page||current.page,pageStart:Boolean(page)})));
 etfNav.hidden=state.page!=='etf';
 if(!etfNav.hidden)navLinks(etfNav,pageSteps().map(([id,,title])=>({id,title,page:'etf'})));
}

function renderBook(){
 buildDirectory();
 const next={market:['funds','第二章','资金供求'],funds:['industry','第三章','行业与风格'],etf:['funds','2.3','互联互通','connect'],industry:['themes','第四章','收盘题材'],themes:['short','第五章','短线接力'],short:['sources','附录','来源与口径']}[state.page];
 document.getElementById('chapter-next').innerHTML=next?'<a href="'+esc(sectionLink(next[0],next[3]||''))+'"><span>继续阅读　'+next[1]+'</span><b>'+next[2]+'　→</b></a>':'';
 // A section title carries the heading when a panel has exactly the same name.
 for (const section of content.querySelectorAll('.reading-step')){
  const heading=section.querySelector('.step-title h2');
  for (const sub of section.querySelectorAll('.panel-head>h2')){
   if(sub.textContent===heading.textContent){
    const head=sub.parentElement;
    heading.after(...head.querySelectorAll(':scope > .info-wrap,:scope > .metadata'));
    head.remove();
   }else{
    const title=document.createElement('h3');title.textContent=sub.textContent;sub.replaceWith(title);
   }
  }
 }
 updateWaypoint();
}
function updateWaypoint(){
 const offset=siteHeader.getBoundingClientRect().bottom+15;
 const steps=[...content.querySelectorAll('.reading-step')];
 let current=steps[0]?.dataset.step;
 for(const step of steps){if(step.getBoundingClientRect().top<=offset)current=step.dataset.step;}
 if(steps.length&&window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-2){
  const requested=steps.find(s=>s.dataset.step===state.section&&s.getBoundingClientRect().top>=offset-4);
  if(requested)current=requested.dataset.step;
  else if(window.scrollY>0)current=steps[steps.length-1].dataset.step;
 }
 const chapterStep=state.page==='etf'?'subscriptions':current;
 markNav(sectionNav,sectionNav.querySelector('[data-section="'+chapterStep+'"]'),'location');
 if(!etfNav.hidden)markNav(etfNav,etfNav.querySelector('[data-section="'+current+'"]'),'location');
}
let scrollUpdate=false;
window.addEventListener('scroll',()=>{if(!scrollUpdate){scrollUpdate=true;requestAnimationFrame(()=>{scrollUpdate=false;updateWaypoint();});}},{passive:true});
const headerObserver=new ResizeObserver(()=>{
 document.documentElement.style.setProperty('--nav-height',siteHeader.offsetHeight+'px');
 updateWaypoint();
 for(const nav of [chapterNav,sectionNav,etfNav]){
  if(!nav.hidden)revealLink(nav,nav.querySelector('a:focus')||nav.querySelector('[aria-current]'));
 }
});
headerObserver.observe(siteHeader);
