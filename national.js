'use strict';

function nationalSection(n){
 if(!n)return '';
 const scope=n.scope,t=n.trading,d=n.daily,h=n.holdings;
 const lead=note('国家队资金动向站跟踪 '+scope.funds+' 只境内宽基 ETF，覆盖 '+scope.indices+' 个指数。'+
  '其中 '+scope.strictNamed+' 只在 2025 年报中有目标账户具名，1 只按管理人归属计入诚通系，另列华夏科创 50 ETF 作观察对照。');
 const metrics='<div class="summary">'+metric('12/1 跟踪 ETF 市场成交额',fmt(t.amountYi)+' 亿元',scope.funds+' 只产品全体投资者成交 · 收盘原表回查')+
  metric('11/30 估算净申赎',colored(d.flowYi)+' 亿元','原站最近已发布的完整交易日')+
  metric('截至 11/30 的近 5 日合计',colored(d.fiveYi)+' 亿元')+'</div>';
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
 const source=note('按 12/1 成交额排序。交易所日行情可核对收盘成交，网页首发时刻未核。'+
  '原站用拆并调整后份额变化乘当日成交均价，覆盖产品全体持有人。12/1 日度组合在 12/2 09:18 首次提交，晚于本期两个截止时点。 '+
  link('原站组合明细',d.source)+' · '+link('11/30 固定快照',d.snapshotUrl)+' · '+link('12/1 发布记录',d.nextCommitUrl));
 const family=table(['2025 年末机构系别','持有产品','年末估算市值（亿元）'],
  h.families.map(f=>row([esc(f.family),fmt(f.count,0)+' 只',fmt(f.valueYi)])).join(''));
 const example=table(['华夏上证50ETF 前十持有人节选','持有（亿份）','占上市总份额'],
  h.product.accounts.map(a=>row([esc(a.name),fmt(a.sharesYi,4),fmt(a.pct)+'%'])).join(''));
 const annual=info('查看 2025 年报具名持仓',family+example+note('系别市值以 2025-12-31 场内收盘价估算。'+
  link('原站持仓汇总',h.source)+' · '+link('华夏上证50ETF 年报 PDF 第 53 页',h.product.accounts[0].url)));
 return sectionBlock('national',lead+metrics+top+rest+source+annual);
}
