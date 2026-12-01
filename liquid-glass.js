/*!
 * Liquid Glass — refraction layer (vanilla JS port).
 *
 * The refraction field is a port of the fragment shader in liquid-glass-js
 * (https://github.com/dashersw/liquid-glass-js) — Copyright (c) 2025 Armagan
 * Amcalar, MIT. Permission is hereby granted, free of charge, to any person
 * obtaining a copy of that software to deal in it without restriction,
 * provided this notice travels with it; it is provided "as is", without
 * warranty of any kind. Keep this header on any copy or port.
 *
 * Ported from the liquid-glass skill's Angular directive. Usage:
 *   <div class="liquid-glass" data-liquid-glass>…</div>
 * Elements added later (e.g. by script.js) are picked up automatically.
 */
(function () {
  "use strict";

  var GLASS_PRESET = {
    edgeIntensity: 0.015,
    rimIntensity: 0.028,
    baseIntensity: 0.05,
    edgeDistance: 0.5,
    rimDistance: 1.7,
    baseDistance: 0.2,
    cornerBoost: 0.06,
    rippleEffect: 0.26,
    blurRadius: 2,
    warp: false
  };
  var SUPERSAMPLE = 2;
  var MAX_MAP_EDGE = 1400;
  var BLUR_STD_PER_RADIUS = 0.35;
  var SVG_NS = "http://www.w3.org/2000/svg";

  // SVG-referenced backdrop filters only render in Chromium. Safari parses the
  // declaration and paints nothing, so gate on engine, not @supports.
  function isSupported() {
    var uad = navigator.userAgentData;
    if (uad && uad.brands) {
      return uad.brands.some(function (b) {
        return /Chromium|Google Chrome|Microsoft Edge/i.test(b.brand);
      });
    }
    return /Chrome\//.test(navigator.userAgent);
  }

  var filters = new Map(); // key -> { id, node, refs }
  var defs = null;
  var nextId = 0;
  var instances = new Map(); // element -> instance

  function ensureDefs() {
    if (!defs || !defs.isConnected) {
      var svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("width", "0");
      svg.setAttribute("height", "0");
      svg.setAttribute("aria-hidden", "true");
      svg.style.position = "fixed";
      svg.appendChild(document.createElementNS(SVG_NS, "defs"));
      document.body.appendChild(svg);
      defs = svg;
    }
    return defs;
  }

  function clampByte(v) {
    return Math.max(0, Math.min(255, Math.round(v)));
  }

  function resolveRadius(computed, w, h) {
    var value = parseFloat(computed) || 0;
    return computed.trim().endsWith("%") ? (value / 100) * Math.min(w, h) : value;
  }

  function buildDisplacementMap(w, h, radius, pageW, pageH, cfg) {
    var ss = Math.max(0.25, Math.min(SUPERSAMPLE, MAX_MAP_EDGE / Math.max(w, h)));
    var bw = Math.max(1, Math.round(w * ss));
    var bh = Math.max(1, Math.round(h * ss));
    var r = radius * ss;
    var minDim = Math.min(w, h);
    var dx = new Float32Array(bw * bh);
    var dy = new Float32Array(bw * bh);
    var maxAbs = 0;

    for (var py = 0; py < bh; py++) {
      for (var px = 0; px < bw; px++) {
        var cx = (px + 0.5) / bw;
        var cy = (py + 0.5) / bh;

        var tx = Math.abs(px + 0.5 - bw / 2) - (bw / 2 - r);
        var ty = Math.abs(py + 0.5 - bh / 2) - (bh / 2 - r);
        var outside = Math.hypot(Math.max(tx, 0), Math.max(ty, 0));
        var inside = Math.min(Math.max(tx, ty), 0);
        var distPx = Math.max(-(outside + inside - r), 0) / ss;

        var edgeFall = Math.exp(-distPx * cfg.edgeDistance);
        var rimFall = Math.exp(-distPx * cfg.rimDistance);
        var baseFall = 1 - Math.exp(-distPx * cfg.baseDistance);
        var baseComponent = cfg.warp ? baseFall * cfg.baseIntensity : 0;
        var total = baseComponent + edgeFall * cfg.edgeIntensity + rimFall * cfg.rimIntensity;

        var nx = cx - 0.5;
        var ny = cy - 0.5;
        var len = Math.hypot(nx, ny);
        if (len > 0) {
          nx /= len;
          ny /= len;
        }

        var cornerNorm = Math.max(Math.min(cx, 1 - cx), Math.min(cy, 1 - cy)) * minDim;
        var corner = Math.exp(-cornerNorm * 0.3) * cfg.cornerBoost;
        var ripple = Math.sin((distPx / minDim) * 25) * cfg.rippleEffect * rimFall;

        var fx = (nx * (total + corner) - ny * ripple) * pageW;
        var fy = (ny * (total + corner) + nx * ripple) * pageH;

        var i = py * bw + px;
        dx[i] = fx;
        dy[i] = fy;
        maxAbs = Math.max(maxAbs, Math.abs(fx), Math.abs(fy));
      }
    }

    var scale = Math.max(maxAbs * 2, 1e-4);
    // feDisplacementMap decodes byte b as scale*(b/255 - 0.5); 128 is not
    // exactly neutral, so pre-subtract the decode bias.
    var bias = scale * (128 / 255 - 0.5);
    var canvas = document.createElement("canvas");
    canvas.width = bw;
    canvas.height = bh;
    var ctx = canvas.getContext("2d");
    var image = ctx.createImageData(bw, bh);
    var data = image.data;
    for (var j = 0; j < bw * bh; j++) {
      data[j * 4] = clampByte(255 * (0.5 + (dx[j] - bias) / scale));
      data[j * 4 + 1] = clampByte(255 * (0.5 + (dy[j] - bias) / scale));
      data[j * 4 + 2] = 128;
      data[j * 4 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return { mapUrl: canvas.toDataURL("image/png"), scale: scale };
  }

  function acquireFilter(key, w, h, radius, pageW, pageH, cfg) {
    var entry = filters.get(key);
    if (entry && entry.node.isConnected) {
      entry.refs++;
      return entry;
    }
    if (entry) filters.delete(key);

    var built = buildDisplacementMap(w, h, radius, pageW, pageH, cfg);
    var id = "liquid-glass-" + nextId++;

    var filter = document.createElementNS(SVG_NS, "filter");
    filter.setAttribute("id", id);
    var marginPx = built.scale / 2 + 3 * cfg.blurRadius * BLUR_STD_PER_RADIUS;
    var mx = (marginPx / w) * 100;
    var my = (marginPx / h) * 100;
    filter.setAttribute("x", -mx + "%");
    filter.setAttribute("y", -my + "%");
    filter.setAttribute("width", 100 + 2 * mx + "%");
    filter.setAttribute("height", 100 + 2 * my + "%");
    filter.setAttribute("color-interpolation-filters", "sRGB");

    var feImage = document.createElementNS(SVG_NS, "feImage");
    feImage.setAttribute("href", built.mapUrl);
    feImage.setAttribute("x", "0");
    feImage.setAttribute("y", "0");
    feImage.setAttribute("width", String(w));
    feImage.setAttribute("height", String(h));
    feImage.setAttribute("preserveAspectRatio", "none");
    feImage.setAttribute("result", "map");

    var feDisp = document.createElementNS(SVG_NS, "feDisplacementMap");
    feDisp.setAttribute("in", "SourceGraphic");
    feDisp.setAttribute("in2", "map");
    feDisp.setAttribute("scale", String(built.scale));
    feDisp.setAttribute("xChannelSelector", "R");
    feDisp.setAttribute("yChannelSelector", "G");
    feDisp.setAttribute("result", "displaced");

    var feBlur = document.createElementNS(SVG_NS, "feGaussianBlur");
    feBlur.setAttribute("in", "displaced");
    feBlur.setAttribute("stdDeviation", String(cfg.blurRadius * BLUR_STD_PER_RADIUS));

    filter.append(feImage, feDisp, feBlur);
    ensureDefs().querySelector("defs").appendChild(filter);

    entry = { id: id, node: filter, refs: 1 };
    filters.set(key, entry);
    return entry;
  }

  function releaseKey(key) {
    var entry = filters.get(key);
    if (entry && --entry.refs <= 0) {
      filters.delete(key);
      entry.node.remove();
    }
  }

  function attach(el) {
    if (instances.has(el)) return;
    var inst = { el: el, key: null, frame: 0, observer: null };

    inst.rebuild = function () {
      var w = Math.round(el.offsetWidth);
      var h = Math.round(el.offsetHeight);
      if (w < 2 || h < 2) return;
      var radius = Math.min(
        resolveRadius(getComputedStyle(el).borderTopLeftRadius, w, h),
        Math.min(w, h) / 2
      );
      var pageW = window.innerWidth;
      var pageH = window.innerHeight;
      var cfg = GLASS_PRESET;
      var key = [w, h, radius, pageW, pageH].join("|");
      if (key === inst.key) return;
      if (inst.key) releaseKey(inst.key);
      var entry = acquireFilter(key, w, h, radius, pageW, pageH, cfg);
      inst.key = key;
      el.style.backdropFilter = "url(#" + entry.id + ")";
    };
    inst.schedule = function () {
      cancelAnimationFrame(inst.frame);
      inst.frame = requestAnimationFrame(inst.rebuild);
    };

    inst.observer = new ResizeObserver(inst.schedule);
    inst.observer.observe(el);
    instances.set(el, inst);
    inst.schedule();
  }

  function detach(el) {
    var inst = instances.get(el);
    if (!inst) return;
    inst.observer.disconnect();
    cancelAnimationFrame(inst.frame);
    if (inst.key) releaseKey(inst.key);
    el.style.backdropFilter = "";
    instances.delete(el);
  }

  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.matches("[data-liquid-glass]")) attach(root);
    root.querySelectorAll("[data-liquid-glass]").forEach(attach);
  }

  function init() {
    if (!isSupported()) return; // CSS blur fallback stays in effect
    scan(document.body);

    new MutationObserver(function (mutations) {
      mutations.forEach(function (m) {
        m.addedNodes.forEach(scan);
        m.removedNodes.forEach(function (node) {
          if (node.nodeType !== 1) return;
          instances.forEach(function (_inst, el) {
            if (!el.isConnected && (node === el || node.contains(el))) detach(el);
          });
        });
      });
    }).observe(document.body, { childList: true, subtree: true });

    // Viewport size feeds the displacement scale, so rebuild every instance
    // when it changes — debounced so a drag-resize doesn't rebake each frame.
    var debounce;
    window.addEventListener("resize", function () {
      clearTimeout(debounce);
      debounce = setTimeout(function () {
        instances.forEach(function (inst) { inst.schedule(); });
      }, 180);
    }, { passive: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
