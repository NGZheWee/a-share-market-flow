'use strict';

function sumRows(rows,key,expected=rows.length){return rows.length===expected&&rows.every(r=>num(r[key]))?rows.reduce((a,r)=>a+r[key],0):null;}
function marginTable(rows){
 function cells(r){return row([link(r.market,r.rawSource||r.source),esc(r.date),fmt(r.financing),colored(r.financingChange),fmt(r.short),colored(r.shortChange),fmt(r.buy),fmt(r.repay),num(r.buy)&&num(r.repay)?colored(r.buy-r.repay):'—',esc(r.timingText||labelTiming(r))]);}
 return table(['市场','统计日','融资余额','较上日','融券余额','较上日','融资买入','融资偿还','融资净买入','披露状态'],rows.map(cells).join(''));
}
function marginPanel(m,h){
 const rows=m.rows,main=rows.filter(r=>r.market!=='北交所');
 const consistent=main.length===2&&main[0].date===main[1].date;
 const summary='<div class="summary">'+metric('沪深融资余额（亿元）',fmt(consistent?sumRows(main,'financing',2):null),consistent?'统计日 '+esc(main[0].date):'两市统计日不同')+metric('沪深融券余额（亿元）',fmt(consistent?sumRows(main,'short',2):null),consistent?'统计日 '+esc(main[0].date):'两市统计日不同')+metric('北交所融资余额（亿元）',fmt(rows.find(r=>r.market==='北交所')?.financing),'统计日 '+esc(rows.find(r=>r.market==='北交所')?.date||'待披露'))+'</div>';
 let body=summary+marginTable(rows);
 if(m.retrospective?.length){
  const point=h?.retrospective?.[0];
  const combined=point?note('12 月 1 日沪深融资余额 '+fmt(point.financing)+' 亿元，融券余额 '+fmt(point.short)+' 亿元。'):'';
  body+=info('12/1 沪深历史回查 · 原表首发时刻未核',combined+marginTable(m.retrospective));
 }
 const rules=note('沪深交易所于下一交易日开市前披露。12 月 1 日余额的首发分钟待核。')+
  note(main.filter(r=>r.publicationRule).map(r=>link(r.market+'披露规则',r.publicationRule)).join(' · '));
 const hist=h?.rows||[],last=consistent?main[0].date:'2026-11-30',eligible=hist.filter(r=>r.date<=last);
 const shLast=rows.find(r=>r.market==='沪市')?.date||'2026-11-30';
 const range=eligible.length?'<div class="split">'+panel('沪深融资余额',plot(eligible.map(r=>({date:r.date,value:r.financing})),{label:'融资余额',title:'沪深融资余额',unit:'亿元',height:152}),'亿元 · 至 '+esc(last))+
 panel('沪市融资净买入',plot(hist.filter(r=>r.date<=shLast).map(r=>({date:r.date,value:r.shNet})),{label:'净买入',title:'沪市融资净买入',unit:'亿元',bars:true,signedBars:true,height:152}),'亿元 · 至 '+esc(shLast),'',note('当日融资买入额减融资偿还额。'))+'</div>':'';
 return panel('融资融券',body,'亿元人民币','',rules)+range;
}
function connectPanel(c){
 const north=c.rows.filter(r=>r.direction==='北向'),south=c.rows.filter(r=>r.direction==='南向');
 const sum='<div class="summary">'+metric('北向总成交（亿元人民币）',fmt(sumRows(north,'turnover',2)))+metric('南向净买入（亿港元）',colored(sumRows(south,'net',2)))+'</div>';
 const body=table(['通道','币种','总成交','买入','卖出','净买入','ETF 成交'],c.rows.map(r=>row([esc(r.market+' · '+r.direction),esc(r.currency),fmt(r.turnover),fmt(r.buy),fmt(r.sell),colored(r.net),fmt(r.etfTurnover)])).join(''));
 const help=note('北向只披露总成交和 ETF 成交。南向净买入为买入额减卖出额。')+note(link('港交所当日原表',c.rows[0]?.source));
 return panel('互联互通',sum+body,'金额以亿计 · 北向净额未披露 · '+esc(shortTime(c.rows[0]?.evidenceTime))+' 可见','',help);
}
function eventTable(rows){
 return table(['公司 / 代码','类别','公告','公告列示日期','原件版本时间（北京时间）','执行或生效期间','数量（股）','金额（元）','口径'],rows.map(r=>row([
  esc(r.name||'—')+'<span class="code">'+esc(r.code)+'</span>',esc(r.type),'<div class="break">'+link(r.title,r.url)+'</div>',
  esc(r.date),esc(shortTime(r.evidenceTime)||'时刻待核'),esc(r.period||'—'),fmt(r.quantity,0),fmt(r.amount),'<div class="break">'+esc(r.basis||'')+'</div>'
 ])).join(''));
}
function fundsPage(){
 const f=data.flows;
 const eventRows=f.events.rows||[];
 let events=eventRows.length?eventTable(eventRows):empty('截至本视图时点，当前收录范围内没有具备可核发布时间的事项。');
 if(f.events.retrospective?.length)events+=info('披露时刻待核的历史公告（'+f.events.retrospective.length+'）',eventTable(f.events.retrospective));
 return sectionBlock('leverage',marginPanel(f.margin,data.marginHistory))+sectionBlock('connect',connectPanel(f.connect))+
  sectionBlock('supply',panel('股份供给与回购',events,eventRows.length+' 项 · 原件首发时刻待核','',
   note('表内按巨潮资讯 PDF 的版本时间归入观察窗口。公告列示日、文件版本时间和实施期间分别列示。')));
}
function equityCategory(r){return ['宽基','行业主题','风格策略','主动股票','境内股票','股票其他','股票待核'].includes(r.category);}
function etfGroup(r){
 if(equityCategory(r))return '境内股票';
 const label=(r.assetGroup||'')+' '+(r.category||'');
 return ['跨市场股票','跨境','债券','商品','货币'].find(s=>label.includes(s))||'其他及待核';
}
const ETF_LABELS=['境内股票','跨市场股票','跨境','债券','商品','货币','其他及待核','全部'];
const ETF_PAGE_SIZE=40;

function etfReview(){
 return state.view==='morning' && state.etfMode==='review';
}
function etfRowsForCategory(){
 return data.etfs.rows.filter(r=>state.etfCategory==='全部'||etfGroup(r)===state.etfCategory);
}
function etfValues(raw){
 return etfReview() && raw.review ? {...raw,...raw.review}:raw;
}
function shortTime(value){
 return value?String(value).slice(5,16).replace('T',' '):'';
}
function etfDetail(raw){
 if(!raw)return '';
 const r=etfValues(raw),review=etfReview();
 const current=r.sharesDate==='2026-12-01'?r.shares:null;
 const shareCells=[
  row(['11 月 30 日',fmt(r.previousShares,6),review?'交易所日表':(r.previousEvidenceTime?'归档于 '+shortTime(r.previousEvidenceTime):'时点待核')]),
  row(['12 月 1 日',fmt(current,6),review?'首发时刻待核':(num(current)?'已披露':'截止前未核实')])
 ];
 let why=r.estimateExclusion;
 if(!why&& !num(r.estimatedFlow)){
  why=review?(r.navVisibility?.[state.view]==='pending'?'匹配到的净值版本晚于本视图截止时间。':'尚缺同日净值或可比份额。'):'本时点缺少可同时核实的精确份额变化与同日净值。';
 }
 const reference=[link('交易所份额',r.source)];
 if(num(r.nav)&&r.navSource)reference.push(link('交易所申赎清单',r.navSource));
 if(r.classificationSource)reference.push(link('基金分类原件',r.classificationSource));
 if(!review&&r.previousSource)reference.push(link('前日份额归档',r.previousSource));
 const afterCutoff=r.exchange==='沪'&&r.navVisibility?.[state.view]==='pending'&&r.navSource;
 const navState=num(r.nav)?('估值日 12/1'+(r.evidenceTime?' · '+shortTime(r.evidenceTime)+' 可见':' · 首发时刻待核')):(afterCutoff?'上交所 12/2 08:30 更新':'截止前缺净值');
 if(afterCutoff)reference.push(link('上交所官网发布时间',data.etfs.sseNavPublication?.source));
 const identity=[r.fullName&&r.fullName!==r.name?esc(r.fullName):'',r.index?.trim()?'跟踪指数 '+esc(r.index):''].filter(Boolean).join(' · ');
 const sources=(identity?note(identity):'')+note(reference.join(' · '));
 const estimateHelp=num(r.estimatedFlow)?note(signed(r.deltaShares,6)+' 亿份 × '+fmt(r.nav,4)+' 元/份 = '+signed(r.estimatedFlow,4)+' 亿元。'):note(esc(why));
 const shortGap=!num(r.estimatedFlow)?((r.category==='货币'?'货币基金收益结转待核':'')||
  (r.estimateExclusion?'份额可比性待核':(!num(r.deltaShares)?'缺可比份额':'缺同日净值'))):'';
 return '<div class="detail" id="focus-detail"><div class="panel-head"><h3>'+esc(r.name)+' <span class="code">'+esc(r.code)+'</span>'+
  infoTip('查看'+r.name+'的基金资料与数据原件',sources)+'</h3>'+closeDetail('etf')+'</div>'+
 note((review?'历史回查':'截至 '+VIEWS[state.view])+' · '+esc(r.category))+
 table(['统计日','期末份额（亿份）','来源时点'],shareCells.join(''))+
 '<div class="summary">'+metric('12/1 份额变动（亿份）',colored(r.deltaShares,'',review?6:2))+metric('单位净值（元）',fmt(r.nav,4),navState)+
 metric('本站估算净申赎（亿元）',colored(r.estimatedFlow,'',4),(r.status?link(r.status+' · '+r.statusSince,r.statusSource):esc(shortGap))+
  infoTip('查看'+r.name+'的净申赎估算依据',estimateHelp))+'</div></div>';
}
function etfResults(){
 const term=(state.etfQuery||'').trim().toLowerCase();
 const pool=term?data.etfs.rows:etfRowsForCategory().filter(r=>!state.etfSubgroup||r.category===state.etfSubgroup);
 const filtered=pool.filter(r=>(r.name+' '+(r.fullName||'')+' '+r.code+' '+(r.index||'')+' '+r.category).toLowerCase().includes(term)).map(etfValues);
 // Break missing-value ties with the most informative products for this edition.
 const ranked=sorted(sorted(sorted(filtered,'nav'),'shares'),'deltaShares');
 const items=sorted(ranked,state.etfSort,state.etfDescending);
 const pages=Math.ceil(items.length/ETF_PAGE_SIZE);
 const page=Math.max(1,Math.min(Number(state.etfPage)||1,pages));
 const chunk=items.slice((page-1)*ETF_PAGE_SIZE,page*ETF_PAGE_SIZE);
 const scope=term?'全库搜索':(state.etfSubgroup||state.etfCategory);
 const pagesUI='<div class="toolbar"><span class="metadata">'+esc(scope)+' · '+items.length+' 只'+(pages>1?' · 第 '+page+' / '+pages+' 页':'')+'</span>'+
 (page>1?pick('上一页','etfPage',page-1):'')+(page<pages?pick('下一页','etfPage',page+1):'')+'</div>';
 const tab=chunk.length?table(['产品 / 代码','类别',sortHead('期末份额（亿份）','shares','etf'),sortHead('12/1 变动（亿份）','deltaShares','etf'),sortHead('12/1 净值（元）','nav','etf'),sortHead('估算净申赎（亿元）','estimatedFlow','etf')],chunk.map(r=>row([
  pick(r.name,'etf',r.code,r.code),esc(r.category),fmt(r.shares,4)+(num(r.shares)?'<span class="code">'+esc(r.sharesDate)+'</span>':''),colored(r.deltaShares,'',etfReview()?4:2),fmt(r.nav,4),colored(r.estimatedFlow,'',4)
 ])).join(''),true):empty('没有匹配的 ETF。');
 const detail=etfDetail(data.etfs.rows.find(r=>r.code===state.etfCode));
 return pagesUI+detail+tab;
}
function etfPage(){
 const rows=etfRowsForCategory().map(etfValues),review=etfReview(),cats=new Map();
 for(const r of rows){if(!cats.has(r.category))cats.set(r.category,[]);cats.get(r.category).push(r);}
 const grouped=[...cats].sort((a,b)=>b[1].length-a[1].length);
 const groups=table(['类别 / 查看产品','产品数','有当日份额变动','有当日净值','可估算产品','样本小计（亿元）'],grouped.map(([name,items])=>{
  const valid=items.filter(r=>num(r.estimatedFlow));
  return row([pick(name,'etfSubgroup',name),items.length,items.filter(r=>num(r.deltaShares)).length,items.filter(r=>num(r.nav)).length,valid.length,valid.length?colored(sumRows(valid,'estimatedFlow')):'—']);
 }).join(''));
 const pickers='<div class="filters" aria-label="ETF 资产类别">'+ETF_LABELS.map(k=>'<button aria-pressed="'+(state.etfCategory===k)+'" class="'+(state.etfCategory===k?'on':'')+'" data-act="etfCategory" data-key="'+k+'">'+k+'</button>').join('')+'</div>';
 const modes=state.view==='morning'?'<div class="filters" aria-label="披露时点">'+[['asof','截至 08:15'],['review','历史回查']].map(([value,title])=>'<button aria-pressed="'+((review?'review':'asof')===value)+'" class="'+((review?'review':'asof')===value?'on':'')+'" data-act="etfMode" data-key="'+value+'">'+title+'</button>').join('')+'</div>':'';
 const originalNavs=data.etfs.rows.filter(r=>num(r.nav)&&r.evidenceTime&&r.navSource);
 const representativeCodes=['159915','159995','159980','159001'];
 const examples=representativeCodes.map(code=>originalNavs.find(r=>r.code===code)).filter(Boolean);
 const disclosures=state.view==='morning'&&!review&&examples.length?panel('已披露净值',table(['基金 / 代码','12/1 单位净值（元）','文件可见时点','管理人原件'],examples.map(r=>row([pick(r.name,'etf',r.code,r.code),fmt(r.nav,4),esc(shortTime(r.evidenceTime)),link('深交所申赎清单',r.navSource)])).join('')),originalNavs.length+' 只已核，以下为样本'): '';
 const help=note('可比的两日期末份额之差乘以同日单位净值，按可估算产品计算类别小计。')+
  note(review?'历史回查采用 12 月 1 日交易所日表。份额首发时刻待核，上交所官网清单次日 08:30 发布。':
   '当期仅计入截止前同时可核的份额变化和净值。');
 const scope=data.etfs.inventoryScope||{};
 const money=state.etfCategory==='货币';
 const scopeHelp=money?note('沪市交易型货币基金单独披露。 '+link('上交所货币基金专表',scope.excludedSource)):'';
 const input='<div class="toolbar"><label for="etf-search">全库搜索</label><input id="etf-search" placeholder="代码、名称或跟踪指数" value="'+esc(state.etfQuery)+'">'+(state.etfSubgroup?pick('清除「'+state.etfSubgroup+'」筛选','etfSubgroup',''):'')+'</div>';
 const coverage=rows.length+' 只 · '+rows.filter(r=>num(r.estimatedFlow)).length+' 只可估'+(review?' · 首发时刻待核':'')+(money?' · 仅深市':'');
 const rankGroups=grouped.map(([category,items])=>{
  const valid=items.filter(r=>num(r.estimatedFlow));
  return {category,flow:valid.length?sumRows(valid,'estimatedFlow'):null};
 });
 const overview=panel('ETF 份额与估算净申赎',modes+pickers+etfRanking(rankGroups)+groups,coverage,'',help+scopeHelp);
 return sectionBlock('subscriptions',overview)+(disclosures?sectionBlock('published',disclosures):'')+
  nationalSection(data.national)+
  sectionBlock('products',panel('单只 ETF',input+'<div id="etf-results">'+etfResults()+'</div>','','etf-products'));
}
content.addEventListener('input',e=>{
 if(e.target.id==='etf-search'){
  state.etfQuery=e.target.value;state.etfCode=null;state.etfPage=1;
  document.getElementById('etf-results').innerHTML=etfResults();
 }
});
function industryPage(){
 const d=data.sectors,rows=d.rows.filter(r=>r.level===1),children=d.rows.filter(r=>r.level===2);
 const top=sorted(rows,'change')[0];
 const chosen=rows.find(r=>r.code===state.industryCode);
 const selected=chosen||top;
 const base=d.benchmark.history,first=base.at(-6),end=base.at(-1);
 const benchmark=(end.close/first.close-1)*100;
 let detail='';
 if(selected){
  const subs=sorted(children.filter(r=>String(r.parent)===selected.code),'change');
  const missing=(d.withoutQuote||[]).filter(r=>r.parentCode===selected.code);
  const withinHelp=infoTip('二级行业占上级行业成交的算法',note('用二级行业的申万市场成交占比除以上级行业的相同指标。两个原值均保留两位小数。'));
  const tab=table(['二级行业 / 逐日点位','当日涨跌','近 5 日','较中证全指（百分点）','占申万市场成交','占上级行业成交（约）'+withinHelp,'换手率'],subs.map(r=>{
   const history=r.history||[];
   const series=table(['统计日','收盘（点）'],history.slice().reverse().map(p=>row([esc(p.date),fmt(p.close)])).join(''),true);
   const name='<details name="secondary-history"><summary>'+esc(r.name)+' <span class="code">'+esc(r.code)+'</span></summary>'+series+'</details>';
   const within=num(selected.share)&&selected.share>0?fmt(r.share/selected.share*100,1)+'%':'—';
   return row([name,colored(r.change,'%'),colored(r.change5,'%'),colored(r.relative5),fmt(r.share)+'%',within,fmt(r.turnoverRate)+'%']);
  }).join(''));
  detail='<div class="detail" id="focus-detail"><div class="panel-head"><h3>'+esc(selected.name)+' · '+subs.length+' 个二级行业有行情</h3>'+(chosen?closeDetail('sector'):'')+'</div>'+
   plot(selected.history.map(r=>({date:r.date,value:r.close})),{label:'行业收盘',title:selected.name+'收盘点位',unit:'点',height:142})+
   (subs.length?tab:empty('发行人本期日表没有该行业的二级记录。'))+
   (missing.length?note('分类字典另列 '+missing.map(r=>esc(r.name)+'（分类码 '+esc(r.classificationCode||r.code)+'）').join('、')+'，本期日表无行情。'):'')+'</div>';
 }
 const summary=industryRanking(rows,true);
 const tab=table(['申万一级',sortHead('当日涨跌','change','sector'),sortHead('近 5 日涨跌','change5','sector'),sortHead('较中证全指（百分点）','relative5','sector'),sortHead('占申万市场成交','share','sector'),sortHead('换手率','turnoverRate','sector')],sorted(rows,state.industrySort,state.industryDescending).map(r=>row([pick(r.name,'sector',r.code,r.code),colored(r.change,'%'),colored(r.change5,'%'),colored(r.relative5),fmt(r.share)+'%',fmt(r.turnoverRate)+'%'])).join(''),true);
 const context=note(esc(first.date)+' 至 '+esc(end.date)+' · 中证全指 '+colored(benchmark,'%'));
 const provenance=note('近 5 日相对表现为行业涨跌幅减中证全指涨跌幅。')+
  note('成交占比以申万 A 指为 100%。'+rows.length+' 个一级行业合计 '+fmt(rows.reduce((s,r)=>s+r.share,0))+
   '%，'+children.length+' 个有行情的二级行业合计 '+fmt(children.reduce((s,r)=>s+r.share,0))+'%。')+
  note(link('申万市场表征日表',d.shareBasis?.source)+' · '+link('申万行业日表',d.sources[0])+' · '+link('中证全指',d.benchmark.source));
 return sectionBlock('industries',panel('申万行业强弱',summary+context+tab,'首发时刻待核','',provenance))+
  sectionBlock('subindustries',panel('行业内部分化',industryRanking(chosen?children.filter(r=>String(r.parent)===chosen.code):children,false)+detail,chosen?chosen.name:'全部二级行业'));
}
