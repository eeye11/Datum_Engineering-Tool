export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  // A line to snap to.
  await page.getByRole("button", { name: "GEOMETRY" }).click();
  await page.waitForTimeout(500);
  await page.locator('[data-tool-id="line"]').click();
  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();
  const p1 = { x: b.x + b.width * 0.3, y: b.y + b.height * 0.35 };
  const p2 = { x: b.x + b.width * 0.65, y: b.y + b.height * 0.35 };
  await page.mouse.click(p1.x, p1.y);
  await page.waitForTimeout(200);
  await page.mouse.click(p2.x, p2.y);
  await page.waitForTimeout(400);
  await page.keyboard.press("Escape");

  // Arm the Note tool and hover a few pixels off the line's END - it must snap.
  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(500);
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(300);

  await page.mouse.move(p1.x + 5, p1.y + 4);
  await page.waitForTimeout(400);

  const nearEnd = await page.evaluate(() => ({
    snapMarkers: document.querySelectorAll(
      ".drawing-snap-marker, [class*='snap']",
    ).length,
    message: document.getElementById("drawingToolMessage")?.textContent?.trim(),
    inference: document.querySelectorAll(
      "[class*='inference'], [class*='guide']",
    ).length,
  }));

  // And hover well away from the line, expecting grid snap feedback.
  await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.7);
  await page.waitForTimeout(400);

  const onGrid = await page.evaluate(() => ({
    message: document.getElementById("drawingToolMessage")?.textContent?.trim(),
    coords: document.getElementById("drawingCoordinates")?.textContent?.trim(),
  }));

  await page.screenshot({ path: "annotate-snap.png" });

  return { nearEnd, onGrid };
}
