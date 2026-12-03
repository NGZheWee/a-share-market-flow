'use strict';

function styleSection(styles){
 if(!styles)return '';
 const rows=styles.groups.map(group=>group.rows.map(r=>{
  const benchmark=r.code===group.parentCode;
  const name=link(r.name,r.detailUrl)+'<span class="code">'+esc(r.code)+'</span>';
  return row([name,fmt(r.close),colored(r.dayPct,'%'),colored(r.fivePct,'%'),
   benchmark?'基准':colored(r.excessDayPp),benchmark?'基准':colored(r.excessFivePp)]);
 }).join('')).join('');
 const methods=styles.groups.flatMap(g=>g.rows.slice(1).map(r=>link(r.name,r.methodUrl))).join(' · ');
 return sectionBlock('styles',table(['中证价格指数','收盘（点）','12/1 涨跌','近 5 日','当日相对母指数（百分点）','5 日相对母指数（百分点）'],rows)+
  note('成长、价值分别从同一母指数的成分中按对应因子评分选样。近 5 日从 11/24 收盘比至 12/1 收盘，相对表现为同期涨跌幅之差。')+
  info('查看编制方案与日行情',methods+'<br>'+styles.groups.flatMap(g=>g.rows.map(r=>link(r.name+'日线',r.daySource))).join(' · ')));
}
