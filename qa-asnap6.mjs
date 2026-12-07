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

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 30000 });
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  await page.mouse.move(p1.x + 6, p1.y + 5);
  await page.waitForTimeout(500);
  const hover = await page.evaluate(() =>
    document.getElementById("drawingToolMessage")?.textContent?.trim(),
  );
  await page.mouse.click(p1.x + 6, p1.y + 5);
  await page.waitForTimeout(1500);

  /*
   * The note's own Features tab shows its Position, and the line's shows its
   * start - so both numbers are read from the panel, which is the model.
   */
  await page.getByRole("tab", { name: "Features" }).click();
  await page.waitForTimeout(900);

  const fields = await page.evaluate(() =>
    [...document.querySelectorAll("#drawingFeatures [data-feature-field]")].map(
      (el) => ({
        field: el.dataset.featureField,
        value: el.value ?? el.textContent?.trim(),
      }),
    ),
  );

  const heading = await page.evaluate(() =>
    document
      .querySelector(".dfp-header-type, .dfp-header-name")
      ?.textContent?.trim(),
  );

  await page.screenshot({ path: "snap-placement.png" });

  return { hover, heading, fields: fields.slice(0, 12) };
}
