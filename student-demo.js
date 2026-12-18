/* بيانات الطالب الحقيقية من Supabase.
   أي صفحة بتستخدمه لازم تحمّل قبله: supabase-js ثم supabase-client.js
   loadStudent()                      : لازم يكون مسجّل دخول (وإلا يتحوّل على login.html)
   loadStudent({ required: false })   : من غير تحويل، بيرجّع null لو مش مسجّل */
const DEMO_MODE = false;

let CURRENT_STUDENT = null;

async function loadStudent(opts) {
  if (typeof CATALOG_READY !== "undefined")await CATALOG_READY;
  const required = !opts || opts.required !== false;
  let session;
  if (required) {
    session = await requireLogin();
  } else {
    const { data } = await sb.auth.getSession();
    session = data.session;
  }
  if (!session) return null;
  const uid = session.user.id;

    const [prof, subs, res, lv] = await Promise.all([
    sb.from("students").select("name,phone,parent_phone,grade").eq("id", uid).maybeSingle(),
    sb.from("subscriptions").select("grade_id,month,status").eq("student_id", uid).in("status", ["active", "pending", "rejected"]),
    sb.from("quiz_results").select("grade_id,month,lesson_index,type").eq("student_id", uid),
    /* آخر محاضرة اتفرج عليها — لكرت «كمّل من حيث وقفت» */
    sb.from("video_views").select("grade_id,month,lesson_index,last_view_at")
      .eq("student_id", uid).not("last_view_at", "is", null)
      .order("last_view_at", { ascending: false }).limit(1)
  ]);
  if (prof.error || !prof.data || subs.error) return null;

  /* أعمدة الإيصال (receipt_ref / created_at) وسبب الرفض (rejection_reason) بتتضاف بترحيل في السيرفر.
     لو الترحيل ماتنفذش لسه، الاستعلام التاني بيرجع خطأ وبنكمل من غيره،
     عشان صفحات الطالب ماتقعش قبل ما الـ SQL يتشغّل. */
  const extra = {};
  const waiting = (subs.data || []).filter((s) => s.status === "pending" || s.status === "rejected");
  if (waiting.length) {
    const { data: ex } = await sb.from("subscriptions")
      .select("grade_id,month,receipt_ref,created_at,rejection_reason").eq("student_id", uid)
      .in("status", ["pending", "rejected"]);
    (ex || []).forEach((r) => { extra[r.grade_id + "|" + r.month] = r; });
  }

  // التقدم = نسبة الدروس اللي الطالب حلّ فيها واجب أو كويز (مرة على الأقل)
   const done = new Set((res.data || []).filter((r) => r.type !== "comprehensive").map((r) => r.grade_id + "|" + r.month + "|" + r.lesson_index));
  function progressOf(gradeId, monthId) {
    const g = typeof GRADES !== "undefined" ? GRADES[gradeId] : null;
    const m = g && g.months.find((x) => String(x.id) === String(monthId));
    if (!m || !m.lessons.length) return 0;
    let n = 0;
    for (let i = 0; i < m.lessons.length; i++) {
      if (done.has(gradeId + "|" + monthId + "|" + i)) n++;
    }
    return Math.round((n / m.lessons.length) * 100);
  }

  const rows = subs.data || [];
  CURRENT_STUDENT = {
    id: uid,
    name: prof.data.name,
    phone: prof.data.phone,
    parentPhone: prof.data.parent_phone,
    grade: prof.data.grade,
    subscriptions: rows.filter((s) => s.status === "active").map((s) => ({
      id: s.grade_id,
      month: s.month,
      progress: progressOf(s.grade_id, String(s.month))
    })),
    /* طلبات لسه مستنية مراجعة الأدمن — مش اشتراكات، بس الطالب لازم يشوف إنه بعت */
    pending: rows.filter((s) => s.status === "pending").map((s) => {
      const ex = extra[s.grade_id + "|" + s.month] || {};
      return {
        id: s.grade_id,
        month: s.month,
        ref: ex.receipt_ref || "",
        at: ex.created_at || null
      };
    }),
    /* طلبات اترفضت — بنعرض سبب الرفض بدل ما الطالب يفتكر إنه مابعتش */
    rejected: rows.filter((s) => s.status === "rejected").map((s) => {
      const ex = extra[s.grade_id + "|" + s.month] || {};
      return {
        id: s.grade_id,
        month: s.month,
        at: ex.created_at || null,
        reason: ex.rejection_reason || ""
      };
    }),
    /* آخر محاضرة اتفرج عليها (لكرت كمّل من حيث وقفت) */
    lastView: (lv && !lv.error && lv.data && lv.data.length) ? {
      id: lv.data[0].grade_id,
      month: lv.data[0].month,
      lesson: lv.data[0].lesson_index,
      at: lv.data[0].last_view_at
    } : null
  };
  return CURRENT_STUDENT;
}

function isSubscribed(courseId, monthId) {
  return !!CURRENT_STUDENT && CURRENT_STUDENT.subscriptions.some(
    (s) => s.id === courseId && String(s.month) === String(monthId)
  );
}

/* طلب الاشتراك المنتظر لشهر معيّن، أو null لو مفيش طلب */
function pendingRequest(courseId, monthId) {
  if (!CURRENT_STUDENT || !CURRENT_STUDENT.pending) return null;
  return CURRENT_STUDENT.pending.find(
    (s) => s.id === courseId && String(s.month) === String(monthId)
  ) || null;
}
