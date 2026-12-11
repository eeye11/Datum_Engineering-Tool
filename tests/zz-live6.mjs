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
  await page.waitForTimeout(600);
  const field = page.locator(".drawing-dimension-text-field");
  if (await field.count()) {
    await field.first().fill("100");
    await field.first().press("Enter");
  }
  await page.waitForTimeout(900);

  return await page.evaluate(() => {
    const ov = document.querySelector("svg.drawing-overlay");
    const texts = ov ? [...ov.querySelectorAll("text")] : [];
    return {
      textCount: texts.length,
      texts: texts.map((t) => ({
        cls: t.getAttribute("class"),
        size: t.getAttribute("font-size"),
        txt: (t.textContent || "").slice(0, 20),
        parentCls: t.parentElement && t.parentElement.getAttribute("class"),
        parentTransform:
          t.parentElement && t.parentElement.getAttribute("transform"),
      })),
      allClasses: ov
        ? [
            ...new Set(
              [...ov.querySelectorAll("*")]
                .map((e) => e.getAttribute("class"))
                .filter(Boolean),
            ),
          ]
        : [],
    };
  });
}
