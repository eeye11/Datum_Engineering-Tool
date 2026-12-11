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

  // Measure BOTH layers (picture when stable, overlay when the picture is hidden).
  const read = () =>
    page.evaluate(() => {
      const layerOf = (sel) => {
        const root = document.querySelector(sel);
        if (!root) return null;
        const t =
          [...root.querySelectorAll("text")].find(
            (x) => (x.textContent || "").trim() === "100",
          ) || null;
        if (!t) return null;
        const b = t.getBoundingClientRect();
        return {
          font: t.getAttribute("font-size"),
          h: Math.round(b.height),
          w: Math.round(b.width),
        };
      };
      return {
        pictureVB:
          document
            .querySelector(".drawing-source-layer")
            ?.getAttribute("viewBox") || null,
        overlayVB:
          document.querySelector(".drawing-overlay")?.getAttribute("viewBox") ||
          null,
        picture: layerOf(".drawing-source-layer"),
        overlay: layerOf(".drawing-overlay"),
        pictureVisible:
          document.querySelector(".drawing-source-layer")?.style.visibility !==
          "hidden",
      };
    });

  const z100 = await read();
  await page.mouse.move(grid.x + grid.w / 2, grid.y + grid.h / 2);
  for (let i = 0; i < 20; i++) {
    await page.mouse.wheel(0, -120);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(500);
  const zIn = await read();
  for (let i = 0; i < 40; i++) {
    await page.mouse.wheel(0, 120);
    await page.waitForTimeout(60);
  }
  await page.waitForTimeout(500);
  const zOut = await read();
  return { z100, zIn, zOut };
}
