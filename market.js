'use strict';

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
 return '<div class="pair"><div class="pair-top">'+pick(main.name,'index',main.code)+'<span class="code">'+esc(main.code)+'</span></div><div class="pct">'+colored(main.changePct,'%')+'</div><small>收盘 '+fmt(main.close)+' 点</small><div class="compare">'+pick(other.name,'index',other.code)+colored(other.changePct,'%')+'</div></div>';
 }).join('')+'</div>';
 if(selected&&pairs.includes(selected.pair))body+=indexDetail(selected);
 const glance=(label,value,target)=>'<button data-jump="'+target+'"><small>'+label+'</small><strong>'+value+'</strong></button>';
 body+='<div class="glance">'+glance('中证全指成交额',fmt(m.turnover.amountYi)+' <small>亿元</small>','volume')+glance('较上一交易日',colored(m.turnover.deltaPct,'%'),'volume')+glance('较前 20 日均额',colored(m.turnover.above20Pct,'%'),'volume')+glance('上涨占比',fmt(m.breadth.upPct,1)+'%','breadth')+'</div>';
 body+=info('指数与市场成交口径',table(['指数','收盘（点）','指数源成交额（亿元）','统计范围'],m.indices.filter(i=>pairs.includes(i.pair)).map(i=>row([esc(i.name),fmt(i.close),fmt(i.amountYi),esc(i.amountScope)])).join(''))+
 (m.marketAmounts?.length?table(['市场 / 板块','成交额（亿元）','出处'],m.marketAmounts.map(r=>row([esc((r.exchange?r.exchange+' · ':'')+(r.name||r.category||r.scope)),fmt(r.amountYi),link(r.source,r.link||r.url||(r.source==='深交所'?'https://www.szse.cn/market/overview/index.html':null))])).join('')):'')+note('指数之间存在成分重叠。各市场或板块的成交金额单列比较。'));
 return panel('同市场指数对照',body,'12 月 1 日收盘');
}
function ladder(m){
 const tiers=m.indices.filter(r=>r.group==='市值梯队');const max=Math.max(...tiers.map(r=>Math.abs(r.changePct)),1);
 const lines=tiers.map(i=>{const len=Math.abs(i.changePct)/max*48;
 return row([pick(i.name,'index',i.code)+'<span class="code">'+esc(i.pair)+'</span>','<div class="bar-track"><i style="'+(i.changePct<0?'right:50%;background:var(--green)':'left:50%;background:var(--red)')+';width:'+len+'%"></i></div>',colored(i.changePct,'%'),fmt(i.close)]);
 }).join('');
 return panel('市值梯队',table(['指数','当日相对幅度','涨跌幅','收盘（点）'],lines)+indexDetail(tiers.find(i=>i.code===state.selectedIndex)),'大盘至微盘 · 北证单列');
}
function volume(m){
 const t=m.turnover;const binds=[{value:t.mean5Yi,color:'#926d32'},{value:t.mean20Yi,color:'#46698d'}];
 const summary='<div class="summary">'+metric('当日成交（亿元）',fmt(t.amountYi))+metric('较上一交易日',colored(t.deltaPct,'%'),signed(t.deltaYi)+' 亿元')+'</div>';
 const comp=table(['比较基准','均额（亿元）','当日相对'],row(['前 5 个交易日',fmt(t.mean5Yi),colored(t.above5Pct,'%')])+row(['前 20 个交易日',fmt(t.mean20Yi),colored(t.above20Pct,'%')]));
 return panel('中证全指成交额',summary+plot(t.history.map(p=>({date:p.date,value:p.amountYi})),{bars:true,title:'中证全指成交额',unit:'亿元',label:'成交额',refs:binds,height:140})+
 '<div class="legend"><span><i style="background:#92abc9"></i>日成交额</span><span><i style="background:#926d32"></i>前 5 日均额</span><span><i style="background:#46698d"></i>前 20 日均额</span></div>'+comp,'均值剔除当日','volume');
}
function breadthLimits(m){
 const b=m.breadth;const bar='<div class="breadth-bar">'+[['up','var(--red)'],['flat','#cdd3db'],['down','var(--green)']].map(([k,c])=>'<i style="width:'+b[k]/b.total*100+'%;background:'+c+'"></i>').join('')+'</div>';
 return '<div class="split">'+panel('市场宽度','<div class="summary">'+metric('上涨占比',fmt(b.upPct,1)+'%')+metric('有行情的股票',fmt(b.total,0)+' 只')+'</div>'+bar+table(['收盘状态','家数','占比'],[['up','上涨'],['flat','平盘'],['down','下跌']].map(([k,l])=>row([l,fmt(b[k],0),fmt(b[k]/b.total*100,1)+'%'])).join(''))+note(esc(b.scope)),'','breadth')+
 panel('各板块收盘涨跌停',table(['上市板块','涨停（只）','跌停（只）'],m.limits.map(r=>row([esc(r.board)+'<span class="code">'+({'主板':'10%','创业板':'20%','科创板':'20%','北交所':'30%'}[r.board]||'')+'</span>',pick(r.up,'limit',r.board+'|up'),pick(r.down,'limit',r.board+'|down')])).join('')+row(['合计',pick(m.limits.reduce((a,r)=>a+r.up,0),'limit','|up'),pick(m.limits.reduce((a,r)=>a+r.down,0),'limit','|down')]))+note('百分比为板块常规涨跌幅限制。家数取自当日收盘名单，点击可核对成员。'))+'</div>';
}
function marketPage(){const m=data.market;return pairPanels(m)+'<div class="split">'+ladder(m)+volume(m)+'</div>'+breadthLimits(m)+renderGlobalPanels(data.global);}
function shortPage(){
 const m=data.market,c=m.cohort;const all=m.limitMembers.filter(r=>r.direction===state.direction),rows=all.filter(r=>!state.board||r.board===state.board);
 const buttons=['','主板','创业板','科创板','北交所'].map(s=>'<button data-act="limit" data-key="'+s+'|'+state.direction+'" class="'+(state.board===s?'on':'')+'">'+(s||'全部板块')+'</button>').join('');
 const direction=['up','down'].map(d=>'<button class="'+(d===state.direction?'on':'')+'" data-act="limit" data-key="'+esc(state.board)+'|'+d+'">'+(d==='up'?'涨停':'跌停')+'</button>').join('');
 const memberTable=table(['证券','上市板块','收盘（元）','涨跌幅','首封时间','连板'],rows.map(r=>row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.board),fmt(r.close),colored(r.changePct,'%'),esc(r.firstSeal||r.firstTime||r.firstLimitTime||'—'),esc(r.streak||'—')])).join(''),true);
 const shortlist=panel('收盘名单','<div class="filters">'+direction+'</div><div class="filters">'+buttons+'</div>'+memberTable+note('首封时间仅列匹配到的涨停池记录。名单按证券代码去重，含有风险警示股票。'),rows.length+' 只');
 const tier=new Map();for(const item of m.limitMembers.filter(r=>r.direction==='up')){const key=item.streak||'未核';tier.set(key,(tier.get(key)||0)+1);}
 const cohortRows=c.members.filter(r=>state.cohortFilter==='全部'||r.outcome===state.cohortFilter);
 const filters=['全部',...Object.keys(c.outcomes)].map(t=>'<button data-act="cohortFilter" data-key="'+esc(t)+'" class="'+(state.cohortFilter===t?'on':'')+'">'+esc(t)+'</button>').join('');
 const cohorts=panel('前一日涨停队列','<div class="summary">'+metric('11/30 起始队列',fmt(c.previousCount,0)+' 只')+metric('12/1 继续涨停',fmt(c.continued,0)+' 只')+metric('全队列晋级率',fmt(c.promotionPct)+'%',fmt(c.continued,0)+' / '+fmt(c.previousCount,0)+' 只')+metric('可交易队列晋级率',fmt(c.tradedPromotionPct)+'%',fmt(c.observed,0)+' 只有行情')+'</div><div class="filters">'+filters+'</div>'+
 table(['前日成员','板块','本日收盘','本日涨跌','本日结果'],cohortRows.map(r=>row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.board),fmt(r.close),colored(r.changePct,'%'),esc(r.outcome)])).join(''),true));
 const selected=m.themes.find(t=>t.name===state.theme);
 const themed=panel('题材与成员','<div class="filters">'+m.themes.map(t=>'<button data-act="theme" data-key="'+esc(t.name)+'" class="'+(t===selected?'on':'')+'">'+esc(t.name)+' '+t.count+'</button>').join('')+'</div>'+
 (selected?'<div id="focus-detail" class="detail"><h3>'+esc(selected.name)+'</h3>'+table(['成员','行业','涨跌幅','首封时间'],selected.members.map(r=>{const item=m.limitMembers.find(i=>i.code===r.code)||{};return row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.industry),colored(item.changePct,'%'),esc(item.firstSeal||item.firstTime||'—')]);}).join(''))+'</div>':'')+note('金融界当日收盘表收录的涉股概念；列示有两只及以上匹配股的题材。一只股票可属于多个题材，点击题材查看成员。'));
 const levels=panel('收盘梯队',table(['连板状态','收盘涨停股（只）'],Array.from(tier).sort((a,b)=>(parseInt(a[0])||0)-(parseInt(b[0])||0)).map(([k,n])=>row([(num(k)?(k===1?'首板':k+' 板'):esc(k)),fmt(n,0)])).join(''))+note('11 月 30 日与 12 月 1 日收盘名单逐股核对连板成员。'));
 const failed=m.failedLimits;
 const failedBody=failed?panel('触板与炸板','<div class="summary">'+metric('同源触板股',fmt(failed.touched,0)+' 只')+metric('炸板股',fmt(failed.failed,0)+' 只')+metric('炸板率',fmt(failed.failurePct)+'%')+'</div>'+info('查看 '+failed.failed+' 只炸板股',table(['证券','首次封板','开板次数','收盘涨跌'],failed.members.map(r=>row([esc(r.name)+'<span class="code">'+esc(r.code)+'</span>',esc(r.firstSeal||'—'),fmt(r.openCount,0),colored(r.changePct,'%')])).join(''),true))+note('这套触板池含 '+failed.sealed+' 只封板股和 '+failed.failed+' 只炸板股，按同一来源计算。')):'';
 return shortlist+levels+cohorts+failedBody+themed;
}
