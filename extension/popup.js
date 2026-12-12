const SAMPLE = {
  fullName: "Your Name",
  fatherName: "",
  motherName: "",
  email: "you@example.com",
  phone: "9999999999",
  regNo: "",
  college: "VIT Vellore",
  degree: "B.Tech",
  branch: "CSE",
  gradYear: "",
  cgpa: "",
  tenth: "",
  twelfth: "",
  dob: "",
  gender: "",
  city: "",
  github: "",
  linkedin: "",
  portfolio: "",
  resumeLink: "",
  skills: ""
};

const box = document.getElementById("profile");
const status = document.getElementById("status");

const DEFAULT_MODEL = "gemini-2.5-flash";
const keyInput = document.getElementById("apiKey");
const modelInput = document.getElementById("model");

chrome.storage.local.get(["profile", "apiKey", "model"], ({ profile, apiKey, model }) => {
  box.value = JSON.stringify({ ...SAMPLE, ...profile }, null, 2);
  keyInput.value = apiKey || "";
  modelInput.value = model || DEFAULT_MODEL;
});

async function save() {
  try {
    const profile = JSON.parse(box.value);
    await chrome.storage.local.set({ profile });
    status.textContent = "Saved.";
    return profile;
  } catch (e) {
    status.textContent = "Invalid JSON: " + e.message;
    return null;
  }
}

document.getElementById("save").onclick = save;

document.getElementById("fill").onclick = async () => {
  const profile = await save();
  if (!profile) return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: "FILL", profile });
    status.textContent = `Filled ${res.filled}. Check ${res.skipped} highlighted, then submit.`;
  } catch {
    status.textContent = "Open a Google Form (reload it once after installing).";
  }
};

document.getElementById("read").onclick = async () => {
  const file = document.getElementById("resume").files[0];
  const apiKey = keyInput.value.trim();
  const model = modelInput.value.trim() || DEFAULT_MODEL;
  if (!apiKey) return (status.textContent = "Paste your Gemini API key first.");
  if (!file) return (status.textContent = "Choose your resume PDF first.");
  if (file.size > 15 * 1024 * 1024) return (status.textContent = "PDF is too big (max 15 MB).");

  let existing;
  try { existing = JSON.parse(box.value); }
  catch (e) { return (status.textContent = "Fix the profile JSON first: " + e.message); }

  status.textContent = "Reading resume...";
  try {
    await chrome.storage.local.set({ apiKey, model });
    const text = await callAI({ apiKey, model, pdfBase64: await fileToBase64(file) });
    const { profile, added } = mergeProfile(existing, parseResponse(text));
    box.value = JSON.stringify(profile, null, 2);
    status.textContent = `Filled ${added} empty fields from your resume. Check them, then Save profile.`;
  } catch (e) {
    status.textContent = "Failed: " + e.message;
  }
};
