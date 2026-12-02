'use strict';

function sumRows(rows,key,expected=rows.length){return rows.length===expected&&rows.every(r=>num(r[key]))?rows.reduce((a,r)=>a+r[key],0):null;}
function marginTable(rows){
 function cells(r){return row([esc(r.market),esc(r.date),fmt(r.financing),colored(r.financingChange),fmt(r.short),colored(r.shortChange),fmt(r.buy),fmt(r.repay),num(r.buy)&&num(r.repay)?colored(r.buy-r.repay):'—',esc(r.timingText||labelTiming(r))]);}
 return table(['市场','统计日','融资余额','较上日','融券余额','较上日','融资买入','融资偿还','融资净买入','披露状态'],rows.map(cells).join(''));
}
function marginPanel(m,h){
 const rows=m.rows,main=rows.filter(r=>r.market!=='北交所');
 const consistent=main.length===2&&main[0].date===main[1].date;
 const summary='<div class="summary">'+metric('沪深融资余额（亿元）',fmt(consistent?sumRows(main,'financing',2):null),consistent?'统计日 '+esc(main[0].date):'两市统计日不同')+metric('沪深融券余额（亿元）',fmt(consistent?sumRows(main,'short',2):null),consistent?'统计日 '+esc(main[0].date):'两市统计日不同')+metric('北交所融资余额（亿元）',fmt(rows.find(r=>r.market==='北交所')?.financing),'统计日 '+esc(rows.find(r=>r.market==='北交所')?.date||'待披露'))+'</div>';
 let body=summary+marginTable(rows);
 if(m.retrospective?.length)body+=info('12/1 历史回查 · 披露时刻未核',marginTable(m.retrospective));
 body+=note('各项单位为亿元人民币。融资净买入按同日同一市场的买入额减偿还额计算。');
 const hist=h?.rows||[],last=consistent?main[0].date:'2026-11-30',eligible=hist.filter(r=>r.date<=last);
 const shLast=rows.find(r=>r.market==='沪市')?.date||'2026-11-30';
 const range=eligible.length?'<div class="split">'+panel('沪深融资余额',plot(eligible.map(r=>({date:r.date,value:r.financing})),{label:'融资余额',title:'沪深融资余额',unit:'亿元',height:152}),'亿元 · 至 '+esc(last))+
 panel('沪市融资净买入',plot(hist.filter(r=>r.date<=shLast).map(r=>({date:r.date,value:r.shNet})),{label:'净买入',title:'沪市融资净买入',unit:'亿元',bars:true,signedBars:true,height:152}),'买入减偿还 · 亿元')+'</div>':'';
 return panel('融资与融券',body,'沪深合计 · 北交所单列')+range;
}
function connectPanel(c){
 const north=c.rows.filter(r=>r.direction==='北向'),south=c.rows.filter(r=>r.direction==='南向');
 const sum='<div class="summary">'+metric('北向总成交（亿元人民币）',fmt(sumRows(north,'turnover',2)))+metric('南向净买入（亿港元）',colored(sumRows(south,'net',2)))+'</div>';
 const body=table(['通道','币种','总成交','买入','卖出','净买入','ETF 成交'],c.rows.map(r=>row([esc(r.market+' · '+r.direction),esc(r.currency),fmt(r.turnover),fmt(r.buy),fmt(r.sell),colored(r.net),fmt(r.etfTurnover)])).join(''));
 return panel('互联互通',sum+body+note('北向日表披露总成交和 ETF 成交。南向净买入按买入减卖出。各项金额均以亿为单位。 '+link('当日原表',c.rows[0]?.source)),esc(c.rows[0]?.date||''));
}
function eventTable(rows){return table(['公司 / 代码','类别','公告','披露日','执行或生效期间','数量（股）','金额（元）','口径'],rows.map(r=>row([esc(r.name||'—')+'<span class="code">'+esc(r.code)+'</span>',esc(r.type),'<div class="break">'+link(r.title,r.url)+'</div>',esc(r.date),esc(r.period||'—'),fmt(r.quantity,0),fmt(r.amount),'<div class="break">'+esc(r.basis||'')+'</div>'])).join(''));}
function fundsPage(){
 const f=data.flows;
 const eventRows=f.events.rows||[];
 let events=eventRows.length?eventTable(eventRows):empty('截至本视图时点，当前收录范围内没有具备可核发布时间的事项。');
 if(f.events.retrospective?.length)events+=info('披露时刻待核的历史公告（'+f.events.retrospective.length+'）',eventTable(f.events.retrospective));
 return marginPanel(f.margin,data.marginHistory)+connectPanel(f.connect)+panel('股份供给与回购',events+note(esc(f.events.note||'')),'已核公告样本');
}
function equityCategory(r){return ['宽基','行业主题','风格策略','主动股票','境内股票','股票其他','股票待核'].includes(r.category);}
function etfGroup(r){
 if(equityCategory(r))return '境内股票';
 const label=(r.assetGroup||'')+' '+(r.category||'');
 return ['跨市场股票','跨境','债券','商品','货币'].find(s=>label.includes(s))||'其他及待核';
}
const ETF_LABELS=['境内股票','跨市场股票','跨境','债券','商品','货币','其他及待核','全部'];
function etfRowsForCategory(){
 const all=data.etfs.rows||[];
 return all.filter(r=>state.etfCategory==='全部'||etfGroup(r)===state.etfCategory);
}
function etfDetail(r){
 if(!r)return '';
 const price=r.nav;
 const hist=r.history||((r.sharesDate==='2026-12-01'&&num(r.previousShares)&&num(r.shares))?[{date:'2026-11-30',shares:r.previousShares},{date:'2026-12-01',shares:r.shares}]:[]);
 const start=num(r.previousShares)?r.previousShares:null;
 return '<div class="detail" id="focus-detail"><div class="panel-head"><h3>'+esc(r.name)+' <span class="code">'+esc(r.code)+'</span></h3>'+closeDetail('etf')+'</div><div class="summary">'+metric('份额（亿份）',fmt(r.shares,4))+metric('较前日（亿份）',colored(r.deltaShares,'',4))+metric('单位净值（元）',fmt(price,4))+metric('估算净申赎（亿元）',colored(r.estimatedFlow,'',4))+'</div>'+
 (hist.length>1?plot(hist.filter(a=>num(a.shares)).map(a=>({date:a.date,value:a.shares})),{label:'份额',title:'份额历史',unit:'亿份',height:120}):'')+
 note((r.status?link(r.status+' · '+r.statusSince,r.statusSource)+'。':'')+(r.fullName?esc(r.fullName)+'。':'')+(r.index?'跟踪指数 '+esc(r.index)+'。':'')+(r.sharesDate==='2026-11-30'?'11 月 30 日已核份额 '+fmt(r.shares,4)+' 亿份。':'前日份额 '+fmt(start,4)+' 亿份，当日份额 '+fmt(r.shares,4)+' 亿份。')+(num(r.estimatedFlow)?'可比份额变动 '+signed(r.deltaShares,4)+' 亿份 × 同日单位净值 '+fmt(price,4)+' 元 = '+signed(r.estimatedFlow,4)+' 亿元。':'净申赎金额需要同日净值、可比份额与拆并核验。'))+
 note('份额日期 '+esc(r.sharesDate||'—')+'　净值日期 '+esc(r.navDate||'—')+'　'+esc(r.timeBasis||'')+'　'+[link('份额原件',r.sharesSource||r.source),link('申赎清单',r.navSource||r.pcfUrl)].filter(x=>x.startsWith('<a')).join(' · '))+'</div>';
}
function etfResults(){
 const term=state.etfQuery.trim().toLowerCase();const rows=sorted(etfRowsForCategory().filter(r=>(r.name+' '+(r.fullName||'')+' '+r.code+' '+(r.indexName||r.index||'')+' '+r.category).toLowerCase().includes(term)),state.etfSort,state.etfDescending);
 const tab=table(['产品 / 代码','市场','类别',sortHead('份额（亿份）','shares','etf'),sortHead('份额变动（亿份）','deltaShares','etf'),sortHead('单位净值（元）','nav','etf'),sortHead('估算净申赎（亿元）','estimatedFlow','etf')],rows.map(r=>row([pick(r.name,'etf',r.code,r.code),esc(r.exchange),esc(r.category),fmt(r.shares),colored(r.deltaShares,'',3),fmt(r.nav,4),colored(r.estimatedFlow)])).join(''),true);
 return '<div class="metadata">'+rows.length+' 只产品</div>'+tab+etfDetail(rows.find(r=>r.code===state.etfCode));
}
function etfPage(){
 const rows=etfRowsForCategory(),cats=new Map();for(const r of rows){const key=r.category||'分类待核';if(!cats.has(key))cats.set(key,[]);cats.get(key).push(r);}
 const groups=table(['类别','产品数','有份额变动','有估算金额','估算净申赎小计（亿元）'],[...cats].sort((a,b)=>b[1].length-a[1].length).map(([k,items])=>{const valid=items.filter(r=>num(r.estimatedFlow));return row([esc(k),items.length,items.filter(r=>num(r.deltaShares)).length,valid.length,valid.length?colored(sumRows(valid,'estimatedFlow')):'—']);}).join(''));
 const pickers='<div class="filters" aria-label="ETF 资产类别">'+ETF_LABELS.map(k=>'<button class="'+(state.etfCategory===k?'on':'')+'" data-act="etfCategory" data-key="'+k+'">'+k+'</button>').join('')+'</div>';
 const input='<div class="toolbar"><label for="etf-search">筛选产品</label><input id="etf-search" placeholder="代码、名称或跟踪指数" value="'+esc(state.etfQuery)+'"></div>';
 const samples=(data.etfs.timedExamples||[]).filter(r=>rows.some(i=>i.code===r.code));
 const timed=samples.length?info((state.view==='morning'?'07:55 已披露的份额变动':'盘后可核的前日份额')+'（'+samples.length+' 只）',table(['产品','统计日','份额变动（亿份）','证据时间','来源'],samples.map(r=>row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.date),colored(r.deltaShares,'',2),esc(r.evidenceTime?.slice(5,16).replace('T',' ')||'—'),link('原件',r.timeSource||r.source)])).join(''))):'';
 return panel('ETF 份额与估算净申赎',pickers+groups+timed+note('类别小计仅汇总取得同日净值、可比前日份额且未触发份额异常筛查的产品。无金额的产品保留份额字段。')+note('分类按交易所产品类别、产品名称和跟踪指数初筛，未确认者列入待核分类。 '+esc(data.etfs.viewNote||''))+(data.etfs.corporateActions?info('新上市与份额大幅变动',esc(data.etfs.corporateActions.note)+' '+groupSources(data.etfs.corporateActions.sources)):''),(state.view==='morning'?'本期历史回查':'盘后可核')+' · '+rows.length+' 只')+
 panel('单只 ETF',input+'<div id="etf-results">'+etfResults()+'</div>','点击产品查看估算输入');
}
content.addEventListener('input',e=>{if(e.target.id==='etf-search'){state.etfQuery=e.target.value;state.etfCode=null;document.getElementById('etf-results').innerHTML=etfResults();}});
function industryPage(){
 const d=data.sectors,rows=d.rows.filter(r=>r.level===1);
 const top=sorted(rows,'change')[0],last=sorted(rows,'change',false)[0],active=sorted(rows,'share')[0];
 const selected=rows.find(r=>r.code===state.industryCode);
 let detail='';
 if(selected){
  const subs=d.rows.filter(r=>r.level===2&&String(r.parent)===selected.code);
  detail='<div class="detail" id="focus-detail"><div class="panel-head"><h3>'+esc(selected.name)+' · 二级行业与走势</h3>'+closeDetail('sector')+'</div>'+plot(selected.history.map(r=>({date:r.date,value:r.close})),{label:'行业收盘',title:selected.name+'收盘点位',unit:'点',height:142})+(subs.length?table(['二级行业','涨跌幅','近 5 日','成交额占比'],sorted(subs,'change').map(r=>row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',colored(r.change,'%'),colored(r.change5,'%'),fmt(r.share)+'%'])).join('')):empty('该行业尚无已核对的二级映射。'))+'</div>';
 }
 const summary='<div class="summary">'+metric('领涨 · '+top.name,colored(top.change,'%'))+metric('领跌 · '+last.name,colored(last.change,'%'))+metric('成交占比最高 · '+active.name,fmt(active.share)+'%')+'</div>';
 const tab=table(['申万一级',sortHead('当日涨跌','change','sector'),sortHead('近 5 日涨跌','change5','sector'),sortHead('较中证全指（百分点）','relative5','sector'),sortHead('成交额占比','share','sector'),sortHead('换手率','turnoverRate','sector')],sorted(rows,state.industrySort,state.industryDescending).map(r=>row([pick(r.name,'sector',r.code,r.code),colored(r.change,'%'),colored(r.change5,'%'),colored(r.relative5),fmt(r.share)+'%',fmt(r.turnoverRate)+'%'])).join(''),true);
 return panel('申万行业强弱',summary+tab+detail+note(esc(d.note)),rows.length+' 个一级行业 · 12 月 1 日收盘');
}

