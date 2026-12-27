import { PRODUCTS, EXCLUDES, RECIPES } from "./data.js?v=7";
import * as C from "./core.js?v=7";
import { boxArt } from "./art.js?v=7";

const tg = window.Telegram?.WebApp, inTg = !!tg?.initData;
const has = v => inTg && tg.isVersionAtLeast(v);
const $ = s => document.querySelector(s);
const nf = n => Math.round(n).toLocaleString("ru-RU");
const kg = n => String(Math.round(n * 10) / 10).replace(".", ",");
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const today = () => C.isoDate(new Date());
const plural = (n, a, b, c) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c; };
const dateText = (iso, o) => new Date(iso + "T12:00:00").toLocaleDateString("ru-RU", o);
const buzz = k => has("6.1") && (k === "ok" ? tg.HapticFeedback.notificationOccurred("success") : tg.HapticFeedback.impactOccurred("light"));
const ic = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = {
  today: ic('<rect x="3" y="8" width="18" height="12" rx="4"/><path d="M2 5h20M8 13h8"/>'), menu: ic('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11M9 8h6"/>'),
  shop: ic('<path d="M4 8h16l-1.6 11a2 2 0 0 1-2 1.7H7.6a2 2 0 0 1-2-1.7zM8.5 8a3.5 3.5 0 0 1 7 0"/>'), cook: ic('<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h20M9 6V3M15 6V3"/>'),
  me: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.5 3.700-6.500 8-6.500s7.400 2 8 6.500"/>'), check: ic('<path d="M5 12.500l4.500 4.500L19 7"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'), minus: ic('<path d="M5 12h14"/>'), x: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
};
const COLORS = { b: "#E9A21C", m: "#D8452C", s: "#1787AE" };

// Хранение: облако Telegram, если доступно, плюс копия на устройстве
const KEYS = ["profile", "plan", "bought", "eaten", "weights"];
const S = { profile: null, plan: null, bought: {}, eaten: {}, weights: [], tab: "today", kind: "b", filter: "", step: 0, draft: null };
const cloud = has("6.9") ? tg.CloudStorage : null;
async function load() {
  let data = {};
  if (cloud) data = await new Promise(res => { const t = setTimeout(() => res({}), 4000); cloud.getItems(KEYS, (e, v) => { clearTimeout(t); res(e ? {} : v || {}); }); });
  for (const k of KEYS) {
    try { const raw = data[k] || localStorage.getItem("mp_" + k); if (raw) S[k] = JSON.parse(raw); } catch { /* повреждённое значение пропускаем */ }
  }
}
function save(...keys) {
  for (const k of keys) {
    const v = JSON.stringify(S[k]);
    try { localStorage.setItem("mp_" + k, v); } catch { /* хранилище может быть отключено */ }
    cloud?.setItem(k, v, e => e && toast("Не удалось сохранить в облако. Данные остались на этом устройстве."));
  }
}

let toastTimer;
function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove("on"), 2600); }
const seg = (key, opts, cur) => `<div class="seg">${opts.map(([v, t]) => `<button data-a="set" data-k="${key}" data-v="${v}" class="${String(v) === String(cur) ? "on" : ""}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join("")}</div>`;
const num = (key, label, unit, v) => `<label class="num"><span class="b">${label}</span><input data-k="${key}" inputmode="decimal" autocomplete="off" maxlength="5" value="${v ? String(v).replace(".", ",") : ""}" placeholder="0"><span class="u">${unit}</span></label>`;
const macLine = m => `<span class="sm dim">Б ${nf(m.p)} · Ж ${nf(m.f)} · У ${nf(m.c)}</span>`;
const port = rid => C.portion(rid, S.plan.t, S.plan.snack);
const portions = n => `${n} ${plural(n, "порция", "порции", "порций")}`;
const eggs = n => `${n} ${plural(n, "яйцо", "яйца", "яиц")}`;
const leftOf = r => S.plan.picks[r] - (S.plan.ate[r] || 0);
// from: откуда нажали, чтобы обновить открытую шторку
const stepper = (r, from = "") => `<button class="icon" data-a="less" data-r="${r}" data-in="${from}" aria-label="Меньше порций: ${RECIPES[r].name}">${I.minus}</button><span class="b" aria-live="polite">${portions(S.plan.picks[r])}</span><button class="icon" data-a="more" data-r="${r}" data-in="${from}" aria-label="Больше порций: ${RECIPES[r].name}">${I.plus}</button>`;
const empty = () => !Object.keys(S.plan.picks).length;

/* ---------- Анкета ---------- */
const FRESH = { sex: "", age: 0, height: 0, weight: 0, goalWeight: 0, activity: 1.375, pace: .15, snack: true, days: 7, people: 1, variety: false, no: ["pork", "whole"] };
function onboarding() {
  const d = S.draft, prog = `<div class="prog">${[0, 1, 2, 3].map(i => `<i class="${i <= S.step ? "on" : ""}"></i>`).join("")}</div>`;
  const foot = (t, a = "next") => `<div class="foot ${S.step || S.profile ? "two" : ""}"><div class="err" id="err" role="alert"></div>${S.step || S.profile ? `<button class="btn alt" data-a="prev">Назад</button>` : ""}<button class="btn hot" data-a="${a}">${t}</button></div>`;
  if (S.step === 0) return `${prog}<h1>Подгоню рецепты и покупки под твой вес</h1><p class="dim" style="margin:10px 0 22px">Нужны пол и четыре числа, чтобы посчитать калории и БЖУ.</p>
    <div class="stack">${seg("sex", [["m", "Мужчина"], ["f", "Женщина"]], d.sex)}${num("age", "Возраст", "лет", d.age)}${num("height", "Рост", "см", d.height)}${num("weight", "Вес сейчас", "кг", d.weight)}${num("goalWeight", "Хочу весить", "кг", d.goalWeight)}</div>${foot("Дальше")}`;
  if (S.step === 1) {
    const g = C.goalOf(d);
    return `${prog}<h1>Сколько ты двигаешься?</h1><p class="dim" style="margin:10px 0 22px">Если сомневаешься, выбирай вариант поменьше.</p>
    <div class="stack">${C.ACTIVITY.map(([v, t, s]) => `<button class="opt ${v === d.activity ? "on" : ""}" data-a="set" data-k="activity" data-v="${v}"><span class="b">${t}</span><br><span class="sm dim">${s}</span></button>`).join("")}
    ${g === "keep" ? "" : `<h2 style="margin-top:14px">Темп ${g === "lose" ? "похудения" : "набора"}</h2>${seg("pace", C.PACE, d.pace)}`}</div>${foot("Дальше")}`;
  }
  if (S.step === 2) return `${prog}<h1>Как будем готовить?</h1><div class="stack" style="margin-top:22px">
    <h2>На сколько дней</h2>${seg("days", [3, 4, 5, 6, 7].map(x => [x, x]), d.days)}
    <h2 style="margin-top:8px">На сколько человек</h2>${seg("people", [1, 2, 3, 4].map(x => [x, x]), d.people)}
    <h2 style="margin-top:8px">Приёмы пищи</h2>${seg("snack", [["false", "3 раза"], ["true", "3 и перекус"]], d.snack)}
    <h2 style="margin-top:8px">Если подбираю я</h2>${seg("variety", [["false", "Меньше готовки"], ["true", "Разнообразнее"]], d.variety)}
    <h2 style="margin-top:8px">Чего не показывать</h2><div class="wrap">${Object.entries(EXCLUDES).map(([k, [t]]) => `<button class="pill ${d.no.includes(k) ? "on" : ""}" data-a="no" data-v="${k}" aria-pressed="${d.no.includes(k)}">${t}</button>`).join("")}</div></div>${foot("Посчитать норму")}`;
  const t = C.targets(d), parts = [["p", "Белки", t.p, 4], ["f", "Жиры", t.f, 9], ["c", "Углеводы", t.c, 4]];
  return `${prog}<p class="b dim">Твоя норма</p><div class="big" style="margin:4px 0">${nf(t.k)}</div><p class="b">ккал в день</p>
    <div class="card" style="margin-top:20px"><div class="split" style="margin-top:0">${parts.map(([c, , g, q]) => `<i style="width:${g * q / t.k * 100}%;background:var(--${c})"></i>`).join("")}</div>
    <div class="mac">${parts.map(([c, n, g]) => `<div><span class="sm dim"><i class="dot" style="background:var(--${c})"></i>${n}</span><br><b>${g} г</b></div>`).join("")}</div></div>
    <div class="card stack" style="margin-top:12px"><p>${forecast(d, t)}</p><p class="sm dim">Ты тратишь около ${nf(t.burn)} ккал в день. Это оценка по формуле. При беременности, диабете или других болезнях сначала поговори с врачом.</p></div>${foot("К рецептам", "finish")}`;
}
function forecast(p, t) {
  if (t.goal === "keep") return "Цель: держать текущий вес.";
  if (!t.weeks) return "При таких данных безопасно создать нужный дефицит едой не получится. Добавь движения.";
  return `С ${kg(p.weight)} до <b>${kg(p.goalWeight)} кг</b> примерно за <b>${t.weeks} ${plural(t.weeks, "неделю", "недели", "недель")}</b>, около ${kg(Math.abs(t.perWeek))} кг в неделю.`;
}

/* ---------- Экраны ---------- */
const cap = s => s[0].toUpperCase() + s.slice(1);
const pickFirst = t => `<h1>${t}</h1><p class="dim" style="margin:12px 0 20px">Выбери рецепты и число порций. Покупки и готовка посчитаются сами.</p><button class="btn hot" data-a="tab" data-v="menu">Выбрать рецепты</button>`;
function vToday() {
  const P = S.plan, t = P.t, log = S.eaten[today()] || [], sum = C.total(log, t, P.snack), left = t.k - sum.k, eg = log.reduce((s, r) => s + C.eggsIn(r, t, P.snack), 0);
  const ready = Object.keys(P.picks).filter(r => leftOf(r) > 0), kinds = Object.keys(C.KINDS), cnt = k => log.filter(r => RECIPES[r].kind === k).length, need = C.perDay(P);
  ready.sort((a, b) => { const f = r => (cnt(RECIPES[r].kind) >= (need[RECIPES[r].kind] || 0) ? 10 : 0) + kinds.indexOf(RECIPES[r].kind); return f(a) - f(b); });
  return `<div class="head"><h1>${cap(dateText(today(), { weekday: "long", day: "numeric", month: "long" }))}</h1></div>
  <section class="day"><div class="big">${nf(Math.abs(left))}</div><p class="b">${left >= 0 ? `ккал осталось из ${nf(t.k)}` : `ккал сверх нормы ${nf(t.k)}`}</p>
  <div class="tub"><div class="tub-in">${log.map(r => { const k = RECIPES[r].kind; return `<div class="lay" style="width:${port(r).m.k / Math.max(t.k, sum.k) * 100}%;background:${COLORS[k]}${k === "b" ? ";color:#10232B" : ""};box-shadow:inset -2px 0 var(--card)">${k === "s" ? "" : nf(port(r).m.k)}</div>`; }).join("")}</div></div>
  <div class="mac">${[["p", "Белки"], ["f", "Жиры"], ["c", "Углеводы"]].map(([c, n]) => `<div><span class="sm dim">${n}</span><br><b>${nf(sum[c])}</b><span class="sm dim"> / ${t[c]} г</span><div class="bar"><i style="width:${Math.min(100, sum[c] / t[c] * 100)}%;background:var(--${c})"></i></div></div>`).join("")}</div>
  ${eg ? `<p class="sm b" style="margin-top:14px">Сегодня съедено ${eggs(eg)}</p>` : ""}</section>
  ${ready.length ? `<h2 style="margin:24px 0 10px">Что съесть</h2><div class="stack">${ready.map(r => meal(r)).join("")}</div>` : empty() ? `<div class="card stack" style="margin-top:12px"><h2>Рецепты ещё не выбраны</h2><button class="btn hot" data-a="tab" data-v="menu">Выбрать рецепты</button></div>` : `<div class="card stack" style="margin-top:12px"><h2>Все порции съедены</h2><button class="btn hot" data-a="fresh">Начать новую партию</button></div>`}
  ${log.length ? `<h2 style="margin:24px 0 10px">Съедено</h2><div class="stack">${log.map((r, i) => meal(r, i)).join("")}</div>` : ""}`;
}
function meal(r, i) {
  const { m } = port(r), done = i !== undefined;
  return `<article class="meal ${done ? "done" : ""}"><button class="open" data-a="dish" data-r="${r}"><span>${boxArt(r)}</span><span><span class="t">${nf(m.k)} ккал${done ? "" : ` · осталось ${leftOf(r)}`}</span><span class="n">${RECIPES[r].name}</span>${macLine(m)}</span></button><button class="tick ${done ? "on" : ""}" ${done ? `data-a="uneat" data-i="${i}"` : `data-a="eat" data-r="${r}"`} aria-label="${done ? "Отменить" : "Съел"}: ${RECIPES[r].name}">${I.check}</button></article>`;
}

const FILTERS = [["", "Все"], ["on", "Выбранные"], ["egg", "Яйца"], ["rice", "Рис"], ["oats", "Овсянка"], ["buckwheat", "Гречка"], ["pasta", "Макароны"], ["potato", "Картошка"], ["fz", "В морозилку"]];
function vMenu() {
  const P = S.plan, cov = C.coverage(P); if (!cov[S.kind]) S.kind = "b";
  const all = C.allowed(S.profile, S.kind), hit = (r, f) => !f || (f === "on" ? P.picks[r] : f === "fz" ? RECIPES[r].fz : RECIPES[r].items[f]);
  const chips = FILTERS.filter(([f]) => all.some(r => hit(r, f))); if (!chips.some(([f]) => f === S.filter)) S.filter = "";
  const list = all.filter(r => hit(r, S.filter));
  return `<div class="head"><h1>Рецепты</h1><button class="pill" data-a="fresh">Подобрать за меня</button></div>
  <div class="card" style="margin-bottom:12px"><p class="b" style="margin-bottom:10px">Порций на ${P.days} ${plural(P.days, "день", "дня", "дней")}</p><div class="mac">${[["b", "Завтраки"], ["m", "Обед, ужин"], ["s", "Перекусы"]].filter(([k]) => cov[k]).map(([k, n]) => `<div><span class="sm dim">${n}</span><br><b>${cov[k].have}</b><span class="sm dim"> / ${cov[k].need}</span><div class="bar"><i style="width:${Math.min(100, cov[k].have / cov[k].need * 100)}%;background:${cov[k].have >= cov[k].need ? "var(--c)" : COLORS[k]}"></i></div></div>`).join("")}</div></div>
  <div class="seg" style="margin-bottom:10px">${[["b", "Завтрак"], ["m", "Обед, ужин"], ["s", "Перекус"]].filter(([k]) => cov[k]).map(([k, n]) => `<button data-a="kind" data-v="${k}" class="${S.kind === k ? "on" : ""}" aria-pressed="${S.kind === k}">${n}</button>`).join("")}</div>
  <div class="days">${chips.map(([v, n]) => `<button class="chip ${S.filter === v ? "on" : ""}" data-a="filter" data-v="${v}" aria-pressed="${S.filter === v}">${n}</button>`).join("")}</div>
  <div class="stack">${list.map(recipeCard).join("") || `<p class="card dim">Здесь пусто. Выбери другой фильтр.</p>`}</div>`;
}
function recipeCard(r) {
  const { m } = port(r), n = S.plan.picks[r] || 0, e = C.eggsIn(r, S.plan.t, S.plan.snack);
  return `<article class="rec ${n ? "sel" : ""}"><button class="open" data-a="dish" data-r="${r}"><span class="ra">${boxArt(r)}</span><span class="rt"><span class="n">${RECIPES[r].name}</span><span class="sm b dim">${nf(m.k)} ккал · ${RECIPES[r].min} мин${e ? ` · ${eggs(e)}` : ""}</span><br>${macLine(m)}</span></button>
  <div class="rs">${n ? stepper(r) : `<button class="btn alt" data-a="more" data-r="${r}">Готовлю это</button>`}</div></article>`;
}
function vShop() {
  if (empty()) return pickFirst("Список покупок пуст");
  const list = C.shopping(S.plan), all = list.flatMap(d => d.items), done = all.filter(isBought).length, P = S.plan, n = Object.values(P.picks).reduce((a, b) => a + b, 0);
  return `<div class="head"><div><h1>Купить</h1><p class="dim">${portions(n)}, ${Object.keys(P.picks).length} ${plural(Object.keys(P.picks).length, "рецепт", "рецепта", "рецептов")}</p></div><button class="pill" data-a="share">Отправить</button></div>
  <div class="card" style="margin-bottom:12px"><span class="b">${done === all.length ? "Всё в корзине" : `В корзине ${done} из ${all.length}`}</span><div class="bar" style="height:10px"><i style="width:${done / all.length * 100}%;background:var(--c)"></i></div></div>
  <div class="stack">${list.map(d => `<section class="card dept"><h2>${d.title}</h2>${d.items.map(item).join("")}</section>`).join("")}</div>
  <p class="sm dim" style="margin:14px 4px">Размер упаковки в магазине может отличаться, ориентируйся на вес рядом. Проверь дома соль, специи, соевый соус и лимон.</p>`;
}
// Отметка держится, пока купленного хватает на выбранные порции
const isBought = x => S.bought[x.k] && x.need <= S.bought[x.k] * 1.02;
function item(x) {
  const on = isBought(x), [n, bg] = PRODUCTS[x.k], sub = x.needText ? `, нужно ${x.needText}` : "";
  return `<button class="it ${on ? "on" : ""}" data-a="buy" data-v="${x.k}" aria-pressed="${on}"><span class="ck">${I.check}</span><span><span class="nm b">${n}</span><span class="bg">${bg}${sub}</span>${S.bought[x.k] && !on ? `<span class="note">Куплено ${C.amount(x.k, S.bought[x.k])}, теперь нужно больше</span>` : x.home ? `<span class="note">Может быть дома</span>` : ""}${x.later && !on ? `<span class="note">${C.weight(x.later)} заморозь до второй готовки</span>` : ""}</span><span class="q">${x.qty}</span></button>`;
}
function vCook() {
  if (empty()) return pickFirst("Готовить пока нечего");
  const all = C.batches(S.plan), second = all.filter(b => b.second), first = all.filter(b => b.fridge + b.freezer), boxes = first.reduce((n, b) => n + b.fridge + b.freezer, 0);
  const card = (b, two) => `<article class="rec"><button class="open" data-a="batch" data-r="${b.rid}"><span class="ra">${boxArt(b.rid)}</span><span class="rt"><span class="sm dim b">${C.KINDS[RECIPES[b.rid].kind]} · ${RECIPES[b.rid].min} мин активно</span><br><span class="b">${RECIPES[b.rid].name}</span><br>${two ? `<span class="tag">${portions(b.second)}</span>` : `${b.fridge ? `<span class="tag">${b.fridge} в холодильник</span>` : ""}${b.freezer ? `<span class="tag" style="color:var(--lid)">${b.freezer} в морозилку</span>` : ""}`}</span></button>${two && b.fridge ? "" : `<div class="rs">${stepper(b.rid)}</div>`}</article>`;
  return `<h1>Готовка</h1><p class="dim" style="margin:6px 0 18px">Меняй порции кнопками. Нажми на блюдо, чтобы увидеть вес продуктов и рецепт.</p>
  <div class="head" style="margin-bottom:10px"><h2>${second.length ? "Первая готовка" : "Готовим всё сразу"}</h2><span class="b dim">${boxes} ${plural(boxes, "контейнер", "контейнера", "контейнеров")}</span></div><div class="stack">${first.map(b => card(b)).join("")}</div>
  ${second.length ? `<div style="margin:28px 0 10px"><h2>Вторая готовка</h2><p class="dim">Через ${C.fridgeDays(S.plan)} дня после первой. Эти блюда не замораживаются и столько не простоят.</p></div><div class="stack">${second.map(b => card(b, 1)).join("")}</div>` : ""}`;
}
function vMe() {
  const p = S.profile, t = S.plan.t, now = C.targets(p), w = S.weights, changed = Math.abs(now.k - t.k) >= 30, start = w[0]?.[1] ?? p.weight, d = p.weight - start;
  return `<div class="head"><div><p class="b dim">Вес сейчас</p><div class="big">${kg(p.weight)}<span style="font-size:24px;letter-spacing:0"> кг</span></div></div><button class="btn hot" style="width:auto" data-a="weigh">Записать</button></div>
  <div class="stack"><section class="card"><p>${forecast(p, now)}</p>${w.length > 1 ? `<p class="sm dim">С начала: ${d > 0 ? "+" : d < 0 ? "−" : ""}${kg(Math.abs(d))} кг</p>` : ""}${chart(w, p.goalWeight)}</section>
  ${changed ? `<section class="card stack"><h2>Норма изменилась: ${nf(now.k)} ккал</h2><p class="dim">Порции сейчас посчитаны на ${nf(t.k)} ккал. Если партия уже приготовлена, пересчитай перед следующей.</p><button class="btn" data-a="retarget">Пересчитать порции</button></section>` : ""}
  <section class="card"><h2 style="margin-bottom:6px">Норма на день</h2>${[["Калории", nf(now.k) + " ккал"], ["Белки", now.p + " г"], ["Жиры", now.f + " г"], ["Углеводы", now.c + " г"], ["Ты тратишь", "около " + nf(now.burn) + " ккал"]].map(([a, b]) => `<div class="row"><span class="dim">${a}</span><span class="b">${b}</span></div>`).join("")}</section>
  <button class="btn alt" style="background:var(--card)" data-a="edit">Изменить данные и настройки</button></div>`;
}
function chart(w, goal) {
  if (w.length < 2) return `<p class="sm dim" style="margin-top:8px">Записывай вес раз в неделю утром. Здесь появится график.</p>`;
  const v = w.map(x => x[1]).concat(goal), lo = Math.min(...v) - .5, hi = Math.max(...v) + .5, span = Math.max(1, C.dayDiff(w[0][0], w.at(-1)[0]));
  const X = d => 8 + C.dayDiff(w[0][0], d) / span * 284, Y = k => 12 + (hi - k) / (hi - lo) * 96;
  return `<svg class="chart" viewBox="0 0 340 122" role="img" aria-label="График веса"><path d="M8 ${Y(goal)}H292" stroke="var(--c)" stroke-width="2" stroke-dasharray="5 5"/><text x="298" y="${Y(goal) + 4}" font-size="12" font-weight="700" fill="var(--c)">${kg(goal)}</text>
  <polyline points="${w.map(([d, k]) => X(d) + "," + Y(k)).join(" ")}" fill="none" stroke="var(--hot)" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(w.at(-1)[0])}" cy="${Y(w.at(-1)[1])}" r="6" fill="var(--hot)"/></svg>`;
}

/* ---------- Шторки ---------- */
function sheet(html) {
  $("#sheet").innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="grab"><button class="icon" data-a="close" aria-label="Закрыть">${I.x}</button></div>${html}</div>`;
  $("#sheet").hidden = false; document.body.style.overflow = "hidden"; if (has("6.1")) tg.BackButton.show();
}
function closeSheet() { $("#sheet").hidden = true; document.body.style.overflow = ""; if (has("6.1")) tg.BackButton.hide(); }
const steps = rid => `<h2 style="margin:22px 0 12px">Как готовить</h2><ol class="steps">${RECIPES[rid].steps.map(s => `<li><span>${s}</span></li>`).join("")}</ol>`;
const table = (items, cols, main = cols.length - 1) => `<div class="wt" style="grid-template-columns:1fr repeat(${cols.length},auto)">${cols.length > 1 ? `<span></span>${cols.map(([t]) => `<span class="sm dim b">${t}</span>`).join("")}` : ""}${Object.entries(items).map(([k, g]) => `<span class="wn">${PRODUCTS[k][0]}</span>${cols.map(([, n], i) => `<span class="${i === main ? "b" : "dim"}">${C.amount(k, g * n)}</span>`).join("")}`).join("")}</div>`;
function dishSheet(rid) {
  const { items, m, cooked } = port(rid), n = S.plan.picks[rid] || 0;
  sheet(`<div style="max-width:300px;margin:0 auto 16px">${boxArt(rid)}</div><p class="b dim">${C.KINDS[RECIPES[rid].kind]}${RECIPES[rid].fz ? " · можно заморозить" : ""}</p><h1>${RECIPES[rid].name}</h1>
  <p class="b" style="margin:10px 0 16px">В порции ${nf(m.k)} ккал · Б ${nf(m.p)} · Ж ${nf(m.f)} · У ${nf(m.c)}</p>
  <div class="card">${n ? `<div class="rs">${stepper(rid, "dish")}</div>` : `<button class="btn hot" data-a="more" data-r="${rid}" data-in="dish">Готовлю это</button>`}
  <p class="sm dim" style="margin:12px 0 6px">Вес сырых продуктов. Готового выйдет примерно ${cooked} г на порцию.</p>${table(items, n > 1 ? [["1 порция", 1], [portions(n), n]] : [["", 1]])}</div>${steps(rid)}`);
}
function batchSheet(rid) {
  const b = C.batches(S.plan).find(x => x.rid === rid); if (!b) return closeSheet();
  const now = b.fridge + b.freezer, where = [b.fridge && `${b.fridge} в холодильник`, b.freezer && `${b.freezer} в морозилку`].filter(Boolean).join(", ");
  sheet(`<h1 style="margin-bottom:16px">${RECIPES[rid].name}</h1>
  <div class="card"><div class="rs">${stepper(rid, "batch")}</div><p class="sm dim" style="margin:12px 0 6px">${now && b.second ? "Вес на две готовки: сейчас и через несколько дней." : "Взвесь на все порции."}</p>${table(b.items, now && b.second ? [[`Сейчас, ${now}`, now], [`Потом, ${b.second}`, b.second]] : [["", b.n]], 0)}</div>
  <div class="card" style="margin-top:12px"><h2>Разложи поровну</h2><p style="margin-top:4px">Примерно по <b>${b.cooked} г</b> в контейнер${now ? `: ${where}` : ""}.${b.second ? ` Ещё ${portions(b.second)} готовь ${now ? "потом" : "вторым заходом"}: блюдо не замораживается.` : ""}</p></div>${steps(rid)}`);
}

/* ---------- Действия ---------- */
function render(keep) {
  const y = scrollY, on = S.draft ? "" : S.tab, app = $("#app");
  app.innerHTML = S.draft ? onboarding() : { today: vToday, menu: vMenu, shop: vShop, cook: vCook, me: vMe }[S.tab]();
  $("#tabs").hidden = !!S.draft;
  $("#tabs").innerHTML = [["today", "Сегодня"], ["menu", "Рецепты"], ["shop", "Купить"], ["cook", "Готовка"], ["me", "Я"]].map(([k, t]) => `<button data-a="tab" data-v="${k}" class="${on === k ? "on" : ""}" ${on === k ? 'aria-current="page"' : ""}>${I[k]}${t}</button>`).join("");
  if (!keep) { app.style.animation = "none"; app.offsetWidth; app.style.animation = ""; }
  scrollTo(0, keep ? y : 0);
}
const blank = (picks = {}) => ({ v: 3, start: today(), days: S.profile.days, t: C.targets(S.profile), snack: S.profile.snack, people: S.profile.people, picks, ate: {} });
function freshSheet() {
  sheet(`<h1>Подобрать рецепты</h1><p class="dim" style="margin:8px 0 18px">Возьму блюда так, чтобы каждый день сходились калории и БЖУ и было не меньше трёх яиц. ${empty() ? "" : "Текущий выбор и отметки в покупках заменятся."}</p><div class="stack"><button class="btn hot" data-a="auto">Подобрать на ${S.profile.days} ${plural(S.profile.days, "день", "дня", "дней")}</button>${empty() ? "" : `<button class="btn alt" style="background:var(--card)" data-a="clear">Очистить и выбрать самому</button>`}</div>`);
}
function pick(r, d) {
  const P = S.plan, n = P.picks[r] || 0, v = Math.max(d < 0 ? P.ate[r] || 0 : 0, n + d * P.people * (n ? 1 : 2));
  if (v) P.picks[r] = v; else delete P.picks[r];
  save("plan");
}
function stepError() {
  const d = S.draft;
  if (S.step === 0) return !d.sex ? "Выбери пол: он нужен для формулы." : C.profileError(d);
  if (S.step === 2 && !C.canPlan(d)) return "С такими ограничениями блюд не хватает. Убери одно из них.";
  return "";
}
const read = v => { const n = parseFloat(String(v).replace(",", ".")); return Number.isFinite(n) ? n : 0; };
const act = {
  tab: e => { S.tab = e.v; render(); },
  kind: e => { S.kind = e.v; render(true); }, filter: e => { S.filter = e.v; render(true); },
  set: e => { S.draft[e.k] = e.v === "true" ? true : e.v === "false" ? false : isNaN(e.v) ? e.v : +e.v; render(true); },
  no: e => { const a = S.draft.no; a.includes(e.v) ? a.splice(a.indexOf(e.v), 1) : a.push(e.v); render(true); },
  next: () => { const er = stepError(); if (er) { $("#err").textContent = er; return; } S.step++; render(); },
  prev: () => { if (S.step) S.step--; else S.draft = null; render(); },
  finish: () => {
    const old = S.profile?.weight; S.profile = S.draft; S.draft = null;
    if (old !== S.profile.weight) logWeight(S.profile.weight);
    const o = S.plan, ok = new Set(["b", "m", "s"].flatMap(k => (k !== "s" || S.profile.snack ? C.allowed(S.profile, k) : [])));
    S.plan = { ...blank(), ...(o && { start: o.start, ate: o.ate, picks: Object.fromEntries(Object.entries(o.picks).filter(([r]) => ok.has(r))) }) };
    save("profile", "plan"); S.tab = "menu"; buzz("ok"); render();
  },
  edit: () => { S.draft = structuredClone(S.profile); S.step = 0; render(); },
  eat: e => { const k = today(), P = S.plan; (S.eaten[k] ||= []).push(e.r); P.ate[e.r] = Math.min(P.picks[e.r], (P.ate[e.r] || 0) + P.people); logDone(); },
  uneat: e => { const P = S.plan, r = S.eaten[today()].splice(+e.i, 1)[0]; if (P.ate[r]) { P.ate[r] -= P.people; if (P.ate[r] <= 0) delete P.ate[r]; } logDone(); },
  buy: e => { const x = C.shopping(S.plan).flatMap(d => d.items).find(x => x.k === e.v); if (isBought(x)) delete S.bought[e.v]; else S.bought[e.v] = Math.ceil(x.need); save("bought"); render(true); },
  more: e => step(e, 1), less: e => step(e, -1),
  dish: e => dishSheet(e.r), batch: e => batchSheet(e.r),
  fresh: freshSheet,
  auto: () => { S.plan = blank(C.autoPlan(S.profile, C.targets(S.profile), today()).picks); S.bought = {}; S.filter = "on"; S.tab = "menu"; save("plan", "bought"); closeSheet(); render(); buzz("ok"); toast("Готово. Лишнее убери, нужное добавь"); },
  clear: () => { S.plan = blank(); S.bought = {}; S.filter = ""; S.tab = "menu"; save("plan", "bought"); closeSheet(); render(); },
  retarget: () => { S.plan.t = C.targets(S.profile); save("plan"); render(true); toast("Порции и покупки пересчитаны"); },
  close: closeSheet,
  weigh: () => { sheet(`<h1 style="margin-bottom:18px">Вес сегодня</h1>${num("w", "Вес", "кг", S.profile.weight)}<div class="err" id="err" role="alert" style="margin:8px 0"></div><button class="btn hot" data-a="saveWeight">Записать</button>`); const i = $(".sheet input"); i.focus(); i.select(); },
  saveWeight: () => {
    const v = read($(".sheet input").value); if (!(v >= 35 && v <= 250)) { $("#err").textContent = "Введи вес от 35 до 250 кг."; return; }
    S.profile.weight = Math.round(v * 10) / 10; logWeight(S.profile.weight); save("profile"); closeSheet(); render(true); buzz("ok"); toast("Вес записан");
  },
  share: async () => {
    const text = "Купить:\n" + C.shopping(S.plan).map(d => `\n${d.title}\n` + d.items.filter(x => !isBought(x)).map(x => `• ${PRODUCTS[x.k][0]} (${PRODUCTS[x.k][1]}): ${x.qty}`).join("\n")).filter(x => x.includes("•")).join("\n");
    if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(text); toast("Список скопирован"); }
    catch { sheet(`<h1 style="margin-bottom:12px">Скопируй список</h1><pre class="card" style="white-space:pre-wrap;font:inherit;user-select:all">${esc(text)}</pre>`); }
  },
};
function step(e, d) {
  const before = S.plan.picks[e.r] || 0; pick(e.r, d);
  const n = S.plan.picks[e.r] || 0;
  if (d < 0 && n === before) toast("Эти порции уже отмечены съеденными");
  render(true);
  if (!n && before) toast("Блюдо убрано из готовки");
  if (!e.in) return;
  if (!n && e.in === "batch") return closeSheet();
  const y = $(".sheet").scrollTop; (e.in === "dish" ? dishSheet : batchSheet)(e.r); const s = $(".sheet"); s.style.animation = "none"; s.scrollTop = y;
}
function logDone() { for (const k of Object.keys(S.eaten)) if (C.dayDiff(k, today()) > 14) delete S.eaten[k]; save("eaten", "plan"); render(true); }
function logWeight(v) { const d = today(); S.weights = S.weights.filter(x => x[0] !== d).concat([[d, v]]).slice(-120); save("weights"); }

document.addEventListener("click", e => {
  if (e.target.id === "sheet") return closeSheet();
  const b = e.target.closest("[data-a]"); if (!b) return;
  if (!["tab", "close"].includes(b.dataset.a)) buzz(); act[b.dataset.a](b.dataset);
});
document.addEventListener("input", e => { const k = e.target.dataset.k; if (k && k !== "w" && S.draft) { S.draft[k] = read(e.target.value); $("#err").textContent = ""; } });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

function theme() {
  const dark = inTg ? tg.colorScheme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const bg = dark ? "#0D171B" : "#E6EDEF"; if (has("6.1")) { tg.setHeaderColor(bg); tg.setBackgroundColor(bg); } if (has("7.10")) tg.setBottomBarColor(dark ? "#16242A" : "#FFFFFF");
}
theme(); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", theme);
if (inTg) { tg.ready(); tg.expand(); tg.onEvent("themeChanged", theme); if (has("7.7")) tg.disableVerticalSwipes(); if (has("6.1")) tg.BackButton.onClick(closeSheet); }
await load();
if (!S.profile) S.draft = structuredClone(FRESH); else {
  S.profile.no = S.profile.no.filter(x => EXCLUDES[x]);
  if (S.plan?.v !== 3) { // переход с меню по дням на рецепты
    S.profile.no = [...new Set([...S.profile.no, "pork", "whole"])];
    S.plan = blank(); S.bought = {}; S.eaten = {}; S.tab = "menu"; save("profile", "plan", "bought", "eaten");
  }
  for (const r of Object.keys(S.plan.picks)) if (!RECIPES[r]) delete S.plan.picks[r];
  for (const k in S.eaten) S.eaten[k] = S.eaten[k].filter(r => RECIPES[r]);
}
render();
