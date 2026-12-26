/* Калькулятор юнит-экономики для маркетплейсов. semrack.ru */
(function () {
  'use strict';

  // Учебные примеры. Ставки продавец вводит из своего кабинета.
  var PRESETS = {
    wb: { name: 'Wildberries', commission: 30, acquiring: 2, logistics: 80, back: 50, buyout: 80, storage: 5 },
    ozon: { name: 'Ozon', commission: 45, acquiring: 1.5, logistics: 90, back: 40, buyout: 90, storage: 5 },
    ym: { name: 'Яндекс Маркет', commission: 20, acquiring: 2.8, logistics: 140, back: 60, buyout: 95, storage: 3 }
  };
  var COLORS = { cost: '#8a94a6', fee: '#5b3df5', logi: '#2f9bff', ads: '#f08a24', other: '#c3a3ff', tax: '#d6455d', profit: '#0a7d4f' };

  var root = document.getElementById('calc');
  if (!root) return;
  var ozon = root.hasAttribute('data-ozon');
  var scheme = 'FBO';
  var storageKey = ozon ? 'mpcalc-ozon' : 'mpcalc';
  var $ = function (id) { return document.getElementById(id); };
  var num = function (id) { return Number($(id).value); };
  var rub = function (v) { return Number.isFinite(v) ? Math.round(v).toLocaleString('ru-RU') + ' ₽' : '—'; };
  var pct = function (v) { return Number.isFinite(v) ? (Math.round(v * 10) / 10).toLocaleString('ru-RU') + '%' : '—'; };

  function compute(P, s) {
    var b = s.buyout / 100;
    var outbound = s.logistics + s.handling;
    var logi = outbound + s.last + (1 - b) / b * (outbound + s.back);
    var fee = P * s.commission / 100 + P * s.acquiring / 100 + s.payment;
    var ads = P * s.ads / 100;
    var vat = s.vat > 0 ? P * s.vat / (100 + s.vat) : 0;
    var income = P - vat;
    var expenses = s.cost + fee + logi + s.storage + s.other + ads;
    var tax;
    if (s.tax === 'usn15') tax = Math.max((income - expenses) * s.taxRate / 100, income * 0.01);
    else tax = income * s.taxRate / 100;
    var profit = income - expenses - tax;
    return {
      fee: fee, logi: logi, ads: ads, vat: vat, tax: tax, profit: profit,
      other: s.storage + s.other, payout: P - fee - logi - s.storage,
      margin: P > 0 ? profit / P * 100 : NaN, roi: s.cost > 0 ? profit / s.cost * 100 : NaN
    };
  }

  function read(mode) {
    var field = function (id) { return num(id + (ozon && (mode || scheme) === 'FBS' ? '-fbs' : '')); };
    return {
      payment: current === 'ym' ? num('c-payment') : 0,
      cost: num('c-cost'), commission: field('c-commission'), acquiring: num('c-acquiring'),
      logistics: field('c-logistics'), back: field('c-back'), buyout: field('c-buyout'),
      handling: ozon ? field('c-handling') : 0, last: ozon ? field('c-last') : 0,
      storage: field('c-storage'), other: num('c-other'), ads: num('c-ads'),
      tax: $('c-tax').value, taxRate: num('c-taxrate'), vat: num('c-vat')
    };
  }

  function solvePrice(s, targetMargin) {
    // цена, при которой маржа = targetMargin; бисекция, прибыль растёт с ценой
    var lo = 0, hi = 1e7;
    var f = function (P) { return compute(P, s).profit - P * targetMargin / 100; };
    if (!Number.isFinite(f(hi)) || f(hi) < 0) return NaN;
    for (var i = 0; i < 80; i++) { var mid = (lo + hi) / 2; if (f(mid) >= 0) hi = mid; else lo = mid; }
    return hi;
  }

  function render() {
    $('payment-field').hidden = current !== 'ym';
    $('c-payment').disabled = current !== 'ym';
    var invalid = Array.from(root.querySelectorAll('input[type="number"]')).filter(function (input) {
      if (input.disabled) return false;
      var bad = input.value === '' || !input.validity.valid || !Number.isFinite(Number(input.value));
      if (bad) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
      return bad;
    });
    var message = $('r-error');
    var big = $('r-profit');
    var s = read();
    if (ozon) {
      $('oz-breakdown').textContent = scheme;
      $('oz-fbo').textContent = $('oz-fbs').textContent = $('oz-diff').textContent = '—';
      $('oz-warning').textContent = '';
    }
    if (invalid.length || s.buyout === 0) {
      message.textContent = s.buyout === 0 && !invalid.length
        ? 'При выкупе 0% продаж нет: прибыль на одну продажу посчитать нельзя.'
        : 'Проверьте выделенные поля: значения должны быть заполнены и находиться в допустимом диапазоне.';
      big.className = 'big';
      ['r-profit','r-margin','r-roi','r-payout','r-be','r-target'].forEach(function (id) { $(id).textContent = '—'; });
      $('r-bar').textContent = '';
      $('r-legend').textContent = '';
      return;
    }
    message.textContent = '';
    var P = num('c-price'), r = compute(P, s);
    if (ozon) {
      var fbo = compute(P, read('FBO')).profit, fbs = compute(P, read('FBS')).profit;
      var difference = Math.round(fbo * 100) - Math.round(fbs * 100);
      $('oz-fbo').textContent = money(fbo);
      $('oz-fbs').textContent = money(fbs);
      $('oz-diff').textContent = !difference ? 'Результаты совпадают.'
        : 'По схеме ' + (difference > 0 ? 'FBO' : 'FBS') + ' результат выше на ' + money(Math.abs(difference) / 100) + ' за продажу.';
      if (Math.max(fbo, fbs) < 0) $('oz-diff').textContent += ' Обе схемы убыточны.';
    }
    big.textContent = rub(r.profit);
    big.className = 'big ' + (r.profit >= 0 ? 'pos' : 'neg');
    $('r-margin').textContent = pct(r.margin);
    $('r-roi').textContent = pct(r.roi);
    $('r-payout').textContent = rub(r.payout);
    var breakeven = solvePrice(s, 0);
    $('r-be').textContent = Number.isFinite(breakeven) ? rub(Math.ceil(breakeven)) : 'Недостижима';

    var parts = [
      ['cost', 'Себестоимость', s.cost], ['fee', current === 'ym' ? 'Размещение и платежи' : 'Комиссия и эквайринг', r.fee],
      ['logi', 'Логистика с учётом невыкупов', r.logi], ['ads', 'Реклама', r.ads],
      ['other', 'Хранение и прочее', r.other], ['tax', 'Налоги (УСН + НДС)', r.tax + r.vat],
      ['profit', 'Прибыль', r.profit]
    ];
    var total = parts.reduce(function (a, p) { return a + Math.max(p[2], 0); }, 0) || 1;
    if (ozon) {
      parts.splice(1, 2, ['fee', 'Вознаграждение Ozon', P * s.commission / 100],
        ['acquiring', 'Эквайринг', P * s.acquiring / 100],
        ['logi', 'Перевозка и выдача', s.logistics + s.last],
        ['handling', 'Обработка и передача', s.handling],
        ['returns', 'Расходы на невыкупы', (100 - s.buyout) / s.buyout * (s.logistics + s.handling + s.back)]);
    }
    $('r-bar').innerHTML = parts.map(function (p) {
      return '<i style="width:' + (Math.max(p[2], 0) / total * 100) + '%;background:' + COLORS[p[0]] + '"></i>';
    }).join('');
    $('r-legend').innerHTML = parts.map(function (p) {
      return '<li style="--c:' + COLORS[p[0]] + '"><em>' + p[1] + '</em><span>' + (ozon ? money(p[2]) : rub(p[2])) + (P > 0 ? ' · ' + pct(p[2] / P * 100) : '') + '</span></li>';
    }).join('');

    var t = solvePrice(s, num('c-target'));
    $('r-target').textContent = isFinite(t) ? rub(Math.ceil(t)) : 'недостижимо при этих ставках';
    if (ozon) {
      big.textContent = money(r.profit);
      if ([t, breakeven].some(function (x) { return isFinite(x) && (Math.ceil(x) <= 300) !== (P <= 300); })) {
        $('oz-warning').textContent = 'Расчётная цена переходит границу 300 ₽. Проверьте другой тариф логистики и комиссию.';
      }
    }
    try { localStorage.setItem(storageKey, JSON.stringify(collect())); } catch (e) {}
  }

  function collect() {
    var o = {};
    root.querySelectorAll('input,select').forEach(function (el) { o[el.id] = el.value; });
    o.mp = current; return o;
  }

  var current = root.getAttribute('data-mp') || 'wb';
  function applyPreset(mp) {
    var p = PRESETS[mp]; current = mp;
    $('c-payment').value = 0.12;
    $('c-commission').value = p.commission; $('c-acquiring').value = p.acquiring;
    $('c-logistics').value = p.logistics; $('c-back').value = p.back;
    $('c-buyout').value = p.buyout; $('c-storage').value = p.storage;
    root.querySelectorAll('button[data-mp]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.mp === mp); });
    render();
  }

  root.querySelectorAll('button[data-mp]').forEach(function (b) {
    b.addEventListener('click', function () { applyPreset(b.dataset.mp); });
  });
  $('c-tax').addEventListener('change', function () { $('c-taxrate').value = this.value === 'usn15' ? 15 : 6; render(); });
  root.addEventListener('input', render);

  // Переносим только расходы, зависящие от продажи. Суммы не попадают в URL.
  var transfer = $('to-breakeven');
  if (transfer) transfer.addEventListener('click', function () {
    render();
    if ($('r-error').textContent) {
      var field = root.querySelector('[aria-invalid="true"]') || $('c-buyout');
      field.focus();
      return;
    }
    var price = num('c-price'), s = read(), r = compute(price, s);
    try {
      sessionStorage.setItem('semrack-unit', JSON.stringify({
        price: (price - r.vat).toFixed(2),
        variable: (s.cost + r.fee + r.logi + r.ads).toFixed(2)
      }));
      location.assign('/tochka-bezubytochnosti/#from-unit');
    } catch (e) {
      $('r-error').textContent = 'Браузер запретил перенос. Откройте расчёт точки безубыточности и введите суммы вручную.';
    }
  });

  // восстановление прошлых значений на этой же странице
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(storageKey) || (ozon && localStorage.getItem('mpcalc')) || 'null'); } catch (e) {}
  if (saved && Object.prototype.hasOwnProperty.call(PRESETS, saved.mp) && (saved.mp === current || root.hasAttribute('data-any'))) {
    current = saved.mp || current;
    Object.keys(saved).forEach(function (k) { if ($(k)) $(k).value = saved[k]; });
    root.querySelectorAll('button[data-mp]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.mp === current); });
  } else if (!ozon) {
    applyPreset(current);
    return;
  }
  if (ozon) initOzon();
  render();

  function money(value) {
    return value.toLocaleString('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' ₽';
  }

  function initOzon() {
    COLORS.acquiring = '#9769dd';
    COLORS.handling = '#0078a6';
    COLORS.returns = '#00a59b';
    var buttons = root.querySelectorAll('button[data-scheme]');
    function select(value) {
      scheme = value;
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.scheme === value); });
    }
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { select(b.dataset.scheme); render(); });
    });
    if (location.hash === '#from-logistics') {
      var info = $('from-logistics');
      info.hidden = false;
      try {
        var data = JSON.parse(sessionStorage.getItem('ozon-quote'));
        sessionStorage.removeItem('ozon-quote');
        if (data && ['FBO', 'FBS'].includes(data.scheme)) {
          select(data.scheme);
          $('c-price').value = data.price;
          ['logistics', 'handling', 'back', 'last', 'buyout'].forEach(function (k) {
            $('c-' + k + (scheme === 'FBS' ? '-fbs' : '')).value = data[k];
          });
          info.textContent = 'Перенесены общая цена и расходы ' + scheme + ' по маршруту «' + data.route +
            '». Проверьте комиссию и тариф второй схемы. Суммы сохраняются до ручного изменения.';
        }
      } catch (e) { /* При запрете хранения оставляем уведомление о ручном вводе. */ }
    }
    root.querySelectorAll('a[data-quote]').forEach(function (a) {
      a.addEventListener('click', function (event) {
        if (!root.querySelector('form').reportValidity()) {
          event.preventDefault();
          return;
        }
        var mode = a.dataset.quote, s = read(mode);
        try {
          sessionStorage.setItem('ozon-product', JSON.stringify({
            scheme: mode, price: num('c-price'), buyout: s.buyout, handling: s.handling, last: s.last
          }));
        } catch (e) { /* Доступен и ручной ввод. */ }
      });
    });
  }
})();
