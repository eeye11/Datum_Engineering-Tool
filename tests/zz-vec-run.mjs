/* TEMPORARY - probe the Polar and Angular Vector tools end to end. */
import { chromium } from "@playwright/test";

const url = process.argv[2] || "http://localhost:5173/";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message.slice(0, 300)));

await page.goto(url);
await page.waitForTimeout(800);

const run = (await import("../tests/zz-vec.mjs")).default;
const result = await run(page);

console.log(JSON.stringify(result, null, 1));
console.log("page errors:", JSON.stringify(errors));
await browser.close();
