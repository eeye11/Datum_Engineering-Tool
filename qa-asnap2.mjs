export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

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

  // Place a NOTE a few pixels off the line's start; it must land exactly on it.
  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(500);
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(300);

  await page.mouse.move(p1.x + 6, p1.y + 5);
  await page.waitForTimeout(400);
  await page.mouse.click(p1.x + 6, p1.y + 5);
  await page.waitForTimeout(900);

  const placed = await page.evaluate(() => {
    const https = document.querySelectorAll("*");
    void https;
    const svg = document.querySelector(".drawing-overlay, .drawing-canvas svg");
    return {
      // The note's committed placement, read from the source the app compiles.
      source: (
        document.querySelector(
          ".drawing-source-editor textarea, .drawing-source-editor pre",
        )?.textContent || ""
      )
        .replace(/\s+/g, " ")
        .slice(0, 400),
      overlayTexts: svg
        ? [...svg.querySelectorAll("text")]
            .map((t) => (t.textContent || "").trim())
            .slice(0, 6)
        : [],
    };
  });

  return placed;
}
