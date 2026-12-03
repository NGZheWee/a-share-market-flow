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
  if (a.availableAt) return '<small>披露 </small>' + esc(globalClock(a.availableAt));
  return num(a.value) ? '—' : '<span class="subtle">收盘待核</span>';
}

function globalEvidence(item, sectionId, sources) {
  if (!item) return '<div id="global-detail-' + esc(sectionId) + '"></div>';
  const a = globalObservation(item);
  const lines = [], method = [];
  if (a.note) method.push(note(esc(a.note)));
  if (a.observedAt || num(a.value)) {
    const clock = a.observedAt ? '取价 ' + globalClock(a.observedAt) : '取价时刻待核';
    const publication = a.availableAt ? '原件 ' + globalClock(a.availableAt) : '首次披露时刻待核';
    lines.push(note('北京时间　'+esc(clock+' · '+publication)));
  } else if (!num(a.value)) {
    lines.push(note('该交易日的直接成交收盘价待核。'));
  }
  const priceSource = globalLinks(a.sourceIds, sources);
  if (priceSource) method.push(note((num(a.value) ? '报价原件　' : '查询入口　') + priceSource));

  if (a.turnoverScope && !a.turnoverScope.startsWith('同市场')) {
    lines.push(note('成交范围　' + esc(a.turnoverScope)));
    if (a.turnoverNote) method.push(note(esc(a.turnoverNote)));
    if (num(a.turnoverRetrospective)) {
      lines.push(note('原表回查　' + fmt(a.turnoverRetrospective, a.turnoverPrecision ?? 2) + ' ' + esc(a.turnoverUnit) + ' · 首发时刻待核'));
    }
    const turnoverSource = globalLinks(a.turnoverSourceIds, sources);
    if (turnoverSource) method.push(note('成交原件　' + turnoverSource));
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
  return '<div class="detail" id="global-detail-' + esc(sectionId) + '"><div class="panel-head"><h3>' +
    esc(item.name) + '</h3>' + infoTip(item.name+'报价与成交来源',method.join('')) + '</div>'+lines.join('')+'</div>';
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
    const body = table(headers, lines) + globalEvidence(detail, section.id, sources);
    const help=equity
      ? '交易日按各地市场列示。市场成交额以当地货币计量，同一市场只列一次。历史回查表示该日行情已核，首次披露时刻待核。'
      : '夜盘期货、ETF 和外汇按各自交易时段取价。报价时间统一换算为北京时间。';
    return panel(section.title, body, '', 'global-' + section.id, help);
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
