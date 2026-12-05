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
  const amounts=[current?.[key]?.[0],totals(key,5),totals(key,20)].map(value=>'<td>'+colored(value)+'</td>').join('');
  return '<tr><th scope="row">'+title+'</th>'+amounts+'</tr>';
 }).join('');
 const leaders=STOCK_ETF_CLASSES.map(([key,title])=>{
  const top=sorted(inflows.get(key)||[],'estimatedFlow').slice(0,3);
  const products=top.map(r=>row([esc(r.name),colored(r.estimatedFlow)])).join('');
  return table([title,'<span class="quote-sr">当日净申购（亿元）</span>'],products||row(['—','—']));
 }).join('');
 const coverage=STOCK_ETF_CLASSES.map(([key,title])=>{
  const values=current?.[key];
  return values?.[2]?title+' '+values[1]+' / '+values[2]+' 只':null;
 }).filter(Boolean);
 const help=note('估算净申赎取可比份额变化乘以当日单位净值。5 日与 20 日累计均含当日，交易日缺数据时显示「—」。')+
  (coverage.length?note('当日覆盖 '+esc(coverage.join(' · '))):'');
 const summary=table(['类别','当日净申赎','近5日累计','近20日累计'],body);
 return fundPanel('申赎概览','<div class="etf-overview-totals">'+summary+'</div>'+
  '<section class="etf-overview-ranking" aria-labelledby="etf-inflow-ranking-title">'+
  '<h4 id="etf-inflow-ranking-title">当日净申购前三</h4><div class="etf-leader-grid">'+leaders+'</div></section>',
  day,help,'<span class="etf-overview-unit">（亿元）</span>');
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

const nationalEtfGutters=[40,60];

function nationalOverviewBlock(title,body){
 return '<section class="national-etf-overview" aria-label="'+title+'"><h4>'+title+
  '<span class="national-etf-unit">（亿元）</span></h4>'+body+'</section>';
}

function nationalTurnoverOverview(){
 const title='分时成交概览',turnover=data.etfOverviews?.intraday||nationalTurnoverFallback();
 if(!turnover)return nationalOverviewBlock(title,noFundData('当期暂无可核分时成交。'));
 const leaders=turnover.leaders.map((r,i)=>metric(r.name,fmt(r.amount),'成交额第 '+(i+1)+' 名')).join('');
 const body='<div class="summary tracker-metrics">'+metric('累计成交额',fmt(turnover.total))+leaders+'</div>';
 if(!turnover.series?.length)return nationalOverviewBlock(title,body+note('分时走势未归档。'));
 const points=turnover.series.map(([date,value,total,close])=>({date,value,total,close}));
 const chart=plot(points,{title,label:'分钟成交额',unit:'亿元',bars:true,barColor:'#5470c6',height:220,floatingNote:true,timeTicks:true,
  axisGutters:nationalEtfGutters,axisTitles:['成交额（亿元）','上证指数（点）'],
  lines:[{key:'total',label:'累计成交额',color:'#596579',axis:'independent'},
   {key:'close',label:'上证指数',color:'#cf222e',unit:'点',axis:'right'}]});
 return nationalOverviewBlock(title,body+'<div class="national-etf-chart">'+chart+'</div>');
}

const fundFlowColors=['rgba(26,127,55,.6)','rgba(207,34,46,.6)'];
const fundCumulativeColor='#1f6feb';

function nationalFlowOverview(daily){
 const title='日度净申赎概览';
 if(!daily)return nationalOverviewBlock(title,noFundData('当期暂无可核日度净申赎。'));
 const m=daily.metrics;
 const percentile=v=>num(v)?'分位 <span class="'+(v>=90?'up':v<=10?'down':'')+'">'+fmt(v,0)+'%</span>':'';
 const body='<div class="summary tracker-metrics">'+metric('组合规模',fmt(m.value))+
  [['单日净申赎','flow'],['近5日累计','flow5'],['近20日累计','flow20']]
   .map(([label,key])=>metric(label,colored(m[key]),percentile(m[key+'p']))).join('')+'</div>';
 if(!daily.series?.length)return nationalOverviewBlock(title,body);
 let sum=0;
 const points=daily.series.filter(([date])=>date>='2024-01-01').map(([date,value])=>{
  sum=num(sum)&&num(value)?sum+Number(value):null;
  return {date,value,accumulated:sum};
 });
 const chart=plot(points,{title,label:'估算净申赎',unit:'亿元',bars:true,signedBars:true,
  barColors:fundFlowColors,height:220,floatingNote:true,yearTicks:true,
  rangeStart:points.at(-120)?.date||points[0].date,axisGutters:nationalEtfGutters,
  axisTitles:['净申赎（亿元）','累计（亿元）'],
  lines:[{key:'accumulated',label:'区间累计',color:fundCumulativeColor,axis:'right'}]});
 return nationalOverviewBlock(title,body+'<div class="national-etf-chart">'+chart+'</div>');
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
 const dataSet=data.etfOverviews?.futures,title=stepLabel('futures')[2];
 const card=body=>'<div class="panel data-module" id="step-futures-1">'+body+'</div>';
 if(!dataSet)return sectionBlock('futures',card(noFundData('本时点尚未归档中金所持仓排名。')));
 const metrics='<div class="summary tracker-metrics">'+FUTURES_PRODUCTS.map(([code,name])=>{
  const [net,change]=dataSet.metrics[code]||[];
  return metric(code+' · '+name+'（手）',fmt(net,0),
   '单日变动 <span class="comparison-value">'+colored(change,'',0)+'</span>');
 }).join('')+'</div>';
 const lines=FUTURES_PRODUCTS.map(([key,name,color])=>({key,label:key+' · '+name,color}));
 const rows=dataSet.series.map(([date,IH,IF,IC,IM])=>({date,IH,IF,IC,IM,value:[IH,IF,IC,IM].find(num)??null}));
 const chart=plot(rows,{title,primaryLine:false,label:'净空头',unit:'手',axisTitles:['净空头（手）'],
  precision:0,height:220,floatingNote:true,yearTicks:true,rangeStart:rows.at(-120)?.date||rows[0]?.date,lines});
 const timing='<time class="fund-futures-date" datetime="'+esc(dataSet.date)+'">'+esc(dataSet.date)+'</time>';
 const help=infoTip(title+'说明与来源',
  note('取中金所已披露合约的中信期货席位。净空头为卖持仓减买持仓，单日变动为卖持仓增减减买持仓增减。'));
 return sectionBlock('futures',card(metrics+'<div class="futures-chart">'+chart+'</div>'),title,help+timing);
}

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

function connectActiveTable(side,active){
 const south=side==='south';
 const rows=(active?.rows||[]).flatMap(security=>(security.channels||[]).map(channel=>({
  ...channel,name:security.name,change:security.change,appearances:security.appearances,
  net:num(channel.buy)&&num(channel.sell)?channel.buy-channel.sell:null
 })));
 const key=south?'net':'turnover';
 rows.sort((a,b)=>(b[key]??-Infinity)-(a[key]??-Infinity));
 const body=rows.map(r=>{
  const venue=CONNECT_SIDES[side][0]===r.id?'沪':'深';
  const security='<span class="connect-venue">'+venue+' · </span>'+esc(r.name);
  const fields=south?[colored(r.net),fmt(r.buy),fmt(r.sell)]:[fmt(r.turnover),fmt(r.appearances,0)];
  return row([security,colored(r.change,'%'),...fields]);
 }).join('');
 const headers=south?['证券','涨跌幅','南向净买入','南向买入额','南向卖出额']:
  ['证券','涨跌幅','北向成交额','近20日上榜次数'];
 const contents=body?'<div class="connect-active-table '+side+'">'+table(headers,body)+'</div>':
  noFundData('本统计日暂无可核活跃证券。');
 return '<details class="fund-detail connect-disclosure"><summary>活跃证券</summary>'+contents+'</details>';
}

function connectChart(side,history){
 const south=side==='south',participation=!south&&fundingControls.northChart==='participation';
 const unit=south?'亿港元':participation?'%':'亿元';
 const label=south?'每日净买入':participation?'成交参与度':'日成交额';
 const key=south?'net':participation?'participation':'turnover';
 const inRange=connectRanges[side]||{};
 const start=south?history[0]:history.at(-60)||history[0];
 const styles={title:label,label,unit,height:220,bars:!participation,keepGaps:true,
  floatingNote:true,axisTitles:[label+'（'+unit+'）'],yearTicks:true,
  rangeStart:inRange.start||start?.date,rangeEnd:inRange.end};
 const shown=(v,u)=>num(v)?fmt(v)+' '+u:'—';
 if(south){
  styles.signedBars=true;
  styles.barColors=fundFlowColors;
  styles.axisTitles=['净买入（亿港元）','区间累计（亿港元）'];
  styles.lines=[{key:'cumulative',label:'区间累计',color:fundCumulativeColor,axis:'right'}];
  styles.centerZero=true;
  styles.deriveRange=rows=>{
   let total=0;
   return rows.map(r=>{
    total=num(total)&&num(r.value)?total+Number(r.value):null;
    return {...r,cumulative:total};
   });
  };
  styles.tooltipDetails=r=>['成交额 '+shown(r.turnover,unit),'买入额 '+shown(r.buy,unit)+'　卖出额 '+shown(r.sell,unit)];
 }else if(participation){
  styles.tooltipDetails=r=>['北向股票成交额 '+shown(r.stockTurnover,'亿元'),'沪深A股成交额 '+shown(r.marketTurnover,'亿元')];
 }else{
  styles.lines=[{key:'mean',label:'前20日均线',color:fundCumulativeColor}];
 }
 const chart=plot(history.map(r=>({...r,value:r[key]})),styles);
 return '<div class="connect-chart" data-connect-side="'+side+'">'+chart+'</div>';
}

function connectMetrics(side,history){
 const last=history.at(-1)||{};
 let items;
 if(side==='south'){
  items=[['当日净买入',last.net],['近5日累计',runSum(history,'net',5)],['近20日累计',runSum(history,'net',20)]]
   .map(([label,value])=>metric(label+'（亿港元）',colored(value)));
 }else{
  const prior=history.at(-2),mean5=history.length>5?average(history.slice(-6,-1).map(r=>r.turnover)):null;
  items=[['当日成交额',last.turnover,'较上日',prior?.turnover],
   ['前5日均额',mean5,'当日较均额',mean5],['前20日均额',last.mean,'当日较均额',last.mean]].map(([label,value,compare,base])=>{
   const pct=pctOf(last.turnover,base);
   return metric(label+'（亿元）',fmt(value),compare+' <span class="comparison-value">'+marketChange(num(pct)?pct-100:null,'%')+'</span>');
  });
 }
 return '<div class="summary comparison-summary connect-metrics">'+items.join('')+'</div>';
}

function fundConnect(){
 return ['north','south'].map(side=>{
  const south=side==='south',title=south?'南向资金':'北向交易';
  const h=connectHistory(side),last=h.at(-1)||{};
  const help=(last.date?note('统计日 '+esc(last.date)):'')+(south?
   note('净买入为沪、深港股通买入减卖出，单位为亿港元。近5日和近20日累计含当日，图上累计从所选区间起算。')+
   note('活跃证券取各通道成交前十，按通道列示。'):
   note('成交额为沪深股通合计，单位为人民币亿元。前5日和前20日均额不含当日。成交参与度取北向股票成交额占沪深A股成交额。')+
   note('活跃证券取各通道成交前十。近20日上榜次数按交易日去重。港交所历史榜缺页时，经交叉核对使用东方财富。'));
  const controls=south?'':fundOptions('northChart',[['daily','成交额'],['participation','成交参与度']],fundingControls.northChart,'北向图表');
  const active=data.connectOverview?.date===last.date?data.connectOverview?.active?.[side]:null;
  return panel(title,connectMetrics(side,h)+connectChart(side,h)+connectActiveTable(side,active),
   '','connect-'+side,help,controls);
 }).join('');
}


function fundingSources(){
 return panel('资金指标口径',[
 ['融资融券','沪深两市逐日相加，人民币亿元。融资偿还含直接还款。买入占比使用上证 A 股和深证 A 指的成交额。余额分位回看一年。行业排序用数据商行业总额，展开的走势按复核时行业归属回看可核个股。行业强度标「≈」时，成交额由同一行业的大单净额与占比反推。占比绝对值低于 0.10% 的日期不参与反推。','https://data.eastmoney.com/rzrq/'],
 ['境内股票 ETF','交易所可比份额变化乘以同日单位净值。宽基指数、行业主题、风格策略各自汇总，近5日、近20日累计含当日。缺少对应交易日估算时留空。','https://www.sse.com.cn/market/funddata/volumn/'],
 ['期指持仓','中金所成交持仓排名中的中信期货席位，由国家队资金动向看板归档。净空头为已披露合约的空头持仓减多头持仓。','https://www.cffex.com.cn/ccpm/'],
 ['主力资金','东方财富成交分类中的大单与超大单净额。覆盖、日额和连续性按有效记录列示。行业采用东方财富二级行业。','https://data.eastmoney.com/zjlx/dpzjlx.html'],
 ['互联互通','当日通道统计与活跃证券取港交所原表；同日涨跌幅及较早成交历史参考东方财富。北向参与度为剔除ETF的北向成交额除以沪深A股成交额；缺数据留空。','https://www.hkex.com.hk/Mutual-Market/Stock-Connect/Statistics/Historical-Daily'],
 ['股权供求','逐笔回购、持股变动、现金发行和解禁安排采用东方财富结构化数据。可核成交金额与公告明细回查巨潮原件，补采仅显示于复核视图。','https://www.cninfo.com.cn/'],
 ['国家队宽基','分时成交和日度净申赎来自国家队资金动向的跟踪组合。估算净申赎采用拆并调整后的份额差乘成交均价，成交和申赎均覆盖产品全体投资者。历史分位从2024年首个交易日起按同期限比较。','https://national-team-tracker.pages.dev/']
 ].map(([title,body,url])=>'<div class="catalog-item"><strong>'+esc(title)+'</strong>'+note(esc(body)+' '+link('来源',url))+'</div>').join(''));
}

