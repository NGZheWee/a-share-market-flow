'use strict';

const fundLists=new Map(),fundListState=new Map();
function money(v){return fmt(v);}
function signedDays(v){return num(v)?(v>0?'净流入 ':v<0?'净流出 ':'持平 ')+Math.abs(v)+' 日':'—';}
function fundList(key,rows,columns,detail,initial=''){
 const model={rows,columns,detail};
 fundLists.set(key,model);
 const s=fundListState.get(key)||{q:'',sort:initial,desc:true,page:0,open:''};
 fundListState.set(key,s);
 return '<div class="fund-list" data-list="'+esc(key)+'"><div class="toolbar"><input type="search" data-fsearch aria-label="搜索名称或代码" placeholder="搜索名称或代码" value="'+esc(s.q)+'"></div><div data-flist-body>'+fundListBody(key)+'</div></div>';
}
function fundListBody(key){
 const {rows,columns,detail}=fundLists.get(key),s=fundListState.get(key);
 let shown=rows.filter(r=>[r.name,r.code,r.industry].some(v=>String(v||'').toLowerCase().includes(s.q.toLowerCase())));
 if(s.sort)shown=sorted(shown,s.sort,s.desc);
 const head=columns.map(([field,label,format])=>format?'<button class="sortable" data-fsort="'+esc(field)+'">'+esc(label)+(s.sort===field?(s.desc?' ↓':' ↑'):' ↕')+'</button>':esc(label));
 const pages=Math.max(1,Math.ceil(shown.length/18));s.page=Math.min(s.page,pages-1);
 const cells=shown.slice(s.page*18,s.page*18+18).map(r=>{
  const id=String(r.code||r.name);
  let html=row(columns.map(([field,,format],i)=>{
   if(!i&&detail)return '<button class="linklike" data-fdetail="'+esc(id)+'" aria-expanded="'+(s.open===id)+'">'+esc(r[field])+'</button>';
   return format?format(r[field],r):esc(r[field]??'—');
  }));
  if(detail&&s.open===id)html+='<tr><td class="fund-expanded" colspan="'+columns.length+'">'+detail(r)+'</td></tr>';
  return html;
 }).join('');
 const paging=pages>1?'<div class="toolbar fund-pager"><button data-fpage="-1" '+(s.page?'':'disabled')+'>上一页</button><span>'+String(s.page+1)+' / '+pages+'</span><button data-fpage="1" '+(s.page+1<pages?'':'disabled')+'>下一页</button></div>':'';
 return (shown.length?table(head,cells):noFundData('没有匹配记录。'))+paging;
}
function updateFundList(target){
 const list=target.closest('[data-list]'),key=list?.dataset.list;
 if(!list||!fundLists.has(key))return;
 const s=fundListState.get(key);
 if(target.matches('[data-fsearch]')){s.q=target.value;s.page=0;}
 else if(target.hasAttribute('data-fsort')){const sort=target.dataset.fsort;s.desc=sort===s.sort?!s.desc:true;s.sort=sort;s.page=0;}
 else if(target.hasAttribute('data-fpage'))s.page+=Number(target.dataset.fpage);
 else if(target.hasAttribute('data-fdetail'))s.open=s.open===target.dataset.fdetail?'':target.dataset.fdetail;
 else return;
 list.querySelector('[data-flist-body]').innerHTML=fundListBody(key);mountCharts();
}
content.addEventListener('input',e=>{if(e.target.matches('[data-fsearch]'))updateFundList(e.target);});
content.addEventListener('click',e=>{const b=e.target.closest('[data-fsort],[data-fpage],[data-fdetail]');if(b)updateFundList(b);});
const pctText=v=>num(v)?fmt(v)+'%':'—';
function delta(a,b){return num(a)&&num(b)?a-b:null;}
function average(values){return values.length&&values.every(num)?values.reduce((a,b)=>a+b,0)/values.length:null;}
function marginWindow(history,day,months){
 const last=new Date(day+'T00:00:00Z');
 const cutoff=new Date(Date.UTC(last.getUTCFullYear(),last.getUTCMonth()-months+1,0));
 cutoff.setUTCDate(Math.min(last.getUTCDate(),cutoff.getUTCDate()));
 return history.filter(r=>r.date>cutoff.toISOString().slice(0,10));
}
function marginLegend(items){
 return '<div class="chart-key margin-legend" role="group" aria-label="图例">'+items.map(([label,tone])=>
  '<span class="chart-key-label"><i class="'+tone+'" aria-hidden="true"></i>'+esc(label)+'</span>').join('')+'</div>';
}
function marginRanking(rows,key,period,returns,detail){
 const valid=rows.filter(r=>num(r[key]));
 const hasReturns=valid.some(r=>num(returns?.[r.code]?.[period]));
 const columns=[['净额','亿元'],...(hasReturns?[['涨跌幅']]:[])];
 return splitRanking(valid.map(r=>({
  name:r.name,subLabel:r.industry,value:r[key],detail:detail(r),
  comparison:hasReturns?'<span class="margin-rank-change" title="同期涨跌幅">'+colored(returns?.[r.code]?.[period],'%')+'</span>':''
 })),true,{limit:5,labels:['净买入前五','净偿还前五'],showStats:false,columns,
  variant:hasReturns?'margin-ranking with-returns':'margin-ranking'})||noFundData('本周期暂无可核融资净额。');
}
function marginContributors(stocks,key,net){
 const candidates=stocks.filter(r=>num(r[key])&&r[key]*net>0);
 const top=sorted(candidates,key,net>0).slice(0,3);
 if(!top.length)return noFundData('暂无已匹配的同向个股。');
 const heading='<div class="margin-contributor-line margin-contributor-head"><span>主要贡献股（已匹配）</span><span>净额（亿元）</span></div>';
 const items=top.map(r=>'<li class="margin-contributor-line"><span>'+esc(r.name)+'</span>'+colored(r[key])+'</li>').join('');
 return heading+'<ul class="margin-contributors" role="list" aria-label="同期贡献股融资净额（亿元）">'+items+'</ul>';
}
function marginStockDetail(r){
 const figures=[['融资余额（亿元）',fmt(r.balance)],['占流通市值',pctText(r.ratio)],['融券余额（亿元）',fmt(r.short)],['融券余量（股）',fmt(r.shortShares,0)]];
 return '<dl class="margin-stock-metrics">'+figures.map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
}
function fundLeverage(){
 const h=fundingMargin().map(r=>({...r,total:num(r.balance)&&num(r.short)?Number(r.balance)+Number(r.short):null}));
 const last=h.at(-1)||{},rev=research(),day=last.date||data.tradeDate;
 const priorDate=previousAshareSession(last.date);
 const previous=h.find(r=>r.date===priorDate)||{};
 const balanceStats='<div class="summary comparison-summary margin-balance-summary">'+[
  ['两融余额（亿元）','total'],['融资余额（亿元）','balance'],['融券余额（亿元）','short']
 ].map(([label,key])=>{
  const daily='较上日 <span class="comparison-value">'+colored(delta(last[key],previous[key]),' 亿元')+'</span>';
  return metric(label,fmt(last[key]),daily);
 }).join('')+'</div>';
 const balanceLegend=marginLegend([['融资余额','margin-buy'],['融券余额','margin-repay']]);
 const balanceChart='<div class="margin-balance">'+balanceLegend+fchart(h,'balance','融资余额',{
  title:'融资余额与融券余额',floatingNote:true,yearTicks:true,rangeStart:marginWindow(h,day,12)[0]?.date,
  axisTitles:['融资余额（亿元）','融券余额（亿元）'],
  lines:[{key:'short',label:'融券余额',color:'#b27839',axis:'right'}]
 })+'</div>';
 const balancePanel=fundPanel('沪深两融余额',balanceStats+balanceChart,day);
 const n=fundingControls.period,industryKey='net'+n,stockKey=n===1?'net':'net'+n;
 const context=rev.marginRankContext||{},industries=rev.marginIndustries||[];
 const stocks=(rev.marginStocks||[]).map(r=>({...r,industry:r.industry||context.stockIndustries?.[r.code]}));
 if(!industries.length&&!stocks.length)return balancePanel;
 const members=Map.groupBy(stocks,r=>r.industry);
 const periods=label=>fundOptions('period',[[1,'当日'],[5,'近 5 日'],[20,'近 20 日']],n,label+'融资统计周期');
 return balancePanel+fundPanel('行业融资',marginRanking(industries,industryKey,n,context.industries,
  r=>marginContributors(members.get(r.name)||[],stockKey,r[industryKey])),day,'',periods('行业'))+
  fundPanel('个股融资',marginRanking(stocks,stockKey,n,context.stocks,marginStockDetail),day,'',periods('个股'));
}
function fundMajor(){
 const rev=research(),history=rev.marketFlow||[],last=history.at(-1)||{},stocks=rev.stockFlow||[],all=rev.industryFlow||[];
 if(!last.date)return fundPanel('大单成交方向',noFundData('本时点尚未归档东方财富的大单成交分类数据。'),data.tradeDate);
 const n=fundingControls.majorRange,selected=history.slice(-n),pct=v=>pctText(v);
 const members=Map.groupBy(stocks,r=>r.industry);
 const inds=all.map(r=>{
  const h=r.history,a=h.at(-1)?.date===last.date?h.at(-1):{},ms=members.get(r.name)||[];
  return {name:r.name,net:a.net,net5:runSum(h,'net',5),net20:runSum(h,'net',20),ratio:a.ratio,
   breadth:ms.length?pctOf(ms.filter(s=>s.net>0).length,ms.length):null,history:h};
 });
 const sc=[['name','股票'],['code','代码'],['net','当日净额（亿元）',v=>colored(v)],['net5','近5日',v=>colored(v)],['net20','近20日',v=>colored(v)],['ratio','净额 / 成交额',pct],['streak','连续方向',signedDays]];
 const order=r=>table(['超大单','大单','中单','小单'],row((r.orders||[null,null,null,null]).map(v=>colored(v,' 亿元'))));
 const covered=inds.filter(r=>num(r.net)),stockCoverage=stocks.length+' / '+(rev.stockUniverse||'—')+' 只';
 const recent=runSum(history,'net',5);
 const lead=num(last.net)&&num(recent)&&last.net*recent<0?'<p class="fund-reading">当日大单净额与近5日累计方向相反。</p>':'';
 return fundPanel('大单资金概况',lead+fundStats([['估算净额（亿元）',colored(last.net),'占沪深 A 股成交额 '+pct(last.ratio)],['近5日（亿元）',colored(runSum(history,'net',5))],['近20日（亿元）',colored(runSum(history,'net',20))],['净流入行业',covered.length?inds.filter(r=>r.net>0).length+' / '+covered.length:'—','个股样本净流入 '+(stocks.length?stocks.filter(r=>r.net>0).length+' 只':'—')]])+note('行业已核 '+covered.length+' / '+(rev.marginIndustries?.length||'—')+' 个　个股已核 '+stockCoverage),last.date)+
  fundPanel('净额趋势',fundOptions('majorRange',[[20,'近1月'],[60,'近3月'],[120,'全部历史']],n)+'<div class="split">'+fchart(selected,'net','每日大单净额',{bars:true,signedBars:true})+fchart(cumulative(selected,'net'),'cumulative','区间累计净额')+'</div>',last.date)+
  fundPanel('行业流向',fundList('majorIndustry',inds,[['name','行业'],['net','当日（亿元）',v=>colored(v)],['net5','近5日',v=>colored(v)],['net20','近20日',v=>colored(v)],['ratio','净额 / 成交额',pct],['breadth','样本净流入个股占比',pct]],
   r=>fchart(r.history,'net','行业每日净额',{bars:true,signedBars:true})+fundList('majorMembers'+r.name,members.get(r.name)||[],sc,order,'net'),'net'),last.date)+
  fundPanel('个股流向',fundList('majorStocks',stocks,sc,order,'net'),last.date);
}

