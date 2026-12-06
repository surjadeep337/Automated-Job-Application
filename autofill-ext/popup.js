const SAMPLE = {
  fullName: "Your Name",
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

chrome.storage.local.get("profile", ({ profile }) => {
  box.value = JSON.stringify({ ...SAMPLE, ...profile }, null, 2);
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
