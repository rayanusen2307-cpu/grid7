// Проверка собранного сайта: node tools/check.mjs <url> <flow|layout|load|nogl|touch|weak|perf>
import { chromium } from "playwright-core";
const [base, part] = process.argv.slice(2), gpu = ["--use-angle=d3d11", "--ignore-gpu-blocklist"];
const b = await chromium.launch({ channel: "chrome", args: gpu }); let bad = 0;
const ok = (c, name, info = "") => { if (!c) bad++; console.log(c ? "  ok " : "FAIL ", name, info); };
const watch = (p, log) => { p.on("console", (m) => ["error", "warning"].includes(m.type()) && log.push(m.text().slice(0, 300))); p.on("pageerror", (e) => log.push("PAGEERROR " + e.message)); };
const open = async (w, h, hash = "", q = "debug", o = {}) => { const c = await b.newContext({ viewport: { width: w, height: h }, ...o }), p = await c.newPage(); p.log = []; watch(p, p.log); await p.goto(`${base}/?${q}${hash && "#" + hash}`); if (!q.includes("nogl")) await p.waitForFunction("window.room", null, { timeout: 25000 }); return p; };
const S = {
  async flow() {
    const p = await open(1440, 900), mode = () => p.getAttribute("#salon", "data-mode"), hash = () => p.evaluate("location.hash");
    await p.waitForTimeout(2600);
    await p.keyboard.press("Tab"); const pager = p.getByRole("button", { name: "Предыдущая машина" }); await pager.click(); ok((await p.locator(".label").innerText()).includes("Senna"), "стрелка «назад» выбирает 03");
    await p.locator(".label").click(); await p.waitForTimeout(1700); ok((await hash()) === "#senna" && (await mode()) === "car", "подъезд, адрес #senna");
    ok(await p.evaluate("document.activeElement.textContent.includes('Senna')"), "фокус на карточке");
    await p.locator(".car-ui .swatches label").nth(4).click(); await p.waitForTimeout(800); ok(await p.evaluate("room.cars[2].paint === 'blue' && room.cars[2].u.uWave.value > 1"), "цвет сменился волной");
    await p.getByRole("button", { name: "Смотреть машину" }).click(); await p.waitForTimeout(1800); ok((await hash()) === "#senna/studio" && (await p.evaluate("room.studio")) === 1, "студия");
    ok((await p.locator(".studio-ui legend").innerText()).includes("голубой"), "цвет сохранился в студии");
    for (const n of ["Спереди", "Сбоку", "Сзади", "Сверху"]) { await p.getByRole("button", { name: n, exact: true }).click(); await p.waitForTimeout(350); } await p.waitForTimeout(1200); ok((await p.evaluate("room.shot.pitch")) > 1.4, "ракурсы, перебивая друг друга, доходят до «Сверху»");
    await p.getByRole("button", { name: "Три четверти" }).click(); await p.waitForTimeout(1500);
    const y0 = await p.evaluate("room.shot.yaw"); await p.mouse.move(500, 450); await p.mouse.down(); for (let i = 1; i < 9; i++) await p.mouse.move(500 + i * 18, 450); await p.mouse.up(); const y1 = await p.evaluate("room.shot.yaw"); await p.waitForTimeout(400); const y2 = await p.evaluate("room.shot.yaw"); ok(y1 < y0 && y2 < y1, "вращение мышью с инерцией", [y0, y1, y2].map((x) => x.toFixed(2)).join(" → "));
    const d0 = await p.evaluate("room.shot.dist"); await p.getByRole("button", { name: "Приблизить" }).click(); await p.waitForTimeout(600); ok((await p.evaluate("room.shot.dist")) < d0, "приближение");
    await p.locator(".pick select").selectOption("huayra"); await p.waitForTimeout(500); const roll = await p.evaluate("room.cars[6].wheels[0].rotation.x"); await p.waitForTimeout(1700); ok(Math.abs(roll) > 1 && (await p.evaluate("room.cars[6].wheels[0].rotation.x")) !== roll, "смена машины: колёса крутятся"); ok((await hash()) === "#huayra/studio", "адрес новой машины");
    await p.getByRole("button", { name: "Рассчитать" }).click(); const pay = async () => Number((await p.getByTestId("pay").innerText()).replace(/\D/g, "")), exp = (P, r, n) => (P * r) / (1 - (1 + r) ** -n); await p.waitForTimeout(500);
    ok(Math.abs((await pay()) - exp(1.62e9 * 0.7, 0.015, 60)) < 2, "калькулятор: значения по умолчанию"); await p.locator("#c-months").focus(); await p.keyboard.press("ArrowLeft"); await p.locator("#c-rate").focus(); await p.keyboard.press("ArrowRight"); await p.locator("#c-downPct").focus(); await p.keyboard.press("ArrowRight");
    ok(Math.abs((await pay()) - exp(1.62e9 * 0.65, 0.185 / 12, 54)) < 2, "калькулятор: после смены с клавиатуры"); await p.keyboard.press("Escape"); await p.waitForTimeout(500); ok((await p.locator("dialog").count()) === 0 && (await p.evaluate("document.activeElement.textContent")) === "Рассчитать", "Esc закрывает, фокус вернулся");
    await p.goBack(); await p.waitForTimeout(1800); ok((await mode()) === "car" && (await hash()) === "#senna", "«Назад» возвращает на прошлый экран"); await p.goBack(); await p.waitForTimeout(1600); ok((await mode()) === "row" && (await p.evaluate("room.studio")) === 0, "«Назад» возвращает в ряд");
    ok(await p.evaluate("room.cars.every((c,i)=>Math.abs(c.roll)<1e-6 && c.group.position.y===0)"), "машины на своих местах");
    // каталог
    await p.getByRole("button", { name: "Трек", exact: true }).click(); ok((await p.locator(".card").count()) === 2, "фильтр «Трек»: 2"); await p.getByRole("button", { name: "Гиперкары" }).click(); ok((await p.locator(".card").count()) === 3, "фильтр «Гиперкары»: 3"); await p.getByRole("button", { name: "Все", exact: true }).click(); await p.locator(".sort select").selectOption("strong"); ok((await p.locator(".card").first().innerText()).includes("Chiron"), "сортировка по мощности");
    const card = p.locator(".card").nth(1); await card.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(600); ok(await p.locator("dialog").isVisible(), "карточка раскрылась"); await p.mouse.click(20, 450); await p.waitForTimeout(500); ok((await p.locator("dialog").count()) === 0 && (await card.evaluate((e) => e === document.activeElement)), "нажатие мимо закрывает, фокус на карточке");
    await card.click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Открыть в 3D" }).click(); await p.waitForTimeout(2600); ok((await mode()) === "studio" && (await p.evaluate("scrollY")) < 5, "«Открыть в 3D» ведёт в студию");
    // форма
    await p.locator(".booking button").click(); ok((await p.locator(".booking .err").count()) === 3 && (await p.evaluate("document.activeElement.id")) === "b-name", "пустая форма: 3 ошибки, фокус на первой"); await p.fill("#b-name", "Аян"); await p.fill("#b-phone", "123"); await p.fill("#b-day", "2020-01-01"); await p.locator(".booking button").click(); console.log("      ", (await p.locator(".booking .err").allInnerTexts()).join(" | ")); await p.fill("#b-phone", "+7 701 234 56 78"); await p.fill("#b-day", "2030-05-01"); const req = []; p.on("request", (r) => req.push(r.method())); await p.locator(".booking button").click(); ok((await p.locator(".form-note").innerText()).includes("заполнена верно") && !req.includes("POST"), "верная форма: сообщение, ничего не отправлено");
    ok(p.log.length === 0, "консоль пустая", p.log.slice(0, 3).join(" || "));
    const q = await open(1440, 900, "chiron/studio", "debug", { reducedMotion: "reduce" }); await q.waitForTimeout(300); await q.getByRole("button", { name: "Сбоку" }).click(); await q.waitForTimeout(60); ok((await q.evaluate("room.flight")) === null && Math.abs((await q.evaluate("room.shot.pitch")) - 0.06) < 0.01, "reduced-motion: ракурс сразу, прямой адрес работает");
  },
  async layout() {
    await Promise.all([[320, 640], [375, 812], [768, 1024], [812, 375], [1440, 900], [1920, 1080]].map(async ([w, h]) => {
      const p = await open(w, h); const out = [];
      for (const hs of ["", "corvette", "vulcan/studio"]) {
        await p.evaluate((x) => { history.pushState(null, "", x ? "#" + x : location.pathname + location.search); dispatchEvent(new PopStateEvent("popstate")); }, hs); await p.waitForTimeout(2300);
        out.push(...await p.evaluate((name) => {
          const r = [], W = document.documentElement.clientWidth, vis = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest("[inert]"); if (document.documentElement.scrollWidth > W) r.push(name + ": страница шире экрана " + document.documentElement.scrollWidth);
          const els = [...document.querySelectorAll("a,button,input:not([type=radio]),select,h1,h2,h3,dd,dt,p,li,legend,label")].filter(vis);
          for (const e of els) { const b = e.getBoundingClientRect(); if (b.width && !e.classList.contains("sr") && !e.closest(".sr") && (b.left < -1 || b.right > W + 1)) r.push(`${name}: вылезает ${e.tagName} «${e.textContent.slice(0, 24)}»`); if (e.scrollWidth > e.clientWidth + 2 && ["BUTTON", "DD", "H1", "H2"].includes(e.tagName) && !e.classList.contains("sr")) r.push(`${name}: не влезает текст «${e.textContent.slice(0, 24)}»`); }
          const act = els.filter((e) => ["A", "BUTTON", "SELECT", "H1"].includes(e.tagName)), bx = act.map((e) => e.getBoundingClientRect());
          for (let i = 0; i < act.length; i++) { const a = bx[i]; if (act[i].matches("button,select,input,.btn") && (a.height < 43.5 || (a.width < 43.5 && !act[i].closest(".ticks")))) r.push(`${name}: мелкая кнопка «${act[i].textContent.slice(0, 20)}» ${a.width | 0}×${a.height | 0}`); for (let j = i + 1; j < act.length; j++) { const c = bx[j]; if (!act[i].contains(act[j]) && !act[j].contains(act[i]) && Math.min(a.right, c.right) - Math.max(a.left, c.left) > 2 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 2) r.push(`${name}: перекрытие «${act[i].textContent.slice(0, 18)}» и «${act[j].textContent.slice(0, 18)}»`); } }
          return [...new Set(r)];
        }, hs || "ряд"));
      }
      ok(out.length === 0, `${w}×${h}`, out.slice(0, 8).join("; "));
    }));
  },
  async load() {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }), p = await c.newPage(), cdp = await c.newCDPSession(p); let bytes = 0; const by = {};
    await cdp.send("Network.enable"); const url = {}; cdp.on("Network.responseReceived", (e) => (url[e.requestId] = e.response.url)); cdp.on("Network.loadingFinished", (e) => { bytes += e.encodedDataLength; const k = (url[e.requestId] || "").split("?")[0].split(".").pop().slice(0, 6); by[k] = (by[k] || 0) + e.encodedDataLength; });
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 75e4 / 8 }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await p.addInitScript(() => { window.__m = { cls: 0 }; new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__m.lcp = [Math.round(e.startTime), e.element?.tagName]))).observe({ type: "largest-contentful-paint", buffered: true }); new PerformanceObserver((l) => l.getEntries().forEach((e) => e.hadRecentInput || (window.__m.cls += e.value))).observe({ type: "layout-shift", buffered: true }); });
    await p.goto(base, { waitUntil: "commit" }); await p.waitForSelector("h1"); await p.waitForFunction("document.querySelector('#salon').dataset.gl==='ready'", null, { timeout: 70000 }); const t3d = await p.evaluate("Math.round(performance.now())"); await p.waitForTimeout(500);
    const m = await p.evaluate("({...window.__m, fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0].startTime)})");
    ok(m.fcp < 2500, "текст виден", `FCP ${m.fcp} мс, LCP ${m.lcp}`); ok(m.cls <= 0.1, "сдвиг", m.cls.toFixed(4)); ok(bytes < 7e6, "первый экран с 3D", (bytes / 1e6).toFixed(2) + " МБ за " + t3d + " мс " + JSON.stringify(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round(v / 1024)]))));
  },
  async touch() {
    const p = await open(390, 844, "", "debug", { hasTouch: true, isMobile: true }), cdp = await p.context().newCDPSession(p), swipe = async (dx, dy) => { const send = (type, k) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: 200 + dx * k, y: 400 + dy * k }] }); await send("touchStart", 0); for (let k = 0.05; k <= 1; k += 0.05) { await send("touchMove", k); await p.waitForTimeout(10); } await send("touchEnd"); await p.waitForTimeout(900); };
    await p.waitForTimeout(1500); await swipe(-170, 0); ok((await p.evaluate("room.rowTo")) === 4, "смахивание листает на одну машину"); await swipe(0, -300); ok((await p.evaluate("scrollY")) > 150, "вертикальный жест прокручивает страницу"); await p.evaluate("scrollTo({top:0,behavior:'instant'})");
    await p.touchscreen.tap(195, 420); await p.waitForTimeout(1800); ok((await p.evaluate("location.hash")) === "#chiron", "касание машины: подъезд"); await p.getByRole("button", { name: "Смотреть машину" }).tap(); await p.waitForTimeout(1900); const y = await p.evaluate("room.free.yaw"); await swipe(150, 0); ok((await p.evaluate("room.free.yaw")) !== y, "вращение пальцем"); await swipe(0, -250); ok((await p.evaluate("scrollY")) > 100, "в студии страница тоже прокручивается"); ok(p.log.length === 0, "консоль пустая", p.log.join("|"));
  },
  async weak() { // программный рендер вместо видеокарты: чёткость должна упасть сама
    const s = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await s.newPage({ viewport: { width: 640, height: 400 } }); await p.goto(base + "/?debug"); await p.waitForFunction("window.room", null, { timeout: 45000 }); for (let i = 0; i < 12; i++) { await p.evaluate(`room.setIndex(${i % 7})`); await p.waitForTimeout(700); } const st = await p.evaluate("room.stats()"); ok(st.level > 0, "чёткость снижена", JSON.stringify(st)); await s.close();
  },
  async nogl() {
    const p = await open(1440, 900, "", "nogl"); await p.waitForTimeout(600); ok((await p.getAttribute("#salon", "data-gl")) === "off", "без WebGL: снимки"); await p.locator(".card").nth(4).click(); await p.waitForTimeout(500); await p.getByRole("button", { name: "Открыть в 3D" }).click(); await p.waitForTimeout(900); ok((await p.locator(".still").getAttribute("src")).endsWith("/shots/studio-chiron.webp"), "студия показывает снимок"); await p.getByRole("button", { name: "Рассчитать" }).click(); ok(await p.locator("dialog").isVisible(), "калькулятор работает"); ok(p.log.length === 0, "консоль пустая", p.log.join("|"));
  },
  async perf() {
    const p = await open(1920, 1080), seg = async (name, f, ms) => { await p.evaluate("room.times.length=0"); await f(); await p.waitForTimeout(ms); const t = await p.evaluate("room.times.slice()"), s = [...t].sort((a, b) => a - b), avg = t.reduce((a, b) => a + b, 0) / t.length; ok(s.at(-1) <= 50 && avg < 17.5, name.padEnd(26), `${(1000 / avg).toFixed(0)} к/с, p99 ${s[(s.length * 0.99) | 0].toFixed(1)}, худший ${s.at(-1).toFixed(1)} мс, кадров ${t.length}`); };
    await p.waitForTimeout(300); await seg("включение света", async () => {}, 2300);
    await seg("ряд: листание", async () => { for (let i = 0; i < 3; i++) { await p.getByRole("button", { name: "Следующая машина" }).click(); await p.waitForTimeout(450); } }, 900);
    await seg("первый подъезд + полная", async () => { await p.locator(".label").click(); }, 2400);
    await seg("гараж → студия", async () => { await p.getByRole("button", { name: "Смотреть машину" }).click(); }, 2000);
    await seg("ракурсы", async () => { for (const n of ["Сзади", "Сверху", "Сбоку"]) { await p.getByRole("button", { name: n, exact: true }).click(); await p.waitForTimeout(1000); } }, 800);
    await seg("смена машины в студии", async () => { await p.locator(".pick select").selectOption("senna"); }, 2600);
    await seg("вращение мышью", async () => { await p.mouse.move(400, 500); await p.mouse.down(); for (let i = 0; i < 60; i++) { await p.mouse.move(400 + i * 8, 500 + Math.sin(i / 8) * 30); await p.waitForTimeout(16); } await p.mouse.up(); }, 700);
    await seg("студия → гараж → ряд", async () => { await p.getByRole("button", { name: "В гараж" }).click(); await p.waitForTimeout(1500); await p.getByRole("button", { name: "Вернуться в ряд" }).click(); }, 1700);
    console.log("      ", JSON.stringify(await p.evaluate("room.stats()"))); ok(p.log.length === 0, "консоль пустая", p.log.slice(0, 2).join("|"));
  },
};
try { await S[part](); } catch (e) { bad++; console.log("FAIL ", part, e.message.slice(0, 700)); }
await b.close(); console.log(`== ${part}: ${bad ? bad + " не прошло" : "всё прошло"}`); process.exit(bad ? 1 : 0);
