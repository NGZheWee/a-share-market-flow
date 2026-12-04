'use strict';

function marketSource(m,id,label){
 const source=m.sources.find(s=>s.id===id);
 return source?link(label||source.name,source.url):'';
}

function indexDetail(item){
 if(!item)return '';
 const hist=(item.history||[]).filter(r=>num(r.close));
 const details=hist.length>1?plot(hist.map(r=>({date:r.date,value:r.close})),{title:item.name+'收盘走势',label:'收盘',unit:'点',height:140}):'';
 const quote='<div class="summary">'+metric('收盘点位',fmt(item.close))+metric('当日涨跌',marketChange(item.changePct,'%'))+metric('成交额（亿元）',fmt(item.amountYi))+'</div>';
 return '<div id="focus-detail" class="detail"><div class="panel-head"><h3>'+esc(item.name)+' <span class="code">'+esc(item.code)+'</span></h3>'+closeDetail('clearIndex')+'</div>'+quote+details+'</div>';
}
const marketTitles={
 'market-indices':'主要指数', size:'大小盘对照',
 'global-equity':'境外股指','global-cross':'跨资产行情',
 'market-turnover':'中证全指成交额','market-breadth':'沪深涨跌家数','market-limits':'分板块涨跌停家数'
};
const pairedMarkets=['上海','深圳','创业板','科创板'];
function marketChange(value,unit,precision=2){
 if(!num(value))return '—';
 const n=Number(value)||0;
 if(n!==0&&Number(Math.abs(n).toFixed(precision))===0){
  const digits=Math.abs(n).toLocaleString('en-US',{maximumSignificantDigits:1});
  return '<span class="'+(n>0?'up':'down')+'">'+(n>0?'+':'-')+digits+unit+'</span>';
 }
 return colored(n,unit,precision);
}
function indexQuoteCard(r){
 return '<div class="index-quote"><div class="quote-name">'+esc(r.name)+'</div>'+
  '<div class="quote-close"><span class="quote-sr">收盘</span>'+fmt(r.close)+'</div>'+
  '<div class="quote-change"><span class="quote-sr">涨跌幅</span>'+marketChange(r.changePct,'%')+'</div>'+
  '<div class="quote-turnover"><span class="quote-sr">指数成交额</span>'+fmt(r.amountYi)+'<small>亿元</small></div></div>';
}
function indexPairGrid(rows){
 return '<div class="market-grid">'+pairedMarkets.map(pair=>{
  const main=rows.find(r=>r.pair===pair&&r.group==='主要指数'), other=rows.find(r=>r.pair===pair&&r.group==='代表指数');
  return '<div class="pair">'+(main?indexQuoteCard(main):esc(pair)+empty('暂无该市场指数'))+(other?indexQuoteCard(other):'')+'</div>';
 }).join('')+'</div>';
}
function pairPanels(m){
 const selected=m.indices.find(i=>i.code===state.selectedIndex);
 let body=indexPairGrid(m.indices);
 if(selected&&pairedMarkets.includes(selected.pair))body+=indexDetail(selected);
 return panel(marketTitles['market-indices'],body);
}
function sizeRows(indices){
 const benchmark=indices.find(r=>r.code==='000985');
 const tiers=indices.filter(r=>r.group==='市值梯队'&&r.code!=='000985');
 return benchmark?[benchmark,...tiers]:tiers;
}
function sizeComparison(tiers){
 const max=Math.max(0,...tiers.map(r=>Math.abs(Number(r.changePct)||0)));
 const rows=tiers.map(r=>{
  const pct=r.changePct;
  const width=max&&num(pct)?Math.abs(pct)/max*50:0;
  const bar='<span class="bar-track" aria-hidden="true"><i class="'+(pct<0?'loss':'gain')+'" style="width:'+width+'%"></i></span>';
  const benchmark=r.code==='000985';
  return '<tr'+(benchmark?' class="market-benchmark"':'')+'><th scope="row">'+esc(r.name)+'</th>'+
   '<td><div class="size-move">'+bar+marketChange(pct,'%')+'</div></td><td>'+fmt(r.close)+'</td><td>'+fmt(r.amountYi)+'</td></tr>';
 }).join('');
 return '<div class="size-comparison">'+table(['指数','涨跌幅','收盘点位','成交额（亿元）'],rows)+'</div>';
}
function ladder(m){
 const tiers=sizeRows(m.indices);
 return panel(marketTitles.size,sizeComparison(tiers)+(tiers.some(r=>r.code==='899050'&&!num(r.amountYi))?note('北证50成交额待核。'):'')+indexDetail(tiers.find(i=>i.code===state.selectedIndex)));
}
function turnoverComparison(history,t){
 const benchmarks=[
  {name:'前5日均额',value:t.mean5Yi,change:t.above5Pct},
  {name:'前20日均额',value:t.mean20Yi,change:t.above20Pct}
 ];
 const legend='<div class="chart-key turnover-legend" role="group" aria-label="成交额图例">'+
  '<button type="button" data-turnover-series="amount" aria-pressed="true" class="chart-key-label"><i aria-hidden="true"></i>日成交额（亿元）</button></div>';
 const chart=plot(history.map(p=>({date:p.date,value:p.amountYi})),{bars:true,allDates:true,floatingNote:true,title:'中证全指成交额',unit:'亿元',label:'成交额',height:200});
 const comparison=(label,value,unit)=>label+' <span class="comparison-value">'+marketChange(value,unit)+'</span>';
 const difference=num(t.deltaYi)?comparison('较上日',t.deltaYi,' 亿元'):'';
 const amounts=metric('当日成交额（亿元）',fmt(t.amountYi),difference)+
  metric('上一交易日',fmt(t.previousYi),comparison('当日较上日',t.deltaPct,'%'))+
  benchmarks.map(s=>metric(s.name,fmt(s.value),comparison('当日较均额',s.change,'%'))).join('');
 return '<div class="summary turnover-amounts">'+amounts+'</div>'+
  '<div class="turnover-chart">'+legend+chart+'</div>';
}
content.addEventListener('click',event=>{
 const button=event.target.closest('button[data-turnover-series]');
 if(!button)return;
 const hide=button.getAttribute('aria-pressed')==='true';
 button.setAttribute('aria-pressed',String(!hide));
 button.closest('.turnover-chart').classList.toggle('hide-'+button.dataset.turnoverSeries,hide);
});
function volume(m){
 const t=m.turnover;
 const help=note('前 5 日和前 20 日均额均不含当日。');
 return panel(marketTitles['market-turnover'],turnoverComparison(t.history,t),'','volume',help);
}
function sizeAndCounts(size,counts){
 return '<div class="split size-and-counts">'+size+counts+'</div>';
}
let reviewIndex;
async function withMarketReview(snapshot){
 const url=document.querySelector('meta[name="market-reviews"]').content;
 reviewIndex??=fetchJSON(url).catch(error=>{reviewIndex=null;throw error;});
 const digest=(await reviewIndex)[snapshot.tradeDate];
 if(!digest)return snapshot;
 const file='data/market-reviews/'+snapshot.tradeDate+'.json?v='+digest;
 if(!snapshots.has(file))snapshots.set(file,fetchJSON(file).catch(error=>{snapshots.delete(file);throw error;}));
 const review=await snapshots.get(file);
 if(review.tradeDate!==snapshot.tradeDate)throw Error('市场复核交易日不符');
 const reviewed=new Map(review.sections.map(s=>[s.id,s]));
 const remaining=(snapshot.sections||[]).filter(s=>!reviewed.has(s.id));
 return {...snapshot,marketReview:{file,at:review.reviewedAt},sections:[...review.sections,...remaining]};
}
function reviewDownload(){
 return data.marketReview?'<a href="'+esc(data.marketReview.file)+'" download>市场全貌复核数据 JSON</a>':'';
}
let distributionHistory;
async function loadDistribution(snapshot){
 const section=snapshot.sections?.find(s=>s.id==='market-distribution'&&s.date===snapshot.tradeDate);
 if(section?.rows.length)return section;
 const url=document.querySelector('meta[name="distribution-history"]').content;
 try{
  distributionHistory??=fetchJSON(url).catch(error=>{distributionHistory=null;throw error;});
  return (await distributionHistory)[snapshot.tradeDate]||section;
 }catch{return section;}
}

function limitCounts(boards){
 if(!boards?.length)return '';
 const count=key=>boards.every(row=>num(row[key]))?boards.reduce((sum,row)=>sum+Number(row[key]),0):null;
 return '<p class="limit-totals">涨停 <b class="up">'+fmt(count('up'),0)+'</b>　跌停 <b class="down">'+fmt(count('down'),0)+'</b></p>';
}

function distributionChart(r,layout){
 const {bins,medianPct}=r;
 const compact=layout!=='fine';
 const groups=compact?[[1,1],[2,3],[4,5],...(layout==='narrow'?[[6,11]]:[[6,8],[9,11]])]:Array.from({length:11},(_,i)=>[i+1,i+1]);
 function band([lo,hi],sign){
  const start=sign>0?11+lo:11-hi, end=sign>0?11+hi:11-lo;
  const prefix=sign>0?'+':'−';
  const label=hi===11?(sign>0?'>':'<−')+(lo-1):prefix+hi;
  const low=lo-1;
  const range=hi===11?(sign>0?'涨幅':'跌幅')+'超过 '+low+'%':
   (sign>0?'涨幅':'跌幅')+'大于 '+low+'%、不超过 '+hi+'%';
  const magnitude=sign*medianPct;
  const hasMedian=num(medianPct)&&magnitude>low&&(hi===11||magnitude<=hi);
  const bounds=hi===11?[label]:sign>0?['>'+low,'≤'+hi]:['≥−'+hi,'<'+(low?'−'+low:'0')];
  const interval=hi===11?'涨跌幅 '+(sign>0?'> ':'< −')+low+'%':
   sign>0?low+'% < 涨幅 ≤ '+hi+'%':'−'+hi+'% ≤ 涨跌幅 < '+(low?'−'+low:'0')+'%';
  return {label,range,bounds,interval,count:bins.slice(start,end+1).reduce((a,b)=>a+b,0),tone:sign>0?'rise':'fall',hasMedian};
 }
 const bars=[...groups.map(g=>band(g,-1)).reverse(),{label:'0',range:'平盘',count:bins[11],tone:'flat',hasMedian:medianPct===0},...groups.map(g=>band(g,1))];
 const max=Math.max(...bars.map(b=>b.count),1);
 const precision=Math.round(medianPct*1000)%10===0?2:3;
 const barHtml=bars.map((b,i)=>{
  const description=esc(b.range+'，'+fmt(b.count,0)+' 家');
  const edge=i<2?' left-edge':i>=bars.length-2?' right-edge':'';
  const marker=b.hasMedian?'<span class="median-tag'+edge+'">中位数 '+signed(medianPct,precision)+'%</span>':'';
  const axis=compact?(b.bounds||[b.label]).map(v=>'<span>'+esc(v)+'</span>').join(''):esc(b.label);
  const detail=esc((b.interval||b.range)+' · '+fmt(b.count,0)+' 家');
  const select=compact?'<button type="button" class="bin-select" aria-label="'+detail+'" aria-pressed="false"></button>':'';
  return '<div class="distribution-bin '+b.tone+(b.hasMedian?' median-bin':'')+'" role="listitem" aria-label="'+description+(b.hasMedian?'，含中位数 '+signed(medianPct,precision)+'%':'')+'" title="'+description+'">'+marker+
   '<span class="bin-count">'+b.count+'</span><span class="bin-track"><i style="height:'+Math.sqrt(b.count/max)*100+'%"></i></span>'+
   '<span class="bin-label">'+axis+'</span>'+select+'</div>';
 }).join('');
 const totals=[['fall','下跌',r.down],['flat','平盘',r.flat],['rise','上涨',r.up]];
 const brackets=totals.map(([tone,label,count])=>'<div class="distribution-group '+tone+'"><span>'+label+'</span> <b>'+fmt(count,0)+'</b></div>').join('');
 return '<div class="distribution-plot '+(layout==='narrow'?'compact narrow':layout)+'" style="--side-bins:'+groups.length+'">'+
  '<div class="distribution-bars" role="list" aria-label="涨跌幅分布，横轴单位为百分比，柱高按家数平方根缩放">'+barHtml+'</div>'+
  '<div class="distribution-groups">'+brackets+'</div>'+(compact?'<output class="bin-readout" aria-live="polite"></output>':'')+'</div>';
}
content.addEventListener('click',event=>{
 const button=event.target.closest('.bin-select');
 if(!button)return;
 const plot=button.closest('.distribution-plot');
 const previous=plot.querySelector('.bin-select[aria-pressed="true"]');
 previous?.setAttribute('aria-pressed','false');
 if(previous!==button)button.setAttribute('aria-pressed','true');
 plot.querySelector('.bin-readout').textContent=previous===button?'':button.getAttribute('aria-label');
});

function distributionPanel(section,fallback){
 const r=section?.rows[0];
 let body='';
 if(r){
  body='<div class="chart-key"><span class="chart-key-label"><i class="distribution-key" aria-hidden="true"></i>涨跌幅（%）</span></div>'+
   ['fine','compact','narrow'].map(layout=>distributionChart(r,layout)).join('');
 }else{
  if(fallback)body=note('沪深收盘：上涨 '+fmt(fallback.up,0)+' 家，平盘 '+fmt(fallback.flat,0)+' 家，下跌 '+fmt(fallback.down,0)+' 家。');
  body+=note('本期未取得逐股涨跌幅分布。');
 }
 return panel('涨跌幅分布',body,'','market-counts');
}
function marketPage(){
 const m=data.market;
 const external=renderGlobalPanels(data.marketReview?data.sections:data.global?.sections||[]);
 const indices=data.marketReview?dailyMarketHeight(data.sections):
  pairPanels(m)+sizeAndCounts(ladder(m),distributionPanel(data.distribution,m.breadth));
 return sectionBlock('external',external)+sectionBlock('indices',indices+volume(m));
}
function tierName(streak){return Number(streak)===1?'首板':streak+' 板';}

function closingMembers(m){
 const selectedTier=state.streak?Number(state.streak):null;
 const rows=m.limitMembers.filter(r=>r.direction===state.direction&&(!state.board||r.board===state.board)&&(!selectedTier||r.streak===selectedTier));
 const buttons=['',...m.limits.map(r=>r.board)].map(s=>'<button data-act="limit" data-key="'+s+'|'+state.direction+'" class="'+(state.board===s?'on':'')+'">'+(s||'全部板块')+'</button>').join('');
 const direction=['up','down'].map(d=>'<button class="'+(d===state.direction?'on':'')+'" data-act="limit" data-key="'+esc(state.board)+'|'+d+'">'+(d==='up'?'涨停':'跌停')+'</button>').join('');
 const isUp=state.direction==='up';
 const header=['证券','上市板块','收盘（元）','涨跌幅',...(isUp?['首封时间','连板']:[])];
 const memberRows=rows.map(r=>{
  const common=[esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.board),fmt(r.close),colored(r.changePct,'%')];
  if(isUp)return row([...common,esc(r.firstSeal||'—'),tierName(r.streak)]);
  return row(common);
 }).join('');
 const tierFilter=selectedTier?note('当前梯队：'+esc(tierName(selectedTier))+'　'+pick('显示全部梯队','streak','')):'';
 const source=marketSource(m,isUp?'当日涨停':'当日跌停','同花顺当日逐股原表');
 const timing=note('逐股收盘行情为原表回查，股票池首发分钟待核。　'+source);
 const memberTable=memberRows?table(header,memberRows,true):empty('当前板块当日没有收盘'+(isUp?'涨停':'跌停')+'股。');
 return panel('收盘名单',limitCounts(m.limits)+'<div class="filters">'+direction+'</div><div class="filters">'+buttons+'</div>'+tierFilter+memberTable,rows.length+' 只 · 沪深含风险警示股','close-members',timing);
}

function closingLadder(m){
 const tiers=m.ladder.slice().sort((a,b)=>b.streak-a.streak);
 const lines=tiers.map(t=>row([pick(tierName(t.streak),'streak',t.streak),pick(t.count,'streak',t.streak),
  t.members.length<=3?t.members.map(s=>esc(s.name)).join('、'):esc(t.members.slice(0,2).map(s=>s.name).join('、'))+' 等'])).join('');
 return panel('收盘梯队',table(['连续涨停','家数','成员'],lines),'','','沪深股票按相邻交易日收盘名单计连板。　'+marketSource(m,'前日涨停','11/30 原表')+' · '+marketSource(m,'当日涨停','12/1 原表'));
}

function previousCohort(m){
 const c=m.cohort;
 const cohortRows=c.members.filter(r=>state.cohortFilter==='全部'||r.outcome===state.cohortFilter);
 const filters=['全部',...Object.keys(c.outcomes)].map(t=>'<button data-act="cohortFilter" data-key="'+esc(t)+'" class="'+(state.cohortFilter===t?'on':'')+'">'+esc(t)+' '+(c.outcomes[t]??c.previousCount)+'</button>').join('');
 const header='<div class="summary">'+metric('11/30 起始队列',fmt(c.previousCount,0)+' 只')+metric('12/1 继续涨停',fmt(c.continued,0)+' 只')+metric('全队列晋级率',fmt(c.promotionPct)+'%',fmt(c.continued,0)+' / '+fmt(c.previousCount,0)+' 只')+metric('可交易队列晋级率',fmt(c.tradedPromotionPct)+'%',fmt(c.continued,0)+' / '+fmt(c.observed,0)+' 只，剔除 '+fmt(c.suspended,0)+' 只停牌')+'</div>';
 const rows=cohortRows.map(r=>row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.board),fmt(r.previousClose),fmt(r.close),colored(r.changePct,'%'),r.suspensionUrl?link('停牌公告',r.suspensionUrl):esc(r.outcome)])).join('');
 return panel('前一日涨停队列',header+'<div class="filters">'+filters+'</div>'+table(['前日成员','板块','11/30 收盘（元）','12/1 收盘（元）','当日涨跌','12/1 结果'],rows,true),cohortRows.length+' 只','',note(esc(c.changeScope)+' '+marketSource(m,'前日涨停','11/30 起始名单')+' · '+marketSource(m,'当日涨停','12/1 收盘名单')));
}

function themeMembers(m){
 const selected=m.themes.find(t=>t.name===state.theme)||m.themes[0];
 if(!selected)return empty('本期未取得重复出现的同源标签。');
 const events=new Set(['回购','回购完成','国企改革','央企','控股股东增持','高管增持','撤销退市风险警示']);
 const groups=[['产业与产品',m.themes.filter(t=>!events.has(t.name))],['公告与公司属性',m.themes.filter(t=>events.has(t.name))]];
 const choices=groups.map(([name,items])=>'<div class="theme-group"><h3>'+name+'</h3><div class="filters">'+
  items.map(t=>'<button data-act="theme" aria-pressed="'+(t===selected)+'" data-key="'+esc(t.name)+'">'+esc(t.name)+' '+t.count+'</button>').join('')+'</div></div>').join('');
 const rows=selected.members.map(r=>{
  const item=m.limitMembers.find(i=>i.code===r.code);
  return row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>','<div class="break">'+esc(r.reason)+'</div>',colored(item.changePct,'%'),esc(item.firstSeal||'—'),tierName(item.streak)]);
 }).join('');
 return choices+'<div id="focus-detail" class="detail"><div class="panel-head"><h3>'+esc(selected.name)+'</h3><span class="metadata">'+selected.count+' 只收盘涨停</span></div>'+
  table(['成员','同花顺原始标签','当日涨跌','首封时间','连板'],rows)+'</div>';
}

function failedLimitPanel(m){
 const failed=m.failedLimits;
 if(!failed)return '';
 const summary='<div class="summary">'+metric('触板股',fmt(failed.touched,0)+' 只')+metric('收盘封板',fmt(failed.sealed,0)+' 只')+metric('炸板股',fmt(failed.failed,0)+' 只')+metric('炸板率',fmt(failed.failurePct)+'%')+'</div>';
 const members=table(['炸板股','首次封板','开板次数','收盘涨跌'],failed.members.map(r=>row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.firstSeal||'—'),fmt(r.openCount,0),colored(r.changePct,'%')])).join(''),true);
 const help=note('炸板率 = 炸板股数 ÷ 触板股数。触板股含收盘封板和盘中开板后未重新封住的股票。　'+marketSource(m,'当日涨停','同花顺涨停池')+' · '+marketSource(m,'当日炸板','炸板池'));
 return panel('触板与炸板',summary+info('炸板股名单（'+failed.members.length+' 只）',members),'沪深','',help);
}

function shortPage(){
 const m=data.market;
 if(data.marketReview)return marketPage();
 return sectionBlock('ladder',closingLadder(m)+closingMembers(m))+
  sectionBlock('follow-through',previousCohort(m))+sectionBlock('failed',failedLimitPanel(m));
}

function themesPage(){
 const m=data.market,c=m.themeCoverage;
 const body='<div class="summary">'+metric('同花顺沪深涨停池',fmt(c.allClosedUp,0)+' 只')+metric('有原始原因标签',fmt(c.withSourceTags,0)+' 只')+
  metric('有共同标签的股票',fmt(c.classifiedMembers,0)+' 只',m.themes.length+' 个标签至少出现两次')+'</div>'+
  note('<a href="'+esc(sectionLink('short','ladder'))+'">查看完整涨停名单</a>');
 const help=note('按同花顺逐股公布的涨停原因归类。　'+link('同花顺逐股标签原表',c.url));
 return sectionBlock('theme-sample',panel('收盘样本',body,'一股可有多个标签','',help))+sectionBlock('theme-members',panel('题材标签与成分股',themeMembers(m)));
}
