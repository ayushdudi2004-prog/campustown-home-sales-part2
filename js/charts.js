/* charts.js - first working version: plain Chart.js charts, no titles, axis labels or number formats yet. */
(function () {
  'use strict';

  var charts = {};

  function css(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function color(key) {
    var map = { accent: '--accent', quiet: '--quiet', blue: '--blue', neg: '--neg', text: '--text', muted: '--muted' };
    return map[key] ? css(map[key]) : key;
  }

  var fmt = {
    plain: function (v) { return String(v); }
  };

  function make(id, config) {
    var canvas = document.getElementById(id);
    if (!canvas || !window.Chart) return null;
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
    charts[id] = new window.Chart(canvas, config);
    return charts[id];
  }

  function destroy(id) {
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  }

  function baseOptions(o) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      color: color('text'),
      plugins: { legend: { display: !!o.legend } },
      scales: {}
    };
  }

  function bar(id, o) {
    var opts = baseOptions(o);
    var horizontal = !!o.horizontal;
    if (horizontal) opts.indexAxis = 'y';
    var datasets = o.datasets.map(function (ds) {
      return {
        label: ds.label || '',
        data: ds.values,
        backgroundColor: Array.isArray(ds.colors) ? ds.colors.map(color) : color(ds.colors || 'quiet')
      };
    });
    return make(id, { type: 'bar', data: { labels: o.cats, datasets: datasets }, options: opts });
  }

  function line(id, o) {
    var opts = baseOptions(o);
    return make(id, {
      type: 'line',
      data: {
        labels: o.cats,
        datasets: [{
          label: o.seriesLabel || '',
          data: o.values,
          borderColor: color('blue'),
          pointBackgroundColor: o.pointColors.map(color)
        }]
      },
      options: opts
    });
  }

  function slope(id, o) {
    var opts = baseOptions(o);
    opts.scales = { y: { reverse: true, min: 0.5, max: o.items.length + 0.5 } };
    return make(id, {
      type: 'line',
      data: {
        labels: o.cats,
        datasets: o.items.map(function (it) {
          var c = color(it.changed ? 'accent' : 'quiet');
          return { label: it.name, data: [it.a, it.b], borderColor: c, backgroundColor: c };
        })
      },
      options: opts
    });
  }

  function scatter(id, o) {
    var opts = baseOptions(o);
    return make(id, {
      type: 'scatter',
      data: { datasets: [{ label: o.seriesLabel || '', data: o.points, backgroundColor: color('blue') }] },
      options: opts
    });
  }

  window.ChartKit = { bar: bar, line: line, slope: slope, scatter: scatter, destroy: destroy, fmt: fmt, color: color, css: css };
})();
