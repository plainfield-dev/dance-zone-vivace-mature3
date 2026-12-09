/* ==========================================================================
   dinggao Full Motion & Optical Glass Engine — Dance zone VIVACE (Mature 3)
   --------------------------------------------------------------------------
   No external Liquid Glass libraries; pure Vanilla JS + SVG/Canvas/CSS:
     - damp(k, dt) = 1 - exp(-k * min(dt, 0.05))
     - Underdamped spring solver (damping ratio zeta 0.59 - 0.71)
     - smootherstep easing & Gaussian pointer falloff
     - Velocity-linked stretch (up to +24% / -8.5%)
     - Optical glass SVG/Canvas displacement + RGB chromatic dispersion (1.14/1.00/0.86)
     - Polarized Glass Reveal (pointer + scroll + 5.6s Lissajous lens sweep)
     - Gooey Liquid Tabs (subnav scrollspy, pricing/event filter, calendar)
     - Magnetic CTA with Gaussian falloff & specular light stream
     - Odometer digit rollers (60ms per-digit stagger)
     - Spring-stacked 5-review Card Deck (swipe / tap / keyboard / list toggle)
     - Refractive Scroll & Section Progress Ring
     - Mobile Convex-Lens Dock Bar (~11.5% magnification, ~25.5px refraction bezel)
   ========================================================================== */

(function () {
  "use strict";

  var prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isCoarsePointer = window.matchMedia("(pointer: coarse)").matches;

  /* ------------------------------------------------------------------------
     0. Core Math Primitives
     ------------------------------------------------------------------------ */
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  /** Exponential damping: damp(k, dt) = 1 - exp(-k * min(dt, 0.05)) */
  function damp(k, dt) {
    return 1 - Math.exp(-k * Math.min(dt, 0.05));
  }

  /** Ken Perlin smootherstep: 6t^5 - 15t^4 + 10t^3 */
  function smootherstep(edge0, edge1, x) {
    var t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  /** Gaussian pointer falloff: exp(-d^2 / (2 * sigma^2)) */
  function gaussianFalloff(dist, sigma) {
    var s = sigma || 120;
    return Math.exp(-(dist * dist) / (2 * s * s));
  }

  /** Velocity-linked stretch: up to +24% along motion axis, -8.5% orthogonal */
  function velocityStretch(vx, vy, refSpeed) {
    var speed = Math.hypot(vx, vy);
    var norm = clamp(speed / (refSpeed || 950), 0, 1);
    var eased = smootherstep(0, 1, norm);
    var stretch = 1 + 0.24 * eased;
    var squash = 1 - 0.085 * eased;
    var horizontal = Math.abs(vx) >= Math.abs(vy);
    return {
      sx: horizontal ? stretch : squash,
      sy: horizontal ? squash : stretch,
      mag: eased
    };
  }

  /** Underdamped harmonic spring (zeta = damping / (2 * sqrt(stiffness)) in [0.59, 0.71]) */
  function Spring(initial, opts) {
    this.x = initial;
    this.target = initial;
    this.v = 0;
    this.stiffness = (opts && opts.stiffness) || 300;
    this.damping = (opts && opts.damping) || 22; // zeta ~ 0.635
  }

  Spring.prototype.step = function (dt) {
    var stepDt = Math.min(dt, 0.05);
    var subSteps = stepDt > 0.018 ? 2 : 1;
    var h = stepDt / subSteps;
    for (var i = 0; i < subSteps; i++) {
      var force = -this.stiffness * (this.x - this.target) - this.damping * this.v;
      this.v += force * h;
      this.x += this.v * h;
    }
    return this.x;
  };

  Spring.prototype.isSettled = function (eps) {
    var e = eps || 0.02;
    return Math.abs(this.x - this.target) < e && Math.abs(this.v) < e * 2;
  };

  // Expose primitives so main.js & calendar.js share exact dinggao physics
  window.DINGGAO = {
    damp: damp,
    smootherstep: smootherstep,
    gaussianFalloff: gaussianFalloff,
    velocityStretch: velocityStretch,
    Spring: Spring,
    refreshGoo: function () {}
  };

  /* ------------------------------------------------------------------------
     1. SVG Optical Filter Bank (Gooey + Canvas-generated Refractive Lens Map)
     ------------------------------------------------------------------------ */
  function buildLensDisplacementDataUrl() {
    try {
      var size = 128;
      var canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      var ctx = canvas.getContext("2d");
      if (!ctx) return "";
      var img = ctx.createImageData(size, size);
      var d = img.data;
      var half = size / 2;
      for (var y = 0; y < size; y++) {
        for (var x = 0; x < size; x++) {
          var nx = (x - half) / half;
          var ny = (y - half) / half;
          var r = Math.hypot(nx, ny);
          var idx = (y * size + x) * 4;
          if (r > 1) {
            d[idx] = 128;
            d[idx + 1] = 128;
            d[idx + 2] = 128;
            d[idx + 3] = 255;
            continue;
          }
          // Smooth convex interior (~11.5% magnification) + strong outer bezel refraction (~25.5px equivalent)
          var bezel = smootherstep(0.62, 0.98, r);
          var magSlope = 0.22 * r + 0.78 * bezel;
          var angle = Math.atan2(ny, nx);
          var dx = Math.cos(angle) * magSlope;
          var dy = Math.sin(angle) * magSlope;
          d[idx] = clamp(Math.round(128 + dx * 120), 0, 255);
          d[idx + 1] = clamp(Math.round(128 + dy * 120), 0, 255);
          d[idx + 2] = 128;
          d[idx + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
      return canvas.toDataURL("image/png");
    } catch (e) {
      return "";
    }
  }

  function injectSvgOpticalDefs() {
    if (document.getElementById("dg-svg-defs")) return;
    var mapUrl = buildLensDisplacementDataUrl();
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("id", "dg-svg-defs");
    svg.setAttribute("class", "dg-svg-defs");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    var refractFilter = mapUrl
      ? '<filter id="dg-lens-refract" x="-12%" y="-12%" width="124%" height="124%" color-interpolation-filters="sRGB">' +
        '<feImage href="' + mapUrl + '" result="dispMap" preserveAspectRatio="none"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="dispMap" scale="11.4" xChannelSelector="R" yChannelSelector="G" result="dispR"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="dispMap" scale="10.0" xChannelSelector="R" yChannelSelector="G" result="dispG"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="dispMap" scale="8.6" xChannelSelector="R" yChannelSelector="G" result="dispB"/>' +
        '<feColorMatrix in="dispR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="chR"/>' +
        '<feColorMatrix in="dispG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="chG"/>' +
        '<feColorMatrix in="dispB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="chB"/>' +
        '<feBlend in="chR" in2="chG" mode="screen" result="chRG"/>' +
        '<feBlend in="chRG" in2="chB" mode="screen"/>' +
        "</filter>"
      : "";

    svg.innerHTML =
      "<defs>" +
      '<filter id="dg-goo">' +
      '<feGaussianBlur in="SourceGraphic" stdDeviation="6.5" result="blur"/>' +
      '<feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 21 -8.5" result="goo"/>' +
      '<feComposite in="SourceGraphic" in2="goo" operator="atop"/>' +
      "</filter>" +
      refractFilter +
      "</defs>";

    document.body.appendChild(svg);
  }

  /* ------------------------------------------------------------------------
     2. Shared Global Pointer & Scroll State
     ------------------------------------------------------------------------ */
  var pointer = {
    x: window.innerWidth * 0.5,
    y: window.innerHeight * 0.38,
    active: false,
    lastMoveAt: -10
  };

  window.addEventListener(
    "pointermove",
    function (e) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = e.pointerType !== "touch";
      pointer.lastMoveAt = performance.now() * 0.001;
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerdown",
    function (e) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.lastMoveAt = performance.now() * 0.001;
    },
    { passive: true }
  );

  /* ------------------------------------------------------------------------
     3. Polarized Glass Reveal (偏光透かし)
     ------------------------------------------------------------------------ */
  var polarControllers = [];

  function initPolarizedReveals() {
    var sections = document.querySelectorAll("[data-polar]");
    sections.forEach(function (sec, idx) {
      if (sec.querySelector(".dg-polar-stage")) return;
      var raw = sec.getAttribute("data-polar") || "DANCE ZONE VIVACE|WALTZ · TANGO · CHA CHA CHA";
      var lines = raw.split("|");

      var stage = document.createElement("div");
      stage.className = "dg-polar-stage";
      stage.setAttribute("aria-hidden", "true");

      function buildWordLayer(cls) {
        var wrap = document.createElement("div");
        wrap.className = "dg-polar-layer " + cls;
        lines.forEach(function (line, i) {
          var span = document.createElement("span");
          span.className = "dg-polar-word" + (i > 0 ? " dg-polar-word--sub" : "");
          span.textContent = line.trim();
          wrap.appendChild(span);
        });
        return wrap;
      }

      var baseLayer = buildWordLayer("dg-polar-base");
      var revealLayer = buildWordLayer("dg-polar-reveal");
      var lens = document.createElement("div");
      lens.className = "dg-polar-lens";

      stage.appendChild(baseLayer);
      stage.appendChild(revealLayer);
      stage.appendChild(lens);
      sec.insertBefore(stage, sec.firstChild);

      polarControllers.push({
        el: sec,
        reveal: revealLayer,
        lens: lens,
        phase: idx * 1.45,
        cx: 0.5,
        cy: 0.45,
        radius: 155
      });
    });
  }

  function updatePolarized(nowSec, dt) {
    if (!polarControllers.length) return;
    var vh = window.innerHeight;
    var hasFreshPointer = pointer.active && nowSec - pointer.lastMoveAt < 3.2;

    for (var i = 0; i < polarControllers.length; i++) {
      var p = polarControllers[i];
      var rect = p.el.getBoundingClientRect();
      if (rect.bottom < -120 || rect.top > vh + 120 || rect.width < 10) continue;

      // 5.6s elegant ambient sweep (visible immediately on iPhone & desktop)
      var cycle = ((nowSec + p.phase) % 5.6) / 5.6;
      var theta = cycle * Math.PI * 2;
      var scrollBias = clamp((vh * 0.5 - (rect.top + rect.height * 0.5)) / vh, -1, 1);

      var sweepU = 0.5 + 0.34 * Math.sin(theta);
      var sweepV = 0.48 + 0.24 * Math.sin(theta * 2) * 0.72 + scrollBias * 0.16;

      var targetX = rect.width * clamp(sweepU, 0.12, 0.88);
      var targetY = rect.height * clamp(sweepV, 0.16, 0.84);
      var targetR = clamp(Math.min(rect.width, rect.height) * 0.34, 118, 210);
      var lensOpacity = 0.76;

      if (hasFreshPointer && !isCoarsePointer) {
        var relX = pointer.x - rect.left;
        var relY = pointer.y - rect.top;
        var dx = clamp(relX, 0, rect.width) - relX;
        var dy = clamp(relY, 0, rect.height) - relY;
        var outsideDist = Math.hypot(dx, dy);
        var weight = gaussianFalloff(outsideDist, Math.max(rect.width * 0.32, 160));
        targetX = targetX * (1 - weight) + clamp(relX, 0, rect.width) * weight;
        targetY = targetY * (1 - weight) + clamp(relY, 0, rect.height) * weight;
        targetR = targetR * (1 + 0.18 * weight);
        lensOpacity = 0.72 + 0.24 * weight;
      }

      if (prefersReduced) {
        p.cx = rect.width * 0.5;
        p.cy = rect.height * 0.5;
        p.radius = targetR;
      } else {
        var f = damp(7.5, dt);
        p.cx = p.cx === 0.5 && rect.width > 10 ? targetX : p.cx + (targetX - p.cx) * f;
        p.cy = p.cy === 0.45 && rect.height > 10 ? targetY : p.cy + (targetY - p.cy) * f;
        p.radius += (targetR - p.radius) * damp(8.0, dt);
      }

      p.reveal.style.setProperty("--polar-x", p.cx.toFixed(1) + "px");
      p.reveal.style.setProperty("--polar-y", p.cy.toFixed(1) + "px");
      p.reveal.style.setProperty("--polar-r", p.radius.toFixed(1) + "px");
      p.lens.style.setProperty("--polar-x", p.cx.toFixed(1) + "px");
      p.lens.style.setProperty("--polar-y", p.cy.toFixed(1) + "px");
      p.lens.style.setProperty("--polar-r", p.radius.toFixed(1) + "px");
      p.lens.style.setProperty("--polar-lens-op", lensOpacity.toFixed(2));
    }
  }

  /* ------------------------------------------------------------------------
     4. Gooey Liquid Tabs (グーイー液体タブ)
     ------------------------------------------------------------------------ */
  var gooControllers = [];

  function initGooTabsGroup(wrap) {
    if (wrap._dgGoo) return wrap._dgGoo;
    var track = wrap.querySelector(".dg-goo-track");
    if (!track) return null;

    var layer = track.querySelector(".dg-goo-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "dg-goo-layer";
      layer.setAttribute("aria-hidden", "true");
      var pill = document.createElement("div");
      pill.className = "dg-goo-pill";
      var trail = document.createElement("div");
      trail.className = "dg-goo-trail";
      layer.appendChild(trail);
      layer.appendChild(pill);
      track.insertBefore(layer, track.firstChild);
    }

    var spec = track.querySelector(".dg-goo-specular");
    if (!spec) {
      spec = document.createElement("div");
      spec.className = "dg-goo-specular";
      spec.setAttribute("aria-hidden", "true");
      track.insertBefore(spec, layer.nextSibling);
    }

    var mode = wrap.getAttribute("data-goo-mode") || "filter";
    var filterTargetSelector = wrap.getAttribute("data-goo-target") || "";

    var ctrl = {
      wrap: wrap,
      scrollBox: wrap.querySelector(".dg-goo-scroll"),
      track: track,
      pill: layer.querySelector(".dg-goo-pill"),
      trail: layer.querySelector(".dg-goo-trail"),
      specular: spec,
      mode: mode,
      tabs: [],
      activeIdx: 0,
      xSpring: new Spring(0, { stiffness: 320, damping: 22 }), // zeta ~ 0.615
      wSpring: new Spring(80, { stiffness: 320, damping: 22 }),
      trailX: 0,
      trailW: 80,
      initialized: false
    };

    function collectTabs() {
      ctrl.tabs = Array.prototype.slice.call(track.querySelectorAll(".dg-goo-tab"));
    }

    function measureTab(index) {
      var tab = ctrl.tabs[index];
      if (!tab) return null;
      return {
        x: tab.offsetLeft,
        w: tab.offsetWidth
      };
    }

    function setActive(index, instant) {
      collectTabs();
      if (!ctrl.tabs.length) return;
      index = clamp(index, 0, ctrl.tabs.length - 1);
      ctrl.activeIdx = index;

      ctrl.tabs.forEach(function (t, i) {
        var on = i === index;
        t.classList.toggle("is-active", on);
        if (t.hasAttribute("aria-selected")) t.setAttribute("aria-selected", on ? "true" : "false");
        if (t.hasAttribute("aria-pressed")) t.setAttribute("aria-pressed", on ? "true" : "false");
      });

      var m = measureTab(index);
      if (!m) return;
      ctrl.xSpring.target = m.x;
      ctrl.wSpring.target = m.w;

      if (instant || !ctrl.initialized || prefersReduced) {
        ctrl.xSpring.x = m.x;
        ctrl.xSpring.v = 0;
        ctrl.wSpring.x = m.w;
        ctrl.wSpring.v = 0;
        ctrl.trailX = m.x;
        ctrl.trailW = m.w;
        ctrl.initialized = true;
      }

      // Gently keep active tab centered in scrollable mobile pill bar
      if (ctrl.scrollBox && ctrl.scrollBox.scrollWidth > ctrl.scrollBox.clientWidth + 4) {
        var targetScroll = m.x - (ctrl.scrollBox.clientWidth - m.w) / 2;
        ctrl.scrollBox.scrollTo({
          left: Math.max(0, targetScroll),
          behavior: instant ? "auto" : "smooth"
        });
      }

      if (mode === "filter" && filterTargetSelector) {
        var filterKey = ctrl.tabs[index].getAttribute("data-filter") || "all";
        var cards = document.querySelectorAll(filterTargetSelector);
        cards.forEach(function (card) {
          var cats = (card.getAttribute("data-category") || "").split(/\s+/);
          var show = filterKey === "all" || cats.indexOf(filterKey) !== -1;
          card.classList.toggle("is-filtered-out", !show);
          if (show && !instant) {
            card.classList.remove("is-filter-enter");
            void card.offsetWidth;
            card.classList.add("is-filter-enter");
          }
        });
      }
    }

    collectTabs();
    ctrl.tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function (e) {
        if (mode === "scrollspy") {
          var href = tab.getAttribute("href");
          if (href && href.charAt(0) === "#") {
            var target = document.querySelector(href);
            if (target) {
              e.preventDefault();
              setActive(i, false);
              target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "start" });
            }
          }
        } else {
          setActive(i, false);
        }
      });
    });

    var initialIdx = 0;
    ctrl.tabs.forEach(function (t, i) {
      if (t.classList.contains("is-active")) initialIdx = i;
    });
    setActive(initialIdx, true);

    ctrl.sync = function (instant) {
      collectTabs();
      var idx = 0;
      ctrl.tabs.forEach(function (t, i) {
        if (t.classList.contains("is-active")) idx = i;
      });
      setActive(idx, !!instant);
    };
    ctrl.setActive = setActive;

    wrap._dgGoo = ctrl;
    gooControllers.push(ctrl);
    return ctrl;
  }

  function initAllGooTabs() {
    document.querySelectorAll("[data-goo-tabs]").forEach(function (wrap) {
      initGooTabsGroup(wrap);
    });

    // Scrollspy sync for sticky in-page gooey nav
    var spyGroups = gooControllers.filter(function (c) {
      return c.mode === "scrollspy";
    });
    if (spyGroups.length) {
      var onScrollSpy = function () {
        var anchorLine = window.innerHeight * 0.34;
        spyGroups.forEach(function (ctrl) {
          var bestIdx = 0;
          for (var i = 0; i < ctrl.tabs.length; i++) {
            var href = ctrl.tabs[i].getAttribute("href");
            if (!href || href.charAt(0) !== "#") continue;
            var sec = document.querySelector(href);
            if (!sec) continue;
            if (sec.getBoundingClientRect().top <= anchorLine) {
              bestIdx = i;
            }
          }
          if (bestIdx !== ctrl.activeIdx) {
            ctrl.setActive(bestIdx, false);
          }
        });
      };
      window.addEventListener("scroll", onScrollSpy, { passive: true });
      window.addEventListener("resize", function () {
        gooControllers.forEach(function (c) {
          c.sync(true);
        });
      });
    }
  }

  function updateGooTabs(dt) {
    for (var i = 0; i < gooControllers.length; i++) {
      var c = gooControllers[i];
      if (!c.initialized) continue;

      var x = prefersReduced ? c.xSpring.target : c.xSpring.step(dt);
      var w = prefersReduced ? c.wSpring.target : c.wSpring.step(dt);
      var trailFactor = damp(7.2, dt);
      c.trailX += (x - c.trailX) * trailFactor;
      c.trailW += (w - c.trailW) * trailFactor;

      var st = velocityStretch(c.xSpring.v, 0, 820);
      var pillTransform =
        "translate3d(" + x.toFixed(2) + "px, 0, 0) scale(" + st.sx.toFixed(3) + ", " + st.sy.toFixed(3) + ")";
      var trailStretch = velocityStretch((x - c.trailX) * 8, 0, 720);
      var trailTransform =
        "translate3d(" + c.trailX.toFixed(2) + "px, 0, 0) scale(" + trailStretch.sx.toFixed(3) + ", " + trailStretch.sy.toFixed(3) + ")";

      c.pill.style.width = Math.max(24, w).toFixed(2) + "px";
      c.pill.style.transform = pillTransform;

      c.trail.style.width = Math.max(24, c.trailW).toFixed(2) + "px";
      c.trail.style.transform = trailTransform;

      c.specular.style.width = Math.max(24, w).toFixed(2) + "px";
      c.specular.style.transform = pillTransform;
    }
  }

  window.DINGGAO.refreshGoo = function (wrap) {
    if (wrap) {
      var ctrl = initGooTabsGroup(wrap);
      if (ctrl) ctrl.sync(false);
    } else {
      gooControllers.forEach(function (c) {
        c.sync(false);
      });
    }
  };

  /* ------------------------------------------------------------------------
     5. Magnetic CTA (磁気吸着 + ガウス減衰 + 鏡面光)
     ------------------------------------------------------------------------ */
  var magneticItems = [];

  function initMagneticCtas() {
    if (prefersReduced) return;
    var els = document.querySelectorAll('.btn-line, .btn-primary, .hero-tel, .btn[href^="tel:"]');
    els.forEach(function (el) {
      if (el.closest(".sp-dock") || el.classList.contains("dg-magnetic")) return;
      el.classList.add("dg-magnetic");
      magneticItems.push({
        el: el,
        sx: new Spring(0, { stiffness: 260, damping: 22 }), // zeta ~ 0.682
        sy: new Spring(0, { stiffness: 260, damping: 22 }),
        active: false
      });
    });
  }

  function updateMagneticCtas(nowSec, dt) {
    if (!magneticItems.length || isCoarsePointer || prefersReduced) return;
    var pointerFresh = pointer.active && nowSec - pointer.lastMoveAt < 2.0;

    for (var i = 0; i < magneticItems.length; i++) {
      var item = magneticItems[i];
      var rect = item.el.getBoundingClientRect();
      if (rect.width < 1 || rect.bottom < -120 || rect.top > window.innerHeight + 120) {
        continue;
      }

      var cx = rect.left + rect.width * 0.5;
      var cy = rect.top + rect.height * 0.5;
      var dx = pointer.x - cx;
      var dy = pointer.y - cy;
      var dist = Math.hypot(dx, dy);
      var sigma = Math.max(rect.width * 0.52, 86);
      var influence = pointerFresh ? gaussianFalloff(dist, sigma) : 0;

      if (influence > 0.08) {
        item.sx.target = clamp(dx * 0.16 * influence, -10, 10);
        item.sy.target = clamp(dy * 0.22 * influence, -8, 8);
        item.el.style.setProperty("--mag-x", (pointer.x - rect.left).toFixed(1) + "px");
        item.el.style.setProperty("--mag-y", (pointer.y - rect.top).toFixed(1) + "px");
        item.el.style.setProperty("--mag-glow", clamp(influence * 1.15, 0, 1).toFixed(2));
        item.active = true;
      } else {
        item.sx.target = 0;
        item.sy.target = 0;
        if (item.active) {
          item.el.style.setProperty("--mag-glow", "0");
          item.active = false;
        }
      }

      if (!item.sx.isSettled(0.04) || !item.sy.isSettled(0.04) || item.active) {
        var tx = item.sx.step(dt);
        var ty = item.sy.step(dt);
        var st = velocityStretch(item.sx.v, item.sy.v, 680);
        var sx = 1 + (st.sx - 1) * 0.26;
        var sy = 1 + (st.sy - 1) * 0.26;
        item.el.style.transform =
          "translate3d(" + tx.toFixed(2) + "px, " + ty.toFixed(2) + "px, 0) scale(" + sx.toFixed(4) + ", " + sy.toFixed(4) + ")";
      } else if (item.el.style.transform) {
        item.el.style.transform = "";
      }
    }
  }

  /* ------------------------------------------------------------------------
     6. Odometer Digit Counter (桁ごと約60ms遅れオドメーター)
     ------------------------------------------------------------------------ */
  function buildOdometer(el) {
    if (el.getAttribute("data-odo-ready") === "1") return;
    el.setAttribute("data-odo-ready", "1");

    var rawTarget = el.getAttribute("data-odo") || el.getAttribute("data-count") || el.textContent.trim();
    var formatted = rawTarget;
    if (el.hasAttribute("data-comma") && rawTarget.indexOf(",") === -1 && /^\d+$/.test(rawTarget)) {
      formatted = parseInt(rawTarget, 10).toLocaleString("en-US");
    }

    el.setAttribute("aria-label", formatted);
    el.classList.add("dg-odo");
    el.textContent = "";

    var cols = [];
    var digitOrder = 0;

    for (var i = 0; i < formatted.length; i++) {
      var ch = formatted.charAt(i);
      if (ch >= "0" && ch <= "9") {
        var targetDigit = parseInt(ch, 10);
        var col = document.createElement("span");
        col.className = "dg-odo-col";
        col.setAttribute("aria-hidden", "true");

        var strip = document.createElement("span");
        strip.className = "dg-odo-strip";
        // Two full cycles (0..9, 0..9) so even '0' visibly rolls into place
        for (var n = 0; n < 20; n++) {
          var d = document.createElement("span");
          d.className = "dg-odo-digit";
          d.textContent = String(n % 10);
          strip.appendChild(d);
        }

        col.appendChild(strip);
        el.appendChild(col);
        cols.push({
          strip: strip,
          digit: targetDigit,
          order: digitOrder++
        });
      } else {
        var sep = document.createElement("span");
        sep.className = "dg-odo-sep";
        sep.setAttribute("aria-hidden", "true");
        sep.textContent = ch;
        el.appendChild(sep);
      }
    }

    function roll(instant) {
      cols.forEach(function (c) {
        var stopRow = 10 + c.digit; // rolls through full drum + target digit
        var delayMs = c.order * 60; // ~60ms stagger per digit
        if (instant || prefersReduced) {
          c.strip.style.transition = "none";
          c.strip.style.transform = "translate3d(0, " + (-c.digit * 1.22) + "em, 0)";
          return;
        }
        // Reset cleanly to top
        c.strip.style.transition = "none";
        c.strip.style.transform = "translate3d(0, 0, 0)";
        void c.strip.offsetHeight;
        c.strip.style.transition =
          "transform " + (880 + c.order * 45) + "ms cubic-bezier(0.22, 1, 0.36, 1) " + delayMs + "ms";
        c.strip.style.transform = "translate3d(0, " + (-stopRow * 1.22) + "em, 0)";
      });
    }

    el._dgRoll = roll;
    if (prefersReduced) {
      roll(true);
    } else {
      // Start at 0 position ready to roll into view
      cols.forEach(function (c) {
        c.strip.style.transform = "translate3d(0, 0, 0)";
      });
    }
  }

  function initOdometers() {
    var els = document.querySelectorAll("[data-odo], [data-count]");
    if (!els.length) return;
    els.forEach(buildOdometer);

    if (prefersReduced || !("IntersectionObserver" in window)) {
      els.forEach(function (el) {
        if (el._dgRoll) el._dgRoll(true);
      });
      return;
    }

    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            if (en.target._dgRoll) en.target._dgRoll(false);
            io.unobserve(en.target);
          }
        });
      },
      { threshold: 0.25 }
    );

    els.forEach(function (el) {
      io.observe(el);
    });
  }

  /* ------------------------------------------------------------------------
     7. Spring Card Deck (口コミ5件スプリングカードデッキ)
     ------------------------------------------------------------------------ */
  var deckControllers = [];

  function initCardDecks() {
    document.querySelectorAll("[data-card-deck]").forEach(function (deck) {
      var stage = deck.querySelector(".dg-deck-stage");
      if (!stage) return;
      var cards = Array.prototype.slice.call(stage.querySelectorAll(".voice-card"));
      if (!cards.length) return;

      var prevBtn = deck.querySelector("[data-deck-prev]");
      var nextBtn = deck.querySelector("[data-deck-next]");
      var dotsWrap = deck.querySelector("[data-deck-dots]");
      var modeBtn = deck.querySelector("[data-deck-mode]");
      var countLabel = deck.querySelector("[data-deck-count]");

      // Create indicator dots
      var dots = [];
      if (dotsWrap) {
        dotsWrap.innerHTML = "";
        cards.forEach(function (_, i) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "dg-deck-dot" + (i === 0 ? " is-active" : "");
          b.setAttribute("aria-label", (i + 1) + "件目の口コミを表示");
          b.addEventListener("click", function () {
            goTo(i);
            pauseAuto();
          });
          dotsWrap.appendChild(b);
          dots.push(b);
        });
      }

      var cardStates = cards.map(function (el, i) {
        return {
          el: el,
          index: i,
          x: new Spring(0, { stiffness: 240, damping: 20 }), // zeta ~ 0.645
          y: new Spring(0, { stiffness: 240, damping: 20 }),
          rot: new Spring(0, { stiffness: 240, damping: 20 }),
          scale: new Spring(1, { stiffness: 260, damping: 21 }),
          opacity: 1
        };
      });

      var frontIndex = 0;
      var listMode = false;
      var dragging = false;
      var dragMoved = false;
      var dragStartX = 0;
      var dragStartY = 0;
      var dragOffsetX = 0;
      var dragOffsetY = 0;
      var dragVelX = 0;
      var lastDragX = 0;
      var lastDragT = 0;
      var userInteracted = false;
      var autoTimer = null;

      function syncHeight() {
        if (listMode) {
          stage.style.height = "";
          return;
        }
        var maxH = 300;
        cards.forEach(function (c) {
          var h = c.offsetHeight;
          if (h > maxH) maxH = h;
        });
        stage.style.height = (maxH + 46) + "px";
      }

      function computeTargets(instant) {
        var n = cards.length;
        cardStates.forEach(function (st, i) {
          var pos = (i - frontIndex + n) % n; // 0 = front, 1..4 = behind
          var tx = 0;
          var ty = pos === 0 ? 0 : Math.min(pos, 4) * 12;
          var trot = pos === 0 ? 0 : (pos % 2 === 1 ? -1.8 : 1.7) * (1 - pos * 0.12);
          var tscale = 1 - pos * 0.038;
          var topacity = pos === 0 ? 1 : Math.max(0.55, 1 - pos * 0.11);

          st.x.target = tx;
          st.y.target = ty;
          st.rot.target = trot;
          st.scale.target = tscale;
          st.opacity = topacity;
          st.el.style.zIndex = String(n - pos);
          st.el.classList.toggle("is-front", pos === 0);
          st.el.setAttribute("aria-hidden", pos === 0 || listMode ? "false" : "true");

          if (instant || prefersReduced) {
            st.x.x = tx;
            st.x.v = 0;
            st.y.x = ty;
            st.y.v = 0;
            st.rot.x = trot;
            st.rot.v = 0;
            st.scale.x = tscale;
            st.scale.v = 0;
          }
        });

        dots.forEach(function (d, i) {
          d.classList.toggle("is-active", i === frontIndex);
        });
        if (countLabel) {
          countLabel.textContent = (frontIndex + 1) + " / " + n;
        }
      }

      function shift(dir) {
        var outgoing = cardStates[frontIndex];
        if (!prefersReduced && outgoing) {
          outgoing.x.v += (dir > 0 ? -1 : 1) * 1150;
          outgoing.rot.v += (dir > 0 ? -1 : 1) * 32;
        }
        frontIndex = (frontIndex + dir + cards.length) % cards.length;
        computeTargets(false);
        var incoming = cardStates[frontIndex];
        if (!prefersReduced && incoming) {
          incoming.scale.v += 1.4;
          incoming.y.v -= 160;
        }
      }

      function goTo(targetIdx) {
        if (targetIdx === frontIndex) return;
        var diff = (targetIdx - frontIndex + cards.length) % cards.length;
        var dir = diff <= cards.length / 2 ? 1 : -1;
        var outgoing = cardStates[frontIndex];
        if (!prefersReduced && outgoing) {
          outgoing.x.v += (dir > 0 ? -1 : 1) * 950;
        }
        frontIndex = targetIdx;
        computeTargets(false);
      }

      function pauseAuto() {
        userInteracted = true;
        if (autoTimer) {
          window.clearInterval(autoTimer);
          autoTimer = null;
        }
      }

      // Pointer drag / swipe & tap-to-advance
      stage.addEventListener("pointerdown", function (e) {
        if (listMode) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        dragging = true;
        dragMoved = false;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        dragOffsetX = 0;
        dragOffsetY = 0;
        dragVelX = 0;
        lastDragX = e.clientX;
        lastDragT = performance.now();
        if (stage.setPointerCapture) {
          try {
            stage.setPointerCapture(e.pointerId);
          } catch (err) {}
        }
      });

      stage.addEventListener("pointermove", function (e) {
        if (!dragging || listMode) return;
        var dx = e.clientX - dragStartX;
        var dy = e.clientY - dragStartY;
        if (!dragMoved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 0.8) {
          dragMoved = true;
          pauseAuto();
        }
        if (dragMoved) {
          var now = performance.now();
          var dtm = Math.max(8, now - lastDragT);
          dragVelX = ((e.clientX - lastDragX) / dtm) * 1000;
          lastDragX = e.clientX;
          lastDragT = now;
          dragOffsetX = dx;
          dragOffsetY = dy * 0.25;
        }
      });

      function endDrag(e) {
        if (!dragging || listMode) return;
        dragging = false;
        if (stage.releasePointerCapture && e && e.pointerId !== undefined) {
          try {
            stage.releasePointerCapture(e.pointerId);
          } catch (err) {}
        }
        if (!dragMoved) {
          // Simple tap advances the deck with spring physics
          pauseAuto();
          shift(1);
          return;
        }
        var threshold = Math.min(82, stage.offsetWidth * 0.2);
        if (Math.abs(dragOffsetX) > threshold || Math.abs(dragVelX) > 480) {
          var dir = dragOffsetX < 0 ? 1 : -1;
          var current = cardStates[frontIndex];
          current.x.x = dragOffsetX;
          current.x.v = dragVelX;
          shift(dir);
        } else {
          // Spring back
          var cur = cardStates[frontIndex];
          cur.x.x = dragOffsetX;
          cur.y.x = dragOffsetY;
          cur.x.v = dragVelX * 0.3;
        }
        dragOffsetX = 0;
        dragOffsetY = 0;
      }

      stage.addEventListener("pointerup", endDrag);
      stage.addEventListener("pointercancel", endDrag);

      if (prevBtn) {
        prevBtn.addEventListener("click", function () {
          pauseAuto();
          shift(-1);
        });
      }
      if (nextBtn) {
        nextBtn.addEventListener("click", function () {
          pauseAuto();
          shift(1);
        });
      }

      deck.addEventListener("keydown", function (e) {
        if (listMode) return;
        if (e.key === "ArrowRight") {
          pauseAuto();
          shift(1);
        } else if (e.key === "ArrowLeft") {
          pauseAuto();
          shift(-1);
        }
      });

      if (modeBtn) {
        modeBtn.addEventListener("click", function () {
          listMode = !listMode;
          deck.classList.toggle("is-list-mode", listMode);
          modeBtn.textContent = listMode ? "カードデッキ表示に戻す" : "5件すべてを一覧で読む";
          modeBtn.setAttribute("aria-pressed", listMode ? "true" : "false");
          if (listMode) {
            pauseAuto();
            cards.forEach(function (c) {
              c.setAttribute("aria-hidden", "false");
            });
          } else {
            computeTargets(true);
            syncHeight();
          }
        });
      }

      // Gentle 5.8s ambient card advance while visible (pauses immediately on user interaction)
      if (!prefersReduced) {
        autoTimer = window.setInterval(function () {
          if (userInteracted || listMode || document.hidden) return;
          var rect = deck.getBoundingClientRect();
          if (rect.top < window.innerHeight * 0.85 && rect.bottom > window.innerHeight * 0.15) {
            shift(1);
          }
        }, 5800);
      }

      computeTargets(true);
      syncHeight();
      window.addEventListener("resize", syncHeight);
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(syncHeight);
      }

      deckControllers.push({
        update: function (dt) {
          if (listMode) return;
          for (var i = 0; i < cardStates.length; i++) {
            var st = cardStates[i];
            var isFront = i === frontIndex;
            var px, py, prot, pscale, vx;

            if (isFront && dragging && dragMoved) {
              px = dragOffsetX;
              py = dragOffsetY;
              prot = clamp(dragOffsetX * 0.045, -14, 14);
              pscale = 1.015;
              vx = dragVelX;
            } else {
              px = prefersReduced ? st.x.target : st.x.step(dt);
              py = prefersReduced ? st.y.target : st.y.step(dt);
              prot = prefersReduced ? st.rot.target : st.rot.step(dt);
              pscale = prefersReduced ? st.scale.target : st.scale.step(dt);
              vx = st.x.v;
            }

            var vStretch = velocityStretch(vx, st.y.v, 1100);
            var sx = pscale * (1 + (vStretch.sx - 1) * 0.65);
            var sy = pscale * (1 + (vStretch.sy - 1) * 0.65);

            st.el.style.transform =
              "translate3d(" + px.toFixed(2) + "px, " + py.toFixed(2) + "px, 0) rotate(" + prot.toFixed(2) + "deg) scale(" + sx.toFixed(4) + ", " + sy.toFixed(4) + ")";
            st.el.style.opacity = st.opacity.toFixed(3);
          }
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     8. Refractive Scroll & Section Progress Ring (屈折進捗リング)
     ------------------------------------------------------------------------ */
  var ringCtrl = null;

  function initProgressRing() {
    var ring = document.querySelector("[data-progress-ring]");
    if (!ring) return;

    var btn = ring.querySelector(".dg-ring-btn");
    var fill = ring.querySelector(".dg-ring-fill");
    var chip = ring.querySelector(".dg-ring-chip");
    var notchesGroup = ring.querySelector(".dg-ring-notches");
    if (!btn || !fill) return;

    var radius = 24;
    var circumference = 2 * Math.PI * radius;
    fill.style.strokeDasharray = circumference.toFixed(2);
    fill.style.strokeDashoffset = circumference.toFixed(2);

    var trackedSections = Array.prototype.slice.call(document.querySelectorAll("main > section[aria-labelledby], main > section[aria-label]"));
    var notches = [];
    if (notchesGroup && trackedSections.length > 1) {
      notchesGroup.innerHTML = "";
      var svgNS = "http://www.w3.org/2000/svg";
      trackedSections.forEach(function (sec, idx) {
        var frac = idx / Math.max(1, trackedSections.length - 1);
        var angle = frac * Math.PI * 2;
        var cx = 28 + Math.cos(angle) * radius;
        var cy = 28 + Math.sin(angle) * radius;
        var dot = document.createElementNS(svgNS, "circle");
        dot.setAttribute("class", "dg-ring-notch");
        dot.setAttribute("cx", cx.toFixed(2));
        dot.setAttribute("cy", cy.toFixed(2));
        dot.setAttribute("r", "2.1");
        notchesGroup.appendChild(dot);
        notches.push({ dot: dot, sec: sec });
      });
    }

    var chipTimer = null;
    function flashSectionChip(text) {
      if (!chip || !text) return;
      chip.textContent = text;
      ring.classList.add("show-chip");
      if (chipTimer) window.clearTimeout(chipTimer);
      chipTimer = window.setTimeout(function () {
        ring.classList.remove("show-chip");
      }, 2100);
    }

    btn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
    });

    ringCtrl = {
      el: ring,
      btn: btn,
      fill: fill,
      circumference: circumference,
      notches: notches,
      targetP: 0,
      curP: 0,
      lastSectionIdx: -1,
      scaleSpring: new Spring(1, { stiffness: 340, damping: 25 }), // zeta ~ 0.678
      flashChip: flashSectionChip
    };
  }

  function updateProgressRing(dt) {
    if (!ringCtrl) return;
    var y = window.scrollY || window.pageYOffset;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    ringCtrl.targetP = max > 0 ? clamp(y / max, 0, 1) : 0;

    ringCtrl.el.classList.toggle("is-visible", y > 160);

    if (prefersReduced) {
      ringCtrl.curP = ringCtrl.targetP;
    } else {
      ringCtrl.curP += (ringCtrl.targetP - ringCtrl.curP) * damp(10, dt);
    }

    var offset = ringCtrl.circumference * (1 - ringCtrl.curP);
    ringCtrl.fill.style.strokeDashoffset = offset.toFixed(2);

    // Check section arrival notches
    var vh = window.innerHeight * 0.45;
    var activeSecIdx = -1;
    for (var i = 0; i < ringCtrl.notches.length; i++) {
      var top = ringCtrl.notches[i].sec.getBoundingClientRect().top;
      var reached = top <= vh;
      ringCtrl.notches[i].dot.classList.toggle("is-reached", reached);
      if (reached) activeSecIdx = i;
    }

    if (activeSecIdx !== ringCtrl.lastSectionIdx && activeSecIdx >= 0 && y > 180) {
      ringCtrl.lastSectionIdx = activeSecIdx;
      if (!prefersReduced) {
        ringCtrl.scaleSpring.v += 1.65;
      }
      var secEl = ringCtrl.notches[activeSecIdx].sec;
      var heading = secEl.querySelector("h2, .section-title, .cta-title");
      var label = heading ? heading.textContent.trim().replace(/\s+/g, "") : secEl.getAttribute("aria-label") || "";
      if (label.length > 14) label = label.slice(0, 14) + "…";
      ringCtrl.flashChip(label);
    }

    if (!prefersReduced) {
      var s = ringCtrl.scaleSpring.step(dt);
      if (!ringCtrl.scaleSpring.isSettled(0.002)) {
        ringCtrl.btn.style.transform = "scale(" + s.toFixed(4) + ")";
      } else if (ringCtrl.btn.style.transform) {
        ringCtrl.btn.style.transform = "";
      }
    }
  }

  /* ------------------------------------------------------------------------
     9. Mobile Dock Convex Lens (11.5% magnification, ~25.5px refraction bezel)
     ------------------------------------------------------------------------ */
  var dockCtrl = null;

  function initMobileDock() {
    var dock = document.querySelector("[data-dock]");
    if (!dock) return;
    var track = dock.querySelector(".sp-dock__track");
    var lens = dock.querySelector(".sp-dock__lens");
    var items = Array.prototype.slice.call(dock.querySelectorAll(".sp-dock__item"));
    if (!track || !lens || !items.length) return;

    var activeIdx = 0;
    items.forEach(function (it, i) {
      if (it.classList.contains("is-active")) activeIdx = i;
    });

    var dragging = false;
    var dragX = 0;
    var pointerId = null;

    var ctrl = {
      dock: dock,
      track: track,
      lens: lens,
      items: items,
      inners: items.map(function (it) {
        return it.querySelector(".sp-dock__item-inner");
      }),
      activeIdx: activeIdx,
      xSpring: new Spring(0, { stiffness: 300, damping: 21 }), // zeta ~ 0.606
      wSpring: new Spring(80, { stiffness: 300, damping: 21 }),
      initialized: false
    };

    function targetForIndex(idx, instant) {
      idx = clamp(idx, 0, items.length - 1);
      ctrl.activeIdx = idx;
      var item = items[idx];
      var x = item.offsetLeft;
      var w = item.offsetWidth;
      ctrl.xSpring.target = x;
      ctrl.wSpring.target = w;
      if (instant || !ctrl.initialized || prefersReduced) {
        ctrl.xSpring.x = x;
        ctrl.xSpring.v = 0;
        ctrl.wSpring.x = w;
        ctrl.wSpring.v = 0;
        ctrl.initialized = true;
      }
      items.forEach(function (it, i) {
        it.classList.toggle("is-active", i === idx);
      });
    }

    function indexFromClientX(clientX) {
      var rect = track.getBoundingClientRect();
      var rel = clamp(clientX - rect.left, 0, rect.width);
      var best = 0;
      var bestDist = Infinity;
      items.forEach(function (it, i) {
        var cx = it.offsetLeft + it.offsetWidth * 0.5;
        var d = Math.abs(rel - cx);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
      return best;
    }

    // Spring lens smoothly to tapped item; allow natural navigation after visible spring flight
    items.forEach(function (item, i) {
      item.addEventListener("click", function (e) {
        var href = item.getAttribute("href") || "";
        var isExternal = item.getAttribute("target") === "_blank" || href.indexOf("tel:") === 0;
        var isSamePage =
          (href === "./index.html" && document.body.getAttribute("data-page") === "index") ||
          (href === "./lesson.html" && document.body.getAttribute("data-page") === "lesson" && location.pathname.indexOf("lesson.html") !== -1);

        if (isSamePage) {
          e.preventDefault();
          targetForIndex(i, false);
          window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
          return;
        }

        if (!isExternal && !prefersReduced && i !== ctrl.activeIdx) {
          e.preventDefault();
          targetForIndex(i, false);
          window.setTimeout(function () {
            window.location.href = href;
          }, 190);
        } else {
          targetForIndex(i, false);
        }
      });
    });

    // Horizontal lens slide gesture directly on the dock
    track.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true;
      pointerId = e.pointerId;
      var rect = track.getBoundingClientRect();
      dragX = clamp(e.clientX - rect.left, 0, rect.width);
    });

    window.addEventListener(
      "pointermove",
      function (e) {
        if (!dragging || e.pointerId !== pointerId) return;
        var rect = track.getBoundingClientRect();
        dragX = clamp(e.clientX - rect.left, 0, rect.width);
        var idx = indexFromClientX(e.clientX);
        if (idx !== ctrl.activeIdx) {
          ctrl.activeIdx = idx;
          items.forEach(function (it, i) {
            it.classList.toggle("is-active", i === idx);
          });
        }
        var w = items[ctrl.activeIdx].offsetWidth;
        ctrl.xSpring.target = clamp(dragX - w * 0.5, 0, Math.max(0, rect.width - w));
        ctrl.wSpring.target = w;
      },
      { passive: true }
    );

    function endDockDrag(e) {
      if (!dragging || (e && e.pointerId !== pointerId)) return;
      dragging = false;
      pointerId = null;
      targetForIndex(ctrl.activeIdx, false);
    }

    window.addEventListener("pointerup", endDockDrag, { passive: true });
    window.addEventListener("pointercancel", endDockDrag, { passive: true });

    // Show mobile dock promptly (visible immediately after curtain so iPhone visitors see it right away)
    var footer = document.querySelector(".site-footer");
    function updateDockVisibility() {
      var nearFooter = false;
      if (footer) {
        nearFooter = footer.getBoundingClientRect().top < window.innerHeight - 70;
      }
      dock.classList.toggle("is-visible", !nearFooter);
    }

    window.addEventListener("scroll", updateDockVisibility, { passive: true });
    window.addEventListener("resize", function () {
      targetForIndex(ctrl.activeIdx, true);
      updateDockVisibility();
    });

    targetForIndex(activeIdx, true);
    // Reveal smoothly on load
    window.setTimeout(updateDockVisibility, 240);

    dockCtrl = ctrl;
  }

  function updateMobileDock(dt) {
    if (!dockCtrl || !dockCtrl.initialized) return;
    if (window.innerWidth >= 900) return;

    var x = prefersReduced ? dockCtrl.xSpring.target : dockCtrl.xSpring.step(dt);
    var w = prefersReduced ? dockCtrl.wSpring.target : dockCtrl.wSpring.step(dt);
    var st = velocityStretch(dockCtrl.xSpring.v, 0, 760);

    dockCtrl.lens.style.width = Math.max(48, w).toFixed(2) + "px";
    dockCtrl.lens.style.transform =
      "translate3d(" + x.toFixed(2) + "px, 0, 0) scale(" + st.sx.toFixed(3) + ", " + st.sy.toFixed(3) + ")";

    // ~11.5% magnification inside the convex lens with Gaussian proximity curve
    var lensCenter = x + w * 0.5;
    var sigma = Math.max(w * 0.56, 38);
    for (var i = 0; i < dockCtrl.items.length; i++) {
      var it = dockCtrl.items[i];
      var inner = dockCtrl.inners[i];
      if (!inner) continue;
      var itemCenter = it.offsetLeft + it.offsetWidth * 0.5;
      var dist = Math.abs(lensCenter - itemCenter);
      var mag = 1 + 0.115 * gaussianFalloff(dist, sigma);
      inner.style.setProperty("--lens-mag", mag.toFixed(4));
    }
  }

  /* ------------------------------------------------------------------------
     10. Master Animation Loop (single rAF, dt capped at 0.05s)
     ------------------------------------------------------------------------ */
  var lastTime = performance.now();

  function tick(now) {
    var dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.05);
    lastTime = now;
    var nowSec = now * 0.001;

    if (!document.hidden) {
      updatePolarized(nowSec, dt);
      updateGooTabs(dt);
      updateMagneticCtas(nowSec, dt);
      for (var i = 0; i < deckControllers.length; i++) {
        deckControllers[i].update(dt);
      }
      updateProgressRing(dt);
      updateMobileDock(dt);
    }

    requestAnimationFrame(tick);
  }

  function boot() {
    injectSvgOpticalDefs();
    initPolarizedReveals();
    initAllGooTabs();
    initMagneticCtas();
    initOdometers();
    initCardDecks();
    initProgressRing();
    initMobileDock();
    lastTime = performance.now();
    requestAnimationFrame(tick);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
