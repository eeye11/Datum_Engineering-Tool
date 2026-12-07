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

  const afterLine = await page.evaluate(() => {
    const ids = Object.keys(window);
    return { globals: ids.filter((k) => /engg|state/i.test(k)).slice(0, 10) };
  });

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 30000 });
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  await page.mouse.move(p1.x + 6, p1.y + 5);
  await page.waitForTimeout(400);
  const hover = await page.evaluate(() =>
    document.getElementById("drawingToolMessage")?.textContent?.trim(),
  );
  await page.mouse.click(p1.x + 6, p1.y + 5);
  await page.waitForTimeout(1200);

  return {
    afterLine,
    hover,
    noteBoxes: await page.evaluate(
      () => document.querySelectorAll(".drawing-note-entry").length,
    ),
  };
}
