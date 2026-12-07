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

  // Count the children of the canvas before and after the zoom.
  const before = await page.evaluate(() => {
    const canvasEl = document.querySelector(".drawing-canvas");
    const host = document.querySelector(".drawing-note-entry");

    // Mark the box so we can tell "removed" from "re-created".
    host.dataset.probe = "original";

    return {
      canvasChildren: [...canvasEl.children].map(
        (c) =>
          `${c.tagName}.${(c.className?.baseVal ?? c.className ?? "").toString().slice(0, 40)}`,
      ),
      boxParent:
        host.parentElement === canvasEl
          ? "canvas"
          : host.parentElement?.className,
      boxMarked: host.dataset.probe,
    };
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(700);

  const after = await page.evaluate(() => {
    const canvasEl = document.querySelector(".drawing-canvas");
    const host = document.querySelector(".drawing-note-entry");

    return {
      canvasChildren: [...canvasEl.children].map(
        (c) =>
          `${c.tagName}.${(c.className?.baseVal ?? c.className ?? "").toString().slice(0, 40)}`,
      ),
      boxPresent: Boolean(host),
      boxIsOriginal: host?.dataset.probe === "original",
      zoom: document.getElementById("drawingZoomValue").value,
    };
  });

  return { before, after };
}
