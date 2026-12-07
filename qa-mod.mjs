export default async function run(page) {
  await page.waitForSelector(".drawing-category", { timeout: 90000 });
  await page.waitForTimeout(1500);

  await page.getByRole("button", { name: "ANNOTATE" }).click();
  await page.waitForSelector('[data-tool-id="note"]', { timeout: 30000 });

  const result = await page.evaluate(async () => {
    // Find the module that registers the note tool and watch what it does.
    const mod =
      await import("/src/features/workspace/annotate/annotation-tool.js").catch(
        () => null,
      );

    const state = window.enggDrawingState?.state;

    return {
      module: Boolean(mod),
      exports: mod ? Object.keys(mod) : [],
      stateExists: Boolean(state),
      tool: state?.activeTool ?? null,
    };
  });

  return result;
}
