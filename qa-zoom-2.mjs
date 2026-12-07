// Probe: does zoom keep text size, stroke weight and lengths constant on screen?
export default async function run(page) {
  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  const at = (fx, fy) => [box.x + box.width * fx, box.y + box.height * fy];

  // A Line, drawn with two clicks.
  await page
    .getByRole("button", { name: "GEOMETRY" })
    .click()
    .catch(() => {});
  await page.waitForTimeout(200);
  await page
    .locator('[data-tool="line"]')
    .click()
    .catch(() => {});
  await page.waitForTimeout(200);
  await page.mouse.click(...at(0.3, 0.35));
  await page.waitForTimeout(200);
  await page.mouse.click(...at(0.65, 0.6));
  await page.waitForTimeout(600);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // A Note with text.
  await page
    .getByRole("button", { name: "ANNOTATE" })
    .click()
    .catch(() => {});
  await page.waitForTimeout(200);
  await page
    .locator('[data-tool="note"]')
    .click()
    .catch(() => {});
  await page.waitForTimeout(200);
  await page.mouse.click(...at(0.45, 0.75));
  await page.waitForTimeout(600);
  await page.keyboard.type("Sample");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(600);

  const measure = () =>
    page.evaluate(() => {
      const svg = document.querySelector(".drawing-canvas svg");
      if (!svg) return { error: "no svg" };

      const all = [
        ...svg.querySelectorAll("line, path, polyline, polygon, circle, rect"),
      ];

      const stroke = all.find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 4 && el.getAttribute("stroke");
      });

      const texts = [...svg.querySelectorAll("text")].map((el) => {
        const r = el.getBoundingClientRect();
        return {
          t: (el.textContent || "").trim().slice(0, 14),
          w: Math.round(r.width * 10) / 10,
          h: Math.round(r.height * 10) / 10,
          size: el.getAttribute("font-size"),
        };
      });

      return {
        count: all.length,
        shapes: all.length,
        strokeWidthPainted: stroke
          ? getComputedStyle(stroke).strokeWidth
          : null,
        strokeAttr: stroke ? stroke.getAttribute("stroke-width") : null,
        texts,
      };
    });

  const before = await measure();

  for (let i = 0; i < 8; i += 1) {
    await page
      .locator("#drawingZoomIn")
      .click()
      .catch(() => {});
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(800);

  const after = await measure();
  const zoom = await page
    .locator("#drawingZoomValue")
    .inputValue()
    .catch(() => null);

  await page.screenshot({ path: "qa-zoom.png" });

  return { zoom, before, after };
}
