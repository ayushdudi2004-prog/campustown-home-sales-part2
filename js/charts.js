/* charts.js - thin wrapper around Chart.js so every chart shares one look.
   Colors come from CSS variables, so charts follow the light and dark themes. */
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

  /* ---------- number formats ---------- */
  var fmt = {
    usd: function (v) { return '$' + Math.round(v).toLocaleString('en-US'); },
    usdShort: function (v) {
      var a = Math.abs(v);
      if (a >= 1e6) return '$' + (v / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
      if (a >= 1e3) return '$' + Math.round(v / 1e3) + 'K';
      return '$' + Math.round(v);
    },
    pct: function (v) { return (v > 0 ? '+' : '') + v.toFixed(1) + '%'; },
    pct2: function (v) { return v.toFixed(2) + '%'; },
    int: function (v) { return Math.round(v).toLocaleString('en-US'); },
    days: function (v) { var r = Math.round(v * 10) / 10; return r + (r === 1 ? ' day' : ' days'); },
    miles: function (v) { return v.toFixed(1) + ' mi'; },
    plain: function (v) { return String(v); }
  };
  function f(name) { return fmt[name] || fmt.plain; }

  /* ---------- plugins ---------- */
  var valueLabels = {
    id: 'valueLabels',
    afterDatasetsDraw: function (chart, args, opts) {
      if (!opts || !opts.show) return;
      var ctx = chart.ctx;
      var horizontal = chart.options.indexAxis === 'y';
      ctx.save();
      ctx.fillStyle = opts.color;
      ctx.font = opts.font;
      chart.data.datasets.forEach(function (ds, di) {
        if (opts.only && opts.only.indexOf(di) < 0) return;
        chart.getDatasetMeta(di).data.forEach(function (el, i) {
          var v = ds.data[i];
          if (v === null || v === undefined) return;
          var t = opts.fmt(v);
          if (horizontal) {
            ctx.textAlign = v < 0 ? 'right' : 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(t, v < 0 ? el.x - 6 : el.x + 6, el.y);
          } else {
            ctx.textAlign = 'center';
            ctx.textBaseline = v < 0 ? 'top' : 'bottom';
            ctx.fillText(t, el.x, v < 0 ? el.y + 4 : el.y - 4);
          }
        });
      });
      ctx.restore();
    }
  };

  var slopeLabels = {
    id: 'slopeLabels',
    afterDatasetsDraw: function (chart, args, opts) {
      if (!opts || !opts.show) return;
      var ctx = chart.ctx;
      ctx.save();
      ctx.font = opts.font;
      ctx.textBaseline = 'middle';
      chart.data.datasets.forEach(function (ds, di) {
        var pts = chart.getDatasetMeta(di).data;
        if (pts.length < 2) return;
        ctx.fillStyle = ds.labelColor || opts.color;
        ctx.textAlign = 'right';
        ctx.fillText('#' + ds.data[0] + '  ' + ds.label, pts[0].x - 10, pts[0].y);
        ctx.textAlign = 'left';
        ctx.fillText('#' + ds.data[1] + '  ' + ds.label, pts[1].x + 10, pts[1].y);
      });
      ctx.restore();
    }
  };

  /* ---------- shared options ---------- */
  function fontFamily() { return css('--font-body') || 'system-ui, sans-serif'; }

  function baseOptions(o) {
    var text = color('text'), muted = color('muted'), grid = css('--grid'), surface = css('--surface'), border = css('--border');
    var small = window.innerWidth < 560;
    var opts = {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      layout: { padding: { top: 8, right: 8, bottom: 4, left: 4 } },
      plugins: {
        legend: {
          display: !!o.legend,
          position: 'bottom',
          labels: { color: text, font: { family: fontFamily(), size: small ? 11 : 12 }, boxWidth: 12, boxHeight: 12 }
        },
        title: {
          display: !!o.title,
          text: o.title || '',
          color: text,
          align: 'start',
          font: { family: css('--font-heading') || fontFamily(), size: small ? 14 : 16, weight: '600' },
          padding: { bottom: 12 }
        },
        tooltip: {
          backgroundColor: surface,
          titleColor: text,
          bodyColor: text,
          borderColor: border,
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
          displayColors: true,
          titleFont: { family: fontFamily(), weight: '600' },
          bodyFont: { family: fontFamily() }
        },
        valueLabels: { show: false },
        slopeLabels: { show: false }
      },
      scales: {}
    };
    return { opts: opts, text: text, muted: muted, grid: grid, small: small };
  }

  function axis(base, cfg) {
    var a = {
      grid: { color: cfg.noGrid ? 'transparent' : base.grid, drawTicks: false },
      border: { color: base.grid },
      ticks: {
        color: base.muted,
        font: { family: fontFamily(), size: base.small ? 10 : 11 },
        padding: 6
      },
      title: {
        display: !!cfg.title,
        text: cfg.title || '',
        color: base.muted,
        font: { family: fontFamily(), size: base.small ? 11 : 12, weight: '500' }
      }
    };
    if (cfg.callback) a.ticks.callback = cfg.callback;
    ['min', 'max', 'beginAtZero', 'reverse', 'type'].forEach(function (k) { if (cfg[k] !== undefined) a[k] = cfg[k]; });
    if (cfg.maxTicks) a.ticks.maxTicksLimit = cfg.maxTicks;
    if (cfg.stepSize) a.ticks.stepSize = cfg.stepSize;
    if (cfg.autoSkip === false) a.ticks.autoSkip = false;
    if (cfg.integer) a.ticks.precision = 0;
    return a;
  }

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

  /* ---------- chart types ---------- */
  /* o: {cats, datasets:[{label, values, colors:[...]|'accent'}], horizontal, fmt, tickFmt, title, xTitle, yTitle,
         legend, valueLabels (on/off), labelFmt, labelOnly} */
  function bar(id, o) {
    var base = baseOptions(o);
    var horizontal = !!o.horizontal;
    var vf = f(o.fmt), tf = f(o.tickFmt || o.fmt);
    var datasets = o.datasets.map(function (ds) {
      var colors = Array.isArray(ds.colors) ? ds.colors.map(color) : color(ds.colors || 'quiet');
      return {
        label: ds.label || '',
        data: ds.values,
        backgroundColor: colors,
        borderRadius: o.histogram ? 0 : 3,
        borderWidth: o.histogram ? 1 : 0,
        borderColor: css('--surface'),
        maxBarThickness: o.histogram ? 120 : horizontal ? 22 : 56,
        categoryPercentage: o.histogram ? 1 : o.datasets.length > 1 ? 0.8 : 0.9,
        barPercentage: o.histogram ? 1 : 0.92
      };
    });
    var valueAxis = axis(base, { title: horizontal ? o.xTitle : o.yTitle, callback: function (v) { return tf(v); }, beginAtZero: o.beginAtZero !== false, integer: (o.tickFmt || o.fmt) === 'int' });
    var catAxis = axis(base, { title: horizontal ? o.yTitle : o.xTitle, noGrid: true, autoSkip: false });
    if (horizontal) { base.opts.scales = { x: valueAxis, y: catAxis }; base.opts.indexAxis = 'y'; }
    else { base.opts.scales = { x: catAxis, y: valueAxis }; }
    base.opts.plugins.tooltip.callbacks = {
      label: function (ctx) {
        var v = horizontal ? ctx.parsed.x : ctx.parsed.y;
        return (ctx.dataset.label ? ctx.dataset.label + ': ' : '') + vf(v);
      }
    };
    if (o.valueLabels) {
      base.opts.plugins.valueLabels = {
        show: true, fmt: f(o.labelFmt || o.fmt), color: base.text,
        font: '600 ' + (base.small ? 10 : 12) + 'px ' + fontFamily(), only: o.labelOnly
      };
      base.opts.layout.padding[horizontal ? 'right' : 'top'] = horizontal ? (base.small ? 52 : 70) : 22;
    }
    return make(id, { type: 'bar', data: { labels: o.cats, datasets: datasets }, options: base.opts, plugins: [valueLabels] });
  }

  /* line chart with one highlighted point colour per point */
  function line(id, o) {
    var base = baseOptions(o);
    var vf = f(o.fmt);
    base.opts.scales = {
      x: axis(base, { title: o.xTitle, noGrid: true }),
      y: axis(base, { title: o.yTitle, beginAtZero: true, integer: true, callback: function (v) { return f(o.tickFmt || o.fmt)(v); } })
    };
    base.opts.plugins.tooltip.callbacks = {
      label: function (ctx) { return (o.seriesLabel || 'Value') + ': ' + vf(ctx.parsed.y); }
    };
    base.opts.plugins.valueLabels = {
      show: !!o.valueLabels, fmt: vf, color: base.text, font: '600 ' + (base.small ? 10 : 12) + 'px ' + fontFamily()
    };
    base.opts.layout.padding.top = 24;
    return make(id, {
      type: 'line',
      data: {
        labels: o.cats,
        datasets: [{
          label: o.seriesLabel || '',
          data: o.values,
          borderColor: color('blue'),
          backgroundColor: color('blue'),
          borderWidth: 2.5,
          tension: 0.25,
          pointRadius: base.small ? 4 : 5,
          pointHoverRadius: 7,
          pointBackgroundColor: o.pointColors.map(color),
          pointBorderColor: css('--surface')
        }]
      },
      options: base.opts,
      plugins: [valueLabels]
    });
  }

  /* slope chart: each city is a line from its rank on the left to its rank on the right */
  function slope(id, o) {
    var base = baseOptions(o);
    var n = o.items.length;
    var pad = base.small ? 118 : 190;
    base.opts.layout.padding.left = pad;
    base.opts.layout.padding.right = pad;
    base.opts.scales = {
      x: axis(base, { noGrid: true }),
      y: axis(base, {
        title: o.yTitle, reverse: true, min: 0.5, max: n + 0.5, stepSize: 1,
        callback: function (v) { return Number.isInteger(v) ? '#' + v : ''; }
      })
    };
    base.opts.scales.y.ticks.display = false;
    base.opts.scales.x.position = 'top';
    base.opts.scales.x.offset = false;
    base.opts.plugins.tooltip.callbacks = {
      title: function (items) { return items[0].dataset.label; },
      label: function (ctx) { return ctx.label + ': rank #' + ctx.parsed.y; }
    };
    base.opts.plugins.slopeLabels = {
      show: true, color: base.muted, font: (base.small ? '10' : '12') + 'px ' + fontFamily()
    };
    return make(id, {
      type: 'line',
      data: {
        labels: o.cats,
        datasets: o.items.map(function (it) {
          var c = color(it.changed ? 'accent' : 'quiet');
          return {
            label: it.name, data: [it.a, it.b], borderColor: c, backgroundColor: c,
            borderWidth: it.changed ? 3 : 1.5, pointRadius: it.changed ? 5 : 3, labelColor: it.changed ? color('text') : color('muted')
          };
        })
      },
      options: base.opts,
      plugins: [slopeLabels]
    });
  }

  function scatter(id, o) {
    var base = baseOptions(o);
    var fx = f(o.fmtX), fy = f(o.fmtY);
    base.opts.scales = {
      x: axis(base, { title: o.xTitle, beginAtZero: true, callback: function (v) { return fx(v); }, maxTicks: 7 }),
      y: axis(base, { title: o.yTitle, beginAtZero: true, callback: function (v) { return f(o.tickFmtY || o.fmtY)(v); }, maxTicks: 7 })
    };
    base.opts.plugins.tooltip.callbacks = {
      label: function (ctx) { return fx(ctx.parsed.x) + ' sq ft, ' + fy(ctx.parsed.y); }
    };
    return make(id, {
      type: 'scatter',
      data: {
        datasets: [{
          label: o.seriesLabel || '',
          data: o.points,
          backgroundColor: color('blue') + '99',
          pointRadius: base.small ? 2 : 3,
          pointHoverRadius: 5
        }]
      },
      options: base.opts
    });
  }

  function refreshAll() { /* charts are rebuilt by the app after a theme change */ }

  window.ChartKit = { bar: bar, line: line, slope: slope, scatter: scatter, destroy: destroy, fmt: fmt, color: color, css: css, refreshAll: refreshAll };
})();
