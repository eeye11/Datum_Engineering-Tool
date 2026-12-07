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

  return page.evaluate(() => {
    const pane = document.querySelector(".drawing-features-body");
    const button = pane?.querySelector(
      ".dfp-text-formatting .dfp-section-toggle",
    );

    if (!button) return { error: "no toggle button" };

    const cs = getComputedStyle(button);
    const label = button.querySelector(".dfp-section-toggle-label");
    const labelStyle = label ? getComputedStyle(label) : null;

    const otherHeading = [
      ...pane.querySelectorAll(".dfp-section-heading"),
    ].find((h) => h !== button);
    const otherStyle = otherHeading ? getComputedStyle(otherHeading) : null;

    const rules = [];
    const walk = (list) => {
      for (const rule of list) {
        if (rule.cssRules) walk(rule.cssRules);
        else if (rule.selectorText?.includes("dfp-section-toggle")) {
          rules.push(rule.cssText.slice(0, 260));
        }
      }
    };
    for (const sheet of document.styleSheets) {
      try {
        walk(sheet.cssRules);
      } catch {
        /* cross-origin */
      }
    }

    return {
      button: `${cs.fontSize} / ${cs.fontWeight} / ${cs.textTransform} / ${cs.lineHeight}`,
      label: labelStyle
        ? `${labelStyle.fontSize} / ${labelStyle.fontWeight} / ${labelStyle.textTransform}`
        : null,
      otherHeading: otherStyle
        ? `${otherStyle.fontSize} / ${otherStyle.fontWeight} / ${otherStyle.textTransform}`
        : null,
      rules,
    };
  });
}
