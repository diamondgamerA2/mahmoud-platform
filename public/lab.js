/* lab.js: بيثبّت القسم وبينوّر عنصر بعد عنصر وإنت بتنزل */
(function () {
  var sec = document.getElementById("story");
  if (!sec || !sec.classList.contains("lab")) return;
  var sticky = sec.querySelector(".lab-sticky");
  var svg = document.getElementById("labLines");
  var items = Array.prototype.slice.call(sec.querySelectorAll(".lab-item"));
  var nodes = items.map(function (it) { return document.getElementById(it.getAttribute("data-node")); });
  var NS = "http://www.w3.org/2000/svg";
  var paths = items.map(function () {
    var p = document.createElementNS(NS, "path");
    p.setAttribute("class", "lab-path");
    svg.appendChild(p);
    return p;
  });
  var narrow = window.matchMedia("(max-width: 900px)");
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  var active = -1, ticking = false;

  function isStatic() { return narrow.matches || calm.matches; }

  function draw(i) {
    paths.forEach(function (p) { p.classList.remove("on"); });
    if (i < 0 || !nodes[i]) return;
    var s = sticky.getBoundingClientRect(), a = items[i].getBoundingClientRect(), b = nodes[i].getBoundingClientRect();
    var x1 = a.left - s.left, y1 = a.top - s.top + a.height / 2;
    var x2 = b.left - s.left + b.width / 2, y2 = b.top - s.top + b.height / 2;
    var p = paths[i];
    p.setAttribute("d", "M" + x1 + " " + y1 + " C" + (x1 - 90) + " " + y1 + " " + (x2 + 90) + " " + y2 + " " + x2 + " " + y2);
    var len = p.getTotalLength();
    p.style.transition = "none";
    p.style.strokeDasharray = len;
    p.style.strokeDashoffset = len;
    p.getBoundingClientRect();
    p.style.transition = "";
    p.classList.add("on");
  }

  function setActive(i) {
    if (i === active) return;
    active = i;
    items.forEach(function (it, k) {
      it.classList.toggle("is-on", k === i);
      if (nodes[k]) nodes[k].classList.toggle("is-on", k === i);
    });
    draw(i);
  }

  function update() {
    ticking = false;
    var st = isStatic();
    sec.classList.toggle("is-static", st);
    if (st) {
      items.forEach(function (it) { it.classList.add("is-on"); });
      nodes.forEach(function (n) { if (n) n.classList.add("is-on"); });
      active = -1;
      return;
    }
    var r = sec.getBoundingClientRect();
    var max = r.height - sticky.offsetHeight;
    var p = max > 0 ? Math.min(1, Math.max(0, -r.top / max)) : 0;
    setActive(Math.min(items.length - 1, Math.floor(p * items.length)));
  }

  function request() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", function () { var cur = active; active = -1; setActive(cur < 0 ? 0 : cur); request(); });
  narrow.addEventListener && narrow.addEventListener("change", request);
  update();
})();