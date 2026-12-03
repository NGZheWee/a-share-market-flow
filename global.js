'use strict';

function globalPricePrecision(id) {
  if (id === 'usdcnh') return 4;
  return id === 'a50' ? 0 : 2;
}

function globalClock(iso) {
  if (!iso) return '';
  const stamp = String(iso);
  const precision = stamp.slice(17,19) === '00' ? 16 : 19;
  return stamp.slice(5,precision).replace('T',' ');
}

function globalObservation(item) {
  return item.observation || item[state.view] || {};
}

function globalPanelRow(panels){
 return panels.length>1?'<div class="split global-panels">'+panels.join('')+'</div>':panels.join('');
}

const crossAssetGroups=[
 ['商品',['xau','xag','wti','brent']],
 ['外汇与利率',['dxy','usdcnh','usdjpy-cfets','ust10y']],
 ['股指与波动率',['a50','vixy']]
];
const globalQuoteNames={dow:'道琼斯',nasdaq:'纳斯达克',xau:'黄金现货',xag:'白银现货',
 dxy:'DXY美元指数',usdcnh:'USD/CNH','usdjpy-cfets':'USD/JPY',a50:'富时中国A50期货'};
function globalQuoteName(item){return globalQuoteNames[item.id]||item.name;}
const asianMarketOrder=new Map(['中国香港','中国台湾','韩国','日本'].map((region,index)=>[region,index]));

// The example uses a winter weekday. It describes the review rule, independently of the selected snapshot.
const equityTiming=[
 ['恒生指数、恒生科技','与 A 股同日交易，取港股当日正式收盘，对当地前一交易日收盘。12/3 正常全日市的收市竞价在 16:08–16:10 结束。'],
 ['台湾加权','与 A 股同日交易。取 12/3 13:30 台股收盘，对 12/2 收盘。'],
 ['韩国综合、日经225','与 A 股同日交易。两地正常收盘均为北京时间 14:30，各取 12/3 收盘，对各自 12/2 收盘。'],
 ['VIX','取 A 股开盘前已公布的 Cboe 波动率指数收盘值。12/3 复盘用美国 12/2 的 VIX 收盘，对 12/1 收盘。'],
 ['标普500、道琼斯、纳斯达克、费城半导体','美股常规时段在 A 股收盘后开市。12/3 复盘取当天凌晨 05:00 已结束的美国 12/2 收盘，对美国 12/1 收盘。']
];
const crossTiming=[
 ['黄金现货','报价平台时段示例为 12/3 07:05 至次日 05:59，覆盖 A 股全天；当天日线跨夜。取开盘前已完成的 12/2 现货金日线收盘，对同源 12/1 收盘。'],
 ['白银现货','报价平台时段示例为 12/3 07:05 至次日 05:59。与黄金采用相同交易日划分，取 12/2 现货银日线收盘，对同源 12/1 收盘。'],
 ['WTI原油期货','12/3 07:00 至次日 06:00 交易，当场结算在次日凌晨。取 12/3 03:28–03:30 窗口形成的美国 12/2 官方结算价，对 12/2 凌晨形成的美国 12/1 同合约结算价。'],
 ['布伦特原油期货','12/3 09:00 至次日 07:00 交易。取 12/3 03:28–03:30 窗口形成的伦敦 12/2 官方结算价，对 12/2 凌晨形成的伦敦 12/1 同合约结算价。'],
 ['DXY美元指数','12/3 08:15 上一场收盘，08:45 新一场开始，至次日 08:15 结束。取 12/3 08:15 的 ICE 12/2 指数收盘值，对 12/2 08:15 的 ICE 12/1 收盘值。'],
 ['USD/CNH','工作日近 24 小时报价，纽约日切平台的示例时段为 12/3 06:05 至次日 05:59。取 A 股开盘前已完成的 12/2 离岸人民币即期日线收盘，对同源 12/1 收盘。'],
 ['USD/JPY','工作日近 24 小时报价，纽约日切平台的示例时段为 12/3 06:05 至次日 05:59。与 USD/CNH 使用同一日切，取 12/2 美元兑日元即期收盘，对同源 12/1 收盘。'],
 ['美国10年期国债收益率','美联储 H.15 每日发布一次。12/3 05:15 发布的最新观测值属于 12/1，与上一有效观测日 11/30 比，差值用 bp 表示。'],
 ['富时中国A50期货','12/3 日盘 09:00–16:30，收市阶段至 16:35；夜盘 16:45 至次日 05:15。日盘覆盖 A 股且当天下午结束，取 12/3 日盘最后成交，对同合约 12/2 日盘最后成交。']
];

function globalTimingHelp(equity,items){
 const rules=equity?equityTiming:crossTiming;
 const intro=equity?'亚洲指数取与 A 股同日的当地收盘，美国指数取 A 股开盘前最近一次收盘。当地休市时保留实际交易日。':
  'A50 取当日日盘。其余品种取 A 股开盘前已完成的日线、结算价或已公布的收益率。金银、外汇的日切以所用行情源为准。';
 const entries=rules.map(([name,rule])=>'<dt>'+esc(name)+'</dt><dd>'+esc(rule)+'</dd>').join('');
 const evidence=items.map(item=>{
  const a=item.observation||item;
  const timing=[a.date,a.detail||a.note].filter(Boolean).join(' · ');
  const description=num(a.value)?timing||'快照未记录取价时点':['本期缺报价',a.detail||a.note].filter(Boolean).join(' · ');
  return '<dt>'+esc(globalQuoteName(item))+'</dt><dd>'+esc(description)+'</dd>';
 }).join('');
 return '<div class="global-timing"><p><strong>复盘取价口径</strong>　'+intro+'</p>'+
  (evidence?'<details><summary>核对本期快照实际取价</summary><dl>'+evidence+'</dl></details>':'')+
  '<p class="timing-example">2026/12/3 复盘示例 · 北京时间（冬令时）</p><dl>'+entries+'</dl>'+
  (equity?'':'<p class="timing-example">时段参考：'+link('金银与外汇报价示例','https://www.oanda.com/ca-en/trading/hours-of-operation/')+' · '+
   link('WTI','https://www.cmegroup.com/trading/energy/files/NYMEX_Energy_Futures_Daily_Settlement_Procedure.pdf')+' · '+
   link('布伦特','https://www.ice.com/brent-crude')+' · '+link('DXY','https://www.theice.com/publicdocs/data/ICE_FX_Indexes_Methodology.pdf')+' · '+
   link('美债 H.15','https://www.federalreserve.gov/releases/h15/')+' · '+link('A50','https://www.sgx.com/derivatives/products/chinaA50')+'</p>')+'</div>';
}

function globalQuotePanel(equity,items,status=''){
 const headings=equity?['指数','收盘点位','涨跌幅']:['品种','报价','涨跌'];
 const groups=equity
  ?[['亚洲',items.filter(item=>item.region!=='美国').sort((a,b)=>
    (asianMarketOrder.get(a.region)??asianMarketOrder.size)-(asianMarketOrder.get(b.region)??asianMarketOrder.size))],
    ['美国',items.filter(item=>item.region==='美国')]]
  :crossAssetGroups.map(([label,ids])=>[label,ids.map(id=>items.find(item=>item.id===id)).filter(Boolean)]);
 if(!equity){
  const known=new Set(crossAssetGroups.flatMap(([,ids])=>ids));
  groups.push(['其他',items.filter(item=>!known.has(item.id))]);
 }
 function quoteRow(item){
  const a=item.observation||item;
  const unit=!equity&&num(a.value)?' <small>'+esc(item.unit)+'</small>':'';
  const change=item.id==='ust10y'?colored(a.changeBp,' bp',1):colored(a.changePct,'%');
  const timing=item.observation&&num(a.value)&&!a.availableAt?'<span class="code">历史回查</span>':'';
  return row([esc(globalQuoteName(item)),fmt(a.value,globalPricePrecision(item.id))+unit+timing,change]);
 }
 const bodies=groups.filter(([,rows])=>rows.length).map(([label,rows])=>
  '<tbody><tr class="group"><th scope="rowgroup" colspan="3">'+esc(label)+'</th></tr>'+rows.map(quoteRow).join('')+'</tbody>').join('');
 const body=bodies?'<div class="tablebox" tabindex="0" aria-label="可滚动的数据表"><table><thead><tr>'+
  headings.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead>'+bodies+'</table></div>':empty('本期未取得报价。');
 const id=equity?'global-equity':'global-cross';
 return panel(marketTitles[id],body,status,'global-'+(equity?'global-equity':'cross-market'),globalTimingHelp(equity,items));
}

function renderGlobalPanels(sections){
 const equity=sections.find(s=>s.id==='global-equity');
 const cross=sections.find(s=>s.id==='global-cross'||s.id==='cross-market');
 const vix=equity?.rows.find(r=>r.id==='vix')||cross?.rows.find(r=>r.id==='vix');
 const equities=(equity?.rows||[]).filter(r=>r.id!=='vix');
 if(vix)equities.unshift({...vix,region:'美国'});
 const panels=[];
 function add(isEquity,rows,source){
  let status='';
  if(dailyEdition){
   const quoted=rows.filter(r=>num(r.value)).length;
   if(quoted<rows.length)status='<span class="daily-status">'+quoted+' / '+rows.length+' 项有报价</span>';
   else if(!rows.length&&source)status=dailyStatus(source);
  }
  panels.push(globalQuotePanel(isEquity,rows,status));
 }
 if(equity||vix)add(true,equities,equity);
 if(cross)add(false,cross.rows.filter(r=>r.id!=='vix'),cross);
 return globalPanelRow(panels);
}
