/* effects.js: تأثيرات خفيفة بدون مكتبات. بيحترم "تقليل الحركة".
   لو عايز عنصر أو قسم يتجاهل التأثيرات: ضيف عليه data-no-fx */
(function () {
  "use strict";
  var mq = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
  if (mq("(prefers-reduced-motion: reduce)")) return;

  var REVEAL = ".step-card, .faq details, .about-content, .contact, .course-poster, .cards .card, .month-card, " +
               ".lesson-item, .lesson-card, .stat, .part, .ring-card, .perf-mini, .results-card, .continue-box, .wrap > .card";
  var RINGS = ".perf-ring, .ring";
  var COUNT = ".stat b, .part strong, .perf-ring b";

  /* مراقب الظهور */
  var callbacks = typeof WeakMap === "function" ? new WeakMap() : null;
  var vio = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      vio.unobserve(e.target);
      var cb = callbacks.get(e.target);
      if (cb) { callbacks.delete(e.target); cb(); }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }) : null;

  function onVisible(el, cb) {
    if (!vio || !callbacks) { cb(); return; }
    callbacks.set(el, cb);
    vio.observe(el);
  }

  /* ظهور العناصر بتتابع */
  function register(el) {
    if (el.getAttribute("data-fx") || el.closest("[data-no-fx], dialog")) return;
    el.setAttribute("data-fx", "1");
    var idx = el.parentNode ? Array.prototype.indexOf.call(el.parentNode.children, el) : 0;
    var delay = (idx % 6) * 70;
    el.classList.add("fx-hidden");
    onVisible(el, function () {
      setTimeout(function () {
        el.classList.remove("fx-hidden");
        el.classList.add("fx-in");
        el.addEventListener("animationend", function done(e) {
          if (e.target !== el) return;
          el.classList.remove("fx-in");
          el.removeEventListener("animationend", done);
        });
      }, delay);
    });
  }

  /* الدواير بتتملّي من صفر */
  function scanRings(root) {
    var list = Array.prototype.slice.call(root.querySelectorAll(RINGS));
    if (root.matches(RINGS)) list.unshift(root);
    list.forEach(function (r) {
      if (r.getAttribute("data-fx-ring") || r.closest("[data-no-fx]")) return;
      var t = r.style.getPropertyValue("--p");
      if (t === "") return;
      r.setAttribute("data-fx-ring", "1");
      r.style.setProperty("--p", "0");
      onVisible(r, function () {
        requestAnimationFrame(function () { r.style.setProperty("--p", t); });
      });
    });
  }

  /* الأرقام بتعدّ من صفر */
  function countUp(el) {
    var m = /^\s*(\d+)(%?)\s*$/.exec(el.textContent || "");
    if (!m || el.getAttribute("data-fx-count") || el.closest("[data-no-fx]")) return;
    el.setAttribute("data-fx-count", "1");
    var target = Number(m[1]), suffix = m[2], t0 = null;
    el.textContent = "0" + suffix;
    onVisible(el, function () {
      function step(ts) {
        if (t0 === null) t0 = ts;
        var p = Math.min(1, (ts - t0) / 1100);
        el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))) + suffix;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches(REVEAL)) register(root);
    root.querySelectorAll(REVEAL).forEach(register);
    scanRings(root);
    if (root.matches(COUNT)) countUp(root);
    root.querySelectorAll(COUNT).forEach(countUp);
  }

  /* شريط التقدم + ظل الهيدر */
  var bar = document.createElement("div");
  bar.id = "fxProgress";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  var hdr = document.querySelector(".site-header");
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var h = document.documentElement, max = h.scrollHeight - h.clientHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.transform = "scaleX(" + p.toFixed(3) + ")";
      if (hdr) hdr.classList.toggle("fx-scrolled", window.scrollY > 10);
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  document.querySelectorAll(".logo").forEach(function (el) { el.classList.add("fx-shimmer"); });

  /* ميلان الكروت (ماوس بس، ومش مع موفّر البيانات) */
  var saveData = navigator.connection && navigator.connection.saveData;
  if (mq("(hover: hover) and (pointer: fine)") && !saveData) {
    var TILT = ".cards .card, .month-card, .step-card, .lesson-card";
    var cur = null, raf = 0;
    document.addEventListener("pointermove", function (e) {
      if (e.pointerType && e.pointerType !== "mouse") return;
      var el = e.target.closest ? e.target.closest(TILT) : null;
      if (el !== cur) { if (cur) cur.style.transform = ""; cur = el; }
      if (!el || raf) return;
      var x = e.clientX, y = e.clientY;
      raf = requestAnimationFrame(function () {
        raf = 0;
        if (cur !== el) return;
        var r = el.getBoundingClientRect();
        var px = (x - r.left) / r.width - 0.5, py = (y - r.top) / r.height - 0.5;
        el.style.transform = "perspective(900px) rotateX(" + (-py * 6).toFixed(2) + "deg) rotateY(" +
                             (px * 6).toFixed(2) + "deg) translateY(-6px)";
      });
    }, { passive: true });
    document.addEventListener("mouseleave", function () { if (cur) cur.style.transform = ""; cur = null; });
  }

  /* تشغيل، وكمان على أي عناصر بتتضاف بعد التحميل (زي الكروت من Supabase) */
  try {
    scan(document.body);
    new MutationObserver(function (muts) {
      muts.forEach(function (m) { m.addedNodes.forEach(scan); });
    }).observe(document.body, { childList: true, subtree: true });
  } catch (err) {
    document.querySelectorAll(".fx-hidden").forEach(function (el) { el.classList.remove("fx-hidden"); });
  }
})();