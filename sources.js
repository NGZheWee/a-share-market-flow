'use strict';

function catalogLinks(items) {
  const known = new Set();
  const links = [];
  for (const [name, url] of items) {
    if (!url || known.has(url) || !safeUrl(url)) continue;
    known.add(url);
    links.push(link(name, url));
  }
  return links.length ? '<div class="catalog-links">' + links.join(' · ') + '</div>' : '';
}

function catalogItem(name, description, links) {
  return '<li><strong>' + esc(name) + '</strong> <span class="subtle">' + esc(description) +
    '</span>' + catalogLinks(links) + '</li>';
}

function catalogGroup(title, status, items) {
  return '<details class="catalog-group"><summary><span>' + esc(title) + '</span> <small class="metadata">' +
    esc(status) + '</small></summary><ul class="source-list">' + items.join('') + '</ul></details>';
}

function exchangeAmounts(records, originals) {
  const title = '<li id="step-market-amounts"><strong>沪深北交易所及板块成交额（亿元）</strong>';
  if (!records?.length) return title + note('本版来源清单未收录分项数值。沪深市场可查交易所日表，北交所成交约数见同花顺当日收盘快讯。') + catalogLinks(originals) + '</li>';
  const exchanges = [...new Set(records.map(r => r.exchange))];
  const categories = [...new Set(records.map(r => r.name))];
  const lines = categories.map(name => row([esc(name), ...exchanges.map(exchange => {
    const entry = records.find(r => r.exchange === exchange && r.name === name);
    if (!entry) return '—';
    return entry.approximate ? '约 ' + fmt(entry.amountYi, 0) : fmt(entry.amountYi);
  })])).join('');
  return title +
    table(['证券范围', ...exchanges.map(esc)], lines) +
    note('股票合计包含下属板块。创业板 A 股为该板块全体股票，创业板指成交额仅覆盖指数样本。北交所股票成交为同花顺收盘快讯所列约数。') +
    catalogLinks(records.map(r => [r.source, r.link])) + '</li>';
}

function catalogMarkets(m) {
  const counts = m.counts || {};
  const sources = new Map(m.sources.map(s => [s.id, [s.name, s.url]]));
  const refs = (...ids) => ids.map(id => sources.get(id)).filter(Boolean);
  const n = counts.indices ?? m.indices?.length;
  const breadth = counts.breadth ?? m.breadth?.directionalTotal;
  const market = catalogGroup('境内市场', n + ' 个指数' + (num(breadth) ? ' · 沪深上涨或下跌 ' + fmt(breadth,0) + ' 只' : ' · 沪深涨跌家数'), [
    catalogItem('指数与成交额', '中证与国证按指数代码查询同日行情。中证全指用于全市场成交的历史比较，指数成份间存在重叠。', refs('中证', '国证')),
    exchangeAmounts(m.marketAmounts, refs('上交所', '深交所', '市场宽度')),
    catalogItem('上涨与下跌家数', '同花顺金融研究中心沪深收盘统计。占比以当日上涨和下跌家数之和为分母，平盘家数未披露。前日沿用同源口径。', refs('市场宽度','前日宽度')),
  ]);
  const previous = counts.previousCount ?? m.cohort?.previousCount;
  const themes = counts.themes ?? m.themes?.length;
  const short = catalogGroup('题材与短线', previous + ' 只前日涨停 · ' + themes + ' 组题材', [
    catalogItem('收盘涨跌停', '同花顺沪深证券池按板块分组，包含风险警示股票。本期收盘涨停 71 只，跌停 18 只。', refs('当日涨停', '当日跌停')),
    catalogItem('各板块涨跌幅限制', '交易所规则用于核对主板、科创板、创业板与北交所的常规限制和例外。',
      [['上交所交易规则', 'https://www.sse.com.cn/lawandrules/sselawsrules2025/stocks/exchange/c/c_20260424_10816482.shtml'],
       ['深交所交易规则', 'https://www.szse.cn/lawrules/rule/trade/current/t20260424_620190.html'],
       ['北交所交易规则', 'https://www.bse.cn/jygl_list/200028217.html']]),
    catalogItem('封板、炸板与昨涨停去向', '同花顺收盘涨停与炸板池共 111 只触板股票，其中 40 只炸板。前一日涨停名单固定后对比本日收盘与未复权日线。', refs('当日涨停', '当日炸板', '前日涨停', '逐股日线')),
    catalogItem('题材成员', '取同花顺涨停池逐股的 reason_type 字段，以其中给出的原因归组。一只股票可以进入多个题材。', refs('当日涨停')),
  ]);
  return {market, short};
}

function catalogGlobal(g) {
  const sources = new Map(g.sources.map(s => [s.id, [s.name, s.url]]));
  const rows = g.sections.flatMap(s => s.rows);
  const items = rows.map(r => {
    const a = globalObservation(r);
    const status = !num(a.value) ? '未取得同源收盘。' : a.availableAt ?
      '公开记录 ' + globalClock(a.availableAt) + '（北京时间）。' : '收盘历史回查，首次披露时刻待核。';
    const turnover = a.turnoverScope && !a.turnoverScope.startsWith('同市场') ?
      '成交范围为' + a.turnoverScope + '。' : '';
    return catalogItem([...new Set([globalQuoteName(r),r.name])].join(' · '), a.date + ' · ' + status + turnover,
      [...(a.sourceIds || []), ...(a.turnoverSourceIds || [])].map(id => sources.get(id)).filter(Boolean));
  });
  if (g.checkedAt) items.push(catalogItem('行情文件回查时间', globalClock(g.checkedAt) + '（北京时间）。', []));
  return catalogGroup('境外指数与跨市场报价', rows.filter(r => num(globalObservation(r).value)).length +
    ' / ' + rows.length + ' 项取得收盘报价', items);
}

function catalogFunds(f) {
  const items = [];
  for (const r of f.margin.rows) {
    const archive = (f.margin.retrospective || []).find(other => other.market === r.market);
    const available = r.evidenceTime ? '原件时间 ' + globalClock(r.evidenceTime) : '最近可核统计日';
    items.push(catalogItem(r.market + '融资融券', r.date + ' · ' + available +
      (archive ? '。另有 ' + archive.date + ' 历史回查，首次披露时刻待核。' : '。'),
      [['交易所查询', r.source], [r.date + ' 统计原表', r.rawSource],
       [archive?.date + ' 回查原表', archive?.rawSource]]));
  }
  const channel = f.connect.rows[0];
  if (channel) {
    items.push(catalogItem('互联互通', '北向按人民币汇总成交，南向按港元计算买入减卖出。原表时间 ' +
      globalClock(channel.evidenceTime) + '（北京时间）。', [['港交所 ' + channel.date + ' 四通道日表', channel.source]]));
  }
  const notices = f.events.rows;
  items.push(catalogItem('股份供给与回购', '按原件披露时刻收录的代表性公告。各公告区分披露日、实际执行期及解禁上市日。',
    notices.map(r => [r.name + ' · ' + (r.type || r.title), r.url])));
  return catalogGroup('资金供求', f.margin.rows.length + ' 个两融市场 · ' + notices.length + ' 份可核公告', items);
}

function catalogEtfs(e, national) {
  const many = key => (e.rows || []).filter(r => num(r[key])).length;
  const estimated = e.estimatedCount ?? many('estimatedFlow');
  const nav = e.navCount ?? many('nav');
  const names = ['上交所基金目录', '深交所 ETF 规模', '上交所申赎清单', '深交所申赎清单'];
  const refs = (e.sources || []).map((s,i) => typeof s === 'string' ? [names[i] || '原件', s] : [s.name, s.url]);
  const items = [
    catalogItem('样本范围与分类', '样本来自沪深交易所期末份额表。按交易所产品类别、基金名称和跟踪指数分类，存疑产品列入待核。货币类含深市表内 3 只，沪市交易型货币基金另表披露。',
      [...refs.slice(0,2), ['上交所交易型货币基金专表', e.inventoryScope?.excludedSource]]),
    catalogItem('上市份额', '使用相邻交易日期末份额，单位为亿份。可核时点样本保留统计日和证据时间。',
      [['11 月 30 日交易所份额 · 固定归档时间见证',
        'https://github.com/NGZheWee/national-team-tracker/commit/a079f6593d89561c7fe1b6d75676d6be05303d32']]),
    catalogItem('单位净值与估算净申赎', '可比份额变动乘以同日每份净值，金额单位为亿元。货币基金、缺少前日份额或当日净值、份额增减幅度达到 30% 待核的产品均不计入金额小计。' +
      '截至本视图时点可核净值的有 ' + fmt(nav,0) + ' 只。沪市官网申赎清单 08:30 披露，晚于次晨 08:15 截止。',
      [...refs.slice(2,4), ['上交所 · 申赎清单披露时间通知', 'https://www.sse.com.cn/assortment/fund/etf/rules/c/c_20150911_3985184.shtml'], ['159915 · 12 月 2 日申赎清单（核前一交易日净值）', state.view==='morning' ?
        'https://reportdocs.static.szse.cn/files/text/ETFDown/pcf_159915_20261202.xml' : null]]),
  ];
  if (e.corporateActions) {
    const a = e.corporateActions;
    items.push(catalogItem('首日上市与份额变动筛查', a.note, (a.sources || []).map(s => [s.name,s.url])));
  }
  if (national?.length) {
    items.push(catalogItem('国家队 ETF 观察组合', '组合、逐只申赎和年报持仓来自国家队资金动向项目。份额时点按固定历史提交核对，两市日行情分别查交易所原表。',
      national.map(s => [s.name,s.url])));
  }
  const review = Number(e.reviewEstimatedCount) > 0 ? ' · 回查估算 ' + fmt(e.reviewEstimatedCount,0) + ' 只' : '';
  return catalogGroup('ETF 份额与净申赎', fmt(e.products,0) + ' 只产品 · 截点可估算 ' +
    fmt(estimated,0) + ' 只' + review, items);
}

function catalogSectors(s, styles) {
  const primary = s.primaryCount ?? s.rows?.filter(r => r.level===1).length;
  const secondary = s.secondaryCount ?? s.rows?.filter(r => r.level===2).length;
  return catalogGroup('行业与风格', primary + ' 个一级行业 · ' + secondary + ' 个二级行业有行情', [
    catalogItem('申万行业行情', '收盘、涨跌、换手率和成交额占比取申万日表。原表中申万 A 指（801003）的成交额占比为 100%。历史日表首发分钟待核。',
      [['申万研究 · 指数分析', s.sources[0]], ['12 月 1 日 · 成交额占比分母原表', s.shareBasis?.source]]),
    catalogItem('行业相对强弱', '以五个交易日前收盘为起点，行业五日涨跌幅减中证全指同期涨跌幅，单位为百分点。',
      [['中证全指 000985 · 官方行情', s.benchmark?.source || s.sources[1]]]),
    catalogItem('一级与二级归属', '申万 2021 版分类表给出行业分类码和层级，与申万日表按名称匹配，再使用日表中的指数代码。',
      [['申万研究 · 分类代码表（XLS）', 'https://www.swsresearch.com/swindex/pdf/SwClass2021/SwClassCode_2021.xls'],
       ['申万研究 · 行业分类下载中心', 'https://www.swsresearch.com/institute_sw/allIndex/downloadCenter/industryType']]),
    catalogItem('价值与成长风格', '在沪深 300 和中证 500 各自母指数内比较成长、价值指数。取 11 月 24 日至 12 月 1 日六个收盘点计算五交易日变化。',
      [[styles?.name || '中证指数 · 风格指数日行情及编制方案',
        styles?.url || 'https://www.csindex.com.cn/#/indices/family/detail?indexCode=000918'],
       ...(styles?.references || []).flatMap(r => [[r.name+'编制方案', r.methodUrl], [r.name+'日线', r.daySource]])]),
  ]);
}

function sourcesPage() {
  const c = data.catalog || data;
  const markets = catalogMarkets(c.market);
  const release = state.view === 'close' ? '本日亚洲收盘及 11 月 30 日美股收盘' : '本日亚洲收盘及 12 月 1 日美股收盘';
  const global=data.marketReview?catalogGroup('外围市场','复核行情',data.sections.filter(s=>s.id.startsWith('global-')).flatMap(s=>
   s.rows.map(r=>catalogItem(globalQuoteName(r),r.date+' · '+r.detail,[[r.sourceName,r.sourceUrl]])))):catalogGlobal(c.global);
  const groups = [markets.market, global, catalogFunds(c.flows), catalogEtfs(c.etfs, c.national?.sources || c.national),
    catalogSectors(c.sectors, c.styles?.source || c.styles), markets.short];
  const issue = 'data/2026-12-01/' + state.view + '.json';
  return sectionBlock('catalog', panel('指标来源', groups.join(''))) +
    sectionBlock('downloads', panel('快照与下载', snapshotTime('观察截止',data.cutoff)+note((data.marketReview?'市场全貌按交易日复核':esc(release)) + '。取价和披露时刻分列，注明“历史回查”的记录仅能确认归档数值。') +
      '<div class="footlinks">'+reviewDownload()+'<a href="' + issue + '" download>下载本视图 JSON</a>' +
      '<a href="data/manifest.json">查看数据清单</a></div>'));
}
