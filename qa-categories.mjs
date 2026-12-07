export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  return page.evaluate(() => {
    const categories = [...document.querySelectorAll(".drawing-category")].map(
      (b) => ({
        label: b.textContent.trim(),
        category: b.dataset.category,
      }),
    );

    return {
      categories,
      hasMechanicalDesign: categories.some((c) =>
        /mechanical design/i.test(c.label),
      ),
      // And it must not be reachable through the command search either.
      searchText: document.body.innerText.includes("Mechanical Design"),
    };
  });
}
