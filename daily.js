'use strict';

const exampleDate='2026-12-01';
const dailyManifestUrl='data/daily/manifest.json';
const observationLabels={close:'盘后',morning:'次晨',disclosed:'披露补齐'};
const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const issueSelect=document.getElementById('issue-select');
let dailyEdition=null, issueViews={}, issueReady;

function issueUrl(value){
 const url=new URL(location.href);
 if(value)url.searchParams.set('issue',value);
 else url.searchParams.delete('issue');
 url.hash=state.page+(state.section?'&at='+encodeURIComponent(state.section):'');
 return url;
}
issueSelect.addEventListener('change',()=>location.assign(issueUrl(issueSelect.value)));

function initializeIssues(){
 if(!issueReady)issueReady=chooseIssue().catch(e=>{issueReady=null;throw e;});
 return issueReady;
}

async function chooseIssue(){
 const requested=new URL(location.href).searchParams.get('issue');
 let items;
 try{
  const catalog=await fetchJSON(dailyManifestUrl,{cache:'no-cache'});
  if(catalog.schemaVersion!==1||!Array.isArray(catalog.issues))throw Error('每日清单格式异常');
  items=catalog.issues.filter(i=>datePattern.test(i.tradeDate)&&Object.keys(observationLabels).some(v=>i.views?.[v]));
 }catch(e){
  if(requested!==exampleDate)throw e;
  items=[];
 }
 const key=i=>i.tradeDate===exampleDate?'daily-'+exampleDate:i.tradeDate;
 const chosen=requested|| (items.length?key(items[0]):exampleDate);
 const options=items.length?[new Option('最新交易日 · '+items[0].tradeDate,'')]:[];
 options.push(...items.map(issue=>new Option(issue.tradeDate,key(issue))));
 options.push(new Option(exampleDate+' · 完整范例',exampleDate));
 issueSelect.replaceChildren(...options);
 issueSelect.closest('.issue-picker').hidden=false;
 if(chosen===exampleDate){
  manifestPromise??=fetchJSON(document.querySelector('meta[name="snapshot-index"]').content).catch(e=>{manifestPromise=null;throw e;});
  issueViews=(await manifestPromise).views;
 }else{
  dailyEdition=items.find(i=>key(i)===chosen);
  if(!dailyEdition)throw Error('没有发布所选交易日');
  issueViews=dailyEdition.views;
 }
 issueSelect.value=!requested&&items.length?'':chosen;
}

function showIssueError(error){
 const latest=new URL(location.href);
 latest.searchParams.delete('issue');
 content.innerHTML='<p role="status">'+esc(error.message==='没有发布所选交易日'?error.message:'暂时无法读取期次清单')+'。 '+
 '<a href="'+esc(latest.href)+'">查看最新一期</a> · <a href="'+esc(issueUrl(exampleDate).href)+'">查看完整范例</a> · <button data-act="reload">重新读取</button></p>';
}

function beijingParts(stamp){
 const d=new Date(stamp);
 if(Number.isNaN(d.getTime()))return null;
 const fields=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(d);
 return Object.fromEntries(fields.map(p=>[p.type,p.value]));
}

function displayObservationTimes(){
 for(const b of document.querySelectorAll('[data-view]')){
  const view=b.dataset.view, entry=issueViews[view];
  b.hidden=!entry;
  b.setAttribute('aria-pressed',String(view===state.view));
  if(!entry)continue;
  const stamp=dailyEdition?entry.observedAt:entry.cutoff, clock=beijingParts(stamp);
  const label=observationLabels[view];
  const seconds=clock&&entry.previousObservations?.length?':'+clock.second:'';
  b.innerHTML=(clock?Number(clock.month)+'/'+Number(clock.day)+' ':'')+label+
   (clock?' <time datetime="'+esc(stamp)+'">'+clock.hour+':'+clock.minute+seconds+'</time>':'');
 }
 document.getElementById('cutoff-label').textContent=dailyEdition?'采集时间（北京时间）':'观察截止（北京时间）';
}

function preferredView(){
 return ['disclosed','morning','close'].find(view=>hasView(view));
}
function hasView(view){
 return Object.hasOwn(observationLabels,view)&&Object.hasOwn(issueViews,view)&&Boolean(issueViews[view]);
}
function dailyFile(view,entry){
 if(!dailyEdition||!hasView(view))throw Error('未发布该观察时点');
 const prefix=dailyEdition.tradeDate+'/'+view;
 const file=entry.file;
 const suffix=/^(?:-(?:[01]\d|2[0-3])[0-5]\d[0-5]\d-[\da-fA-F]{12})?\.json$/;
 if(typeof file!=='string'||!file.startsWith(prefix)||!suffix.test(file.slice(prefix.length)))throw Error('每日快照路径异常');
 return 'data/daily/'+file+'?v='+encodeURIComponent(entry.sha256);
}
async function loadDailySnapshot(view){
 const entry=dailyEdition.views[view], url=dailyFile(view,entry);
 if(!snapshots.has(url)){
  snapshots.set(url,fetchJSON(url).then(s=>{
   if(s.tradeDate!==dailyEdition.tradeDate||s.view!==view||s.observedAt!==entry.observedAt||!Array.isArray(s.sections))throw Error('每日快照与清单不一致');
   return s;
  }).catch(e=>{snapshots.delete(url);throw e;}));
 }
 return snapshots.get(url);
}

const statusNames={ok:'已采集',partial:'部分可核',unavailable:'未取得'};
function sectionOrigins(s){
 if(s.id==='etf-pcf')return link('上交所申赎清单目录','https://www.sse.com.cn/disclosure/fund/etflist/')+' · '+link('深交所申赎清单目录','https://www.szse.cn/disclosure/fund/currency/index.html');
 const kinds=['market-indices','market-exchanges','funds-margin','etf-groups','etf-products','national-products'];
 if(!kinds.includes(s.id))return link(s.sourceName||'原始来源',s.sourceUrl);
 const list=s.id==='etf-groups'?(data.sections.find(item=>item.id==='etf-products')?.rows||[]):s.rows;
 const sources=new Map();
 const names={'csindex.com.cn':'中证指数','cnindex.com.cn':'国证指数','sse.com.cn':'上交所','szse.cn':'深交所','bse.cn':'北交所','github.com':'国家队资金动向站'};
 const add=url=>{
  if(!url||!safeUrl(url))return;
  const host=new URL(url).hostname;
  const domain=Object.keys(names).find(key=>host===key||host.endsWith('.'+key));
  const name=names[domain]||s.sourceName;
  if(!sources.has(name))sources.set(name,url);
 };
 add(s.sourceUrl);
 for(const r of list){add(r.sourceUrl);add(r.quoteSourceUrl);}
 return [...sources].map(([name,url])=>link(name,url)).join(' · ');
}
function dailyHelp(s){
 const lines=(s.note||'').split(/(?<=[。；])\s*/).map(line=>line.trim()).filter(Boolean);
 const remarks=lines.length>1?'<ul>'+lines.map(line=>'<li>'+esc(line)+'</li>').join('')+'</ul>':(lines.length?note(esc(lines[0])):'');
 const byMarket=s.id==='global-equity'||s.id==='global-cross';
 const source=byMarket?'<a href="'+esc(sectionLink('sources','evidence-'+s.id))+'">各品种报价与成交原件</a>':sectionOrigins(s);
 return remarks+note(source);
}
function dailyCell(record,column){
 const k=column.key, value=record[k];
 if(value==null||value==='')return '—';
 if(k==='sourceUrl'||k==='url'||k==='navSourceUrl')return link('原件',value);
 if(typeof value==='string'&&/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(value)){
  const clock=beijingParts(value);
  if(clock)return esc(clock.month+'-'+clock.day+' '+clock.hour+':'+clock.minute);
 }
 if(typeof value!=='number')return esc(Array.isArray(value)?value.join('、'):value);
 if(/(?:Pct|percent)$/i.test(k)||/[%％]/.test(column.label)){
  return /^(?:change|five|delta|above|excess|relative)/i.test(k)||/涨跌|相对|变动|变化|超额|收益|回报|溢价/.test(column.label)?colored(value,'%'):fmt(value)+'%';
 }
 if(/Pp$/.test(k))return colored(value);
 if(['shares','previousShares','deltaShares'].includes(k))return k==='deltaShares'?colored(value,'',4):fmt(value,4);
 if(k==='nav')return fmt(value,4);
 if(['estimatedFlow','unadjustedValue','flow','net','deltaYi'].includes(k))return colored(value);
 return fmt(value,Number.isInteger(value)&&!/额|点|价|余额|净值|报价/.test(column.label)?0:2);
}
function dailyTable(section,rows=section.rows,customCell){
 const name=section.columns.find(c=>c.key==='name'), code=section.columns.find(c=>c.key==='code');
 const cols=name&&code?[name,...section.columns.filter(c=>c!==name&&c!==code)]:section.columns;
 return table(cols.map(c=>esc(c.label)+(code&&c===name?' / 代码':'')),rows.map(r=>row(cols.map((c,i)=>{
  const special=customCell?.(r,c);
  let result=special??dailyCell(r,c);
  if(special==null&&(c===name||(i===0&&!name))&&r.sourceUrl&&r[c.key]!=null)result=link(r[c.key],r.sourceUrl);
  return result+(code&&c===name?'<span class="code">'+esc(r.code)+'</span>':'');
 }))).join(''),rows.length>25);
}
function indexReadout(r){
 return '<small>收盘 '+fmt(r.close)+' 点<br>指数成交 '+fmt(r.amountYi)+' 亿</small>';
}
function dailyIndexPanel(s){
 const pairs=['上海','深圳','创业板','科创板'];
 const cards=pairs.map(pair=>{
  const list=s.rows.filter(r=>r.pair===pair);
  const main=list.find(r=>r.group==='主要指数'),second=list.find(r=>r.group==='代表指数');
  return '<div class="pair"><div class="pair-top">'+(main?pick(main.name,'index',main.code):esc(pair))+'</div><div class="pct">'+
   colored(main?.changePct,'%')+'</div>'+(main?indexReadout(main):empty('暂无该市场指数'))+(second?'<div class="compare">'+
   pick(second.name,'index',second.code)+colored(second.changePct,'%')+'</div>'+indexReadout(second):'')+'</div>';
 }).join('');
 const selected=s.rows.find(r=>r.code===state.selectedIndex);
 function detail(r){
  if(!r)return '';
  const history=(r.history||[]).filter(p=>p.date<=data.tradeDate&&num(p.close));
  return '<div class="detail" id="focus-detail"><div class="panel-head"><h3>'+esc(r.name)+'</h3>'+closeDetail('clearIndex')+'</div>'+
   indexReadout(r)+(history.length>1?plot(history.map(p=>({date:p.date,value:p.close})),{title:r.name+'收盘走势',label:'收盘',unit:'点',height:140}):'')+
   note(link('指数原始行情',r.sourceUrl||s.sourceUrl))+'</div>';
 }
 const tier=s.rows.filter(r=>r.group==='市值梯队');
 const body='<div class="market-grid">'+cards+'</div>'+detail(selected&&pairs.includes(selected.pair)?selected:null);
 let outputs=panel('同市场指数对照',body,dailyStatus(s),'',dailyHelp(s));
 if(tier.length){
  const span=Math.max(1,...tier.map(r=>Math.abs(Number(r.changePct)||0)));
  const bars=tier.map(r=>{
   const bar='<div class="bar-track"><i style="'+(r.changePct<0?'right:50%;background:var(--green)':'left:50%;background:var(--red)')+';width:'+Math.abs(Number(r.changePct)||0)/span*48+'%"></i></div>';
   return row([pick(r.name,'index',r.code)+'<span class="code">'+esc(r.pair)+'</span>',bar,colored(r.changePct,'%'),fmt(r.close),fmt(r.amountYi)]);
  }).join('');
  outputs+=panel('市值梯队',table(['指数','当日相对幅度','涨跌幅','收盘（点）','指数成交（亿元）'],bars)+detail(selected&&!pairs.includes(selected.pair)?selected:null));
 }
 return outputs;
}

function dailyTurnover(s){
 const history=s.rows.filter(r=>r.date<=data.tradeDate&&num(r.amountYi)).slice().sort((a,b)=>a.date.localeCompare(b.date));
 if(!history.length)return '';
 const last=history.at(-1);
 const reference=data.sections.find(item=>item.id==='market-indices')?.rows.find(r=>r.code==='000985');
 const metrics='<div class="summary">'+metric('成交额（亿元）',fmt(last.amountYi),esc(last.date))+metric('较上一交易日',colored(last.deltaPct,'%'),num(last.deltaYi)?signed(last.deltaYi)+' 亿元':'')+
  (reference?metric('中证全指收盘（点）',fmt(reference.close),colored(reference.changePct,'%')):'')+'</div>';
 const chart=plot(history.map(r=>({date:r.date,value:r.amountYi})),{title:'中证全指成交额',label:'成交额',unit:'亿元',bars:true,refs:[{value:last.mean5Yi,color:'#926d32'},{value:last.mean20Yi,color:'#46698d'}],height:162});
 return metrics+chart+table(['比较基准','成交额（亿元）','当日相对'],[['上一交易日',last.previousYi,last.deltaPct],['前 5 个交易日均额',last.mean5Yi,last.above5Pct],['前 20 个交易日均额',last.mean20Yi,last.above20Pct]].map(([a,b,c])=>row([a,fmt(b),colored(c,'%')])).join(''));
}

function dailyGlobal(s){
 const gid=s.id==='global-equity'?'global-equity':'cross-market';
 const selected=state.globalSelected[gid], item=s.rows.find(r=>r.id===selected);
 const detailId='global-detail-'+gid;
 const equities=s.id==='global-equity';
 const headings=[equities?'指数':'品种',equities?'收盘（点）':'报价','涨跌幅','当地交易日','观察时点（北京）'];
 if(equities&&s.rows.some(r=>'turnoverDisplay' in r||num(r.turnover)))headings.push('市场成交额');
 let rows='',previousGroup='';
 for(const r of s.rows){
  const group=r.region==='美国'?'美国':'亚洲';
  if(equities&&group!==previousGroup){rows+='<tr class="group"><th scope="rowgroup" colspan="'+headings.length+'">'+group+'</th></tr>';previousGroup=group;}
  const name='<button type="button" class="pick" data-global-row="'+esc(r.id)+'" data-global-section="'+gid+'" aria-controls="'+detailId+'" aria-expanded="'+(selected===r.id)+'">'+esc(r.name)+'</button>';
  const region=equities&&group!=='美国'?'<span class="code">'+esc(r.region)+'</span>':'';
  const price=fmt(r.value,r.id==='usdcnh'?4:2)+(equities||!num(r.value)?'':' <small>'+esc(r.unit)+'</small>');
  const cells=[name+region,price,colored(r.changePct,'%'),esc(r.date||'—'),dailyCell(r,{key:'observedAt',label:'观察时点'})];
  if(headings.length>5){
   const turnover=r.turnoverDisplay||(num(r.turnover)?fmt(r.turnover)+' '+(r.turnoverUnit||''):'—');
   cells.push(esc(turnover));
  }
  rows+=row(cells);
 }
 const amountEvidence=item?.turnoverSourceUrl?note([item.turnoverDate&&esc(item.turnoverDate),item.turnoverScope&&esc(item.turnoverScope),link('市场成交原件',item.turnoverSourceUrl)].filter(Boolean).join(' · ')):'';
 const detail=item?'<div class="detail" id="'+detailId+'"><h3>'+esc(item.name)+'</h3>'+(item.detail?note(esc(item.detail)):'')+note(link(item.sourceName||'报价来源',item.sourceUrl||s.sourceUrl))+amountEvidence+'</div>':'';
 return panel(equities?'境外主要股指':'跨市场观察',table(headings,rows)+detail,dailyStatus(s),'global-'+gid,dailyHelp(s));
}

const productsPerPage=40;
function dailyEtfRows(s){
 const query=state.etfQuery.trim().toLocaleLowerCase();
 const items=s.rows.filter(r=>(!state.etfSubgroup||r.category===state.etfSubgroup)&&[r.code,r.name,r.category,r.exchange].some(v=>String(v??'').toLocaleLowerCase().includes(query)));
 const pages=Math.max(1,Math.ceil(items.length/productsPerPage));
 state.etfPage=Math.min(state.etfPage,pages);
 const start=(state.etfPage-1)*productsPerPage;
 const shown=items.slice(start,start+productsPerPage);
 const pagination=pages<=1?'':'<div class="daily-pagination">'+[[-1,'上一页'],[1,'下一页']].map(([delta,label])=>{
  const number=state.etfPage+delta;
  return '<button type="button" data-act="etfPage" data-key="'+number+'"'+(number<1||number>pages?' disabled':'')+'>'+label+'</button>';
 }).join('')+'<span>'+state.etfPage+' / '+pages+' 页</span></div>';
 const summary='<p class="metadata" aria-live="polite">'+(items.length?'共 '+fmt(items.length,0)+' 只'+(pages>1?'，显示 '+(start+1)+'–'+(start+shown.length)+' 只':''):'没有匹配的产品')+'</p>';
 const detail=items.find(r=>r.code===state.etfCode);
 const scanFields=['name','code','estimatedFlow','deltaShares','nav','shares','category'];
 if(s.rows.some(r=>r.date!==data.tradeDate))scanFields.push('date');
 const scanColumns=scanFields.map(key=>s.columns.find(c=>c.key===key)).filter(Boolean);
 const tab=shown.length?dailyTable({...s,columns:scanColumns},shown,(r,c)=>c.key==='name'?pick(r.name,'etf',r.code):null):'';
 const links=detail?[link(detail.sourceName||'交易所原件',detail.sourceUrl||s.sourceUrl),detail.navSourceUrl&&link('净值披露原件',detail.navSourceUrl)].filter(Boolean).join(' · '):'';
 return summary+tab+pagination+(detail?'<div class="detail" id="focus-detail"><div class="panel-head"><h3>'+esc(detail.name)+' <span class="code">'+esc(detail.code)+'</span></h3>'+closeDetail('etf')+'</div><dl class="product-facts">'+s.columns.filter(c=>!['name','code'].includes(c.key)).map(c=>'<div><dt>'+esc(c.label)+'</dt><dd>'+dailyCell(detail,c)+'</dd></div>').join('')+'</dl>'+note(links)+'</div>':'');
}
function dailyProducts(s){
 return '<div class="toolbar"><label for="daily-etf-search">搜索 ETF</label><input id="daily-etf-search" type="search" placeholder="代码、名称或类别" value="'+esc(state.etfQuery)+'">'+(state.etfSubgroup?pick('清除「'+state.etfSubgroup+'」筛选','etfSubgroup',''):'')+'</div>'+
 '<div id="etf-products"><div id="daily-etf-results">'+dailyEtfRows(s)+'</div></div>';
}
content.addEventListener('input',e=>{
 if(e.target.id!=='daily-etf-search')return;
 state.etfQuery=e.target.value;
 state.etfPage=1;
 state.etfCode=null;
 const section=data.sections.find(s=>s.id==='etf-products');
 document.getElementById('daily-etf-results').innerHTML=dailyEtfRows(section);
 syncRoute();
});

function dailySectorTable(s){
 if(s.id==='industry-primary')return industryRanking(s.rows,true)+dailyTable(s,s.rows,(r,c)=>c.key==='name'?pick(r.name,'sector',r.code):null);
 const all=data.sections.find(section=>section.id==='industry-primary')?.rows||[];
 const parent=all.find(r=>r.code===state.industryCode);
 const rows=parent?s.rows.filter(r=>r.parent===parent.code):s.rows;
 const header=parent?'<div class="detail" id="focus-detail"><div class="panel-head"><h3>'+esc(parent.name)+'</h3>'+closeDetail('sector')+'</div>'+
  (parent.history?.length?plot(parent.history.map(r=>({date:r.date,value:r.close})),{title:parent.name+'收盘走势',unit:'点',label:'收盘',height:140}):'')+'</div>':'';
 return header+(rows.length?industryRanking(rows,false)+dailyTable(s,rows):empty('该行业本期没有可核的二级行业记录。'));
}

function dailyShortMembers(s){
 const boards=[...new Set(s.rows.map(r=>r.board).filter(Boolean))];
 const controls=[['up','涨停'],['down','跌停']].map(([key,label])=>'<button data-act="limit" data-key="'+esc(state.board+'|'+key)+'" aria-pressed="'+(key===state.direction)+'">'+label+'</button>').join('');
 const tabs=['',...boards].map(b=>'<button data-act="limit" data-key="'+esc(b+'|'+state.direction)+'" aria-pressed="'+(b===state.board)+'">'+esc(b||'全部板块')+'</button>').join('');
 const items=s.rows.filter(r=>r.direction===state.direction&&(!state.board||r.board===state.board)&&(!state.streak||r.tier===state.streak));
 return '<div id="close-members"><div class="filters">'+controls+'</div><div class="filters">'+tabs+
  (state.streak?pick('清除「'+state.streak+'」筛选','streak',''):'')+'</div>'+(
  items.length?dailyTable(s,items):empty('该组本期没有对应记录。'))+'</div>';
}
function dailyThemes(s){
 const themes=[...new Map(s.rows.map(r=>[r.theme,r.count])).entries()].sort((a,b)=>b[1]-a[1]);
 const selected=themes.some(([name])=>name===state.theme)?state.theme:themes[0][0];
 const first=themes.slice(0,6);
 if(!first.some(([name])=>name===selected))first[first.length-1]=themes.find(([name])=>name===selected);
 const rest=themes.filter(t=>!first.includes(t));
 const buttons=items=>items.map(([name,count])=>'<button data-act="theme" data-key="'+esc(name)+'" aria-pressed="'+(name===selected)+'">'+esc(name)+' '+fmt(count,0)+'</button>').join('');
 const items=s.rows.filter(r=>r.theme===selected);
 const columns=s.columns.filter(c=>c.key!=='theme'&&c.key!=='count');
 const more=rest.length?'<details class="more-themes"><summary>其余 '+rest.length+' 个题材</summary><div class="filters">'+buttons(rest)+'</div></details>':'';
 return '<div class="filters">'+buttons(first)+'</div>'+more+'<div id="focus-detail" class="detail"><h3>'+esc(selected)+'</h3>'+dailyTable({...s,columns},items)+'</div>';
}

function dailyStatus(s){
 const datedByRow=['global-equity','global-cross','national-products','etf-pcf'].includes(s.id);
 const date=!datedByRow&&s.date!==data.tradeDate?'统计日 '+esc(s.date):'';
 if(s.status==='ok')return date;
 let text=statusNames[s.status]||'状态待核';
 if(s.rows.length){
  if(s.id==='etf-groups'){
   const total=s.rows.reduce((n,r)=>n+(r.products||0),0), covered=s.rows.reduce((n,r)=>n+(r.estimatedCount||0),0);
   if(total)text='可估算 '+fmt(covered,0)+' / '+fmt(total,0)+' 只';
  }else if(s.id==='etf-pcf'){
   const total=data.sections.find(t=>t.id==='etf-products')?.rows.length;
   if(total)text='已核净值 '+fmt(s.rows.length,0)+' / '+fmt(total,0)+' 只';
  }else if(s.id==='global-equity'||s.id==='global-cross'){
   const count=s.rows.filter(r=>num(r.value)).length;
   if(count<s.rows.length)text=count+' / '+s.rows.length+' 项有报价';
  }
 }
 return [date,'<span class="daily-status">'+esc(text)+'</span>'].filter(Boolean).join(' · ');
}
function rosterView(s,expanded=false){
 const national=s.id==='national-products';
 const dates=national?[['date','申赎'],['amountDate','成交']]:[['date','估值日']];
 const common=new Map();
 for(const [key,label] of dates){
  const day=s.rows[0][key];
  if(day&&s.rows.every(r=>r[key]===day))common.set(key,label+' '+esc(day));
 }
 const columns=s.columns.filter(c=>!common.has(c.key));
 const rows=expanded?s.rows:s.rows.slice(0,5);
 const formatRow=(r,c)=>c.key==='amount'&&r.quoteSourceUrl&&num(r.amount)?link(fmt(r.amount),r.quoteSourceUrl):null;
 return {table:dailyTable({...s,columns},rows,formatRow),dates:[...common.values()],hasMore:rows.length<s.rows.length,
  buttonText:expanded?'收起名单':'查看全部 '+fmt(s.rows.length,0)+' 只'};
}
function fundRoster(s){
 const view=rosterView(s), id='roster-'+s.id;
 const button=view.hasMore?'<button type="button" class="roster-more" aria-expanded="false" aria-controls="'+id+'">'+view.buttonText+'</button>':'';
 return panel(s.title,'<div id="'+id+'">'+view.table+'</div>'+button,
  [...view.dates,dailyStatus(s)].filter(Boolean).join(' · '),'',dailyHelp(s));
}
function setRosterExpanded(button,expanded){
 if(button.getAttribute('aria-expanded')===String(expanded))return;
 const region=document.getElementById(button.getAttribute('aria-controls'));
 const s=data.sections.find(item=>'roster-'+item.id===region.id);
 const view=rosterView(s,expanded);
 region.innerHTML=view.table;
 button.setAttribute('aria-expanded',String(expanded));
 button.textContent=view.buttonText;
}
content.addEventListener('click',event=>{
 const button=event.target.closest('.roster-more');
 if(button)setRosterExpanded(button,button.getAttribute('aria-expanded')!=='true');
});
function dailySection(s){
 if(!s.rows.length)return panel(s.title,empty(s.status==='ok'?'本期原表未列记录。':'本期未取得数据。'),s.date!==data.tradeDate?esc(s.date):'','',dailyHelp(s));
 if(s.id==='market-indices')return dailyIndexPanel(s);
 if(s.id==='global-equity'||s.id==='global-cross')return dailyGlobal(s);
 let body;
 switch(s.id){
  case 'market-turnover':body=dailyTurnover(s);break;
  case 'market-limits':body=dailyTable(s,s.rows,(r,c)=>['up','down'].includes(c.key)&&r[c.key]!=null?pick(fmt(r[c.key],0),'limit',r.board+'|'+c.key):null);break;
  case 'etf-groups':
   body=etfRanking(s.rows)+table(['类别','净申赎估算小计（亿元）','可估算 / 样本（只）','份额可比（只）','同日净值（只）'],
    s.rows.map(r=>row([pick(r.category,'etfSubgroup',r.category),colored(r.flow),
     fmt(r.estimatedCount,0)+' / '+fmt(r.products,0),fmt(r.withDelta,0),fmt(r.withNav,0)])).join(''));
   break;
  case 'etf-products':body=dailyProducts(s);break;
  case 'etf-pcf':case 'national-products':return fundRoster(s);
  case 'short-ladder':{
   const hasList=data.sections.some(item=>item.id==='short-members'&&item.rows.length);
   const columns=hasList?s.columns.filter(c=>c.key!=='members'):s.columns;
   body=dailyTable({...s,columns},s.rows,(r,c)=>c.key==='tier'&&hasList?pick(r.tier,'streak',r.tier):null);break;
  }
  case 'short-members':body=dailyShortMembers(s);break;
  case 'theme-members':body=dailyThemes(s);break;
  case 'industry-primary':case 'industry-secondary':body=dailySectorTable(s);break;
  default:body=dailyTable(s);
 }
 return panel(s.title,body,dailyStatus(s),'',dailyHelp(s));
}

function dailyDownloads(){
 const entry=issueViews[state.view];
 const current='<div class="filters"><a href="'+esc(dailyFile(state.view,entry))+'" download>下载本期数据 JSON</a> · <a href="'+dailyManifestUrl+'">查看每日数据清单</a></div>';
 const prior=entry.previousObservations||[];
 if(!prior.length)return current;
 const links=prior.slice().sort((a,b)=>Date.parse(b.observedAt)-Date.parse(a.observedAt)).map(previous=>{
  const t=beijingParts(previous.observedAt);
  const stamp=t?t.year+'-'+t.month+'-'+t.day+' '+t.hour+':'+t.minute+':'+t.second:previous.observedAt;
  return '<li><a download href="'+esc(dailyFile(state.view,previous))+'"><time datetime="'+esc(previous.observedAt)+'">'+esc(stamp)+'</time> · 下载 JSON</a></li>';
 });
 return current+'<div class="catalog-group"><h3>早期快照（北京时间）</h3><ul class="source-list">'+links.join('')+'</ul></div>';
}
function dailySources(){
 const groups=Object.keys(PAGES).filter(key=>key!=='sources').map(page=>{
  const sections=data.sections.filter(s=>s.page===page);
  if(!sections.length)return '';
  const body=sections.map(s=>{
   const byRow=['global-equity','global-cross','market-indices'].includes(s.id);
   const origins=byRow?s.rows.filter(r=>r.sourceUrl).flatMap(r=>r.turnoverSourceUrl?[link(r.name,r.sourceUrl),link(r.name+'成交额',r.turnoverSourceUrl)]:[link(r.name,r.sourceUrl)]):[];
   if(!origins.length)origins.push(sectionOrigins(s));
   return '<li id="step-evidence-'+esc(s.id)+'"><strong>'+esc(s.title)+'</strong> <span class="metadata">'+esc(statusNames[s.status]||'状态待核')+'</span>'+
    (s.note?note(esc(s.note)):'')+'<div class="catalog-links">'+origins.join(' · ')+'</div></li>';
  }).join('');
  return '<details class="catalog-group"><summary>'+esc(PAGES[page])+'</summary><ul class="source-list">'+body+'</ul></details>';
 }).join('');
 const exchange=data.sections.find(s=>s.id==='market-exchanges');
 const detail=exchange?'<details class="catalog-group"><summary>交易所及板块成交额</summary><div id="step-market-amounts">'+dailySection(exchange)+'</div></details>':'';
 return sectionBlock('catalog',groups+detail)+sectionBlock('downloads',dailyDownloads());
}
function dailyPage(){
 if(state.page==='sources')return dailySources();
 const sections=data.sections.filter(s=>s.page===state.page&&s.id!=='market-exchanges');
 const steps=pageSteps().filter(step=>!step[3]||step[3]===state.page);
 return steps.map(([id])=>{
  const items=sections.filter(s=>s.step===id);
  let body='';
  for(const s of items){
   body+=dailySection(s);
   if(s.id==='market-indices'&&data.sections.some(x=>x.id==='market-exchanges')){
    body+=note('<a href="'+esc(sectionLink('sources','market-amounts'))+'">交易所及板块成交额</a>');
   }
  }
  return sectionBlock(id,body||empty('本期尚未取得该项数据。'),items.length===1?items[0].title:undefined);
 }).join('');
}
