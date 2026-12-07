export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  // A line with a note, so there is geometry and text.
  await page.getByRole("button", { name: "GEOMETRY" }).click();
  await page.waitForTimeout(500);
  await page.locator('[data-tool-id="line"]').click();
  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.35);
  await page.waitForTimeout(200);
  await page.mouse.click(b.x + b.width * 0.65, b.y + b.height * 0.35);
  await page.waitForTimeout(400);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(500);
  await page.locator('[data-tool-id="note"]').click();
  await page.mouse.click(b.x + b.width * 0.45, b.y + b.height * 0.6);
  await page.waitForTimeout(800);
  await page.keyboard.type("Hello");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(1200);

  // Give the compiler a moment, then read what the canvas actually shows.
  await page.waitForTimeout(2500);

  const read = () =>
    page.evaluate(() => {
      // The compiled picture layer and the live overlay layer.
      const picture = document.querySelector(
        ".drawing-canvas svg.drawing-source-layer, .drawing-canvas svg[class*='picture']",
      );
      const overlay = document.querySelector(
        ".drawing-canvas svg.drawing-overlay, .drawing-canvas svg[class*='overlay']",
      );
      const layer = picture || overlay;

      const texts = layer
        ? [...layer.querySelectorAll("text")].map((t) => ({
            text: (t.textContent || "").trim().slice(0, 12),
            size: t.getAttribute("font-size"),
            family: t.getAttribute("font-family"),
            transform: t.getAttribute("transform"),
          }))
        : [];

      const strokes = layer
        ? [...layer.querySelectorAll("[stroke-width]")]
            .slice(0, 6)
            .map((el) => ({
              width: el.getAttribute("stroke-width"),
              effect: el.getAttribute("vector-effect"),
            }))
        : [];

      return {
        layers: [...document.querySelectorAll(".drawing-canvas > svg")].map(
          (s) => s.getAttribute("class"),
        ),
        texts,
        strokes,
      };
    });

  const zoomIn = async () => {
    await page.locator("#drawingZoomIn").click();
    await page.waitForTimeout(900);
  };

  const at100 = await read();
  await zoomIn();
  const at110 = await read();
  await zoomIn();
  const at121 = await read();

  return { at100, at110, at121 };
}
