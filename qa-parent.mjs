export default async function run(page) {
  await page.waitForTimeout(3000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(800);
  await page.locator('[data-tool-id="note"]').click();
  await page.waitForTimeout(400);

  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.45);
  await page.waitForTimeout(900);
  await page.keyboard.type("Typed words");

  await page.evaluate(() => {
    window.__log = [];
    const host = document.querySelector(".drawing-note-entry");
    const parent = host.parentElement;

    window.__host = host;
    window.__parent = parent;

    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "childList") {
          for (const n of r.removedNodes) {
            if (n === host)
              window.__log.push(
                "HOST removed from " + (r.target.className || r.target.tagName),
              );
          }
          for (const n of r.addedNodes) {
            if (n === host)
              window.__log.push(
                "HOST added to " + (r.target.className || r.target.tagName),
              );
          }
        }
      }
    });

    observer.observe(parent, { childList: true, subtree: true });

    // Also catch the parent itself being detached.
    const hostObserver = new MutationObserver(() => {
      if (!document.contains(host)) window.__log.push("HOST left the document");
    });
    hostObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(800);

  return page.evaluate(() => ({
    log: window.__log,
    present: Boolean(document.querySelector(".drawing-note-entry")),
    hostParent: window.__host.parentElement
      ? `${window.__host.parentElement.tagName}.${window.__host.parentElement.className}`
      : "none",
    parentStillInDoc: document.contains(window.__parent),
    parentChildren: [...window.__parent.children].map(
      (c) => c.tagName + "." + c.className,
    ),
  }));
}
