'use strict';

let charts = [];

function plot(series, opts = {}) {
 const rows = series.filter(p => num(p.value));
 if (!rows.length) return empty('暂无可核走势。');
 const id = charts.push({rows, opts}) - 1;
 const last = rows.length - 1;
 return '<div class="chart-wrap" data-chart="'+id+'" data-index="'+last+'"><svg class="chart" tabindex="0" role="img" aria-label="'+
  esc(opts.title || '历史走势')+'" aria-keyshortcuts="ArrowLeft ArrowRight Home End" aria-describedby="chart-note-'+id+'" height="'+(opts.height || 180)+'"></svg>'+
  '<div class="chart-note" id="chart-note-'+id+'">'+esc(pointLabel(charts[id],last))+'</div></div>';
}

function pointLabel(chart, i) {
 const {rows,opts} = chart;
 return rows[i].date+'　'+(opts.label || '')+' '+fmt(rows[i].value,opts.precision ?? 2)+' '+(opts.unit || '');
}

function drawChart(svg) {
 const el = svg.parentElement, chart = charts[Number(el.dataset.chart)];
 if (!chart) return;
 const w = Math.round(svg.getBoundingClientRect().width);
 if (!w || (chart.width === w && svg.childElementCount)) return;
 chart.width = w;
 const {rows,opts} = chart, h = opts.height || 180, refs = (opts.refs || []).filter(r => num(r.value));
 const values = [...rows.map(p => +p.value), ...refs.map(r => +r.value)];
 let lo = Math.min(...values), hi = Math.max(...values);
 if (opts.bars) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
 else {const pad = (hi-lo)*.08 || Math.max(.001, Math.abs(hi)*.01); lo -= pad; hi += pad;}
 if (hi === lo) hi = lo + 1;
 const tick = (hi-lo)/3, digits = Math.min(8,Math.max(opts.axisPrecision ?? 0, -Math.floor(Math.log10(tick))));
 const tickLabels = Array.from({length:4},(_,i) => fmt(lo+i*tick,digits));
 const left = 10 + Math.max(...tickLabels.map(s => s.length))*7.1, right = w-21, top=12, bottom=h-23;
 const step=(right-left)/rows.length, x=i=>left+(i+.5)*step, y=v=>top+(hi-v)/(hi-lo)*(bottom-top);
 Object.assign(chart,{x,y,left,right});
 const coord = n => Number(n).toFixed(2);
 const line = (a,b,c,d,style) => '<line x1="'+coord(a)+'" y1="'+coord(b)+'" x2="'+coord(c)+'" y2="'+coord(d)+'" '+style+'/>';
 let svgBody = tickLabels.map((label,i) => {
  const cy = y(lo+tick*i);
  return line(left,cy,right,cy,'stroke="#e0e6ee"')+'<text x="'+(left-7)+'" y="'+coord(cy+4)+'" text-anchor="end">'+label+'</text>';
 }).join('');
 if (opts.bars) {
  svgBody += rows.map((p,i) => {
   const value = +p.value;
   if (value === 0) return '';
   const color = opts.signedBars ? (value < 0 ? '#168663' : '#bd4148') : (i===rows.length-1 ? '#284f91' : '#92abc9');
   return '<rect x="'+coord(x(i)-step*.33)+'" y="'+coord(Math.min(y(value),y(0)))+'" width="'+coord(step*.66)+'" height="'+coord(Math.abs(y(value)-y(0)))+'" fill="'+color+'"/>';
  }).join('');
  if (lo < 0 && hi > 0) svgBody += line(left,y(0),right,y(0),'stroke="#67768b"');
 } else {
  const path = rows.map((p,i)=>(i?'L':'M')+coord(x(i))+' '+coord(y(+p.value))).join(' ');
  svgBody += '<path d="'+path+'" fill="none" stroke="#315c9f" stroke-width="2.3"/>';
 }
 for (const ref of refs) svgBody += line(left,y(ref.value),right,y(ref.value),'stroke="'+esc(ref.color)+'" stroke-width="1.5" stroke-dasharray="5 4"');
 const ticks = Math.max(2,Math.min(rows.length,Math.floor((right-left)/70)+1));
 for (const i of new Set(Array.from({length:ticks},(_,j)=>Math.round(j*(rows.length-1)/(ticks-1))))) {
  svgBody += '<text x="'+coord(x(i))+'" y="'+(h-4)+'" text-anchor="middle">'+esc(String(rows[i].date).slice(5))+'</text>';
 }
 svg.setAttribute('viewBox','0 0 '+w+' '+h);
 svg.innerHTML = svgBody+'<g class="point" aria-hidden="true">'+line(0,top,0,bottom,'stroke="#596b84" stroke-dasharray="3 3"')+
  '<circle r="3.4" fill="#254d9a" stroke="white" stroke-width="1.5"/></g>';
 showPoint(el, Number(el.dataset.index));
}

function showPoint(el, index) {
 const chart=charts[Number(el.dataset.chart)];
 if (!chart?.x) return;
 const i=Math.max(0,Math.min(chart.rows.length-1,index)), marker=el.querySelector('.point');
 if (!marker) return;
 el.dataset.index=i;
 marker.setAttribute('transform','translate('+chart.x(i)+' 0)');
 marker.querySelector('circle').setAttribute('cy',chart.y(+chart.rows[i].value));
 el.querySelector('.chart-note').textContent=pointLabel(chart,i);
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
 const local = event.clientX - svg.getBoundingClientRect().left;
 showPoint(el, Math.floor((local-chart.left)/(chart.right-chart.left)*chart.rows.length));
}
content.addEventListener('pointerdown',chartPointer);
content.addEventListener('pointermove',chartPointer);
content.addEventListener('keydown', e => {
 if (!e.target.matches('.chart') || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
 e.preventDefault();
 const el=e.target.parentElement, last=charts[Number(el.dataset.chart)].rows.length-1;
 const i=Number(el.dataset.index);
 showPoint(el, {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:last}[e.key]);
});
