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
  var warehouse = ozon ? 'FBO' : root.dataset.compare;
  var market = warehouse === 'FBY', wb = warehouse === 'FBW';
  var scheme = warehouse;
  var storageKey = warehouse ? 'mpcalc-' + root.dataset.mp : 'mpcalc';
  var $ = function (id) { return document.getElementById(id); };
  var num = function (id) { return Number($(id).value); };
  var rub = function (v) { return Number.isFinite(v) ? Math.round(v).toLocaleString('ru-RU') + ' ₽' : '—'; };
  var pct = function (v) { return Number.isFinite(v) ? (Math.round(v * 10) / 10).toLocaleString('ru-RU') + '%' : '—'; };

  function compute(P, s) {
    var b = s.buyout / 100;
    var outbound = s.logistics + s.handling;
    var last = s.standard ? Math.min(P * 0.05, 1000) : s.last;
    var losses = (1 - b) / b * (outbound + s.back);
    var logi = outbound + last + losses;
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
      fee: fee, logi: logi, last: last, losses: losses, ads: ads, vat: vat, tax: tax, profit: profit,
      other: s.storage + s.other, payout: P - fee - logi - s.storage,
      margin: P > 0 ? profit / P * 100 : NaN, roi: s.cost > 0 ? profit / s.cost * 100 : NaN
    };
  }

  function read(mode, price) {
    var seller = warehouse && (mode || scheme) === 'FBS';
    var field = function (id) { return num(id + (seller ? '-fbs' : '')); };
    var values = {
      payment: market ? 0.12 / num('c-quantity') : current === 'ym' ? num('c-payment') : 0,
      cost: num('c-cost'), commission: field('c-commission'), acquiring: num('c-acquiring'),
      logistics: field('c-logistics'), back: field('c-back'), buyout: field('c-buyout'),
      handling: warehouse ? field('c-handling') : 0, last: ozon || market ? field('c-last') : 0,
      storage: field('c-storage'), other: num('c-other'), ads: num('c-ads'),
      tax: $('c-tax').value, taxRate: num('c-taxrate'), vat: num('c-vat')
    };
    if (market && $('c-delivery').value === 'auto') {
      var liters = Math.ceil(num('c-volume'));
      if (smallItem(price === undefined ? num('c-price') : price)) {
        values.commission = 42;
        values.logistics = values.last = values.back = 0;
      } else {
        values.standard = true;
        values.logistics = Math.min(5500, 92 + 8 * (Math.min(liters, 200) - 1) + 5 * Math.max(0, liters - 200));
        values.back = 15 + (seller && $('c-return').value === 'local' ? 0 : values.logistics);
      }
    }
    return values;
  }

  // Срез тарифов Маркета на 26.12.2026. Подбор цены ведём в текущем диапазоне.
  function smallItem(price) { return price <= 300 && num('c-volume') <= 5; }

  function syncMarket() {
    var auto = $('c-delivery').value === 'auto';
    var bundle = auto && smallItem(num('c-price'));
    var own = $('c-schedule').value === 'custom';
    if (!own) $('c-acquiring').value = $('c-schedule').value;
    $('c-acquiring').readOnly = !own;
    $('c-volume').disabled = !auto;
    $('c-return').disabled = !auto || bundle;
    $('market-info').textContent = !auto ? 'Укажите в колонках свои тарифы. Не дублируйте услуги, включённые в размещение.'
      : bundle ? 'Единый тариф 42% для обеих схем включает доставку и возврат. Ставки размещения ниже нужны только для подбора цены свыше 300 ₽.'
      : 'Среднюю милю, доставку и возврат считаем по объёму и цене. Возврат рассчитан для одной штуки в отправлении.';
    root.querySelectorAll('[data-manual]').forEach(function (row) {
      row.hidden = row.dataset.manual === 'commission' ? false : auto;
      row.querySelectorAll('input').forEach(function (el) { el.disabled = row.hidden; });
    });
  }

  function solvePrice(s, targetMargin) {
    if (market && $('c-delivery').value === 'auto' && num('c-volume') <= 5) {
      // На границе 300 ₽ комиссия и доставка меняются скачком.
      // Ищем минимальную целую цену внутри каждого тарифа по отдельности.
      var low = priceInRange(read(scheme, 300), targetMargin, 1, 300);
      return Number.isFinite(low) ? low : priceInRange(read(scheme, 301), targetMargin, 301, 1e7);
    }
    // цена, при которой маржа = targetMargin; бисекция, прибыль растёт с ценой
    var lo = 0, hi = 1e7;
    var f = function (P) { return compute(P, s).profit - P * targetMargin / 100; };
    if (!Number.isFinite(f(hi)) || f(hi) < 0) return NaN;
    for (var i = 0; i < 80; i++) { var mid = (lo + hi) / 2; if (f(mid) >= 0) hi = mid; else lo = mid; }
    return hi;
  }

  function priceInRange(s, margin, lo, hi) {
    function enough(p) { return compute(p, s).profit >= p * margin / 100 - 1e-8; }
    if (!enough(hi)) return NaN;
    while (lo < hi) {
      var mid = Math.floor((lo + hi) / 2);
      if (enough(mid)) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  function render() {
    if (market) syncMarket();
    if ($('payment-field')) {
      $('payment-field').hidden = current !== 'ym';
      $('c-payment').disabled = current !== 'ym';
    }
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
    if (warehouse) {
      $('oz-breakdown').textContent = scheme;
      $('oz-fbo').textContent = $('oz-fbs').textContent = $('oz-diff').textContent = '—';
      $('oz-warning').textContent = '';
      if (!ozon) $('rate-impact').textContent = '';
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
    if (warehouse) {
      var fbo = compute(P, read(warehouse)).profit, fbs = compute(P, read('FBS')).profit;
      var difference = Math.round(fbo * 100) - Math.round(fbs * 100);
      $('oz-fbo').textContent = money(fbo);
      $('oz-fbs').textContent = money(fbs);
      $('oz-diff').textContent = !difference ? 'Результаты совпадают.'
        : 'По схеме ' + (difference > 0 ? warehouse : 'FBS') + ' результат выше на ' + money(Math.abs(difference) / 100) + ' за продажу.';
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
    if (warehouse) {
      var name = market ? (s.standard || $('c-delivery').value === 'manual' ? 'Размещение' : 'Единый тариф') :
        wb ? 'Комиссия WB (КВВ)' : 'Вознаграждение Ozon';
      parts.splice(1, 2, ['fee', name, P * s.commission / 100],
        ['acquiring', market ? 'Перевод платежа' : 'Эквайринг', P * s.acquiring / 100],
        ['logi', market ? 'Средняя миля' : wb ? 'Доставка' : 'Перевозка и выдача', s.logistics + (ozon ? r.last : 0)],
        ['handling', 'Обработка и передача', s.handling],
        ['returns', 'Расходы на невыкупы', r.losses]);
      if (market) parts.splice(3, 0, ['payment', 'Приём платежа', s.payment], ['last', 'Доставка покупателю', r.last]);
      if (!ozon) {
        parts.splice(-3, 1, ['other', 'Хранение', s.storage], ['misc', 'Прочее', s.other]);
        $('r-payout').textContent = money(r.payout);
      }
    }
    var total = parts.reduce(function (a, p) { return a + Math.max(p[2], 0); }, 0) || 1;
    $('r-bar').innerHTML = parts.map(function (p) {
      return '<i style="width:' + (Math.max(p[2], 0) / total * 100) + '%;background:' + COLORS[p[0]] + '"></i>';
    }).join('');
    $('r-legend').innerHTML = parts.map(function (p) {
      return '<li style="--c:' + COLORS[p[0]] + '"><em>' + p[1] + '</em><span>' + (warehouse ? money(p[2]) : rub(p[2])) + (P > 0 ? ' · ' + pct(p[2] / P * 100) : '') + '</span></li>';
    }).join('');

    var t = solvePrice(s, num('c-target'));
    $('r-target').textContent = isFinite(t) ? rub(Math.ceil(t)) : 'недостижимо при этих ставках';
    if (warehouse) {
      big.textContent = money(r.profit);
      if (wb && s.commission <= 99) {
        var increased = Object.assign({}, s, {commission: s.commission + 1});
        var price = solvePrice(increased, 0);
        $('rate-impact').textContent = 'Если КВВ вырастет на 1 п. п., комиссия увеличится на ' + money(P / 100) +
          ', прибыль составит ' + money(compute(P, increased).profit) + '. Цена без убытка — ' +
          (Number.isFinite(price) ? rub(Math.ceil(price)) : 'недостижима') + '.';
      }
      if (market) {
        $('rate-impact').textContent = 'За перевод при ставке ' + pct(s.acquiring) + ' удержат ' + money(P * s.acquiring / 100) +
          '. Разница между ежедневной выплатой и отсрочкой на 4 недели — ' + money(P * 0.017) + ' на штуку.';
        if ($('c-delivery').value === 'auto') {
          if ([t, breakeven].some(function (x) { return isFinite(x) && smallItem(Math.ceil(x)) !== smallItem(P); })) {
            $('oz-warning').textContent = 'При подборе цены учли смену тарифа на границе 300 ₽. Выше неё действует введённая ставка размещения по категории.';
          }
        }
      }
      if (ozon && [t, breakeven].some(function (x) { return isFinite(x) && (Math.ceil(x) <= 300) !== (P <= 300); })) {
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
  } else if (!warehouse) {
    applyPreset(current);
    return;
  }
  if (warehouse) initComparison();
  render();

  function money(value) {
    return value.toLocaleString('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' ₽';
  }

  function initComparison() {
    COLORS.payment = '#ab76a3';
    COLORS.last = '#4775b7';
    COLORS.misc = '#646b7e';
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
    if (wb && location.hash === '#from-logistics') {
      var notice = $('from-logistics');
      notice.hidden = false;
      try {
        var quote = JSON.parse(sessionStorage.getItem('wb-quote'));
        sessionStorage.removeItem('wb-quote');
        if (quote) {
          $('c-logistics').value = quote.outbound;
          $('c-back').value = quote.back;
          $('c-buyout').value = quote.buyout;
          notice.textContent = 'В FBW перенесены прямая доставка, обратная доставка и выкуп. Данные FBS сохранены.';
        }
      } catch (e) { /* Видимая подсказка о ручном вводе. */ }
    }
    if (ozon && location.hash === '#from-logistics') {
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
