export default async function run(page, ui) {
  // Put a note on the sheet so the Features tab shows Text Formatting.
  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  await page
    .getByRole("button", { name: "ANNOTATE" })
    .click()
    .catch(() => {});
  await page
    .getByRole("button", { name: "Note", exact: true })
    .click()
    .catch(() => {});

  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(300);
  await page.keyboard.type("Hello");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  await page
    .getByRole("tab", { name: "Features" })
    .click()
    .catch(() => {});
  await page.waitForTimeout(300);

  const rows = await page.evaluate(() => {
    const pane = document.querySelector(".drawing-features-body");
    if (!pane)
      return {
        error: "no features pane",
        body: document.body.innerHTML.slice(0, 400),
      };
    const read = (el) => {
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        cls: el.className,
        text: (el.textContent || "").trim().slice(0, 24),
        fontSize: cs.fontSize,
        fontFamily: cs.fontFamily,
        fontWeight: cs.fontWeight,
        height: cs.height,
      };
    };
    return {
      headings: [
        ...pane.querySelectorAll(".dfp-section-heading, .dfp-row-label"),
      ].map(read),
      controls: [...pane.querySelectorAll("select, input, .dfp-select")].map(
        read,
      ),
      formatting: (() => {
        const box = pane.querySelector(".dfp-text-formatting");
        if (!box) return null;
        return [
          ...box.querySelectorAll(
            ".dfp-section-heading, .dfp-row-label, select, input",
          ),
        ].map(read);
      })(),
    };
  });

  return rows;
}
