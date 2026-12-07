export default async function run(page) {
  await page.waitForTimeout(2000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 30000 });
  await page.locator('[data-tool-id="note"]').click();

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();

  await page.mouse.click(b.x + b.width * 0.35, b.y + b.height * 0.35);
  await page.waitForSelector(".drawing-note-entry", { timeout: 20000 });

  await page.evaluate(() => {
    window.__events = [];
    window.__marker = document.createElement("div");
    window.__marker.id = "qa-marker";
    document.querySelector(".drawing-canvas").appendChild(window.__marker);

    const observe = (el, name) => {
      if (!el) return;
      new MutationObserver(() => {
        if (!document.contains(window.__marker)) {
          window.__events.push(name + " changed and marker is gone");
        }
      }).observe(el, { childList: true, subtree: true });
    };

    observe(document.body, "body");
    observe(document.querySelector(".drawing-workspace"), "workspace");
    observe(document.querySelector(".drawing-canvas-area"), "area");
    observe(document.querySelector(".drawing-canvas"), "canvas");
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);

  return page.evaluate(() => ({
    markerSurvived: Boolean(document.getElementById("qa-marker")),
    events: window.__events.slice(0, 8),
    boxPresent: Boolean(document.querySelector(".drawing-note-entry")),
    canvasChildren: [...document.querySelector(".drawing-canvas").children].map(
      (c) =>
        c.tagName + "." + String(c.className?.baseVal ?? c.className ?? ""),
    ),
  }));
}
