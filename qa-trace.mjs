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

  const events = await page.evaluate(() => {
    window.__trace = [];
    const canvasEl = document.querySelector(".drawing-canvas");

    // Watch the box go away.
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.removedNodes) {
          if (n.nodeType === 1 && n.classList?.contains("drawing-note-entry")) {
            window.__trace.push(
              "box REMOVED at zoom " +
                document.getElementById("drawingZoomValue").value,
            );
          }
        }
      }
    });
    observer.observe(canvasEl, { childList: true, subtree: true });

    // Note whether the armed tool changes.
    let tool = window.enggDrawingState?.state?.activeTool;
    window.__timer = setInterval(() => {
      const now = window.enggDrawingState?.state?.activeTool;
      if (now !== tool) {
        window.__trace.push(`tool ${tool} -> ${now}`);
        tool = now;
      }
    }, 50);

    return "watching";
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(600);

  const after = await page.evaluate(() => {
    clearInterval(window.__timer);
    return {
      trace: window.__trace,
      zoom: document.getElementById("drawingZoomValue").value,
      boxPresent: Boolean(document.querySelector(".drawing-note-entry")),
      activeTool: window.enggDrawingState?.state?.activeTool,
      textEntry: window.enggDrawingState?.state?.textEntryObjectId ?? null,
      selection: [
        ...(window.enggDrawingState?.state?.selection?.selectedObjectIds ?? []),
      ],
    };
  });

  return { events, after };
}
