export default async function run(page) {
  // The drawing grid area, read from the real layout (not the whole canvas box).
  const grid = await page.evaluate(() => {
    const c = document.querySelector(".drawing-canvas");
    const r = c.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  const at = (fx, fy) => ({ x: grid.x + grid.w * fx, y: grid.y + grid.h * fy });
  const click = async (fx, fy) => {
    const p = at(fx, fy);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(160);
  };
  const arm = async (category, toolId) => {
    await page
      .locator(`.drawing-category[data-category="${category}"]`)
      .click();
    await page.waitForTimeout(120);
    await page
      .locator(`#drawingToolList .drawing-tool[data-tool-id="${toolId}"]`)
      .click();
    await page.waitForTimeout(180);
  };

  await arm("GEOMETRY", "line");
  await click(0.3, 0.4);
  await click(0.7, 0.4);
  await page.waitForTimeout(250);
  const afterLine = await page.evaluate(() => {
    const ov = document.querySelector("svg.drawing-overlay");
    return ov ? ov.querySelectorAll("line, path").length : 0;
  });

  await arm("ANNOTATE", "dimension");
  await click(0.3, 0.4);
  await click(0.7, 0.4);
  await click(0.5, 0.55);
  await page.waitForTimeout(600);
  const field = page.locator(".drawing-dimension-text-field");
  const hadField = await field.count();
  if (hadField) {
    await field.first().fill("100");
    await field.first().press("Enter");
  }
  await page.waitForTimeout(800);

  const read = () =>
    page.evaluate(() => {
      const ov = document.querySelector("svg.drawing-overlay");
      const dim = ov ? ov.querySelector(".drawing-dimension-text") : null;
      const label = dim ? dim.querySelector("text") : null;
      const r = dim ? dim.getBoundingClientRect() : null;
      return {
        overlayDimFont: label ? label.getAttribute("font-size") : null,
        overlayDimTransform: dim ? dim.getAttribute("transform") : null,
        dimScreenHeight: r ? Math.round(r.height) : null,
        dimScreenTop: r ? Math.round(r.top) : null,
        hasPicture: Boolean(document.querySelector(".drawing-picture-layer")),
      };
    });

  const zoom1 = await read();
  await page.mouse.move(grid.x + grid.w / 2, grid.y + grid.h / 2);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(400);
  const zoomIn = await read();
  for (let i = 0; i < 14; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(400);
  const zoomOut = await read();

  return { afterLine, hadField, zoom1, zoomIn, zoomOut };
}
