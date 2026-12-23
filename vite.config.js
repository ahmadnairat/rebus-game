import { createReadStream, existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const cardName = /^card_\d+\.png$/;

function sendCard(req, res, next) {
  const pathname = decodeURIComponent((req.url || "/").split("?")[0]);
  const name = pathname.replace(/^\/+/, "");
  if (!cardName.test(name)) return next();
  const file = join(root, name);
  if (!existsSync(file)) return next();
  res.setHeader("Content-Type", "image/png");
  res.setHeader("Cache-Control", "no-cache");
  const stream = createReadStream(file);
  stream.on("error", () => {
    if (!res.headersSent) res.statusCode = 500;
    res.end();
  });
  stream.pipe(res);
}

export default defineConfig({
  server: {
    port: 5174,
    strictPort: true,
  },
  preview: {
    port: 5174,
    strictPort: true,
  },
  plugins: [
    {
      name: "serve-rebus-cards",
      configureServer(server) {
        server.middlewares.use(sendCard);
      },
      configurePreviewServer(server) {
        server.middlewares.use(sendCard);
      },
      generateBundle() {
        for (const name of readdirSync(root)) {
          if (!cardName.test(name)) continue;
          this.emitFile({
            type: "asset",
            fileName: name,
            source: readFileSync(join(root, name)),
          });
        }
      },
    },
  ],
});
