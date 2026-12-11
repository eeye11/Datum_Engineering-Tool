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
  let fieldInfo = null;
  if (await field.count()) {
    fieldInfo = await field
      .first()
      .evaluate((e) => ({
        tag: e.tagName,
        value: e.value,
        placeholder: e.placeholder,
      }));
    await field.first().fill("100");
    await field.first().press("Enter");
  }
  await page.waitForTimeout(1200);

  // Open Source tab and read it.
  await page
    .locator('[data-panel-tab="source"]')
    .first()
    .click()
    .catch(() => {});
  await page.waitForTimeout(400);
  const source = await page.evaluate(() => {
    const el = document.querySelector(
      '[data-panel-pane="source"] textarea, [data-panel-pane="source"] .source-text, [data-panel-pane="source"] pre, #drawingSourceText',
    );
    return el ? el.value || el.textContent : null;
  });

  return { fieldInfo, source: source ? source.slice(0, 1200) : null };
}
