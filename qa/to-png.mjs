/* Convert qa/supports-canvas.svg to a PNG through the browser (headless) so it can be looked at. */
import { chromium } from "playwright";
import { pathToFileURL } from "url";
import fs from "fs";

const svg = fs.readFileSync("qa/supports-canvas.svg", "utf8");
const dir = "qa/";
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(
  "qa/supports-canvas.html",
  `<html><body style="margin:0;background:#fff">${svg}</body></html>`,
);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 460 } });
await page.goto(pathToFileURL("qa/supports-canvas.html").href);
await page.screenshot({ path: "qa/supports-canvas.png" });
await browser.close();
console.log("ok");
