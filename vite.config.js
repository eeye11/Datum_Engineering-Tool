import { defineConfig } from "vite";

/*
 * DAETUM is a static site: `npm run build` writes plain files to dist/ that
 * any web server (GitHub Pages, a university web host) can serve.
 *
 * base "./" makes every asset URL relative, so the build works from a
 * sub-path such as https://example.github.io/daetum/ without being told
 * where it will live.
 *
 * The /api requests (TikZ rendering) are only available when the optional
 * Node server is running; in development they are proxied to it.
 *
 * THE PROXY TARGET IS THE SERVER'S OWN PORT. It used to be hard-coded to 3000,
 * so a renderer started with `PORT=5099` - or any other port, as production
 * often is - was never reached: every `/api/render-tikz` from the dev server
 * came back 502 Gateway Error, the canvas had no compiled picture, and the
 * Drawing Space fell back to its live model. That looked like "the canvas
 * disagrees with the source", when in fact nothing had been compiled at all.
 *
 *   npm start                 the renderer on 3000, proxied as before
 *   PORT=5099 npm start       the renderer on 5099; start Vite with the same
 *                             PORT to proxy to it
 *   DAETUM_API_PORT=5099 npm run dev   proxy to a server on another port
 *
 * A 502 from this proxy means exactly one thing: no server is listening on the
 * target port. The fix is to start it; the message the canvas shows says so.
 */
const apiPort = Number(process.env.DAETUM_API_PORT || process.env.PORT) || 3000;

export default defineConfig({
    base: "./",
    server: {
        port: 5173,
        proxy: {
            "/api": `http://localhost:${apiPort}`
        }
    },
    build: {
        outDir: "dist",
        emptyOutDir: true,
        sourcemap: true,
        target: "es2022"
    }
});
