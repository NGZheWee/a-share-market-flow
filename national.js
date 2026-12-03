'use strict';

function nationalSection(n){
 if(!n)return '';
 const scope=n.scope,t=n.trading,d=n.daily,h=n.holdings;
 const scopeHelp=note('2025 年报中有 '+scope.strictNamed+' 只披露目标账户具名持仓，'+scope.byManager+' 只按管理人归属计入诚通系。华夏科创 50 ETF 单列为观察对照。')+
  note(link('原站组合明细',d.source));
 const lead=note(scope.funds+' 只境内宽基 ETF · '+scope.indices+' 个指数'+infoTip('国家队跟踪组合的纳入范围',scopeHelp));
 const turnoverHelp=note('按 12/1 产品全体投资者成交额排序。各产品金额可打开交易所日行情。原表首发分钟待核。');
 const flowHelp=note('产品层面的估算涵盖全体持有人，以拆并调整后的份额变化乘当日成交均价。')+
  note('12/1 日度组合首次公开提交于 12/2 09:18。')+
  note(link('11/30 固定快照',d.snapshotUrl)+' · '+link('12/1 发布记录',d.nextCommitUrl));
 const metrics='<div class="summary">'+metric('12/1 跟踪 ETF 市场成交额',fmt(t.amountYi)+' 亿元',
  '全体投资者 · 收盘回查'+infoTip('市场成交额的投资者范围和来源',turnoverHelp))+
  metric('11/30 估算净申赎',colored(d.flowYi)+' 亿元','12/1 数据次日 09:18 发布'+infoTip('组合净申赎估算与发布时间',flowHelp))+
  metric('近 5 日估算净申赎（至 11/30）',colored(d.fiveYi)+' 亿元')+'</div>';
 const heading=['产品 / 代码','12/1 市场成交（亿元）','11/30 份额变化（亿份）','11/30 估算净申赎（亿元）'];
 function productRows(items){
  return items.map(r=>{
   const own=routeHash('etf',state.view,{...defaults,etfCode:r.code,etfQuery:r.code});
   const fund='<a href="'+esc(own)+'">'+esc(r.name)+'</a><span class="code">'+esc(r.code)+'</span>';
   return row([fund,link(fmt(r.amountYi),r.exchangeUrl),colored(r.deltaSharesYi),colored(r.flowYi)]);
  }).join('');
 }
 const top=table(heading,productRows(n.products.slice(0,3)));
 const rest=info('其余 '+(n.products.length-3)+' 只组合产品',table(heading,productRows(n.products.slice(3)),true));
 const holdingsHelp=note('按 2025-12-31 场内收盘价估算持仓市值。')+
  note(link('原站持仓汇总',h.source));
 const family=table(['2025 年末机构系别','持有产品','年末估算市值（亿元）'+infoTip('2025 年末机构持仓市值的计算',holdingsHelp)],
  h.families.map(f=>row([esc(f.family),fmt(f.count,0)+' 只',fmt(f.valueYi)])).join(''));
 const example=table(['华夏上证50ETF 前十持有人节选'+infoTip('华夏上证50ETF 具名持仓原件',
  note(link('2025 年报 PDF 第 53 页',h.product.accounts[0].url))),'持有（亿份）','占上市总份额'],
  h.product.accounts.map(a=>row([esc(a.name),fmt(a.sharesYi,4),fmt(a.pct)+'%'])).join(''));
 const annual=info('查看 2025 年报具名持仓',family+example);
 return sectionBlock('national',lead+metrics+top+rest+annual);
}
