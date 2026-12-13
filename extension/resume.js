// Small helpers for resume reading. The AI call itself now happens on the backend.

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });
}

// Keep anything you already typed; only fill empty fields from the resume.
function mergeProfile(existing, parsed) {
  const out = { ...existing };
  let added = 0;
  for (const [k, v] of Object.entries(parsed)) {
    if (v && !String(out[k] ?? "").trim()) { out[k] = v; added++; }
  }
  return { profile: out, added };
}

if (typeof module !== "undefined") module.exports = { mergeProfile };
