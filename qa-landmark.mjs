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
    window.__els = {
      canvas: document.querySelector(".drawing-canvas"),
      area: document.querySelector(".drawing-canvas-area"),
      workspace: document.querySelector(".drawing-workspace"),
      landmark: document.createElement("div"),
    };
    window.__els.landmark.id = "qa-landmark";
    window.__els.workspace.appendChild(window.__els.landmark);
    window.__els.zoomButton = document.getElementById("drawingZoomIn");
  });

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);

  return page.evaluate(() => ({
    canvasSame:
      document.querySelector(".drawing-canvas") === window.__els.canvas,
    areaSame:
      document.querySelector(".drawing-canvas-area") === window.__els.area,
    workspaceSame:
      document.querySelector(".drawing-workspace") === window.__els.workspace,
    landmarkSurvived: Boolean(document.getElementById("qa-landmark")),
    zoomButtonSame:
      document.getElementById("drawingZoomIn") === window.__els.zoomButton,
    landmarkStillChild:
      window.__els.landmark.parentElement?.className ?? "none",
  }));
}
