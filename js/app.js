/* app.js - loads the CSV, wires the filters, map, comparison, table and the ten questions. */
(function () {
  'use strict';

  var C = window.Calc;
  var K = window.ChartKit;

  function $(s, el) { return (el || document).querySelector(s); }
  function $$(s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function debounce(fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  }

  /* ---------- number formats ---------- */
  var NA = '–';
  function isNum(n) { return n !== null && n !== undefined && !isNaN(n); }
  var F = {
    int: function (n) { return isNum(n) ? Math.round(n).toLocaleString('en-US') : NA; },
    usd: function (n) { return isNum(n) ? '$' + Math.round(n).toLocaleString('en-US') : NA; },
    pct: function (n, d) { return isNum(n) ? n.toFixed(d === undefined ? 1 : d) + '%' : NA; },
    spct: function (n, d) { return isNum(n) ? (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d === undefined ? 1 : d) + '%' : NA; },
    days: function (n) {
      if (!isNum(n)) return NA;
      var r = Math.round(n * 10) / 10;
      return r + (r === 1 ? ' day' : ' days');
    },
    miles: function (n) { return isNum(n) ? n.toFixed(1) + ' miles' : NA; },
    ppsf: function (n) { return isNum(n) ? '$' + Math.round(n).toLocaleString('en-US') : NA; }
  };

  function names(list) {
    if (list.length === 1) return list[0];
    if (list.length === 2) return list[0] + ' and ' + list[1];
    return list.slice(0, -1).join(', ') + ', and ' + list[list.length - 1];
  }
  function plural(n, one, many) { return n === 1 ? one : (many || one + 's'); }
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  /* ---------- data and state ---------- */
  var ROWS = [], CITIES = [], CAMPUSES = [], YEARS = [], CENTERS = {}, CITIES_BY_CAMPUS = {};
  var DOMAIN = { milesMin: 0, milesMax: 16, ybMin: 1900, ybMax: 2026 };
  var filtered = [], noLoc = [];
  var state = {};
  var DEFAULTS = {};
  var KEYS = {
    campus: 'campus', city: 'city', year: 'year', beds: 'beds', pmin: 'pmin', pmax: 'pmax',
    milesLo: 'mlo', milesHi: 'mhi', ybLo: 'ylo', ybHi: 'yhi',
    garage: 'garage', basement: 'basement', fireplace: 'fireplace',
    group: 'group', sort: 'sort', dir: 'dir',
    cmpMode: 'cmode', cmpA: 'ca', cmpB: 'cb',
    q7beds: 'q7b', q8min: 'q8min', q8max: 'q8max', q9city: 'q9c', q9year: 'q9y',
    q10campus: 'q10c', q10budget: 'q10p', q10beds: 'q10b'
  };
  var NUMERIC_KEYS = { milesLo: 1, milesHi: 1, ybLo: 1, ybHi: 1 };

  function cmpDefaults(mode) {
    if (mode === 'city') {
      return [pick(CITIES, 'Champaign, IL', 0), pick(CITIES, 'Urbana, IL', 1)];
    }
    return [pick(CAMPUSES, 'University of Illinois Urbana-Champaign', 0), pick(CAMPUSES, 'Purdue University', 1)];
  }
  function pick(list, preferred, fallbackIndex) {
    return list.indexOf(preferred) >= 0 ? preferred : list[Math.min(fallbackIndex, list.length - 1)];
  }

  function buildDefaults() {
    var cd = cmpDefaults('campus');
    DEFAULTS = {
      campus: '', city: '', year: '', beds: '', pmin: '', pmax: '',
      milesLo: null, milesHi: null, ybLo: null, ybHi: null,
      garage: 'any', basement: 'any', fireplace: 'any',
      group: 'city', sort: 'n', dir: 'desc',
      cmpMode: 'campus', cmpA: cd[0], cmpB: cd[1],
      q7beds: '3', q8min: '300000', q8max: '500000',
      q9city: pick(CITIES, 'Champaign, IL', 0),
      q9year: YEARS.indexOf(2025) >= 0 ? '2025' : String(YEARS[0]),
      q10campus: pick(CAMPUSES, 'University of Illinois Urbana-Champaign', 0),
      q10budget: '400000', q10beds: '3'
    };
  }

  function defaultFor(key) {
    if (key === 'cmpA') return cmpDefaults(state.cmpMode)[0];
    if (key === 'cmpB') return cmpDefaults(state.cmpMode)[1];
    return DEFAULTS[key];
  }

  function writeURL() {
    var p = new URLSearchParams();
    Object.keys(KEYS).forEach(function (k) {
      var v = state[k];
      if (v === null || v === undefined) return;
      if (String(v) === String(defaultFor(k))) return;
      p.set(KEYS[k], v);
    });
    var qs = p.toString();
    try {
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    } catch (e) { /* some sandboxes block this; the page still works */ }
  }

  function readURL() {
    var p = new URLSearchParams(location.search);
    Object.keys(KEYS).forEach(function (k) {
      state[k] = DEFAULTS[k];
      if (!p.has(KEYS[k])) return;
      var v = p.get(KEYS[k]);
      if (NUMERIC_KEYS[k]) {
        var n = Number(v);
        state[k] = isFinite(n) && v !== '' ? n : null;
      } else {
        state[k] = v;
      }
    });
    if (state.cmpMode !== 'campus' && state.cmpMode !== 'city') state.cmpMode = 'campus';
    if (!p.has(KEYS.cmpA)) state.cmpA = cmpDefaults(state.cmpMode)[0];
    if (!p.has(KEYS.cmpB)) state.cmpB = cmpDefaults(state.cmpMode)[1];
    // validate values that must match the data
    if (CAMPUSES.indexOf(state.campus) < 0) state.campus = '';
    if (CITIES.indexOf(state.city) < 0) state.city = '';
    if (state.campus && state.city && CITIES_BY_CAMPUS[state.campus].indexOf(state.city) < 0) state.city = '';
    if (state.year && YEARS.indexOf(+state.year) < 0) state.year = '';
    ['garage', 'basement', 'fireplace'].forEach(function (k) {
      if (['any', 'yes', 'no', 'unknown'].indexOf(state[k]) < 0) state[k] = 'any';
    });
    var pool = state.cmpMode === 'city' ? CITIES : CAMPUSES;
    if (pool.indexOf(state.cmpA) < 0) state.cmpA = cmpDefaults(state.cmpMode)[0];
    if (pool.indexOf(state.cmpB) < 0) state.cmpB = cmpDefaults(state.cmpMode)[1];
    if (CITIES.indexOf(state.q9city) < 0) state.q9city = DEFAULTS.q9city;
    if (YEARS.indexOf(+state.q9year) < 0) state.q9year = DEFAULTS.q9year;
    if (CAMPUSES.indexOf(state.q10campus) < 0) state.q10campus = DEFAULTS.q10campus;
    if (['city', 'campus'].indexOf(state.group) < 0) state.group = 'city';
    if (['name', 'n', 'medPrice', 'medPpsf', 'medDom', 'medMiles'].indexOf(state.sort) < 0) state.sort = 'n';
    if (state.dir !== 'asc' && state.dir !== 'desc') state.dir = 'desc';
  }

  function toNum(v) {
    if (v === '' || v === null || v === undefined) return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function filtersFromState() {
    return {
      campus: state.campus, city: state.city, year: state.year, beds: state.beds,
      pmin: toNum(state.pmin), pmax: toNum(state.pmax),
      milesLo: state.milesLo === null ? DOMAIN.milesMin : state.milesLo,
      milesHi: state.milesHi === null ? DOMAIN.milesMax : state.milesHi,
      ybLo: state.ybLo === null ? DOMAIN.ybMin : state.ybLo,
      ybHi: state.ybHi === null ? DOMAIN.ybMax : state.ybHi,
      garage: state.garage, basement: state.basement, fireplace: state.fireplace
    };
  }

  /* ---------- small helpers ---------- */
  function setOptions(sel, options, value) {
    sel.innerHTML = options.map(function (o) {
      return '<option value="' + esc(o.value) + '">' + esc(o.label) + '</option>';
    }).join('');
    sel.value = value;
  }

  function dataTable(cols, rows) {
    var h = '<div class="table-wrap"><table class="data-table"><thead><tr>';
    cols.forEach(function (c) { h += '<th scope="col"' + (c.num ? ' class="num"' : '') + '>' + esc(c.h) + '</th>'; });
    h += '</tr></thead><tbody>';
    rows.forEach(function (r) {
      h += '<tr' + (r._hl ? ' class="hl"' : '') + '>';
      cols.forEach(function (c) {
        h += '<td' + (c.num ? ' class="num"' : '') + ' data-label="' + esc(c.h) + '">' + c.f(r) + '</td>';
      });
      h += '</tr>';
    });
    return h + '</tbody></table></div>';
  }

  function showChart(boxId, show) {
    var box = document.getElementById(boxId);
    if (box) box.hidden = !show;
  }

  function aria(id, text) {
    var el = document.getElementById(id);
    if (el) el.setAttribute('aria-label', text);
  }

  /* ---------- theme ---------- */
  var map = null, tiles = null, markers = {};

  function currentTheme() { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }

  function syncThemeButton() {
    var btn = $('#theme-toggle');
    var dark = currentTheme() === 'dark';
    btn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.setAttribute('title', dark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
  }

  function setTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('hs-theme', t); } catch (e) { /* storage can be blocked */ }
    syncThemeButton();
    setTiles();
    renderAllCharts();
    renderMap();
  }

  /* ---------- Q1 to Q6 (full dataset) ---------- */
  var Q = {};

  function renderQ1() {
    var r = C.q1(ROWS);
    Q.q1 = r;
    var win = {};
    r.winners.forEach(function (w) { win[w.name] = true; });
    var low = r.items[r.items.length - 1];
    var tie = r.winners.length > 1;
    $('#q1-answer').innerHTML = '<strong>' + esc(names(r.winners.map(function (w) { return w.name; }))) + '</strong> ' +
      (tie ? 'tie for the highest median sale price, ' : 'has the highest median sale price: ') +
      '<strong>' + F.usd(r.value) + '</strong>' + (tie ? ' each' : '') + '. Across the ' + r.items.length +
      ' cities the median runs from ' + F.usd(low.median) + ' in ' + esc(low.name) + ' up to ' + F.usd(r.value) +
      '. Based on ' + F.int(r.usedRows) + ' sales with a valid price.';
    K.bar('q1-chart', {
      cats: r.items.map(function (i) { return i.name; }),
      datasets: [{ label: 'Median sale price', values: r.items.map(function (i) { return i.median; }), colors: r.items.map(function (i) { return win[i.name] ? 'accent' : 'quiet'; }) }],
      horizontal: true, fmt: 'usd', tickFmt: 'usdShort', valueLabels: true,
      title: 'Median sale price by city (valid prices only)', xTitle: 'Median sale price (US dollars)', yTitle: ''
    });
    r.items.forEach(function (i) { i._hl = !!win[i.name]; });
    $('#q1-table').innerHTML = dataTable([
      { h: 'City', f: function (i) { return esc(i.name); } },
      { h: 'Median sale price', num: true, f: function (i) { return F.usd(i.median); } },
      { h: 'Sales used', num: true, f: function (i) { return F.int(i.n); } }
    ], r.items);
  }

  function renderQ2() {
    var r = C.q2(ROWS);
    Q.q2 = r;
    var win = {};
    r.winners.forEach(function (w) { win[w.name] = true; });
    var top = r.winners[0];
    var tie = r.winners.length > 1;
    var highCount = ROWS.filter(function (x) { return x.city === top.name && x.price > C.PRICE_MAX; }).length;
    var lowCount = ROWS.filter(function (x) { return x.city === top.name && x.price !== null && x.price < C.PRICE_MIN; }).length;
    var why;
    if (highCount > 0) {
      why = esc(top.name) + ' has ' + F.int(highCount) + ' ' + plural(highCount, 'sale') + ' above $5,000,000, and its most expensive sale is ' + F.usd(top.max) +
        '. A mean counts every dollar of an extreme sale while the median counts it as just one sale, so a few outliers lift the mean far above the typical price.';
    } else if (lowCount > 0) {
      why = esc(top.name) + ' has ' + F.int(lowCount) + ' ' + plural(lowCount, 'sale') + ' under $10,000, which are not realistic prices, and its most expensive sale is ' + F.usd(top.max) +
        '. Unusual values at either end move a mean much more than a median.';
    } else {
      why = 'its prices are very spread out (from ' + F.usd(top.min) + ' to ' + F.usd(top.max) + '), and a mean is pulled by the expensive tail while the median is not.';
    }
    $('#q2-answer').innerHTML = 'Using all ' + F.int(r.usedRows) + ' rows, <strong>' + esc(names(r.winners.map(function (w) { return w.name; }))) + '</strong> ' +
      (tie ? 'each have' : 'has') + ' the mean furthest above the median: mean <strong>' + F.usd(top.mean) + '</strong> versus median <strong>' + F.usd(top.median) +
      '</strong>, a gap of <strong>' + F.pct(top.gap * 100) + '</strong> of the median. What causes it: ' + why;
    K.bar('q2-chart', {
      cats: r.items.map(function (i) { return i.name; }),
      datasets: [
        { label: 'Median', values: r.items.map(function (i) { return i.median; }), colors: 'quiet' },
        { label: 'Mean', values: r.items.map(function (i) { return i.mean; }), colors: r.items.map(function (i) { return win[i.name] ? 'accent' : 'blue'; }) }
      ],
      horizontal: true, fmt: 'usd', tickFmt: 'usdShort', legend: true,
      title: 'Mean and median sale price by city (all rows, no price rule)', xTitle: 'Sale price (US dollars)', yTitle: ''
    });
    r.items.forEach(function (i) { i._hl = !!win[i.name]; });
    $('#q2-table').innerHTML = dataTable([
      { h: 'City', f: function (i) { return esc(i.name); } },
      { h: 'Mean', num: true, f: function (i) { return F.usd(i.mean); } },
      { h: 'Median', num: true, f: function (i) { return F.usd(i.median); } },
      { h: 'Gap (mean minus median) / median', num: true, f: function (i) { return F.pct(i.gap * 100); } },
      { h: 'Sales', num: true, f: function (i) { return F.int(i.n); } }
    ], r.items);
  }

  function renderQ3() {
    var r = C.q3(ROWS);
    Q.q3 = r;
    var removed = r.usedAll - r.usedValid;
    var moved = r.changed.slice().sort(function (a, b) { return Math.abs(b.moved) - Math.abs(a.moved) || a.rankValid - b.rankValid; });
    var text;
    if (!moved.length) {
      text = 'Applying the price rule removes ' + F.int(removed) + ' of ' + F.int(r.usedAll) + ' sales, and <strong>no city changes rank</strong>.';
    } else {
      var shown = moved.slice(0, 6).map(function (i) {
        var k = Math.abs(i.moved);
        return '<strong>' + esc(i.name) + '</strong> moves ' + (i.moved > 0 ? 'up' : 'down') + ' ' + k + ' ' + plural(k, 'position') +
          ' (#' + i.rankAll + ' to #' + i.rankValid + ')';
      });
      text = 'Applying the price rule removes ' + F.int(removed) + ' of ' + F.int(r.usedAll) + ' sales and changes the rank of <strong>' + moved.length +
        ' of ' + r.items.length + ' cities</strong> (rank 1 is the highest mean). ' + shown.join('; ') + '.' +
        (moved.length > 6 ? ' The other ' + (moved.length - 6) + ' changes are in the table below.' : '');
    }
    $('#q3-answer').innerHTML = text;
    var byName = {};
    r.items.forEach(function (i) { byName[i.name] = i; });
    K.slope('q3-chart', {
      cats: ['All rows', 'Valid prices only'],
      items: r.items.map(function (i) { return { name: i.name, a: i.rankAll, b: i.rankValid, changed: i.moved !== 0 }; }),
      title: 'Rank of each city by mean sale price: all rows versus valid prices only', yTitle: 'Rank (1 = highest mean)'
    });
    r.items.forEach(function (i) { i._hl = i.moved !== 0; });
    $('#q3-table').innerHTML = dataTable([
      { h: 'City', f: function (i) { return esc(i.name); } },
      { h: 'Mean, all rows', num: true, f: function (i) { return F.usd(i.meanAll); } },
      { h: 'Rank, all rows', num: true, f: function (i) { return '#' + i.rankAll; } },
      { h: 'Mean, valid prices', num: true, f: function (i) { return F.usd(i.meanValid); } },
      { h: 'Rank, valid prices', num: true, f: function (i) { return '#' + i.rankValid; } },
      { h: 'Change', num: true, f: function (i) { return i.moved === 0 ? 'none' : (i.moved > 0 ? 'up ' : 'down ') + Math.abs(i.moved); } }
    ], r.items);
  }

  function renderQ4() {
    var r = C.q4(ROWS);
    Q.q4 = r;
    var win = {}, dec = {};
    r.winners.forEach(function (w) { win[w.name] = true; });
    r.decreases.forEach(function (w) { dec[w.name] = true; });
    var top = r.winners[0];
    var parts = [];
    if (top) {
      parts.push('<strong>' + esc(names(r.winners.map(function (w) { return w.name; }))) + '</strong> had the largest increase, <strong>' + F.spct(r.value) + '</strong>' +
        (r.winners.length === 1 ? ' (median ' + F.usd(top.median2024) + ' in 2024 to ' + F.usd(top.median2025) + ' in 2025)' : '') + '.');
    }
    if (r.decreases.length) {
      parts.push('Campus areas with a decrease: ' + r.decreases.map(function (d) { return '<strong>' + esc(d.name) + '</strong> (' + F.spct(d.pct) + ')'; }).join(', ') + '.');
    } else {
      parts.push('No campus area had a decrease.');
    }
    $('#q4-answer').innerHTML = parts.join(' ') + ' Based on sales with a valid price and a sale date in 2024 or 2025.';
    var items = r.items.filter(function (i) { return i.pct !== null; });
    K.bar('q4-chart', {
      cats: items.map(function (i) { return i.name; }),
      datasets: [{ label: 'Change in median sale price', values: items.map(function (i) { return i.pct; }), colors: items.map(function (i) { return win[i.name] ? 'accent' : dec[i.name] ? 'blue' : 'quiet'; }) }],
      horizontal: true, fmt: 'pct', tickFmt: 'pct', valueLabels: true,
      title: 'Change in median sale price, 2024 to 2025 (orange: largest increase, blue: decrease)', xTitle: 'Percent change', yTitle: '', beginAtZero: true
    });
    r.items.forEach(function (i) { i._hl = !!win[i.name] || !!dec[i.name]; });
    $('#q4-table').innerHTML = dataTable([
      { h: 'Campus area', f: function (i) { return esc(i.name); } },
      { h: 'Median 2024', num: true, f: function (i) { return F.usd(i.median2024); } },
      { h: 'Sales 2024', num: true, f: function (i) { return F.int(i.n2024); } },
      { h: 'Median 2025', num: true, f: function (i) { return F.usd(i.median2025); } },
      { h: 'Sales 2025', num: true, f: function (i) { return F.int(i.n2025); } },
      { h: 'Change', num: true, f: function (i) { return F.spct(i.pct); } }
    ], r.items);
  }

  function renderQ5() {
    var r = C.q5(ROWS);
    Q.q5 = r;
    var slow = {}, fast = {};
    r.slowest.items.forEach(function (w) { slow[w.name] = true; });
    r.fastest.items.forEach(function (w) { fast[w.name] = true; });
    $('#q5-answer').innerHTML = 'Slowest: <strong>' + esc(names(r.slowest.items.map(function (w) { return w.name; }))) + '</strong> with a median of <strong>' + F.days(r.slowest.value) +
      '</strong>. Fastest: <strong>' + esc(names(r.fastest.items.map(function (w) { return w.name; }))) + '</strong> with <strong>' + F.days(r.fastest.value) +
      '</strong>. Days on market is contract date minus list date, using ' + F.int(r.usedRows) + ' sales with a valid price and both dates.';
    K.bar('q5-chart', {
      cats: r.items.map(function (i) { return i.name; }),
      datasets: [{ label: 'Median days on market', values: r.items.map(function (i) { return i.median; }), colors: r.items.map(function (i) { return slow[i.name] ? 'accent' : fast[i.name] ? 'blue' : 'quiet'; }) }],
      horizontal: true, fmt: 'days', tickFmt: 'int', valueLabels: true,
      title: 'Median days on market by campus area (orange: slowest, blue: fastest)', xTitle: 'Median days from listing to contract', yTitle: ''
    });
    r.items.forEach(function (i) { i._hl = !!slow[i.name] || !!fast[i.name]; });
    $('#q5-table').innerHTML = dataTable([
      { h: 'Campus area', f: function (i) { return esc(i.name); } },
      { h: 'Median days on market', num: true, f: function (i) { return F.days(i.median); } },
      { h: 'Sales used', num: true, f: function (i) { return F.int(i.n); } }
    ], r.items);
  }

  function renderQ6() {
    var r = C.q6(ROWS);
    Q.q6 = r;
    var hi = {}, lo = {};
    r.highest.items.forEach(function (w) { hi[w.name] = true; });
    r.lowest.items.forEach(function (w) { lo[w.name] = true; });
    $('#q6-answer').innerHTML = 'Highest tax burden: <strong>' + esc(names(r.highest.items.map(function (w) { return w.name; }))) + '</strong> at <strong>' + F.pct(r.highest.value, 2) +
      '</strong> of sale price each year. Lowest: <strong>' + esc(names(r.lowest.items.map(function (w) { return w.name; }))) + '</strong> at <strong>' + F.pct(r.lowest.value, 2) +
      '</strong>. Total annual tax divided by total sale price, using ' + F.int(r.usedRows) + ' sales with a valid price and a tax amount above $0 and below 10% of the price.';
    K.bar('q6-chart', {
      cats: r.items.map(function (i) { return i.name; }),
      datasets: [{ label: 'Annual tax as % of sale price', values: r.items.map(function (i) { return i.pct; }), colors: r.items.map(function (i) { return hi[i.name] ? 'accent' : lo[i.name] ? 'blue' : 'quiet'; }) }],
      horizontal: true, fmt: 'pct2', tickFmt: 'pct2', valueLabels: true,
      title: 'Annual property tax as a percent of sale price (orange: highest, blue: lowest)', xTitle: 'Total annual tax / total sale price', yTitle: ''
    });
    r.items.forEach(function (i) { i._hl = !!hi[i.name] || !!lo[i.name]; });
    $('#q6-table').innerHTML = dataTable([
      { h: 'Campus area', f: function (i) { return esc(i.name); } },
      { h: 'Tax as % of price', num: true, f: function (i) { return F.pct(i.pct, 2); } },
      { h: 'Total annual tax', num: true, f: function (i) { return F.usd(i.taxSum); } },
      { h: 'Total sale price', num: true, f: function (i) { return F.usd(i.priceSum); } },
      { h: 'Sales used', num: true, f: function (i) { return F.int(i.n); } }
    ], r.items);
  }

  /* ---------- Q7 to Q10 (visitor settings) ---------- */
  function renderQ7() {
    var beds = toNum(state.q7beds);
    var chartBox = 'q7-box';
    if (beds === null || beds < 0 || Math.floor(beds) !== beds) {
      $('#q7-answer').textContent = 'Enter a whole number of bedrooms to see the answer.';
      showChart(chartBox, false); K.destroy('q7-chart'); $('#q7-table').innerHTML = '';
      return;
    }
    var r = C.q7(ROWS, beds, CITIES);
    var win = {};
    r.winners.forEach(function (w) { win[w.name] = true; });
    var withData = r.items.filter(function (i) { return i.n > 0; });
    var noData = r.items.filter(function (i) { return i.n === 0; });
    if (!withData.length) {
      $('#q7-answer').innerHTML = 'No city has a sale with exactly <strong>' + beds + '</strong> ' + plural(beds, 'bedroom') + ' and a valid price.';
      showChart(chartBox, false); K.destroy('q7-chart');
    } else {
      $('#q7-answer').innerHTML = 'For homes with exactly <strong>' + beds + '</strong> ' + plural(beds, 'bedroom') + ', <strong>' + esc(names(r.winners.map(function (w) { return w.name; }))) +
        '</strong> ' + (r.winners.length > 1 ? 'tie for the lowest median sale price at ' : 'has the lowest median sale price: ') + '<strong>' + F.usd(r.value) + '</strong>' +
        (r.winners.length > 1 ? ' each' : '') + ' (' + F.int(r.winners[0].n) + ' ' + plural(r.winners[0].n, 'sale') + (r.winners.length > 1 ? ' in the first city' : '') + '). ' +
        F.int(r.usedRows) + ' sales across ' + withData.length + ' ' + plural(withData.length, 'city', 'cities') + ' were used' +
        (noData.length ? '; ' + noData.length + ' ' + plural(noData.length, 'city has', 'cities have') + ' no such sales.' : '.');
      showChart(chartBox, true);
      K.bar('q7-chart', {
        cats: withData.map(function (i) { return i.name + ' (' + F.int(i.n) + ' ' + plural(i.n, 'sale') + ')'; }),
        datasets: [{ label: 'Median sale price', values: withData.map(function (i) { return i.median; }), colors: withData.map(function (i) { return win[i.name] ? 'accent' : 'quiet'; }) }],
        horizontal: true, fmt: 'usd', tickFmt: 'usdShort', valueLabels: true,
        title: 'Median sale price by city, ' + beds + '-bedroom homes (lowest highlighted)', xTitle: 'Median sale price (US dollars)', yTitle: ''
      });
      $('#q7-box').style.height = Math.max(240, withData.length * 30 + 110) + 'px';
    }
    r.items.forEach(function (i) { i._hl = !!win[i.name]; });
    $('#q7-table').innerHTML = dataTable([
      { h: 'City', f: function (i) { return esc(i.name); } },
      { h: 'Median sale price', num: true, f: function (i) { return F.usd(i.median); } },
      { h: 'Sales', num: true, f: function (i) { return F.int(i.n); } }
    ], r.items);
  }

  function renderQ8() {
    var lo = toNum(state.q8min), hi = toNum(state.q8max);
    var chartBox = 'q8-box';
    if (lo !== null && hi !== null && lo > hi) {
      $('#q8-answer').textContent = 'The minimum price is higher than the maximum. Change one of them to see the answer.';
      showChart(chartBox, false); K.destroy('q8-chart'); $('#q8-table').innerHTML = '';
      return;
    }
    var r = C.q8(ROWS, lo, hi, CITIES);
    var win = {};
    r.winners.forEach(function (w) { win[w.name] = true; });
    var withData = r.items.filter(function (i) { return i.n > 0; });
    var rangeText = (lo === null ? 'any price' : F.usd(lo)) + ' to ' + (hi === null ? 'any price' : F.usd(hi));
    if (!withData.length) {
      $('#q8-answer').innerHTML = 'No sale between ' + rangeText + ' has both a list date and a contract date, so no city can be ranked.';
      showChart(chartBox, false); K.destroy('q8-chart');
    } else {
      $('#q8-answer').innerHTML = 'For sales priced from ' + rangeText + ', <strong>' + esc(names(r.winners.map(function (w) { return w.name; }))) + '</strong> ' +
        (r.winners.length > 1 ? 'tie for the shortest median days on market at ' : 'has the shortest median days on market: ') + '<strong>' + F.days(r.value) + '</strong>' +
        (r.winners.length > 1 ? ' each' : '') + ' (' + F.int(r.winners[0].n) + ' ' + plural(r.winners[0].n, 'sale') + (r.winners.length > 1 ? ' in the first city' : '') + '). ' +
        F.int(r.usedRows) + ' sales with a valid price and both dates were used. Prices above $5,000,000 or below $10,000 are never counted.';
      showChart(chartBox, true);
      K.bar('q8-chart', {
        cats: withData.map(function (i) { return i.name + ' (' + F.int(i.n) + ' ' + plural(i.n, 'sale') + ')'; }),
        datasets: [{ label: 'Median days on market', values: withData.map(function (i) { return i.median; }), colors: withData.map(function (i) { return win[i.name] ? 'accent' : 'quiet'; }) }],
        horizontal: true, fmt: 'days', tickFmt: 'int', valueLabels: true,
        title: 'Median days on market by city, sales priced ' + rangeText.replace(' to ', ' to ') + ' (shortest highlighted)', xTitle: 'Median days from listing to contract', yTitle: ''
      });
      $('#q8-box').style.height = Math.max(240, withData.length * 30 + 110) + 'px';
    }
    r.items.forEach(function (i) { i._hl = !!win[i.name]; });
    $('#q8-table').innerHTML = dataTable([
      { h: 'City', f: function (i) { return esc(i.name); } },
      { h: 'Median days on market', num: true, f: function (i) { return F.days(i.median); } },
      { h: 'Sales used', num: true, f: function (i) { return F.int(i.n); } }
    ], r.items);
  }

  function renderQ9() {
    var city = state.q9city, year = +state.q9year;
    var r = C.q9(ROWS, city, year);
    var rows = r.counts.map(function (c, i) { return { month: MONTHS[i], n: c, _hl: r.months.indexOf(i) >= 0 }; });
    if (!r.total) {
      $('#q9-answer').innerHTML = 'No sales were recorded in <strong>' + esc(city) + '</strong> in ' + year + '.';
    } else {
      $('#q9-answer').innerHTML = '<strong>' + esc(city) + '</strong> recorded <strong>' + F.int(r.total) + '</strong> ' + plural(r.total, 'sale') + ' in ' + year + ' (all rows with a sale date). The busiest ' +
        plural(r.months.length, 'month was', 'months were') + ' <strong>' + esc(names(r.months.map(function (m) { return MONTHS[m]; }))) + '</strong> with <strong>' + F.int(r.max) + '</strong> ' + plural(r.max, 'sale') + '.';
    }
    K.line('q9-chart', {
      cats: MON3, values: r.counts,
      pointColors: r.counts.map(function (c, i) { return r.months.indexOf(i) >= 0 ? 'accent' : 'blue'; }),
      fmt: 'int', valueLabels: true, seriesLabel: 'Sales',
      title: 'Sales per month in ' + city + ', ' + year + (r.total ? ' (busiest month highlighted)' : ''), xTitle: 'Month', yTitle: 'Number of sales'
    });
    $('#q9-table').innerHTML = dataTable([
      { h: 'Month', f: function (i) { return i.month; } },
      { h: 'Sales', num: true, f: function (i) { return F.int(i.n); } }
    ], rows);
  }

  function renderQ10() {
    var campus = state.q10campus, budget = toNum(state.q10budget), minBeds = toNum(state.q10beds);
    var r = C.q10(ROWS, campus, budget, minBeds === null ? 0 : minBeds);
    var cond = 'priced at ' + (budget === null ? 'any amount' : F.usd(budget) + ' or less') + ' with ' + (minBeds === null ? 0 : minBeds) + ' or more ' + plural(minBeds === null ? 0 : minBeds, 'bedroom');
    if (!r.n) {
      $('#q10-answer').innerHTML = 'No sales near <strong>' + esc(campus) + '</strong> meet these conditions (' + cond + ', valid price).';
      showChart('q10-box', false); K.destroy('q10-chart'); $('#q10-table').innerHTML = '';
      return;
    }
    $('#q10-answer').innerHTML = 'Near <strong>' + esc(campus) + '</strong>, <strong>' + F.int(r.n) + '</strong> ' + plural(r.n, 'sale meets', 'sales meet') + ' the conditions (' + cond +
      '). Their median distance to campus is <strong>' + F.miles(r.median) + '</strong>.';
    showChart('q10-box', true);
    var maxBin = 0;
    r.miles.forEach(function (m) { maxBin = Math.max(maxBin, Math.floor(m)); });
    var bins = [], cats = [], colors = [];
    var medBin = Math.floor(r.median);
    for (var b = 0; b <= maxBin; b++) { bins.push(0); cats.push(b + '–' + (b + 1)); colors.push(b === medBin ? 'accent' : 'quiet'); }
    r.miles.forEach(function (m) { bins[Math.floor(m)]++; });
    K.bar('q10-chart', {
      cats: cats, datasets: [{ label: 'Sales', values: bins, colors: colors }],
      fmt: 'int', tickFmt: 'int', histogram: true,
      title: 'Distance to campus of the matching sales (median is in the orange bar)', xTitle: 'Miles to campus', yTitle: 'Number of sales'
    });
    var rows = bins.map(function (c, i) { return { range: cats[i] + ' miles', n: c, _hl: i === medBin }; });
    $('#q10-table').innerHTML = dataTable([
      { h: 'Distance band', f: function (i) { return i.range; } },
      { h: 'Sales', num: true, f: function (i) { return F.int(i.n); } }
    ], rows);
  }

  /* ---------- insights: P1 ---------- */
  function renderInsights() {
    var all = ROWS.filter(function (r) { return r.price !== null; });
    var valid = all.filter(C.validPrice);
    var low = all.filter(function (r) { return r.price < C.PRICE_MIN; });
    var high = all.filter(function (r) { return r.price > C.PRICE_MAX; });
    var minP = Math.min.apply(null, all.map(function (r) { return r.price; }));
    var maxP = Math.max.apply(null, all.map(function (r) { return r.price; }));
    var meanAll = C.mean(C.pluck(all, 'price')), meanValid = C.mean(C.pluck(valid, 'price'));
    var medAll = C.median(C.pluck(all, 'price')), medValid = C.median(C.pluck(valid, 'price'));
    var q3 = Q.q3 || C.q3(ROWS);
    var items = q3.items.map(function (i) {
      return { name: i.name, meanAll: i.meanAll, meanValid: i.meanValid, rankAll: i.rankAll, rankValid: i.rankValid, moved: i.moved, change: (i.meanValid - i.meanAll) / i.meanAll * 100 };
    });
    var byChange = items.slice().sort(function (a, b) { return a.change - b.change; });
    var big = byChange[0];
    var movers = items.filter(function (i) { return i.moved !== 0; }).sort(function (a, b) { return Math.abs(b.moved) - Math.abs(a.moved); });
    // top city by median, with and without the rule
    function topMedian(list) {
      var best = null;
      C.groupBy(list, function (r) { return r.city; }).forEach(function (l, city) {
        var m = C.median(C.pluck(l, 'price'));
        if (best === null || m > best.m) best = { city: city, m: m };
      });
      return best;
    }
    var tAll = topMedian(all), tValid = topMedian(valid);
    var medianSentence = (tAll.city === tValid.city && tAll.m === tValid.m)
      ? 'The ranking by median (Q1) does not change at all: ' + esc(tValid.city) + ' leads with ' + F.usd(tValid.m) + ' with or without the rule.'
      : 'The city with the highest median is ' + esc(tAll.city) + ' at ' + F.usd(tAll.m) + ' with all rows and ' + esc(tValid.city) + ' at ' + F.usd(tValid.m) + ' with the rule.';
    var html =
      '<p><strong>The problem.</strong> The data description sheet warns that some prices are impossible. Of the ' + F.int(ROWS.length) + ' sales, ' + F.int(low.length) +
      ' are below $10,000 (the lowest is ' + F.usd(minP) + ') and ' + F.int(high.length) + ' are above $5,000,000 (the highest is ' + F.usd(maxP) + '). A mean treats every one of them as real money.</p>' +
      '<p><strong>What I did.</strong> Every figure on this page keeps only sales from $10,000 to $5,000,000, inclusive, except Q2 and Q3, which compare all rows with the rule on purpose. I call it a scope rule rather than a claim that every excluded price is wrong, because a few of the very high sales may be real luxury homes.</p>' +
      '<p><strong>What changed.</strong> Across all cities the mean sale price falls from ' + F.usd(meanAll) + ' to ' + F.usd(meanValid) + ' (' + F.spct((meanValid - meanAll) / meanAll * 100) +
      '), while the overall median barely moves, from ' + F.usd(medAll) + ' to ' + F.usd(medValid) + ' (' + F.spct((medValid - medAll) / medAll * 100) + '). The mean drops most in ' + esc(big.name) + ', from ' + F.usd(big.meanAll) + ' to ' + F.usd(big.meanValid) +
      ' (' + F.spct(big.change) + '). ' + (movers.length ? movers.length + ' of ' + items.length + ' cities change rank in the mean ranking; for example ' + esc(movers[0].name) + ' moves ' + (movers[0].moved > 0 ? 'up' : 'down') + ' from #' + movers[0].rankAll + ' to #' + movers[0].rankValid + '. ' : 'No city changes rank in the mean ranking. ') +
      medianSentence + ' So the rule matters a great deal when you report means and very little when you report medians, which is why this site uses medians everywhere except where a question asks for the mean.</p>';
    $('#p1-text').innerHTML = html;
    var six = byChange.slice(0, 6);
    K.bar('p1-chart', {
      cats: six.map(function (i) { return i.name; }),
      datasets: [
        { label: 'All rows', values: six.map(function (i) { return i.meanAll; }), colors: 'quiet' },
        { label: 'Valid prices only', values: six.map(function (i) { return i.meanValid; }), colors: 'accent' }
      ],
      fmt: 'usd', tickFmt: 'usdShort', legend: true,
      title: 'Mean sale price with and without the price rule (six most affected cities)', xTitle: '', yTitle: 'Mean sale price (US dollars)'
    });
    $('#p1-table').innerHTML = dataTable([
      { h: 'City', f: function (i) { return esc(i.name); } },
      { h: 'Mean, all rows', num: true, f: function (i) { return F.usd(i.meanAll); } },
      { h: 'Mean, valid prices', num: true, f: function (i) { return F.usd(i.meanValid); } },
      { h: 'Change in mean', num: true, f: function (i) { return F.spct(i.change); } },
      { h: 'Rank before', num: true, f: function (i) { return '#' + i.rankAll; } },
      { h: 'Rank after', num: true, f: function (i) { return '#' + i.rankValid; } }
    ], six);
    // methods counts
    $('#m-low').textContent = F.int(low.length);
    $('#m-high').textContent = F.int(high.length);
    $('#m-all').textContent = F.int(ROWS.length);
    $('#m-dom').textContent = F.int(ROWS.filter(function (r) { return r.dom !== null; }).length);
    $('#m-sqft').textContent = F.int(ROWS.filter(function (r) { return r.sqft !== null && r.sqft < C.SQFT_MIN; }).length);
  }

  /* ---------- explore: key numbers, charts, compare, table ---------- */
  function renderKeyNumbers() {
    var k = C.keyNumbers(filtered);
    $('#kn-n').textContent = F.int(k.n);
    $('#kn-price').textContent = F.usd(k.medPrice);
    $('#kn-ppsf').textContent = F.ppsf(k.medPpsf);
    $('#kn-dom').textContent = isNum(k.medDom) ? F.days(k.medDom) : NA;
    $('#kn-miles').textContent = isNum(k.medMiles) ? F.miles(k.medMiles) : NA;
    $('#kn-ppsf-n').textContent = k.n ? 'from ' + F.int(k.nPpsf) + ' sales with 300+ sq ft' : '';
    $('#kn-dom-n').textContent = k.n ? 'from ' + F.int(k.nDom) + ' sales with both dates' : '';
  }

  function renderExploreCharts() {
    if (!filtered.length) return;
    // median price by city
    var byCity = C.summarizeBy(filtered, function (r) { return r.city; }).sort(function (a, b) { return b.medPrice - a.medPrice; });
    $('#ex-city-box').style.height = Math.max(220, byCity.length * 30 + 110) + 'px';
    K.bar('ex-city', {
      cats: byCity.map(function (i) { return i.name; }),
      datasets: [{ label: 'Median sale price', values: byCity.map(function (i) { return i.medPrice; }), colors: byCity.map(function (i) { return i.name === state.city ? 'accent' : 'blue'; }) }],
      horizontal: true, fmt: 'usd', tickFmt: 'usdShort', valueLabels: true,
      title: 'Median sale price by city (current filters)', xTitle: 'Median sale price (US dollars)', yTitle: ''
    });
    // sales per year
    var yearCounts = {};
    filtered.forEach(function (r) { if (r.y !== null) yearCounts[r.y] = (yearCounts[r.y] || 0) + 1; });
    var years = Object.keys(yearCounts).map(Number).sort();
    K.bar('ex-year', {
      cats: years.map(String),
      datasets: [{ label: 'Sales', values: years.map(function (y) { return yearCounts[y]; }), colors: years.map(function (y) { return String(y) === String(state.year) ? 'accent' : 'blue'; }) }],
      fmt: 'int', tickFmt: 'int', valueLabels: true,
      title: 'Number of sales by year (current filters)', xTitle: 'Year of sale', yTitle: 'Number of sales'
    });
    // scatter: price vs living area (sample)
    var pts = filtered.filter(function (r) { return r.sqft !== null && r.sqft >= C.SQFT_MIN && r.sqft <= 8000; });
    var step = Math.max(1, Math.ceil(pts.length / 1200));
    var sample = [];
    for (var i = 0; i < pts.length; i += step) sample.push({ x: pts[i].sqft, y: pts[i].price });
    K.scatter('ex-scatter', {
      points: sample, fmtX: 'int', fmtY: 'usd', tickFmtY: 'usdShort', seriesLabel: 'Sale',
      title: 'Sale price versus living area', xTitle: 'Living area (sq ft)', yTitle: 'Sale price (US dollars)'
    });
    $('#ex-scatter-note').textContent = 'Showing a sample of ' + F.int(sample.length) + ' of ' + F.int(pts.length) + ' sales with 300 to 8,000 sq ft of living area.';
  }

  function renderCompare() {
    var key = state.cmpMode === 'city' ? function (r) { return r.city; } : function (r) { return r.campus; };
    var a = noLoc.filter(function (r) { return key(r) === state.cmpA; });
    var b = noLoc.filter(function (r) { return key(r) === state.cmpB; });
    var ka = C.keyNumbers(a), kb = C.keyNumbers(b);
    function card(label, k, cls) {
      return '<div class="cmp-card ' + cls + '"><h4>' + esc(label) + '</h4><dl>' +
        '<div><dt>Sales</dt><dd>' + F.int(k.n) + '</dd></div>' +
        '<div><dt>Median sale price</dt><dd>' + F.usd(k.medPrice) + '</dd></div>' +
        '<div><dt>Median price per sq ft</dt><dd>' + F.ppsf(k.medPpsf) + '</dd></div>' +
        '<div><dt>Median days on market</dt><dd>' + (isNum(k.medDom) ? F.days(k.medDom) : NA) + '</dd></div>' +
        '<div><dt>Median distance to campus</dt><dd>' + (isNum(k.medMiles) ? F.miles(k.medMiles) : NA) + '</dd></div>' +
        '</dl></div>';
    }
    $('#cmp-cards').innerHTML = card(state.cmpA, ka, 'a') + card(state.cmpB, kb, 'b');
    var diff = $('#cmp-diff');
    if (isNum(ka.medPrice) && isNum(kb.medPrice) && kb.medPrice > 0) {
      var d = ka.medPrice - kb.medPrice;
      var pct = d / kb.medPrice * 100;
      diff.textContent = d === 0
        ? state.cmpA + ' and ' + state.cmpB + ' have the same median sale price.'
        : state.cmpA + ' has a median sale price ' + F.usd(Math.abs(d)) + ' (' + F.pct(Math.abs(pct)) + ') ' + (d > 0 ? 'higher' : 'lower') + ' than ' + state.cmpB + '.';
    } else {
      diff.textContent = 'There are no matching sales for one of the two places with the current filters.';
    }
    K.bar('cmp-chart', {
      cats: [state.cmpA, state.cmpB],
      datasets: [{ label: 'Median sale price', values: [ka.medPrice, kb.medPrice], colors: ['accent', 'blue'] }],
      fmt: 'usd', tickFmt: 'usdShort', valueLabels: true,
      title: 'Median sale price: ' + state.cmpA + ' versus ' + state.cmpB, xTitle: '', yTitle: 'Median sale price (US dollars)'
    });
  }

  var COLS = ['name', 'n', 'medPrice', 'medPpsf', 'medDom', 'medMiles'];

  function renderTable() {
    var keyFn = state.group === 'campus' ? function (r) { return r.campus; } : function (r) { return r.city; };
    $('#tbl-name-label').textContent = state.group === 'campus' ? 'Campus area' : 'City';
    var rows = C.summarizeBy(filtered, keyFn);
    var col = state.sort, dir = state.dir === 'asc' ? 1 : -1;
    rows.sort(function (x, y) {
      var a = x[col], b = y[col];
      if (col === 'name') return dir * String(a).localeCompare(String(b));
      if (a === null && b === null) return 0;
      if (a === null) return 1;
      if (b === null) return -1;
      return dir * (a - b) || String(x.name).localeCompare(String(y.name));
    });
    $$('#tbl thead th').forEach(function (th) {
      th.setAttribute('aria-sort', th.getAttribute('data-col') === col ? (state.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    });
    var body = $('#tbl-body');
    if (!rows.length) {
      body.innerHTML = '<tr><td colspan="6" class="empty-cell">No sales match the current filters.</td></tr>';
      return;
    }
    body.innerHTML = rows.map(function (r) {
      var label = state.group === 'campus' ? 'Campus area' : 'City';
      return '<tr><th scope="row" data-label="' + label + '">' + esc(r.name) + '</th>' +
        '<td class="num" data-label="Sales">' + F.int(r.n) + '</td>' +
        '<td class="num" data-label="Median price">' + F.usd(r.medPrice) + '</td>' +
        '<td class="num" data-label="Median $/sq ft">' + F.ppsf(r.medPpsf) + '</td>' +
        '<td class="num" data-label="Median days on market">' + (isNum(r.medDom) ? F.days(r.medDom) : NA) + '</td>' +
        '<td class="num" data-label="Median miles to campus">' + (isNum(r.medMiles) ? r.medMiles.toFixed(1) : NA) + '</td></tr>';
    }).join('');
  }

  /* ---------- map ---------- */
  function tileUrl() {
    return 'https://{s}.basemaps.cartocdn.com/' + (currentTheme() === 'dark' ? 'dark_all' : 'light_all') + '/{z}/{x}/{y}{r}.png';
  }

  function setTiles() {
    if (!map || !window.L) return;
    if (tiles) map.removeLayer(tiles);
    tiles = window.L.tileLayer(tileUrl(), {
      maxZoom: 18, subdomains: 'abcd',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
    }).addTo(map);
  }

  function initMap() {
    if (!window.L || !$('#map')) return;
    map = window.L.map('map', { scrollWheelZoom: false, worldCopyJump: false });
    setTiles();
    var pts = [];
    CAMPUSES.forEach(function (name) {
      var c = CENTERS[name];
      if (!c || c.lat === null) return;
      pts.push([c.lat, c.lon]);
      var m = window.L.circleMarker([c.lat, c.lon], { radius: 9, weight: 2, fillOpacity: 0.8 }).addTo(map);
      m.on('click', function () { toggleCampus(name); });
      markers[name] = m;
    });
    if (pts.length) map.fitBounds(pts, { padding: [30, 30], maxZoom: 5 });
    window.addEventListener('resize', debounce(function () { map.invalidateSize(); }, 200));
  }

  function renderMap() {
    if (!map) return;
    var accent = K.css('--accent'), blue = K.css('--blue'), surface = K.css('--surface');
    var counts = {};
    var by = C.groupBy(noLoc, function (r) { return r.campus; });
    CAMPUSES.forEach(function (name) {
      var list = by.get(name) || [];
      counts[name] = list.length;
      var m = markers[name];
      if (!m) return;
      var selected = state.campus === name;
      var dim = !!state.campus && !selected;
      m.setRadius(6 + Math.min(18, Math.sqrt(list.length) / 3.2));
      m.setStyle({ color: surface, weight: 2, fillColor: selected ? accent : blue, fillOpacity: dim ? 0.3 : 0.85 });
      m.unbindTooltip();
      m.bindTooltip(esc(name) + ': ' + F.int(list.length) + ' ' + plural(list.length, 'sale') + (list.length ? ', median ' + F.usd(C.median(C.pluck(list, 'price'))) : ''), { direction: 'top' });
    });
    var clear = $('#map-clear');
    clear.hidden = !state.campus;
    $('#map-status').textContent = state.campus
      ? 'Showing ' + state.campus + '. Click the campus again or use "Clear selection" to see every area.'
      : 'Click a campus to filter everything on this page to that area. Circle size shows the number of matching sales.';
  }

  function toggleCampus(name) {
    state.campus = state.campus === name ? '' : name;
    if (state.campus && state.city && CITIES_BY_CAMPUS[state.campus].indexOf(state.city) < 0) state.city = '';
    syncFilterControls();
    update();
  }

  /* ---------- dual range sliders ---------- */
  function DualRange(root, cfg) {
    var lo = $('.dual-lo', root), hi = $('.dual-hi', root), nlo = $('.num-lo', root), nhi = $('.num-hi', root);
    [lo, hi, nlo, nhi].forEach(function (i) { i.min = cfg.min; i.max = cfg.max; i.step = cfg.step; });
    function paint() {
      var a = +lo.value, b = +hi.value, span = cfg.max - cfg.min;
      root.style.setProperty('--lo', ((a - cfg.min) / span * 100) + '%');
      root.style.setProperty('--hi', ((b - cfg.min) / span * 100) + '%');
      lo.style.zIndex = a > cfg.min + span / 2 ? 5 : 3;
    }
    function set(a, b, silent) {
      a = Math.min(Math.max(a, cfg.min), cfg.max);
      b = Math.min(Math.max(b, cfg.min), cfg.max);
      if (a > b) { var t = a; a = b; b = t; }
      lo.value = a; hi.value = b; nlo.value = a; nhi.value = b;
      paint();
      if (!silent) cfg.onChange(a, b);
    }
    lo.addEventListener('input', function () { set(Math.min(+lo.value, +hi.value), +hi.value); });
    hi.addEventListener('input', function () { set(+lo.value, Math.max(+hi.value, +lo.value)); });
    function fromNumber(final) {
      var a = parseFloat(nlo.value), b = parseFloat(nhi.value);
      if (isNaN(a) || isNaN(b)) {
        if (final) set(isNaN(a) ? cfg.min : a, isNaN(b) ? cfg.max : b);
        return;
      }
      if (final || (a >= cfg.min && b <= cfg.max && a <= b)) set(a, b);
    }
    [nlo, nhi].forEach(function (i) {
      i.addEventListener('input', function () { fromNumber(false); });
      i.addEventListener('change', function () { fromNumber(true); });
    });
    return { set: set };
  }

  var rangeMiles, rangeYb;

  /* ---------- controls ---------- */
  var FEATURE_OPTIONS = [
    { value: 'any', label: 'Any' }, { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }, { value: 'unknown', label: 'Unknown' }
  ];

  function fillCityOptions() {
    var cities = state.campus ? CITIES_BY_CAMPUS[state.campus] : CITIES;
    setOptions($('#f-city'), [{ value: '', label: 'All cities' }].concat(cities.map(function (c) { return { value: c, label: c }; })), state.city);
  }

  function fillCompareOptions() {
    var pool = state.cmpMode === 'city' ? CITIES : CAMPUSES;
    var opts = pool.map(function (c) { return { value: c, label: c }; });
    setOptions($('#cmp-a'), opts, state.cmpA);
    setOptions($('#cmp-b'), opts, state.cmpB);
    $('#cmp-' + state.cmpMode).checked = true;
  }

  function syncFilterControls() {
    $('#f-campus').value = state.campus;
    fillCityOptions();
    $('#f-year').value = state.year;
    $('#f-beds').value = state.beds;
    $('#f-pmin').value = state.pmin;
    $('#f-pmax').value = state.pmax;
    $('#f-garage').value = state.garage;
    $('#f-basement').value = state.basement;
    $('#f-fireplace').value = state.fireplace;
    rangeMiles.set(state.milesLo === null ? DOMAIN.milesMin : state.milesLo, state.milesHi === null ? DOMAIN.milesMax : state.milesHi, true);
    rangeYb.set(state.ybLo === null ? DOMAIN.ybMin : state.ybLo, state.ybHi === null ? DOMAIN.ybMax : state.ybHi, true);
    $('#tbl-group').value = state.group;
  }

  function resetFilters() {
    ['campus', 'city', 'year', 'beds', 'pmin', 'pmax', 'milesLo', 'milesHi', 'ybLo', 'ybHi', 'garage', 'basement', 'fireplace'].forEach(function (k) { state[k] = DEFAULTS[k]; });
    syncFilterControls();
    update();
  }

  function buildControls() {
    setOptions($('#f-campus'), [{ value: '', label: 'All campus areas' }].concat(CAMPUSES.map(function (c) { return { value: c, label: c }; })), state.campus);
    setOptions($('#f-year'), [{ value: '', label: 'All years' }].concat(YEARS.slice().sort(function (a, b) { return b - a; }).map(function (y) { return { value: String(y), label: String(y) }; })), state.year);
    ['garage', 'basement', 'fireplace'].forEach(function (k) { setOptions($('#f-' + k), FEATURE_OPTIONS, state[k]); });

    rangeMiles = DualRange($('#rf-miles'), {
      min: DOMAIN.milesMin, max: DOMAIN.milesMax, step: 0.1,
      onChange: function (a, b) {
        state.milesLo = a > DOMAIN.milesMin ? a : null;
        state.milesHi = b < DOMAIN.milesMax ? b : null;
        update();
      }
    });
    rangeYb = DualRange($('#rf-yb'), {
      min: DOMAIN.ybMin, max: DOMAIN.ybMax, step: 1,
      onChange: function (a, b) {
        state.ybLo = a > DOMAIN.ybMin ? a : null;
        state.ybHi = b < DOMAIN.ybMax ? b : null;
        update();
      }
    });

    $('#f-campus').addEventListener('change', function (e) {
      state.campus = e.target.value;
      if (state.campus && state.city && CITIES_BY_CAMPUS[state.campus].indexOf(state.city) < 0) state.city = '';
      fillCityOptions();
      update();
    });
    $('#f-city').addEventListener('change', function (e) { state.city = e.target.value; update(); });
    $('#f-year').addEventListener('change', function (e) { state.year = e.target.value; update(); });
    $('#f-beds').addEventListener('change', function (e) { state.beds = e.target.value; update(); });
    ['garage', 'basement', 'fireplace'].forEach(function (k) {
      $('#f-' + k).addEventListener('change', function (e) { state[k] = e.target.value; update(); });
    });
    var priceUpdate = debounce(function () { update(); }, 250);
    $('#f-pmin').addEventListener('input', function (e) { state.pmin = e.target.value; priceUpdate(); });
    $('#f-pmax').addEventListener('input', function (e) { state.pmax = e.target.value; priceUpdate(); });
    $('#f-reset').addEventListener('click', resetFilters);
    $('#empty-reset').addEventListener('click', resetFilters);
    $('#map-clear').addEventListener('click', function () { state.campus = ''; syncFilterControls(); update(); });

    // compare
    fillCompareOptions();
    $$('input[name="cmpmode"]').forEach(function (r) {
      r.addEventListener('change', function () {
        state.cmpMode = r.value;
        state.cmpA = cmpDefaults(state.cmpMode)[0];
        state.cmpB = cmpDefaults(state.cmpMode)[1];
        fillCompareOptions();
        update();
      });
    });
    $('#cmp-a').addEventListener('change', function (e) { state.cmpA = e.target.value; update(); });
    $('#cmp-b').addEventListener('change', function (e) { state.cmpB = e.target.value; update(); });

    // table
    $('#tbl-group').addEventListener('change', function (e) { state.group = e.target.value; update(); });
    $$('#tbl thead th').forEach(function (th) {
      th.querySelector('.sort-btn').addEventListener('click', function () {
        var col = th.getAttribute('data-col');
        if (state.sort === col) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
        else { state.sort = col; state.dir = col === 'name' ? 'asc' : 'desc'; }
        update();
      });
    });

    // Q7 to Q10
    var cityOpts = CITIES.map(function (c) { return { value: c, label: c }; });
    var campusOpts = CAMPUSES.map(function (c) { return { value: c, label: c }; });
    var yearOpts = YEARS.slice().sort(function (a, b) { return b - a; }).map(function (y) { return { value: String(y), label: String(y) }; });
    $('#q7-beds').value = state.q7beds;
    $('#q8-min').value = state.q8min;
    $('#q8-max').value = state.q8max;
    setOptions($('#q9-city'), cityOpts, state.q9city);
    setOptions($('#q9-year'), yearOpts, String(state.q9year));
    setOptions($('#q10-campus'), campusOpts, state.q10campus);
    $('#q10-budget').value = state.q10budget;
    $('#q10-beds').value = state.q10beds;

    function bindQ(id, key, render, isText) {
      var el = $(id);
      var run = function () { state[key] = el.value; render(); writeURL(); };
      el.addEventListener(isText ? 'change' : 'input', isText ? run : debounce(run, 250));
      if (!isText) el.addEventListener('change', run);
    }
    bindQ('#q7-beds', 'q7beds', renderQ7);
    bindQ('#q8-min', 'q8min', renderQ8);
    bindQ('#q8-max', 'q8max', renderQ8);
    bindQ('#q9-city', 'q9city', renderQ9, true);
    bindQ('#q9-year', 'q9year', renderQ9, true);
    bindQ('#q10-campus', 'q10campus', renderQ10, true);
    bindQ('#q10-budget', 'q10budget', renderQ10);
    bindQ('#q10-beds', 'q10beds', renderQ10);

    // header buttons
    $('#theme-toggle').addEventListener('click', function () { setTheme(currentTheme() === 'dark' ? 'light' : 'dark'); });
    $('#copy-link').addEventListener('click', copyLink);
    syncThemeButton();
  }

  function copyLink() {
    var text = location.href;
    var label = $('#copy-link-text');
    function done(ok) {
      label.textContent = ok ? 'Link copied' : 'Copy failed';
      setTimeout(function () { label.textContent = 'Copy link'; }, 2000);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      done(ok);
    }
  }

  /* ---------- update cycle ---------- */
  function update() {
    var f = filtersFromState();
    filtered = C.applyFilters(ROWS, f, DOMAIN);
    var fNoLoc = {};
    Object.keys(f).forEach(function (k) { fNoLoc[k] = f[k]; });
    fNoLoc.campus = ''; fNoLoc.city = '';
    noLoc = C.applyFilters(ROWS, fNoLoc, DOMAIN);

    var empty = filtered.length === 0;
    $('#explore-empty').hidden = !empty;
    $('#explore-results').hidden = false;
    $$('.chart-grid, .compare-card, .table-card, .key-numbers').forEach(function (el) { el.hidden = false; });
    renderKeyNumbers();
    if (empty) {
      $$('.chart-grid').forEach(function (el) { el.hidden = true; });
      ['ex-city', 'ex-year', 'ex-scatter'].forEach(K.destroy);
    } else {
      renderExploreCharts();
    }
    renderMap();
    renderCompare();
    renderTable();
    writeURL();
  }

  function renderAllCharts() {
    renderQ1(); renderQ2(); renderQ3(); renderQ4(); renderQ5(); renderQ6();
    renderQ7(); renderQ8(); renderQ9(); renderQ10();
    renderInsights();
    update();
  }

  /* ---------- start ---------- */
  function init() {
    CITIES = C.uniqueSorted(ROWS, 'city');
    CAMPUSES = C.uniqueSorted(ROWS, 'campus');
    YEARS = C.uniqueSorted(ROWS, 'y');
    CENTERS = C.campusCenters(ROWS);
    CITIES_BY_CAMPUS = C.citiesByCampus(ROWS);
    var miles = C.pluck(ROWS, 'miles'), yb = C.pluck(ROWS, 'yb');
    var mmin = Math.min.apply(null, miles), mmax = Math.max.apply(null, miles);
    DOMAIN.milesMin = Math.floor(mmin);
    DOMAIN.milesMax = Math.ceil(mmax);
    DOMAIN.ybMin = Math.min.apply(null, yb);
    DOMAIN.ybMax = Math.max.apply(null, yb);

    buildDefaults();
    readURL();

    $('#hero-sales').textContent = F.int(ROWS.length);
    $('#hero-cities').textContent = String(CITIES.length);
    $('#hero-campuses').textContent = String(CAMPUSES.length);

    buildControls();
    syncFilterControls();
    initMap();
    renderQ1(); renderQ2(); renderQ3(); renderQ4(); renderQ5(); renderQ6();
    renderQ7(); renderQ8(); renderQ9(); renderQ10();
    renderInsights();
    update();
    $('#loading').hidden = true;
    document.body.classList.add('ready');
  }

  function fail(msg) {
    $('#loading').hidden = true;
    var el = $('#load-error');
    el.hidden = false;
    el.textContent = msg;
  }

  function start() {
    if (!window.Papa || !window.Chart) {
      fail('A required library did not load. Check your internet connection and reload the page.');
      return;
    }
    window.Papa.parse('data/college_town_home_sales.csv', {
      download: true, header: true, skipEmptyLines: true,
      step: function (res) { ROWS.push(C.prepareRow(res.data)); },
      complete: function () {
        if (!ROWS.length) { fail('The data file loaded but contained no rows.'); return; }
        try { init(); } catch (e) { fail('Something went wrong while building the page: ' + e.message); if (window.console) console.error(e); }
      },
      error: function () { fail('The data file could not be loaded. Reload the page, or try again in a minute.'); }
    });
  }

  start();
})();
