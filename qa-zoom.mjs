export default async function run(page) {
  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  // A statics feature (a line), annotated with text, so there is both to measure.
  await page
    .getByRole("button", { name: "GEOMETRY" })
    .click()
    .catch(() => {});
  await page.waitForTimeout(200);

  await page
    .getByRole("button", { name: /^Line/ })
    .first()
    .click()
    .catch(() => {});
  await page.waitForTimeout(200);

  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.35);
  await page.waitForTimeout(150);
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.55);
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");

  // Put a note on the sheet too.
  await page
    .getByRole("button", { name: "ANNOTATE" })
    .click()
    .catch(() => {});
  await page.waitForTimeout(200);
  await page
    .getByRole("button", { name: /^Note/ })
    .click()
    .catch(() => {});
  await page.waitForTimeout(200);
  await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.7);
  await page.waitForTimeout(400);
  await page.keyboard.type("Label text");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  const measure = () =>
    page.evaluate(() => {
      const svg = document.querySelector(".drawing-canvas svg");
      if (!svg) return { error: "no svg" };

      const painted = svg.getBoundingClientRect();

      const stroke = [
        ...svg.querySelectorAll("line, path, polyline, polygon"),
      ].find(
        (el) =>
          el.getBoundingClientRect().width > 2 && el.getAttribute("stroke"),
      );

      const text = [...svg.querySelectorAll("text")].find((el) =>
        (el.textContent || "").includes("Label text"),
      );

      const read = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          w: Math.round(r.width * 100) / 100,
          h: Math.round(r.height * 100) / 100,
        };
      };

      return {
        view: { w: Math.round(painted.width), h: Math.round(painted.height) },
        stroke: stroke
          ? {
              painted: getComputedStyle(stroke).strokeWidth,
              box: read(stroke),
            }
          : null,
        text: text ? read(text) : null,
        strokeAttr: stroke?.getAttribute("stroke-width") ?? null,
        textFontAttr: text?.getAttribute("font-size") ?? null,
        textTransform: text?.getAttribute("transform") ?? null,
      };
    });

  const before = await measure();

  // Zoom in twice through the status bar's zoom buttons.
  for (let i = 0; i < 6; i += 1) {
    await page
      .locator("#drawingZoomIn")
      .click()
      .catch(() => {});
    await page.waitForTimeout(120);
  }

  await page.waitForTimeout(500);

  const after = await measure();
  const zoomValue = await page
    .locator("#drawingZoomValue")
    .inputValue()
    .catch(() => null);

  await page.screenshot({ path: "qa-zoom.png" });

  return { zoom: zoomValue, before, after };
}
