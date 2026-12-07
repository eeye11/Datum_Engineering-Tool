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
  await page.waitForTimeout(300);

  const read = () =>
    page.evaluate(() => {
      const host = document.querySelector(".drawing-note-entry");
      const canvasEl = document.querySelector(".drawing-canvas");
      return {
        zoom: document.getElementById("drawingZoomValue").value,
        boxes: document.querySelectorAll(".drawing-note-entry").length,
        inLayer: host?.parentElement?.className ?? null,
        left: host?.style.left ?? null,
        top: host?.style.top ?? null,
        width: host?.style.getPropertyValue("--note-width") ?? null,
        value: host?.querySelector("textarea")?.value ?? null,
        canvasChildren: [...canvasEl.children].map(
          (c) =>
            c.tagName + "." + String(c.className?.baseVal ?? c.className ?? ""),
        ),
      };
    });

  const before = await read();

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(700);
  const after1 = await read();

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(700);
  const after2 = await read();

  await page.screenshot({ path: "zoom-final.png" });

  return { before, after1, after2 };
}
