export default async function run(page) {
  const box = await page.locator(".drawing-canvas").boundingBox();
  const at = (fx, fy) => ({
    x: box.x + box.width * fx,
    y: box.y + box.height * fy,
  });
  const click = async (fx, fy) => {
    const p = at(fx, fy);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(150);
  };
  const drag = async (x1, y1, x2, y2) => {
    await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, {
      steps: 8,
    });
    await page.mouse.up();
    await page.waitForTimeout(250);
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
  await drag(0.3, 0.45, 0.7, 0.45);
  await arm("ANNOTATE", "dimension");
  await click(0.3, 0.45);
  await click(0.7, 0.45);
  await click(0.5, 0.62);
  await page.waitForTimeout(600);
  const field = page.locator(".drawing-dimension-text-field");
  const hadField = await field.count();
  if (hadField) {
    await field.first().fill("100");
    await field.first().press("Enter");
  }
  await page.waitForTimeout(900);

  return await page.evaluate(() => {
    const ov = document.querySelector("svg.drawing-overlay");
    const classes = ov
      ? [...ov.querySelectorAll("*")]
          .map((e) => e.tagName + "." + (e.getAttribute("class") || ""))
          .filter((s, i, a) => a.indexOf(s) === i)
      : [];
    const texts = ov
      ? [...ov.querySelectorAll("text")].map((t) => ({
          cls: t.getAttribute("class"),
          size: t.getAttribute("font-size"),
          x: t.getAttribute("x"),
          y: t.getAttribute("y"),
          txt: t.textContent,
        }))
      : [];
    return { overlayExists: Boolean(ov), classes, texts };
  });
}
