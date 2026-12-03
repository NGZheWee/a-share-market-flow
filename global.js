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

function globalLinks(sourceIds, sources) {
  return [...new Set(sourceIds || [])].map(id => sources.get(id))
    .filter(Boolean).map(source => link(source.name, source.url)).join(' · ');
}

function globalAmount(a) {
  if (num(a.turnover)) {
    return (a.turnoverApprox ? '约 ' : '') + fmt(a.turnover, a.turnoverPrecision ?? 2) +
      ' <small>' + esc(a.turnoverUnit) + '</small>' +
      (!a.turnoverEvidenceAt ? '<span class="code">历史回查</span>' : '');
  }
  if (a.turnoverScope?.startsWith('同市场')) {
    return '<span class="subtle">' + esc(a.turnoverScope) + '</span>';
  }
  return num(a.turnoverRetrospective) ? '<span class="subtle">披露时刻待核</span>' : '—';
}

function globalTimestamp(a) {
  if (a.observedAt) return esc(globalClock(a.observedAt));
  if (a.availableAt) return '<small>报道 </small>' + esc(globalClock(a.availableAt));
  return num(a.value) ? '—' : '<span class="subtle">同源收盘待核</span>';
}

function globalEvidence(item, sectionId, sources, checkedAt) {
  if (!item) return '<div id="global-detail-' + esc(sectionId) + '"></div>';
  const a = globalObservation(item);
  const lines = [];
  if (a.note) lines.push(note(esc(a.note)));
  if (a.observedAt || num(a.value)) {
    const clock = a.observedAt ? '取价 ' + globalClock(a.observedAt) : '收盘分钟待核';
    const publication = a.availableAt ? '可核原件时间 ' + globalClock(a.availableAt) : '收盘数值来自历史回查，原件首次披露时刻待核';
    lines.push(note(esc(clock + '　·　' + publication + '（北京时间）')));
  }
  const priceSource = globalLinks(a.sourceIds, sources);
  if (priceSource) lines.push(note((num(a.value) ? '报价来源　' : '查核入口　') + priceSource));

  if (a.turnoverScope && !a.turnoverScope.startsWith('同市场')) {
    const amount = num(a.turnover) ? globalAmount(a) + ' · ' : '';
    lines.push(note('市场成交　' + amount + esc(a.turnoverScope)));
    if (a.turnoverNote) lines.push(note(esc(a.turnoverNote)));
    if (num(a.turnoverRetrospective)) {
      lines.push(note('归档回查金额 ' + fmt(a.turnoverRetrospective, a.turnoverPrecision ?? 2) + ' ' + esc(a.turnoverUnit) +
        '。当时的首发时刻待核。'));
    }
    const turnoverSource = globalLinks(a.turnoverSourceIds, sources);
    if (turnoverSource) lines.push(note('成交来源　' + turnoverSource));
  }

  const history = (item.history || []).filter(point => point.date <= a.date && num(point.value));
  if (history.length >= 5 && num(a.value)) {
    if (history[history.length - 1].date < a.date) {
      history.push({date: a.date, value: a.value});
    }
    lines.push(plot(history, {
      title: item.name + '近期收盘走势', label: '收盘', unit: item.unit,
      precision: globalPricePrecision(item.id), axisPrecision: item.id === 'vixy' ? 1 : 0,
      height: 145,
    }));
  }
  if (checkedAt) lines.push(note('本期交易所行情文件回查　' + esc(globalClock(checkedAt)) + '（北京时间）'));
  return '<div class="detail" id="global-detail-' + esc(sectionId) + '"><h3>' +
    esc(item.name) + '</h3>' + lines.join('') + '</div>';
}

function renderGlobalPanels(g) {
  if (!g?.sections?.length) return '';
  const sources = new Map((g.sources || []).map(source => [source.id, source]));
  const chosen = state.globalSelected || {};
  return g.sections.map(section => {
    const equity = section.id === 'global-equity';
    const headers = equity ? ['指数', '收盘（点）', '涨跌幅', '当地交易日', '市场成交额']
                           : ['品种', '报价', '涨跌幅', '所属交易日', '北京时间'];
    let lines = '';
    let previousGroup = '';
    for (const item of section.rows) {
      const a = globalObservation(item);
      const active = chosen[section.id] === item.id;
      if (equity) {
        const group = item.region === '美国' ? '美国' : '亚洲';
        if (group !== previousGroup) {
          lines += '<tr class="group"><th scope="rowgroup" colspan="5">' + group + '</th></tr>';
          previousGroup = group;
        }
      }
      const identity = '<button type="button" class="pick" data-global-row="' + esc(item.id) +
        '" data-global-section="' + esc(section.id) + '" aria-expanded="' + active +
        '" aria-controls="global-detail-' + esc(section.id) + '">' + esc(item.name) + '</button>';
      const region = equity && item.region !== '美国' ? '<span class="code">' + esc(item.region) + '</span>' : '';
      const unit = !equity && num(a.value) ? ' <small>' + esc(item.unit) + '</small>' : '';
      const timing = num(a.value) && !a.availableAt ? '<span class="code">历史回查</span>' : '';
      lines += row([identity + region, fmt(a.value, globalPricePrecision(item.id)) + unit + timing,
        colored(a.changePct, '%'), esc(a.date || '—'), equity ? globalAmount(a) : globalTimestamp(a)]);
    }
    const detail = section.rows.find(item => item.id === chosen[section.id]);
    let body = table(headers, lines) + globalEvidence(detail, section.id, sources, g.checkedAt);
    if (equity) {
      const amounts = section.rows.map(item => globalObservation(item))
        .filter(a => a.turnoverScope && !a.turnoverScope.startsWith('同市场'))
        .map(a => '<li>' + esc(a.turnoverScope) + (a.turnoverNote ? '。' + esc(a.turnoverNote) : '') +
          '　' + globalLinks(a.turnoverSourceIds, sources) + '</li>').join('');
      body += info('各市场成交口径与来源', '<ul class="source-list">' + amounts + '</ul>');
    }
    const us = section.rows.find(item => item.region === '美国');
    const asia = section.rows.find(item => item.region === '中国香港');
    const dates = equity && us && asia ? '亚洲 ' + globalObservation(asia).date.slice(5) +
      ' · 美国 ' + globalObservation(us).date.slice(5) : '北京时间 · 点击品种查看来源';
    const coverage = equity ? section.rows.length+' 个指数' : '期指、波动率与汇率 · '+section.rows.length+' 个品种';
    return panel(section.title, body, esc(coverage+' · '+dates), 'global-' + section.id);
  }).join('');
}

content.addEventListener('click', event => {
  const button = event.target.closest('button[data-global-row]');
  if (!button) return;
  const {globalRow: id, globalSection: section} = button.dataset;
  const selected = state.globalSelected || (state.globalSelected = {});
  selected[section] = selected[section] === id ? null : id;
  state[section==='global-equity'?'globalEquity':'globalCross']=selected[section]||'';
  syncRoute();
  const tableBox = button.closest('.tablebox');
  const scrollLeft = tableBox?.scrollLeft || 0;
  const layout = captureLayout();
  render();
  restoreLayout(layout);
  const panelElement = document.getElementById('global-' + section);
  const replacement = Array.from(panelElement.querySelectorAll('button[data-global-row]'))
    .find(item => item.dataset.globalRow === id);
  replacement?.focus({preventScroll: true});
  if (replacement) replacement.closest('.tablebox').scrollLeft = scrollLeft;
  if (selected[section]) document.getElementById('global-detail-' + section)?.scrollIntoView({block:'nearest'});
});
