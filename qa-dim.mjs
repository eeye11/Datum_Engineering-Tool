export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  // Draw a line so there is something to dimension.
  await page.getByRole("button", { name: "GEOMETRY" }).click();
  await page.waitForTimeout(600);
  await page.locator('[data-tool-id="line"]').click();

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();
  const p1 = { x: b.x + b.width * 0.3, y: b.y + b.height * 0.4 };
  const p2 = { x: b.x + b.width * 0.6, y: b.y + b.height * 0.4 };

  await page.mouse.click(p1.x, p1.y);
  await page.waitForTimeout(200);
  await page.mouse.click(p2.x, p2.y);
  await page.waitForTimeout(400);
  await page.keyboard.press("Escape");

  // Arm Dimension and hover the line.
  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(600);
  await page.locator('[data-tool-id="dimension"]').click();
  await page.waitForTimeout(300);

  await page.mouse.move((p1.x + p2.x) / 2, p1.y);
  await page.waitForTimeout(500);

  const read = () =>
    page.evaluate(() => ({
      previewGroups: document.querySelectorAll(
        ".drawing-dimension-preview, .drawing-dimension-reference",
      ).length,
      inference: document.querySelectorAll(
        ".drawing-inference-line, .drawing-snap-marker",
      ).length,
      svgShapes: document.querySelectorAll(
        ".drawing-canvas svg line, .drawing-canvas svg path",
      ).length,
    }));

  const hover = await read();

  await page.mouse.click((p1.x + p2.x) / 2, p1.y);
  await page.waitForTimeout(400);
  await page.mouse.move((p1.x + p2.x) / 2, p1.y - 60);
  await page.waitForTimeout(500);

  const afterClick = await read();

  await page.screenshot({ path: "dimension-preview.png" });

  return { hover, afterClick };
}
