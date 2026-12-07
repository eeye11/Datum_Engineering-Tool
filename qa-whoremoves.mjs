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
  await page.keyboard.type("Hello zoom");

  await page.evaluate(() => {
    window.__trace = null;
    const host = document.querySelector(".drawing-note-entry");
    window.__host = host;

    const removeChild = Node.prototype.removeChild;
    Node.prototype.removeChild = function (child) {
      if (child === host && !window.__trace)
        window.__trace = "removeChild\n" + new Error().stack;
      return removeChild.call(this, child);
    };

    const remove = Element.prototype.remove;
    Element.prototype.remove = function () {
      if (this === host && !window.__trace)
        window.__trace = "remove\n" + new Error().stack;
      return remove.call(this);
    };

    const replaceChildren = Element.prototype.replaceChildren;
    Element.prototype.replaceChildren = function (...nodes) {
      if ([...this.childNodes].includes(host) && !window.__trace) {
        window.__trace = "replaceChildren\n" + new Error().stack;
      }
      return replaceChildren.apply(this, nodes);
    };

    new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.removedNodes) {
          if (n === host && !window.__trace) {
            window.__trace =
              "mutation on " +
              (r.target.tagName || "") +
              "\n" +
              new Error().stack;
          }
        }
      }
    }).observe(document.body, { childList: true });
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(800);

  return page.evaluate(() => ({
    trace: (window.__trace || "no removal seen")
      .split("\n")
      .slice(0, 10)
      .map((l) => l.trim()),
    present: Boolean(document.querySelector(".drawing-note-entry")),
  }));
}
