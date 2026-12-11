export default async function run(page, ui) {
  const box = await page.locator(".drawing-canvas").boundingBox();
  const at = (fx, fy) => ({
    x: box.x + box.width * fx,
    y: box.y + box.height * fy,
  });
  const click = async (fx, fy) => {
    const p = at(fx, fy);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(140);
  };
  const drag = async (x1, y1, x2, y2) => {
    await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, {
      steps: 8,
    });
    await page.mouse.up();
    await page.waitForTimeout(200);
  };
  const btn = async (name) => {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForTimeout(120);
  };

  // Draw a horizontal line.
  await btn("GEOMETRY");
  await btn("Line");
  await drag(0.3, 0.45, 0.7, 0.45);

  // Dimension it: arm Smart Dimension, click both ends, place below.
  await btn("ANNOTATE");
  const dim = page.getByRole("button", { name: /Dimension/i });
  if ((await dim.count()) === 0) return { error: "no dimension button" };
  await dim.first().click();
  await page.waitForTimeout(120);
  await click(0.3, 0.45);
  await click(0.7, 0.45);
  await click(0.5, 0.62);
  await page.waitForTimeout(3500); // wait for compile

  const read = () =>
    page.evaluate(() => {
      const pic = document.querySelector(".drawing-picture-layer");
      const overlay = document.querySelector("svg.drawing-overlay");
      const picTexts = pic ? [...pic.querySelectorAll("text")] : [];
      const overlayDim = overlay
        ? overlay.querySelector(".drawing-dimension-text")
        : null;
      const overlayDimLabel = overlayDim
        ? overlayDim.querySelector("text")
        : null;
      return {
        viewBox: pic ? pic.getAttribute("viewBox") : null,
        picTextCount: picTexts.length,
        picFontSizes: picTexts.map((t) => t.getAttribute("font-size")),
        picTextPos: picTexts.map(
          (t) => `${t.getAttribute("x")},${t.getAttribute("y")}`,
        ),
        overlayDimFont: overlayDimLabel
          ? overlayDimLabel.getAttribute("font-size")
          : null,
        overlayDimTransform: overlayDim
          ? overlayDim.getAttribute("transform")
          : null,
      };
    });

  const zoom1 = await read();

  // Zoom in hard (wheel over canvas or the zoom control). Use wheel +ctrl? Try zoom button.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(2500);
  const zoomIn = await read();

  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(2500);
  const zoomOut = await read();

  return { zoom1, zoomIn, zoomOut };
}
