export default async function run(page) {
  const grid = await page.evaluate(() => {
    const r = document.querySelector(".drawing-canvas").getBoundingClientRect();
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
  await arm("ANNOTATE", "dimension");
  await click(0.3, 0.4);
  await click(0.7, 0.4);
  await click(0.5, 0.55);
  await page.waitForTimeout(700);
  const field = page.locator(".drawing-dimension-text-field");
  if (await field.count()) {
    await field.first().fill("100");
    await field.first().press("Enter");
  }
  await page.waitForTimeout(8000);

  const read = () =>
    page.evaluate(() => {
      const pic = document.querySelector(".drawing-source-layer");
      if (!pic) return { hasPicture: false };
      const texts = [...pic.querySelectorAll("text")];
      const dimText =
        texts.find((t) => (t.textContent || "").trim() === "100") ||
        texts[0] ||
        null;
      const bbox = dimText ? dimText.getBoundingClientRect() : null;
      return {
        hasPicture: true,
        viewBox: pic.getAttribute("viewBox"),
        layerW: Math.round(pic.getBoundingClientRect().width),
        dimFontAttr: dimText ? dimText.getAttribute("font-size") : null,
        dimBase: dimText ? dimText.dataset.baseFontSize : null,
        dimScreenH: bbox ? Math.round(bbox.height) : null,
        dimScreenW: bbox ? Math.round(bbox.width) : null,
        allFonts: texts.map((t) => t.getAttribute("font-size")),
      };
    });

  const zoom1 = await read();
  await page.mouse.move(grid.x + grid.w / 2, grid.y + grid.h / 2);
  for (let i = 0; i < 8; i++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(500);
  const zoomIn = await read();
  for (let i = 0; i < 14; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(500);
  const zoomOut = await read();
  return { zoom1, zoomIn, zoomOut };
}
