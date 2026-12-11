export default async function run(page, ui) {
  const log = [];
  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  const clickAt = async (fx, fy) => {
    await page.mouse.click(box.x + box.width * fx, box.y + box.height * fy);
    await page.waitForTimeout(120);
  };
  const dragAt = async (x1, y1, x2, y2) => {
    await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, {
      steps: 8,
    });
    await page.mouse.up();
    await page.waitForTimeout(150);
  };
  const clickButton = async (name) => {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(120);
  };

  // Two crossing lines (a horizontal and a vertical) on the canvas.
  await clickButton("Line");
  await dragAt(0.3, 0.4, 0.65, 0.4);
  await dragAt(0.475, 0.25, 0.475, 0.6);

  await clickButton("ANNOTATE");
  const annotateButtons = await page
    .locator("button")
    .evaluateAll((bs) => bs.map((b) => b.textContent.trim()).filter(Boolean));
  log.push({ annotateButtons });

  // Arm the angle tool.
  const angleBtn = page.getByRole("button", { name: /^Angle$/ });
  if ((await angleBtn.count()) === 0) {
    return { error: "no Angle button", annotateButtons };
  }
  await angleBtn.click();
  await page.waitForTimeout(150);

  const read = () =>
    page.evaluate(() => {
      const status = document.querySelector(
        ".toolbar-status, .tool-message, #toolMessage, .toolbar-message",
      );
      const dims = document.querySelectorAll(
        ".drawing-dimension, [class*=dimension]",
      ).length;
      return { statusText: status ? status.textContent.trim() : null, dims };
    });

  // Click line 1 (left part of the horizontal) and line 2 (top part of vertical).
  await clickAt(0.35, 0.4);
  log.push({ afterFirst: await read() });
  await clickAt(0.475, 0.3);
  log.push({ afterSecond: await read() });

  return { canvas: { width: box.width, height: box.height }, log, errors: [] };
}
