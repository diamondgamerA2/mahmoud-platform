const SUPABASE_URL = "https://wyanlcworvisvzkuqppk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable__cT6KXlExfRD-u9MSY9c6g_1roKQz6_";
const AUTH_DOMAIN = "students.mahmoud-taha.com"; // اختار شكل واحد وماتغيّرهوش بعد كده

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const phoneToEmail = (phone) => phone + "@" + AUTH_DOMAIN;

// The database/Auth Hook enforces the session restriction. This client only
// checks the server's decision and handles navigation / player cleanup.
let platformHadSession = false;
let platformCheckInFlight = null;
let platformRedirecting = false;
const SESSION_POLL_MS = 30000;
const lostAuthCodes = new Set(["session_not_found", "refresh_token_not_found", "refresh_token_already_used"]);

async function checkPlatformSession() {
  try {
    const { data, error } = await sb.auth.getSession();
    if (error) return { state: lostAuthCodes.has(error.code) ? "missing" : "unavailable" };
    const session = data?.session;
    if (!session) return { state: "missing" };
    platformHadSession = true;
    const response = await sb.rpc("check_platform_api_session");
    if (!response.error || response.status === 401 || response.error?.code === "PT401") {
      // A stale request must not authorize or sign out a newly signed-in session.
      const current = await sb.auth.getSession();
      if (current.error) return { state: "unavailable" };
      if (current.data?.session?.access_token !== session.access_token) {
        return { state: "retry" };
      }
      return { state: response.error ? "revoked" : "active", session };
    }
    // A timeout, network problem, or unrelated 403 is not proof of replacement.
    return { state: "unavailable" };
  } catch (_) {
    return { state: "unavailable" };
  }
}

async function redirectForEndedSession(result) {
  if (platformRedirecting) return;
  // Recheck after any pending asynchronous work, including missing-session
  // results: another tab could have signed in meanwhile.
  const current = await sb.auth.getSession();
  if (platformRedirecting) return;
  if (result.state === "revoked") {
    if (current.error || current.data?.session?.access_token !== result.session.access_token) return;
  } else if (current.data?.session || (current.error && !lostAuthCodes.has(current.error.code))) {
    return;
  }
  platformRedirecting = true;
  window.dispatchEvent(new Event("platform:session-ended"));
  try {
    if (result.state === "revoked") await sb.auth.signOut({ scope: "local" });
  } catch (_) {
    // The server blocks the old session even if local logout fails.
  } finally {
    location.replace(result.state === "revoked" ? "login.html?kicked=1" : "login.html");
  }
}

async function validatePageSession({ required = false } = {}) {
  let result = await checkPlatformSession();
  if (result.state === "retry") result = await checkPlatformSession();
  if (result.state === "active") return result.session;
  if (result.state === "revoked" || (result.state === "missing" && (required || platformHadSession))) {
    await redirectForEndedSession(result);
  } else if (required) {
    // Fail closed for a protected page without pretending the user was kicked.
    alert("تعذر التحقق من جلسة حسابك. تأكد من الاتصال وحدّث الصفحة.");
    throw new Error("Platform session verification unavailable");
  }
  return null;
}

async function requireLogin() {
  return validatePageSession({ required: true });
}

// Only explicit positive denial causes a kick. Polling is a UI convenience,
// not the security boundary. Deduplicate focus/interval/visibility events.
function pollPlatformSession() {
  if (platformRedirecting || platformCheckInFlight) return platformCheckInFlight;
  platformCheckInFlight = validatePageSession().finally(() => { platformCheckInFlight = null; });
  return platformCheckInFlight;
}

if (!/\/(?:login|reset-password)(?:\.html)?\/?$/.test(location.pathname)) {
  setInterval(pollPlatformSession, SESSION_POLL_MS);
  window.addEventListener("focus", pollPlatformSession);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") pollPlatformSession();
  });
  sb.auth.onAuthStateChange((_event, session) => {
    if (session) platformHadSession = true;
    // Do not call async Supabase methods inside the Auth callback itself.
    setTimeout(pollPlatformSession, 0);
  });
}
