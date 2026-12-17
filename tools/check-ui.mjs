import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const files = new Set(["index.html", "app.js", "styles.css", "ledger.js"]);
const types = { html: "text/html", js: "text/javascript", css: "text/css" };
const live = process.argv.includes("--live");
const screenshots = process.argv.includes("--screenshots");
const server = createServer(async (req, res) => {
  const name = req.url.split("?")[0].slice(1) || "index.html";
  if (!files.has(name)) return res.writeHead(404).end();
  try {
    const body = await readFile(new URL("../docs/" + name, import.meta.url));
    res.writeHead(200, { "Content-Type": types[name.split(".").pop()] + "; charset=utf-8" });
    res.end(body);
  } catch {
    res.writeHead(500).end();
  }
});

const browser = await chromium.launch(process.env.CHROME ? { channel: "chrome" } : {});
try {
  if (!live) await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const url = live ? "https://phonghoccode2711.github.io/split-ledger/" : "http://127.0.0.1:" + server.address().port + "/";
  for (const width of [1280, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: width === 1280 ? 760 : 860 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", res => { if (res.status() >= 400) errors.push(res.url()); });
    await page.goto(url);
    await exercise(page);
    assert.deepEqual(errors, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.close();
    console.log("PASS split-ledger", width + "px", live ? "GitHub Pages" : "local");
  }
} finally {
  await browser.close();
  if (server.listening) server.close();
}

async function capture(page, name) {
  if (!screenshots || page.viewportSize().width !== 1280) return;
  await page.mouse.move(0, 0);
  const path = fileURLToPath(new URL("../screenshots/" + name + ".png", import.meta.url));
  await page.screenshot({ path, animations: "disabled" });
}

async function exercise(page) {
  const clean = s => s.replace(/\s/g, "");
  const text = selector => page.locator(selector).innerText();
  const checkDialog = async () => assert.ok(await page.locator("dialog[open]").evaluate(
    dialog => dialog.scrollWidth <= dialog.clientWidth && dialog.getBoundingClientRect().right <= innerWidth));
  const original = await text("#total");
  await capture(page, "ledger");
  await page.click("#compare");
  await page.click("#example-plan");
  await checkDialog();
  assert.equal(await page.locator("#greedy-plan .payment").count(), 4);
  assert.equal(await page.locator("#optimal-plan .payment").count(), 3);
  assert.match(await text("#comparison-summary"), /Save 1 transfer/);
  await capture(page, "comparison");
  await page.click("#own-plan");
  assert.match(await text("#comparison-summary"), /Da Lat weekend/);
  await page.keyboard.press("Escape");
  assert.equal(await text("#total"), original);
  await page.click("#new-expense");
  await page.fill('[name="title"]', "Trip");
  await page.fill('[name="amount"]', "120001");
  await page.locator("#participants [value=vy]").uncheck();
  await checkDialog();
  assert.deepEqual((await page.locator(".person-share").allTextContents()).map(clean), ["40.001₫", "40.000₫", "40.000₫", ""]);
  await page.fill('[name="amount"]', "0");
  assert.deepEqual(await page.locator(".person-share").allTextContents(), ["", "", "", ""]);
  await page.fill('[name="amount"]', "120001");
  await page.click("#expense-form [type=submit]");
  await page.reload();
  assert.equal(clean(await text("#total")), "2.685.001₫");
  await page.getByRole("button", { name: "Edit Trip" }).click();
  assert.equal(clean(await page.locator(".person-share").first().textContent()), "40.001₫");
  await page.click("#delete-expense");
  await page.click("#confirm-delete");
  assert.equal(await text("#total"), original);
  await page.click("#group-settings");
  await page.click("#fresh-group");
  await page.click("#replace-group");
  await page.click("#compare");
  assert.match(await text("#comparison-summary"), /No payments/);
  await checkDialog();
  await page.goto(page.url() + "#five-friends");
  await page.reload();
  await checkDialog();
  assert.match(await text("#comparison-summary"), /Save 1 transfer/);
  await page.getByRole("button", { name: "Close comparison" }).click();
  assert.equal(clean(await text("#total")), "0₫");
}
