/* تبويبات الصفوف وكروت الكورسات من الكتالوج. */
(function () {
  "use strict";
  var tabs = document.getElementById("pickTabs"), box = document.getElementById("pickCards");
  if (!tabs || !box) return;
  var ready = typeof CATALOG_READY !== "undefined" ? CATALOG_READY : Promise.resolve(false);

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function digits(v) { return String(v == null ? "" : v).replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }); }
  function isFree(p) { var s = digits(p); return /مجان|free/i.test(s) || (/\d/.test(s) && parseInt(s.replace(/\D/g, ""), 10) === 0); }

  function card(gid, g, m, i) {
    var a = el("a", "cc");
    a.href = "course.html?id=" + encodeURIComponent(gid) + "&month=" + encodeURIComponent(m.id);
    a.style.setProperty("--i", i);
    a.appendChild(createCatalogCover(gid, m));

    var body = el("div", "cc-body");
    if (g.title) body.appendChild(el("div", "cc-meta", g.title));
    var foot = el("div", "cc-foot");
    if (m.price) foot.appendChild(el("span", "cc-price", isFree(m.price) ? "مجانًا" : m.price));
    foot.appendChild(el("span", "cc-action", "تفاصيل الكورس ←"));
    body.appendChild(foot);
    a.appendChild(body);
    return a;
  }

  function init() {
    var G = typeof GRADES !== "undefined" ? GRADES : {};
    var ids = Object.keys(G).filter(function (k) { return G[k] && G[k].months && G[k].months.length; });
    box.className = "cc-grid"; box.textContent = ""; box.setAttribute("role", "tabpanel");
    if (!ids.length) { tabs.hidden = true; box.appendChild(el("p", "cc-empty", "الكورسات هتظهر هنا قريبًا.")); return; }

    var want = "";
    try { want = new URLSearchParams(location.search).get("grade") || sessionStorage.getItem("pick-grade") || ""; } catch (e) {}
    var cur = ids.indexOf(want) >= 0 ? want : ids[0];
    var btns = {};

    function show(id, focus) {
      cur = id;
      try { sessionStorage.setItem("pick-grade", id); } catch (e) {}
      ids.forEach(function (k) { var on = k === id; btns[k].setAttribute("aria-selected", on ? "true" : "false"); btns[k].tabIndex = on ? 0 : -1; });
      if (focus) btns[id].focus();
      box.setAttribute("aria-labelledby", "pick-tab-" + id);
      box.textContent = "";
      var g = G[id];
      g.months.forEach(function (m, i) { box.appendChild(card(id, g, m, i)); });
    }

    ids.forEach(function (id) {
      var b = el("button", "pick-tab", G[id].grade);
      b.type = "button"; b.id = "pick-tab-" + id; b.setAttribute("role", "tab"); b.setAttribute("aria-controls", "pickCards");
      b.addEventListener("click", function () { show(id); });
      b.addEventListener("keydown", function (e) {
        var i = ids.indexOf(id), step = 0;
        if (e.key === "ArrowLeft") step = 1; else if (e.key === "ArrowRight") step = -1;   /* الصفحة RTL */
        if (!step) return;
        e.preventDefault(); show(ids[(i + step + ids.length) % ids.length], true);
      });
      btns[id] = b; tabs.appendChild(b);
    });
    show(cur);
  }

  function showError() {
    tabs.hidden = true;
    box.textContent = "";
    box.appendChild(el("p", "cc-empty", "مقدرناش نحمّل الكورسات. حدّث الصفحة وجرّب تاني."));
  }

  ready.then(function (loaded) { if (loaded) init(); else showError(); }, showError);
})();
