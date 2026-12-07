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

  await page.evaluate(() => {
    window.__canvas = document.querySelector(".drawing-canvas");
    window.__area = document.querySelector(".drawing-canvas-area");
    window.__areaHTML = window.__area.innerHTML.length;

    const area = window.__area;
    const original = Node.prototype.removeChild;

    window.__areaRemovals = [];
    Node.prototype.removeChild = function (child) {
      if (this === area) {
        window.__areaRemovals.push(
          child.tagName +
            "." +
            String(child.className?.baseVal ?? child.className ?? ""),
        );
      }
      return original.call(this, child);
    };
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);

  return page.evaluate(() => {
    const canvasNow = document.querySelector(".drawing-canvas");
    return {
      canvasSame: canvasNow === window.__canvas,
      areaRemovals: window.__areaRemovals,
      areaChildCount: document.querySelector(".drawing-canvas-area")?.children
        .length,
      areaChildTags: [
        ...(document.querySelector(".drawing-canvas-area")?.children ?? []),
      ].map(
        (c) =>
          c.tagName + "." + String(c.className?.baseVal ?? c.className ?? ""),
      ),
      canvasIsInDocument: document.contains(window.__canvas),
      boxes: document.querySelectorAll(".drawing-note-entry").length,
    };
  });
}
