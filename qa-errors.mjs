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
  await page.waitForTimeout(300);

  const messages = [];
  page.on("console", (m) => messages.push(`${m.type()}: ${m.text()}`));
  page.on("pageerror", (e) =>
    messages.push(`pageerror: ${e.message}\n${e.stack}`),
  );

  await page.locator("#drawingZoomIn").click();
  await page.waitForTimeout(900);

  return {
    messages: messages.slice(0, 8),
    present: await page.evaluate(() =>
      Boolean(document.querySelector(".drawing-note-entry")),
    ),
  };
}
