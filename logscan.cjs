/* Print the non-binary interesting lines of a node:test output log. */
const fs = require("fs");
const buf = fs.readFileSync(process.argv[2] || "tn.log");
let text;
if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
  text = buf.toString("utf16le");
} else {
  text = buf.toString("utf8");
}
const lines = text.split(/\r?\n/);
const interesting = lines.filter((line) =>
  /not ok|AssertionError|\+ actual|- expected|operator:|test at tests|# fail|# pass|failing tests/.test(
    line,
  ),
);
console.log(interesting.slice(0, 60).join("\n"));
