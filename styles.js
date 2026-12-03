'use strict';

function styleSection(styles){
 if(!styles)return '';
 const rows=styles.groups.map(group=>group.rows.map(r=>{
  const benchmark=r.code===group.parentCode;
  const name=link(r.name,r.detailUrl)+'<span class="code">'+esc(r.code)+'</span>';
  return row([name,fmt(r.close),colored(r.dayPct,'%'),colored(r.fivePct,'%'),
   benchmark?'基准':colored(r.excessDayPp),benchmark?'基准':colored(r.excessFivePp)]);
 }).join('')).join('');
 const sources=styles.groups.flatMap(group=>group.rows.filter(r=>r.code!==group.parentCode&&r.methodUrl).map(r=>link(r.name,r.methodUrl)));
 const help=note('成长与价值指数在各自母指数成分内选样。相对涨跌 = 风格指数涨跌幅 − 同期母指数涨跌幅。')+note('中证指数编制方案　'+sources.join(' · '));
 const comparisons=table(['中证价格指数','收盘（点）','当日涨跌','近 5 日','当日相对母指数（百分点）','5 日相对母指数（百分点）'],rows);
 return sectionBlock('styles',panel('成长与价值',comparisons,'近 5 日 · 11/24 至 12/1 收盘','',help));
}
