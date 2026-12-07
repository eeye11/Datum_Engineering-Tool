export default async function run(page) {
  await page.waitForTimeout(3000);

  const before = await page.evaluate(() => document.body.innerText.length);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForTimeout(1200);

  return page.evaluate(
    (len) => ({
      beforeLen: len,
      nowLen: document.body.innerText.length,
      sample: document.body.innerText.replace(/\s+/g, " ").slice(0, 300),
      buttons: [...document.querySelectorAll("button[data-tool-id]")].length,
      categories: document.querySelectorAll(".drawing-category").length,
      canvasChildren:
        document.querySelector(".drawing-canvas")?.children.length,
    }),
    before,
  );
}
