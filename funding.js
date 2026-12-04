'use strict';

const fundingControls={range:'近一年',trend:'融资余额',benchmark:'hs300',buy:true,repay:true,period:1,asset:'境内股票',flowRange:20};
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
 const catalog=await fundingFile('data/funding-research/index.json').catch(()=>({}));
 const entry=catalog[base.tradeDate];
 if(!entry)return base;
 const research=await fundingFile('data/funding-research/'+entry.file+'?v='+entry.sha256).catch(()=>null);
 if(!research||research.day!==base.tradeDate)return base;
 return {...base,fundingReview:research};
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
function fundPanel(title,body,date){return panel(title,body,date?esc(date):'');}
function noFundData(msg){return empty(msg||'本期尚无可核数据。');}
function disclosure(title,body){return '<details class="fund-detail"><summary>'+esc(title)+'</summary>'+body+'</details>';}
function fundOptions(key,values,current){
 return '<div class="filters fund-options">'+values.map(v=>{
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
function fundOverview(){
 const m=fundingMargin(),e=etfSeries('境内股票'),s=connectDaily(connectRows(),'南向'),p=research().marketFlow||[];
 const channels=[['融资资金',m,'亿元'],['境内股票 ETF',e,'亿元'],['南向资金',s,'亿港元'],['主力资金估算',p,'亿元']];
 const changes=channels.filter(([,hist])=>num(hist.at(-1)?.net));
 const leaders=changes.filter(([name])=>['融资资金','境内股票 ETF'].includes(name));
 const findings=[];
 for(const [name,h,unit] of leaders){
  const last=h.at(-1);if(last.net!==0)findings.push(name+(last.net>0?'净流入 ':'净流出 ')+fmt(Math.abs(last.net))+' '+unit);
 }
 const major=p.at(-1);
 if(major?.date===data.tradeDate&&num(major.net)&&major.net!==0)findings.push('大单成交估算净'+(major.net>0?'流入 ':'流出 ')+fmt(Math.abs(major.net))+' 亿元');
 const quote=sourceRows('market-indices').find(r=>r.code==='000001'&&r.date===data.tradeDate);
 if(quote&&num(quote.changePct)&&leaders.some(([,h])=>h.at(-1).date===quote.date))
  findings.push('同期上证指数 '+signed(quote.changePct)+'%');
 const heading=findings.length?'<p class="fund-reading">'+esc(findings.join('，')+'。')+'</p>':'';
 const exec=research().executions||[],holders=research().holders||[];
 const equityRow=(label,records,dateKey,value,unit)=>{
  const windows=[1,5,20].map(n=>{
   const dates=m.filter(r=>r.date<=data.tradeDate).slice(-n).map(r=>r.date);
   const rs=records.filter(r=>dates.includes(sDate(r[dateKey])));
   return dates.length===n&&rs.length?fmt(ds(rs.map(r=>({v:value(r)})),'v')):'—';
  });
  return row([esc(label)+' <small>'+unit+'</small>',esc(data.tradeDate),...windows,'按已披露记录']);
 };
 const compare=table(['渠道','统计日','当日变化','近5日','近20日','连续方向'],channels.map(([name,h,unit])=>{
  const last=h.at(-1);return row([esc(name)+' <small>'+unit+'</small>',esc(last?.date||'—'),colored(last?.net),colored(runSum(h,'net',5)),colored(runSum(h,'net',20)),flowStreak(h,'net')]);
 }).join('')+equityRow('回购实施',exec,'TDATE',r=>num(r.HGJE)?r.HGJE/1e8:null,'亿元')+
 equityRow('股东增持披露',holders.filter(r=>r.DIRECTION==='增持'),'NOTICE_DATE',r=>num(r.CHANGE_NUM)?Math.abs(r.CHANGE_NUM):null,'万股'));
 const divergence=[];
 if(m.at(-1)?.net*p.at(-1)?.net<0&&m.at(-1).date===p.at(-1).date)divergence.push('融资净买入与大单净额估算方向相反。');
 const etfs=productRows().filter(r=>r.date===data.tradeDate);
 const broad=validSum(etfs.filter(r=>r.category==='宽基'),'estimatedFlow'),sector=validSum(etfs.filter(r=>r.category==='行业主题'),'estimatedFlow');
 if(num(broad)&&num(sector)&&broad*sector<0)divergence.push('宽基 ETF 净'+(broad>0?'申购':'赎回')+' '+fmt(Math.abs(broad))+' 亿元，行业主题 ETF 净'+(sector>0?'申购':'赎回')+' '+fmt(Math.abs(sector))+' 亿元。');
 return fundPanel('各渠道对照',heading+compare,data.tradeDate)+(divergence.length?fundPanel('值得追踪的背离',divergence.map(t=>'<p>'+esc(t)+'</p>').join(''),data.tradeDate):'');
}
function fundingWorkspace(){
 const key=['overview','leverage','subscriptions','major','connect','supply'].includes(state.section)?state.section:'overview';
 const topic={overview:fundOverview,leverage:fundLeverage,subscriptions:fundEtfs,major:fundMajor,connect:fundConnect,supply:fundEquity};
 return fundingModeBar()+sectionBlock(key,topic[key]());
}
content.addEventListener('click',ev=>{
 const button=ev.target.closest('[data-fund-control]');
 if(!button)return;
 const key=button.dataset.fundControl,val=button.dataset.value;
 if(key==='buy'||key==='repay')fundingControls[key]=!fundingControls[key];
 else fundingControls[key]=['period','flowRange'].includes(key)?Number(val):val;
 render();
 [...content.querySelectorAll('[data-fund-control]')].find(b=>b.dataset.fundControl===key&&b.dataset.value===val)?.focus({preventScroll:true});
});

