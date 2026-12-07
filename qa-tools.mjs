export default async function run(page) {
  await page.waitForTimeout(3000);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(1200);

  return page.evaluate(() => ({
    buttons: [...document.querySelectorAll("#drawingToolList button")].map(
      (b) => ({
        text: (b.textContent || "").trim().slice(0, 20),
        cls: b.className,
        dataset: { ...b.dataset },
      }),
    ),
  }));
}
