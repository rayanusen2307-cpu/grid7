// node tools/shoot.mjs <url> <папка> <сценарий...>  сценарий: имя|ширинаxвысота|хеш|js|ждать|query
import { chromium } from "playwright-core";
const [base, out, ...jobs] = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--force-color-profile=srgb"] });
const run = async (j) => {
  const [name, size, hash = "", js = "", wait = "0", query = "debug"] = j.split("|"), [w, h] = size.split("x").map(Number);
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 900 });
  p.on("console", (m) => ["error", "warning"].includes(m.type()) && console.log(name, m.type(), m.text().slice(0, 900))); p.on("pageerror", (e) => console.log(name, "PAGEERROR", e.message));
  await p.goto(`${base}/?${query}${hash ? "#" + hash : ""}`);
  if (!query.includes("nogl")) { await p.waitForFunction("window.room", null, { timeout: 20000 }); await p.waitForTimeout(400); await p.evaluate("room.settle()"); }
  await p.waitForTimeout(700); if (js) { const r = await p.evaluate(js); if (r !== undefined) console.log(name, JSON.stringify(r)); } await p.waitForTimeout(Number(wait));
  await p.screenshot({ path: `${out}/${name}.png` }); await p.close();
};
const q = [...jobs]; await Promise.all([0, 1].map(async () => { while (q.length) { const j = q.shift(); try { await run(j); } catch (e) { console.log(j.split("|")[0], "ERR", e.message.slice(0, 300)); } } })); await b.close();
