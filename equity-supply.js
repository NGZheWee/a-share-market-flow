'use strict';

const equityTables=new Map(), equityExpanded=new Set();
const equityPeriods=[[5,'近5日'],[20,'近20日'],[60,'近60日']];
const equityFileRoot='data/equity-supply/';
const equityDash='—';
const equityCompany=v=>esc(v||equityDash);
const equityAmount=v=>fmt(num(v)?v/1e8:null);
const equityPercent=v=>num(v)?fmt(v)+'%':equityDash;

async function loadEquitySupply(base){
 const index=await fundingFile(equityFileRoot+'index.json').catch(()=>({}));
 const stamp=index[base.tradeDate];
 if(!stamp)return null;
 if(state.fundMode==='snapshot'&&!(Date.parse(stamp)<=Date.parse(base.observedAt||base.cutoff)))return null;
 return fundingFile(equityFileRoot+base.tradeDate+'.json?v='+encodeURIComponent(stamp))
  .then(r=>r.date===base.tradeDate&&r.capturedAt===stamp?r:null).catch(()=>null);
}

function equityInterval(sessions,n){
 const selected=sessions.slice(-n);
 return {start:selected.length===n?selected[0]:null,end:selected.at(-1)};
}

function equityDate(day){
 return day?'<time datetime="'+esc(day)+'">'+esc(day)+'</time>':equityDash;
}

function equityPeriodLabel(start,end){
 return start&&end?(start===end?equityDate(start):equityDate(start)+' 至 '+equityDate(end)):equityDash;
}

function equityStatus(label,tone=''){
 return label?'<span class="equity-status'+(tone?' '+tone:'')+'">'+esc(label)+'</span>':equityDash;
}

function equityFootnotes(rows,code){
 const actual=rows?.length?[...new Map(rows.map(r=>[r.url,r])).values()].map(r=>
  '<li>'+equityDate(r.date)+' '+link(r.title,r.url)+'</li>').join(''):'';
 return '<ul class="equity-filing-list">'+(actual||'<li>'+link('查阅公司公告','https://www.cninfo.com.cn/new/fulltextSearch?keyWord='+encodeURIComponent(code))+'</li>')+'</ul>';
}

function equityDetail(pairs,files,code){
 return '<dl class="equity-detail">'+pairs.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'+
  equityFootnotes(files,code);
}

function equityTable(key,headers,rows,details){
 equityTables.set(key,{headers,rows,details});
 return '<div class="equity-table" data-equity-table="'+key+'">'+equityTableBody(key)+'</div>';
}

function equityTableBody(key){
 const {headers,rows,details}=equityTables.get(key),expanded=equityExpanded.has(key);
 const rowsHtml=(expanded?rows:rows.slice(0,10)).map(({cells,record},i)=>{
  if(!details)return row(cells);
  const id='equity-detail-'+key+'-'+i;
  const name='<button type="button" class="equity-row-open" data-equity-row aria-expanded="false" aria-controls="'+id+
   '"><span>'+cells[0]+'</span></button>';
  return '<tr data-equity-record>'+[name,...cells.slice(1)].map(cell=>'<td>'+cell+'</td>').join('')+'</tr>'+'<tr id="'+id+'" hidden><td class="equity-detail-cell" colspan="'+headers.length+
   '"><div class="equity-details-content">'+details(record)+'</div></td></tr>';
 }).join('');
 if(!rowsHtml)return noFundData('暂无可核记录。');
 const more=rows.length>10?'<button type="button" class="equity-more" data-equity-more aria-expanded="'+expanded+
  '">'+(expanded?'收起明细':'展开其余 '+(rows.length-10)+' 条')+'</button>':'';
 return table(headers,rowsHtml)+more;
}

content.addEventListener('click',e=>{
 const button=e.target.closest('[data-equity-row],[data-equity-more]')||
  e.target.closest('[data-equity-record]')?.querySelector('[data-equity-row]');
 if(!button)return;
 if(button.hasAttribute('data-equity-row')){
  const id=button.getAttribute('aria-controls'),detail=document.getElementById(id);
  button.setAttribute('aria-expanded',String(detail.hidden));
  detail.hidden=!detail.hidden;
  return;
 }
 const list=button.closest('[data-equity-table]'),key=list.dataset.equityTable;
 if(equityExpanded.has(key))equityExpanded.delete(key);
 else equityExpanded.add(key);
 list.innerHTML=equityTableBody(key);
 list.querySelector('[data-equity-more]')?.focus();
});

function equitySummary(items){
 return '<div class="summary tracker-metrics equity-metrics">'+items.map(args=>metric(...args)).join('')+'</div>';
}

function equityRangePanel(title,body,start,end,controls,help){
 const dates=start&&end?'<div class="equity-range">'+equityPeriodLabel(start,end)+'</div>':'';
 return fundPanel(title,dates+body,data.tradeDate,help,controls);
}

function buybackDetails(company){
 const plans=company.plans.map(p=>{
  const hasBounds=num(p.minimum)||num(p.maximum);
  const limit=hasBounds?equityAmount(p.minimum)+(p.maximum!==p.minimum?' 至 '+equityAmount(p.maximum):''):'—';
  return equityDetail([
   ['计划金额（亿元）',limit],['实施期限',equityPeriodLabel(p.start,p.end)],['实施进度',equityStatus(p.status)],
  ],p.files.length?p.files:company.files,company.code);
 }).join('');
 return plans||equityFootnotes(company.files,company.code);
}

function buybackPanel(source){
 const period=fundingControls.buybackWindow,{start,end}=equityInterval(source.sessions,period);
 const rows=start?source.buybacks.flatMap(company=>{
  const trades=company.trades.filter(t=>t.date>=start&&t.date<=end);
  if(!trades.length)return [];
  const plans=company.plans.filter(p=>trades.some(t=>t.plan===p.id));
  const matched=trades.every(t=>t.plan)&&plans.length&&plans.every(plan=>{
   const observed=ds(company.trades.filter(t=>t.plan===plan.id),'amount');
   return num(plan.cumulative)&&num(observed)&&plan.cumulative+.01>=observed;
  });
  const cumulative=matched?ds(plans,'cumulative'):null;
  const status=plans.length===1?plans[0].status:plans.length>1?'多项方案':null;
  const purpose=[...new Set(plans.map(p=>p.purpose).filter(Boolean))].join('、');
  return [{...company,plans,amount:ds(trades,'amount'),cumulative,status,purpose}];
 }):[];
 rows.sort((a,b)=>(b.amount??-1)-(a.amount??-1)||a.code.localeCompare(b.code));
 const partial=source.errors?.includes('executions')||source.errors?.includes('plans');
 const summary=equitySummary([
  ['区间实际回购金额（亿元）',equityAmount(rows.length?validSum(rows,'amount'):null)],
  ['实施公司数量',rows.length?fmt(rows.length,0)+(partial?' 家已核':' 家'):'—']
 ]);
 const tableRows=rows.map(r=>({record:r,cells:[
  equityCompany(r.name)+(r.industry?'<small>'+esc(r.industry)+'</small>':''),
  equityAmount(r.amount),equityAmount(r.cumulative),equityStatus(r.status),equityCompany(r.purpose)
 ]}));
 const controls=fundOptions('buybackWindow',equityPeriods,period,'回购区间');
 const help=note('按可核实施交易日汇总，统计范围为有逐笔或单日披露的公司。累计方案金额单独列示。')+
  note('方案累计使用能匹配的公告金额。累计披露落后于已核回购时显示「—」。计划金额及期限在行内展开。');
 return equityRangePanel('公司回购',summary+equityTable('buybacks',
  ['公司／行业','区间回购金额（亿元）','方案累计金额（亿元）','实施进度','回购用途'],tableRows,buybackDetails),
  start,end,controls,help);
}

function shareholderPanel(source){
 const period=fundingControls.holderWindow,dir=fundingControls.holderDirection;
 const {start,end}=equityInterval(source.sessions,period);
 const list=start?source.holders.filter(r=>r.end>=start&&r.end<=end):[];
 const matching=list.filter(r=>dir==='all'||r.direction===dir);
 const summary=equitySummary(['增持','减持'].map(direction=>{
  const inside=list.filter(r=>r.direction===direction&&r.start>=start);
  const byHolder=Map.groupBy(inside,r=>r.code+'|'+r.holder);
  const safe=[...byHolder.values()].flatMap(records=>{
   const selected=[];
   for(const r of records.filter(r=>num(r.amount)).sort((a,b)=>a.start.localeCompare(b.start)||b.end.localeCompare(a.end))){
    if(selected.some(s=>r.start<=s.end&&r.end>=s.start))continue;
    selected.push(r);
   }
   return selected;
  });
  const companies=new Set(inside.map(r=>r.code)).size;
  const amounts=new Set(safe.map(r=>r.code)).size;
  return ['实际'+direction+'金额（亿元）',equityAmount(safe.length?ds(safe,'amount'):null),
   companies?fmt(companies,0)+' 家公司'+(amounts<companies?' · '+fmt(amounts,0)+' 家有金额':''):''];
 }));
 const tableRows=matching.sort((a,b)=>Number(num(b.amount)&&b.start>=start)-Number(num(a.amount)&&a.start>=start)||
  b.end.localeCompare(a.end)||a.code.localeCompare(b.code)).map(r=>({record:r,cells:[
  equityCompany(r.name),equityCompany(r.holder)+(r.role?'<small>'+esc(r.role)+'</small>':'<small>—</small>'),
  equityStatus(r.direction,r.direction==='增持'?'positive':'negative'),
  r.start>=start?equityAmount(r.amount):equityDash,equityPercent(r.ratio),equityCompany(r.method),equityPeriodLabel(r.start,r.end)
 ]}));
 const controls='<div class="equity-controls">'+fundOptions('holderWindow',equityPeriods,period,'股东增减持区间')+
  fundOptions('holderDirection',[['all','全部'],['增持','增持'],['减持','减持']],dir,'增减持方向')+'</div>';
 const detailed=r=>equityDetail([['计划进度',equityStatus(r.progress)],['公告日期',equityDate(r.notice)]],r.files,r.code);
 const help=note('实际金额取可核成交金额。跨区间的累计披露无法拆分时，表内金额留空。重复或重叠披露只归集一次。')+
  note('涉及公司数以完整落在区间内的已实施记录去重。变动比例以总股本为分母。');
 return equityRangePanel('股东增减持',summary+equityTable('holders',
  ['公司','股东及身份','方向','实际金额（亿元）','占总股本比例','交易方式','实际变动区间'],tableRows,detailed),
  start,end,controls,help);
}

function equityShift(day,days){
 const d=new Date(day+'T00:00:00Z');
 d.setUTCDate(d.getUTCDate()+days);
 return d.toISOString().slice(0,10);
}

function equityMonthEnd(day){
 const current=new Date(day+'T00:00:00Z'), next=new Date(day.slice(0,7)+'-01T00:00:00Z');
 next.setUTCMonth(next.getUTCMonth()+2,0);
 next.setUTCDate(Math.min(next.getUTCDate(),current.getUTCDate()));
 return next.toISOString().slice(0,10);
}

function financeBuckets(source,monthly){
 const day=source.date,days=[];
 if(monthly){
  for(let i=11;i>=0;i--){
   const anchor=new Date(day.slice(0,7)+'-01T00:00:00Z');
   anchor.setUTCMonth(anchor.getUTCMonth()-i);
   days.push(anchor.toISOString().slice(0,10));
  }
 }else{
  const weekday=new Date(day+'T00:00:00Z').getUTCDay();
  const monday=equityShift(day,-((weekday+6)%7));
  for(let i=15;i>=0;i--)days.push(equityShift(monday,-7*i));
 }
 return days.map((start,i)=>{
  const end=days[i+1]||equityShift(day,1),bucket=source.completed.filter(r=>r.date>=start&&r.date<end);
  const values={};
  for(const [key,isIpo,feeds] of [['ipo',true,['ipo']],['seo',false,['seo','rights']]]){
   const rows=bucket.filter(r=>(r.type==='IPO')===isIpo);
   const value=validSum(rows,'amount');
   values[key]=num(value)?value/1e8:rows.length||feeds.some(f=>source.errors?.includes(f))?null:0;
  }
  const label=monthly?start.slice(0,7):start;
  return {date:start,tick:monthly?label.slice(2):start.slice(5),displayDate:monthly?label:start+' 至 '+equityShift(end,-1),...values};
 });
}

function financingPanel(source){
 const period=fundingControls.financingPeriod,month=period==='month';
 const series=source.date?financeBuckets(source,month):[];
 const chart=plot(series,{title:'已完成现金融资',label:'现金募集',unit:'亿元',height:220,floatingNote:true,
  primaryLine:false,axisTitles:['已完成现金募集（亿元）'],
  stack:[{key:'ipo',label:'IPO',color:'#41649b'},{key:'seo',label:'再融资',color:'#5c9c9a'}]});
 const schedule=source.schedule.slice().sort((a,b)=>{
  const today=source.date,da=a.pay||a.subscribe||a.date,db=b.pay||b.subscribe||b.date;
  return Number(db>=today)-Number(da>=today)||(da>=today?da.localeCompare(db):db.localeCompare(da));
 });
 const rows=schedule.map(r=>{
  const completed=r.stage==='已上市';
  const dates=[['发行',r.subscribe],['缴款',r.pay],['上市',r.date]].filter(([,d])=>d);
  const milestone=dates.map(([label,d])=>'<span>'+label+' '+equityDate(d)+'</span>').join('');
  return {record:r,cells:[equityCompany(r.name),equityCompany(r.type),equityAmount(r.amount),
   milestone?'<div class="equity-milestones">'+milestone+'</div>':equityDash,
   equityStatus(completed?'已完成':'预计 · '+r.stage,completed?'done':'expected')]};
 });
 const detail=r=>equityFootnotes(r.files,r.code);
 const controls=fundOptions('financingPeriod',[['week','周'],['month','月']],period,'融资趋势周期');
 const help=note('仅统计已完成的现金募资，按发行后上市日归入周或月。剔除股份对价。IPO 为首次发行，再融资含现金定向发行和配股。')+
  note('表中尚待发行或缴款的金额为预计值。各期金额为已核金额，暂无可信金额显示为「—」。');
 return fundPanel('发行融资',chart+'<h4 class="equity-subtitle">近期发行与缴款</h4>'+equityTable('financing',
  ['公司','融资类型','募集金额（亿元）','关键日期','当前阶段'],rows,detail),data.tradeDate,help,controls);
}

function unlockPanel(source){
 const range=fundingControls.unlockWindow,day=source.date;
 const limit=day?(range==='week'?equityShift(day,7):equityMonthEnd(day)):null;
 const list=limit?source.unlocks.filter(r=>r.date>day&&r.date<=limit):[];
 const byDate=Map.groupBy(list,r=>r.date),points=[];
 if(day)for(let d=equityShift(day,1);d<=limit;d=equityShift(d,1)){
  const items=byDate.get(d)||[],sum=validSum(items,'amount');
  const value=num(sum)?sum/1e8:items.length||source.errors?.includes('unlocks')?null:0;
  points.push({date:d,value,count:new Set(items.map(r=>r.code)).size,missing:items.filter(r=>!num(r.amount)).length});
 }
 const chart=plot(points,{title:'每日解禁参考市值',label:'参考市值',unit:'亿元',bars:true,keepGaps:true,height:208,floatingNote:true,
  axisTitles:['参考市值（亿元）'],tooltipDetails:r=>['涉及公司 '+fmt(r.count,0)+' 家',...(r.missing?['部分市值待核']:[])]});
 const sort=fundingControls.unlockSort;
 const sortButton=(key,text)=>'<button type="button" class="sortable" data-fund-control="unlockSort" data-value="'+key+
  '" aria-label="'+text+' 降序" aria-pressed="'+(sort===key)+'">'+text+(sort===key?' ↓':'')+'</button>';
 list.sort((a,b)=>(b[sort]??-1)-(a[sort]??-1)||a.date.localeCompare(b.date));
 const tableRows=list.map(r=>({record:r,cells:[equityCompany(r.name),equityDate(r.date),equityAmount(r.amount),
  equityPercent(r.ratio),equityCompany(r.holderType)]}));
 const details=r=>equityDetail([
  ['股份类别',equityCompany(r.type)],['估值基准日',equityDate(r.priceDate)],
  ['解禁股东',r.holders.length?'<ul class="equity-filing-list">'+r.holders.map(h=>'<li>'+esc(h.name)+' · '+fmt(h.shares,0)+' 股</li>').join('')+'</ul>':'—']
 ],r.files,r.code);
 const controls=fundOptions('unlockWindow',[['week','未来一周'],['month','未来一个月']],range,'解禁预测区间');
 const help=note('解禁是潜在供给。参考市值为解禁数量 × 截至观察日最近可核收盘价。价格取上交所或同花顺。股东类型按可核限售类别归类。')+
  note('按解禁预定日期列示。占比使用解禁前流通股。');
 return equityRangePanel('解禁预警',chart+equityTable('unlocks',
  ['公司','解禁日期',sortButton('amount','参考市值（亿元）'),sortButton('ratio','占解禁前流通股比例'),'股东类型'],tableRows,details),
  day?equityShift(day,1):null,limit,controls,help);
}

function fundEquity(){
 const source=data.equitySupply||{sessions:[],buybacks:[],holders:[],completed:[],schedule:[],unlocks:[]};
 return buybackPanel(source)+shareholderPanel(source)+financingPanel(source)+unlockPanel(source);
}
