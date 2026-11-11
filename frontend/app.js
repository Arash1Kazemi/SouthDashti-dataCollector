"use strict";

const $ = (id) => document.getElementById(id);
const fa = (n) => Number(n).toLocaleString("fa-IR");
const KEY = "dashti_token";
const canHover = matchMedia("(hover: hover)").matches;
const STEP = 10;      // a "level" every 10 translations, for the progress bar
const MAX_LEN = 600;  // matches the backend limit

const store = {
  get() { try { return localStorage.getItem(KEY); } catch { return null; } },
  set(v) { try { localStorage.setItem(KEY, v); } catch {} },
  clear() { try { localStorage.removeItem(KEY); } catch {} },
};
let token = store.get();
let current = null; // current task
let myCount = 0;
let nickname = "";

async function api(path, body) {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", ...(token ? { "X-Token": token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) {
    store.clear(); token = null; showJoin();
    if (path !== "join") toast("دوباره وارد شو", true);
    throw new Error("auth");
  }
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

// ---------- tiny DOM helpers ----------
function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of children) if (c != null) e.append(c);
  return e;
}
const SVG = "http://www.w3.org/2000/svg";
function icon(name, cls = "ic") {
  const s = document.createElementNS(SVG, "svg");
  s.setAttribute("class", cls);
  s.setAttribute("aria-hidden", "true");
  const u = document.createElementNS(SVG, "use");
  u.setAttribute("href", "#i-" + name);
  s.append(u);
  return s;
}

function toast(msg, isError = false) {
  const t = $("toast");
  t.replaceChildren(icon(isError ? "x" : "check"), msg);
  t.classList.toggle("err", isError);
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.classList.remove("show"); t.replaceChildren(); }, 4000);
}

const SECTIONS = ["status", "join", "progress", "task", "done", "guide"];
function show(...ids) {
  for (const id of SECTIONS) $(id).classList.toggle("hidden", !ids.includes(id));
  const loggedIn = !!token && !ids.includes("join");
  for (const id of ["me", "switchUser", "total"]) $(id).classList.toggle("hidden", !loggedIn);
}
function showJoin() { current = null; show("join"); window.scrollTo({ top: 0 }); }
function showStatus(text, retry) {
  $("statusText").textContent = text;
  $("retry").classList.toggle("hidden", !retry);
  show("status");
}

// ---------- join ----------
$("joinForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const err = $("joinError");
  if (!form.checkValidity()) {
    const bad = form.querySelector(":invalid");
    const msg = {
      nickname: "یه اسم مستعار بنویس.",
      region: "بگو دشتیِ کجا رو حرف می‌زنی.",
      native: "بگو دشتی زبون مادریته یا نه.",
      age_range: "سنت رو انتخاب کن.",
      consent: "برای شروع، تیک رضایت رو بزن.",
    }[bad.name] || "همه‌ی بخش‌ها رو پر کن.";
    err.textContent = msg;
    err.classList.remove("hidden");
    bad.focus();
    bad.closest(".field, .check")?.scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }
  err.classList.add("hidden");
  const f = new FormData(form);
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    const r = await api("join", {
      nickname: f.get("nickname").trim(),
      region: f.get("region"),
      native: f.get("native") === "1",
      age_range: f.get("age_range"),
      consent: f.get("consent") === "on",
    });
    token = r.token;
    store.set(token);
    await start();
  } catch (e2) {
    if (e2.message !== "auth") {
      err.textContent = "ثبت نشد. اینترنتت رو چک کن و دوباره امتحان کن.";
      err.classList.remove("hidden");
    }
  } finally { btn.disabled = false; }
});
// Clear the form error as soon as the person fixes something.
$("joinForm").addEventListener("change", () => $("joinError").classList.add("hidden"));

// ---------- header, progress, footer ----------
function renderMe() {
  const initial = [...nickname.trim()][0] || "؟";
  $("me").replaceChildren(el("span", { class: "avatar", "aria-hidden": "true" }, initial), el("bdi", {}, nickname));
  const inLevel = myCount % STEP;
  const left = STEP - inLevel;
  $("progressTitle").textContent = myCount === 0
    ? `سلام ${nickname}! بیا اولین جمله رو بنویسیم`
    : `آفرین! تا الان ${fa(myCount)} جمله نوشتی`;
  $("progressSub").textContent = `${fa(left)} جمله‌ی دیگه تا مرحله‌ی ${fa(Math.floor(myCount / STEP) + 1)}`;
  $("barFill").style.width = `${(inLevel / STEP) * 100}%`;
  const bar = $("bar");
  bar.setAttribute("aria-valuenow", String(inLevel));
  bar.setAttribute("aria-label", `${fa(inLevel)} از ${fa(STEP)} جمله‌ی این مرحله`);
}

async function refreshMe() {
  const me = await api("me");
  myCount = me.count;
  nickname = me.nickname;
  renderMe();
}

async function refreshTotal() {
  const s = await api("stats");
  $("total").replaceChildren(icon("users"), `تا الان ${fa(s.translations)} جمله با کمک همه جمع شده`);
}

// ---------- tasks ----------
const TASKS = {
  statement: { title: "این جمله رو به دشتی بنویس", chip: "جمله", icon: "pen", cls: "" },
  qa: { title: "این سؤال و جواب رو به دشتی بنویس", chip: "سؤال و جواب", icon: "chat", cls: "qa" },
  review: { title: "این ترجمه درسته؟", chip: "بازبینی", icon: "shield", cls: "review" },
};
const ROLE = { question: "سؤال", answer: "جواب" };

async function loadTask() {
  current = await api("task");
  if (current.type === "done") {
    $("doneText").textContent = `تا الان ${fa(myCount)} جمله نوشتی. دمت گرم! چند روز دیگه دوباره سر بزن.`;
    show("progress", "done");
    return;
  }
  show("progress", "task", "guide");
  const t = TASKS[current.type];
  const chip = $("taskChip");
  chip.className = "chip " + t.cls;
  chip.replaceChildren(icon(t.icon), t.chip);
  $("taskLabel").textContent = t.title;
  const body = $("taskBody"), actions = $("taskActions");
  body.replaceChildren(); actions.replaceChildren();

  if (current.type === "review") renderReview(body, actions);
  else renderTranslate(body, actions);

  window.scrollTo({ top: 0 });
  if (canHover) body.querySelector("textarea:not(.hidden textarea)")?.focus();
}

// One interlinear entry: Persian on top, the Dashti line beneath, tags in the margin.
function entry(faText, dashtiNodes, dashtiTag) {
  const e = el("div", { class: "entry" });
  e.append(el("span", { class: "tag" }, "فارسی"), el("p", { class: "src" }, faText), dashtiTag, ...dashtiNodes);
  return e;
}

// Textarea for Dashti text (Persian script, so always RTL). Spellcheck is off because the
// browser's Persian dictionary would flag every Dashti word. The counter only shows near the limit.
function dashtiArea(id, errId, ariaLabel) {
  const area = el("textarea", {
    id, rows: 1, dir: "rtl", maxlength: MAX_LEN, spellcheck: "false",
    autocorrect: "off", autocapitalize: "off", autocomplete: "off",
    "aria-label": ariaLabel, "aria-describedby": errId,
  });
  const counter = el("p", { class: "counter hidden", "aria-live": "polite" });
  area.addEventListener("input", () => {
    grow(area);
    const left = MAX_LEN - area.value.length;
    counter.classList.toggle("hidden", left > 100);
    counter.textContent = `${fa(left)} حرف دیگه جا داره`;
    if (area.value.trim()) setError(area, errId, false);
  });
  return [area, counter];
}

// The writing line grows with the text instead of scrolling inside a box.
function grow(area) {
  area.style.height = "auto";
  area.style.height = area.scrollHeight + "px";
}

function renderTranslate(body, actions) {
  current.items.forEach((it, i) => {
    const b = el("div", { class: "block" });
    const role = ROLE[it.role];
    if (role) b.append(el("p", { class: "role" }, role));
    const write = el("div", { class: "write" },
      ...dashtiArea(`t${i}`, `e${i}`, role ? `${role} به دشتی` : "به دشتی"),
      el("p", { class: "error hidden", id: `e${i}` }, "اول ترجمه رو بنویس."));
    b.append(entry(it.fa_text, [write], el("label", { class: "tag", for: `t${i}` }, "دشتی")));
    body.append(b);
  });
  actions.append(
    el("button", { class: "btn primary big", type: "button", onclick: submitTranslation }, icon("check"), "ثبت ترجمه"),
    linkRow(
      ["next", "بلد نیستم، بعدی", () => skip("skip")],
      ["flag", "توی دشتی این‌جوری نمی‌گن", () => skip("unnatural")],
    ),
  );
}

function linkRow(...items) {
  const row = el("div", { class: "links" });
  for (const [ic, text, fn] of items) {
    row.append(el("button", { class: "link", type: "button", onclick: fn }, icon(ic, "ic sm"), text));
  }
  return row;
}

// Review: the other person's Dashti sits on the same line; "اصلاحش می‌کنم" makes that line editable.
function renderReview(body, actions) {
  const theirs = el("p", { class: "src theirs", id: "theirs", dir: "rtl" }, current.dashti_text);
  const edit = el("div", { class: "write hidden", id: "editBox" },
    ...dashtiArea("editText", "editErr", "ترجمه‌ی درست به دشتی"),
    el("p", { class: "error hidden", id: "editErr" }, "ترجمه‌ی درست رو بنویس."));
  edit.querySelector("textarea").value = current.dashti_text;
  body.append(
    el("p", { class: "small" }, "اینو یه نفر دیگه نوشته. به نظرت درسته؟"),
    entry(current.fa_text, [theirs, edit], el("span", { class: "tag" }, "دشتی")),
  );
  reviewButtons(actions);
}

function reviewButtons(actions) {
  actions.replaceChildren(
    el("div", { class: "pair" },
      el("button", { class: "btn secondary yes", type: "button", onclick: () => sendReview("up") }, icon("check"), "درسته"),
      el("button", { class: "btn secondary no", type: "button", onclick: () => sendReview("down") }, icon("x"), "غلطه")),
    linkRow(["pen", "اصلاحش می‌کنم", openEdit], ["help", "مطمئن نیستم", () => sendReview("skip")]),
  );
}

function openEdit() {
  $("theirs").classList.add("hidden");
  $("editBox").classList.remove("hidden");
  const t = $("editText");
  grow(t);
  t.focus();
  t.setSelectionRange(t.value.length, t.value.length);
  $("taskActions").replaceChildren(
    el("button", { class: "btn primary big", type: "button", onclick: () => sendReview("edit") }, icon("check"), "ثبت اصلاح"),
    linkRow(["x", "انصراف", closeEdit]),
  );
}

function closeEdit() {
  $("theirs").classList.remove("hidden");
  $("editBox").classList.add("hidden");
  $("editText").value = current.dashti_text;
  $("editErr").classList.add("hidden");
  reviewButtons($("taskActions"));
}

async function busy(btn, fn) {
  const task = $("task");
  const btns = [...$("taskActions").querySelectorAll("button")];
  const saved = btn ? [...btn.childNodes] : null;
  btns.forEach((b) => (b.disabled = true));
  if (btn) btn.replaceChildren("در حال ثبت…");
  task.setAttribute("aria-busy", "true");
  try { await fn(); await loadTask(); }
  catch (err) {
    if (err.message !== "auth") toast("ثبت نشد. اینترنتت رو چک کن و دوباره امتحان کن.", true);
    btns.forEach((b) => (b.disabled = false));
    if (btn) btn.replaceChildren(...saved);
  } finally { task.removeAttribute("aria-busy"); }
}

function setError(area, errId, on) {
  area.setAttribute("aria-invalid", on ? "true" : "false");
  $(errId).classList.toggle("hidden", !on);
}

function submitTranslation(e) {
  const areas = [...$("taskBody").querySelectorAll("textarea")];
  let firstEmpty = null;
  areas.forEach((a, i) => {
    const empty = !a.value.trim();
    setError(a, `e${i}`, empty);
    if (empty && !firstEmpty) firstEmpty = a;
  });
  if (firstEmpty) { firstEmpty.focus(); return; }
  const btn = e?.currentTarget || $("taskActions").querySelector(".primary");
  busy(btn, async () => {
    const before = myCount;
    const r = await api("translations", {
      items: current.items.map((it, i) => ({ sentence_id: it.sentence_id, dashti_text: areas[i].value.trim() })),
    });
    myCount = r.count;
    renderMe();
    const levelUp = Math.floor(myCount / STEP) > Math.floor(before / STEP);
    toast(levelUp ? `آفرین! ${fa(myCount)} جمله شد` : "ثبت شد. ممنون!");
    refreshTotal().catch(() => {});
  });
}

function skip(reason) {
  busy(null, () => api("skip", { sentence_ids: current.items.map((it) => it.sentence_id), reason }));
}

function sendReview(verdict) {
  let edited = null;
  if (verdict === "edit") {
    const t = $("editText");
    edited = t.value.trim();
    setError(t, "editErr", !edited);
    if (!edited) { t.focus(); return; }
  }
  const btn = verdict === "edit" ? $("taskActions").querySelector(".primary") : null;
  busy(btn, async () => {
    await api("reviews", { translation_id: current.translation_id, verdict, edited_text: edited });
    if (verdict !== "skip") toast("ثبت شد. ممنون!");
  });
}

// Ctrl/Cmd + Enter submits (desktop shortcut).
document.addEventListener("keydown", (e) => {
  if (!((e.ctrlKey || e.metaKey) && e.key === "Enter") || !current || current.type === "done") return;
  if ($("task").getAttribute("aria-busy")) return;
  e.preventDefault();
  if (current.type === "review") { if (!$("editBox").classList.contains("hidden")) sendReview("edit"); }
  else submitTranslation();
});

$("switchUser").addEventListener("click", () => {
  store.clear(); token = null;
  $("joinForm").reset();
  showJoin();
});
$("retry").addEventListener("click", () => start());

// ---------- boot ----------
async function start() {
  showStatus("در حال بارگذاری…", false);
  try {
    await refreshMe();
    await loadTask();
    refreshTotal().catch(() => {});
  } catch (err) {
    if (err.message !== "auth") showStatus("اینترنت وصل نیست یا سرور جواب نداد.", true);
  }
}
token ? start() : showJoin();
