'use strict';

const STOCK_ETF_CLASSES=[['宽基','宽基指数'],['行业主题','行业主题'],['风格策略','风格策略']];
const ETF_OVERVIEW_PATH='data/etf-overviews/';

async function loadEtfOverviews(base){
 const cutoff=state.fundMode==='snapshot'?Date.parse(base.observedAt||base.cutoff):Infinity;
 const [classes,index]=await Promise.all([
  fundingFile(ETF_OVERVIEW_PATH+'classes.json').catch(()=>({})),
  fundingFile(ETF_OVERVIEW_PATH+'national.json').catch(()=>({}))
 ]);
 function load(kind,day){
  if(!day||!datePattern.test(day)||!(Date.parse(index[kind]?.[day])<=cutoff))return null;
  return fundingFile(ETF_OVERVIEW_PATH+kind+'/'+day+'.json').then(r=>r.date===day?r:null).catch(()=>null);
 }
 const latest=kind=>Object.keys(index[kind]||{}).sort()
  .findLast(day=>day<=base.tradeDate&&Date.parse(index[kind][day])<=cutoff);
 const [intraday,daily,futures]=await Promise.all([
  load('intraday',base.tradeDate),load('daily',latest('daily')),load('futures',latest('futures'))
 ]);
 return {classes,intraday,daily,futures};
}

function etfClassTotals(products){
 const totals=Object.fromEntries(STOCK_ETF_CLASSES.map(([key])=>[key,[null,0,0]]));
 for(const product of products){
  const values=totals[product.category];
  if(!Array.isArray(values))continue;
  values[2]++;
  if(num(product.estimatedFlow)){
   values[0]=(values[0]??0)+Number(product.estimatedFlow);
   values[1]++;
  }
 }
 return totals;
}

function stockEtfOverview(){
 const reports=data.etfOverviews?.classes||{},day=data.tradeDate;
 const cutoff=Date.parse(research().capturedAt||data.observedAt||data.cutoff);
 const observations=etfDays();
 const today=observations.find(h=>h.date===day)?.products.filter(r=>r.date===day)||[];
 const inflows=Map.groupBy(today.filter(r=>num(r.estimatedFlow)&&r.estimatedFlow>0),r=>r.category);
 const local=new Map(observations.map(h=>[h.date,etfClassTotals(h.products.filter(r=>r.date===h.date))]));
 const sessions=marketCalendar?.sessions.XSHG||[];
 const end=sessions.indexOf(day);
 const needed=end<0?[day]:sessions.slice(Math.max(0,end-19),end+1);
 const groupDays=needed.map(d=>{
  if(d===day&&local.has(d))return local.get(d);
  const report=reports[d]?.findLast(r=>Date.parse(r.observedAt)<=cutoff);
  return report?.classes||local.get(d);
 });
 const current=groupDays.at(-1);
 const totals=(key,n)=>{
  const sample=groupDays.slice(-n).map(d=>({flow:d?.[key]?.[0]}));
  return runSum(sample,'flow',n);
 };
 const body=STOCK_ETF_CLASSES.map(([key,title])=>{
  const top=sorted(inflows.get(key)||[],'estimatedFlow').slice(0,3);
  const leaders=top.length?'<ol class="etf-leaders" role="list" aria-label="'+esc(title)+'当日净申购前三">'+
   top.map(r=>'<li><span>'+esc(r.name)+'</span>'+colored(r.estimatedFlow)+'</li>').join('')+'</ol>':'—';
  const amounts=[current?.[key]?.[0],totals(key,5),totals(key,20)].map(v=>'<td>'+colored(v)+'</td>').join('');
  return '<tr><th scope="row">'+title+'</th>'+amounts+'<td class="etf-leaders-wide">'+leaders+'</td></tr>'+
   (top.length?'<tr class="etf-leaders-narrow"><td colspan="4"><div class="etf-leaders-label">当日净申购前三</div>'+leaders+'</td></tr>':'');
 }).join('');
 const coverage=STOCK_ETF_CLASSES.map(([key,title])=>{
  const values=current?.[key];
  return values?.[2]?title+' '+values[1]+' / '+values[2]+' 只':null;
 }).filter(Boolean);
 const help=note('估算净申赎取可比份额变化乘以当日单位净值。5 日与 20 日累计均含当日，交易日缺数据时显示「—」。')+
  (coverage.length?note('当日覆盖 '+esc(coverage.join(' · '))):'');
 return fundPanel('股票 ETF 净申赎','<div class="etf-class-overview">'+
  table(['类别','当日','近5日累计','近20日累计','当日净申购前三'],body)+'</div>',day,help,
  '<span class="etf-overview-meta">亿元</span>');
}

function nationalTurnoverFallback(){
 const day=data.tradeDate;
 const rows=sourceRows('national-products');
 const archived=rows.length?rows.map(r=>({...r,amount:r.amountDate===day?r.amount:null})):
  (data.national?.products||[]).map(r=>({...r,amount:data.national?.trading?.date===day?r.amountYi:null}));
 const available=sorted(archived.filter(r=>num(r.amount)),'amount');
 if(!available.length)return null;
 return {date:day,total:ds(archived,'amount'),leaders:available.length===archived.length?available.slice(0,3):[]};
}

function nationalFlowFallback(){
 const rows=sourceRows('national-products');
 const date=rows[0]?.date;
 if(date&&rows.every(r=>r.date===date)&&num(ds(rows,'flow')))return {date,metrics:{flow:ds(rows,'flow')}};
 const legacy=data.national?.daily;
 return legacy&&num(legacy.flowYi)?{date:legacy.date,metrics:{flow:legacy.flowYi,flow5:legacy.fiveYi}}:null;
}

function nationalOverviewBlock(title,body){
 return '<section class="national-etf-overview" aria-label="'+title+'"><h4>'+title+'</h4>'+body+'</section>';
}

function nationalMetric(title,value,extra=''){
 return metric(title,value,extra,'<span class="etf-metric-unit">（亿元）</span>');
}

function nationalTurnoverOverview(){
 const title='分时成交概览',turnover=data.etfOverviews?.intraday||nationalTurnoverFallback();
 if(!turnover)return nationalOverviewBlock(title,noFundData('当期暂无可核分时成交。'));
 const leaders=turnover.leaders.length?'<div class="national-turnover-leaders" role="group" aria-labelledby="national-turnover-rank">'+
  '<h5 id="national-turnover-rank">成交额前三（亿元）</h5><div class="summary tracker-metrics">'+
  turnover.leaders.map(r=>metric(r.name,fmt(r.amount))).join('')+'</div></div>':'';
 const body='<div class="national-turnover-summary">'+nationalMetric('累计成交额',fmt(turnover.total))+leaders+'</div>';
 if(!turnover.series?.length)return nationalOverviewBlock(title,body+note('分时走势未归档。'));
 const points=turnover.series.map(([date,value,total,close])=>({date,value,total,close}));
 const chart=plot(points,{title,label:'分钟成交额',unit:'亿元',bars:true,height:220,floatingNote:true,timeTicks:true,
  axisTitles:['成交额（亿元）','上证指数（点）'],
  lines:[{key:'total',label:'累计成交额',color:'#596579',axis:'independent'},
   {key:'close',label:'上证指数',color:'#b8323b',unit:'点',axis:'right'}]});
 return nationalOverviewBlock(title,body+'<div class="national-etf-chart">'+
  marginLegend([['分钟成交额','etf-minute-key'],['累计成交额','etf-cumulative-volume-key'],['上证指数','etf-index-key']])+chart+'</div>');
}

function nationalFlowOverview(daily){
 const title='日度净申赎概览';
 if(!daily)return nationalOverviewBlock(title,noFundData('当期暂无可核日度净申赎。'));
 const m=daily.metrics;
 const percentile=v=>num(v)?'分位 <span class="'+(v>=90?'up':v<=10?'down':'')+'">'+fmt(v,0)+'%</span>':'';
 const body='<div class="summary tracker-metrics">'+nationalMetric('组合规模',fmt(m.value))+
  [['单日净申赎','flow'],['近5日累计','flow5'],['近20日累计','flow20']]
   .map(([label,key])=>nationalMetric(label,colored(m[key]),percentile(m[key+'p']))).join('')+'</div>';
 if(!daily.series?.length)return nationalOverviewBlock(title,body);
 let sum=0;
 const points=daily.series.filter(([date])=>date>='2024-01-01').map(([date,value])=>{
  sum=num(sum)&&num(value)?sum+Number(value):null;
  return {date,value,accumulated:sum};
 });
 const chart=plot(points,{title,label:'估算净申赎',unit:'亿元',bars:true,signedBars:true,height:220,floatingNote:true,yearTicks:true,
  rangeStart:points.at(-120)?.date||points[0].date,axisTitles:['净申赎（亿元）','累计（亿元）'],
  lines:[{key:'accumulated',label:'区间累计',color:'#315c9f',axis:'right'}]});
 return nationalOverviewBlock(title,body+'<div class="national-etf-chart">'+
  marginLegend([['估算净申赎','etf-flow-key'],['区间累计','etf-cumulative-flow-key']])+chart+'</div>');
}

function fundEtfs(){
 const daily=data.etfOverviews?.daily||nationalFlowFallback();
 const timing=daily?.date&&daily.date!==data.tradeDate?note('日度净申赎统计日 '+esc(daily.date)):'';
 return stockEtfOverview()+fundPanel('国家队宽基',
  nationalTurnoverOverview()+nationalFlowOverview(daily),data.tradeDate,
  note('原站跟踪组合。份额变动剔除拆并影响后乘当日成交均价。成交与申赎覆盖产品全体投资者。历史回查图表仅在复核视图显示。')+timing+
  note(link('国家队资金动向 · 组合概览','https://national-team-tracker.pages.dev/#daily')));
}


const FUTURES_PRODUCTS=[
 ['IH','上证50','#315c9f'],['IF','沪深300','#7754bc'],['IC','中证500','#087e82'],['IM','中证1000','#a67124']
];
function fundFutures(){
 const dataSet=data.etfOverviews?.futures,title='中信期指净空头';
 if(!dataSet)return fundPanel(title,noFundData('本时点尚未归档中金所持仓排名。'),data.tradeDate);
 const metrics='<div class="summary tracker-metrics">'+FUTURES_PRODUCTS.map(([code,name])=>{
  const [net,change]=dataSet.metrics[code]||[];
  return metric(code+' · '+name+'（手）',fmt(net,0),
   '单日变动 <span class="comparison-value">'+colored(change,'',0)+'</span>');
 }).join('')+'</div>';
 const lines=FUTURES_PRODUCTS.map(([key,name,color])=>({key,label:key+' · '+name,color}));
 const legend='<div class="chart-key futures-legend" role="group" aria-label="期指图例">'+lines.map(line=>
  '<button type="button" class="chart-key-label" data-futures-line="'+line.key+'" aria-pressed="true"><i aria-hidden="true" style="background:'+
  line.color+'"></i>'+esc(line.label)+'</button>').join('')+'</div>';
 const rows=dataSet.series.map(([date,IH,IF,IC,IM])=>({date,IH,IF,IC,IM,value:[IH,IF,IC,IM].find(num)??null}));
 const chart=plot(rows,{title,primaryLine:false,label:'净空头',unit:'手',axisTitles:['净空头（手）'],
  precision:0,height:220,floatingNote:true,yearTicks:true,rangeStart:rows.at(-120)?.date||rows[0]?.date,lines});
 const timing='<time class="fund-futures-date" datetime="'+esc(dataSet.date)+'">'+esc(dataSet.date)+'</time>';
 return fundPanel(title,metrics+'<div class="futures-chart">'+legend+chart+'</div>',data.tradeDate,
  note('取中金所已披露合约的中信期货席位。净空头为卖持仓减买持仓，单日变动为卖持仓增减减买持仓增减。'),
  timing);
}

content.addEventListener('click',event=>{
 const button=event.target.closest('[data-futures-line]');
 if(!button)return;
 const wrap=button.closest('.futures-chart').querySelector('[data-chart]');
 const chart=wrap&&charts[Number(wrap.dataset.chart)];
 if(!chart)return;
 const hidden=chart.hiddenLines??=new Set(),key=button.dataset.futuresLine;
 if(hidden.has(key))hidden.delete(key);
 else hidden.add(key);
 button.setAttribute('aria-pressed',String(!hidden.has(key)));
 chart.width=0;
 drawChart(wrap.querySelector('svg'));
});

function fundConnect(){
 const rows=connectRows(),rev=research();let out='';
 for(const side of ['南向','北向']){
  const south=side==='南向',h=connectDaily(rows,side),last=h.at(-1)||{},unit=south?'亿港元':'亿元人民币',key=south?'net':'turnover';
  const m=rev.margin?.find(r=>r.date===last.date);
  const items=south?[['当日净买入',colored(last.net,unit)],['近5日净买入',colored(runSum(h,'net',5),unit)],['近20日净买入',colored(runSum(h,'net',20),unit)],['成交额',fmt(last.turnover),'买入 '+fmt(last.buy)+' · 卖出 '+fmt(last.sell)]]:
   [['北向成交额',fmt(last.turnover)+' '+unit],['占沪深 A 股成交额',pctText(pctOf(last.turnover,m?.turnover))],['近5日均额',fmt(h.length>=5?average(h.slice(-5).map(r=>r.turnover)):null)],['近20日均额',fmt(h.length>=20?average(h.slice(-20).map(r=>r.turnover)):null)]];
  const current=rows.filter(r=>r.date===last.date&&r.channel.includes(side));
  const active=(rev.active||[]).filter(r=>(['002','004'].includes(r.MUTUAL_TYPE))===south);
  const names={'001':'沪股通','002':'港股通（沪）','003':'深股通','004':'港股通（深）'};
  const holdings=(rev[side]||[]).map(r=>({name:r.SECURITY_NAME,code:r.SECURITY_CODE,
   date:sDate(r.HOLD_DATE),channel:names[r.MUTUAL_TYPE]||side,shares:r.HOLD_SHARES,delta:r.HOLD_SHARES_CHANGE,
   cap:num(r.HOLD_MARKET_CAP)?r.HOLD_MARKET_CAP/1e8:null,capChange:num(r.capChange)?r.capChange/1e8:null}));
  const channelTable=table(south?['通道','买入','卖出','净买入','成交额（亿港元）']:['通道','成交额（亿元人民币）'],current.map(r=>row(south?[esc(r.channel),fmt(r.buy),fmt(r.sell),colored(r.net),fmt(r.turnover)]:[esc(r.channel),fmt(r.turnover)])).join(''));
  const change=delta(last[key],h.at(-2)?.[key]);
  const lead=num(change)&&change!==0?'<p class="fund-reading">'+side+(south?'净买入':'成交额')+'较上次交易'+(change>0?'增加 ':'减少 ')+fmt(Math.abs(change))+' '+unit+'。</p>':'';
  out+=fundPanel(side+'交易',lead+fundStats(items)+fchart(h,key,side+(south?'净买入':'成交额'),{bars:true,signedBars:south,unit})+channelTable+
   (active.length?disclosure('活跃证券 · 各通道成交前十',table(['通道','证券','成交额（'+unit+'）',...(south?['净买入']:[])],active.map(r=>row([esc(names[r.MUTUAL_TYPE]),esc(r.SECURITY_NAME),fmt(r.DEAL_AMT/1e8),...(south?[colored(num(r.NET_BUY_AMT)?r.NET_BUY_AMT/1e8:null)]:[])])).join(''))):''),last.date||data.tradeDate);
  if(holdings.length)out+=fundPanel(side+'持仓观察',fundList('connectHold'+side,holdings,[['name','证券'],['code','代码'],['channel','通道'],['shares','持股数（股）',v=>fmt(v,0)],['delta','数量变化（股）',v=>colored(v,'',0)],['cap','市值（'+unit+'）',money],['capChange','市值变化',v=>colored(v)]],null,'cap'),
   (rev[side][0].previousDate?rev[side][0].previousDate+' → ':'')+holdings[0].date);
 }
 return out;
}

function equityRecords(){
 const rev=research(),ipoKeys=new Set((rev.ipo||[]).map(r=>r.SECURITY_CODE+'|'+sDate(r.LISTING_DATE)));
 const issues=[...(rev.ipo||[]).map(r=>({name:r.SECURITY_NAME,code:r.SECURITY_CODE,type:'IPO',date:sDate(r.LISTING_DATE),shares:r.ISSUE_NUM,amount:r.TOTAL_RAISE_FUNDS??(num(r.ISSUE_NUM)&&num(r.ISSUE_PRICE)?r.ISSUE_NUM*r.ISSUE_PRICE/1e4:null)})),
 ...(rev.issuance||[]).filter(r=>!ipoKeys.has(r.SECURITY_CODE+'|'+sDate(r.ISSUE_LISTING_DATE))).map(r=>{
  const noncash=/吸收合并|换股|资产认购|发行股份购买资产/.test((r.ISSUE_WAY||'')+' '+(r.FUND_FOR||''));
  const cash=!noncash&&/询价配售|现金认购|配套融资|配股/.test((r.ISSUE_WAY||'')+' '+(r.FUND_FOR||''));
  return {name:r.SECURITY_NAME_ABBR,code:r.SECURITY_CODE,type:(r.ISSUE_WAY||'增发')+(cash?'':noncash?' · 股份对价':' · 对价待核'),date:sDate(r.ISSUE_LISTING_DATE),shares:r.ISSUE_NUM/1e4,amount:cash&&num(r.TOTAL_RAISE_FUNDS)?r.TOTAL_RAISE_FUNDS/1e8:null};
 })];
 for(const r of rev.rights||[])issues.push({name:r.SECURITY_NAME_ABBR,code:r.SECURITY_CODE,type:'配股',date:sDate(r.LISTING_DATE),shares:r.ISSUE_NUM/1e4,amount:num(r.TOTAL_RAISE_FUNDS)?r.TOTAL_RAISE_FUNDS/1e8:null});
 const unlocks=(rev.unlocks||[]).map(r=>({name:r.SECURITY_NAME_ABBR,code:r.SECURITY_CODE,date:sDate(r.FREE_DATE),type:r.FREE_SHARES_TYPE,shares:r.CURRENT_FREE_SHARES,amount:num(r.LIFT_MARKET_CAP)?r.LIFT_MARKET_CAP/1e4:null,ratio:num(r.FREE_RATIO)?r.FREE_RATIO*100:null}));
 const holders=(rev.holders||[]).map(r=>({name:r.SECURITY_NAME_ABBR,code:r.SECURITY_CODE,type:r.DIRECTION,holder:r.HOLDER_NAME,date:sDate(r.NOTICE_DATE),period:sDate(r.START_DATE)+' 至 '+sDate(r.END_DATE),shares:r.CHANGE_NUM,amount:num(r.TRADE_AVERAGE_PRICE)&&num(r.CHANGE_NUM)?Math.abs(r.CHANGE_NUM)*r.TRADE_AVERAGE_PRICE/1e4:null}));
 const repurchases=(rev.repurchase||[]).map(r=>({name:r.SECURITYSHORTNAME,code:r.DIM_SCODE,plan:r.REPURCODE,date:sDate(r.UPDATEDATE),start:sDate(r.DIM_DATE),purpose:r.REPUROBJECTIVE,report:sDate(r.REPORTDATE),cap:num(r.REPURAMOUNTLIMIT)?r.REPURAMOUNTLIMIT/1e8:null,actual:num(r.REPURAMOUNT)?r.REPURAMOUNT/1e8:null,used:pctOf(r.REPURAMOUNT,r.REPURAMOUNTLIMIT)}));
 return {issues,unlocks,holders,repurchases};
}
function fundEquity(){
 const rev=research(),{issues,unlocks,holders,repurchases}=equityRecords(),sessions=rev.sessions||[],day=data.tradeDate;
 const first5=unlocks.filter(r=>sessions.slice(0,5).includes(r.date)),first20=unlocks.filter(r=>sessions.includes(r.date));
 const days=Map.groupBy(unlocks,r=>r.date);
 const peak=[...days].map(([date,rs])=>({date,amount:validSum(rs,'amount')})).filter(r=>num(r.amount)).sort((a,b)=>b.amount-a.amount)[0];
 const lead=peak?'<p class="fund-reading">未来20个交易日中，已披露解禁规模最大的是 '+esc(peak.date)+'，预计 '+fmt(peak.amount)+' 亿元。</p>':'';
 let out=fundPanel('近期供给日历',lead+fundStats([['未来5个交易日解禁（亿元）',fmt(sessions.length>=5?validSum(first5,'amount'):null),sessions.length?first5.length+' 项':''],['未来20个交易日解禁（亿元）',fmt(sessions.length===20?validSum(first20,'amount'):null),sessions.length?first20.length+' 项':'']])+
  (days.size?fchart([...days].map(([date,rs])=>({date,v:validSum(rs,'amount')})),'v','预计解禁市值',{bars:true}):''),day);
 const c=[['name','公司'],['date','日期']];
 const batches=Map.groupBy(rev.executions||[],r=>sDate(r.TDATE));
 if(batches.size)out+=fundPanel('已披露回购实施',fchart([...batches].sort(([a],[b])=>a.localeCompare(b)).map(([date,rs])=>({date,v:validSum(rs,'HGJE')/1e8})),'v','按回购日归集的实施金额',{bars:true})+
  disclosure('回购交易明细',table(['回购日','公告日','公司','回购股数','实施金额（亿元人民币）'],(rev.executions||[]).slice().reverse().map(r=>row([esc(sDate(r.TDATE)),esc(sDate(r.GGRQ)),esc(r.SNAME),fmt(r.HGSL,0),fmt(num(r.HGJE)?r.HGJE/1e8:null)])).join(''))),day);
 if(issues.length)out+=fundPanel('发行融资',fundList('issues',issues.sort((a,b)=>b.date.localeCompare(a.date)),[...c,['type','发行方式'],['shares','发行量（万股）',money],['amount','披露募资（亿元）',money]]),day);
 if(unlocks.length)out+=fundPanel('限售解禁',fundList('unlocks',unlocks,[...c,['type','股份类型'],['shares','解禁股数（万股）',money],['amount','预计市值（亿元）',money],['ratio','占解禁前流通股',pctText]]),day);
 if(holders.length)out+=fundPanel('股东增减持',['增持','减持'].map(dir=>disclosure(dir+'实施',fundList('holders'+dir,holders.filter(r=>r.type===dir).sort((a,b)=>b.date.localeCompare(a.date)),[...c,['holder','股东'],['period','实施期间'],['shares','实施数量（万股）',money],['amount','按成交均价估算（亿元）',money]]))).join(''),day);
 if(repurchases.length)out+=fundPanel('公司回购',fundList('repurchases',repurchases.sort((a,b)=>b.date.localeCompare(a.date)),[...c,['start','首次披露'],['cap','计划上限（亿元）',money],['actual','累计实施（亿元）',money],['used','已用上限比例',pctText]],r=>esc(r.purpose||'用途待披露')),day);
 const notices=sourceRows('funds-supply');
 const plans=notices.filter(r=>/预披露|计划|预案/.test(r.title)&&!/完成|结果|届满|实施进展/.test(r.title));
 if(plans.length)out+=fundPanel('新披露计划',table(['公告日','类别','公司','计划原件'],plans.map(r=>row([esc(r.date),esc(r.type),esc(r.name),link(r.title,r.sourceUrl)])).join('')),plans.map(r=>r.date).sort().at(-1));
 if(notices.length)out+=fundPanel('发行人公告',disclosure('查看 '+notices.length+' 项公告',table(['日期','公司','类别','原件'],notices.map(r=>row([esc(r.date),esc(r.name),esc(r.type),link(r.title,r.sourceUrl)])).join(''))));
 else if(data.flows?.events?.rows.length)out+=fundPanel('发行人公告',disclosure('查看公告',eventTable(data.flows.events.rows)));
 return out;
}
function fundingSources(){
 return panel('资金指标口径',[
 ['融资融券','沪深两市逐日相加，人民币亿元。融资偿还含直接还款。买入占比使用上证 A 股和深证 A 指的成交额。余额分位回看一年。行业排序用数据商行业总额，展开的走势按复核时行业归属回看可核个股。行业强度标「≈」时，成交额由同一行业的大单净额与占比反推。占比绝对值低于 0.10% 的日期不参与反推。','https://data.eastmoney.com/rzrq/'],
 ['境内股票 ETF','交易所可比份额变化乘以同日单位净值。宽基指数、行业主题、风格策略各自汇总，近5日、近20日累计含当日。缺少对应交易日估算时留空。','https://www.sse.com.cn/market/funddata/volumn/'],
 ['期指持仓','中金所成交持仓排名中的中信期货席位，由国家队资金动向看板归档。净空头为已披露合约的空头持仓减多头持仓。','https://www.cffex.com.cn/ccpm/'],
 ['主力资金','东方财富成交分类中的大单与超大单净额。覆盖、日额和连续性按有效记录列示。行业采用东方财富二级行业。','https://data.eastmoney.com/zjlx/dpzjlx.html'],
 ['互联互通','当期原表见港交所。复核历史采用东方财富分通道成交统计，南向以港元列示，北向以人民币列示。','https://data.eastmoney.com/hsgt/index.html'],
 ['股权供求','发行募资、预计解禁市值、股东实施数量和累计回购分别统计。原件按巨潮披露时点收录。','https://www.cninfo.com.cn/'],
 ['国家队宽基','分时成交和日度净申赎来自国家队资金动向的跟踪组合。估算净申赎采用拆并调整后的份额差乘成交均价，成交和申赎均覆盖产品全体投资者。历史分位从2024年首个交易日起按同期限比较。','https://national-team-tracker.pages.dev/']
 ].map(([title,body,url])=>'<div class="catalog-item"><strong>'+esc(title)+'</strong>'+note(esc(body)+' '+link('来源',url))+'</div>').join(''));
}

