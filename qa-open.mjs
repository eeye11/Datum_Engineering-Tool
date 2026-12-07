export default async function run(page) {
  await page.waitForTimeout(3000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(800);
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  const before = await page.evaluate(() => ({
    armed: window.enggDrawingState?.state?.activeTool ?? null,
    objects: window.enggDrawingState?.state?.objects?.length ?? 0,
  }));

  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.45);
  await page.waitForTimeout(1200);

  const after = await page.evaluate(() => {
    const canvasEl = document.querySelector(".drawing-canvas");
    return {
      armed: window.enggDrawingState?.state?.activeTool ?? null,
      objects: window.enggDrawingState?.state?.objects?.map(
        (o) => o.type + ":" + (o.annotateKind ?? ""),
      ),
      canvasChildren: [...canvasEl.children].map(
        (c) =>
          c.tagName + "." + String(c.className?.baseVal ?? c.className ?? ""),
      ),
      boxes: document.querySelectorAll(".drawing-note-entry").length,
      layers: document.querySelectorAll(".drawing-note-entry-layer").length,
      focused:
        document.activeElement?.tagName +
        "." +
        (document.activeElement?.className ?? ""),
    };
  });

  return { before, after };
}
