export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  await page.getByRole("button", { name: "CONTROLS" }).click();
  await page.waitForTimeout(800);

  const groups = await page.evaluate(() => {
    const list = document.getElementById("drawingToolList");
    return [...list.querySelectorAll(":scope > *")].map((section) => ({
      heading:
        section
          .querySelector(
            ".drawing-tool-group-label, .drawing-tools-heading, h3, h4",
          )
          ?.textContent?.trim() ?? section.textContent.trim().slice(0, 20),
      tools: [...section.querySelectorAll(".drawing-tool")].map(
        (t) => t.dataset.toolId,
      ),
    }));
  });

  /* Press the Reference tool and see what the canvas says. */
  await page.locator('[data-tool-id="coordinate-system"]').first().click();
  await page.waitForTimeout(700);

  const armed = await page.evaluate(() => ({
    active:
      document.querySelector(".drawing-tool.active")?.dataset.toolId ?? null,
    message:
      document.getElementById("drawingToolMessage")?.textContent?.trim() ??
      null,
  }));

  /* And a Create tool, to be sure they still arm. */
  await page.locator('[data-tool-id="signal-line"]').first().click();
  await page.waitForTimeout(500);

  const createArmed = await page.evaluate(() => ({
    active:
      document.querySelector(".drawing-tool.active")?.dataset.toolId ?? null,
    message:
      document.getElementById("drawingToolMessage")?.textContent?.trim() ??
      null,
  }));

  return { groups, armed, createArmed };
}
