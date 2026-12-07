export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  await page.getByRole("button", { name: "GEOMETRY" }).click();
  await page.waitForTimeout(600);
  await page.locator('[data-tool-id="line"]').click();

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();
  const p1 = { x: b.x + b.width * 0.3, y: b.y + b.height * 0.4 };
  const p2 = { x: b.x + b.width * 0.6, y: b.y + b.height * 0.4 };

  await page.mouse.click(p1.x, p1.y);
  await page.waitForTimeout(250);
  await page.mouse.click(p2.x, p2.y);
  await page.waitForTimeout(500);
  await page.keyboard.press("Escape");

  const { default: state } = await import("/src/features/workspace/editor-state.js");
  void state;

  const model = await import("/src/shared/model/drawing-state.js");
  const drawing = model.default;
  const editorState = (await import("/src/features/workspace/editor-state.js"))
    .drawingState;

  const info = await page.evaluate(
    ({ x1, y1, x2, y2 }) => {
      const objects = (window.__ds ??= null);
      return { objects: Boolean(objects), x1, y1, x2, y2 };
    },
    { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y },
  );

  return { info, bounds: { left: b.x, top: b.y, w: b.width, h: b.height } };
}
