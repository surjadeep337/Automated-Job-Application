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

// Questions about someone else, or a different value than the one stored.
const NEVER = /guardian|parent|referee|reference|emergency|alternate|backlog/;

function keyFor(title) {
  const t = title.toLowerCase().replace(/\*/g, "").replace(/\s+/g, " ").trim();
  if (NEVER.test(t)) return null;
  const rule = RULES.find(([, re]) => re.test(t));
  return rule ? rule[0] : null;
}

const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const sleep = ms => new Promise(r => setTimeout(r, ms));

function setValue(el, value) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true }));
}

async function fillQuestion(item, value) {
  const field = item.querySelector(
    "textarea, input[type=text], input[type=email], input[type=url], input[type=number], input[type=tel], input[type=date]"
  );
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

  return false; // file uploads, checkboxes, grids: do these by hand
}

async function fillForm(profile) {
  let filled = 0, skipped = 0;
  for (const item of document.querySelectorAll("div[role=listitem]")) {
    const heading = item.querySelector("[role=heading]");
    if (!heading) continue;
    const key = keyFor(heading.textContent);
    const value = key && String(profile[key] ?? "").trim();
    const ok = value ? await fillQuestion(item, value) : false;
    item.style.outline = ok ? "2px solid #1a7f37" : "2px solid #d29922";
    ok ? filled++ : skipped++;
  }
  return { filled, skipped };
}

if (globalThis.chrome?.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg.type !== "FILL") return;
    fillForm(msg.profile).then(reply);
    return true;
  });
}
