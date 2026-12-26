/* Матрица из справки Ozon. См. _tools/ozon_rates.py. */
(function () {
  'use strict';
  var rates = window.ozonRates;
  var $ = function (id) { return document.getElementById(id); };
  var form = $('shipping'), quote;
  var number = function (id) { return $(id).valueAsNumber; };
  var fmt = function (n) { return n.toLocaleString('ru-RU', {maximumFractionDigits: 3}); };
  var rub = function (n) { return n.toLocaleString('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + ' ₽'; };
  var out = function (id, value) { $(id).textContent = value; };
  if (!rates) {
    out('ship-error', 'Тарифы не загрузились. Обновите страницу или введите суммы в калькуляторе прибыли.');
    return;
  }
  var origin = $('origin'), destination = $('destination');
  var moscow = 'Москва, МО и Дальние регионы';
  Object.keys(rates.routes).forEach(function (name) { origin.add(new Option(name, name)); });
  origin.value = moscow;
  function route(previous) {
    destination.replaceChildren();
    var places = Object.keys(rates.routes[origin.value]);
    places.forEach(function (name) { destination.add(new Option(name, name)); });
    destination.value = places.includes(previous) ? previous : places[0];
    if (previous && previous !== destination.value) {
      out('route-note', 'Прежнее направление отсутствует в таблице. Выберите новый кластер назначения.');
      destination.add(new Option('Выберите кластер', ''), 0);
      destination.value = '';
    } else out('route-note', '');
  }
  route('Казань');

  function render() {
    quote = null;
    $('send').disabled = true;
    document.querySelectorAll('[data-result]').forEach(function (el) { el.textContent = '—'; });
    out('ship-error', '');
    out('handling-hint', $('scheme').value === 'FBO'
      ? 'На FBO оставьте 0, если обработка входит в тариф.'
      : 'На FBS укажите обработку и доставку до СЦ на одну штуку. Суммы, включённые в тариф, не дублируйте.');
    var manual = $('manual').checked, universal = $('universal').checked;
    $('rate').disabled = !manual;
    $('custom-price').hidden = !manual;
    $('back').disabled = !$('own-back').checked;
    $('custom-back').hidden = $('back').disabled;
    origin.disabled = destination.disabled = universal;
    var bad = Array.from(form.querySelectorAll('input,select')).filter(function (el) {
      var invalid = !el.disabled && !el.validity.valid;
      el.setAttribute('aria-invalid', String(invalid));
      return invalid;
    });
    if (bad.length) {
      out('ship-error', 'Проверьте выделенные поля. Габариты и выкуп должны быть больше нуля, выкуп — до 100%.');
      return;
    }
    // Габариты вводятся до миллиметра. Сначала считаем целые мм³, затем округляем вверх до 1 см³.
    var mm = function (id) { return Math.round(number(id) * 10); };
    var volume = Math.ceil(mm('length') * mm('width') * mm('height') / 1000) / 1000;
    var index = rates.bounds.findIndex(function (bound) { return volume <= bound; });
    if (index < 0) index = rates.bounds.length;
    var price = number('price'), cheap = price <= 300;
    var prices = universal ? rates.fallback : rates.routes[origin.value][destination.value];
    var base = prices[2 * index + (cheap ? 0 : 1)];
    if (!manual) $('rate').value = base;
    var tariff = manual ? number('rate') : base;
    if ($('back').disabled) $('back').value = tariff;
    var handling = number('handling'), last = number('last'), buyout = number('buyout');
    var back = ($('back').disabled ? tariff : number('back')) + number('extra');
    var forward = tariff + handling;
    var loss = (100 - buyout) / buyout * (forward + back);
    var total = forward + last + loss;
    var path = universal ? 'Универсальный тариф' : origin.value + ' → ' + destination.value;
    out('volume', fmt(volume) + ' л');
    out('band', (index ? 'свыше ' + fmt(rates.bounds[index - 1]) + ' л' : '') +
      (index < rates.bounds.length ? ' до ' + fmt(rates.bounds[index]) + ' л' : '') +
      (cheap ? ' · до 300 ₽ включительно' : ' · дороже 300 ₽'));
    out('path', path);
    out('base', rub(base));
    out('way', rub(forward + last));
    out('reverse', rub(back));
    out('loss', rub(loss));
    out('total', rub(total));
    out('description', manual ? 'В расчёте своя ставка ' + rub(tariff) + ' вместо табличной.' :
      'Перевозка по таблице Ozon от 24.12.2026.');
    out('math', rub(forward + last) + ' + ' + fmt(100 - buyout) + ' ÷ ' + fmt(buyout) +
      ' × ' + rub(forward + back) + ' = ' + rub(total));
    quote = {price: price, scheme: $('scheme').value, route: path, logistics: tariff,
      handling: handling, last: last, buyout: buyout, back: Math.round(back * 100) / 100};
    $('send').disabled = false;
    out('send', 'Перенести в расчёт прибыли ' + quote.scheme + ' →');
  }

  if (location.hash === '#product') {
    $('product').hidden = false;
    try {
      var item = JSON.parse(sessionStorage.getItem('ozon-product'));
      sessionStorage.removeItem('ozon-product');
      if (item) {
        ['scheme','price','handling','last','buyout'].forEach(function (id) { $(id).value = item[id]; });
        out('product', 'Из расчёта прибыли перенесены схема, цена, обработка, выдача и выкуп. Проверьте габариты, маршрут и расходы на невыкуп.');
      }
    } catch (e) { /* Оставляем видимым сообщение о ручном вводе. */ }
  }
  form.addEventListener('input', function (event) {
    if (event.target === origin) route(destination.value);
    if (event.target === destination) out('route-note', '');
    render();
  });
  $('send').addEventListener('click', function () {
    render();
    if (!quote) return;
    try {
      sessionStorage.setItem('ozon-quote', JSON.stringify(quote));
      location.assign('/ozon/#from-logistics');
    } catch (e) {
      out('ship-error', 'Браузер запретил перенос. Введите исходные суммы вручную в расчёте прибыли.');
    }
  });
  render();
})();
