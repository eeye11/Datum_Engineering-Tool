export default async function run(page) {
export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  await page.getByRole("button", { name: "GEOMETRY" }).click();
  await page.waitForTimeout(600);
  await page.locator('[data-tool-id="line"]').click();

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();
  const p1 = { x: b.x + b.width * 0.4, y: b.y + b.height * 0.25 };
  const p2 = { x: b.x + b.width * 0.4, y: b.y + b.height * 0.65 };

  await page.mouse.click(p1.x, p1.y);
  await page.waitForTimeout(250);
  await page.mouse.click(p2.x, p2.y);
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(600);
  await page.locator('[data-tool-id="dimension"]').click();

  await page.mouse.click(p1.x, p1.y);
  await page.waitForTimeout(350);
  await page.mouse.click(p2.x, p2.y);
  await page.waitForTimeout(350);
  await page.mouse.move(p1.x + 70, (p1.y + p2.y) / 2);
  await page.waitForTimeout(500);

  return page.evaluate(() => {
    const g = document.querySelector(".drawing-dimension-preview");
    return {
      message: document
        .getElementById("drawingToolMessage")
        ?.textContent?.trim(),
      lines: g
        ? [...g.querySelectorAll("line")].map((l) => [
            Math.round(+l.getAttribute("x1")),
            Math.round(+l.getAttribute("y1")),
            Math.round(+l.getAttribute("x2")),
            Math.round(+l.getAttribute("y2")),
          ])
        : null,
    };
  });
}
