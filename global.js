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

function globalTimingHelp(equity,items){
 const rules=equity?[
  ['亚洲股指','取 A 股交易日当地收盘，休市取前次收盘。',items.filter(r=>r.region!=='美国')],
  ['美国股指与 VIX','取 A 股开盘前最近一次收盘。',items.filter(r=>r.region==='美国')]
 ]:[
  ['金银、汇率与 DXY','取 A 股开盘前最近一个完整交易日的收盘价。',['xau','xag','usdcnh','usdjpy-cfets','dxy']],
  ['原油期货','取 A 股开盘前最近一次结算价，对照同合约前结算价。',['wti','brent']],
  ['美债收益率','取 A 股开盘前最近一次公布值。',['ust10y']],
  ['A50 期货','取 A 股交易日的日盘收盘价，对照同合约前次日盘收盘价。',['a50']]
 ].map(([name,rule,ids])=>[name,rule,items.filter(r=>ids.includes(r.id))]);
 if(!equity){
  const covered=new Set(rules.flatMap(([, ,members])=>members));
  for(const item of items.filter(r=>!covered.has(r)))rules.push([globalQuoteName(item),'取本期快照记录的报价。',[item]]);
 }
 function detailRow(item){
  const a=item.observation||item;
  const price=value=>num(value)?fmt(value,globalPricePrecision(item.id)):'—';
  const dateLine=date=>date?'<small>'+esc(date)+'</small>':'';
  const stamp=a.observedAt||a.sessionCloseAt;
  const clock=stamp?'<small>'+ (a.observedAt?'观察':'收市')+' '+esc(globalClock(stamp))+'（北京）</small>':'';
  const name='<th scope="row">'+esc(globalQuoteName(item))+(item.unit?'<small>'+esc(item.unit)+'</small>':'')+'</th>';
  const current='<strong>'+price(a.value)+'</strong>'+dateLine(a.date)+clock;
  const missing=!num(a.value)&&a.detail?'<small>'+esc(a.detail)+'</small>':'';
  return '<tr>'+name+'<td>'+current+missing+'</td><td>'+price(a.previousValue)+dateLine(a.previousDate)+'</td></tr>';
 }
 const bullets=rules.filter(([, ,members])=>members.length).map(([name,rule,members])=>{
  const heading='<summary><b>'+esc(name)+'</b><span>'+esc(rule)+'</span></summary>';
  const table='<table aria-label="'+esc(name)+'取价明细"><thead><tr><th scope="col">品种</th><th scope="col">本期</th><th scope="col">前次</th></tr></thead><tbody>'+
   members.map(detailRow).join('')+'</tbody></table>';
  return '<li><details>'+heading+table+'</details></li>';
 }).join('');
 return '<div class="global-timing"><ul>'+bullets+'</ul></div>';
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
 return panel(marketTitles[id],body,status,'global-'+(equity?'global-equity':'cross-market'),globalTimingHelp(equity,groups.flatMap(([,rows])=>rows)));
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
