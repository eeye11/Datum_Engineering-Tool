const { bootApp } = require("./tests/helpers/boot-app.cjs");
const { locate } = require("./tests/helpers/source-path.cjs");
const { window, error } = bootApp();
if (error) throw error;

setTimeout(() => {
  const ty = require(locate("typography/note-text-style.js"));
  const style = ty.noteTextStyle({ fontSize: 14 });
  console.log("noteTextStyle14:", JSON.stringify(style));
  console.log(
    "width hello =",
    ty.noteTextWidth("Hello world", {
      fontFamily: style.fontFamily.split(",")[0],
      fontSize: style.fontSize,
      bold: false,
    }),
  );
  process.exit(0);
}, 600);
