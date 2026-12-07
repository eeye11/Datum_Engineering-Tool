export default async function run(page) {
  const measure = () =>
    page.evaluate(() => {
      const out = {};

      const layers = [...document.querySelectorAll(".drawing-canvas svg")];

      for (const svg of layers) {
        const cls =
          svg.parentElement?.className?.baseVal ??
          svg.parentElement?.className ??
          "";
        const texts = [...svg.querySelectorAll("text")]
          .filter((el) => !el.closest(".drawing-ruler"))
          .map((el) => {
            const r = el.getBoundingClientRect();
            return {
              t: (el.textContent || "").trim().slice(0, 12),
              fontAttr: el.getAttribute("font-size"),
              paintedH: Math.round(r.height * 10) / 10,
              transform: el.getAttribute("transform"),
            };
          });

        const strokes = [...svg.querySelectorAll("path,line,polyline")].map(
          (el) => ({
            attr: el.getAttribute("stroke-width"),
            painted: getComputedStyle(el).strokeWidth,
            cls: el.getAttribute("class"),
          }),
        );

        out[cls || svg.id || `svg-${layers.indexOf(svg)}`] = {
          texts: texts.slice(0, 6),
          strokes: strokes.slice(0, 4),
        };
      }

      return { zoom: state_zoom(), layers: out };

      function state_zoom() {
        const input = document.getElementById("drawingZoomValue");
        return input ? input.value : null;
      }
    });

  const before = await measure();
  const zoomBefore = before.zoom;

  for (let i = 0; i < 8; i += 1) {
    await page
      .locator("#drawingZoomIn")
      .click()
      .catch(() => {});
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(900);

  const after = await measure();

  await page.screenshot({ path: "qa-zoom.png" });

  return {
    zoomBefore,
    zoomAfter: after.zoom,
    before: before.layers,
    after: after.layers,
  };
}
