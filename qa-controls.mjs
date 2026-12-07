export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  await page.getByRole("button", { name: "CONTROLS" }).click();
  await page.waitForTimeout(800);

  const panel = await page.evaluate(() => {
    const list = document.getElementById("drawingToolList");
    return [...list.querySelectorAll(":scope > *")].map((section) => ({
      heading:
        section
          .querySelector(
            ".drawing-tool-group-label, .drawing-tools-heading, h3, h4",
          )
          ?.textContent?.trim() ?? null,
      tools: [...section.querySelectorAll(".drawing-tool")].map((tool) => ({
        id: tool.dataset.toolId,
        label: tool.textContent.trim(),
        expanded: tool.getAttribute("aria-expanded"),
      })),
    }));
  });

  await page.screenshot({ path: "controls-panel.png" });

  return panel;
}
