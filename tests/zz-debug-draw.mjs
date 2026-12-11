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
  const afterLine = await page.evaluate(() => {
    const pic = document.querySelector(".drawing-picture-layer");
    const ov = document.querySelector("svg.drawing-overlay");
    return {
      pic: Boolean(pic),
      picKids: pic ? pic.childElementCount : 0,
      ovKids: ov ? ov.childElementCount : 0,
    };
  });

  await arm("ANNOTATE", "dimension");
  await page.waitForTimeout(150);
  await click(0.3, 0.45);
  const s1 = await page.evaluate(() => ({
    ovKids: document.querySelector("svg.drawing-overlay")?.childElementCount,
  }));
  await click(0.7, 0.45);
  const s2 = await page.evaluate(() => ({
    ovKids: document.querySelector("svg.drawing-overlay")?.childElementCount,
  }));
  await click(0.5, 0.62);
  await page.waitForTimeout(4500);

  // Open the Source tab and read the source text.
  const srcTab = await page
    .locator('[data-panel-tab="source"]')
    .first()
    .click()
    .then(() => true)
    .catch(() => false);
  await page.waitForTimeout(400);
  const sourceText = await page.evaluate(() => {
    const el = document.querySelector(
      '[data-panel-pane="source"] textarea, [data-panel-pane="source"] .source-text, [data-panel-pane="source"] pre',
    );
    return el ? el.value || el.textContent : null;
  });

  const picState = await page.evaluate(() => {
    const pic = document.querySelector(".drawing-picture-layer");
    const texts = pic ? [...pic.querySelectorAll("text")] : [];
    return {
      pic: Boolean(pic),
      viewBox: pic ? pic.getAttribute("viewBox") : null,
      textCount: texts.length,
      fonts: texts.map((t) => t.getAttribute("font-size")),
    };
  });

  return {
    afterLine,
    s1,
    s2,
    srcTab,
    sourceText: sourceText ? sourceText.slice(0, 400) : null,
    picState,
  };
}
