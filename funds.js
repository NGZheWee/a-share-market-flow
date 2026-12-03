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
 body+=note('单位为亿元人民币。沪深交易所规定次一交易日开市前披露，12 月 1 日余额的具体公布分钟待核。走势图使用两市均可核的统计日。'+main.filter(r=>r.publicationRule).map(r=>link(r.market+'披露规则',r.publicationRule)).join(' · '));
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
 return panel('互联互通',sum+body+note('北向日表披露总成交和 ETF 成交，买卖分项与净额留空。南向净买入按买入减卖出。各项金额均以亿为单位。 '+link('港交所当日原表',c.rows[0]?.source)),esc(c.rows[0]?.date||'')+' · '+shortTime(c.rows[0]?.evidenceTime)+' 已可见');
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
  sectionBlock('supply',panel('股份供给与回购',events+note('本期按巨潮资讯 PDF 的服务器修改时间重建两个观察窗口，列表单列公告落款与股份实际执行或预计流通期间。原件未给出网页首次发布时间。'),'按文件版本回查 · '+eventRows.length+' 项'));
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
  row(['11 月 30 日',fmt(r.previousShares,6),review?'相邻交易日期末份额':(r.previousEvidenceTime?'归档于 '+shortTime(r.previousEvidenceTime):'缺少时点证据')]),
  row(['12 月 1 日',fmt(current,6),review?'交易所期末份额，首发分钟待核':(num(current)?'已披露':'截止时点缺少期末份额证据')])
 ];
 const changeBasis=review?'由两日期末份额相减':(num(r.deltaShares)?'两日期末份额均有可核时点':'截止时点缺少变化值');
 let why=r.estimateExclusion;
 if(!why&& !num(r.estimatedFlow)){
  why=review?(r.navVisibility?.[state.view]==='pending'?'匹配到的净值版本晚于本视图截止时间。':'尚缺同日净值或可比份额。'):'本时点缺少可同时核实的精确份额变化与同日净值。';
 }
 const reference=[link('交易所份额',r.source)];
 if(num(r.nav)&&r.navSource)reference.push(link('交易所申赎清单',r.navSource));
 if(r.classificationSource)reference.push(link('基金分类原件',r.classificationSource));
 if(!review&&r.previousSource)reference.push(link('前日份额归档',r.previousSource));
 const afterCutoff=r.exchange==='沪'&&r.navVisibility?.[state.view]==='pending'&&r.navSource;
 const navState=num(r.nav)?('估值日 12/1'+(r.evidenceTime?' · '+shortTime(r.evidenceTime)+' 已可见':' · 首发时刻待核')):(afterCutoff?'上交所官网 12/2 08:30 更新':'截止时点缺少可用净值');
 if(afterCutoff)reference.push(link('上交所官网发布时间',data.etfs.sseNavPublication?.source));
 return '<div class="detail" id="focus-detail"><div class="panel-head"><h3>'+esc(r.name)+' <span class="code">'+esc(r.code)+'</span></h3>'+closeDetail('etf')+'</div>'+
 note((review?'历史回查':'截至 '+VIEWS[state.view])+' · '+esc(r.category)+(r.fullName&&r.fullName!==r.name?' · '+esc(r.fullName):'')+(r.index?.trim()?' · 跟踪指数 '+esc(r.index):''))+
 table(['统计日','期末份额（亿份）','来源时点'],shareCells.join(''))+
 '<div class="summary">'+metric('12/1 份额变动（亿份）',colored(r.deltaShares,'',review?6:2),changeBasis)+metric('单位净值（元）',fmt(r.nav,4),navState)+metric('本站估算净申赎（亿元）',colored(r.estimatedFlow,'',4))+'</div>'+
 (num(r.estimatedFlow)?note(signed(r.deltaShares,6)+' 亿份 × '+fmt(r.nav,4)+' 元/份 = '+signed(r.estimatedFlow,4)+' 亿元。'):note(esc(why)))+
 (r.status?note(link(r.status+' · '+r.statusSince,r.statusSource)):'')+note(reference.join(' · '))+'</div>';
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
 const disclosures=state.view==='morning'&&!review&&examples.length?panel('次晨可核的单位净值',table(['基金 / 代码','12/1 单位净值（元）','文件可见时点','管理人原件'],examples.map(r=>row([pick(r.name,'etf',r.code,r.code),fmt(r.nav,4),esc(shortTime(r.evidenceTime)),link('深交所申赎清单',r.navSource)])).join(''))+note('交易所申赎清单同时给出前一交易日日期和单位净值。下表产品库列出全部已核净值，份额变动另按份额原表核验。'),originalNavs.length+' 只净值可核 · 列示 '+examples.length+' 只'): '';
 const help=review?'按期后核对的 12 月 1 日份额与同日净值估算。小计仅含可估算样本，份额首发时间待核。上交所官网清单 08:30 发布，其净值在本视图留空。':
 '本视图只汇总截止前有时间证据的字段。单只估算需要精确的可比份额变动与同日净值。两者未齐时，小计留空。';
 const scope=data.etfs.inventoryScope||{};
 const moneyNote='货币分类覆盖本期深市份额表中的 3 只。沪市交易型货币基金另有'+link('上交所专表',scope.excludedSource)+'。';
 const sourceNote='产品范围为沪深交易所两张期末份额表中的 '+data.etfs.products.toLocaleString('en-US')+' 条记录。类别依据交易所产品类别、基金名称和跟踪指数，未确认者列待核。货币基金、缺前值或待核折算的产品保留份额，金额不计入小计。';
 const input='<div class="toolbar"><label for="etf-search">全库搜索</label><input id="etf-search" placeholder="代码、名称或跟踪指数" value="'+esc(state.etfQuery)+'">'+(state.etfSubgroup?pick('清除「'+state.etfSubgroup+'」筛选','etfSubgroup',''):'')+'</div>';
 const overview=panel('ETF 份额与估算净申赎',modes+pickers+groups+note(help)+(state.etfCategory==='货币'?note(moneyNote):'')+info('覆盖与估算口径',esc(sourceNote)+' '+moneyNote+(data.etfs.corporateActions?' '+esc(data.etfs.corporateActions.note):'')),(review?'历史回查':'截至 '+VIEWS[state.view])+' · '+rows.length+' 只');
 return sectionBlock('subscriptions',overview)+(disclosures?sectionBlock('published',disclosures):'')+
  nationalSection(data.national)+
  sectionBlock('products',panel('单只 ETF',input+'<div id="etf-results">'+etfResults()+'</div>','每页 '+ETF_PAGE_SIZE+' 只','etf-products'));
}
content.addEventListener('input',e=>{
 if(e.target.id==='etf-search'){
  state.etfQuery=e.target.value;state.etfCode=null;state.etfPage=1;
  document.getElementById('etf-results').innerHTML=etfResults();
 }
});
function industryPage(){
 const d=data.sectors,rows=d.rows.filter(r=>r.level===1),children=d.rows.filter(r=>r.level===2);
 const top=sorted(rows,'change')[0],last=sorted(rows,'change',false)[0],active=sorted(rows,'share')[0];
 const chosen=rows.find(r=>r.code===state.industryCode);
 const selected=chosen||top;
 const base=d.benchmark.history,first=base.at(-6),end=base.at(-1);
 const benchmark=(end.close/first.close-1)*100;
 let detail='';
 if(selected){
  const subs=sorted(children.filter(r=>String(r.parent)===selected.code),'change');
  const missing=(d.withoutQuote||[]).filter(r=>r.parentCode===selected.code);
  const tab=table(['二级行业 / 逐日点位','当日涨跌','近 5 日','较中证全指（百分点）','占申万市场成交','占上级行业成交（约）','换手率'],subs.map(r=>{
   const history=r.history||[];
   const series=table(['统计日','收盘（点）'],history.slice().reverse().map(p=>row([esc(p.date),fmt(p.close)])).join(''),true);
   const name='<details name="secondary-history"><summary>'+esc(r.name)+' <span class="code">'+esc(r.code)+'</span></summary>'+series+'</details>';
   const within=num(selected.share)&&selected.share>0?fmt(r.share/selected.share*100,1)+'%':'—';
   return row([name,colored(r.change,'%'),colored(r.change5,'%'),colored(r.relative5),fmt(r.share)+'%',within,fmt(r.turnoverRate)+'%']);
  }).join(''));
  detail='<div class="detail" id="focus-detail"><div class="panel-head"><h3>'+esc(selected.name)+' · 二级行业与走势</h3>'+(chosen?closeDetail('sector'):'')+'</div>'+
   plot(selected.history.map(r=>({date:r.date,value:r.close})),{label:'行业收盘',title:selected.name+'收盘点位',unit:'点',height:142})+
   note('下属 '+subs.length+' 个有行情的二级行业。上级行业内的占比用两个市场占比相除，原表保留两位小数。点击名称可查逐日收盘点位。')+
   (subs.length?tab:empty('发行人本期日表没有该行业的二级记录。'))+
   (missing.length?note('分类字典另列 '+missing.map(r=>esc(r.name)+'（分类码 '+esc(r.classificationCode||r.code)+'）').join('、')+'，本期日表无行情。'):'')+'</div>';
 }
 const summary='<div class="summary">'+metric('领涨 · '+top.name,colored(top.change,'%'))+metric('领跌 · '+last.name,colored(last.change,'%'))+metric('占申万市场成交最高 · '+active.name,fmt(active.share)+'%')+'</div>';
 const tab=table(['申万一级',sortHead('当日涨跌','change','sector'),sortHead('近 5 日涨跌','change5','sector'),sortHead('较中证全指（百分点）','relative5','sector'),sortHead('占申万市场成交','share','sector'),sortHead('换手率','turnoverRate','sector')],sorted(rows,state.industrySort,state.industryDescending).map(r=>row([pick(r.name,'sector',r.code,r.code),colored(r.change,'%'),colored(r.change5,'%'),colored(r.relative5),fmt(r.share)+'%',fmt(r.turnoverRate)+'%'])).join(''),true);
 const context=note('比较区间 '+esc(first.date)+' 至 '+esc(end.date)+'（5 个交易日）。中证全指 '+colored(benchmark,'%')+'，行业相对表现取两者涨跌幅之差。');
 const provenance=note('申万日表中申万 A 指的成交额占比为 100%。'+rows.length+' 个一级、'+children.length+' 个二级行业各自汇总为 '+fmt(rows.reduce((s,r)=>s+r.share,0))+'%。展示 12 月 1 日收盘数据，历史原表缺少首次发布时间。 '+link('申万市场表征日表',d.shareBasis?.source)+' · '+link('申万行业日表',d.sources[0])+' · '+link('中证全指',d.benchmark.source));
 return sectionBlock('industries',panel('申万行业强弱',summary+context+tab+provenance,rows.length+' 个一级行业 · 收盘数据回查'))+
  sectionBlock('subindustries',panel('行业内部对照',detail,chosen?'已选 '+esc(selected.name):'默认展示当日领涨行业'));
}
