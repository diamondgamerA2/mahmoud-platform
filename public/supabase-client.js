const SUPABASE_URL = "https://wyanlcworvisvzkuqppk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable__cT6KXlExfRD-u9MSY9c6g_1roKQz6_";
const AUTH_DOMAIN = "students.mahmoud-taha.com"; // اختار شكل واحد وماتغيّرهوش بعد كده

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const phoneToEmail = (phone) => phone + "@" + AUTH_DOMAIN;

async function requireLogin() {
  const { data } = await sb.auth.getSession();
  if (!data.session) { location.replace("login.html"); return null; }
  return data.session;
}

/* ===== جهاز واحد بس لكل حساب =====
   1) كل تسجيل دخول ناجح بيلغي أي جلسات تانية لنفس الحساب (على الأجهزة التانية).
      الأدمن مستثنى: مسموح له يسيب جلساته شغالة على أكتر من جهاز في نفس الوقت.
   2) كل دقيقة، الصفحة بتتأكد إن جلستها لسه صالحة، ولو اتلغت بتطرد الطالب لصفحة الدخول. */

/* الأدمن = صف في جدول admins، وبنعرفها من نفس دالة السيرفر is_admin() */
async function isAdminUser() {
  try {
    const { data, error } = await sb.rpc("is_admin");
    return !error && data === true;
  } catch (_) {
    return false; // لو التحقق فشل، بنعامل الحساب كطالب عادي (السلوك القديم)
  }
}

const _signInWithPassword = sb.auth.signInWithPassword.bind(sb.auth);
sb.auth.signInWithPassword = async (credentials) => {
  const result = await _signInWithPassword(credentials);
  if (!result.error && !(await isAdminUser())) await sb.auth.signOut({ scope: "others" });
  return result;
};

if (!/\/(?:login|reset-password)(?:\.html)?\/?$/.test(location.pathname)) {
  setInterval(async () => {
    const { data } = await sb.auth.getSession();
    if (!data.session) return;
    const { error } = await sb.auth.getUser();
    if (error && (error.status === 401 || error.status === 403)) {
      await sb.auth.signOut({ scope: "local" });
      location.replace("login.html?kicked=1");
    }
  }, 60000);
}
