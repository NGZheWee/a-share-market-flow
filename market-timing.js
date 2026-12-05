'use strict';

let marketCatalog, marketCalendar, marketTimingReady, marketCalendarReady;
function initializeMarketCalendar(){
 if(!marketCalendarReady){
  marketCalendarReady=fetchJSON(document.querySelector('meta[name="market-calendar"]').content)
   .then(calendar=>{marketCalendar=calendar;})
   .catch(error=>{marketCalendarReady=null;throw error;});
 }
 return marketCalendarReady;
}
function initializeMarketTiming(){
 if(!marketTimingReady){
  const reviews=fetchJSON(document.querySelector('meta[name="market-reviews"]').content);
  marketTimingReady=Promise.all([reviews,initializeMarketCalendar()])
   .then(([index])=>{marketCatalog=index;})
   .catch(error=>{marketTimingReady=null;throw error;});
 }
 return marketTimingReady;
}
function previousAshareSession(day){
 const sessions=marketCalendar?.sessions.XSHG;
 const index=sessions?.indexOf(day);
 if(index>0)return sessions[index-1];
 return day&&day===data?.tradeDate?data.previousTradeDate:undefined;
}
function marketReviewEntry(){
 const day=dailyEdition?.tradeDate||exampleDate;
 const digest=marketCatalog?.[day];
 if(digest)return {file:'data/market-reviews/'+day+'.json?v='+encodeURIComponent(digest)};
 if(!dailyEdition)return null;
 // Later captures carry their own observation time. A first and only snapshot stays an original.
 const captures=Object.entries(issueViews);
 if(captures.length===1&&!captures[0][1].previousObservations?.length)return null;
 const [view,entry]=captures.sort((a,b)=>Date.parse(b[1].observedAt)-Date.parse(a[1].observedAt))[0];
 return {view,entry,file:dailyFile(view,entry)};
}
function marketDefaultView(){return marketReviewEntry()?'review':preferredView();}

function originalMarketEntry(view){
 const latest=issueViews[view];
 return (latest.previousObservations||[]).reduce((first,entry)=>
  Date.parse(entry.observedAt)<Date.parse(first.observedAt)?entry:first,latest);
}
async function marketReviewRecord(review,day){
 if(!snapshots.has(review.file))snapshots.set(review.file,fetchJSON(review.file).catch(e=>{snapshots.delete(review.file);throw e;}));
 const record=await snapshots.get(review.file);
 if(record.tradeDate!==day||!record.reviewedAt||!Array.isArray(record.sections))throw Error('市场复核记录不符');
 return record;
}

async function loadMarketEdition(view){
 const day=dailyEdition?.tradeDate||exampleDate;
 let snapshot;
 if(view==='review'){
  const review=marketReviewEntry();
  if(review.entry){
   snapshot=await loadDailySnapshot(review.view,review.entry);
   snapshot={...snapshot,marketReview:{at:snapshot.observedAt,file:review.file}};
  }else{
   const record=await marketReviewRecord(review,day);
   snapshot={...record,marketReview:{at:record.reviewedAt,file:review.file}};
  }
 }else if(dailyEdition){
  snapshot=await loadDailySnapshot(view,originalMarketEntry(view));
  // Some legacy archives only retained the replacement table, tagged with its review time.
  // Preserve unrelated original sections, without inventing a pre-review value.
  const sections=snapshot.sections.map(s=>s.reviewedAt?{...s,rows:[],note:'首版明细未留存。',status:'unavailable',originalMissing:true}:s);
  snapshot={...snapshot,sections};
 }else{
  // The fixed example was reconstructed later. Its model cutoff is not an acquisition time.
  snapshot={tradeDate:day,cutoff:issueViews[view].cutoff,sections:[],exampleOnly:true};
 }
 const distribution=snapshot.sections.find(s=>s.id==='market-distribution'&&s.date===day&&s.rows[0]?.bins?.length===23);
 return {...snapshot,distribution};
}

const quoteLabels={hsi:'恒生指数',hstech:'恒生科技',twii:'台湾加权',kospi:'韩国综合',nikkei:'日经225',
 vix:'VIX',sp500:'标普500',dow:'道琼斯',nasdaq:'纳斯达克',sox:'费城半导体',xau:'黄金现货',xag:'白银现货',
 wti:'WTI原油期货',brent:'布伦特原油期货',dxy:'DXY美元指数',usdcnh:'USD/CNH','usdjpy-cfets':'USD/JPY',ust10y:'美国10年期国债收益率',a50:'富时中国A50期货'};
const marketIndices={'000001':'上证指数','000016':'上证50','399106':'深证综指','399330':'深证100','399006':'创业板指','399673':'创业板50',
 '000680':'科创综指','000688':'科创50','000300':'沪深300','000905':'中证500','000852':'中证1000','932000':'中证2000','899050':'北证50','000985':'中证全指'};
function beijingDay(clock){return [clock.year,clock.month,clock.day].join('-');}
function shortDay(day){return Number(day.slice(5,7))+' 月 '+Number(day.slice(8,10))+' 日';}
function dueMarketDay(calendar,now){
 const clock=beijingParts(now),today=beijingDay(clock);
 return calendar.sessions.XSHG.findLast(day=>day<today||(day===today&&Number(clock.hour)>=18));
}
function quoteMarketClosed(calendar,id,day){
 return calendar?.sameDayQuotes.includes(id)&&day>=calendar.from&&day<=calendar.through&&
  calendar.sessions.XSHG.includes(day)&&!calendar.sessions[calendar.venues[id]].includes(day);
}
function expectedQuoteDate(calendar,id,day){
 if(calendar.sameDayQuotes.includes(id))return quoteMarketClosed(calendar,id,day)?undefined:day;
 const venue=calendar.venues[id];
 const sessions=calendar.sessions[venue];
 // H.15's overnight release reports the preceding Federal Reserve business day.
 return sessions.filter(s=>s<day).at(id==='ust10y'?-2:-1);
}
function marketGaps(snapshot,calendar){
 const day=snapshot.tradeDate;
 if(snapshot.exampleOnly)return ['本期仅保存复盘范例，缺少原始快照。'];
 const sections=new Map(snapshot.sections.map(s=>[s.id,s]));
 const warnings=[];
 for(const [key,title] of [['global-equity','境外股指'],['global-cross','跨资产行情'],['market-indices','A股指数'],
                           ['market-distribution','涨跌幅分布'],['market-turnover','中证全指成交额']]){
  const section=sections.get(key),rows=section?.rows||[];
  if(!rows.length){
   warnings.push(title+(section?.originalMissing?'：首版明细未留存，见复核版。':'：缺少本期数据。'));
   continue;
  }
  if(key.startsWith('global-')){
   const equity=new Set(['hsi','hstech','twii','kospi','nikkei','sp500','dow','nasdaq','sox']);
   const byId=new Map(rows.map(r=>[r.id,r]));
   const absent=[],stale=[];
   for(const [id,name] of Object.entries(quoteLabels)){
    if(equity.has(id)!==(key==='global-equity'))continue;
    const r=byId.get(id);
    if(r?.marketClosed||quoteMarketClosed(calendar,id,day))continue;
    if(!r||!num(r.value)||!num(r.previousValue)||!num(id==='ust10y'?r.changeBp:r.changePct)||!r.date||!r.previousDate){
     absent.push(name);continue;
    }
    const expected=expectedQuoteDate(calendar,id,day);
    const sessions=calendar.sessions[calendar.venues[id]];
    // A50 and crude use the contract's previous trade/settlement, including on expiry.
    const previous=['a50','wti','brent'].includes(id)?null:sessions.findLast(s=>s<expected);
    if(r.previousDate>=r.date||r.date>day||(expected&&r.date!==expected)||(previous&&r.previousDate!==previous))stale.push(name);
   }
   if(absent.length)warnings.push('缺报价或前值：'+absent.join('、'));
   if(stale.length)warnings.push('行情日期不符：'+stale.join('、'));
  }else if(key==='market-indices'){
   const missing=Object.entries(marketIndices).filter(([code])=>!rows.some(r=>r.code===code&&r.date===day&&['close','changePct','amountYi'].every(k=>num(r[k]))));
   if(missing.length)warnings.push('缺当日指数行情：'+missing.map(([,name])=>name).join('、'));
  }else if(key==='market-distribution'){
   const r=rows[0], bins=r.bins;
   if(r.date!==day||!Array.isArray(bins)||bins.length!==23||!bins.every(n=>Number.isInteger(n)&&n>=0)||
      !r.total||bins.reduce((a,b)=>a+b,0)!==r.total||!num(r.medianPct)||r.up+r.down+r.flat!==r.total)
    warnings.push('涨跌幅分布：缺少完整当日样本。');
  }else{
   const series=rows.slice().sort((a,b)=>a.date.localeCompare(b.date)),last=series.at(-1);
   const expected=calendar.sessions.XSHG.filter(s=>s<=day).slice(-21);
   const period=series.slice(-21);
   const mean=n=>period.slice(-n-1,-1).reduce((sum,r)=>sum+Number(r.amountYi),0)/n;
   if(expected.length!==21||period.length!==21||period.some((r,i)=>r.date!==expected[i]||!num(r.amountYi))||
      !['previousYi','deltaYi','deltaPct','mean5Yi','mean20Yi','above5Pct','above20Pct'].every(k=>num(last[k]))||
      Math.abs(last.mean5Yi-mean(5))>.011||Math.abs(last.mean20Yi-mean(20))>.011)
    warnings.push('中证全指成交额：缺当日成交或前 20 个交易日的完整比较。');
  }
 }
 return warnings;
}
function marketTimingWarnings(snapshot,calendar,latest,now){
 const day=snapshot.tradeDate;
 if(latest){
  const due=dueMarketDay(calendar,now);
  if(due&&day<due)return ['应到 '+shortDay(due)+' 18:00 盘后。'];
 }
 const stamp=snapshot.marketReview?.at||snapshot.observedAt||snapshot.cutoff;
 const clock=latest?now:Date.parse(stamp);
 if(clock<Date.parse(day+'T18:00:00+08:00'))return [];
 return marketGaps(snapshot,calendar);
}
function marketTime(stamp){
 const clock=beijingParts(stamp);
 return clock?'<time datetime="'+esc(stamp)+'">'+beijingDay(clock)+' '+clock.hour+':'+clock.minute+'</time>':'—';
}
function timingTable(day,stamp){
 return '<h2 class="market-clock-title">数据时点</h2><table class="market-clock" aria-label="当前交易日期与采集时间"><thead><tr>'+
  '<th scope="col">交易日期</th><th scope="col">采集时间</th></tr></thead><tbody><tr><td>'+
  esc(day)+'</td><td>'+marketTime(stamp)+'</td></tr></tbody></table>';
}
function renderTimingTip(id,label,body,overdue=false){
 const current=document.getElementById(id);
 if(current?.dataset.body===body)return;
 if(current?.contains(document.activeElement)||current?.querySelector('[aria-expanded="true"]'))closeInfo();
 const wrapper=current||document.createElement('span');
 wrapper.id=id;wrapper.dataset.body=body;wrapper.classList.toggle('overdue',overdue);
 wrapper.innerHTML=infoTip(label+(overdue?'，数据待补':''),body);
 if(!current)document.getElementById('title').after(wrapper);
}
function renderMarketTiming(){
 const warnings=marketTimingWarnings(data,marketCalendar,!new URLSearchParams(location.search).get('issue'),Date.now());
 const schedule='<p class="market-schedule">交易日 18:00 更新盘后，18:35 检查并补缺。</p>';
 const notice=warnings.length?'<ul class="market-missing">'+warnings.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>':'';
 renderTimingTip('market-timing','市场全貌数据时点',timingTable(data.tradeDate,data.marketReview?.at||data.observedAt)+schedule+notice,warnings.length>0);
}
let checkedPublication=0;
async function updateMarketClock(){
 if(document.hidden||state.page!=='market'||!data||!marketCalendar)return;
 renderMarketTiming();
 if(new URLSearchParams(location.search).get('issue')||Date.now()-checkedPublication<60_000)return;
 checkedPublication=Date.now();
 const before=navigationId;
 try{
  const [catalog,reviews]=await Promise.all([fetchJSON(dailyManifestUrl,{cache:'no-cache'}),
   fetchJSON(document.querySelector('meta[name="market-reviews"]').content,{cache:'no-cache'})]);
  const latest=catalog.issues?.[0];
  if(before!==navigationId||!latest)return;
  if(JSON.stringify(latest)!==JSON.stringify(dailyEdition)||reviews[latest.tradeDate]!==marketCatalog[latest.tradeDate]){
   marketCatalog=reviews;issueReady=null;await navigate();
  }
 }catch{/* Keep the dated observation visible while the publication endpoint is unavailable. */}
}
setInterval(updateMarketClock,30_000);
document.addEventListener('visibilitychange',updateMarketClock);
