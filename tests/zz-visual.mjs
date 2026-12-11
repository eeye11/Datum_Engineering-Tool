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
    await page.waitForTimeout(170);
  };
  const drag = async (x1, y1, x2, y2) => {
    await page.mouse.move(grid.x + grid.w * x1, grid.y + grid.h * y1);
    await page.mouse.down();
    await page.mouse.move(grid.x + grid.w * x2, grid.y + grid.h * y2, {
      steps: 10,
    });
    await page.mouse.up();
    await page.waitForTimeout(220);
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

  // Draw a beam, then a pin support on its underside.
  await arm("STATICS", "beam");
  await drag(0.25, 0.45, 0.75, 0.45);
  await page.waitForTimeout(300);
  await arm("STATICS", "pin-support");
  await click(0.5, 0.55);
  await page.waitForTimeout(3000);
  return { ready: true };
}
