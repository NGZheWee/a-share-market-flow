'use strict';

const fundingControls={period:5,asset:'境内股票',etfRange:20,majorRange:20};
const fundingFiles=new Map();
function fundingFile(path){
 if(!fundingFiles.has(path)){
  const task=path.includes('.json.gz?')?fetch(path).then(async response=>{
   if(!response.ok)throw Error('读取复核数据失败');
   const bytes=new Uint8Array(await response.arrayBuffer());
   if(bytes[0]!==31||bytes[1]!==139)return JSON.parse(new TextDecoder().decode(bytes));
   return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  }):fetchJSON(path);
  fundingFiles.set(path,task.catch(e=>{fundingFiles.delete(path);throw e;}));
 }
 return fundingFiles.get(path);
}
async function withFunding(incoming,view){
 let base=incoming;
 if(!dailyEdition&&state.page==='funds'){
  const etf=await loadPage('etf',view);
  base={...incoming,etfs:etf.etfs,national:etf.national};
 }
 const [catalog]=await Promise.all([
  fundingFile('data/funding-research/index.json').catch(()=>({})),initializeMarketCalendar().catch(()=>null)
 ]);
 const entry=catalog[base.tradeDate];
 if(!entry)return base;
 const research=await fundingFile('data/funding-research/'+entry.file+'?v='+entry.sha256).catch(()=>null);
 if(!research||research.day!==base.tradeDate)return base;
 if(research.marginRankContext)return {...base,fundingReview:research};
 const archived=await fundingFile('data/margin-ranking-context.json').catch(()=>({}));
 return {...base,fundingReview:{...research,marginRankContext:archived[base.tradeDate]}};
}
function useFundingReview(){
 return Boolean(data.fundingReview)&&(state.fundMode==='review'||(state.fundMode!=='snapshot'&&
  !new URLSearchParams(location.search).has('issue')&&!new URLSearchParams(location.hash.split('&').slice(1).join('&')).has('view')));
}
function fundingModeBar(){
 if(!data.fundingReview)return '';
 const review=useFundingReview(),stamp=data.fundingReview.capturedAt;
 function tab(value,label,selected){
  return '<a href="'+esc(routeHash('funds',state.view,{...state,fundMode:value}))+'" '+(selected?'aria-current="true"':'')+'>'+label+'</a>';
 }
 return '<div class="fund-version">'+tab('snapshot','当时快照',!review)+tab('review','复核版',review)+
  '<time>'+esc((review?stamp:(data.observedAt||data.cutoff||'')).slice(0,16).replace('T',' '))+'</time></div>';
}
function sourceRows(id){return data.sections?.find(s=>s.id===id)?.rows||[];}
function research(){return useFundingReview()?data.fundingReview:{};}
function ds(rows,key){return rows.length&&rows.every(r=>num(r[key]))?rows.reduce((sum,r)=>sum+Number(r[key]),0):null;}
function validSum(rows,key){const valid=rows.filter(r=>num(r[key]));return valid.length?ds(valid,key):null;}
function pctOf(n,d){return num(n)&&num(d)&&d>0?100*n/d:null;}
function runSum(rows,key,n){return rows.length>=n?ds(rows.slice(-n),key):null;}
function flowStreak(rows,key){
 const sign=Math.sign(rows.at(-1)?.[key]);if(!sign)return '—';
 let i=rows.length;while(i&&num(rows[i-1][key])&&Math.sign(rows[i-1][key])===sign)i--;
 return (i===0?'至少':'')+(rows.length-i)+' 日'+(sign>0?'净流入':'净流出');
}
function sDate(s){return (s||'').slice(0,10);}
function fundStats(items){return '<div class="summary fund-stats">'+items.map(([label,value,foot])=>metric(label,value,foot||'')).join('')+'</div>';}
function fundPanel(title,body,date,help='',controls=''){return panel(title,body,date?esc(date):'','',help,controls);}
function noFundData(msg){return empty(msg||'本期尚无可核数据。');}
function disclosure(title,body){return '<details class="fund-detail"><summary>'+esc(title)+'</summary>'+body+'</details>';}
function fundOptions(key,values,current,label=''){
 return '<div class="filters fund-options" data-fund-options="'+esc(key)+'"'+(label?' role="group" aria-label="'+esc(label)+'"':'')+'>'+values.map(v=>{
  const [id,name]=Array.isArray(v)?v:[v,v];
  return '<button type="button" data-fund-control="'+esc(key)+'" data-value="'+esc(id)+'" aria-pressed="'+(String(id)===String(current))+'" class="'+(String(id)===String(current)?'on':'')+'">'+esc(name)+'</button>';
 }).join('')+'</div>';
}
function fchart(h,key,label,opts={}){
 return plot(h.map(r=>({...r,value:r[key]})),{title:label,label,unit:'亿元',height:200,...opts});
}
function cumulative(rows,key){
 let sum=0;return rows.filter(r=>num(r[key])).map(r=>({...r,cumulative:sum+=r[key]}));
}
function fundingMargin(){
 const extra=research();
 if(extra.margin?.length)return extra.margin;
 const markets=sourceRows('funds-margin').length?sourceRows('funds-margin'):(data.flows?.margin?.rows||[]);
 const sh=markets.find(r=>r.market==='沪市'),sz=markets.find(r=>r.market==='深市');
 const rows=(data.marginHistory?.rows||[]).map(r=>({date:r.date,balance:r.financing,short:r.short}));
 if(sh&&sz&&sh.date===sz.date){
  const both=[sh,sz],last={date:sh.date,balance:ds(both,'financing'),short:ds(both,'short'),buy:ds(both,'buy'),repay:ds(both,'repay')};
  last.net=num(last.buy)&&num(last.repay)?last.buy-last.repay:null;
  return [...rows.filter(r=>r.date<last.date),last];
 }
 return rows;
}
function connectRows(){
 if(research().connect?.length)return research().connect;
 if(sourceRows('funds-connect').length)return sourceRows('funds-connect');
 return (data.flows?.connect?.rows||[]).map(r=>({...r,channel:r.market+' · '+r.direction,date:r.date||data.tradeDate}));
}
function connectDaily(rows,side){
 const dates=Map.groupBy(rows.filter(r=>r.channel.includes(side)),r=>r.date);
 return [...dates].sort(([a],[b])=>a.localeCompare(b)).map(([date,rs])=>{
  const out={date};for(const k of ['net','turnover','buy','sell'])out[k]=rs.length===2?ds(rs,k):null;return out;
 });
}
function productRows(){
 const daily=sourceRows('etf-products');
 return daily.length?daily:(data.etfs?.rows||[]).map(r=>({...r,date:r.sharesDate||data.tradeDate}));
}
function etfDays(){
 const rows=productRows(),hist=research().etfDays||[];
 if(hist.length&&hist.at(-1).date===data.tradeDate){
  const observed=new Map(hist.map(r=>[r.date,r]));
  const calendar=research().margin?.filter(r=>r.date>=hist[0].date&&r.date<=data.tradeDate).map(r=>r.date)||[];
  return [...new Set([...calendar,...observed.keys()])].sort().map(date=>observed.get(date)||{date,products:[]});
 }
 const dates=Map.groupBy(rows.filter(r=>r.date&&r.date<=data.tradeDate),r=>r.date);
 const current=[...dates].map(([date,products])=>({date,products}));
 return [...hist.filter(h=>!dates.has(h.date)),...current].sort((a,b)=>a.date.localeCompare(b.date));
}
function etfSeries(asset){
 return etfDays().map(({date,products})=>{
  const rows=products.filter(r=>etfGroup(r)===asset);
  return {date,net:validSum(rows,'estimatedFlow'),valid:rows.filter(r=>num(r.estimatedFlow)).length,total:rows.length,
   plus:rows.filter(r=>r.estimatedFlow>0).length,minus:rows.filter(r=>r.estimatedFlow<0).length};
 });
}
function fundingWorkspace(){
 const topics={leverage:fundLeverage,subscriptions:fundEtfs,major:fundMajor,connect:fundConnect,supply:fundEquity};
 return pageSteps().map(([id])=>sectionBlock(id,topics[id]())).join('');
}
content.addEventListener('click',ev=>{
 const button=ev.target.closest('[data-fund-control]');
 if(!button)return;
 const key=button.dataset.fundControl,val=button.dataset.value;
 const heading=button.closest('.panel')?.getAttribute('aria-labelledby');
 fundingControls[key]=typeof fundingControls[key]==='number'?Number(val):val;
 const layout=captureLayout();
 render();
 restoreLayout(layout);
 const scope=heading?content.querySelector('[aria-labelledby="'+CSS.escape(heading)+'"]')||content:content;
 [...scope.querySelectorAll('[data-fund-control]')].find(b=>b.dataset.fundControl===key&&b.dataset.value===val)?.focus({preventScroll:true});
});

