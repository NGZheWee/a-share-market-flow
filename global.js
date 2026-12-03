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
 ['恒生指数、恒生科技','16:08–16:10 收市','12/3 对 12/2'],
 ['台湾加权','13:30 收盘','12/3 对 12/2'],
 ['韩国综合、日经225','14:30 收盘','12/3 对 12/2'],
 ['VIX','隔夜官方收盘','12/2 对 12/1'],
 ['标普500、道琼斯、纳斯达克、费城半导体','次晨 05:00 收盘','12/2 对 12/1']
];
const crossTiming=[
 ['黄金现货','07:05–次日 05:59*','12/2 对 12/1'],
 ['白银现货','07:05–次日 05:59*','12/2 对 12/1'],
 ['WTI原油期货','07:00–次日 06:00','12/2 对 12/1'],
 ['布伦特原油期货','09:00–次日 07:00','12/2 对 12/1'],
 ['DXY美元指数','08:45–次日 08:15','12/2 对 12/1'],
 ['USD/CNH','06:05–次日 05:59*','12/2 对 12/1'],
 ['USD/JPY','06:05–次日 05:59*','12/2 对 12/1'],
 ['美国10年期国债收益率','05:15 发布','12/1 对 11/30（bp）'],
 ['富时中国A50期货','09:00–16:35 日盘','12/3 对 12/2']
];

function globalTimingHelp(equity,items){
 const rules=equity?equityTiming:crossTiming;
 const rows=rules.map(([name,time,dates])=>'<tr><th scope="row">'+esc(name)+'</th><td>'+esc(time)+'</td><td>'+esc(dates)+'</td></tr>').join('');
 const evidence=items.map(item=>{
  const a=item.observation||item;
  const timing=[a.date,a.detail||a.note].filter(Boolean).join(' · ');
  const description=num(a.value)?timing||'快照未记录取价时点':['本期缺报价',a.detail||a.note].filter(Boolean).join(' · ');
  return '<dt>'+esc(globalQuoteName(item))+'</dt><dd>'+esc(description)+(a.sourceUrl?' · '+link(a.sourceName||'原件',a.sourceUrl):'')+'</dd>';
 }).join('');
 const summary=equity?'亚洲取当日收盘，美股取隔夜收盘。':'金银、汇率、DXY 取隔夜收盘，原油取结算价，美债取最新公布值，A50 取当日日盘。';
 return '<div class="global-timing"><p>'+summary+'</p><details><summary>明细</summary><table><caption>12/3 复盘示例 · 北京时间（冬令时）</caption>'+
  '<thead><tr><th scope="col">品种</th><th scope="col">'+(equity?'收盘时间':'交易时段 / 发布')+'</th><th scope="col">取值日 / 比较日</th></tr></thead><tbody>'+rows+'</tbody></table>'+
  (equity?'':'<p>* 金银、汇率按行情源日切。两种原油取同合约结算价（次日 03:28–03:30）；A50 取同合约日盘收盘。</p>')+
  (evidence?'<details><summary>本期实际取价</summary><dl>'+evidence+'</dl></details>':'')+'</details></div>';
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
