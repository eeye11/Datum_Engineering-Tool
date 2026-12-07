export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 30000 });
  await page.locator('[data-tool-id="note"]').click();

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();

  await page.mouse.click(b.x + b.width * 0.35, b.y + b.height * 0.35);
  await page.waitForSelector(".drawing-note-entry", { timeout: 20000 });
  await page.keyboard.type("Hi");

  const probe = () =>
    page.evaluate(async () => {
      const editor = (await import("/src/shared/ui/editors/note-editor.js"))
        .default;
      const host = document.querySelector(".drawing-note-entry");
      return {
        editorOpen: editor.isOpen(),
        boxPresent: Boolean(host),
        boxInDoc: host ? document.contains(host) : null,
        boxParent: host?.parentElement?.tagName ?? null,
        focused: document.activeElement?.tagName,
      };
    });

  const before = await probe();

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);

  const after = await probe();

  return { before, after };
}
