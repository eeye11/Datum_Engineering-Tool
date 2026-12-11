export default async function run(page) {
  const box = await page.locator(".drawing-canvas").boundingBox();
  const at = (fx, fy) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });
  const click = async (fx, fy) => {
    const p = at(fx, fy);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(180);
  };
  const drag = async (x1, y1, x2, y2) => {
    await page.mouse.move(box.x + box.width * x1, box.y + box.height * y1);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * x2, box.y + box.height * y2, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
  };
  const arm = async (toolId) => {
    await page.locator(`.drawing-tool[data-tool-id="${toolId}"]`).first().click();
    await page.waitForTimeout(200);
  };

  // DYNAMICS: the kinematics family opens its inline child list.
  await page.locator('.drawing-category[data-category="DYNAMICS"]').click();
  await page.waitForTimeout(150);
  await page.locator('.drawing-tool[data-tool-id="dynamics-kinematics"]').click();
  await page.waitForTimeout(200);

  await arm("dynamics-polar-vector");
  await drag(0.3, 0.5, 0.55, 0.5);
  const afterPolarDrag = await page.evaluate(() => {
    const s = window.enggDrawing.state;
    return {
      objects: s.objects.map(o => ({ type: o.type, geometry: o.geometry })),
      tool: s.activeTool,
      message: document.getElementById("drawingToolMessage")?.textContent,
      field: Boolean(document.querySelector(".drawing-inline-entry textarea, .drawing-inline-entry input")),
      dialogs: [...document.querySelectorAll("dialog[open], [role=dialog], .engg-dialog-backdrop")].filter(e => e.getClientRects().length).length
    };
  });
  // dismiss magnitude field
  await page.keyboard.press("Escape");
  await page.waitForTimeout(150);

  await page.locator('.drawing-tool[data-tool-id="dynamics-kinematics"]').click();
  await page.waitForTimeout(200);
  // Expand its inline section if it collapsed on the redraw.
  await page.evaluate(() => {
    const section = document.getElementById("dynamics-kinematics-tools");
    if (section && section.hidden) { section.hidden = false; }
  });
  await arm("dynamics-angular-vector");
  await click(0.4, 0.4);
  await page.waitForTimeout(400);
  const afterAngularClick = await page.evaluate(() => {
    const s = window.enggDrawing.state;
    return {
      objects: s.objects.map(o => ({ type: o.type, geometry: o.geometry })),
      tool: s.activeTool,
      message: document.getElementById("drawingToolMessage")?.textContent,
      field: Boolean(document.querySelector(".drawing-inline-entry textarea, .drawing-inline-entry input")),
      dialogs: [...document.querySelectorAll("dialog[open], [role=dialog], .engg-dialog-backdrop")].filter(e => e.getClientRects().length).length
    };
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(120);

  const ink = await page.evaluate(() => {
    const svg = document.querySelector(".drawing-canvas");
    const svgs = svg ? [...svg.querySelectorAll(":scope > svg")] : [];
    return svgs.map(s => ({
      cls: s.getAttribute("class"),
      viewBox: s.getAttribute("viewBox"),
      elements: [...s.querySelectorAll("path,line,circle,polygon,polyline,text")]
        .map(e => e.tagName + "@" + (e.getAttribute("d") || e.getAttribute("points") || `${e.getAttribute("x1")||e.getAttribute("cx")||""},${e.getAttribute("y1")||e.getAttribute("cy")||""}`))
    }));
  });

  return { afterPolarDrag, afterAngularClick, ink };
}
