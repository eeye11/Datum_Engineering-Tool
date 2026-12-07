export default async function run(page) {
  await page.waitForTimeout(3000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(800);
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  const beforeOpen = await page.evaluate(
    () => window.__cameraListenerCount?.() ?? null,
  );

  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.45);
  await page.waitForTimeout(900);

  const afterOpen = await page.evaluate(
    () => window.__cameraListenerCount?.() ?? null,
  );

  // Does the canvas actually replace its children on redraw?
  const probe = await page.evaluate(() => {
    const canvasEl = document.querySelector(".drawing-canvas");
    const children = [...canvasEl.children].map(
      (c) => c.tagName + "." + c.className,
    );
    const host = document.querySelector(".drawing-note-entry");
    return { children, hostParent: host?.parentElement?.className ?? null };
  });

  return { beforeOpen, afterOpen, probe };
}
