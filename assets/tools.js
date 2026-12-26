/* Узкие калькуляторы селлера. semrack.ru */
(function () {
  'use strict';
  var root = document.getElementById('tool');
  if (!root) return;
  var wbQuote;
  var $ = function (id) { return document.getElementById(id); };
  var n = function (id) { var v = parseFloat(String($(id).value).replace(',', '.')); return isFinite(v) ? v : 0; };
  var rub = function (v, d) { if (!isFinite(v)) return '—'; var k = Math.pow(10, d || 0); return (v < 0 ? '−' : '') + (Math.round(Math.abs(v) * k) / k).toLocaleString('ru-RU') + ' ₽'; };
  var pct = function (v) { return isFinite(v) ? (Math.round(v * 10) / 10).toLocaleString('ru-RU') + '%' : '—'; };
  var num = function (v, d) { if (!Number.isFinite(v)) return '—'; var k = Math.pow(10, d || 0); return isFinite(v) ? (Math.round(v * k) / k).toLocaleString('ru-RU') : '—'; };
  var set = function (id, t, cls) { var el = $(id); if (!el) return; el.textContent = t; if (cls !== undefined) el.className = cls; };

  var TOOLS = {
    // Логистика Wildberries по литражу
    'wb-logistics': function () {
      var liters = n('t-l') * n('t-w') * n('t-h') / 1000;
      if (liters <= 0) {
        $('tool-error').textContent = 'Укажите положительные размеры упаковки.';
        return;
      }
      var base;
      if (liters <= 1) {
        var limit = [200, 400, 600, 800, 1000].find(function (ml) {
          return liters <= ml / 1000;
        });
        base = n('t-' + limit);
      } else {
        base = n('t-base') + (liters - 1) * n('t-extra');
      }
      var total = Math.round(base * n('t-coef')) / 100;
      base = Math.round(base * 100) / 100;
      set('o-liters', num(liters, 3) + ' л');
      set('o-base', rub(base, 2));
      set('o-total', rub(total, 2), 'big');
      var b = n('t-buyout') / 100;
      set('o-per-sale', b > 0 ? rub(total + (1 - b) / b * (total + base), 2) : '—');
      if ($('to-wb') && b > 0) {
        wbQuote = {outbound: total, back: base, buyout: n('t-buyout')};
        $('to-wb').disabled = false;
      }
      if (b === 0) $('tool-error').textContent = 'Для расчёта на одну продажу укажите выкуп больше нуля.';
    },
    // Процент выкупа и стоимость невыкупов
    'buyout': function () {
      var orders = n('t-orders'), bought = n('t-bought');
      var valid = orders > 0 && bought <= orders;
      var b = valid ? bought / orders : NaN;
      var L = n('t-logi'), R = n('t-back');
      set('o-buyout', pct(b * 100), 'big');
      var perSale = b > 0 ? L + (1 - b) / b * (L + R) : NaN;
      set('o-per-sale', rub(perSale));
      set('o-loss', b > 0 ? rub(perSale - L) : '—');
      set('o-month', valid ? rub((orders - bought) * (L + R)) : '—');
      if (!valid) $('tool-error').textContent = 'Укажите число доставленных единиц больше нуля. Выкупленных единиц должно быть не больше доставленных.';
      var rows = [30, 40, 50, 60, 70, 80, 90, 100].map(function (p) {
        var x = p / 100, v = L + (1 - x) / x * (L + R);
        return '<tr><td>' + p + '%</td><td>' + rub(v) + '</td><td>×' + num(L > 0 ? v / L : NaN, 1) + '</td></tr>';
      }).join('');
      $('o-table').innerHTML = '<tr><th>Выкуп</th><th>Логистика на продажу</th><th>К тарифу</th></tr>' + rows;
    },
    // FBO или FBS
    'fbo-fbs': function () {
      var P = n('t-price'), C = n('t-cost'), b = n('t-buyout') / 100, q = n('t-qty');
      function unit(k, logi, back, extra) {
        var l = b > 0 ? logi + (1 - b) / b * (logi + back) : NaN;
        return P - C - P * k / 100 - l - extra;
      }
      var fbo = unit(n('t-k-fbo'), n('t-logi-fbo'), n('t-back'), n('t-store-fbo') + n('t-supply-fbo'));
      var fbs = unit(n('t-k-fbs'), n('t-logi-fbs'), n('t-back'), n('t-own-fbs'));
      set('o-fbo', rub(fbo), 'big ' + (fbo >= 0 ? 'pos' : 'neg'));
      set('o-fbs', rub(fbs), 'big ' + (fbs >= 0 ? 'pos' : 'neg'));
      var d = (fbo - fbs) * q;
      set('o-diff', !Number.isFinite(d) ? 'При выкупе 0% сравнение прибыли на продажу невозможно' : Math.abs(d) < 1 ? 'Схемы примерно равны' :
        (d > 0 ? 'FBO выгоднее на ' : 'FBS выгоднее на ') + rub(Math.abs(d)) + ' в месяц');
    }
  };

  // Себестоимость единицы товара
  TOOLS['cost'] = function () {
    var qty = n('t-qty'), defect = n('t-defect') / 100;
    if (qty <= 0 || defect > 1) { $('tool-error').textContent = 'Количество должно быть больше нуля, а брак — от 0 до 100%.'; return; }
    var batch = n('t-buy') * qty + n('t-delivery') + n('t-customs') + n('t-batch-other');
    var perUnitVar = n('t-pack') + n('t-mark') + n('t-ff');
    var good = qty * (1 - defect);
    var unit = good > 0 ? batch / good + perUnitVar * qty / good : NaN;
    set('o-unit', rub(unit, 2), 'big');
    set('o-batch', rub(batch + perUnitVar * qty));
    set('o-good', num(good, 2) + ' шт');
    if (good === 0) $('tool-error').textContent = 'Нет годных единиц: себестоимость годного товара не определена.';
    set('o-markup', n('t-buy') > 0 ? pct((unit / n('t-buy') - 1) * 100) : '—');
  };
  // В поле суммы вводятся рубли, в вычислениях используем копейки.
  function ratio(x, y) {
    return y ? (100 * x / y).toLocaleString('ru-RU', {maximumFractionDigits: 2}) + '%' : '—';
  }
  var mode = root.querySelector('[data-choice][aria-pressed="true"]');
  function selectMode(button) {
    mode = button;
    root.querySelectorAll('[data-choice]').forEach(function (b) {
      b.setAttribute('aria-pressed', b === button ? 'true' : 'false');
    });
    root.querySelectorAll('[data-view]').forEach(function (block) {
      block.hidden = !block.dataset.view.split(' ').includes(mode.dataset.choice);
      block.querySelectorAll('input,select').forEach(function (input) {
        input.disabled = block.hidden;
      });
    });
  }
  if (mode) {
    selectMode(mode);
    root.querySelectorAll('[data-choice]').forEach(function (b) {
      b.addEventListener('click', function () { selectMode(b); render(); });
    });
  }

  TOOLS.markup = function () {
    var cost = cents('t-cost'), price = cents('t-price');
    var target = mode.dataset.choice;
    if (target !== 'actual') {
      if (!cost) {
        set('tool-error', 'Для подбора цены укажите себестоимость больше нуля. При нулевой себестоимости любая положительная цена даёт 100% маржи.');
        return;
      }
      // Округление вверх сохраняет запрошенную доходность даже при дробной цене.
      price = target === 'margin'
        ? Math.ceil(cost * 10000 / (10000 - cents('t-target-margin')))
        : Math.ceil(cost * (10000 + cents('t-target-markup')) / 10000);
    }
    set('o-result', target === 'actual' ? ratio(price - cost, price) : cash(price));
    set('o-margin', ratio(price - cost, price));
    set('o-markup', ratio(price - cost, cost));
    set('o-gross', cash(price - cost));
    set('o-summary', !price && !cost ? 'При нулевой цене и себестоимости оба процента не определены.'
      : !price ? 'При нулевой цене маржа в процентах не определена.'
      : !cost ? 'При нулевой себестоимости наценка в процентах не определена.'
      : price < cost ? 'Цена ниже себестоимости на ' + cash(cost - price) + '.'
      : target !== 'actual' ? 'Это минимальная цена с точностью до копейки для заданного процента.'
      : 'Из каждых 100 ₽ выручки на себестоимость приходится ' + cash(10000 * cost / price) + '.');
  };

  TOOLS.drr = function () {
    var plan = mode.dataset.choice === 'plan';
    var revenue = cents(plan ? 't-plan' : 't-rev');
    if (!revenue) {
      set('tool-error', 'Для расчёта ДРР укажите выручку больше нуля.');
      return;
    }
    var price = cents('t-price'), pre = cents('t-pre');
    // Бюджет округляется вниз, чтобы не превысить заданную долю.
    var budget = plan ? Math.floor(revenue * cents('t-target') / 10000) : cents('t-ads');
    var limit = Math.floor(revenue * pre / price);
    var left = (pre * revenue - price * budget) / revenue;
    set('o-result', plan ? cash(budget) : ratio(budget, revenue));
    set('o-max', ratio(pre, price));
    set('o-limit', cash(limit));
    set('o-left', cash(left));
    set('o-ad-unit', cash(price * budget / revenue));
    set('o-verdict', left === 0 ? 'При таком расходе прибыль равна нулю.'
      : budget > limit ? 'Расходы выше порога окупаемости на ' + cash(budget - limit) + ' за период.'
      : 'До порога окупаемости остаётся ' + cash(limit - budget) + ' рекламного бюджета за период.');
  };

  TOOLS.vat = function () {
    var sum = cents('t-sum'), rate = n('t-rate');
    var included = Math.round(sum * rate / (100 + rate));
    var added = Math.round(sum * rate / 100);
    set('o-vat', cash(included));
    set('o-net', cash(sum - included));
    set('o-added', cash(added));
    set('o-gross', cash(sum + added));
    set('o-from', cash(sum) + ' × ' + rate + ' / ' + (100 + rate));
    set('o-on', cash(sum) + ' × ' + rate + ' / 100');
  };


  TOOLS.turnover = function () {
    var sold = n('t-sold'), days = n('t-days');
    set('o-perday', num(sold / days, 2) + ' шт/день');
    if (!sold) {
      set('tool-error', 'Без продаж за период нельзя оценить срок оборота и дату закупки.');
      return;
    }
    if (mode.dataset.choice !== 'supply') {
      var stock = mode.dataset.choice === 'average' ? n('t-stock') : (n('t-start') + n('t-end')) / 2;
      if (!stock) {
        set('tool-error', 'Для оценки оборота нужен положительный средний остаток.');
        return;
      }
      var duration = stock * days / sold;
      set('o-days', num(duration, 2) + ' дн.');
      set('o-average', num(stock, 2) + ' шт.');
      set('o-times', num(sold / stock, 2));
      set('o-store', rub(n('t-store') * duration, 2));
      return;
    }
    var now = n('t-now'), lead = n('t-lead'), buffer = n('t-buffer'), cover = n('t-cover');
    var wait = Math.max(0, Math.floor(now * days / sold) - lead - buffer);
    var date = new Date();
    date.setDate(date.getDate() + wait);
    var shortage = Math.max(0, Math.ceil(sold * lead / days) - now);
    // Если запаса не хватит до поставки, считаем остаток нулевым.
    var remainder = Math.max(0, now * days - (wait + lead) * sold);
    var buy = Math.max(0, Math.ceil(((cover + buffer) * sold - remainder) / days));
    set('o-date', date.toLocaleDateString('ru-RU'));
    set('o-order', num(buy) + ' шт.');
    set('o-reorder', num(Math.ceil(sold * (lead + buffer) / days)) + ' шт.');
    set('o-cover', num(now * days / sold, 2) + ' дн.');
    set('o-warning', shortage ? 'Закажите сегодня. До поставки может не хватить ' + num(shortage) + ' шт. Проверьте возможность ускоренной доставки.'
      : wait === 0 ? 'Пора заказать товар сегодня. Проверьте, хватит ли страхового запаса.'
      : (wait === 1 ? 'Закажите завтра.' : 'До заказа осталось ' + num(wait) + ' дн.') + ' Дата указана по времени вашего устройства.');
  };

  TOOLS.avito = function () {
    var price = cents('t-price'), sales = n('t-sales');
    var fee = mode.dataset.choice === 'fixed' ? cents('t-fixed')
      : Math.max(Math.round(price * cents('t-fee') / 10000), cents('t-min'));
    var tax = Math.round(price * cents('t-tax') / 10000);
    var shipping = cents('t-ship') + cents('t-pack');
    var monthly = cents('t-promo') + cents('t-tariff') + cents('t-returns');
    var profit = (price - cents('t-cost') - fee - shipping - tax) * sales - monthly;
    set('o-profit', cash(profit / sales), 'big ' + (profit >= 0 ? 'pos' : 'neg'));
    set('o-margin', ratio(profit, price * sales));
    set('o-fee', cash(fee) + (price ? ' · ' + ratio(fee, price) : ''));
    set('o-month', cash(profit));
    set('o-payout', cash(price - fee));
    set('o-promo', cash(cents('t-promo') / sales));
    set('o-tariff', cash(cents('t-tariff') / sales));
    set('o-returns', cash(cents('t-returns') / sales));
    set('o-ship', cash(shipping));
    set('o-tax', cash(tax));
    set('o-cost', cash(cents('t-cost')));
  };


  // Рентабельность за период. Прибыль может быть отрицательной.
  TOOLS['profitability'] = function () {
    var revenue = n('t-revenue'), profit = n('t-profit'), goal = n('t-goal');
    var kind = $('t-kind').value;
    set('o-metric', {
      net: 'Рентабельность продаж по чистой прибыли',
      operating: 'Операционная рентабельность продаж',
      gross: 'Валовая рентабельность продаж'
    }[kind]);
    set('o-kind', {
      net: 'Чистая прибыль после всех расходов и налогов.',
      operating: 'Операционная прибыль от основной деятельности до процентов и налога на прибыль.',
      gross: 'Валовая прибыль равна выручке за вычетом себестоимости продаж.'
    }[kind]);
    if (revenue <= 0) {
      $('tool-error').textContent = 'При нулевой выручке рентабельность не определена. Укажите выручку больше нуля.';
      return;
    }
    var rate = profit / revenue * 100;
    var target = Math.round(Math.round(revenue * 100) * Math.round(goal * 100) / 10000) / 100;
    var gap = Math.round((target - profit) * 100) / 100;
    set('o-rate', num(rate, 2) + '%', 'big ' + (profit < 0 ? 'neg' : 'pos'));
    set('o-per-ruble', num(rate, 2) + ' коп.');
    set('o-target', rub(target, 2));
    set('o-difference', rub(Math.abs(gap), 2));
    set('o-direction', gap > 0 ? 'не хватает до цели' : gap < 0 ? 'сверх цели' : 'цель достигнута');
    set('o-points', num(rate - goal, 2) + ' п. п.');
    set('o-summary', gap > 0 ? 'При той же выручке нужно увеличить прибыль на ' + rub(gap, 2) + '.'
      : gap < 0 ? 'Прибыль выше целевой на ' + rub(-gap, 2) + '.' : 'Прибыль соответствует цели.');
  };

  // Считаем в копейках, чтобы округление 0,30 − 0,20 не добавляло лишнюю продажу.
  TOOLS['breakeven'] = function () {
    var fixed = Math.round(n('t-fixed') * 100), price = Math.round(n('t-price') * 100);
    var contribution = price - Math.round(n('t-variable') * 100);
    var plan = n('t-plan'), plannedProfit = plan * contribution - fixed;
    set('o-contribution', rub(contribution / 100, 2));
    set('o-plan-profit', rub(plannedProfit / 100, 2));
    if (contribution <= 0) {
      if (!fixed) {
        set('o-units', '0 шт.', 'big');
        set('o-threshold', rub(0));
        set('o-sales', rub(0));
      }
      set('o-summary', contribution < 0
        ? 'Каждая продажа увеличивает убыток на ' + rub(-contribution / 100, 2) + '.'
        : 'Цена равна переменным расходам. Продажи не меняют результат.');
      if (fixed) $('tool-error').textContent = 'Постоянные расходы не покрыть. Повысьте цену или снизьте переменные расходы.';
      return;
    }
    var units = Math.ceil(fixed / contribution);
    set('o-units', num(units) + ' шт.', 'big');
    set('o-threshold', rub(fixed / contribution * price / 100, 2));
    set('o-sales', rub(units * price / 100, 2));
    set('o-summary', plan < units ? 'До безубыточности не хватает ' + num(units - plan) + ' шт.'
      : 'Запас по плану — ' + num(plan - units) + ' шт. На столько можно сократить продажи без убытка.');
    if (units > 0) {
      set('o-boundary', 'При продаже ' + num(units - 1) + ' шт. результат составит '
        + rub(((units - 1) * contribution - fixed) / 100, 2) + ', при ' + num(units) + ' шт. — '
        + rub((units * contribution - fixed) / 100, 2) + '.');
    } else set('o-boundary', 'Постоянных расходов нет. Первая продажа уже приносит прибыль.');
  };

  if (root.dataset.tool === 'breakeven' && location.hash === '#from-unit') {
    var notice = $('from-unit');
    notice.hidden = false;
    try {
      var unit = JSON.parse(sessionStorage.getItem('semrack-unit'));
      sessionStorage.removeItem('semrack-unit');
      if (unit && Number.isFinite(Number(unit.price)) && Number.isFinite(Number(unit.variable))) {
        $('t-price').value = unit.price;
        $('t-variable').value = unit.variable;
        notice.textContent = 'Перенесены цена без НДС, себестоимость, комиссия, платежи, логистика и реклама. Хранение и прочие расходы добавьте по характеру затрат. Постоянные расходы и план оставлены для примера.';
      }
    } catch (e) { /* Оставляем видимым предупреждение об исходном примере. */ }
  }

  // Денежные значения в копейках, проценты в сотых долях процентного пункта.
  function cents(id) { return Math.round(n(id) * 100); }
  function cash(value) {
    if (value !== 0 && Math.abs(value) < 0.5) {
      return value < 0 ? 'Убыток < 0,01 ₽' : '< 0,01 ₽';
    }
    return rub(Math.round(Math.abs(value)) * Math.sign(value) / 100, 2);
  }
  function showReturn(profit, basis) {
    var rate = profit / basis * 100;
    var text = rate !== 0 && Math.abs(rate) < 0.005
      ? '≈ 0%' : rate.toLocaleString('ru-RU', {maximumFractionDigits: 2}) + '%';
    set('o-rate', text, 'big' + (profit < 0 ? ' neg' : profit > 0 ? ' pos' : ''));
    set('o-profit', cash(profit));
  }

  TOOLS.roi = function () {
    var capital = cents('t-capital');
    if (!capital) {
      $('tool-error').textContent = 'Для расчёта ROI вложения должны быть больше нуля.';
      return;
    }
    var profit = $('t-mode').value === 'net' ? cents('t-net')
      : cents('t-revenue') - capital - cents('t-expenses');
    var target = Math.ceil(capital * cents('t-goal') / 10000);
    showReturn(profit, capital);
    var perRuble = profit * 100 / capital;
    set('o-unit', (perRuble !== 0 && Math.abs(perRuble) < 0.005 ? '≈ 0' : num(perRuble, 2)) + ' коп.');
    set('o-target', cash(target));
    set('o-gap', cash(Math.max(0, target - profit)));
    set('o-summary', profit < 0 ? 'Убыток составил ' + cash(-profit) + '. Для выхода в ноль нужно покрыть эту сумму.'
      : profit === 0 ? 'Вложения окупились. Прибыль равна нулю.'
      : profit >= target ? 'Цель достигнута. Прибыль сверх цели — ' + cash(profit - target) + '.'
      : 'До целевой прибыли не хватает ' + cash(target - profit) + '.');
  };

  TOOLS.romi = function () {
    var spend = cents('t-budget'), margin = cents('t-margin');
    if (!spend) {
      $('tool-error').textContent = 'При нулевых расходах на маркетинг ROMI не определён.';
      return;
    }
    var lift = cents('t-revenue') - cents('t-baseline');
    var contribution = lift * margin / 10000;
    var profit = (lift * margin - spend * 10000) / 10000;
    showReturn(profit, spend);
    set('o-lift', cash(lift));
    set('o-breakdown', 'Вклад до рекламы ' + cash(contribution) + ' минус расходы на маркетинг ' + cash(spend) + '.');
    if (margin <= 0) {
      set('o-summary', 'При нулевой маржинальности дополнительная выручка не покрывает расходы на маркетинг.');
      return;
    }
    // Округление вверх до ближайшей копейки, достаточной для достижения цели.
    var threshold = Math.ceil(spend * 10000 / margin);
    var goal = Math.ceil(spend * (10000 + cents('t-goal')) / margin);
    set('o-threshold', cash(threshold));
    set('o-target', cash(goal));
    set('o-summary', lift < 0 ? 'Выручка ниже базовой на ' + cash(-lift) + '. Проверьте сопоставимость периодов.'
      : lift < threshold ? 'Для окупаемости нужно ещё ' + cash(threshold - lift) + ' выручки при той же маржинальности.'
      : lift < goal ? 'Расходы окупились. До цели не хватает ' + cash(goal - lift) + ' дополнительной выручки.'
      : 'Цель достигнута. При заданной маржинальности расходы на маркетинг окупились.');
  };

  function syncRoiMode() {
    var net = $('t-mode').value === 'net';
    $('roi-net').hidden = $('roi-net').disabled = !net;
    $('roi-sales').hidden = $('roi-sales').disabled = net;
  }

  var fn = TOOLS[root.getAttribute('data-tool')];
  if (!fn) return;
  function render() {
    if ($('to-wb')) {
      wbQuote = null;
      $('to-wb').disabled = true;
    }
    if (fn === TOOLS.roi) syncRoiMode();
    var error = $('tool-error');
    error.textContent = '';
    root.querySelectorAll('[id^="o-"]').forEach(function (el) {
      el.textContent = el.hasAttribute('data-message') ? '' : '—';
    });
    var invalid = Array.from(root.querySelectorAll('input[type="number"]')).filter(function (input) {
      if (input.matches(':disabled')) return false;
      var bad = input.value === '' || !input.validity.valid || !Number.isFinite(Number(input.value));
      if (bad) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
      return bad;
    });
    if (invalid.length) {
      var panel = invalid[0].closest('details');
      if (panel) panel.open = true;
      error.textContent = 'Проверьте выделенные поля: значения должны быть заполнены и находиться в допустимом диапазоне.';
      return;
    }
    fn();
  }
  root.addEventListener('input', render);
  if ($('to-wb')) $('to-wb').addEventListener('click', function () {
    render();
    if (!wbQuote) return;
    try {
      sessionStorage.setItem('wb-quote', JSON.stringify(wbQuote));
      location.assign('/wildberries/#from-logistics');
    } catch (e) {
      $('tool-error').textContent = 'Браузер запретил перенос. Укажите доставку, обратный тариф и выкуп в FBW вручную.';
    }
  });
  render();
})();
