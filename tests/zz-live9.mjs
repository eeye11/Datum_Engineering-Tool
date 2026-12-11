export default async function run(page) {
  const reqs = [];
  page.on("response", (r) => {
    if (r.url().includes("render")) {
      reqs.push(r.status() + " " + r.url());
    }
  });

  const grid = await page.evaluate(() => {
    const r = document.querySelector(".drawing-canvas").getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
  const at = (fx, fy) => ({
    x: grid.x + grid.w * fx,
    y: grid.y + grid.h * fy,
  });
  const click = async (fx, fy) => {
    const p = at(fx, fy);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(160);
  };
  const arm = async (category, toolId) => {
    await page.locator(`.drawing-category[data-category="${category}"]`).click();
    await page.waitForTimeout(120);
    await page.locator(`#drawingToolList .drawing-tool[data-tool-id="${toolId}"]`).click();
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
  await page.waitForTimeout(5000);

  const info = await page.evaluate(() => {
    const pic = document.querySelector(".drawing-picture-layer");
    const ov = document.querySelector("svg.drawing-overlay");
    return {
      pic: Boolean(pic),
      picKids: pic ? pic.childElementCount : 0,
      picVB: pic ? pic.getAttribute("viewBox") : null,
      ovKids: ov ? ov.childElementCount : 0,
      "canvas.innerHTML": document.querySelector(".drawing-canvas").innerHTML.slice(0, 300),
    };
  });

  return { reqs, info };
}
