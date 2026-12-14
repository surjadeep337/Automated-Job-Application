const KEYS = [
  "fullName", "fatherName", "motherName", "email", "phone", "regNo", "college",
  "degree", "branch", "gradYear", "cgpa", "tenth", "twelfth", "dob", "gender",
  "city", "github", "linkedin", "portfolio", "resumeLink", "skills"
];
const BLANK = Object.fromEntries(KEYS.map(k => [k, ""]));
const DEFAULT_API = "http://localhost:3000";

const $ = id => document.getElementById(id);
const box = $("profile");
const status = $("status");
const say = msg => { status.textContent = msg; };

let state = { apiUrl: DEFAULT_API, token: "", email: "" };

async function setState(patch) {
  state = { ...state, ...patch };
  await chrome.storage.local.set(patch);
  render();
}

function render() {
  const logged = Boolean(state.token);
  $("authBox").hidden = logged;
  $("userBox").hidden = !logged;
  $("who").textContent = state.email;
  $("apiUrl").value = state.apiUrl;
}

function readBox() {
  try {
    return JSON.parse(box.value);
  } catch (e) {
    say("Invalid profile JSON: " + e.message);
    return null;
  }
}

function writeBox(profile) {
  box.value = JSON.stringify(profile, null, 2);
}

async function api(path, { method = "GET", body } = {}) {
  const base = state.apiUrl.trim().replace(/\/+$/, "");
  let res;
  try {
    res = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(state.token ? { Authorization: "Bearer " + state.token } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new Error(`Cannot reach the backend at ${base}. Is it running?`);
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && state.token) {
    await setState({ token: "", email: "" });
    throw new Error("Session expired. Log in again.");
  }
  if (!res.ok) {
    const m = data.message;
    throw new Error(Array.isArray(m) ? m.join(", ") : m || `Request failed (${res.status})`);
  }
  return data;
}

async function saveLocal() {
  const profile = readBox();
  if (profile) await chrome.storage.local.set({ profile });
  return profile;
}

async function authenticate(kind) {
  const email = $("email").value.trim();
  const password = $("password").value;
  if (!email || !password) return say("Enter your email and password.");
  await setState({ apiUrl: $("apiUrl").value.trim() || DEFAULT_API });
  say(kind === "register" ? "Creating account..." : "Logging in...");
  try {
    const { accessToken } = await api(`/auth/${kind}`, { method: "POST", body: { email, password } });
    await setState({ token: accessToken, email: email.toLowerCase() });
    $("password").value = "";
    await loadFromServer(true);
  } catch (e) {
    say(e.message);
  }
}

async function loadFromServer(afterLogin = false) {
  if (!state.token) return say("Log in first.");
  try {
    const server = await api("/profile");
    const filled = Object.fromEntries(Object.entries(server).filter(([, v]) => v));
    const current = readBox() || BLANK;
    writeBox({ ...current, ...filled });
    await saveLocal();
    say(
      Object.keys(filled).length
        ? `Loaded ${Object.keys(filled).length} fields from the server.`
        : afterLogin
          ? "Logged in. Your server profile is empty; click Save profile to upload this one."
          : "Your server profile is empty."
    );
  } catch (e) {
    say(e.message);
  }
}

async function saveProfile() {
  const profile = await saveLocal();
  if (!profile) return null;
  if (!state.token) {
    say("Saved on this browser only. Log in to also save it on the server.");
    return profile;
  }
  try {
    await api("/profile", { method: "PUT", body: profile });
    say("Saved on this browser and on the server.");
  } catch (e) {
    say("Saved locally, but not on the server: " + e.message);
  }
  return profile;
}

async function readResume() {
  const file = $("resume").files[0];
  if (!state.token) return say("Log in first. Resume reading runs on your backend.");
  if (!file) return say("Choose your resume PDF first.");
  if (file.size > 10 * 1024 * 1024) return say("PDF is too big (max 10 MB).");
  const existing = readBox();
  if (!existing) return;

  say("Reading resume...");
  try {
    const parsed = await api("/resume/parse", {
      method: "POST",
      body: { pdfBase64: await fileToBase64(file) }
    });
    const { profile, added } = mergeProfile(existing, parsed);
    writeBox(profile);
    say(`Filled ${added} empty fields from your resume. Check them, then Save profile.`);
  } catch (e) {
    say("Failed: " + e.message);
  }
}

async function fillForm() {
  const profile = await saveLocal();
  if (!profile) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let res;
  try {
    res = await chrome.tabs.sendMessage(tab.id, { type: "FILL", profile });
  } catch {
    return say("Open a Google Form (reload it once after installing).");
  }

  let ai = 0;
  let note = "";
  const useAi = $("useAi").checked;
  await chrome.storage.local.set({ useAi });
  if (res.unresolved.length && useAi) {
    if (!state.token) {
      note = " Log in to let AI help with the other questions.";
    } else {
      say(`Asking AI about ${res.unresolved.length} other questions...`);
      try {
        const { answers } = await api("/fields/answer", {
          method: "POST",
          body: { profile, questions: res.unresolved }
        });
        ai = (await chrome.tabs.sendMessage(tab.id, { type: "APPLY", answers })).applied;
      } catch (e) {
        note = " AI step failed: " + e.message;
      }
    }
  }
  const left = res.skipped - ai;
  say(`Rules filled ${res.filled}, AI filled ${ai} (blue: check them). ${left} left for you (yellow).${note}`);
}

$("login").onclick = () => authenticate("login");
$("register").onclick = () => authenticate("register");
$("logout").onclick = async () => { await setState({ token: "", email: "" }); say("Logged out."); };
$("save").onclick = saveProfile;
$("load").onclick = () => loadFromServer(false);
$("read").onclick = readResume;
$("fill").onclick = fillForm;

chrome.storage.local.get(["profile", "apiUrl", "token", "email", "useAi"], stored => {
  $("useAi").checked = stored.useAi !== false;
  state = {
    apiUrl: stored.apiUrl || DEFAULT_API,
    token: stored.token || "",
    email: stored.email || ""
  };
  writeBox({ ...BLANK, ...stored.profile });
  render();
});
