// All AI-provider code lives here. To switch providers, change callAI() only.

const PROFILE_KEYS = {
  fullName: "Full name",
  email: "Email address",
  phone: "Phone number (digits only)",
  regNo: "University registration number, if present",
  college: "College / university name",
  degree: "Degree, e.g. B.Tech",
  branch: "Branch / specialization",
  gradYear: "Expected graduation year (4 digits)",
  cgpa: "Current CGPA",
  tenth: "10th percentage, with % sign",
  twelfth: "12th percentage, with % sign",
  dob: "Date of birth",
  gender: "Gender, only if written in the resume",
  city: "City",
  github: "GitHub username or URL",
  linkedin: "LinkedIn URL",
  portfolio: "Portfolio / website URL",
  skills: "Technical skills as one comma-separated string"
};

function buildPrompt() {
  const lines = Object.entries(PROFILE_KEYS).map(([k, d]) => `- ${k}: ${d}`).join("\n");
  return (
    "Extract details from this resume into one JSON object with exactly these keys:\n" +
    lines +
    "\n\nRules: use only what is written in the resume. If a value is not present, " +
    'use "" (empty string). Never guess or invent. All values must be strings. ' +
    "Return only the JSON object."
  );
}

// Gemini REST call. The PDF is sent as base64 so no PDF library is needed.
async function callAI({ apiKey, model, pdfBase64 }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: buildPrompt() },
          { inline_data: { mime_type: "application/pdf", data: pdfBase64 } }
        ]
      }],
      generationConfig: { responseMimeType: "application/json", temperature: 0 }
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `Request failed (${res.status})`);
  }
  const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
  if (!text) throw new Error("The AI returned nothing. Try again.");
  return text;
}

function parseResponse(text) {
  const clean = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const obj = JSON.parse(clean);
  const out = {};
  for (const k of Object.keys(PROFILE_KEYS)) {
    const v = obj?.[k];
    out[k] = typeof v === "string" ? v.trim() : "";
  }
  return out;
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

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });
}

if (typeof module !== "undefined") module.exports = { buildPrompt, parseResponse, mergeProfile, PROFILE_KEYS };
