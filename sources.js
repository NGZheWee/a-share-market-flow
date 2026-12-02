'use strict';

function sourcesPage(){
 const groups=[
 ['境内指数、成交与宽度',[...data.market.sources,
 {name:'上交所交易规则',url:'https://www.sse.com.cn/lawandrules/sselawsrules2025/stocks/exchange/c/c_20260424_10816482.shtml',scope:'沪市主板与科创板常规涨跌幅限制。'},
 {name:'深交所交易规则',url:'https://www.szse.cn/lawrules/rule/trade/current/t20260424_620190.html',scope:'深市主板与创业板常规涨跌幅限制。'},
 {name:'北交所交易规则',url:'https://www.bse.cn/jygl_list/200028217.html',scope:'北交所股票常规涨跌幅限制。'}]],
 ['境外指数与跨市场报价',data.global.sources],
 ['资金供求',[
  {name:'沪市两融汇总',url:'https://www.sse.com.cn/market/othersdata/margin/detail/index.shtml',scope:'融资余额与融券余量金额、买入与偿还。统一折算为亿元。'},
  {name:'深市融资融券交易',url:'https://www.szse.cn/disclosure/margin/margin/index.html',scope:'逐日汇总。偿还未列时保留缺数。'},
  {name:'北交所融资融券交易概况',url:'https://www.bse.cn/disclosure/rzrq_trans_list.html',scope:'单列北交所，取原件创建或修订时间核对可见时点。'},
  {name:'港交所互联互通日表 · 12 月 1 日',url:'https://www.hkex.com.hk/eng/csm/DailyStat/data_tab_daily_20261201e.js',scope:'北向为人民币成交总额，南向为港元买入减卖出。ETF 成交是通道总成交的一部分。'},
  {name:'巨潮资讯公告',url:'https://www.cninfo.com.cn/new/commonUrl/pageOfSearch?url=disclosure/list/search',scope:'事件为本期核查的公告样本。各行可直接打开相应公告。'}]],
 ['ETF 份额、类别与单位净值',[
  {name:'上海证券交易所 ETF 产品目录',url:'https://www.sse.com.cn/assortment/fund/etf/list/',scope:'产品、分类、份额及产品档案。分类以实际覆盖为准。'},
  {name:'深圳证券交易所 ETF 基金规模',url:'https://www.szse.cn/market/fund/volume/etf/index.html',scope:'按实际文件单位换算为亿份，与相邻交易日份额比较。'},
  {name:'天天基金场内净值表',url:'https://fund.eastmoney.com/fund.html',scope:'12 月 3 日页面仅用于私有历史对照，晚发净值在两个公开时点留空。'},
  {name:'创业板 ETF 159915 申购赎回清单',url:'https://reportdocs.static.szse.cn/files/text/ETFDown/pcf_159915_20261202.xml',scope:'12 月 2 日文件 PreTradingDay 对应 12 月 1 日。NAV 是每份净值。每只 ETF 优先链接自己的清单。'}]],
 ['行业与风格',[
  {name:'申万宏源研究 · 指数分析',url:'https://www.swsresearch.com/institute_sw/allIndex/analysisIndex',scope:'日涨跌、收盘、成交额占比和换手率。相对中证全指数值以百分点展示。'},
  {name:'申万行业分类',url:'https://tushare.pro/document/2?doc_id=181',scope:'行业归属按分类表对应的一级和二级代码核对。'}]]
 ];
 const download='<div class="footlinks"><a href="data/2026-12-01/'+state.view+'.json" download>下载本视图 JSON</a><a href="data/manifest.json">查看数据清单</a></div>';
 const clock=panel('观察时点',table(['视图','北京时间截止','纳入的数据'],row(['12/1 盘后','12/1 18:00','当日境内收盘及已披露资料，境外取最近完成的当地交易日。'])+row(['12/2 盘前补齐','12/2 08:15','增加隔夜收盘及截止前可核的清算、份额及公告资料。']))+note('取价时刻、来源披露时刻、实际回查时刻分别记录。档案可重建收盘数值但缺首次发布时间时标记“历史回查”。未披露、未核得的字段为空值；表格显示“—”。')+download);
 const sections=groups.map(([label,items])=>panel(label,'<ul class="source-list">'+items.map(s=>'<li>'+link(s.name||s.title||s.id,s.url)+(s.scope||s.note?' <span class="subtle">'+esc(s.scope||s.note)+'</span>':'')+'</li>').join('')+'</ul>')).join('');
 return clock+sections;
}

