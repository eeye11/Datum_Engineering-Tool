const http = require("http");
const body = JSON.stringify({
  tikz: "\\begin{tikzpicture}[x=1mm,y=1mm]\\draw (0,0)--(100,0); \\node at (50,-12) {100};\\end{tikzpicture}",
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
      console.log("STATUS", res.statusCode);
      console.log("BODY", data.slice(0, 400));
    });
  },
);
req.on("error", (e) => console.log("ERR", e.message));
req.write(body);
req.end();
