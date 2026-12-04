'use strict';

let charts = [];

function splitRanking(items,flow=false){
 const known=items.filter(r=>num(r.value));
 if(!known.length)return '';
 const gain=known.filter(r=>r.value>0).sort((a,b)=>b.value-a.value);
 const loss=known.filter(r=>r.value<0).sort((a,b)=>a.value-b.value);
 const scale=Math.max(gain[0]?.value||0,-(loss[0]?.value||0));
 const flat=known.length-gain.length-loss.length, missing=items.length-known.length;
 const pos=flow?'净申购':'上涨', neg=flow?'净赎回':'下跌';
 const subtotal=rows=>rows.reduce((v,r)=>v+Number(r.value),0);
 const count=(label,rows)=>'<span>'+label+' <b>'+rows.length+'</b> 个'+(flow&&rows.length?' '+colored(subtotal(rows),' 亿'):'')+'</span>';
 const stats=count(pos,gain)+count(neg,loss)+(flat?'<span>'+(flow?'净额为零':'平盘')+' '+flat+' 个</span>':'')+
  (missing?'<span>缺数 '+missing+' 个</span>':'')+(flow?'<span>样本净额 '+colored(subtotal(known),' 亿')+'</span>':'');
 function side(label,rows,positive){
  const lines=rows.slice(0,10).map(r=>{
   const bar='<span aria-hidden="true" class="rank-track"><i style="width:'+Math.abs(r.value)/scale*100+'%"></i></span>';
   const line='<span class="rank-name">'+esc(r.name)+'</span>'+bar+colored(r.value,flow?'':'%');
   return r.href?'<a class="rank-row" href="'+esc(r.href)+'"'+(r.href===location.hash?' data-jump="'+(flow?'step-products':'focus-detail')+'"':'')+'>'+line+'</a>':
    '<details class="rank-detail"><summary class="rank-row">'+line+'</summary><div>'+r.detail+'</div></details>';
  }).join('');
  return '<div class="rank-side '+(positive?'rank-up':'rank-down')+'"><div class="rank-head"><strong>'+label+'</strong><small>'+
   (rows.length>10?'前 10 名':'')+(flow?'　亿元':'')+'</small></div>'+(lines||'<small>无'+(flow?label+'类别':(positive?'上涨行业':'下跌行业'))+'</small>')+'</div>';
 }
 return '<div class="split-ranking"><div class="rank-stats">'+stats+'</div><div class="rank-grid">'+
  side(flow?pos:'领涨',gain,true)+side(flow?neg:'领跌',loss,false)+'</div></div>';
}
function industryRanking(rows,primary){
 return splitRanking(rows.map(r=>{
  const value=r.changePct??r.change;
  if(primary)return {name:r.name,value,href:routeHash('industry',state.view,{...state,industryCode:r.code,section:''})};
  const detail=[r.parentName&&esc(r.parentName),'收盘 '+fmt(r.close??r.history?.at(-1)?.close)+' 点',
   '近 5 日 '+colored(r.fivePct??r.change5,'%'),(r.sourceUrl||r.source)&&link('行业原表',r.sourceUrl||r.source)].filter(Boolean).join(' · ');
  return {name:r.name,value,detail};
 }));
}
function etfRanking(groups){
 return splitRanking(groups.map(g=>({name:g.category,value:g.flow,href:routeHash('etf',state.view,{
  ...state,section:'products',etfSubgroup:g.category,etfPage:1,etfCode:null,etfQuery:''})})),true);
}

function plot(series, opts = {}) {
 const rows = series.filter(p => num(p.value));
 if (!rows.length) return empty('暂无可核走势。');
 const id = charts.push({rows, opts}) - 1;
 const last = rows.length - 1;
 const sizing=opts.allDates?' style="--min-date-width:'+(rows.length*17+80)+'px"':'';
 const floatingLabels=opts.floatingNote?'<time></time><span></span>'+
  (opts.lines||[]).map(line=>'<span class="chart-overlay-label" style="--point-color:'+esc(line.color)+'"></span>').join(''):'';
 return '<div class="chart-wrap'+(opts.floatingNote?' floating-note':'')+'" data-chart="'+id+'" data-index="'+last+'"'+sizing+'><svg class="chart" tabindex="0" role="img" aria-label="'+
  esc(opts.title || '历史走势')+'" aria-keyshortcuts="ArrowLeft ArrowRight Home End" aria-describedby="chart-note-'+id+'" height="'+(opts.height || 180)+'"></svg>'+
  '<div class="chart-note" id="chart-note-'+id+'">'+(opts.floatingNote?floatingLabels:esc(pointLabel(charts[id],last)))+'</div></div>';
}

function pointLabel(chart, i) {
 const {rows,opts} = chart;
 const overlays=(opts.lines||[]).filter(line=>num(rows[i][line.key])).map(line=>line.label+' '+fmt(rows[i][line.key])+' '+(opts.unit||''));
 return [rows[i].date,(opts.label||'')+' '+fmt(rows[i].value,opts.precision??2)+' '+(opts.unit||''),...overlays,rows[i].tip].filter(Boolean).join('　');
}

function referenceStroke(ref) {
 return 'stroke="'+esc(ref.color)+'" stroke-width="2.5"'+(ref.dash?' stroke-dasharray="'+esc(ref.dash)+'"':'');
}

function chartScale(values,includeZero,precision=0){
 let lo=Math.min(...values),hi=Math.max(...values);
 if(includeZero){lo=Math.min(0,lo);hi=Math.max(0,hi);}
 else{
  const pad=(hi-lo)*.08||Math.max(.001,Math.abs(hi)*.01);
  lo-=pad;hi+=pad;
 }
 if(hi===lo)hi=lo+1;
 const tick=(hi-lo)/3,digits=Math.min(8,Math.max(precision,-Math.floor(Math.log10(tick))));
 return {lo,hi,labels:Array.from({length:4},(_,i)=>fmt(lo+i*tick,digits))};
}

function drawChart(svg) {
 const el = svg.parentElement, chart = charts[Number(el.dataset.chart)];
 if (!chart) return;
 const w = Math.round(svg.getBoundingClientRect().width);
 if (!w || (chart.width === w && svg.childElementCount)) return;
 chart.width = w;
 const {rows,opts} = chart, h = opts.height || 180, refs = (opts.refs || []).filter(r => num(r.value));
 const overlays=opts.lines||[];
 const lineValues=lines=>lines.flatMap(series=>rows.filter(r=>num(r[series.key])).map(r=>Number(r[series.key])));
 const values=[...rows.map(p=>Number(p.value)),...refs.map(r=>Number(r.value)),
  ...lineValues(overlays.filter(series=>series.axis!=='right'))];
 const {lo,hi,labels:tickLabels}=chartScale(values,opts.bars,opts.axisPrecision);
 const rightValues=lineValues(overlays.filter(series=>series.axis==='right'));
 const rightScale=rightValues.length?chartScale(rightValues,false):null;
 const axisWidth=labels=>10+Math.max(...labels.map(s=>s.length))*7.1;
 const left=axisWidth(tickLabels), right=w-(rightScale?axisWidth(rightScale.labels):21),top=12;
 const step=(right-left)/rows.length, verticalDates=opts.allDates&&step<44;
 const bottom=h-(verticalDates?44:23);
 const x=i=>left+(i+.5)*step, y=v=>top+(hi-v)/(hi-lo)*(bottom-top);
 const yRight=v=>top+(rightScale.hi-v)/(rightScale.hi-rightScale.lo)*(bottom-top);
 Object.assign(chart,{x,y,left,right});
 const coord = n => Number(n).toFixed(2);
 const line = (a,b,c,d,style) => '<line x1="'+coord(a)+'" y1="'+coord(b)+'" x2="'+coord(c)+'" y2="'+coord(d)+'" '+style+'/>';
 let svgBody = tickLabels.map((label,i) => {
  const cy=bottom-(bottom-top)*i/3;
  const rightLabel=rightScale?'<text class="right-axis-tick" x="'+(right+7)+'" y="'+coord(cy+4)+'">'+rightScale.labels[i]+'</text>':'';
  return line(left,cy,right,cy,'stroke="#e0e6ee"')+
   '<text class="left-axis-tick" x="'+(left-7)+'" y="'+coord(cy+4)+'" text-anchor="end">'+label+'</text>'+rightLabel;
 }).join('');
 if (opts.bars) {
  svgBody += rows.map((p,i) => {
   const value = +p.value;
   if (value === 0) return '';
   const color = opts.signedBars ? (value < 0 ? '#168663' : '#bd4148') : (i===rows.length-1 ? '#284f91' : 'var(--volume-bar,#92abc9)');
   return '<rect x="'+coord(x(i)-step*.33)+'" y="'+coord(Math.min(y(value),y(0)))+'" width="'+coord(step*.66)+'" height="'+coord(Math.abs(y(value)-y(0)))+'" fill="'+color+'"/>';
  }).join('');
  if (lo < 0 && hi > 0) svgBody += line(left,y(0),right,y(0),'stroke="#67768b"');
 } else {
  const path = rows.map((p,i)=>(i?'L':'M')+coord(x(i))+' '+coord(y(+p.value))).join(' ');
  svgBody += '<path d="'+path+'" fill="none" stroke="#315c9f" stroke-width="2.3"/>';
  if(rows.length===1)svgBody+='<circle cx="'+coord(x(0))+'" cy="'+coord(y(rows[0].value))+'" r="3" fill="#315c9f"/>';
 }
 for(const overlay of overlays){
  const position=overlay.axis==='right'?yRight:y;
  let move=true,path='';
  rows.forEach((r,i)=>{if(!num(r[overlay.key])){move=true;return;}path+=(move?'M':'L')+coord(x(i))+' '+coord(position(r[overlay.key]));move=false;});
  svgBody+='<path d="'+path+'" fill="none" stroke="'+esc(overlay.color)+'" stroke-width="1.8"/>';
  if(rows.length===1&&num(rows[0][overlay.key]))svgBody+='<circle cx="'+coord(x(0))+'" cy="'+coord(position(rows[0][overlay.key]))+'" r="3" fill="'+esc(overlay.color)+'"/>';
 }
 if(opts.extrema&&rows.length>1){
  for(const [name,prefer] of [['高',(a,b)=>a>b],['低',(a,b)=>a<b]]){
   const i=rows.reduce((best,r,j)=>prefer(r.value,rows[best].value)?j:best,0),cx=x(i),cy=y(rows[i].value);
   const dx=cx>right-36?-12:9,dy=name==='高'?12:-5;
   svgBody+='<circle cx="'+coord(cx)+'" cy="'+coord(cy)+'" r="3" fill="#315c9f"/><text x="'+coord(cx+dx)+'" y="'+coord(cy+dy)+'">'+name+'</text>';
  }
 }
 for (const ref of refs) svgBody += line(left,y(ref.value),right,y(ref.value),'class="ref-'+esc(ref.key)+'" '+referenceStroke(ref));
 const ticks = opts.allDates?rows.length:Math.max(2,Math.min(rows.length,Math.floor((right-left)/70)+1));
 const indices=new Set(Array.from({length:ticks},(_,j)=>Math.round(j*(rows.length-1)/Math.max(1,ticks-1))));
 const dateOffset=opts.yearTicks&&rows[0].date.slice(0,4)!==rows.at(-1).date.slice(0,4)?2:5;
 for (const i of indices) {
  const position=verticalDates?'transform="translate('+coord(x(i))+','+(bottom+5)+') rotate(-90)" y="4" text-anchor="end"':
   'x="'+coord(x(i))+'" y="'+(h-4)+'" text-anchor="middle"';
  svgBody += '<text class="date-tick" '+position+'>'+esc(String(rows[i].date).slice(dateOffset))+'</text>';
 }
 svg.setAttribute('viewBox','0 0 '+w+' '+h);
 svg.innerHTML = svgBody+'<g class="point" aria-hidden="true">'+line(0,top,0,bottom,'stroke="#596b84" stroke-dasharray="3 3"')+
  '<circle r="3.4" fill="#254d9a" stroke="white" stroke-width="1.5"/></g>';
 showPoint(el, Number(el.dataset.index),true);
}

function showPoint(el, index, reveal=false) {
 const chart=charts[Number(el.dataset.chart)];
 if (!chart?.x) return;
 const i=Math.max(0,Math.min(chart.rows.length-1,index)), marker=el.querySelector('.point');
 if (!marker) return;
 el.dataset.index=i;
 marker.setAttribute('transform','translate('+chart.x(i)+' 0)');
 marker.querySelector('circle').setAttribute('cy',chart.y(+chart.rows[i].value));
 if(reveal&&chart.opts.allDates&&el.scrollWidth>el.clientWidth){
  const x=chart.x(i), margin=22;
  if(x-margin<el.scrollLeft)el.scrollLeft=x-margin;
  else if(x+margin>el.scrollLeft+el.clientWidth)el.scrollLeft=x+margin-el.clientWidth;
 }
 const note=el.querySelector('.chart-note');
 if(!chart.opts.floatingNote){note.textContent=pointLabel(chart,i);return;}
 const row=chart.rows[i];
 note.firstElementChild.textContent=row.date;
 note.children[1].textContent=chart.opts.label+' '+fmt(row.value)+' '+chart.opts.unit;
 for(const [j,series] of (chart.opts.lines||[]).entries()){
  note.children[j+2].textContent=series.label+' '+(num(row[series.key])?fmt(row[series.key])+' '+chart.opts.unit:'—');
 }
 if(!el.hasAttribute('data-inspecting'))return;
 const x=chart.x(i), y=chart.y(row.value)*el.querySelector('svg').clientHeight/(chart.opts.height||180);
 const min=el.scrollLeft+4, max=el.scrollLeft+el.clientWidth-note.offsetWidth-4;
 note.style.left=Math.max(min,Math.min(max,x+12<=max?x+12:x-note.offsetWidth-12))+'px';
 note.style.top=Math.max(4,Math.min(el.clientHeight-note.offsetHeight-4,y+12))+'px';
}

const chartSizer = new ResizeObserver(items => { for (const item of items) drawChart(item.target); });
function mountCharts() {
 chartSizer.disconnect();
 content.querySelectorAll('.chart').forEach(svg => {drawChart(svg); chartSizer.observe(svg);});
}
function chartPointer(event) {
 const svg = event.target.closest('.chart');
 if (!svg) return;
 const el=svg.parentElement, chart=charts[Number(el.dataset.chart)];
 if (!chart?.width) return;
 if(chart.opts.floatingNote){
  if(el.closest('.hide-amount')||!event.isPrimary)return;
  if(event.pointerType==='touch'&&event.type==='pointerdown'){
   svg.setPointerCapture(event.pointerId);
   chart.dragX=event.clientX;
   chart.dragScroll=el.scrollLeft;
  }
  el.setAttribute('data-inspecting','');
  if(event.pointerType==='touch'&&event.type==='pointermove'){
   const bounds=el.getBoundingClientRect(), travel=el.scrollWidth-el.clientWidth;
   if(event.clientX<=bounds.left+16)el.scrollLeft=0;
   else if(event.clientX>=bounds.right-16)el.scrollLeft=travel;
   else el.scrollLeft=chart.dragScroll+(event.clientX-chart.dragX)*travel/el.clientWidth;
  }
 }
 const local = event.clientX - svg.getBoundingClientRect().left;
 showPoint(el, Math.floor((local-chart.left)/(chart.right-chart.left)*chart.rows.length));
}
content.addEventListener('pointerdown',chartPointer);
content.addEventListener('pointermove',chartPointer);
content.addEventListener('pointerout',e=>{
 const el=e.target.closest('.floating-note');
 if(el&&e.pointerType!=='touch'&&!el.contains(e.relatedTarget))el.removeAttribute('data-inspecting');
});
document.addEventListener('pointerdown',e=>{
 for(const el of content.querySelectorAll('.floating-note[data-inspecting]')){
  if(!el.contains(e.target))el.removeAttribute('data-inspecting');
 }
});
content.addEventListener('focusout',e=>e.target.closest('.floating-note')?.removeAttribute('data-inspecting'));
content.addEventListener('pointercancel',e=>e.target.closest('.floating-note')?.removeAttribute('data-inspecting'));
content.addEventListener('keydown', e => {
 const floating=e.target.closest('.floating-note');
 if(floating){
  if(e.key==='Escape'){floating.removeAttribute('data-inspecting');return;}
  if(floating.closest('.hide-amount'))return;
 }
 if (!e.target.matches('.chart') || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
 e.preventDefault();
 floating?.setAttribute('data-inspecting','');
 const el=e.target.parentElement, last=charts[Number(el.dataset.chart)].rows.length-1;
 const i=Number(el.dataset.index);
 showPoint(el, {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:last}[e.key],true);
});
