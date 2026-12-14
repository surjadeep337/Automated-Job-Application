// Order matters: specific rules come before general ones.
const RULES = [
  ["fatherName", /father.*name|name.*father/],
  ["motherName", /mother.*name|name.*mother/],
  ["resumeLink", /\b(resume|cv)\b/],
  ["github", /github/],
  ["linkedin", /linked ?in/],
  ["portfolio", /portfolio|personal website/],
  ["email", /e-?mail/],
  ["phone", /phone|mobile|contact (no|number)|whats ?app/],
  ["regNo", /reg(istration)?\.? ?(no|number)|roll ?(no|number)/],
  ["tenth", /\b(10th|x std|class (10|x)|sslc)\b/],
  ["twelfth", /\b(12th|xii|class (12|xii)|hsc)\b/],
  ["cgpa", /\bc?gpa\b/],
  ["gradYear", /(graduation|passing|pass ?out) year|year of (graduation|passing)|batch/],
  ["dob", /date of birth|\bdob\b/],
  ["gender", /\bgender\b/],
  ["college", /college|university|institut/],
  ["degree", /\bdegree\b|\bprogram(me)?\b|\bcourse\b/],
  ["branch", /branch|speciali[sz]ation|department|stream/],
  ["skills", /\bskills\b/],
  ["city", /\bcity\b|current location/],
  ["fullName", /^(your |full |candidate('s)? |student('s)? |applicant('s)? )?name\b/]
];

// Never filled by anything: questions about someone else or a different value.
const NEVER = /guardian|parent|referee|reference|emergency|alternate|backlog/;

// Never filled and never sent to the AI: the user must answer these personally.
const SENSITIVE = /caste|religio|disab|handicap|ethnic|\brace\b|salary|\bctc\b|compensation|income|visa|sponsor|work (authori[sz]ation|permit)|criminal|convict|arrest|police|aadhaar|aadhar|passport|bank|ifsc|medical|health|pregnan|marital|political/;

const COLORS = { rule: "#1a7f37", ai: "#0969da", todo: "#d29922" };

function classify(title) {
  const t = title.toLowerCase().replace(/\*/g, "").replace(/\s+/g, " ").trim();
  if (NEVER.test(t) || SENSITIVE.test(t)) return { kind: "blocked" };
  const rule = RULES.find(([, re]) => re.test(t));
  return rule ? { kind: "rule", key: rule[0] } : { kind: "unknown" };
}

const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TEXT_INPUTS =
  "input[type=text], input[type=email], input[type=url], input[type=number], input[type=tel]";

function setValue(el, value) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true }));
}

// What kind of question is this, and what can the AI choose from?
function describe(item) {
  if (item.querySelector("textarea")) return { type: "paragraph", options: [] };
  if (item.querySelector(TEXT_INPUTS)) return { type: "text", options: [] };
  const radios = [...item.querySelectorAll("[role=radio]")];
  if (radios.length) {
    const options = radios.map(r => r.dataset.value || r.getAttribute("aria-label") || "").filter(Boolean);
    return options.length ? { type: "choice", options } : null;
  }
  const list = item.querySelector("[role=listbox]");
  if (list) {
    const options = [...list.querySelectorAll("[role=option]")].map(o => o.dataset.value || "").filter(Boolean);
    return options.length ? { type: "dropdown", options } : null;
  }
  return null; // checkboxes, grids, uploads, dates: do these by hand
}

function isEmpty(item) {
  const field = item.querySelector(`textarea, ${TEXT_INPUTS}`);
  return !field || !field.value;
}

async function fillQuestion(item, value) {
  const field = item.querySelector(`textarea, ${TEXT_INPUTS}, input[type=date]`);
  if (field) {
    if (field.value) return true; // keep what the user typed
    setValue(field, value);
    return field.value !== "";
  }

  const radios = [...item.querySelectorAll("[role=radio]")];
  if (radios.length) {
    const hit = radios.find(r => norm(r.dataset.value || r.getAttribute("aria-label")) === norm(value));
    if (hit && hit.getAttribute("aria-checked") !== "true") hit.click();
    return Boolean(hit);
  }

  const list = item.querySelector("[role=listbox]");
  if (list) {
    list.click();
    await sleep(300);
    const hit = [...list.querySelectorAll("[role=option]")]
      .find(o => norm(o.dataset.value) === norm(value));
    (hit || document.body).click();
    await sleep(300);
    return Boolean(hit);
  }

  return false;
}

function mark(item, color, note) {
  item.style.outline = `2px solid ${color}`;
  if (note) item.title = note;
}

// Questions the rules did not recognise, waiting for the AI: id -> {item, type, options}
let pending = new Map();

async function fillForm(profile) {
  let filled = 0, skipped = 0;
  const unresolved = [];
  pending = new Map();
  let id = 0;

  for (const item of document.querySelectorAll("div[role=listitem]")) {
    const heading = item.querySelector("[role=heading]");
    if (!heading) continue;
    const title = heading.textContent.replace(/\s*\*\s*$/, "").trim();
    const cls = classify(title);

    if (cls.kind === "rule") {
      const value = String(profile[cls.key] ?? "").trim();
      const ok = value ? await fillQuestion(item, value) : false;
      mark(item, ok ? COLORS.rule : COLORS.todo);
      ok ? filled++ : skipped++;
      continue;
    }

    mark(item, COLORS.todo);
    skipped++;
    if (cls.kind === "unknown" && isEmpty(item)) {
      const d = describe(item);
      if (d) {
        id++;
        pending.set(id, { item, ...d });
        unresolved.push({ id, title, type: d.type, options: d.options });
      }
    }
  }
  return { filled, skipped, unresolved };
}

async function applyAnswers(answers) {
  let applied = 0;
  for (const a of answers || []) {
    const p = pending.get(a.id);
    if (!p || typeof a.value !== "string" || !a.value) continue;
    let value = a.value;
    if (p.type === "choice" || p.type === "dropdown") {
      const hit = p.options.find(o => norm(o) === norm(value));
      if (!hit) continue;
      value = hit;
    }
    if (await fillQuestion(p.item, value)) {
      mark(p.item, COLORS.ai, "Filled by AI. Please check this answer.");
      applied++;
    }
  }
  return { applied };
}

if (globalThis.chrome?.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type === "FILL") { fillForm(msg.profile).then(reply); return true; }
    if (msg.type === "APPLY") { applyAnswers(msg.answers).then(reply); return true; }
  });
}
