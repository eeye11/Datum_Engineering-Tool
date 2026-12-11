const http = require("http");
const body = JSON.stringify({
  tikz: "\\begin{tikzpicture}[x=1mm,y=1mm]\\draw (0,0)--(100,0); \\node at (50,-12) {100 mm};\\end{tikzpicture}",
  anchorOrigin: [0, 0],
});
const req = http.request(
  {
    host: "localhost",
    port: 3000,
    path: "/api/render-tikz",
    method: "POST",
    headers: {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
    },
  },
  (res) => {
    let data = "";
    res.on("data", (c) => (data += c));
    res.on("end", () => {
      let json;
      try {
        json = JSON.parse(data);
      } catch {
        console.log("RAW", data.slice(0, 500));
        return;
      }
      const svg = json.svg || json.output || json.result || json;
      const str = typeof svg === "string" ? svg : JSON.stringify(svg);
      // Print every <text>, <tspan>, and the root svg width/viewBox.
      const rootTag = (str.match(/<svg[^>]*>/) || [])[0] || "";
      const texts = [...str.matchAll(/<text[^>]*>[\s\S]*?<\/text>/g)].map((m) =>
        m[0].slice(0, 300),
      );
      const tspans = [...str.matchAll(/<tspan[^>]*>/g)].map((m) => m[0]);
      console.log("ROOT", rootTag);
      console.log("TEXTS", JSON.stringify(texts, null, 2));
      console.log("TSPANS", JSON.stringify(tspans, null, 2));
    });
  },
);
req.on("error", (e) => console.log("ERR", e.message));
req.write(body);
req.end();
