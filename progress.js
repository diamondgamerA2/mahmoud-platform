/* قفل وفتح المحاضرات حسب نتايج الطالب */
const MIN_PCT = 50;
let QAVAIL = null;

function quizAttemptPassed(attempt) {
  return attempt.total > 0 && attempt.score * 100 >= MIN_PCT * attempt.total;
}

async function loadProgress(results) {
  const P = { admin: false, best: {}, reached: {}, passedQuizzes: new Set() };
  const { data } = await sb.auth.getSession();
  const session = data.session;
  const [av, adm, res] = await Promise.all([
    sb.rpc("quiz_availability"),
    session ? sb.rpc("is_admin") : null,
    !session || results ? null : sb.from("quiz_results").select("grade_id,month,lesson_index,type,score,total")
      .eq("student_id", session.user.id)
  ]);
  QAVAIL = av.error ? null : new Set(av.data || []);
  P.admin = adm?.data === true;
  (results || res?.data || []).forEach((r) => {
    if (r.type === "comprehensive" || !(r.total > 0)) return;
    const k = [r.grade_id, r.month, r.lesson_index, r.type].join("|");
    const pct = Math.round((r.score / r.total) * 100);
    if (!(k in P.best) || pct > P.best[k]) P.best[k] = pct;
    if (r.type === "quiz" && quizAttemptPassed(r)) P.passedQuizzes.add(k);
    const mk = r.grade_id + "|" + r.month;
    if (!(mk in P.reached) || r.lesson_index > P.reached[mk]) P.reached[mk] = r.lesson_index;
  });
  return P;
}

function hasQuestions(g, m, i, type) {
  if (!QAVAIL) return true;
  return QAVAIL.has([g, String(m), i, type].join("|"));
}
function passed(P, g, m, i, type) {
  if (P.admin || !hasQuestions(g, m, i, type)) return true;
  const key = [g, String(m), i, type].join("|");
  if (type === "quiz") return P.passedQuizzes.has(key);
  const v = P.best[key];
  return v !== undefined && v >= MIN_PCT;
}

function canQuiz(P, g, m, i) {
  return P.admin || passed(P, g, m, i, "homework") ||
    P.best[[g, String(m), i, "quiz"].join("|")] !== undefined;
}

function canLesson(P, g, m, i) {
  if (P.admin || i === 0) return true;
  const reached = P.reached[g + "|" + m];
  if (reached !== undefined && i <= reached) return true;
  return isIntroAt(g, m, i - 1) || passed(P, g, m, i - 1, "quiz");
}

/* ===== خانات المحاضرة: شرح / PDF / واجب / حل الواجب / كويز / حل الكويز ===== */

/* المقدمة (عنوانها بيبدأ بكلمة "مقدمة"): شرح + PDF بس، من غير واجب ولا كويز */
function isIntroLesson(lesson) {
  return !!lesson && /^\s*مقدمة/.test(lesson.title || "");
}

function isIntroAt(g, m, i) {
  try {
    const month = GRADES[g].months.find((x) => String(x.id) === String(m));
    return isIntroLesson(month && month.lessons[i]);
  } catch (e) { return false; }
}

/* بترجّع قايمة الخانات لمحاضرة واحدة، وكل خانة: مقفولة ولا لأ وليه، واتحلت ولا لأ */
function lectureItems(P, g, m, i, lesson) {
  const best = (type) => P.best[[g, String(m), i, type].join("|")];
  const lectureOpen = canLesson(P, g, m, i);

  const list = [
    { key: "explain", label: "الشرح", type: "video" },
    { key: "pdf", label: "ملف الشرح PDF", type: "pdf" }
  ];
  if (!isIntroLesson(lesson)) {
    list.push(
      { key: "hw", label: "الواجب", type: "homework", pct: best("homework") },
      { key: "hw_sol", label: "حل الواجب", type: "video",
        need: !passed(P, g, m, i, "homework"), why: "بعد حل الواجب" },
      { key: "quiz", label: "الكويز", type: "quiz", pct: best("quiz"),
        need: !canQuiz(P, g, m, i), why: "بعد حل الواجب" },
      { key: "quiz_sol", label: "حل الكويز", type: "video",
        need: !passed(P, g, m, i, "quiz"), why: "بعد حل الكويز" }
    );
  }
  return list.map((it) => {
    it.locked = !lectureOpen || !!it.need;
    it.reason = !lectureOpen ? "مقفول" : (it.why || "");
    it.done = it.pct !== undefined;
    return it;
  });
}
