export default async function run(page) {
  await page.waitForTimeout(3000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(800);
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  const centre = { x: box.x + box.width * 0.4, y: box.y + box.height * 0.45 };

  /* Watch from BEFORE the click that opens the box. */
  await page.evaluate(() => {
    window.__trace = [];
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.removedNodes) {
          if (n.nodeType === 1 && n.classList?.contains("drawing-note-entry")) {
            window.__trace.push(
              "box removed @ " + performance.now().toFixed(0),
            );
          }
        }
        for (const n of r.addedNodes) {
          if (n.nodeType === 1 && n.classList?.contains("drawing-note-entry")) {
            window.__trace.push("box added @ " + performance.now().toFixed(0));
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });

  await page.mouse.click(centre.x, centre.y);
  await page.waitForTimeout(700);
  await page.keyboard.type("Typed words");

  const beforeZoom = await page.evaluate(() => {
    const el = document.querySelector(".drawing-note-entry");
    return {
      present: Boolean(el),
      trace: window.__trace.slice(),
      focused: document.activeElement?.tagName,
      value: el?.querySelector("textarea")?.value ?? null,
      activeTool: window.enggDrawingState?.state?.activeTool,
    };
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(600);

  const afterZoom = await page.evaluate(() => ({
    present: Boolean(document.querySelector(".drawing-note-entry")),
    trace: window.__trace.slice(),
    activeTool: window.enggDrawingState?.state?.activeTool,
    zoom: document.getElementById("drawingZoomValue").value,
  }));

  return { beforeZoom, afterZoom };
}
