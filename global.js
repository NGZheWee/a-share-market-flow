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

function globalQuotePanel(equity,items,status=''){
 const headings=equity?['指数','收盘（点）','涨跌幅']:['品种','报价','涨跌'];
 let previousGroup='',lines='';
 for(const item of items){
  const a=item.observation||item;
  const group=item.region==='美国'?'美国':'亚洲';
  if(equity&&group!==previousGroup){
   lines+='<tr class="group"><th scope="rowgroup" colspan="3">'+group+'</th></tr>';
   previousGroup=group;
  }
  const region=equity&&group!=='美国'?'<span class="code">'+esc(item.region)+'</span>':'';
  const unit=!equity&&num(a.value)?' <small>'+esc(item.unit)+'</small>':'';
  const change=item.id==='ust10y'?colored(a.changeBp,' bp',1):colored(a.changePct,'%');
  const timing=item.observation&&num(a.value)&&!a.availableAt?'<span class="code">历史回查</span>':'';
  lines+=row([esc(item.name)+region,fmt(a.value,globalPricePrecision(item.id))+unit+timing,change]);
 }
 const id=equity?'global-equity':'global-cross';
 return panel(marketTitles[id],lines?table(headings,lines):empty('本期未取得报价。'),status,'global-'+(equity?'global-equity':'cross-market'));
}

function renderGlobalPanels(g){
 return globalPanelRow((g?.sections||[]).map(s=>globalQuotePanel(s.id==='global-equity',s.rows)));
}
