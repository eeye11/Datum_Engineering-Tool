export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 240000 });
  await page.waitForTimeout(4000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 60000 });
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(800);

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();

  await page.mouse.click(b.x + b.width * 0.35, b.y + b.height * 0.35);
  await page.waitForTimeout(1500);
  await page.keyboard.type("Hello zoom");
  await page.waitForTimeout(400);

  await page.evaluate(() => {
    window.__host = document.querySelector(".drawing-note-entry");
    window.__who = null;

    const host = window.__host;
    const removeChild = Node.prototype.removeChild;
    const remove = Element.prototype.remove;
    const replace = Element.prototype.replaceChildren;

    const note = (how) => {
      if (!window.__who) {
        window.__who = {
          how,
          stack: new Error().stack.split("\n").slice(1, 10),
        };
      }
    };

    Node.prototype.removeChild = function (child) {
      if (child === host) note("removeChild");
      return removeChild.call(this, child);
    };
    Element.prototype.remove = function () {
      if (this === host) note("element.remove()");
      return remove.call(this);
    };
    Element.prototype.replaceChildren = function (...nodes) {
      for (const c of [...this.childNodes])
        if (c === host) note("replaceChildren");
      return replace.apply(this, nodes);
    };
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(1200);

  return page.evaluate(() => ({
    who: window.__who,
    present: document.querySelectorAll(".drawing-note-entry").length,
    hostInDoc: document.contains(window.__host),
    hostParent: window.__host?.parentElement?.className ?? null,
  }));
}
