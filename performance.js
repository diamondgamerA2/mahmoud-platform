/* حسابات الأداء. بيعتمد على: supabase-client.js (sb) و catalog.js (GRADES) */
const PERF_WEIGHTS = { homework: 20, quiz: 30, comprehensive: 40, progress: 10 };
const ATTEMPT_RULE = { homework: "best", quiz: "first", comprehensive: "first" };

async function loadResults(studentId) {
  const { data, error } = await sb
    .from("quiz_results")
    .select("grade_id,month,lesson_index,type,score,total,created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  return error ? [] : data || [];
}

function lessonTitle(gradeId, month, idx) {
  const g = typeof GRADES !== "undefined" ? GRADES[gradeId] : null;
  const m = g && g.months.find((x) => String(x.id) === String(month));
  const l = m && m.lessons[idx];
  return l ? l.title : "درس " + (Number(idx) + 1);
}

function computePerformance(results, subscriptions) {
  const pctOf = (x) => (x.total > 0 ? (x.score / x.total) * 100 : 0);
  const groups = {};
  results.forEach((r) => {
    const key = [r.type, r.grade_id, r.month, r.lesson_index].join("|");
    (groups[key] = groups[key] || []).push(r);
  });

  const rows = { homework: [], quiz: [], comprehensive: [] };
  Object.values(groups).forEach((list) => {
    const type = list[0].type;
    if (!rows[type]) return;
    const first = list[0];
    const chosen = ATTEMPT_RULE[type] === "first"
      ? first
      : list.reduce((b, x) => (pctOf(x) > pctOf(b) ? x : b), first);
    const passingAttempt = type === "quiz" && list.find(quizAttemptPassed);
    rows[type].push({
      title: lessonTitle(first.grade_id, first.month, first.lesson_index),
      gradeId: first.grade_id, month: first.month,
      score: chosen.score, total: chosen.total,
      pct: Math.round(pctOf(chosen)),
      passingPct: passingAttempt ? Math.round(pctOf(passingAttempt)) : null,
      attempts: list.length, date: chosen.created_at
    });
  });

  const avg = (arr) => (arr.length ? Math.round(arr.reduce((s, x) => s + x.pct, 0) / arr.length) : null);
  const subs = subscriptions || [];
  const parts = {
    homework: avg(rows.homework),
    quiz: avg(rows.quiz),
       comprehensive: avg(rows.comprehensive),
    progress: subs.length ? Math.round(subs.reduce((s, x) => s + (Number(x.progress) || 0), 0) / subs.length) : null
  };

  let sum = 0, weights = 0;
  Object.keys(parts).forEach((k) => {
    if (parts[k] !== null) { sum += PERF_WEIGHTS[k] * parts[k]; weights += PERF_WEIGHTS[k]; }
  });
  return { parts, rows, overall: weights ? Math.round(sum / weights) : null };
}
function ringColor(pct) {
  if (pct === null) return "#8b7a9a";
  if (pct >= 85) return "#7fd6a0";
  if (pct >= 65) return "#e4c46f";
  return "#f08a84";
}
function makeRing(pct, size) {
  const ring = document.createElement("div");
  ring.className = "perf-ring";
  ring.style.setProperty("--p", pct === null ? 0 : pct);
  ring.style.setProperty("--ring-c", ringColor(pct));
  ring.style.setProperty("--size", (size || 150) + "px");
  const b = document.createElement("b");
  b.textContent = pct === null ? "—" : pct + "%";
  ring.append(b);
  return ring;
}


function levelText(pct) {
  if (pct === null) return "ابدأ حل الواجبات والكويزات عشان نحسب مستواك";
  if (pct >= 85) return "مستواك ممتاز، كمّل 🎉";
  if (pct >= 65) return "مستواك كويس، راجع الأخطاء 👍";
  return "محتاج مراجعة، حاول تحل الواجبات تاني 📚";
}

/* كارت صغير للوحة الطالب: بيحقن تنسيقه بنفسه */
function renderPerfMini(container, perf) {
  if (!document.getElementById("perfStyles")) {
    const s = document.createElement("style");
    s.id = "perfStyles";
    s.textContent =
      ".perf-ring{width:var(--size,150px);height:var(--size,150px);border-radius:50%;display:grid;place-items:center;" +
      "background:conic-gradient(var(--ring-c,#e4c46f) calc(var(--p)*1%),rgba(255,255,255,.14) 0)}" +
      ".perf-ring b{width:calc(var(--size,150px) - 34px);height:calc(var(--size,150px) - 34px);border-radius:50%;" +
      "background:#211331;display:grid;place-items:center;font-size:calc(var(--size,150px)/5);color:var(--ring-c,#f8d878)}" +
      ".perf-mini{display:flex;align-items:center;gap:20px;flex-wrap:wrap;margin-bottom:28px;padding:20px 22px;border-radius:20px;" +
      "text-decoration:none;color:#fffaf0;background:linear-gradient(145deg,#211633,#35204f);border:1px solid rgba(228,196,111,.4);" +
      "box-shadow:0 8px 24px rgba(33,19,49,.18);transition:transform .25s}" +
      ".perf-mini:hover{transform:translateY(-3px)}" +
      ".perf-mini h3{margin:0 0 4px;color:#f8d878}.perf-mini p{margin:0;color:#e5d9ee}" +
      ".perf-link{display:inline-block;margin-top:12px;padding:7px 16px;border-radius:999px;font-weight:800;" +
      "color:#f8d878;background:rgba(228,196,111,.16);border:1px solid rgba(228,196,111,.55);transition:.25s}" +
      ".perf-mini:hover .perf-link{background:#e4c46f;color:#211331}";
    document.head.append(s);
  }
  container.innerHTML = "";
  const a = document.createElement("a");
  a.className = "perf-mini";
  a.href = "results.html";
  const info = document.createElement("div");
  const h = document.createElement("h3"); h.textContent = "مستوى أدائك";
  const p = document.createElement("p"); p.textContent = levelText(perf.overall);
  const go = document.createElement("span"); go.className = "perf-link"; go.textContent = "شوف تفاصيل نتايجك ←";
  info.append(h, p, go);
  a.append(makeRing(perf.overall, 110), info);
  container.append(a);
}
