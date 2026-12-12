/* calc.js - all data rules and the answers to Q1 to Q10.
   Pure functions, no DOM. Rules (from the assignment):
   - Valid price = sale_price from $10,000 to $5,000,000, inclusive.
   - Days on market = contract_date minus list_date, only rows with both dates (blank is not zero).
   - Year and month come from sale_date.
   - Medians unless a question asks for the mean. Never dedupe by address; listing_id is the key. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Calc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PRICE_MIN = 10000;
  var PRICE_MAX = 5000000;
  var SQFT_MIN = 300;
  var DAY_MS = 86400000;

  /* ---------- parsing ---------- */
  function num(v) {
    if (v === undefined || v === null) return null;
    v = String(v).trim();
    if (v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }

  function dateParts(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s).trim());
    if (!m) return null;
    return { y: +m[1], m: +m[2], d: +m[3], t: Date.UTC(+m[1], +m[2] - 1, +m[3]) };
  }

  function flag(v) {
    var n = num(v);
    return n === null ? null : (n ? 1 : 0);
  }

  /* Turn one raw CSV record (strings) into the small row the site uses. */
  function prepareRow(rec) {
    var sd = dateParts(rec.sale_date);
    var ld = dateParts(rec.list_date);
    var cd = dateParts(rec.contract_date);
    var dom = ld && cd ? Math.round((cd.t - ld.t) / DAY_MS) : null;
    return {
      id: rec.listing_id,
      city: (rec.city || '').trim() + ', ' + (rec.state || '').trim(),
      campus: (rec.university || '').trim(),
      lat: num(rec.latitude),
      lon: num(rec.longitude),
      price: num(rec.sale_price),
      y: sd ? sd.y : null,
      m: sd ? sd.m : null,
      dom: dom,
      beds: num(rec.beds),
      sqft: num(rec.living_area_sqft),
      yb: num(rec.year_built),
      miles: num(rec.miles_to_campus),
      tax: num(rec.tax_annual_amount),
      garage: flag(rec.has_garage),
      basement: flag(rec.has_basement),
      fireplace: flag(rec.has_fireplace)
    };
  }

  /* ---------- statistics ---------- */
  function median(values) {
    var n = values.length;
    if (!n) return null;
    var a = Float64Array.from(values).sort();
    var mid = n >> 1;
    return n % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }

  function mean(values) {
    var n = values.length;
    if (!n) return null;
    var s = 0;
    for (var i = 0; i < n; i++) s += values[i];
    return s / n;
  }

  function sum(values) {
    var s = 0;
    for (var i = 0; i < values.length; i++) s += values[i];
    return s;
  }

  function validPrice(r) {
    return r.price !== null && r.price >= PRICE_MIN && r.price <= PRICE_MAX;
  }

  function groupBy(rows, keyFn) {
    var map = new Map();
    for (var i = 0; i < rows.length; i++) {
      var k = keyFn(rows[i]);
      if (k === null || k === undefined || k === '') continue;
      var list = map.get(k);
      if (!list) { list = []; map.set(k, list); }
      list.push(rows[i]);
    }
    return map;
  }

  function pluck(rows, field) {
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var v = rows[i][field];
      if (v !== null && v !== undefined) out.push(v);
    }
    return out;
  }

  function uniqueSorted(rows, field) {
    var set = new Set();
    for (var i = 0; i < rows.length; i++) {
      var v = rows[i][field];
      if (v !== null && v !== undefined && v !== '') set.add(v);
    }
    return Array.from(set).sort(function (a, b) {
      return typeof a === 'number' ? a - b : String(a).localeCompare(String(b));
    });
  }

  /* All items whose value ties for best (max or min). Compares with a tiny tolerance. */
  function extremes(items, valueFn, mode) {
    var best = null;
    items.forEach(function (it) {
      var v = valueFn(it);
      if (v === null || v === undefined || isNaN(v)) return;
      if (best === null || (mode === 'max' ? v > best : v < best)) best = v;
    });
    if (best === null) return { value: null, items: [] };
    var tol = Math.max(1e-9, Math.abs(best) * 1e-12);
    return {
      value: best,
      items: items.filter(function (it) {
        var v = valueFn(it);
        return v !== null && v !== undefined && !isNaN(v) && Math.abs(v - best) <= tol;
      })
    };
  }

  /* ---------- Q1 to Q6: always the full dataset ---------- */
  function q1(rows) {
    var valid = rows.filter(validPrice);
    var items = [];
    groupBy(valid, function (r) { return r.city; }).forEach(function (list, city) {
      items.push({ name: city, median: median(pluck(list, 'price')), n: list.length });
    });
    items.sort(function (a, b) { return b.median - a.median; });
    var top = extremes(items, function (i) { return i.median; }, 'max');
    return { items: items, winners: top.items, value: top.value, usedRows: valid.length };
  }

  function q2(rows) {
    var items = [];
    groupBy(rows, function (r) { return r.city; }).forEach(function (list, city) {
      var prices = pluck(list, 'price');
      var mn = mean(prices);
      var md = median(prices);
      items.push({
        name: city, mean: mn, median: md, n: prices.length,
        gap: md > 0 ? (mn - md) / md : null
      });
    });
    items.sort(function (a, b) { return (b.gap === null ? -Infinity : b.gap) - (a.gap === null ? -Infinity : a.gap); });
    var top = extremes(items, function (i) { return i.gap; }, 'max');
    var maxByCity = {};
    groupBy(rows, function (r) { return r.city; }).forEach(function (list, city) {
      var p = pluck(list, 'price');
      maxByCity[city] = { max: Math.max.apply(null, p), min: Math.min.apply(null, p) };
    });
    items.forEach(function (i) { i.max = maxByCity[i.name].max; i.min = maxByCity[i.name].min; });
    return { items: items, winners: top.items, value: top.value, usedRows: rows.length };
  }

  function rankMap(means) { // means: [{name, mean}] -> {name: rank}, rank 1 = highest mean
    var sorted = means.slice().sort(function (a, b) {
      return b.mean - a.mean || a.name.localeCompare(b.name);
    });
    var out = {};
    sorted.forEach(function (it, i) { out[it.name] = i + 1; });
    return out;
  }

  function q3(rows) {
    var valid = rows.filter(validPrice);
    function means(list) {
      var out = [];
      groupBy(list, function (r) { return r.city; }).forEach(function (l, city) {
        out.push({ name: city, mean: mean(pluck(l, 'price')), n: l.length });
      });
      return out;
    }
    var allMeans = means(rows);
    var validMeans = means(valid);
    var rankAll = rankMap(allMeans);
    var rankValid = rankMap(validMeans);
    var validBy = {};
    validMeans.forEach(function (m) { validBy[m.name] = m; });
    var items = allMeans.map(function (m) {
      var v = validBy[m.name];
      return {
        name: m.name,
        meanAll: m.mean,
        meanValid: v ? v.mean : null,
        nAll: m.n,
        nValid: v ? v.n : 0,
        rankAll: rankAll[m.name],
        rankValid: rankValid[m.name],
        moved: rankAll[m.name] - rankValid[m.name] // positive = moves up the ranking after the price rule
      };
    });
    items.sort(function (a, b) { return a.rankValid - b.rankValid; });
    return {
      items: items,
      changed: items.filter(function (i) { return i.moved !== 0; }),
      usedAll: rows.length,
      usedValid: valid.length
    };
  }

  function q4(rows) {
    var valid = rows.filter(validPrice);
    var items = [];
    groupBy(valid, function (r) { return r.campus; }).forEach(function (list, campus) {
      var a = list.filter(function (r) { return r.y === 2024; });
      var b = list.filter(function (r) { return r.y === 2025; });
      var m24 = median(pluck(a, 'price'));
      var m25 = median(pluck(b, 'price'));
      items.push({
        name: campus, median2024: m24, median2025: m25, n2024: a.length, n2025: b.length,
        pct: m24 && m25 !== null ? (m25 - m24) / m24 * 100 : null
      });
    });
    items.sort(function (a, b) { return (b.pct === null ? -Infinity : b.pct) - (a.pct === null ? -Infinity : a.pct); });
    var top = extremes(items, function (i) { return i.pct; }, 'max');
    return {
      items: items,
      winners: top.items,
      value: top.value,
      decreases: items.filter(function (i) { return i.pct !== null && i.pct < 0; })
    };
  }

  function q5(rows) {
    var valid = rows.filter(function (r) { return validPrice(r) && r.dom !== null; });
    var items = [];
    groupBy(valid, function (r) { return r.campus; }).forEach(function (list, campus) {
      items.push({ name: campus, median: median(pluck(list, 'dom')), n: list.length });
    });
    items.sort(function (a, b) { return b.median - a.median; });
    return {
      items: items,
      slowest: extremes(items, function (i) { return i.median; }, 'max'),
      fastest: extremes(items, function (i) { return i.median; }, 'min'),
      usedRows: valid.length
    };
  }

  function q6(rows) {
    var ok = rows.filter(function (r) {
      return validPrice(r) && r.tax !== null && r.tax > 0 && r.tax < 0.1 * r.price;
    });
    var items = [];
    groupBy(ok, function (r) { return r.campus; }).forEach(function (list, campus) {
      var taxSum = sum(pluck(list, 'tax'));
      var priceSum = sum(pluck(list, 'price'));
      items.push({ name: campus, taxSum: taxSum, priceSum: priceSum, pct: taxSum / priceSum * 100, n: list.length });
    });
    items.sort(function (a, b) { return b.pct - a.pct; });
    return {
      items: items,
      highest: extremes(items, function (i) { return i.pct; }, 'max'),
      lowest: extremes(items, function (i) { return i.pct; }, 'min'),
      usedRows: ok.length
    };
  }

  /* ---------- Q7 to Q10: depend on visitor settings ---------- */
  function q7(rows, beds, allCities) {
    var valid = rows.filter(function (r) { return validPrice(r) && r.beds === beds; });
    var by = groupBy(valid, function (r) { return r.city; });
    var items = allCities.map(function (city) {
      var list = by.get(city) || [];
      return { name: city, median: median(pluck(list, 'price')), n: list.length };
    });
    var withData = items.filter(function (i) { return i.n > 0; });
    var low = extremes(withData, function (i) { return i.median; }, 'min');
    items.sort(function (a, b) {
      if (a.median === null) return 1;
      if (b.median === null) return -1;
      return a.median - b.median;
    });
    return { items: items, winners: low.items, value: low.value, usedRows: valid.length };
  }

  function q8(rows, minPrice, maxPrice, allCities) {
    var lo = minPrice === null || minPrice === undefined ? -Infinity : minPrice;
    var hi = maxPrice === null || maxPrice === undefined ? Infinity : maxPrice;
    var ok = rows.filter(function (r) {
      return validPrice(r) && r.price >= lo && r.price <= hi && r.dom !== null;
    });
    var by = groupBy(ok, function (r) { return r.city; });
    var items = allCities.map(function (city) {
      var list = by.get(city) || [];
      return { name: city, median: median(pluck(list, 'dom')), n: list.length };
    });
    var withData = items.filter(function (i) { return i.n > 0; });
    var fast = extremes(withData, function (i) { return i.median; }, 'min');
    items.sort(function (a, b) {
      if (a.median === null) return 1;
      if (b.median === null) return -1;
      return a.median - b.median;
    });
    return { items: items, winners: fast.items, value: fast.value, usedRows: ok.length };
  }

  function q9(rows, city, year) {
    var counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    var total = 0;
    rows.forEach(function (r) {
      if (r.city === city && r.y === year && r.m >= 1 && r.m <= 12) {
        counts[r.m - 1]++;
        total++;
      }
    });
    var mx = Math.max.apply(null, counts);
    var months = [];
    counts.forEach(function (c, i) { if (c === mx && mx > 0) months.push(i); });
    return { counts: counts, total: total, max: mx, months: months };
  }

  function q10(rows, campus, budget, minBeds) {
    var cap = budget === null || budget === undefined ? Infinity : budget;
    var need = minBeds === null || minBeds === undefined ? -Infinity : minBeds;
    var ok = rows.filter(function (r) {
      return validPrice(r) && r.campus === campus && r.price <= cap && r.beds !== null && r.beds >= need;
    });
    var miles = pluck(ok, 'miles');
    return { median: median(miles), n: ok.length, miles: miles };
  }

  /* ---------- explore section: filters, key numbers, table ---------- */
  function flagOk(value, choice) {
    if (!choice || choice === 'any') return true;
    if (choice === 'yes') return value === 1;
    if (choice === 'no') return value === 0;
    if (choice === 'unknown') return value === null;
    return true;
  }

  /* f: { campus, city, year, beds, pmin, pmax, milesLo, milesHi, ybLo, ybHi, garage, basement, fireplace }
     d: the full-range limits of the two sliders, so a slider left at its limits does not hide blank values. */
  function applyFilters(rows, f, d) {
    d = d || {};
    var milesActive = f.milesLo !== null && f.milesHi !== null && d.milesMin !== undefined &&
      (f.milesLo > d.milesMin || f.milesHi < d.milesMax);
    var ybActive = f.ybLo !== null && f.ybHi !== null && d.ybMin !== undefined &&
      (f.ybLo > d.ybMin || f.ybHi < d.ybMax);
    var bedsExact = null, bedsMin = null;
    if (f.beds) {
      if (String(f.beds).slice(-1) === '+') bedsMin = parseInt(f.beds, 10); else bedsExact = parseInt(f.beds, 10);
    }
    var pmin = f.pmin === null || f.pmin === undefined ? -Infinity : f.pmin;
    var pmax = f.pmax === null || f.pmax === undefined ? Infinity : f.pmax;
    return rows.filter(function (r) {
      if (!validPrice(r)) return false;
      if (f.campus && r.campus !== f.campus) return false;
      if (f.city && r.city !== f.city) return false;
      if (f.year && r.y !== +f.year) return false;
      if (bedsExact !== null && r.beds !== bedsExact) return false;
      if (bedsMin !== null && !(r.beds !== null && r.beds >= bedsMin)) return false;
      if (r.price < pmin || r.price > pmax) return false;
      if (milesActive && !(r.miles !== null && r.miles >= f.milesLo && r.miles <= f.milesHi)) return false;
      if (ybActive && !(r.yb !== null && r.yb >= f.ybLo && r.yb <= f.ybHi)) return false;
      if (!flagOk(r.garage, f.garage)) return false;
      if (!flagOk(r.basement, f.basement)) return false;
      if (!flagOk(r.fireplace, f.fireplace)) return false;
      return true;
    });
  }

  function keyNumbers(rows) {
    var ppsf = [];
    rows.forEach(function (r) {
      if (r.sqft !== null && r.sqft >= SQFT_MIN) ppsf.push(r.price / r.sqft);
    });
    return {
      n: rows.length,
      medPrice: median(pluck(rows, 'price')),
      medPpsf: median(ppsf),
      medDom: median(pluck(rows, 'dom')),
      medMiles: median(pluck(rows, 'miles')),
      nPpsf: ppsf.length,
      nDom: pluck(rows, 'dom').length
    };
  }

  function summarizeBy(rows, keyFn) {
    var out = [];
    groupBy(rows, keyFn).forEach(function (list, key) {
      var k = keyNumbers(list);
      out.push({ name: key, n: k.n, medPrice: k.medPrice, medPpsf: k.medPpsf, medDom: k.medDom, medMiles: k.medMiles });
    });
    return out;
  }

  function campusCenters(rows) {
    var out = {};
    groupBy(rows, function (r) { return r.campus; }).forEach(function (list, campus) {
      out[campus] = { lat: median(pluck(list, 'lat')), lon: median(pluck(list, 'lon')) };
    });
    return out;
  }

  function citiesByCampus(rows) {
    var out = {};
    rows.forEach(function (r) {
      if (!out[r.campus]) out[r.campus] = new Set();
      out[r.campus].add(r.city);
    });
    Object.keys(out).forEach(function (k) { out[k] = Array.from(out[k]).sort(); });
    return out;
  }

  return {
    PRICE_MIN: PRICE_MIN, PRICE_MAX: PRICE_MAX, SQFT_MIN: SQFT_MIN,
    num: num, dateParts: dateParts, prepareRow: prepareRow,
    median: median, mean: mean, sum: sum, validPrice: validPrice,
    groupBy: groupBy, pluck: pluck, uniqueSorted: uniqueSorted, extremes: extremes,
    q1: q1, q2: q2, q3: q3, q4: q4, q5: q5, q6: q6, q7: q7, q8: q8, q9: q9, q10: q10,
    applyFilters: applyFilters, keyNumbers: keyNumbers, summarizeBy: summarizeBy,
    campusCenters: campusCenters, citiesByCampus: citiesByCampus
  };
});
