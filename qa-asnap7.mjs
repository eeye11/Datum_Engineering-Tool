export default async function run(page) {
  await page.waitForSelector(".drawing-canvas", { timeout: 90000 });
  await page.getByRole("button", { name: "GEOMETRY" }).click();
  await page.waitForSelector('[data-tool-id="line"]', { timeout: 30000 });

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();
  const p1 = { x: b.x + b.width * 0.3, y: b.y + b.height * 0.35 };
  const p2 = { x: b.x + b.width * 0.65, y: b.y + b.height * 0.35 };

  await page.mouse.click(p1.x, p1.y);
  await page.waitForTimeout(300);
  await page.mouse.click(p2.x, p2.y);
  await page.waitForTimeout(700);
  await page.keyboard.press("Escape");

  /* Record the snap the app reports for this exact hover. */
  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 30000 });
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  const snapshots = [];

  for (const [dx, dy] of [
    [6, 5],
    [0, 0],
    [4, -3],
  ]) {
    await page.mouse.move(p1.x + dx, p1.y + dy);
    await page.waitForTimeout(350);

    snapshots.push(
      await page.evaluate(
        ({ dx, dy }) => ({
          offset: `${dx},${dy}`,
          message: document
            .getElementById("drawingToolMessage")
            ?.textContent?.trim(),
          coords: document
            .getElementById("drawingCoordinates")
            ?.textContent?.trim(),
          indicator: document.querySelectorAll(
            ".drawing-snap-indicator, .drawing-snap-marker, [class*='snap-indicator']",
          ).length,
          guides: document.querySelectorAll(
            "[class*='inference'], [class*='guide']",
          ).length,
        }),
        { dx, dy },
      ),
    );
  }

  return snapshots;
}
