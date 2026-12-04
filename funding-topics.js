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
const marginCols=[['name','股票'],['code','代码'],['balance','融资余额',money],['net','当日净买入',v=>colored(v)],['net5','近5日',v=>colored(v)],['net20','近20日',v=>colored(v)],['ratio','余额 / 流通市值',pctText],['streak','连续方向¹',signedDays]];
function delta(a,b){return num(a)&&num(b)?a-b:null;}
function average(values){return values.length&&values.every(num)?values.reduce((a,b)=>a+b,0)/values.length:null;}
const marginRanges=[[3,'近3月'],[6,'近6月'],[12,'近一年'],[0,'全部历史']];
function marginWindow(history,day,months){
 if(!months)return history;
 const last=new Date(day+'T00:00:00Z');
 const cutoff=new Date(Date.UTC(last.getUTCFullYear(),last.getUTCMonth()-months+1,0));
 cutoff.setUTCDate(Math.min(last.getUTCDate(),cutoff.getUTCDate()));
 return history.filter(r=>r.date>cutoff.toISOString().slice(0,10));
}
function marginComparison(now,prior){
 const difference=delta(now,prior);
 if(!num(difference))return '';
 const change=pctOf(difference,Math.abs(prior));
 return '较前日 <span class="comparison-value">'+colored(difference,' 亿元')+
  (num(change)?' '+colored(change,'%'):'')+'</span>';
}
function marginLegend(items){
 return '<div class="chart-key margin-legend" role="group" aria-label="图例">'+items.map(([label,tone])=>
  '<span class="chart-key-label"><i class="'+tone+'" aria-hidden="true"></i>'+esc(label)+'</span>').join('')+'</div>';
}
function marginFigures(h,day){
 const last=h.at(-1)||{},prev=h.at(-2)||{};
 const {marginBalanceRange,marginFlowRange,trend,benchmark,buy,repay}=fundingControls;
 const balanceWindow=marginWindow(h,day,marginBalanceRange), flowWindow=marginWindow(h,day,marginFlowRange);
 const ratioMode=trend==='区间变化率',field=trend==='融券余量金额'?'short':trend==='融资余额'?'balance':'total';
 const indexName=benchmark==='hs300'?'沪深300':'中证500';
 const base=balanceWindow.find(r=>num(r[field])&&(!ratioMode||num(r[benchmark])));
 const balanceSeries=balanceWindow.filter(r=>base&&r.date>=base.date).map(r=>({...r,
  balanceValue:ratioMode?pctOf(delta(r.total,base.total),base.total):r[field],
  index:ratioMode?pctOf(delta(r[benchmark],base[benchmark]),base[benchmark]):null
 }));
 const balanceLabel=ratioMode?'两融余额变化率':trend;
 const balanceLegend=[[balanceLabel+(ratioMode?'（%）':'（亿元）'),'margin-buy']];
 if(ratioMode)balanceLegend.push([indexName+'（%）','margin-repay']);
 const balanceControls='<div class="margin-chart-controls">'+fundOptions('marginBalanceRange',marginRanges,marginBalanceRange)+
  fundOptions('trend',['两融余额','融资余额','融券余量金额','区间变化率'],trend)+
  (ratioMode?fundOptions('benchmark',[['hs300','沪深300'],['csi500','中证500']],benchmark):'')+'</div>';
 const balanceCard=fundPanel('两融余额走势',balanceControls+marginLegend(balanceLegend)+fchart(balanceSeries,'balanceValue',balanceLabel,{
  unit:ratioMode?'%':'亿元',extrema:true,yearTicks:true,
  lines:ratioMode?[{key:'index',label:indexName,color:'#b27839'}]:[]
 }),day,note('可切换两融余额、融资余额、融券余量金额。区间变化率从首个可比交易日起计算。'));

 const flowStats=fundStats([
  ['融资买入额（亿元）',fmt(last.buy),marginComparison(last.buy,prev.buy)],
  ['融资偿还额（亿元）',fmt(last.repay),marginComparison(last.repay,prev.repay)],
  ['融资净买入（亿元）',colored(last.net),marginComparison(last.net,prev.net)],
  ['融资买入占比',pctText(pctOf(last.buy,last.turnover)),'前 20 日均值 '+pctText(h.length>20?average(h.slice(-21,-1).map(r=>pctOf(r.buy,r.turnover))):null)]
 ]);
 const flowLines=[['buy','融资买入额','#315c9f','margin-buy',buy],['repay','融资偿还额','#b27839','margin-repay',repay]];
 const activeLines=flowLines.filter(([, , , ,selected])=>selected);
 const flowControls='<div class="margin-chart-controls">'+fundOptions('marginFlowRange',marginRanges,marginFlowRange)+
  '<div class="margin-flow-lines">'+flowLines.map(([key,label,,,selected])=>
   fundOptions(key,[[key,label]],selected?key:'')).join('')+'</div></div>';
 const flowLegend=[['融资净买入（亿元）','margin-net'],...activeLines.map(([,label,,tone])=>[label,tone])];
 const flowCard=fundPanel('融资资金流',flowStats+flowControls+marginLegend(flowLegend)+fchart(flowWindow,'net','融资净买入',{
  bars:true,signedBars:true,yearTicks:true,lines:activeLines.map(([key,label,color])=>({key,label,color}))
 }),day,note('净买入＝融资买入额减融资偿还额。买入占比以沪深 A 股成交额为分母。'));
 return balanceCard+flowCard;
}
function fundLeverage(){
 const h=fundingMargin().map(r=>({...r,total:num(r.balance)&&num(r.short)?Number(r.balance)+Number(r.short):null}));
 const last=h.at(-1)||{},prev=h.at(-2)||{},rev=research(),day=last.date||data.tradeDate;
 const markets=sourceRows('funds-margin').length?sourceRows('funds-margin'):(data.flows?.margin?.rows||[]);
 const marketBalances=markets.length?disclosure('分市场余额',table(['市场','统计日','融资余额','融券余额','两融余额（亿元）'],markets.map(r=>row([esc(r.market),esc(r.date),fmt(r.financing),fmt(r.short),fmt(r.balance??(num(r.financing)&&num(r.short)?r.financing+r.short:null))])).join(''))):'';
 let html=fundPanel('沪深两融概况',fundStats([
  ['两融余额（亿元）',fmt(last.total),marginComparison(last.total,prev.total)],
  ['融资余额（亿元）',fmt(last.balance),marginComparison(last.balance,prev.balance)],
  ['融券余量金额（亿元）',fmt(last.short),marginComparison(last.short,prev.short)],
  ['当日融资净买入（亿元）',colored(last.net),marginComparison(last.net,prev.net)]
 ])+marketBalances,day,note('两融余额＝融资余额＋融券余量金额。融券余量金额含价格变动。'));
 html+=marginFigures(h,day);
 const periodRows=[5,10,20,60,120,250].map(n=>{
  const prior=h.at(-n-1)||{}, change=delta(last.total,prior.total);
  return row(['近 '+n+' 日',colored(change),colored(pctOf(change,prior.total),'%'),
   colored(delta(last.balance,prior.balance)),colored(runSum(h,'net',n)),
   pctText(h.length>=n?average(h.slice(-n).map(r=>pctOf(r.buy,r.turnover))):null)]);
 });
 html+=fundPanel('两融多周期变化',table(['周期','两融余额变化（亿元）','余额变幅','融资余额变化（亿元）','累计净买入（亿元）','日均融资买入占比'],periodRows.join('')),day,
  note('余额变化与对应周期起点的收盘值比较。累计净买入含当日。'));
 const industries=rev.marginIndustries||[],stocks=rev.marginStocks||[],n=fundingControls.period,nkey='net'+n;
 if(industries.length){
  const list=industries.map(r=>{
   const history=r.stockHistory||[],flow=rev.industryFlow?.find(b=>b.name===r.name)?.history||[];
   const exact=r['turnover'+n],window=flow.slice(-n),calendar=h.slice(-n);
   const estimated=window.length===n&&window.every((v,i)=>v.date===calendar[i]?.date&&num(v.net)&&Math.abs(v.ratio)>=0.10&&v.net*v.ratio>0)?
     window.reduce((total,v)=>total+100*v.net/v.ratio,0):null;
   return {...r,selected:r[nkey],intensity:pctOf(r[nkey],exact??estimated),approx:!num(exact)&&num(estimated),streak:history.length?flowStreak(history,'net'):'—'};
  });
  html+=fundPanel('行业融资配置',fundOptions('period',[[1,'当日'],[5,'近5日'],[20,'近20日']],n)+fundList('marginIndustry'+n,list,
   [['name','行业'],['balance','融资余额（亿元）',money],['selected','净买入（亿元）',v=>colored(v)],['intensity','净买入 / 成交额',(v,r)=>(r.approx?'≈ ':'')+pctText(v)],['ratio','余额 / 流通市值',pctText],['streak','样本连续方向']],
   r=>fchart(r.stockHistory||[],'net','行业内可核个股净买入',{bars:true,signedBars:true})+fundList('marginMembers'+r.code,stocks.filter(s=>s.industry===r.name),marginCols,null,'net'),'selected'),day);
 }
 if(stocks.length)html+=fundPanel('个股融资与融券',fundList('marginStocks',stocks,marginCols,r=>table(['融券余量（股）','卖出量（股）','偿还量（股）','余量金额（亿元）'],row([fmt(r.shortShares,0),fmt(r.shortSell,0),fmt(r.shortRepay,0),fmt(r.short)])),'net')+note('¹ 连续方向回看至多 20 个交易日。'),day);
 return html;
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

