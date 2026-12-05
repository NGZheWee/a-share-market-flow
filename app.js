'use strict';

const PAGES = {market:'市场全貌',funds:'资金供求',etf:'ETF 申赎',industry:'行业与风格',themes:'收盘题材',short:'短线接力',sources:'来源与口径'};
const VIEWS = {close:'12 月 1 日 18:00',morning:'12 月 2 日 08:15'};
const content = document.getElementById('content');
const snapshots = new Map();
const state = {page:'market',view:'morning',selectedIndex:null,etfCategory:'境内股票',etfQuery:'',etfSort:'estimatedFlow',etfDescending:true,etfCode:null,industryCode:null,industrySort:'change',industryDescending:true,sectorQuery:'',board:'',direction:'up',theme:'',cohortFilter:'全部',streak:'',etfMode:'asof',etfSubgroup:'',etfPage:1};
let data = null;
let navigationId = 0;
const esc = value => String(value ?? '').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const num = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
function fmt(value,precision=2){return num(value)?Number(value).toLocaleString('en-US',{minimumFractionDigits:precision,maximumFractionDigits:precision}):'—';}
function signed(value,precision=2){return num(value)?(Number(value)>0?'+':'')+fmt(value,precision):'—';}
function colored(value,suffix='',precision=2){return num(value)?'<span class="'+(value>0?'up':value<0?'down':'un')+'">'+signed(value,precision)+suffix+'</span>':'—';}
function safeUrl(url){try{const value=new URL(url);return ['http:','https:'].includes(value.protocol)?esc(value.href):'';}catch{return '';}}
function link(name,url){const href=safeUrl(url);return href?'<a target="_blank" rel="noopener noreferrer" href="'+href+'">'+esc(name)+'</a>':esc(name);}
function infoTip(label,html){
 if(!html)return '';
 return '<span class="info-wrap"><button type="button" class="info-trigger" popovertarget="metric-info" aria-controls="metric-info" aria-expanded="false" aria-label="'+esc(label)+'">ⓘ</button><template>'+html+'</template></span>';
}
function panel(title,body,meta='',id='',help='',controls=''){
 return '<section class="panel"'+(id?' id="'+esc(id)+'"':'')+'><div class="panel-head"><h2>'+esc(title)+'</h2>'+infoTip(title+'说明与来源',help)+(meta?'<span class="metadata">'+meta+'</span>':'')+controls+'</div>'+body+'</section>';
}
const infoPopover=document.getElementById('metric-info');
const nativePopover=typeof infoPopover.showPopover==='function';
if(!nativePopover)infoPopover.hidden=true;
let infoOpener=null;
function infoIsOpen(){return nativePopover?infoPopover.matches(':popover-open'):!infoPopover.hidden;}
function placeInfo(){
 if(!infoOpener||!infoIsOpen())return;
 const trigger=infoOpener.getBoundingClientRect();
 if(!infoOpener.isConnected||trigger.bottom<=document.querySelector('header').getBoundingClientRect().bottom||trigger.top>=window.innerHeight){
  closeInfo();return;
 }
 const pad=10, gap=5, width=document.documentElement.clientWidth;
 const above=trigger.top-pad-gap, below=window.innerHeight-trigger.bottom-pad-gap;
 const height=Math.min(infoPopover.scrollHeight+2,360);
 const openAbove=below<height&&above>below;
 infoPopover.style.maxHeight=Math.min(360,Math.max(48,openAbove?above:below))+'px';
 const box=infoPopover.getBoundingClientRect();
 const left=Math.max(pad,Math.min(trigger.left-5,width-box.width-pad));
 infoPopover.style.left=left+'px';
 infoPopover.style.top=(openAbove?trigger.top-gap-box.height:trigger.bottom+gap)+'px';
}
function closeInfo(){
 if(!infoIsOpen())return;
 if(nativePopover)infoPopover.hidePopover();
 else infoPopover.hidden=true;
 infoOpener?.setAttribute('aria-expanded','false');
 infoOpener=null;
}
infoPopover.addEventListener('toggle',()=>{
 if(infoIsOpen())return;
 infoOpener?.setAttribute('aria-expanded','false');
 infoOpener=null;
});
document.addEventListener('click',event=>{
 const trigger=event.target.closest('.info-trigger');
 if(!trigger)return;
 event.preventDefault();
 if(trigger===infoOpener&&infoIsOpen()){closeInfo();return;}
 infoOpener?.setAttribute('aria-expanded','false');
 infoOpener=trigger;
 infoPopover.replaceChildren(trigger.nextElementSibling.content.cloneNode(true));
 infoPopover.setAttribute('aria-label',trigger.getAttribute('aria-label'));
 trigger.setAttribute('aria-expanded','true');
 if(!infoIsOpen()){
  if(nativePopover)infoPopover.showPopover({source:trigger});
  else infoPopover.hidden=false;
 }
 placeInfo();
 if(event.detail===0)infoPopover.focus({preventScroll:true});
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&infoIsOpen()){
  event.preventDefault();
  const trigger=infoOpener;closeInfo();trigger?.focus({preventScroll:true});
 }
});
if(!nativePopover)document.addEventListener('pointerdown',event=>{
 if(infoIsOpen()&&!infoPopover.contains(event.target)&&!event.target.closest('.info-trigger'))closeInfo();
});
infoPopover.addEventListener('toggle',event=>{if(event.target.matches('details'))placeInfo();},true);
window.addEventListener('resize',placeInfo);
document.addEventListener('scroll',event=>{if(event.target!==infoPopover)placeInfo();},{capture:true,passive:true});
function info(label,body){return '<details><summary>'+esc(label)+'</summary><div class="note">'+body+'</div></details>';}
function metric(title,value,extra='',labelSuffix=''){return '<div class="metric"><small>'+esc(title)+labelSuffix+'</small><b>'+value+'</b>'+(extra?'<em>'+extra+'</em>':'')+'</div>';}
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

state.fundMode='';
const defaults = {...state};
const routeFields = {
 market:{index:'selectedIndex'},
 funds:{edition:'fundMode'}, industry:{industry:'industryCode',sort:'industrySort',desc:'industryDescending',edition:'fundMode'},
 etf:{asset:'etfCategory',group:'etfSubgroup',q:'etfQuery',sort:'etfSort',desc:'etfDescending',code:'etfCode',mode:'etfMode',p:'etfPage'},
 themes:{theme:'theme'},short:{board:'board',direction:'direction',streak:'streak',cohort:'cohortFilter'},
 sources:{},
};
const layouts = new Map();
let lastRoute = null;
let manifestPromise;
let detailOrigin;
let lastMarketView;
function chapterView(page){
 if(page==='funds'&&state.page!=='funds')return preferredView();
 return page==='market'&&state.page!=='market'?(lastMarketView||marketDefaultView()):state.view;
}

function routeHash(page, view, values = state) {
 if(page==='market'&&state.page!=='market'&&values===defaults&&!lastMarketView)return '#market';
 const params = new URLSearchParams();
 if(view==='review'&&page!=='market')view=preferredView();
 const defaultView=page==='market'?marketDefaultView():preferredView();
 if(view!==defaultView||(page!=='funds'&&(!dailyEdition||new URLSearchParams(location.search).has('issue'))))params.set('view',view);
 if(values.section)params.set('at',values.section);
 for (const [param, field] of Object.entries(routeFields[page])) {
  const value=values[field];
  if (value != null && value !== defaults[field] && value !== '') params.set(param,String(value));
 }
 return '#'+page+(params.size?'&'+params:'');
}

function parseRoute() {
 const [name,...parts]=location.hash.slice(1).split('&');
 const params=new URLSearchParams(parts.join('&'));
 const section=params.get('at')||'';
 const movedMajor=name==='funds'&&(section==='major'||/^2-3-[1-4]$/.test(section));
 const page=movedMajor?'industry':Object.hasOwn(PAGES,name)?name:'market';
 const v=params.get('view') || (page!=='market'&&!dailyEdition&&sessionStorage.getItem('flow-view'));
 const view=page==='market'&&v==='review'&&marketReviewEntry()?'review':hasView(v)?v:page==='market'?marketDefaultView():preferredView();
 const result={...defaults,page,view,section:movedMajor?section.replace(/^2-3-/,'3-4-'):section};
 for (const [param,field] of Object.entries(routeFields[page])) {
  if (!params.has(param)) continue;
  const text=params.get(param).slice(0,180);
  switch(typeof defaults[field]){
   case 'boolean': result[field]=text==='true'; break;
   case 'number': result[field]=Math.max(1,parseInt(text,10)||1); break;
   default: result[field]=text;
  }
 }
 if(page==='market'&&result.section==='participation')result.section='1-2-3';
 if(page==='market'&&['activity','1-3-1'].includes(result.section))result.section='1-2-4';
 if(page==='funds'&&result.section==='overview')result.section='';
 if((page==='funds'||movedMajor)&&!result.fundMode&&hasView(params.get('view')))result.fundMode='snapshot';
 if (result.direction!=='down') result.direction='up';
 if (!['asof','review'].includes(result.etfMode) || view==='close') result.etfMode='asof';
 return result;
}

function syncRoute() {
 const hash=routeHash(state.page,state.view);
 if (location.hash!==hash) history.replaceState(null,'',hash);
 lastRoute=hash;
}

function panelKey(el) {
 const p=el.closest('.panel'), prefix=p?.id || p?.getAttribute('aria-labelledby') || p?.querySelector('h2')?.textContent || '';
 const details=el.closest('details')?.querySelector('summary')?.textContent || '';
 return prefix+'|'+details;
}

function captureLayout() {
 const boxes=new Map(), open=new Set();
 for (const el of content.querySelectorAll('.tablebox')) {
  if (el.scrollTop||el.scrollLeft) boxes.set(panelKey(el)+'|'+el.querySelector('thead')?.textContent,[el.scrollTop,el.scrollLeft]);
 }
 for (const el of content.querySelectorAll('details[open]')) open.add(panelKey(el));
 const rosters=[...content.querySelectorAll('.roster-more[aria-expanded=true]')].map(b=>b.getAttribute('aria-controls'));
 return {boxes,open,rosters,y:window.scrollY};
}
function restoreLayout(layout) {
 if (!layout) return;
 for (const el of content.querySelectorAll('details')) el.open=layout.open.has(panelKey(el));
 for(const button of content.querySelectorAll('.roster-more')){
  if(layout.rosters?.includes(button.getAttribute('aria-controls')))setRosterExpanded(button,true);
 }
 for (const el of content.querySelectorAll('.tablebox')) {
  const prior=layout.boxes.get(panelKey(el)+'|'+el.querySelector('thead')?.textContent);
  if (prior) [el.scrollTop,el.scrollLeft]=prior;
 }
 window.scrollTo(0,layout.y);
}
function updateHeading() {
 document.querySelector('.heading :is(#market-timing,#funding-timing)')?.remove();
 document.getElementById('main').dataset.page=state.page;
 document.getElementById('title').textContent=PAGES[state.page];
 document.title=PAGES[state.page]+' · A 股资金面观察站';
 buildDirectory();
}
function render() {
 closeInfo();
 const pages={market:marketPage,funds:fundsPage,etf:etfPage,industry:industryPage,themes:themesPage,short:shortPage,sources:sourcesPage};
 charts=[];
 content.innerHTML=state.page==='funds'?fundingWorkspace():dailyEdition?dailyPage():pages[state.page]();
 if(state.page==='sources')content.querySelector('#step-catalog')?.insertAdjacentHTML('beforeend',fundingSources());
 if(!dailyEdition&&state.page==='industry')content.insertAdjacentHTML('beforeend',
  styleSection(data.styles)+sectionBlock('major',fundMajor()));
 renderBook();
 mountCharts();
 if(state.page==='market')renderMarketTiming();
 if(state.page==='funds')renderFundingTiming();
}
async function fetchJSON(url,options) {
 const res=await fetch(url,options);
 if (!res.ok) throw Error('HTTP '+res.status+' '+url);
 return res.json();
}
async function loadPage(page,view) {
 if(dailyEdition)return loadDailySnapshot(view);
 manifestPromise ??= fetchJSON(document.querySelector('meta[name="snapshot-index"]').content).catch(e=>{manifestPromise=null;throw e;});
 const manifest=await manifestPromise;
 const entry=manifest.views[view].pages[page];
 if (!snapshots.has(entry.file)) {
  snapshots.set(entry.file,fetchJSON('data/'+entry.file+'?v='+entry.sha256.slice(0,12)).then(incoming=>{
   if (incoming.view!==view || incoming.cutoff!==manifest.views[view].cutoff || incoming.tradeDate!==manifest.tradeDate) throw Error('视图与数据清单不一致');
   return incoming;
  }).catch(e=>{snapshots.delete(entry.file);throw e;}));
 }
 return snapshots.get(entry.file);
}
function focusObject(id, focus=false,block='nearest') {
 const el=document.getElementById(id);
 if (!el) return;
 for(let parent=el.parentElement;parent;parent=parent.parentElement)if(parent.matches('details'))parent.open=true;
 if (focus) {el.tabIndex=-1;el.focus({preventScroll:true});}
 el.scrollIntoView({block});
}
function routeTarget() {
 if (state.page==='short'&&(state.board||state.streak||state.direction==='down')) return 'close-members';
 if (state.etfCode||state.selectedIndex||state.industryCode||state.theme) return 'focus-detail';
 if (state.etfSubgroup) return 'etf-products';
 return '';
}
async function navigate() {
 closeInfo();
 const step=++navigationId, oldPage=state.page, oldSection=state.section, oldTarget=state.etfCode||state.industryCode||state.selectedIndex||state.theme, oldLayout=data?captureLayout():null;
 try{
  await initializeIssues();
  if(['market','sources'].includes(location.hash.slice(1).split('&')[0]||'market'))await initializeMarketTiming();
 }catch(e){
  if(step===navigationId)showIssueError(e);
  return;
 }
 if(step!==navigationId)return;
 if (lastRoute && oldLayout) layouts.set(lastRoute,oldLayout);
 const requested=parseRoute();
 if(data&&oldPage==='funds'&&requested.page===oldPage&&requested.view===state.view&&requested.fundMode===state.fundMode){
  Object.assign(state,requested);
  syncRoute();
  if(state.section)focusObject('step-'+state.section,false,'start');
  else window.scrollTo(0,0);
  updateWaypoint();
  return;
 }
 Object.assign(state,requested);
 if(state.page==='market')lastMarketView=state.view;
 if(!dailyEdition)sessionStorage.setItem('flow-view',state.view);
 updateHeading();
 const route=routeHash(state.page,state.view), saved=layouts.get(route);
 lastRoute=route;
 if (location.hash!==route) history.replaceState(null,'',route);
 content.setAttribute('aria-busy','true');
 data=null;
 content.innerHTML='<p class="loading" role="status">正在读取'+esc(PAGES[state.page])+'…</p>';
 try{
  let incoming=state.page==='market'?await loadMarketEdition(state.view):await loadPage(state.page,state.view);
  if(state.page==='funds')incoming=await withFunding(incoming,state.view);
  if(state.page==='industry'&&state.fundMode!=='snapshot')incoming=await withFundingResearch(incoming);
  if (step!==navigationId) return;
  data=incoming; render();
  if (state.section && state.section!==oldSection && document.getElementById('step-'+state.section)) focusObject('step-'+state.section,false,'start');
  else if (!state.section && routeTarget()==='focus-detail' && oldTarget!==(state.etfCode||state.industryCode||state.selectedIndex||state.theme)) focusObject('focus-detail',false,'start');
  else if (saved) restoreLayout(saved);
  else if (oldLayout && oldPage===state.page) restoreLayout(oldLayout);
  else {
   window.scrollTo(0,0);
   const target=routeTarget();
   if (target) focusObject(target,false,'start');
  }
 }catch(e){
  if (step===navigationId) content.innerHTML='<p class="loading" role="status">当期数据读取失败。 <button data-act="reload">重新读取</button></p>';
  console.error(e);
 }finally{if(step===navigationId) content.removeAttribute('aria-busy');}
}

function actionControl(action,key) {
 return content.querySelector('[data-act="'+CSS.escape(action)+'"][data-key="'+CSS.escape(key)+'"]');
}
function handleAction(action,key,node) {
 let target='';
 switch(action) {
  case 'index': state.selectedIndex=key===state.selectedIndex?null:key; break;
  case 'clearIndex': state.selectedIndex=null; break;
  case 'etfCategory': state.etfCategory=key;state.etfSubgroup='';state.etfCode=null;state.etfQuery='';state.etfPage=1;break;
  case 'etfMode': state.etfMode=key==='review'&&state.view==='morning'?'review':'asof';state.etfPage=1;break;
  case 'etfSubgroup': state.etfSubgroup=key;state.etfCode=null;state.etfQuery='';state.etfPage=1;target='etf-products';break;
  case 'etfPage': state.etfPage=Math.max(1,+key||1);state.etfCode=null;target='etf-products';break;
  case 'etf': state.etfCode=key===state.etfCode?null:key;break;
  case 'sector': state.industryCode=key===state.industryCode?null:key;break;
  case 'etfSort':case 'sectorSort': {
   const pre=action==='etfSort'?'etf':'industry';
   state[pre+'Descending']=state[pre+'Sort']===key?!state[pre+'Descending']:true;
   state[pre+'Sort']=key;
   if(pre==='etf')state.etfPage=1;
   break;
  }
  case 'limit': {
   const [board,direction]=key.split('|');
   if (state.page!=='short') {location.hash=routeHash('short',state.view,{...defaults,board,direction});return;}
   Object.assign(state,{board,direction,streak:''});break;
  }
  case 'streak': state.streak=key; if(key){state.board='';state.direction='up';} target='close-members';break;
  case 'theme': state.theme=key===state.theme?'':key;break;
  case 'cohortFilter': state.cohortFilter=key;break;
  default: return;
 }
 const layout=captureLayout(), focusWasControl=node===document.activeElement;
 const detailAction=['index','etf','sector','theme'].includes(action);
 if (detailAction && key) detailOrigin={action,key};
 state.section='';
 render(); syncRoute(); restoreLayout(layout);
 if (detailAction && key && document.getElementById('focus-detail')) target='focus-detail';
 if (target) {focusObject(target,focusWasControl,target==='focus-detail'?'nearest':'start');return;}
 const origin=(action==='clearIndex'||(detailAction&&!key))&&detailOrigin;
 const button=origin?actionControl(origin.action,origin.key):actionControl(action,key);
 if (focusWasControl && button) button.focus({preventScroll:true});
 if (origin && button) button.scrollIntoView({block:'nearest'});
}

document.addEventListener('click',e=>{
 const jump=e.target.closest('[data-jump]');
 if(jump){e.preventDefault();focusObject(jump.dataset.jump,true,'start');return;}
 const anchor=e.target.closest('[data-section]');
 if(anchor && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey){
  if(anchor.dataset.sectionPage===state.page && location.hash===anchor.hash){
   e.preventDefault();
   if(anchor.hasAttribute('data-page-start'))window.scrollTo(0,0);
   else focusObject('step-'+anchor.dataset.section,true,'start');
  }
  return;
 }
 const nav=e.target.closest('#chapter-nav a');
 if(nav && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey){
  e.preventDefault();
  const page=nav.dataset.page||'market';
  const route=routeHash(page,chapterView(page),defaults);
  if (location.hash===route) window.scrollTo(0,0); else location.hash=route;
  return;
 }
 const node=e.target.closest('[data-act]');
 if(!node) return;
 if(node.dataset.act==='reload'){navigate();return;}
 if(data) handleAction(node.dataset.act,node.dataset.key||'',node);
});
content.addEventListener('input', event=>{
 if(event.target.id==='etf-search') queueMicrotask(syncRoute);
});
history.scrollRestoration='manual';
window.addEventListener('hashchange',navigate);
window.addEventListener('DOMContentLoaded',navigate);

