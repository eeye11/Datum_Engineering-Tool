export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  await page.getByRole("button", { name: "GEOMETRY" }).click();
  await page.waitForTimeout(500);
  await page.locator('[data-tool-id="line"]').click();
  const canvas = page.locator(".drawing-canvas");
  const b = await canvas.boundingBox();
  await page.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.35);
  await page.waitForTimeout(200);
  await page.mouse.click(b.x + b.width * 0.65, b.y + b.height * 0.35);
  await page.waitForTimeout(400);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(500);
  await page.locator('[data-tool-id="note"]').click();
  await page.mouse.click(b.x + b.width * 0.45, b.y + b.height * 0.62);
  await page.waitForTimeout(800);
  await page.keyboard.type("Hello");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(3500);

  const read = () =>
    page.evaluate(() => {
      const svgs = [...document.querySelectorAll(".drawing-canvas > svg")];
      const out = [];
      for (const svg of svgs) {
        const cls = String(svg.getAttribute("class") || "");
        if (/ruler/.test(cls)) continue;
        out.push({
          cls,
          texts: [...svg.querySelectorAll("text")]
            .filter((t) => !t.closest(".drawing-ruler"))
            .map((t) => ({
              text: (t.textContent || "").trim().slice(0, 10),
              size: t.getAttribute("font-size"),
              transform: t.getAttribute("transform"),
            })),
          strokes: [...svg.querySelectorAll("[stroke-width]")]
            .slice(0, 5)
            .map((el) => el.getAttribute("stroke-width")),
        });
      }
      const source =
        document.querySelector(
          ".drawing-source-editor textarea, .drawing-source-editor pre",
        )?.textContent ?? "";
      const widths = [...source.matchAll(/line width=([\d.]+)pt/g)].map(
        (m) => m[1],
      );
      const sizes = [...source.matchAll(/\\fontsize\{([\d.]+)pt\}/g)].map(
        (m) => m[1],
      );
      return { layers: out, sourceWidths: widths, sourceSizes: sizes };
    });

  const at100 = await read();
  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);
  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(1200);
  const zoomed = await read();

  return { at100, zoomed };
}
