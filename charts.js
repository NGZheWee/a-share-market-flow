'use strict';

let charts = [];

function splitRanking(items,flow=false,options={}){
 const known=items.filter(r=>num(r.value));
 if(!known.length)return '';
 const gain=known.filter(r=>r.value>0).sort((a,b)=>b.value-a.value);
 const loss=known.filter(r=>r.value<0).sort((a,b)=>a.value-b.value);
 const scale=Math.max(gain[0]?.value||0,-(loss[0]?.value||0));
 const flat=known.length-gain.length-loss.length, missing=items.length-known.length;
 const {limit=10,labels,showStats=true,columns,variant=''}=options;
 const pos=labels?.[0]||(flow?'净申购':'上涨'), neg=labels?.[1]||(flow?'净赎回':'下跌');
 const subtotal=rows=>rows.reduce((v,r)=>v+Number(r.value),0);
 const count=(label,rows)=>'<span>'+label+' <b>'+rows.length+'</b> 个'+(flow&&rows.length?' '+colored(subtotal(rows),' 亿'):'')+'</span>';
 const stats=count(pos,gain)+count(neg,loss)+(flat?'<span>'+(flow?'净额为零':'平盘')+' '+flat+' 个</span>':'')+
  (missing?'<span>缺数 '+missing+' 个</span>':'')+(flow?'<span>样本净额 '+colored(subtotal(known),' 亿')+'</span>':'');
 function side(label,rows,positive){
  const limitLabel=rows.length>limit?'前 '+limit+' 名':'';
  const lines=rows.slice(0,limit).map(r=>{
   const bar='<span aria-hidden="true" class="rank-track"><i style="width:'+Math.abs(r.value)/scale*100+'%"></i></span>';
   const line='<span class="rank-name">'+esc(r.name)+(r.subLabel?'<small>'+esc(r.subLabel)+'</small>':'')+'</span>'+bar+
    colored(r.value,flow?'':'%')+(r.comparison??'');
   return r.href?'<a class="rank-row" href="'+esc(r.href)+'"'+(r.href===location.hash?' data-jump="'+(flow?'step-products':'focus-detail')+'"':'')+'>'+line+'</a>':
    '<details class="rank-detail"><summary class="rank-row">'+line+'</summary><div>'+r.detail+'</div></details>';
  }).join('');
  const title='<strong>'+esc(label)+'</strong>';
  const heading=columns?'<div class="rank-title">'+title+'</div>'+
   columns.map(([name,unit])=>'<span class="rank-column">'+esc(name)+(unit?'<small>（'+esc(unit)+'）</small>':'')+'</span>').join(''):
   title+'<small>'+limitLabel+(flow?'　亿元':'')+'</small>';
  return '<div class="rank-side '+(positive?'rank-up':'rank-down')+'"><div class="rank-head">'+heading+'</div>'+
   (lines||'<small>'+(labels?'暂无记录':'无'+(flow?label+'类别':(positive?'上涨行业':'下跌行业')))+'</small>')+'</div>';
 }
 return '<div class="split-ranking'+(variant?' '+variant:'')+'">'+(showStats?'<div class="rank-stats">'+stats+'</div>':'')+'<div class="rank-grid">'+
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

const chartLineColor='#315c9f';
const chartBarColor='var(--volume-bar,#92abc9)';
const chartSignedColors=['#168663','#bd4148'];

function chartLegendButton(series,controls,action){
 const {key,label,shape='line',color,colors}=series;
 const tint=colors?'linear-gradient(90deg,'+colors[0]+' 50%,'+colors[1]+' 50%)':color;
 return '<button type="button" class="chart-key-label" aria-pressed="true" aria-controls="'+esc(controls)+'" '+action+'="'+esc(key)+'">'+
  '<i class="chart-swatch '+shape+'" style="--series-color:'+esc(tint)+'" aria-hidden="true"></i>'+esc(label)+'</button>';
}

function plot(series, opts = {}) {
 const rows = opts.primaryLine===false||opts.keepGaps?series:series.filter(p=>num(p.value));
 const primary=opts.primaryLine===false?null:{key:'value',label:opts.label||opts.title||'数值',unit:opts.unit,
  shape:opts.bars?'bar':'line',color:opts.bars?(opts.barColor||chartBarColor):chartLineColor,
  colors:opts.signedBars?(opts.barColors||chartSignedColors):null};
 const overlays=opts.lines||[];
 const stack=(opts.stack||[]).map(series=>({...series,shape:'bar'}));
 const definitions=[...(primary?[primary]:[]),...stack,...overlays];
 if(!definitions.some(line=>rows.some(row=>num(row[line.key]))))return empty('暂无可核走势。');
 const chart={rows,opts,primary,overlays,stack,definitions,hiddenSeries:new Set()};
 if(opts.rangeStart&&rows.length>1){
  const end=opts.rangeEnd?Math.max(1,rows.findLastIndex(row=>row.date<=opts.rangeEnd)):rows.length-1;
  const start=Math.min(end-1,Math.max(0,rows.findIndex(row=>row.date>=opts.rangeStart)));
  chart.range={rows,start,end};
  chart.rows=rows.slice(start,end+1);
 }
 if(opts.deriveRange)chart.rows=opts.deriveRange(chart.rows);
 const id=charts.push(chart)-1,last=chart.rows.length-1,chartId='chart-'+id;
 const sizing=opts.allDates?' style="--min-date-width:'+(rows.length*17+80)+'px"':'';
 const legend='<div class="chart-key" role="group" aria-label="图例" data-chart-legend="'+id+'">'+
  definitions.map(line=>chartLegendButton({...line,label:line===primary&&opts.legendLabel?opts.legendLabel:line.label},chartId,'data-chart-series')).join('')+'</div>';
 const floatingLabels=opts.floatingNote?'<time></time>'+definitions.map(line=>
  '<span class="chart-overlay-label" style="--point-color:'+esc(line.colors?line.colors[1]:line.color)+'"></span>').join('')+
  (opts.tooltipDetails?'<div class="chart-tooltip-details"></div>':''):'';
 return legend+'<div class="chart-wrap'+(opts.floatingNote?' floating-note':'')+'" data-chart="'+id+'" data-index="'+last+'"'+sizing+
  '><svg id="'+chartId+'" class="chart" tabindex="0" role="img" aria-label="'+esc(opts.title || '历史走势')+
  '" aria-keyshortcuts="ArrowLeft ArrowRight Home End" aria-describedby="chart-note-'+id+'" height="'+(opts.height || 180)+'"></svg>'+
  '<div class="chart-note" id="chart-note-'+id+'">'+(opts.floatingNote?floatingLabels:esc(pointLabel(chart,last)))+'</div></div>'+
  (chart.range?chartNavigator(id,chart):'');
}

function chartNavigator(id,chart){
 const {rows,start,end}=chart.range;
 const handle=(part,label)=>'<button type="button" class="chart-nav-handle" data-range-edge="'+part+
  '" role="slider" aria-label="'+esc(chart.opts.title+' '+label)+'"></button>';
 return '<div class="chart-navigator" data-chart-navigator="'+id+'"><div class="chart-nav-track">'+
  '<svg viewBox="0 0 500 24" preserveAspectRatio="none" aria-hidden="true"><path/></svg>'+
  '<button type="button" class="chart-nav-window" aria-label="'+esc(chart.opts.title+' 平移日期范围')+'"></button>'+
  handle('start','起始日期')+handle('end','结束日期')+'</div>'+
  '<div class="chart-nav-dates"><time>'+esc(rows[start].date)+'</time>'+
  (chart.opts.rangeLabel?'<span>'+esc(chart.opts.rangeLabel)+'</span>':'')+
  '<time>'+esc(rows[end].date)+'</time></div></div>';
}

function drawChartPreview(nav,chart){
 const rows=chart.opts.deriveRange?chart.opts.deriveRange(chart.range.rows):chart.range.rows;
 const series=chart.definitions.find(item=>!chart.hiddenSeries.has(item.key)&&rows.some(row=>num(row[item.key])));
 const path=nav.querySelector('path');
 if(!series){path.removeAttribute('d');return;}
 const values=rows.filter(row=>num(row[series.key])).map(row=>Number(row[series.key]));
 const min=Math.min(...values),span=Math.max(...values)-min||1;
 let move=true;
 path.setAttribute('d',rows.map((row,i)=>{
  const value=row[series.key];
  if(!num(value)){move=true;return '';}
  const command=move?'M':'L';move=false;
  return command+(i/(rows.length-1)*500).toFixed(1)+' '+(22-(value-min)/span*20).toFixed(1);
 }).join(' '));
}

function syncChartNavigator(nav,chart){
 const {rows,start,end}=chart.range,last=rows.length-1;
 nav.style.setProperty('--range-start',start/last*100+'%');
 nav.style.setProperty('--range-end',end/last*100+'%');
 for(const edge of nav.querySelectorAll('[data-range-edge]')){
  const first=edge.dataset.rangeEdge==='start',index=first?start:end;
  edge.setAttribute('aria-valuemin',first?0:start+1);
  edge.setAttribute('aria-valuemax',first?end-1:last);
  edge.setAttribute('aria-valuenow',index);
  edge.setAttribute('aria-valuetext',rows[index].date);
 }
 const [from,to]=nav.querySelectorAll('time');
 from.textContent=rows[start].date;
 to.textContent=rows[end].date;
}

function setChartRange(nav,start,end){
 const chart=charts[Number(nav.dataset.chartNavigator)],range=chart.range;
 if(range.start===start&&range.end===end)return;
 Object.assign(range,{start,end});
 chart.rows=range.rows.slice(start,end+1);
 if(chart.opts.deriveRange)chart.rows=chart.opts.deriveRange(chart.rows);
 const wrap=nav.previousElementSibling;
 wrap.removeAttribute('data-inspecting');
 wrap.dataset.index=chart.rows.length-1;
 chart.width=0;
 drawChart(wrap.querySelector('.chart'));
 syncChartNavigator(nav,chart);
}

function shiftChartRange(nav,start,end,offset){
 const {rows}=charts[Number(nav.dataset.chartNavigator)].range;
 const movement=Math.max(-start,Math.min(rows.length-1-end,offset));
 setChartRange(nav,start+movement,end+movement);
}

let navigatorDrag;
content.addEventListener('pointerdown',event=>{
 const track=event.target.closest('.chart-nav-track');
 if(!track||!event.isPrimary||event.button!==0)return;
 const nav=track.closest('.chart-navigator'),{start,end,rows}=charts[Number(nav.dataset.chartNavigator)].range;
 const part=event.target.dataset.rangeEdge;
 const {left,width}=track.getBoundingClientRect();
 const index=(event.clientX-left)/width*(rows.length-1);
 if(!part&&!event.target.closest('.chart-nav-window')){
  shiftChartRange(nav,start,end,Math.round(index-(start+end)/2));
  return;
 }
 navigatorDrag={nav,start,end,part,index,left,width,last:rows.length-1,id:event.pointerId};
 track.setPointerCapture(event.pointerId);
});
content.addEventListener('pointermove',event=>{
 const drag=navigatorDrag;
 if(!drag||event.pointerId!==drag.id)return;
 const {nav,start,end,part,index,left,width,last}=drag;
 const offset=Math.round((event.clientX-left)/width*last-index);
 if(part==='start')setChartRange(nav,Math.max(0,Math.min(end-1,start+offset)),end);
 else if(part==='end')setChartRange(nav,start,Math.max(start+1,Math.min(last,end+offset)));
 else shiftChartRange(nav,start,end,offset);
});
for(const eventName of ['pointerup','pointercancel','lostpointercapture'])content.addEventListener(eventName,event=>{
 if(event.pointerId===navigatorDrag?.id)navigatorDrag=null;
});
content.addEventListener('keydown',event=>{
 const nav=event.target.closest('.chart-navigator');
 if(!nav||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
 event.preventDefault();
 const {start,end,rows}=charts[Number(nav.dataset.chartNavigator)].range,last=rows.length-1;
 const offset={ArrowLeft:-1,ArrowRight:1,Home:-last,End:last}[event.key];
 const edge=event.target.dataset.rangeEdge;
 if(edge==='start')setChartRange(nav,Math.max(0,Math.min(end-1,start+offset)),end);
 else if(edge==='end')setChartRange(nav,start,Math.max(start+1,Math.min(last,end+offset)));
 else shiftChartRange(nav,start,end,offset);
});

function chartSeriesLabel(chart,row,line){
 const value=row[line.key],unit=line.unit||chart.opts.unit;
 return line.label+' '+(num(value)?fmt(value,chart.opts.precision??2)+(unit?' '+unit:''):'—');
}

function pointLabel(chart, i) {
 const row=chart.rows[i];
 if(chart.hiddenSeries.size===chart.definitions.length)return '';
 const labels=chart.definitions.filter(line=>!chart.hiddenSeries.has(line.key)&&num(row[line.key]));
 return [row.displayDate||row.date,...labels.map(line=>chartSeriesLabel(chart,row,line)),row.tip].filter(Boolean).join('　');
}

function referenceStroke(ref) {
 return 'stroke="'+esc(ref.color)+'" stroke-width="2.5"'+(ref.dash?' stroke-dasharray="'+esc(ref.dash)+'"':'');
}

function symmetricChartScale(values){
 const bound=Math.max(1,...values.map(Math.abs));
 const power=10**Math.floor(Math.log10(bound/2));
 const step=([1,2,2.5,5,10].find(tick=>2*tick*power>=bound)||10)*power;
 return {lo:-2*step,hi:2*step,labels:[-2,-1,0,1,2].map(i=>fmt(i*step,step<1?2:0))};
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
 const {rows,opts,primary,overlays,stack,hiddenSeries}=chart;
 const h=opts.height||180,refs=(opts.refs||[]).filter(r=>num(r.value));
 const lineValues=lines=>lines.flatMap(series=>rows.filter(r=>num(r[series.key])).map(r=>Number(r[series.key])));
 const leftSeries=chart.definitions.filter(series=>!series.axis||series.axis==='left');
 const stackSum=(row,series)=>series.reduce((total,line)=>total+(num(row[line.key])?Number(row[line.key]):0),0);
 const stackTotals=stack.length?rows.map(row=>stackSum(row,stack)):[];
 const values=[...lineValues(leftSeries),...refs.map(r=>Number(r.value)),...stackTotals];
 const showPrimary=primary&&!hiddenSeries.has(primary.key);
 const showLeft=refs.length||leftSeries.some(series=>!hiddenSeries.has(series.key));
 const showRight=overlays.some(series=>series.axis==='right'&&!hiddenSeries.has(series.key));
 const {lo,hi,labels:tickLabels}=opts.centerZero?symmetricChartScale(values):
  chartScale(values.length?values:[0],opts.bars||stack.length>0,opts.axisPrecision);
 const rightValues=lineValues(overlays.filter(series=>series.axis==='right'));
 const rightScale=rightValues.length?(opts.centerZero?symmetricChartScale(rightValues):chartScale(rightValues,false)):null;
 const independentValues=lineValues(overlays.filter(series=>series.axis==='independent'));
 const independentScale=independentValues.length?chartScale(independentValues,true):null;
 const [leftTitle,rightTitle]=opts.axisTitles||[];
 const axisWidth=labels=>10+Math.max(...labels.map(s=>s.length))*7.1;
 const [leftGutter=0,rightGutter=0]=opts.axisGutters||[];
 const left=Math.max(leftGutter,axisWidth(tickLabels));
 const right=w-Math.max(rightGutter,rightScale?axisWidth(rightScale.labels):21);
 const top=leftTitle||(rightScale&&rightTitle)?30:12;
 const step=(right-left)/rows.length, verticalDates=opts.allDates&&step<44;
 const bottom=h-(verticalDates?44:23);
 const x=i=>left+(i+.5)*step, y=v=>top+(hi-v)/(hi-lo)*(bottom-top);
 const scalePosition=(v,scale)=>top+(scale.hi-v)/(scale.hi-scale.lo)*(bottom-top);
 const yRight=v=>scalePosition(v,rightScale);
 const yIndependent=v=>scalePosition(v,independentScale);
 Object.assign(chart,{x,y,left,right});
 const coord = n => Number(n).toFixed(2);
 const line = (a,b,c,d,style) => '<line x1="'+coord(a)+'" y1="'+coord(b)+'" x2="'+coord(c)+'" y2="'+coord(d)+'" '+style+'/>';
 let svgBody = tickLabels.map((label,i) => {
  const cy=bottom-(bottom-top)*i/(tickLabels.length-1);
  const leftLabel=showLeft?'<text class="left-axis-tick" x="'+(left-7)+'" y="'+coord(cy+4)+'" text-anchor="end">'+label+'</text>':'';
  const rightLabel=rightScale&&showRight?'<text class="right-axis-tick" x="'+(right+7)+'" y="'+coord(cy+4)+'">'+rightScale.labels[i]+'</text>':'';
  const stroke=opts.centerZero&&i===(tickLabels.length-1)/2?'#a7b4c5':'#e0e6ee';
  return line(left,cy,right,cy,'stroke="'+stroke+'"')+leftLabel+rightLabel;
 }).join('');
 if(showLeft&&leftTitle)svgBody+='<text class="left-axis-title" x="4" y="14">'+esc(leftTitle)+'</text>';
 if(rightScale&&showRight&&rightTitle)svgBody+='<text class="right-axis-title" x="'+(w-4)+'" y="14" text-anchor="end">'+esc(rightTitle)+'</text>';
 const positions={right:yRight,independent:yIndependent};
 const visible=chart.definitions.filter(series=>!hiddenSeries.has(series.key));
 if (showPrimary&&opts.bars) {
  svgBody += rows.map((p,i) => {
   const value = +p.value;
   if (!num(p.value)||value===0) return '';
   const color=primary.colors?primary.colors[Number(value>=0)]:
    (i===rows.length-1&&!opts.timeTicks&&!opts.barColor?'#284f91':primary.color);
   return '<rect x="'+coord(x(i)-step*.33)+'" y="'+coord(Math.min(y(value),y(0)))+'" width="'+coord(step*.66)+'" height="'+coord(Math.abs(y(value)-y(0)))+'" fill="'+color+'"/>';
  }).join('');
  if (lo < 0 && hi > 0 && !opts.centerZero) svgBody += line(left,y(0),right,y(0),'stroke="#67768b"');
 }
 const visibleStack=stack.filter(series=>!hiddenSeries.has(series.key));
 visibleStack.forEach((series,j)=>{
  svgBody+=rows.map((row,i)=>{
   const value=row[series.key];
   if(!num(value)||value<=0)return '';
   const base=stackSum(row,visibleStack.slice(0,j)),top=y(base+Number(value));
   return '<rect data-series="'+esc(series.key)+'" x="'+coord(x(i)-step*.33)+'" y="'+coord(top)+
    '" width="'+coord(step*.66)+'" height="'+coord(y(base)-top)+'" fill="'+esc(series.color)+'"/>';
  }).join('');
 });
 for(const series of visible.filter(line=>line.shape!=='bar')){
  const position=positions[series.axis]||y;
  let move=true;
  const path=rows.map((row,i)=>{
   if(!num(row[series.key])){move=true;return '';}
   const command=move?'M':'L';move=false;
   return command+coord(x(i))+' '+coord(position(row[series.key]));
  }).join(' ');
  svgBody+='<path data-series="'+esc(series.key)+'" d="'+path+'" fill="none" stroke="'+esc(series.color)+
   '" stroke-width="'+(series===primary?'2.3':'1.8')+'"/>';
  if(rows.length===1&&num(rows[0][series.key]))svgBody+='<circle cx="'+coord(x(0))+'" cy="'+
   coord(position(rows[0][series.key]))+'" r="3" fill="'+esc(series.color)+'"/>';
 }
 if(showPrimary&&opts.extrema&&rows.length>1){
  for(const [name,prefer] of [['高',(a,b)=>a>b],['低',(a,b)=>a<b]]){
   const i=rows.reduce((best,r,j)=>prefer(r.value,rows[best].value)?j:best,0),cx=x(i),cy=y(rows[i].value);
   const dx=cx>right-36?-12:9,dy=name==='高'?12:-5;
   svgBody+='<circle cx="'+coord(cx)+'" cy="'+coord(cy)+'" r="3" fill="#315c9f"/><text x="'+coord(cx+dx)+'" y="'+coord(cy+dy)+'">'+name+'</text>';
  }
 }
 for (const ref of refs) svgBody += line(left,y(ref.value),right,y(ref.value),'class="ref-'+esc(ref.key)+'" '+referenceStroke(ref));
 const ticks = opts.allDates?rows.length:Math.max(2,Math.min(rows.length,Math.floor((right-left)/70)+1));
 const timeLabels=w<460?['09:30','11:30','15:00']:['09:30','10:00','10:30','11:00','11:30','13:30','14:00','14:30','15:00'];
 const indices=opts.timeTicks?rows.flatMap((row,i)=>timeLabels.includes(row.date)?[i]:[]):
  new Set(Array.from({length:ticks},(_,j)=>Math.round(j*(rows.length-1)/Math.max(1,ticks-1))));
 const dateOffset=opts.yearTicks&&rows[0].date.slice(0,4)!==rows.at(-1).date.slice(0,4)?2:5;
 for (const i of indices) {
  const position=verticalDates?'transform="translate('+coord(x(i))+','+(bottom+5)+') rotate(-90)" y="4" text-anchor="end"':
   'x="'+coord(x(i))+'" y="'+(h-4)+'" text-anchor="middle"';
  svgBody += '<text class="date-tick" '+position+'>'+esc(rows[i].tick||String(rows[i].date).slice(opts.timeTicks?0:dateOffset))+'</text>';
 }
 svg.setAttribute('viewBox','0 0 '+w+' '+h);
 chart.markers=visible.map(series=>{
  const j=visibleStack.indexOf(series);
  const position=j<0?positions[series.axis]||y:(_value,row)=>y(stackSum(row,visibleStack.slice(0,j+1)));
  return {series,position};
 });
 const marker=({series})=>series.shape==='bar'?'<circle r="3.4" fill="'+
  esc(series.colors?'var(--point-color)':series.color)+'" stroke="white" stroke-width="1.5"/>':
  '<circle r="3.4" fill="white" stroke="'+esc(series.color)+'" stroke-width="1.5"/>';
 svg.innerHTML=svgBody+(visible.length?'<g class="point" aria-hidden="true">'+
  line(0,top,0,bottom,'stroke="#596b84" stroke-dasharray="3 3"')+chart.markers.map(marker).join('')+'</g>':'');
 showPoint(el, Number(el.dataset.index),true);
}

function showPoint(el, index, reveal=false) {
 const chart=charts[Number(el.dataset.chart)];
 if (!chart?.x) return;
 const i=Math.max(0,Math.min(chart.rows.length-1,index)),marker=el.querySelector('.point');
 if(!marker)return;
 const {opts}=chart,row=chart.rows[i];
 el.dataset.index=i;
 marker.setAttribute('transform','translate('+chart.x(i)+' 0)');
 let anchor=null;
 marker.querySelectorAll('circle').forEach((circle,j)=>{
  const {series,position}=chart.markers[j],value=row[series.key];
  circle.style.visibility=num(value)?'':'hidden';
  if(!num(value))return;
  const cy=position(value,row);
  if(anchor===null)anchor=cy;
  circle.setAttribute('cy',cy);
  if(series.colors)circle.style.setProperty('--point-color',series.colors[Number(value>=0)]);
 });
 if(reveal&&opts.allDates&&el.scrollWidth>el.clientWidth){
  const x=chart.x(i),margin=22;
  if(x-margin<el.scrollLeft)el.scrollLeft=x-margin;
  else if(x+margin>el.scrollLeft+el.clientWidth)el.scrollLeft=x+margin-el.clientWidth;
 }
 const note=el.querySelector('.chart-note');
 if(!opts.floatingNote){note.textContent=pointLabel(chart,i);return;}
 note.firstElementChild.textContent=row.displayDate||row.date;
 for(const [j,series] of chart.definitions.entries()){
  const label=note.children[j+1];
  label.hidden=chart.hiddenSeries.has(series.key);
  label.textContent=chartSeriesLabel(chart,row,series);
  if(series.colors&&num(row[series.key]))label.style.setProperty('--point-color',series.colors[Number(row[series.key]>=0)]);
 }
 if(opts.tooltipDetails){
  const details=note.querySelector('.chart-tooltip-details');
  details.hidden=chart.hiddenSeries.has('value');
  details.textContent=opts.tooltipDetails(row).join('\n');
 }
 if(!el.hasAttribute('data-inspecting'))return;
 const x=chart.x(i),y=anchor===null?0:anchor*el.querySelector('svg').clientHeight/(opts.height||180);
 const min=el.scrollLeft+4, max=el.scrollLeft+el.clientWidth-note.offsetWidth-4;
 note.style.left=Math.max(min,Math.min(max,x+12<=max?x+12:x-note.offsetWidth-12))+'px';
 note.style.top=Math.max(4,Math.min(el.clientHeight-note.offsetHeight-4,y+12))+'px';
}

const chartSizer = new ResizeObserver(items => { for (const item of items) drawChart(item.target); });
function mountCharts() {
 chartSizer.disconnect();
 content.querySelectorAll('.chart').forEach(svg => {drawChart(svg); chartSizer.observe(svg);});
 content.querySelectorAll('.chart-navigator').forEach(nav=>{
  const chart=charts[Number(nav.dataset.chartNavigator)];
  drawChartPreview(nav,chart);
  syncChartNavigator(nav,chart);
 });
}
content.addEventListener('click',event=>{
 const button=event.target.closest('[data-chart-series]');
 if(!button)return;
 const legend=button.closest('[data-chart-legend]'),wrap=legend.nextElementSibling;
 const chart=charts[Number(legend.dataset.chartLegend)],key=button.dataset.chartSeries;
 const hide=!chart.hiddenSeries.has(key);
 if(hide)chart.hiddenSeries.add(key);
 else chart.hiddenSeries.delete(key);
 button.setAttribute('aria-pressed',String(!hide));
 wrap.toggleAttribute('data-series-hidden',chart.hiddenSeries.size===chart.definitions.length);
 if(wrap.hasAttribute('data-series-hidden')){
  wrap.removeAttribute('data-inspecting');
  if(!chart.opts.floatingNote)wrap.querySelector('.chart-note').textContent='';
 }
 chart.width=0;
 drawChart(wrap.querySelector('svg'));
 if(chart.range)drawChartPreview(wrap.nextElementSibling,chart);
});
function chartPointer(event) {
 const svg = event.target.closest('.chart');
 if (!svg) return;
 const el=svg.parentElement, chart=charts[Number(el.dataset.chart)];
 if (!chart?.width||el.hasAttribute('data-series-hidden')) return;
 if(chart.opts.floatingNote){
  if(!event.isPrimary)return;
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
  if(floating.hasAttribute('data-series-hidden'))return;
 }
 if (!e.target.matches('.chart') || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
 e.preventDefault();
 floating?.setAttribute('data-inspecting','');
 const el=e.target.parentElement, last=charts[Number(el.dataset.chart)].rows.length-1;
 const i=Number(el.dataset.index);
 showPoint(el, {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:last}[e.key],true);
});
