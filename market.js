'use strict';

function marketSource(m,id,label){
 const source=m.sources.find(s=>s.id===id);
 return source?link(label||source.name,source.url):'';
}

function indexDetail(item){
 if(!item)return '';
 const hist=(item.history||[]).filter(r=>num(r.close));
 const source=item.url||item.sourceUrl||(item.source==='国证'?'https://www.cnindex.com.cn/module/index-detail.html?act_menu=1&indexCode='+item.code:'https://www.csindex.com.cn/#/indices/family/detail?indexCode='+item.code);
 const details=hist.length>1?plot(hist.map(r=>({date:r.date,value:r.close})),{title:item.name+'收盘走势',label:'收盘',unit:'点',height:140}):'';
 const original=link(details?'指数原始行情':'在指数原站查看历史走势',source);
 const help=infoTip(item.name+'成交范围与原始行情',note(esc(item.amountScope||'')+'　'+original));
 const quote='<div class="summary">'+metric('收盘点位',fmt(item.close))+metric('当日涨跌',colored(item.changePct,'%'))+metric('成交额（亿元）',fmt(item.amountYi))+'</div>';
 return '<div id="focus-detail" class="detail"><div class="panel-head"><h3>'+esc(item.name)+' <span class="code">'+esc(item.code)+'</span></h3>'+help+closeDetail('clearIndex')+'</div>'+quote+details+'</div>';
}
const marketTitles={
 'market-indices':'主要指数', size:'大小盘对照',
 'global-equity':'境外股指','global-cross':'跨资产行情',
 'market-turnover':'中证全指成交额','market-breadth':'沪深涨跌家数','market-limits':'分板块涨跌停家数'
};
const pairedMarkets=['上海','深圳','创业板','科创板'];
function indexQuoteCard(r){
 return '<div class="index-quote"><div class="quote-name">'+esc(r.name)+'</div>'+
  '<div class="quote-close"><span class="quote-sr">收盘</span>'+fmt(r.close)+'</div>'+
  '<div class="quote-change"><span class="quote-sr">涨跌幅</span>'+colored(r.changePct,'%')+'</div>'+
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
 const help=note('每组上方是该市场的主要指数，下方是同市场代表指数。成交额取各自指数日线，成分可能重叠。')+note(marketSource(m,'中证','中证指数行情')+' · '+marketSource(m,'国证','国证指数行情'));
 return panel(marketTitles['market-indices'],body,'','',help);
}
function sizeComparison(tiers){
 const max=Math.max(0,...tiers.map(r=>Math.abs(Number(r.changePct)||0)));
 const rows=tiers.map(r=>{
  const pct=r.changePct;
  const width=max&&num(pct)?Math.abs(pct)/max*50:0;
  const bar='<span class="bar-track" aria-hidden="true"><i class="'+(pct<0?'loss':'gain')+'" style="width:'+width+'%"></i></span>';
  return '<tr'+(r.code==='899050'?' class="beijing-index"':'')+'><th scope="row">'+esc(r.name)+'</th>'+
   '<td><div class="size-move">'+bar+colored(pct,'%')+'</div></td><td>'+fmt(r.close)+'</td><td>'+fmt(r.amountYi)+'</td></tr>';
 }).join('');
 return '<div class="size-comparison">'+table(['指数','涨跌幅','收盘点位','成交额（亿元）'],rows)+'</div>';
}
function ladder(m){
 const tiers=m.indices.filter(r=>r.group==='市值梯队');
 const markets='<a href="'+esc(sectionLink('sources','market-amounts'))+'">沪深北交易所及板块成交额</a>';
 return panel(marketTitles.size,sizeComparison(tiers)+note('北证 50 成分股成交额待核。　'+markets)+indexDetail(tiers.find(i=>i.code===state.selectedIndex)));
}
function turnoverComparison(history,t,indexQuote){
 const benchmarks=[
  {key:'mean5',name:'前5日均额',value:t.mean5Yi,change:t.above5Pct,color:'#bb5100'},
  {key:'mean20',name:'前20日均额',value:t.mean20Yi,change:t.above20Pct,color:'#51248c',dash:'6 4'}
 ];
 const refs=benchmarks.filter(series=>num(series.value));
 const series=[{key:'amount',name:'日成交额',color:'#92abc9'},...refs];
 const legend='<div class="turnover-legend" role="group" aria-label="成交额图例">'+series.map(s=>
  '<button type="button" data-turnover-series="'+s.key+'" aria-pressed="true" style="--series-color:'+s.color+'">'+
  (s.key==='amount'?'<i aria-hidden="true"></i>':'<svg aria-hidden="true" height="10"><line x1="0" x2="100%" y1="5" y2="5" '+referenceStroke(s)+'/></svg>')+s.name+'</button>').join('')+'</div>';
 const chart=plot(history.map(p=>({date:p.date,value:p.amountYi})),{bars:true,title:'中证全指成交额',unit:'亿元',label:'成交额',refs,height:200});
 const difference=num(t.deltaYi)?'较上日 '+signed(t.deltaYi)+' 亿元':'';
 const amounts=metric('当日成交额（亿元）',fmt(t.amountYi),difference)+
  metric('上一交易日',fmt(t.previousYi),'当日较上日 '+colored(t.deltaPct,'%'))+
  benchmarks.map(s=>metric(s.name,fmt(s.value),'当日较均额 '+colored(s.change,'%'))).join('');
 const context=[esc(t.date),indexQuote].filter(Boolean).join(' · ');
 return '<div class="summary turnover-amounts">'+amounts+'</div>'+note(context)+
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
 const t=m.turnover,allShare=m.indices.find(i=>i.code==='000985');
 const price=pick(allShare.name,'index',allShare.code)+'　'+fmt(allShare.close)+' 点　'+colored(allShare.changePct,'%');
 const help=note('成交额取指数日线。前 5 日和前 20 日均额均剔除 12/1。　'+link('中证指数原始行情',allShare.sourceUrl));
 return panel(marketTitles['market-turnover'],turnoverComparison(t.history,t,price)+(state.selectedIndex===allShare.code?indexDetail(allShare):''),'','volume',help);
}
function sizeAndCounts(size,counts){
 return '<div class="split size-and-counts">'+size+counts+'</div>';
}
function countsPanel(breadth,boards,date,sample,help,failed){
 const count=key=>boards.length&&boards.every(row=>num(row[key]))?boards.reduce((sum,row)=>sum+Number(row[key]),0):null;
 const directions=[['up','上涨','涨停'],['flat','平盘',''],['down','下跌','跌停']];
 const tiles=directions.map(([key,label,limit])=>
  '<div class="breadth-'+key+'"><div class="breadth-label">'+label+'</div><strong>'+fmt(breadth?.[key],0)+'</strong>'+
  (limit?'<div class="limit-count">'+limit+' <b>'+fmt(count(key),0)+'</b></div>':'')+'</div>').join('');
 const total=breadth?.total;
 const complete=num(total)&&total>0&&directions.every(([key])=>num(breadth[key]))&&
  directions.reduce((sum,[key])=>sum+Number(breadth[key]),0)===total;
 const bar=complete?'<div class="breadth-share" aria-hidden="true">'+directions.map(([key])=>
  '<span class="breadth-'+key+'" style="width:'+(100*breadth[key]/total)+'%"></span>').join('')+'</div>':'';
 const caption=complete?sample+' '+fmt(total,0)+' 家 · 上涨占比 '+fmt(100*breadth.up/total,1)+'%':
  breadth&&num(breadth.up)&&num(breadth.down)?sample+' · 平盘未披露':'沪深涨跌家数未取得完整合计';
 let failureLine='';
 if(num(failed?.touched)&&num(failed.failed)&&failed.failed>=0&&failed.failed<=failed.touched){
  const rate=failed.touched>0?fmt(100*failed.failed/failed.touched,1)+'%':'—';
  failureLine='<p class="breadth-failures"><span>炸板率 <strong>'+rate+'</strong></span><span> · 触板 '+fmt(failed.touched,0)+' 家，炸板 '+fmt(failed.failed,0)+' 家</span></p>';
 }
 const body='<div class="breadth-tiles">'+tiles+'</div>'+bar+'<p class="breadth-base">'+caption+'</p>'+failureLine;
 const stamp='<time datetime="'+esc(date)+'">'+Number(date.slice(5,7))+' 月 '+Number(date.slice(8,10))+' 日</time>';
 return panel('个股涨跌',body,stamp,'market-counts',help);
}
function breadthLimits(m){
 const b=m.breadth, failed=m.failedLimits?.date===b.date?m.failedLimits:null;
 const help=note(esc(b.scope)+' '+link('同花顺收盘统计',b.url))+
  note('涨跌停家数取同花顺沪深收盘股池，含风险警示股。 '+marketSource(m,'当日涨停','涨停池')+' · '+marketSource(m,'当日跌停','跌停池'))+
  (failed?note('炸板率为炸板家数占触板家数的比例。 '+link('同花顺炸板池',failed.url)):'');
 return countsPanel(b,m.limits,b.date,'沪深收盘统计',help,failed);
}
function marketPage(){
 const m=data.market;
 return sectionBlock('external',renderGlobalPanels(data.global?.sections||[]))+
  sectionBlock('indices',pairPanels(m)+sizeAndCounts(ladder(m),breadthLimits(m)))+
  sectionBlock('activity',volume(m));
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
 return panel('收盘名单','<div class="filters">'+direction+'</div><div class="filters">'+buttons+'</div>'+tierFilter+memberTable,rows.length+' 只 · 沪深含风险警示股','close-members',timing);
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
