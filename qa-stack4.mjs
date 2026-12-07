export default async function run(page) {
  await page.waitForTimeout(3000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(800);
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.45);
  await page.waitForTimeout(1200);
  await page.keyboard.type("Typed words");

  await page.evaluate(() => {
    window.__log = [];
    const host = document.querySelector(".drawing-note-entry");
    window.__host = host;

    // Every removal mechanism from the box's own parent.
    const original = Node.prototype.removeChild;
    Node.prototype.removeChild = function (child) {
      if (child === host)
        window.__log.push("removeChild " + new Error().stack.split("\n")[2]);
      return original.call(this, child);
    };

    const observer = new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.removedNodes) {
          if (n === host)
            window.__log.push(
              "mutated-removed target=" +
                (r.target.className || r.target.tagName),
            );
        }
      }
    });
    observer.observe(host.parentElement, { childList: true });
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);

  return page.evaluate(() => ({
    log: window.__log.slice(0, 12),
    present: Boolean(document.querySelector(".drawing-note-entry")),
  }));
}
