export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  // Watch element identity at the top of the DOM, from BEFORE the canvas exists.
  await page.evaluate(() => {
    window.__seen = {
      area: document.querySelector(".drawing-canvas-area"),
      panelFeatures: document.getElementById("drawingPanelFeatures"),
      html: document.documentElement,
      body: document.body,
    };
    window.__tracker = new MutationObserver(() => {
      if (!document.contains(window.__seen.area)) window.__seen.areaGone = true;
      if (!document.contains(window.__seen.panelFeatures))
        window.__seen.featuresGone = true;
    });
    window.__tracker.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  });

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 30000 });
  await page.locator('[data-tool-id="note"]').click();

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();

  await page.mouse.click(b.x + b.width * 0.35, b.y + b.height * 0.35);
  await page.waitForSelector(".drawing-note-entry", { timeout: 20000 });
  await page.keyboard.type("Hi");

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);

  return page.evaluate(() => ({
    areaSame:
      document.querySelector(".drawing-canvas-area") === window.__seen.area,
    areaGone: Boolean(window.__seen.areaGone),
    featuresSame:
      document.getElementById("drawingPanelFeatures") ===
      window.__seen.panelFeatures,
    featuresGone: Boolean(window.__seen.featuresGone),
    htmlSame: document.documentElement === window.__seen.html,
    bodySame: document.body === window.__seen.body,
    boxes: document.querySelectorAll(".drawing-note-entry").length,
  }));
}
