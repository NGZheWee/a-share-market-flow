'use strict';

function marketSource(m,id,label){
 const source=m.sources.find(s=>s.id===id);
 return source?link(label||source.name,source.url):'';
}

function indexDetail(item){
 if(!item)return '';
 const hist=(item.history||[]).filter(r=>num(r.close));
 const source=item.url||item.sourceUrl||(item.source==='国证'?'https://www.cnindex.com.cn/module/index-detail.html?act_menu=1&indexCode='+item.code:'https://www.csindex.com.cn/#/indices/family/detail?indexCode='+item.code);
 const details=hist.length>1?plot(hist.map(r=>({date:r.date,value:r.close})),{title:item.name+'收盘走势',label:'收盘',unit:'点',height:140}):note('本期仅列单日收盘。'+link('在原站查看历史走势',source));
 return '<div id="focus-detail" class="detail"><div class="panel-head"><h3>'+esc(item.name)+' <span class="code">'+esc(item.code)+'</span></h3>'+closeDetail('clearIndex')+'</div><div class="summary">'+metric('收盘（点）',fmt(item.close))+metric('当日涨跌',colored(item.changePct,'%'))+metric('指数源成交额（亿元）',fmt(item.amountYi))+'</div>'+details+note(esc(item.amountScope||'')+'　'+link('原始指数资料',source))+'</div>';
}
function pairPanels(m){
 const pairs=['上海','深圳','创业板','科创板'];const selected=m.indices.find(i=>i.code===state.selectedIndex);
 let body='<div class="market-grid">'+pairs.map(pair=>{
 const main=m.indices.find(i=>i.pair===pair&&i.group==='主要指数'),other=m.indices.find(i=>i.pair===pair&&i.group==='代表指数');
 return '<div class="pair"><div class="pair-top">'+pick(main.name,'index',main.code)+'<span class="code">'+esc(main.code)+'</span></div><div class="pct">'+colored(main.changePct,'%')+'</div><small>收盘 '+fmt(main.close)+' 点<br>指数成交 '+fmt(main.amountYi)+' 亿</small><div class="compare">'+pick(other.name,'index',other.code)+colored(other.changePct,'%')+'</div><small>收盘 '+fmt(other.close)+' 点<br>指数成交 '+fmt(other.amountYi)+' 亿</small></div>';
 }).join('')+'</div>';
 if(selected&&pairs.includes(selected.pair))body+=indexDetail(selected);
 body+=info('指数与市场成交口径',table(['指数','收盘（点）','指数源成交额（亿元）','统计范围'],m.indices.filter(i=>pairs.includes(i.pair)).map(i=>row([esc(i.name),fmt(i.close),fmt(i.amountYi),esc(i.amountScope)])).join(''))+
 (m.marketAmounts?.length?table(['市场 / 板块','成交额（亿元）','出处'],m.marketAmounts.map(r=>row([esc((r.exchange?r.exchange+' · ':'')+(r.name||r.category||r.scope)),(r.approximate?'约 '+fmt(r.amountYi,0):fmt(r.amountYi)),link(r.source,r.link)])).join('')):'')+note('交易所的“股票”包含下属板块。创业板指行情日线只反映指数样本，创业板全部 A 股成交见深交所分类。'));
 return panel('同市场指数对照',body,'12 月 1 日收盘');
}
function ladder(m){
 const tiers=m.indices.filter(r=>r.group==='市值梯队');const max=Math.max(...tiers.map(r=>Math.abs(r.changePct)),1);
 const lines=tiers.map(i=>{const len=Math.abs(i.changePct)/max*48;
 return row([pick(i.name,'index',i.code)+'<span class="code">'+esc(i.pair)+'</span>','<div class="bar-track"><i style="'+(i.changePct<0?'right:50%;background:var(--green)':'left:50%;background:var(--red)')+';width:'+len+'%"></i></div>',colored(i.changePct,'%'),fmt(i.close),fmt(i.amountYi)]);
 }).join('');
 return panel('市值梯队',table(['指数','当日相对幅度','涨跌幅','收盘（点）','成交（亿元）'],lines)+note('北证 50 单列，成分股成交额待核。北交所股票成交约数见上方市场成交口径。')+indexDetail(tiers.find(i=>i.code===state.selectedIndex)),'大盘至微盘 · 北证单列');
}
function volume(m){
 const t=m.turnover,allShare=m.indices.find(i=>i.code==='000985');
 const binds=[{value:t.mean5Yi,color:'#926d32'},{value:t.mean20Yi,color:'#46698d'}];
 const summary='<div class="summary">'+metric('当日成交（亿元）',fmt(t.amountYi))+metric('较上一交易日',colored(t.deltaPct,'%'),signed(t.deltaYi)+' 亿元')+'</div>';
 const comp=table(['比较基准','成交额（亿元）','当日相对'],row(['11/30 收盘',fmt(t.previousYi),colored(t.deltaPct,'%')])+row(['前 5 个交易日均额',fmt(t.mean5Yi),colored(t.above5Pct,'%')])+row(['前 20 个交易日均额',fmt(t.mean20Yi),colored(t.above20Pct,'%')]));
 const price=pick(allShare.name,'index',allShare.code)+' 收盘 '+fmt(allShare.close)+' 点，'+colored(allShare.changePct,'%')+'。金额取自该指数日线。'+link('中证指数原始行情',allShare.sourceUrl);
 return panel('中证全指成交额',summary+plot(t.history.map(p=>({date:p.date,value:p.amountYi})),{bars:true,title:'中证全指成交额',unit:'亿元',label:'成交额',refs:binds,height:140})+
 '<div class="legend"><span><i style="background:#92abc9"></i>日成交额</span><span><i style="background:#926d32"></i>12/1 前 5 日均额</span><span><i style="background:#46698d"></i>12/1 前 20 日均额</span></div>'+comp+note(price)+(state.selectedIndex===allShare.code?indexDetail(allShare):''),'均值剔除当日','volume');
}
function breadthLimits(m){
 const b=m.breadth;const bar='<div class="breadth-bar">'+[['up','var(--red)'],['down','var(--green)']].map(([k,c])=>'<i style="width:'+b[k]/b.directionalTotal*100+'%;background:'+c+'"></i>').join('')+'</div>';
 const prev=b.previous;
 const header='<div class="summary">'+metric('有涨跌股票中上涨占比',fmt(b.directionalUpPct)+'%',fmt(b.up,0)+' / '+fmt(b.directionalTotal,0)+' 只')+metric('较上一交易日',colored(b.changePp,' 个百分点',1),'11/30 上涨占比 '+fmt(prev.directionalUpPct)+'%')+'</div>';
 const distribution=[['up','上涨'],['flat','平盘'],['down','下跌']].map(([k,l])=>row([l,fmt(b[k],0),fmt(prev[k],0),num(b[k])&&num(prev[k])?signed(b[k]-prev[k],0):'—'])).join('');
 const sources=note(esc(b.scope)+'。'+link('12/1 收盘统计',b.url)+' · '+link('11/30 收盘统计',prev.url));
 return '<div class="split">'+panel('市场宽度',header+bar+table(['收盘状态','12/1 家数','11/30 家数','家数变化'],distribution)+sources,'','breadth')+
 panel('各板块收盘涨跌停',table(['上市板块','涨停（只）','跌停（只）'],m.limits.map(r=>row([esc(r.board)+'<span class="code">'+({'主板':'10%','创业板':'20%','科创板':'20%','北交所':'30%'}[r.board]||'')+'</span>',pick(r.up,'limit',r.board+'|up'),pick(r.down,'limit',r.board+'|down')])).join('')+row(['合计',pick(m.limits.reduce((a,r)=>a+r.up,0),'limit','|up'),pick(m.limits.reduce((a,r)=>a+r.down,0),'limit','|down')]))+note('沪深同花顺股池，含风险警示股。北交所未计入本表。板块旁标注常规限制。 '+marketSource(m,'当日涨停','涨停池')+' · '+marketSource(m,'当日跌停','跌停池')) )+'</div>';
}
function marketPage(){
 const m=data.market, g=data.global;
 const world=g.sections.map(s=>{
  const meta=s.id==='global-equity'?'亚洲与美国 · 9 个指数':'期指、波动率与汇率 · 4 个品种';
  return '<details class="reference-market"'+(state.globalSelected?.[s.id]?' open':'')+'><summary>'+esc(s.title)+' <small>'+esc(meta)+'</small></summary>'+
    renderGlobalPanels({...g,sections:[s]})+'</details>';
 }).join('');
 return sectionBlock('indices',pairPanels(m)+ladder(m)+world)+
   sectionBlock('activity',volume(m))+sectionBlock('participation',breadthLimits(m));
}
function tierName(streak){return Number(streak)===1?'首板':streak+' 板';}

function closingMembers(m){
 const selectedTier=state.streak?Number(state.streak):null;
 const rows=m.limitMembers.filter(r=>r.direction===state.direction&&(!state.board||r.board===state.board)&&(!selectedTier||r.streak===selectedTier));
 const buttons=['',...m.limits.map(r=>r.board)].map(s=>'<button data-act="limit" data-key="'+s+'|'+state.direction+'" class="'+(state.board===s?'on':'')+'">'+(s||'全部板块')+'</button>').join('');
 const direction=['up','down'].map(d=>'<button class="'+(d===state.direction?'on':'')+'" data-act="limit" data-key="'+esc(state.board)+'|'+d+'">'+(d==='up'?'涨停':'跌停')+'</button>').join('');
 const isUp=state.direction==='up';
 const header=['证券','上市板块','收盘（元）','涨跌幅',...(isUp?['首封时间','连板']:['当日核验'])];
 const memberRows=rows.map(r=>{
  const common=[esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.board),fmt(r.close),colored(r.changePct,'%')];
  if(isUp)return row([...common,esc(r.firstSeal||'—'),tierName(r.streak)]);
  return row([...common,link('同花顺跌停池',r.sourceUrl)]);
 }).join('');
 const tierFilter=selectedTier?note('当前梯队：'+esc(tierName(selectedTier))+'　'+pick('显示全部梯队','streak','')):'';
 const source=marketSource(m,isUp?'当日涨停':'当日跌停','同花顺当日逐股原表');
 const timing='沪深股票，含风险警示股。行情为收盘回查，原池首发分钟未核。';
 const memberTable=memberRows?table(header,memberRows,true):empty('当前板块当日没有收盘'+(isUp?'涨停':'跌停')+'股。');
 return panel('收盘名单','<div class="filters">'+direction+'</div><div class="filters">'+buttons+'</div>'+tierFilter+memberTable+note(timing+' '+source),rows.length+' 只','close-members');
}

function closingLadder(m){
 const tiers=m.ladder.slice().sort((a,b)=>b.streak-a.streak);
 const lines=tiers.map(t=>row([pick(tierName(t.streak),'streak',t.streak),pick(t.count,'streak',t.streak),
  t.members.length<=3?t.members.map(s=>esc(s.name)).join('、'):esc(t.members.slice(0,2).map(s=>s.name).join('、'))+' 等'])).join('');
 return panel('收盘梯队',table(['连板状态','涨停家数','成员'],lines)+note('选连板数或家数查看对应名单。首板与连板按相邻交易日的收盘名单核对。'+marketSource(m,'前日涨停','11/30 原表')+' · '+marketSource(m,'当日涨停','12/1 原表')),'12/1 沪深收盘');
}

function previousCohort(m){
 const c=m.cohort;
 const cohortRows=c.members.filter(r=>state.cohortFilter==='全部'||r.outcome===state.cohortFilter);
 const filters=['全部',...Object.keys(c.outcomes)].map(t=>'<button data-act="cohortFilter" data-key="'+esc(t)+'" class="'+(state.cohortFilter===t?'on':'')+'">'+esc(t)+' '+(c.outcomes[t]??c.previousCount)+'</button>').join('');
 const header='<div class="summary">'+metric('11/30 起始队列',fmt(c.previousCount,0)+' 只')+metric('12/1 继续涨停',fmt(c.continued,0)+' 只')+metric('全队列晋级率',fmt(c.promotionPct)+'%',fmt(c.continued,0)+' / '+fmt(c.previousCount,0)+' 只')+metric('可交易队列晋级率',fmt(c.tradedPromotionPct)+'%',fmt(c.continued,0)+' / '+fmt(c.observed,0)+' 只，剔除 '+fmt(c.suspended,0)+' 只停牌')+'</div>';
 const rows=cohortRows.map(r=>row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.board),fmt(r.previousClose),fmt(r.close),colored(r.changePct,'%'),r.suspensionUrl?link('停牌公告',r.suspensionUrl):esc(r.outcome)])).join('');
 return panel('前一日涨停队列',header+'<div class="filters">'+filters+'</div>'+table(['前日成员','板块','11/30 收盘（元）','12/1 收盘（元）','当日变动','12/1 结果'],rows,true)+note(esc(c.changeScope)+' '+marketSource(m,'前日涨停','11/30 起始名单')+' · '+marketSource(m,'当日涨停','12/1 收盘名单')),cohortRows.length+' 只');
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
  table(['成员','同花顺原始标签','当日涨跌','首封时间','连板'],rows)+note(link('同花顺逐股标签原表',m.themeCoverage.url))+'</div>';
}

function failedLimitPanel(m){
 const failed=m.failedLimits;
 if(!failed)return '';
 return panel('触板与炸板','<div class="summary">'+metric('同源触板股',fmt(failed.touched,0)+' 只')+metric('炸板股',fmt(failed.failed,0)+' 只')+metric('炸板率',fmt(failed.failurePct)+'%')+'</div>'+info('查看 '+failed.failed+' 只炸板股',table(['证券','首次封板','开板次数','收盘涨跌'],failed.members.map(r=>row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.firstSeal||'—'),fmt(r.openCount,0),colored(r.changePct,'%')])).join(''),true))+note('触板池含 '+failed.sealed+' 只封板股和 '+failed.failed+' 只炸板股，炸板率按此 '+failed.touched+' 只计算。'+marketSource(m,'当日涨停','收盘涨停池')+' · '+marketSource(m,'当日炸板','炸板池')));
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
  note('以收盘涨停股为样本，原样匹配同花顺逐股原因标签。一只股票可有多个标签。 '+link('核对原表',c.url)+' · '+
  '<a href="'+esc(sectionLink('short','ladder'))+'">查看完整涨停名单</a>');
 return sectionBlock('theme-sample',body)+sectionBlock('theme-members',themeMembers(m));
}
