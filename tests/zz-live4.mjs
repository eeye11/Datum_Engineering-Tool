export default async function run(page) {
  const box = await page.locator(".drawing-canvas").boundingBox();
  const at = (fx, fy) => ({
    x: box.x + box.width * fx,
    y: box.y + box.height * fy,
  });
  const click = async (fx, fy) => {
    const p = at(fx, fy);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(180);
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
  await click(0.3, 0.45);
  await click(0.7, 0.45);
  await page.waitForTimeout(300);

  const state = await page.evaluate(() => {
    const ov = document.querySelector("svg.drawing-overlay");
    return {
      overlayKids: ov
        ? [...ov.querySelectorAll("line, path, circle, rect, g")]
            .map((e) => e.tagName + "." + (e.getAttribute("class") || ""))
            .slice(0, 12)
        : [],
      status:
        document
          .querySelector(".toolbar-status, .tool-message, #toolMessage")
          ?.textContent?.trim() || null,
    };
  });
  return state;
}
