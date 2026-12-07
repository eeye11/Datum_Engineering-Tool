export default async function run(page) {
  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: /^Note/ }).click();
  await page.waitForTimeout(200);

  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(500);

  await page.keyboard.type("Hello");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  await page.getByRole("tab", { name: "Features" }).click();
  await page.waitForTimeout(500);

  const result = await page.evaluate(() => {
    const pane = document.querySelector(".drawing-features-body");
    if (!pane) return { error: "no features pane" };

    const labels = [...pane.querySelectorAll(".dfp-row-label")].map((el) =>
      el.textContent.trim(),
    );

    const headings = [...pane.querySelectorAll(".dfp-section-heading")].map(
      (el) => {
        const cs = getComputedStyle(el);
        return {
          text: el.textContent.trim(),
          type: `${cs.fontSize} ${cs.fontWeight} ${cs.textTransform}`,
        };
      },
    );

    return {
      labels,
      headings,
      hasTextFormatting: Boolean(pane.querySelector(".dfp-text-formatting")),
      hasFormattingRows: pane.querySelectorAll(".dfp-text-formatting .dfp-row")
        .length,
    };
  });

  await page.screenshot({ path: "qa-features.png" });

  return result;
}
