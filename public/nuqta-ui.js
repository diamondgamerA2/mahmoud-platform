/* nuqta-ui.js: (1) زرار الفاتح/الداكن  (2) حركة الذرتين في الهيرو (3 مرات في كل تحميل للصفحة) */

(function () {
  const header = document.querySelector(".site-header");
  if (!header) return;
  const update = () => document.documentElement.style.setProperty("--sticky-header-height", header.offsetHeight + "px");
  update();
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(update).observe(header);
})();

/* ================= 1) الوضع الفاتح / الداكن ================= */
(function () {
  var root = document.documentElement;
  function current() { return root.getAttribute("data-theme") === "light" ? "light" : "dark"; }
  function apply(t) {
    root.setAttribute("data-theme", t);
    [].forEach.call(document.querySelectorAll(".nq-theme"), function (b) {
      b.setAttribute("aria-checked", t === "dark" ? "true" : "false");
    });
    var m = document.querySelector('meta[name="theme-color"]');
    if (m && document.querySelector(".cx-hero")) m.setAttribute("content", t === "dark" ? "#211331" : "#f6f1fb");
  }
  apply(current());
  [].forEach.call(document.querySelectorAll(".nq-theme"), function (b) {
    b.addEventListener("click", function () {
      var t = current() === "dark" ? "light" : "dark";
      apply(t);
      try { localStorage.setItem("nq-theme", t); } catch (e) {}
    });
  });
  // لو اتغيّر من تبويب تاني
  window.addEventListener("storage", function (e) {
    if (e.key === "nq-theme" && (e.newValue === "light" || e.newValue === "dark")) apply(e.newValue);
  });
})();

/* ================= 2) ذرة من اليمين وذرة من الشمال بيتقابلوا في النافبار ويكوّنوا رابطة ================= */
(function () {
  var hero = document.querySelector(".site-header");   // الحركة بتحصل على الحافة السفلية للنافبار
  if (!hero) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var cv = document.createElement("canvas");
  cv.className = "nq-bond";
  cv.setAttribute("aria-hidden", "true");
  hero.appendChild(cv);
  var ctx = cv.getContext("2d");
  if (!ctx) return;

  /* العناصر: c = لون الوضع الداكن، d = لون الوضع الفاتح */
  var EL = {
    H:  { c: "#ffe27a", d: "#b8860b" },
    O:  { c: "#ff7ab8", d: "#d6246e" },
    N:  { c: "#5ee1ff", d: "#0a8fb5" },
    Cl: { c: "#7dffb0", d: "#12a050" },
    Na: { c: "#ffa45c", d: "#d9690f" },
    C:  { c: "#c9a7ff", d: "#7c3aed" }
  };
  /* المركبات: [ذرة, ذرة, رتبة الرابطة, الصيغة] */
  var COMPOUNDS = [
    ["H", "H", 1, "H₂"], ["O", "O", 2, "O₂"], ["N", "N", 3, "N₂"],
    ["H", "Cl", 1, "HCl"], ["Na", "Cl", 1, "NaCl"], ["C", "O", 3, "CO"]
  ];
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  var LOOPS = 3, START_DELAY = 1100;
  var T_APPROACH = 2000, T_FADE_AT = 5900, T_LOOP = 6600;
  var plan = shuffle(COMPOUNDS.slice()).slice(0, LOOPS).map(function (c) {
    var flip = Math.random() < 0.5;
    return { a: flip ? c[1] : c[0], b: flip ? c[0] : c[1], n: c[2], f: c[3], ph: Math.random() * 6.28, tilt: (Math.random() - 0.5) * 0.5 };
  });

  var W = 0, H = 0, S = 1, CY = 0;
  function resize() {
    var r = hero.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    W = r.width; H = 90;           // شريط ارتفاعه 90px متمركز على الحافة السفلية للنافبار
    CY = 40;
    cv.width = Math.round(W * d); cv.height = Math.round(H * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    S = W < 600 ? 0.42 : 0.55;
  }
  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("load", resize);

  function isLight() { return document.documentElement.getAttribute("data-theme") === "light"; }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + Math.max(0, Math.min(1, a)).toFixed(3) + ")";
  }
  function col(el, light) { return light ? el.d : el.c; }
  function clamp(v) { return Math.min(1, Math.max(0, v)); }

  var sparks = [], trails = [[], []], impacted = false, lastLoop = -1;

  function glowDot(x, y, r, color, a) {
    var g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
    g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 3, 0, 6.2832); ctx.fill();
    ctx.fillStyle = rgba("#ffffff", a * (isLight() ? 0.6 : 0.95)); ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, 6.2832); ctx.fill();
  }

  function drawAtom(x, y, sym, alpha, orbitAlpha, rot, ts, phase, light) {
    var el = EL[sym], c = col(el, light), R = 22 * S, OR = 66 * S;
    // هالة
    var g = ctx.createRadialGradient(x, y, 0, x, y, R * 3.4);
    g.addColorStop(0, rgba(c, (light ? 0.30 : 0.55) * alpha)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R * 3.4, 0, 6.2832); ctx.fill();
    // مدارات + إلكترونات
    for (var i = 0; i < 3; i++) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot + i * Math.PI / 3);
      ctx.beginPath(); ctx.ellipse(0, 0, OR, OR * 0.36, 0, 0, 6.2832);
      ctx.strokeStyle = rgba(c, (light ? 0.55 : 0.4) * orbitAlpha * alpha); ctx.lineWidth = 1.4; ctx.stroke();
      var a = ts * 0.0017 * (1 + i * 0.25) * (i % 2 ? -1 : 1) + phase + i * 2.1;
      glowDot(OR * Math.cos(a), OR * 0.36 * Math.sin(a), Math.max(1.9, 3.4 * S), c, 0.95 * orbitAlpha * alpha);
      ctx.restore();
    }
    // النواة
    var cg = ctx.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.1, x, y, R);
    cg.addColorStop(0, rgba("#ffffff", 0.95 * alpha)); cg.addColorStop(0.35, rgba(c, alpha)); cg.addColorStop(1, rgba(light ? "#2e1065" : "#3b1a6e", 0.9 * alpha));
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(x, y, R, 0, 6.2832); ctx.fill();
    ctx.fillStyle = rgba(light ? "#ffffff" : "#1b0b33", 0.92 * alpha);
    ctx.font = "900 " + Math.round(Math.max(10, 18 * S)) + "px Cairo, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(sym, x, y + 1);
  }

  function addSparks(x, y, ca, cb, light) {
    for (var i = 0; i < 28; i++) {
      var ang = Math.random() * 6.2832, sp = (90 + Math.random() * 260) * S;
      sparks.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0, max: 0.55 + Math.random() * 0.5, c: Math.random() < 0.5 ? ca : cb });
    }
  }

  var elapsed = 0, last = 0, running = false, visible = true, done = false;

  function frame(now) {
    if (!running) return;
    var dt = Math.min(50, now - last); last = now; elapsed += dt;
    draw(elapsed, dt / 1000);
    if (!done) requestAnimationFrame(frame); else running = false;
  }

  function draw(ts, dt) {
    ctx.clearRect(0, 0, W, H);
    var tt = ts - START_DELAY;
    if (tt < 0) return;
    var loop = Math.floor(tt / T_LOOP);
    if (loop >= LOOPS) { done = true; return; }
    var t = tt - loop * T_LOOP, P = plan[loop], light = isLight();
    if (loop !== lastLoop) { lastLoop = loop; impacted = false; sparks = []; trails = [[], []]; }

    var A = EL[P.a], B = EL[P.b], ca = col(A, light), cb = col(B, light);
    var R = 22 * S, OR = 66 * S;
    var cx = W / 2, cy = CY;
    var L = (178 - P.n * 16) * S, Lc = L * 0.68;
    ctx.globalCompositeOperation = light ? "source-over" : "lighter";

    var fade = t > T_FADE_AT ? 1 - clamp((t - T_FADE_AT) / (T_LOOP - T_FADE_AT)) : 1;
    var enter = clamp(t / 250);
    var h, wob;
    if (t < T_APPROACH) {
      var p = t / T_APPROACH, h0 = W / 2 + OR * 2.2;
      h = h0 + (Lc / 2 - h0) * Math.pow(p, 1.9);
      wob = Math.sin(t * 0.004 + P.ph) * 14 * S * (1 - p);
    } else {
      var u = (t - T_APPROACH) / 1000;
      var d = L + (Lc - L) * Math.exp(-4.2 * u) * Math.cos(9 * u);
      h = d / 2 + Math.sin(ts * 0.013) * 1.6 * S * clamp(u * 2);
      wob = 0;
    }
    var yA = cy + wob, yB = cy - wob;
    var xA = cx + h, xB = cx - h;       // A من اليمين، B من الشمال

    // الذيل أثناء الاقتراب
    if (t < T_APPROACH + 60) {
      trails[0].push({ x: xA, y: yA }); trails[1].push({ x: xB, y: yB });
      if (trails[0].length > 34) { trails[0].shift(); trails[1].shift(); }
    } else { trails[0].shift(); trails[1].shift(); }
    for (var k = 0; k < 2; k++) {
      var tr = trails[k], cc = k ? cb : ca;
      for (var i = 0; i < tr.length; i++) {
        var f = (i + 1) / tr.length;
        ctx.fillStyle = rgba(cc, f * f * (light ? 0.30 : 0.42) * fade);
        ctx.beginPath(); ctx.arc(tr[i].x, tr[i].y, R * (0.25 + 0.75 * f), 0, 6.2832); ctx.fill();
      }
    }

    // التصادم
    if (t >= T_APPROACH && !impacted) { impacted = true; addSparks(cx, cy, ca, cb, light); }
    if (t >= T_APPROACH) {
      var iu = (t - T_APPROACH) / 1000;
      if (iu < 0.45) {
        var fa = 1 - iu / 0.45, fr = R * (2 + iu * 6);
        var fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, fr);
        fg.addColorStop(0, rgba(light ? "#ffe9a8" : "#ffffff", 0.95 * fa)); fg.addColorStop(0.4, rgba(ca, 0.45 * fa)); fg.addColorStop(1, rgba(cb, 0));
        ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(cx, cy, fr, 0, 6.2832); ctx.fill();
      }
      for (var r2 = 0; r2 < 2; r2++) {
        var ru = iu - r2 * 0.14;
        if (ru > 0 && ru < 0.9) {
          var ra = 1 - ru / 0.9;
          ctx.beginPath(); ctx.ellipse(cx, cy, R * (1 + ru * 9), R * (1 + ru * 9) * 0.3, 0, 0, 6.2832);
          ctx.strokeStyle = rgba(r2 ? cb : ca, 0.6 * ra * fade); ctx.lineWidth = 1 + 4 * ra; ctx.stroke();
        }
      }
    }

    // تفعيل الرابطة
    var b = clamp((t - T_APPROACH - 150) / 650);
    var orbitA = 1 - 0.6 * b;
    drawAtom(xA, yA, P.a, enter * fade, orbitA, P.tilt, ts, P.ph, light);
    drawAtom(xB, yB, P.b, enter * fade, orbitA, P.tilt + 0.8, ts, P.ph + 2, light);

    if (b > 0) {
      var n = P.n, xl = xB + R, xr = xA - R, mid = (xl + xr) / 2, half = (xr - xl) / 2 * b;
      for (var q = 0; q < n; q++) {
        var oy = (q - (n - 1) / 2) * Math.max(5, 9 * S), ly = cy + oy;
        var lg = ctx.createLinearGradient(xl, 0, xr, 0);
        lg.addColorStop(0, rgba(cb, 0.95 * fade)); lg.addColorStop(0.5, rgba(light ? "#ffffff" : "#fff6d6", 0.95 * fade)); lg.addColorStop(1, rgba(ca, 0.95 * fade));
        ctx.save(); ctx.shadowColor = rgba(light ? ca : "#ffe9a8", 0.9 * fade); ctx.shadowBlur = light ? 6 : 14;
        ctx.strokeStyle = lg; ctx.lineWidth = Math.max(2, 3.4 * S); ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(mid - half, ly); ctx.lineTo(mid + half, ly); ctx.stroke();
        ctx.restore();
        // نبضة بتجري على الرابطة
        var pf = (ts * 0.0006 + q * 0.33) % 1;
        glowDot(mid - half + 2 * half * pf, ly, Math.max(1.6, 2.6 * S), light ? "#7c3aed" : "#ffffff", 0.9 * b * fade);
      }
      // مدار مشترك بين الذرتين
      var sx = (xA - xB) / 2 + OR * 0.95, sy = OR * 0.6;
      ctx.beginPath(); ctx.ellipse(mid, cy, sx, sy, 0, 0, 6.2832);
      ctx.strokeStyle = rgba(light ? "#7c3aed" : "#fff1b8", 0.5 * b * fade); ctx.lineWidth = 1.5; ctx.stroke();
      var ne = n * 2;
      for (var e = 0; e < ne; e++) {
        var ang = ts * 0.0022 + e * 6.2832 / ne;
        glowDot(mid + sx * Math.cos(ang), cy + sy * Math.sin(ang), Math.max(1.8, 3.3 * S), light ? "#7c3aed" : "#fff1b8", 0.95 * b * fade);
      }
      // الصيغة
      ctx.fillStyle = rgba(light ? "#4c1d95" : "#fff6d6", 0.95 * b * fade);
      ctx.font = "800 " + Math.round(Math.max(11, 22 * S)) + "px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.fillText(P.f, mid, cy + sy + Math.max(15, 30 * S));
    }

    // شرر
    for (var s = sparks.length - 1; s >= 0; s--) {
      var sp = sparks[s]; sp.life += dt;
      if (sp.life > sp.max) { sparks.splice(s, 1); continue; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vx *= 0.96; sp.vy *= 0.96;
      var sa = (1 - sp.life / sp.max) * fade;
      ctx.strokeStyle = rgba(sp.c, sa); ctx.lineWidth = Math.max(1.4, 2 * S); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(sp.x, sp.y); ctx.lineTo(sp.x - sp.vx * 0.03, sp.y - sp.vy * 0.03); ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function start() { if (running || done || !visible || document.hidden) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
  function stop() { running = false; }
  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); else start(); });
  start();
})();


/* ================= 3) سنة حقوق النشر ================= */
(function () {
  var y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();
