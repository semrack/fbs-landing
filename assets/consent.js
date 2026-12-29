/* Cookie-баннер (информирование): Яндекс Метрика работает, пока посетитель её не отключил. semrack.ru */
(function () {
  'use strict';
  var KEY = 'cookie_consent';
  var TTL = 365 * 24 * 3600 * 1000; // согласие спрашиваем заново через год

  function read() {
    try { var v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && Date.now() - v.t < TTL ? v.v : null; } catch (e) { return null; }
  }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify({ v: v, t: Date.now() })); } catch (e) {} }

  function loadMetrika() {
    if (window.ym) return;
    /* Yandex.Metrika counter */
    (function(m,e,t,r,i,k,a){
        m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
        m[i].l=1*new Date();
        for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
        k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)
    })(window, document,'script','https://mc.yandex.ru/metrika/tag.js?id=114271586', 'ym');
    ym(114271586, 'init', {ssr:true, webvisor:true, clickmap:true, ecommerce:"dataLayer", referrer: document.referrer, url: location.href, accurateTrackBounce:true, trackLinks:true});
    /* /Yandex.Metrika counter */
  }

  // Считаем действия с калькулятором, не передавая введённые значения и результаты.
  function watchCalculator() {
    var root = document.querySelector('section.calc');
    if (!root || !root.querySelector('#r-error, #tool-error, #ship-error')) return;
    var sent = new Set();
    function goal(name) {
      if (sent.has(name) || typeof window.ym !== 'function' || read() === 'no') return;
      sent.add(name);
      try { window.ym(114271586, 'reachGoal', name); } catch (e) { /* Сбой аналитики не мешает расчёту. */ }
    }

    // Пересчёт синхронный. Ждём окончания ввода, чтобы не считать промежуточные цифры.
    var timer;
    function result() {
      clearTimeout(timer);
      if (root.querySelector('#r-error, #tool-error, #ship-error').textContent.trim()) return;
      var ready = Array.from(root.querySelectorAll('.big, #o-vat')).some(function (el) {
        return !el.closest('[hidden]') && /[0-9]/.test(el.textContent);
      });
      if (ready) goal('calc_result');
    }
    root.addEventListener('input', function (e) {
      if (!e.isTrusted || !e.target.matches('input, select')) return;
      goal('calc_start');
      clearTimeout(timer);
      if (e.target.id === 'scheme') {
        goal('calc_scheme');
        return;
      }
      timer = setTimeout(result, 1000);
    });
    root.addEventListener('change', function (e) {
      if (e.isTrusted && sent.has('calc_start') && e.target.matches('input, select') && e.target.id !== 'scheme') result();
    });
    // В фазе захвата aria-pressed ещё показывает выбор до нажатия.
    root.addEventListener('click', function (e) {
      if (!e.isTrusted) return;
      var b = e.target.closest('button[data-scheme], button[data-mp], button[data-choice]');
      if (!b || b.getAttribute('aria-pressed') !== 'false') return;
      clearTimeout(timer);
      goal('calc_start');
      if (b.hasAttribute('data-scheme')) goal('calc_scheme');
    }, true);

    // На целевой странице учитываем и обычные ссылки, и успешные переносы расчётов.
    var nav = performance.getEntriesByType('navigation')[0];
    if (!document.referrer || !nav || nav.type !== 'navigate') return;
    var prev = new URL(document.referrer);
    var paths = ['/', '/wildberries/', '/ozon/', '/yandex-market/', '/wildberries/logistika/',
      '/ozon/logistika/', '/vykup/', '/nacenka-i-marzha/', '/fbo-ili-fbs/', '/sebestoimost/',
      '/drr/', '/nds-kalkulyator/', '/oborachivaemost/', '/avito/', '/rentabelnost-prodazh/',
      '/tochka-bezubytochnosti/', '/roi/', '/romi/'];
    if (prev.origin === location.origin && prev.pathname !== location.pathname && paths.includes(prev.pathname)) {
      goal('calc_next');
    }
  }

  function removeMetrikaCookies() {
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (/^_ym|^yandexuid|^ymex/.test(name)) {
        document.cookie = name + '=; Max-Age=0; path=/';
        document.cookie = name + '=; Max-Age=0; path=/; domain=.' + location.hostname;
      }
    });
    try { Object.keys(localStorage).forEach(function (k) { if (/^_ym/.test(k)) localStorage.removeItem(k); }); } catch (e) {}
  }

  function banner() {
    if (document.getElementById('cc')) return;
    var d = document.createElement('div');
    d.id = 'cc'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Согласие на cookie');
    d.innerHTML =
      '<p>Мы используем cookie и Яндекс Метрику для статистики посещений. Нажимая «Понятно», вы даёте ' +
      '<a href="/soglasie/">согласие на обработку данных</a> по <a href="/politika/">политике конфиденциальности</a>. ' +
      'Не согласны — нажмите «Отключить».</p>' +
      '<div class="cc-b"><button type="button" data-v="yes">Понятно</button><button type="button" data-v="no" class="cc-no">Отключить</button></div>';
    d.addEventListener('click', function (e) {
      var v = e.target.getAttribute && e.target.getAttribute('data-v');
      if (!v) return;
      save(v); d.remove();
      if (v === 'yes') loadMetrika();
      else { removeMetrikaCookies(); if (window.ym) location.reload(); }
    });
    document.body.appendChild(d);
  }

  // ссылка «Настройки cookie» в подвале снова открывает баннер
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-cookie-settings]');
    if (a) { e.preventDefault(); banner(); }
  });

  var c = read();
  if (c !== 'no') loadMetrika();
  document.addEventListener('DOMContentLoaded', watchCalculator);
  if (c === null) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', banner); else banner();
  }
})();
