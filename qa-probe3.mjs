export default async function run(page) {
  await page.waitForTimeout(3000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(800);
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.45);
  await page.waitForTimeout(900);
  await page.keyboard.type("Typed words");
  await page.waitForTimeout(300);

  const beforeZoom = await page.evaluate(() => {
    const state = window.enggDrawingState?.state;
    const canvasEl = document.querySelector(".drawing-canvas");
    return {
      textEntryObjectId: state?.textEntryObjectId ?? null,
      activeTool: state?.activeTool ?? null,
      canvasChildren: [...canvasEl.children].map((c) =>
        (
          c.tagName +
          "." +
          String(c.className?.baseVal ?? c.className ?? "")
        ).slice(0, 46),
      ),
      editorOpen: Boolean(window.enggNoteEditor?.isOpen?.()),
    };
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(700);

  const afterZoom = await page.evaluate(() => {
    const state = window.enggDrawingState?.state;
    const canvasEl = document.querySelector(".drawing-canvas");
    return {
      textEntryObjectId: state?.textEntryObjectId ?? null,
      activeTool: state?.activeTool ?? null,
      canvasChildren: [...canvasEl.children].map((c) =>
        (
          c.tagName +
          "." +
          String(c.className?.baseVal ?? c.className ?? "")
        ).slice(0, 46),
      ),
      editorOpen: Boolean(window.enggNoteEditor?.isOpen?.()),
      zoom: document.getElementById("drawingZoomValue").value,
    };
  });

  return { beforeZoom, afterZoom };
}
