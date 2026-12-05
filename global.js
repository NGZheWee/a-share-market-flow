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

function displayedGlobalObservation(item){
 const observation=item.observation||item;
 if(observation.marketClosed||quoteMarketClosed(marketCalendar,item.id,data.tradeDate))return {marketClosed:true};
 if(marketCalendar?.sameDayQuotes.includes(item.id)&&observation.date!==data.tradeDate)return {};
 return observation;
}

function globalTimingHelp(equity,items){
 const rules=equity?[
  ['亚洲股指','取 A 股当日的当地收盘价。',items.filter(r=>r.region!=='美国')],
  ['美国股指与 VIX','取 A 股开盘前最近收盘。',items.filter(r=>r.region==='美国')]
 ]:[
  ['金银、汇率与 DXY','取 A 股开盘前最近完整日线。',['xau','xag','usdcnh','usdjpy-cfets','dxy']],
  ['原油期货','取 A 股开盘前最近结算价。',['wti','brent']],
  ['美债收益率','取 A 股开盘前最新公布值。',['ust10y']],
  ['A50 期货','取 A 股当日的日盘收盘价。',['a50']]
 ].map(([name,rule,ids])=>[name,rule,items.filter(r=>ids.includes(r.id))]);
 if(!equity){
  const covered=new Set(rules.flatMap(([, ,members])=>members));
  for(const item of items.filter(r=>!covered.has(r)))rules.push([globalQuoteName(item),'取本期快照记录的报价。',[item]]);
 }
 function detailRow(item){
  const a=displayedGlobalObservation(item);
  function timeCell(times,date){
   if(!times?.length)return date?esc(date.slice(5))+' · 时刻待核':'—';
   const first=times[0];
   const clock=first.slice(11,16)+(times.length>1?'–'+times[1].slice(11,16):'');
   return '<span>'+esc(first.slice(5,10))+'</span> <span class="quote-clock">'+esc(clock)+'</span>';
  }
  const current=a.quoteTimes||(a.sessionCloseAt?[a.sessionCloseAt]:a.observedAt?[a.observedAt]:[]);
  return '<tr><th scope="row">'+esc(globalQuoteName(item))+'</th><td>'+(a.marketClosed?'休市':timeCell(current,a.date))+'</td><td>'+
   timeCell(a.previousQuoteTimes,a.previousDate)+'</td></tr>';
 }
 const bullets=rules.filter(([, ,members])=>members.length).map(([name,rule,members])=>{
  const heading='<summary><b>'+esc(name)+'</b><span>'+esc(rule)+'</span></summary>';
  const table='<table aria-label="'+esc(name)+'行情时间"><thead><tr><th scope="col">品种</th><th scope="col">本期</th><th scope="col">前次</th></tr></thead><tbody>'+
   members.map(detailRow).join('')+'</tbody></table>';
  return '<li><details>'+heading+table+'</details></li>';
 }).join('');
 return '<div class="global-timing"><ul>'+bullets+'</ul></div>';
}

function globalQuotePanel(equity,items,status=''){
 const headings=[...(equity?['指数','收盘点位']:['品种','报价']),marketChangeLabel];
 const changeHeadingHelp=!equity&&items.some(r=>r.id==='ust10y')?' title="美国10年期国债收益率的变动以 bp 表示"':'';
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
  const a=displayedGlobalObservation(item);
  if(a.marketClosed)return row([esc(globalQuoteName(item)),'休市','—']);
  const unit=!equity&&num(a.value)?' <small'+(item.unit?.includes('/')?' class="compound-unit"':'')+'>'+esc(item.unit)+'</small>':'';
  const change=item.id==='ust10y'?marketChange(a.changeBp,' bp',1):marketChange(a.changePct,'%');
  const timing=item.observation&&num(a.value)&&!a.availableAt?'<span class="code">历史回查</span>':'';
  return row([esc(globalQuoteName(item)),fmt(a.value,globalPricePrecision(item.id))+unit+timing,change]);
 }
 const bodies=groups.filter(([,rows])=>rows.length).map(([label,rows])=>
  '<tbody><tr class="group"><th scope="rowgroup" colspan="3">'+esc(label)+'</th></tr>'+rows.map(quoteRow).join('')+'</tbody>').join('');
 const body=bodies?'<div class="tablebox" tabindex="0" aria-label="可滚动的数据表"><table><thead><tr>'+
  headings.map((h,i)=>'<th scope="col"'+(i===2?changeHeadingHelp:'')+'>'+h+'</th>').join('')+'</tr></thead>'+bodies+'</table></div>':empty('本期未取得报价。');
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
   const open=rows.map(displayedGlobalObservation).filter(r=>!r.marketClosed);
   const quoted=open.filter(r=>num(r.value)).length;
   if(quoted<open.length)status='<span class="daily-status">'+quoted+' / '+open.length+' 项有报价</span>';
   else if(!rows.length&&source)status=dailyStatus(source);
  }
  panels.push(globalQuotePanel(isEquity,rows,status));
 }
 if(equity||vix)add(true,equities,equity);
 if(cross)add(false,cross.rows.filter(r=>r.id!=='vix'),cross);
 return globalPanelRow(panels);
}
