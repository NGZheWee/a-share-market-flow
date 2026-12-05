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
   (top.length?'<tr class="etf-leaders-narrow"><td colspan="4"><div class="etf-leaders-label">净申购前三</div>'+leaders+'</td></tr>':'');
 }).join('');
 const coverage=STOCK_ETF_CLASSES.map(([key,title])=>{
  const values=current?.[key];
  return values?.[2]?title+' '+values[1]+' / '+values[2]+' 只':null;
 }).filter(Boolean);
 const help=note('估算净申赎取可比份额变化乘以当日单位净值。5 日与 20 日累计均含当日，交易日缺数据时显示「—」。')+
  (coverage.length?note('当日覆盖 '+esc(coverage.join(' · '))):'');
 return fundPanel('申赎概览','<div class="etf-class-overview">'+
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

const CONNECT_SIDES={south:['002','004'],north:['001','003']};
const connectRanges={};

async function loadConnectOverview(base){
 const index=await fundingFile('data/connect-overviews/index.json').catch(()=>({}));
 const cutoff=state.fundMode==='snapshot'?Date.parse(base.observedAt||base.cutoff):Infinity;
 const day=Object.keys(index).sort().findLast(d=>datePattern.test(d)&&d<=base.tradeDate&&Date.parse(index[d])<=cutoff);
 if(!day)return null;
 return fundingFile('data/connect-overviews/'+day+'.json').then(r=>r.date===day?r:null).catch(()=>null);
}

function connectHistory(side){
 const ids=CONNECT_SIDES[side],funding=data.connectOverview;
 if(!funding)return connectDaily(connectRows(),side==='south'?'南向':'北向');
 const history=funding.days.filter(r=>r.date<=data.tradeDate&&ids.some(id=>r.channels[id])).map(r=>{
  const channels=ids.map(id=>r.channels[id]||{});
  const buy=ds(channels,'buy'),sell=ds(channels,'sell');
  return {date:r.date,buy,sell,turnover:ds(channels,'turnover'),
   net:num(buy)&&num(sell)?buy-sell:null,stockTurnover:r.northStock,marketTurnover:r.market,
   participation:pctOf(r.northStock,r.market)};
 });
 if(side==='north')return history.map((r,i)=>({...r,mean:i>=20?average(history.slice(i-20,i).map(v=>v.turnover)):null}));
 return history;
}

function connectPercentile(history,last){
 if(!last.date||!num(last.turnover))return null;
 const date=new Date(last.date+'T00:00:00Z');
 date.setUTCFullYear(date.getUTCFullYear()-1);
 const cutoff=date.toISOString().slice(0,10);
 const values=history.filter(r=>r.date>=cutoff&&r.date<last.date&&num(r.turnover)).map(r=>Number(r.turnover));
 if(values.length<200)return null;
 return 100*values.reduce((n,v)=>n+(v<last.turnover?1:v===last.turnover?0.5:0),0)/values.length;
}

function connectActiveTable(side,active){
 const channelCount=active?.channels.length||0,south=side==='south';
 const coverage=channelCount===2?'沪深通道各前十':'已披露通道前十';
 const header='<div class="connect-subhead"><h4>活跃证券</h4>'+
  (channelCount?'<span>'+coverage+'</span>':'')+'</div>';
 if(!channelCount||!active?.rows.length)return header+noFundData('本统计日暂无可核活跃证券。');
 const body=active.rows.map(r=>{
  const fields=south?[colored(r.net),fmt(r.buy),fmt(r.sell),colored(r.change,'%')]:
   [fmt(r.turnover),colored(r.change,'%'),fmt(r.appearances,0)];
  return row([esc(r.name),esc(r.industry||'—'),...fields]);
 }).join('');
 return header+'<div class="connect-active-table '+side+'">'+
  table(south?['证券','行业','已披露净买入','买入额','卖出额','涨跌幅'] :
   ['证券','行业','成交额','涨跌幅','近20日上榜次数'],body)+'</div>';
}

function connectChart(side,history,unit){
 const south=side==='south',control=south?'southChart':'northChart',mode=fundingControls[control];
 const options=south?[['daily','每日净买入'],['cumulative','区间累计净买入']]:
  [['daily','成交额'],['participation','成交参与度']];
 const label=options.find(([id])=>id===mode)[1],chartUnit=mode==='participation'?'%':unit;
 const key=south?'net':mode==='participation'?'participation':'turnover';
 const inRange=connectRanges[control]||{};
 const styles={title:label,label,unit:chartUnit,height:220,bars:mode==='daily',signedBars:south,keepGaps:true,
  floatingNote:true,axisTitles:[label+'（'+chartUnit+'）'],yearTicks:true,
  rangeStart:inRange.start||history.at(-60)?.date||history[0]?.date,rangeEnd:inRange.end,rangeLabel:'图表区间'};
 if(mode==='cumulative')styles.deriveRange=rows=>{
  let total=0;
  return rows.map(r=>{
   total=num(total)&&num(r.value)?total+Number(r.value):null;
   return {...r,value:total};
  });
 };
 if(!south&&mode==='daily')styles.lines=[{key:'mean',label:'前20日均线',color:'#315c9f'}];
 const shown=v=>num(v)?fmt(v)+' '+unit:'—';
 if(south)styles.tooltipDetails=r=>['成交额 '+shown(r.turnover),'买入额 '+shown(r.buy)+'　卖出额 '+shown(r.sell)];
 else if(mode==='participation')styles.tooltipDetails=r=>
  ['北向股票成交额 '+shown(r.stockTurnover),'沪深A股成交额 '+shown(r.marketTurnover)];
 const chart=plot(history.map(r=>({...r,value:r[key]})),styles);
 const legend=!south&&mode==='daily'?marginLegend([['成交额','connect-turnover-key'],['前20日均线','connect-average-key']]):'';
 return '<div class="connect-chart">'+fundOptions(control,options,mode,side==='south'?'南向图表':'北向图表')+legend+chart+'</div>';
}

function fundConnect(){
 return ['south','north'].map(side=>{
  const south=side==='south',unit=south?'亿港元':'亿元人民币',title=south?'南向资金':'北向交易';
  const h=connectHistory(side),last=h.at(-1)||{},span=h.slice(-20);
  const net5=runSum(h,'net',5),net20=runSum(h,'net',20);
  const netBuyDays=num(net20)?span.filter(r=>r.net>0).length:null;
  const percentile=south?null:connectPercentile(h,last);
  const relative=pctOf(last.turnover,last.mean);
  const items=south?[
   ['当日净买入',colored(last.net)],['近5日净买入',colored(net5)],['近20日净买入',colored(net20)],
   ['近20日净买入天数',num(netBuyDays)?fmt(netBuyDays,0)+' 天':'—']
  ]:[
   ['当日成交额',fmt(last.turnover)],['相对20日均值',colored(num(relative)?relative-100:null,'%')],
   ['成交参与度',pctText(last.participation)],['近一年活跃度分位',num(percentile)?fmt(percentile,0)+'%':'—']
  ];
  let reading='';
  if(south){
   if(num(net5)&&num(net20)&&net5*net20<0)reading='近5日资金方向与近20日累计方向相反。';
   else if(num(last.net)&&num(net5)&&last.net*net5<0)reading='当日资金方向与近5日累计方向相反。';
   else if(net5>0&&net20>0&&netBuyDays>=15)reading='净买入覆盖近一个月的大多数交易日，近期方向延续。';
  }else if(num(percentile)&&(percentile>=90||percentile<=10)){
   reading=percentile>=90?'当日北向成交处于近一年较活跃的区间。':'当日北向成交处于近一年较清淡的区间。';
  }
  const help=south?note('单位为亿港元。净买入为港股通沪、深通道买入减卖出。5日与20日累计含所选统计日；缺一通道数据时合计留空。')+
   note('活跃证券为沪深通道各自披露的成交前十。同一证券只汇总已披露金额；未披露的金额不计零。'):
   note('成交额为沪股通与深股通买卖成交合计。成交参与度 = 当日北向成交额扣除北向ETF成交额 ÷ 同日沪深A股成交额，两侧均用人民币。')+
   note('均值取此前20个北向交易日。近一年分位不含当日，至少需要200个可核交易日。上榜次数按近20个北向交易日合并沪深前十后的唯一日期计数。港交所历史榜缺页时，经交叉核对可用东方财富补齐。')+
   note('数据源为港交所、东方财富、上交所和国证指数。');
  const active=data.connectOverview?.date===last.date?data.connectOverview.active[side]:null;
  const meta='<span class="connect-meta">'+(last.date?'<time datetime="'+esc(last.date)+'">'+esc(last.date)+'</time> · ':'')+unit+'</span>';
  return panel(title,fundStats(items)+(reading?'<p class="fund-reading">'+reading+'</p>':'')+
   connectChart(side,h,unit)+connectActiveTable(side,active),'','',help,meta);
 }).join('');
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
 ['互联互通','活跃证券和当日通道统计取港交所各通道前十原表，行业、同日涨跌幅及较早成交历史参考东方财富。北向参与度为剔除ETF的北向成交额除以沪深A股成交额；缺数据留空。','https://www.hkex.com.hk/Mutual-Market/Stock-Connect/Statistics/Historical-Daily'],
 ['股权供求','发行募资、预计解禁市值、股东实施数量和累计回购分别统计。原件按巨潮披露时点收录。','https://www.cninfo.com.cn/'],
 ['国家队宽基','分时成交和日度净申赎来自国家队资金动向的跟踪组合。估算净申赎采用拆并调整后的份额差乘成交均价，成交和申赎均覆盖产品全体投资者。历史分位从2024年首个交易日起按同期限比较。','https://national-team-tracker.pages.dev/']
 ].map(([title,body,url])=>'<div class="catalog-item"><strong>'+esc(title)+'</strong>'+note(esc(body)+' '+link('来源',url))+'</div>').join(''));
}

