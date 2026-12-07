export default async function run(page) {
  await page.waitForTimeout(3000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(800);
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.45);
  await page.waitForTimeout(1200);
  await page.keyboard.type("Typed words");

  // Find the module the app really loaded, through Vite's module graph.
  const modUrl = await page.evaluate(() => {
    const scripts = [...document.querySelectorAll("script")].map((s) => s.src);
    return scripts;
  });

  const info = await page.evaluate(async () => {
    const before = {
      boxes: document.querySelectorAll(".drawing-note-entry").length,
      canvasChildren: [
        ...document.querySelector(".drawing-canvas").children,
      ].map(
        (c) =>
          c.tagName + "." + String(c.className?.baseVal ?? c.className ?? ""),
      ),
    };

    return { before };
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);

  const after = await page.evaluate(() => ({
    boxes: document.querySelectorAll(".drawing-note-entry").length,
    canvasChildren: [...document.querySelector(".drawing-canvas").children].map(
      (c) =>
        c.tagName + "." + String(c.className?.baseVal ?? c.className ?? ""),
    ),
    tool: window.enggDrawingState?.state?.activeTool,
    objects: window.enggDrawingState?.state?.objects?.length,
    textEntry: window.enggDrawingState?.state?.textEntryObjectId ?? null,
  }));

  return { modUrl, info, after };
}
