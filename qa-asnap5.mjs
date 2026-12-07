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
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");

  /*
   * Read the model through the SOURCE the app compiles: both objects state
   * their coordinates there, which is the one place both are visible.
   */
  await page.getByRole("tab", { name: "Source" }).click();
  await page.waitForTimeout(800);

  const sourceAfterLine = await page.evaluate(() => {
    const pre = document.querySelector(
      ".drawing-source-editor pre, .drawing-source-editor textarea",
    );
    return (pre?.value ?? pre?.textContent ?? "").replace(/\s+/g, " ");
  });

  await page.getByRole("tab", { name: "Features" }).click();
  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 30000 });
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  // Hover 6 px right and 5 px below the line's start, then click there.
  await page.mouse.move(p1.x + 6, p1.y + 5);
  await page.waitForTimeout(500);
  const hoverMessage = await page.evaluate(() =>
    document.getElementById("drawingToolMessage")?.textContent?.trim(),
  );
  await page.mouse.click(p1.x + 6, p1.y + 5);
  await page.waitForTimeout(1500);

  await page.getByRole("tab", { name: "Source" }).click();
  await page.waitForTimeout(1000);

  const sourceAfterNote = await page.evaluate(() => {
    const pre = document.querySelector(
      ".drawing-source-editor pre, .drawing-source-editor textarea",
    );
    return (pre?.value ?? pre?.textContent ?? "").replace(/\s+/g, " ");
  });

  const coords = (text) =>
    [...text.matchAll(/\((-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)\)/g)].map(
      (m) => `${m[1]},${m[2]}`,
    );

  return {
    hoverMessage,
    lineCoords: coords(sourceAfterLine).slice(0, 4),
    allCoords: coords(sourceAfterNote).slice(0, 6),
  };
}
