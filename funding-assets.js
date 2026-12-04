'use strict';

function matchesAsset(r,asset){return etfGroup(r)===asset;}
function etfSize(r){return num(r.shares)&&num(r.nav)&&(!r.navDate||r.navDate===r.date)?r.shares*r.nav:null;}
function etfIdentity(r){
 const meta=research().etfMeta?.[r.code]||{};
 let id=r.index||meta.index||'';
 const named=r.fullName||meta.fullName||r.name||'';
 const known={'399300':'沪深300','000300':'沪深300','000905':'中证500','399905':'中证500','000852':'中证1000','000510':'中证A500','000016':'上证50','399006':'创业板指','000688':'科创50','932000':'中证2000','000932':'中证主要消费'};
 if(known[id])return known[id];
 if(id)return id;
 if(!/增强|等权|红利|低波|成长|价值|行业|策略|ESG|质量|指数优选/.test(named)){
  const found=named.match(/沪深300|中证(?:A500|1000|2000|500)|上证50|上证科创板50成份|创业板指数/);
  if(found)return ({'上证科创板50成份':'科创50','创业板指数':'创业板指'})[found[0]]||found[0];
 }
 return '';
}
function etfByGroup(rows,field){
 const groups=Map.groupBy(rows,r=>field(r));
 return [...groups].filter(([k])=>k).map(([name,rs])=>({name,net:validSum(rs,'estimatedFlow'),size:validSum(rs.map(r=>({v:etfSize(r)})),'v'),members:rs}));
}
function fundEtfs(){
 const asset=fundingControls.asset,days=etfDays(),last=days.at(-1)||{date:data.tradeDate,products:[]},rs=last.products.filter(r=>matchesAsset(r,asset));
 const series=etfSeries(asset),stats=series.at(-1)||{};
 const meta=(stats.valid??0)+' / '+(stats.total??0)+' 只可估';
 const controls=fundOptions('asset',['境内股票','跨境','债券','货币','商品','跨市场股票'],asset);
 const movements=etfByGroup(rs,r=>r.category).filter(g=>num(g.net)&&g.net!==0).sort((a,b)=>Math.abs(b.net)-Math.abs(a.net));
 const lead=asset==='境内股票'&&movements.length?'<p class="fund-reading">'+esc(movements[0].name)+' ETF 的净申赎金额最大，估算净'+(movements[0].net>0?'申购 ':'赎回 ')+fmt(Math.abs(movements[0].net))+' 亿元。</p>':'';
 const coverage=series.length&&series.length<20?note('已归档 '+series.length+' 个交易日；累计值在对应窗口齐全后显示。'):'';
 let out=fundPanel('配置概况',controls+lead+fundStats([['估算净申赎（亿元）',colored(stats.net),meta],['近5日（亿元）',colored(runSum(series,'net',5))],['近20日（亿元）',colored(runSum(series,'net',20))],['净申购 / 净赎回',(stats.plus??'—')+' / '+(stats.minus??'—')+' 只']])+coverage,last.date);
 const sel=series.slice(-fundingControls.etfRange);
 const byDay=days.map(h=>({date:h.date,...Object.fromEntries(['宽基','行业主题','风格策略'].map(g=>[g,validSum(h.products.filter(r=>r.category===g),'estimatedFlow')]))}));
 out+=fundPanel('总量与结构',fundOptions('etfRange',[[20,'近1月'],[60,'近3月'],[120,'全部历史']],fundingControls.etfRange)+'<div class="split">'+fchart(sel,'net','每日估算净申赎',{bars:true,signedBars:true})+fchart(cumulative(sel,'net'),'cumulative','区间累计申赎')+'</div>'+
 (asset==='境内股票'?table(['统计日','宽基','行业主题','风格策略（亿元）'],byDay.slice(-5).reverse().map(h=>row([esc(h.date),...['宽基','行业主题','风格策略'].map(g=>colored(h[g]))])).join('')):''),last.date);
 const cols=[['name','产品'],['code','代码'],['shares','期末份额（亿份）',money],['estimatedFlow','估算净申赎（亿元）',v=>colored(v)],['size','规模（亿元）',money]];
 function detail(r){
  const h=days.map(h=>{const x=h.products.find(p=>p.code===r.code);return x?{date:h.date,...x,size:etfSize(x)}:null;}).filter(Boolean);
  return table(['统计日','份额（亿份）','估算申赎','成交额','规模（亿元）'],h.slice().reverse().map(x=>row([esc(x.date),fmt(x.shares,4),colored(x.estimatedFlow),fmt(x.amount),fmt(x.size)])).join(''));
 }
 if(asset==='境内股票'){
  for(const category of ['宽基','行业主题']){
   const universe=rs.filter(r=>r.category===category),key=r=>etfIdentity(r);
   const groups=etfByGroup(universe,key).map(g=>{
    const hist=days.map(h=>({date:h.date,net:validSum(h.products.filter(r=>r.category===category&&key(r)===g.name),'estimatedFlow')}));
    const same=g.members.filter(r=>num(etfSize(r))&&num(r.estimatedFlow));
    return {...g,net5:runSum(hist,'net',5),net20:runSum(hist,'net',20),intensity:pctOf(validSum(same,'estimatedFlow'),validSum(same.map(r=>({size:etfSize(r)})),'size')),streak:flowStreak(hist,'net')};
   });
   out+=fundPanel(category==='宽基'?'宽基配置':'行业主题配置',fundList('etfGroup'+category,groups,
    [['name','跟踪指数'],['net','当日（亿元）',v=>colored(v)],['net5','近5日',v=>colored(v)],['net20','近20日',v=>colored(v)],['size','规模（亿元）',money],['intensity','净申赎 / 规模',pctText],['streak','连续方向']],
    g=>fundList('groupProducts'+g.name,g.members.map(r=>({...r,size:etfSize(r)})),cols,detail,'estimatedFlow'),'net')+
    note('已归入跟踪指数 '+groups.reduce((a,g)=>a+g.members.length,0)+' / '+universe.length+' 只'),last.date);
  }
 }
 const national=sourceRows('national-products');
 if(national.length)out+=fundPanel('重点宽基交易观察',disclosure('跟踪产品成交与份额',table(['产品','成交日','成交额（亿元）','份额统计日','份额变化（亿份）'],national.map(r=>row([esc(r.name),esc(r.amountDate),fmt(r.amount),esc(r.date),colored(r.deltaShares)])).join('')))+
  (research().holdings?disclosure('已披露持有人 · '+research().holdings.date,table(['机构系别','持有产品数','份额（亿份）'],research().holdings.families.map(r=>row([esc(r.family),fmt(r.count,0),fmt(r.sharesYi)])).join(''))):''),last.date);
 else if(data.national)out+=nationalSection(data.national);
 return out+fundPanel('单只产品',fundList('etfRoster'+asset,rs.map(r=>({...r,size:etfSize(r)})),cols,detail,'estimatedFlow')+
  note('<a href="'+esc(routeHash('etf',state.view,defaults))+'">ETF 原始明细</a>'),last.date);
}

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
 return panel('资金供求口径',[
 ['融资融券','沪深两市逐日相加，人民币亿元。融资偿还含直接还款。买入占比使用上证 A 股和深证 A 指的成交额。余额分位回看一年。行业排序用数据商行业总额，展开的走势按复核时行业归属回看可核个股。行业强度标「≈」时，成交额由同一行业的大单净额与占比反推。占比绝对值低于 0.10% 的日期不参与反推。','https://data.eastmoney.com/rzrq/'],
 ['境内股票 ETF','交易所可比份额变化乘以同日单位净值。分组按单一类别、跟踪指数归属；规模为份额乘以净值。覆盖不足的周期留空。','https://www.sse.com.cn/market/funddata/volumn/'],
 ['主力资金','东方财富成交分类中的大单与超大单净额。覆盖、日额和连续性按有效记录列示。行业采用东方财富二级行业。','https://data.eastmoney.com/zjlx/dpzjlx.html'],
 ['互联互通','当期原表见港交所。复核历史采用东方财富分通道成交统计，南向以港元列示，北向以人民币列示。','https://data.eastmoney.com/hsgt/index.html'],
 ['股权供求','发行募资、预计解禁市值、股东实施数量和累计回购分别统计。原件按巨潮披露时点收录。','https://www.cninfo.com.cn/'],
 ['重点宽基','成交额覆盖产品全体投资者；持有人按定期报告披露日期列示。','https://ngzhewee.github.io/national-team-tracker/']
 ].map(([title,body,url])=>'<div class="catalog-item"><strong>'+esc(title)+'</strong>'+note(esc(body)+' '+link('来源',url))+'</div>').join(''));
}

