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
  await page.waitForTimeout(9000);

  const read = () =>
    page.evaluate(() => {
      const pic = document.querySelector(".drawing-source-layer");
      const overlay = document.querySelector(".drawing-overlay");
      const zoomVal =
        document.querySelector(
          "#drawingZoomValue, .drawing-zoom-value, [data-zoom]",
        )?.textContent || null;
      const pick = (root) => {
        if (!root) return null;
        const t =
          [...root.querySelectorAll("text")].find(
            (x) => (x.textContent || "").trim() === "100",
          ) || null;
        if (!t) return null;
        const b = t.getBoundingClientRect();
        return {
          font: t.getAttribute("font-size"),
          base: t.dataset.baseFontSize,
          h: Math.round(b.height),
          w: Math.round(b.width),
          top: Math.round(b.top),
        };
      };
      return {
        viewBox: pic ? pic.getAttribute("viewBox") : null,
        zoomVal,
        picture: pick(pic),
        overlay: pick(overlay),
      };
    });

  const z100 = await read();
  // Zoom in with more steps and re-read immediately.
  await page.mouse.move(grid.x + grid.w / 2, grid.y + grid.h / 2);
  for (let i = 0; i < 20; i++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(600);
  const zIn = await read();
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(600);
  const zOut = await read();
  return { z100, zIn, zOut };
}
