export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 240000 });
  await page.waitForTimeout(4000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 60000 });
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(800);

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();

  await page.mouse.click(b.x + b.width * 0.35, b.y + b.height * 0.35);
  await page.waitForTimeout(1500);

  const opened = await page.evaluate(() => ({
    boxes: document.querySelectorAll(".drawing-note-entry").length,
    canvasChildren: [...document.querySelector(".drawing-canvas").children].map(
      (c) =>
        c.tagName + "." + String(c.className?.baseVal ?? c.className ?? ""),
    ),
    objects: window.enggDrawingState?.state?.objects?.map(
      (o) => o.type + ":" + (o.annotateKind ?? ""),
    ),
    tool: window.enggDrawingState?.state?.activeTool,
  }));

  // Zoom ONCE via the keyboard-free path: set the camera through the UI control.
  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(1500);

  const zoomed = await page.evaluate(() => ({
    boxes: document.querySelectorAll(".drawing-note-entry").length,
    canvasChildren: [...document.querySelector(".drawing-canvas").children].map(
      (c) =>
        c.tagName + "." + String(c.className?.baseVal ?? c.className ?? ""),
    ),
    objects: window.enggDrawingState?.state?.objects?.map(
      (o) => o.type + ":" + (o.annotateKind ?? ""),
    ),
    tool: window.enggDrawingState?.state?.activeTool,
    text: window.enggDrawingState?.state?.objects?.[0]?.text,
  }));

  return { opened, zoomed };
}
