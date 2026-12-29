import express from "express";
import path from "path";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '50mb' }));

  // Forward only the operations used by WriterSync. Binary ZIP data crosses
  // the JSON bridge as base64, just as it does on Android.
  app.post("/api/webdav", async (req, res) => {
    try {
      const { url, method, authorization, content, etag, create, ifNoneMatch } = req.body;
      if (!["PROPFIND", "MKCOL", "GET", "PUT"].includes(method) ||
          (method === "PUT" && !url.endsWith(".zip"))) {
        res.sendStatus(400);
        return;
      }
      const headers = new Headers({ Authorization: authorization, "Cache-Control": "no-cache" });
      if (method === "PROPFIND") headers.set("Depth", "0");
      if (method === "GET" && ifNoneMatch) headers.set("If-None-Match", ifNoneMatch);
      if (method === "PUT") {
        headers.set("Content-Type", "application/zip");
        if (create) headers.set("If-None-Match", "*");
        if (etag) headers.set("If-Match", etag);
      }
      const response = await fetch(url, {
        method, headers, redirect: "manual", signal: AbortSignal.timeout(120_000),
        body: method === "PUT" ? Buffer.from(content, "base64") : undefined,
      });
      let data: string | undefined;
      if (method === "GET" && response.status === 200) {
        data = url.endsWith(".zip")
          ? Buffer.from(await response.arrayBuffer()).toString("base64")
          : await response.text();
      } else {
        await response.body?.cancel();
      }
      res.json({ status: response.status, etag: response.headers.get("etag"), content: data });
    } catch {
      res.status(502).json({ error: "无法连接 WebDAV，请检查地址或网络" });
    }
  });
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production" && !process.argv.includes("--production")) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
