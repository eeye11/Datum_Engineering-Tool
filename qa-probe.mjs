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

  const probe = () =>
    page.evaluate(() => ({
      box: Boolean(document.querySelector(".drawing-note-entry")),
      activeTool: window.enggDrawingState?.state?.activeTool,
      zoom: document.getElementById("drawingZoomValue").value,
      cameraZoom: window.enggDrawingState?.state?.camera?.zoom,
      boxLeft:
        document.querySelector(".drawing-note-entry")?.style.left ?? null,
      boxTop: document.querySelector(".drawing-note-entry")?.style.top ?? null,
    }));

  const start = await probe();

  // (a) change the camera directly - no button, no click
  const direct = await page.evaluate(() => {
    const state = window.enggDrawingState?.state;
    state.camera.zoom = 1.2;
    window.enggRenderer?.renderCurrentDrawing?.();
    return true;
  });
  await page.waitForTimeout(400);
  const afterDirect = await probe();

  return { start, direct, afterDirect };
}
