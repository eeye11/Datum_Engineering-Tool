export default async function run(page, ui) {
  // Put a note on the sheet so the Features tab shows Text Formatting.
  const canvas = page.locator(".drawing-canvas");
  const box = await canvas.boundingBox();

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(300);

  await page.getByRole("button", { name: /^Note/ }).click();
  await page.waitForTimeout(200);

  const cx = box.x + box.width * 0.35;
  const cy = box.y + box.height * 0.4;

  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(500);

  await page.keyboard.type("Hello");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);

  await page.getByRole("tab", { name: "Features" }).click();
  await page.waitForTimeout(400);

  const rows = await page.evaluate(() => {
    const pane = document.querySelector(".drawing-features-body");
    if (!pane) return { error: "no features pane" };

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

    const formatBox = pane.querySelector(".dfp-text-formatting");

    return {
      sections: [...pane.querySelectorAll(":scope > .dfp-section")].map(
        (section) => {
          const heading = section.querySelector(".dfp-section-heading");
          const style = heading ? getComputedStyle(heading) : null;
          return {
            group: section.dataset.featureGroup,
            heading: heading?.textContent.trim(),
            headingType: style
              ? `${style.fontSize} ${style.fontFamily} ${style.fontWeight}`
              : null,
          };
        },
      ),
      formatting: formatBox
        ? {
            heading: read(formatBox.querySelector(".dfp-section-heading")),
            labels: [...formatBox.querySelectorAll(".dfp-row-label")].map(read),
            controls: [
              ...formatBox.querySelectorAll("select, input, .dfp-segmented"),
            ].map(read),
            body: formatBox
              .querySelector(".dfp-text-formatting-body")
              ?.outerHTML.slice(0, 1200),
          }
        : null,
    };
  });

  return rows;
}
