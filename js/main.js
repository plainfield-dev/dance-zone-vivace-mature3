/* ==========================================================================
   Main interactions — Dance zone VIVACE (Style C Renewed)
   Vanilla JS: opening curtain, damped scroll progress & parallax (damping=0.12),
   5-beat rhythm scale, drawer, reveal, muted petals, count-up
   ========================================================================== */

(function () {
  "use strict";

  var DAMP_K = 10; // Exponential damping rate k in damp(k, dt) = 1 - exp(-k * min(dt, 0.05))
  function expDamp(k, dt) {
    return 1 - Math.exp(-k * Math.min(dt, 0.05));
  }
  var prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* 0. Opening curtain — clear first-impression choreography (~1.4s, tap to skip) */
  var curtain = document.getElementById("opening-curtain");
  if (curtain) {
    var curtainDone = false;
    var dismissCurtain = function (skippedImmediately) {
      if (curtainDone) return;
      curtainDone = true;
      if (skippedImmediately) {
        document.body.classList.add("curtain-skipped");
      }
      curtain.classList.add("is-done");
    };
    if (prefersReduced || window.location.hash) {
      dismissCurtain(true);
    } else {
      curtain.addEventListener(
        "click",
        function () {
          dismissCurtain(true);
        },
        { once: true }
      );
      window.setTimeout(function () {
        dismissCurtain(false);
      }, 1400);
    }
  }

  var root = document.documentElement;
  root.classList.add("js-ready");

  /* 1. 5-beat rhythm scale under section headings (hierarchy by rhythm) --- */
  document.querySelectorAll(".section-head").forEach(function (head) {
    var title = head.querySelector(".section-title");
    if (!title || head.querySelector(".rhythm-scale")) return;
    var scale = document.createElement("div");
    scale.className = "rhythm-scale";
    scale.setAttribute("aria-hidden", "true");
    // 11 ticks: indices 0, 5, 10 are major beats (every 5th tick emphasized)
    for (var i = 0; i <= 10; i++) {
      var tick = document.createElement("span");
      tick.className = "rhythm-tick" + (i % 5 === 0 ? " is-major" : "");
      scale.appendChild(tick);
    }
    title.insertAdjacentElement("afterend", scale);
  });

  /* 2. Header / damped progress & parallax via damp(k, dt) --------------- */
  var header = document.querySelector("[data-site-header]");
  var progress = document.querySelector("[data-progress]");
  var parallaxEls = Array.prototype.slice.call(document.querySelectorAll("[data-parallax]"));

  var targetProgress = 0;
  var currentProgress = 0;
  var parallaxState = parallaxEls.map(function (el) {
    return { el: el, target: -8, current: -8 };
  });

  function updateTargets() {
    var y = window.scrollY || window.pageYOffset;
    if (header && !header.classList.contains("site-header--solid")) {
      header.classList.toggle("is-scrolled", y > 40);
    }
    var max = document.documentElement.scrollHeight - window.innerHeight;
    targetProgress = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;

    if (!prefersReduced && parallaxState.length) {
      var vh = window.innerHeight;
      for (var i = 0; i < parallaxState.length; i++) {
        var item = parallaxState[i];
        var r = item.el.parentElement.getBoundingClientRect();
        if (r.bottom < -120 || r.top > vh + 120) continue;
        var center = r.top + r.height / 2 - vh / 2;
        var shift = Math.max(-1, Math.min(1, center / vh)) * -9.5;
        item.target = shift - 8;
      }
    }
  }

  var rafId = null;
  var lastFrameAt = performance.now();
  function animateDamped(now) {
    rafId = null;
    var dt = Math.min(Math.max((now - lastFrameAt) / 1000, 0.001), 0.05);
    lastFrameAt = now;
    var factor = expDamp(DAMP_K, dt);
    var needsMore = false;

    if (progress) {
      if (prefersReduced) {
        currentProgress = targetProgress;
      } else {
        var dp = targetProgress - currentProgress;
        if (Math.abs(dp) > 0.0005) {
          currentProgress += dp * factor;
          needsMore = true;
        } else {
          currentProgress = targetProgress;
        }
      }
      progress.style.transform = "scaleX(" + currentProgress.toFixed(4) + ")";
    }

    if (!prefersReduced && parallaxState.length) {
      for (var i = 0; i < parallaxState.length; i++) {
        var item = parallaxState[i];
        var diff = item.target - item.current;
        if (Math.abs(diff) > 0.02) {
          item.current += diff * factor;
          needsMore = true;
        } else {
          item.current = item.target;
        }
        item.el.style.transform = "translate3d(0," + item.current.toFixed(2) + "%,0)";
      }
    }

    if (needsMore) {
      rafId = requestAnimationFrame(animateDamped);
    }
  }

  function scheduleUpdate() {
    updateTargets();
    if (!rafId) {
      lastFrameAt = performance.now();
      rafId = requestAnimationFrame(animateDamped);
    }
  }

  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate);
  scheduleUpdate();

  /* 3. Drawer ------------------------------------------------------------- */
  var toggle = document.querySelector("[data-menu-toggle]");
  var drawer = document.querySelector("[data-drawer]");
  var closeBtn = document.querySelector("[data-drawer-close]");

  function setDrawer(open) {
    if (!toggle || !drawer) return;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "メニューを閉じる" : "メニューを開く");
    drawer.classList.toggle("is-open", open);
    if (open) {
      drawer.removeAttribute("inert");
    } else {
      drawer.setAttribute("inert", "");
    }
    document.body.classList.toggle("is-locked", open);
  }

  if (toggle && drawer) {
    toggle.addEventListener("click", function () {
      setDrawer(toggle.getAttribute("aria-expanded") !== "true");
    });
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        setDrawer(false);
        toggle.focus();
      });
    }
    drawer.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        setDrawer(false);
      });
    });
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && drawer.classList.contains("is-open")) {
        setDrawer(false);
        toggle.focus();
      }
    });
  }

  /* 4. Reveal on scroll --------------------------------------------------- */
  var targets = document.querySelectorAll("[data-reveal], .section-title");
  if (targets.length) {
    if (prefersReduced || !("IntersectionObserver" in window)) {
      targets.forEach(function (el) {
        el.classList.add("is-visible");
      });
    } else {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) {
              en.target.classList.add("is-visible");
              io.unobserve(en.target);
            }
          });
        },
        { threshold: 0, rootMargin: "0px 0px -6% 0px" }
      );
      targets.forEach(function (el) {
        io.observe(el);
      });
    }
  }

  /* 5. Count-up is handled by dinggao.js odometer rollers (60ms stagger) -- */

  /* 6. Falling music notes & petals (muted warm neutrals per Isaac rule) -- */
  function petalSvg(kind) {
    if (kind === 0) {
      /* muted linen rose petal */
      return '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2 C 34 10 36 28 20 38 C 4 28 6 10 20 2 Z" fill="#dfd0c8"/><path d="M20 6 C 20 16 20 26 20 36" stroke="#c3aea4" stroke-width="1.4" fill="none"/></svg>';
    }
    if (kind === 1) {
      /* eighth note in warm champagne stone */
      return '<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="#c6b79c" stroke="#c6b79c" stroke-width="2" stroke-linecap="round"><ellipse cx="14" cy="31" rx="6" ry="4.4" stroke="none" transform="rotate(-20 14 31)"/><path d="M19.5 30 V7 C22 14 30 15 29 23" fill="none"/></g></svg>';
    }
    if (kind === 2) {
      /* muted sage leaf */
      return '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M4 36 C 2 14 16 3 36 4 C 37 24 24 37 4 36 Z" fill="#a8b7ad"/><path d="M6 34 C 14 24 24 14 33 7" stroke="#f9f8f5" stroke-opacity=".7" stroke-width="1.4" fill="none"/></svg>';
    }
    if (kind === 3) {
      /* beamed note pair in warm taupe */
      return '<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="#b9afa4" stroke="#b9afa4" stroke-width="2" stroke-linecap="round"><ellipse cx="9" cy="31" rx="5.2" ry="3.8" stroke="none" transform="rotate(-20 9 31)"/><ellipse cx="28" cy="27" rx="5.2" ry="3.8" stroke="none" transform="rotate(-20 28 27)"/><path d="M13.6 30 V9 L32.6 5 V26 M13.6 13 L32.6 9" fill="none"/></g></svg>';
    }
    if (kind === 4) {
      /* quarter note in warm gesso gray */
      return '<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="#c4beb5" stroke="#c4beb5" stroke-width="2" stroke-linecap="round"><ellipse cx="17" cy="31" rx="6.4" ry="4.6" stroke="none" transform="rotate(-20 17 31)"/><path d="M22.6 30 V6" fill="none"/></g></svg>';
    }
    /* warm white petal with linen outline */
    return '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 C 31 9 33 25 20 36 C 7 25 9 9 20 3 Z" fill="#ffffff" stroke="#d9cfc3" stroke-width="1.8"/></svg>';
  }

  if (!prefersReduced) {
    var layer = document.createElement("div");
    layer.className = "petals";
    layer.setAttribute("aria-hidden", "true");
    var count = window.innerWidth < 700 ? 10 : 14;
    for (var i = 0; i < count; i++) {
      var p = document.createElement("span");
      p.className = "petal";
      var rnd = function (a, b) {
        return a + Math.random() * (b - a);
      };
      p.style.setProperty("--x", rnd(0, 96).toFixed(1) + "%");
      p.style.setProperty("--s", rnd(22, 34).toFixed(0) + "px");
      p.style.setProperty("--t", rnd(22, 34).toFixed(1) + "s");
      p.style.setProperty("--dl", (-rnd(0, 34)).toFixed(1) + "s");
      p.style.setProperty("--r", rnd(4.5, 7.5).toFixed(1) + "s");
      p.style.setProperty("--sway", rnd(-85, 105).toFixed(0) + "px");
      p.innerHTML = petalSvg(i % 6);
      layer.appendChild(p);
    }
    var hero = document.querySelector(".hero");
    if (hero) {
      var heroLayer = layer.cloneNode(true);
      heroLayer.classList.add("petals--hero");
      hero.insertBefore(heroLayer, hero.firstChild);
      layer.classList.add("petals--after-hero");
      window.addEventListener(
        "scroll",
        function () {
          layer.classList.toggle("is-on", window.scrollY > hero.offsetHeight - 120);
        },
        { passive: true }
      );
    }
    document.body.appendChild(layer);
  }
})();
