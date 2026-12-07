export default async function run(page) {
  await page.waitForTimeout(2000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 30000 });
  await page.locator('[data-tool-id="note"]').click();

  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();

  await page.mouse.click(b.x + b.width * 0.35, b.y + b.height * 0.35);
  await page.waitForSelector(".drawing-note-entry", { timeout: 20000 });

  // Snapshot every identity we care about, then watch what changes.
  await page.evaluate(() => {
    window.__ids = {
      layer: document.querySelector(".drawing-note-entry-layer"),
      host: document.querySelector(".drawing-note-entry"),
      canvas: document.querySelector(".drawing-canvas"),
    };
  });

  await page.keyboard.type("Hello zoom");
  await page.waitForTimeout(300);

  const before = await page.evaluate(() => ({
    hostParent: window.__ids.host?.parentElement === window.__ids.layer,
    hostInDoc: document.contains(window.__ids.host),
    layerInDoc: document.contains(window.__ids.layer),
    layerQueryMatch:
      document.querySelector(".drawing-note-entry-layer") ===
      window.__ids.layer,
    hostQueryMatch:
      document.querySelector(".drawing-note-entry") === window.__ids.host,
    layerChildren: window.__ids.layer?.children.length,
    layers: document.querySelectorAll(".drawing-note-entry-layer").length,
  }));

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);

  const after = await page.evaluate(() => ({
    hostParent: window.__ids.host?.parentElement === window.__ids.layer,
    hostInDoc: document.contains(window.__ids.host),
    layerInDoc: document.contains(window.__ids.layer),
    layerQueryMatch:
      document.querySelector(".drawing-note-entry-layer") ===
      window.__ids.layer,
    hostQueryMatch:
      document.querySelector(".drawing-note-entry") === window.__ids.host,
    layerChildren: window.__ids.layer?.children.length,
    layers: document.querySelectorAll(".drawing-note-entry-layer").length,
    hostDisplay: window.__ids.host
      ? getComputedStyle(window.__ids.host).display
      : null,
    hostRect: window.__ids.host
      ? (({ width, height, left, top }) => ({ width, height, left, top }))(
          window.__ids.host.getBoundingClientRect(),
        )
      : null,
  }));

  return { before, after };
}
