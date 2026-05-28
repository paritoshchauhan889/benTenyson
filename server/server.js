import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { URL } from "node:url";

const PORT = process.env.PORT || 4000;
const ROOT = process.cwd();
const DATA_PATH = path.join(ROOT, "data", "aliens.local.json");
const FALLBACK_DATA_PATH = path.join(ROOT, "data", "aliens.json");
const PUBLIC_DIR = path.join(ROOT, "public");
const IMAGE_DIR = path.join(PUBLIC_DIR, "images");

function readAliens() {
  const source = fs.existsSync(DATA_PATH) ? DATA_PATH : FALLBACK_DATA_PATH;
  const raw = fs.readFileSync(source, "utf-8");
  return JSON.parse(raw);
}

function toSlug(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function sendJson(res, code, payload) {
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
}

function sendHtml(res, code, html) {
  res.writeHead(code, {
    "Content-Type": "text/html; charset=utf-8",
  });
  res.end(html);
}

function renderHomePage(aliens) {
  const uniqueNames = new Set(aliens.map((a) => a.name)).size;
  const bySeries = aliens.reduce((acc, alien) => {
    acc[alien.series] = (acc[alien.series] || 0) + 1;
    return acc;
  }, {});
  const seriesCards = Object.entries(bySeries)
    .map(
      ([name, count]) => `
        <article class="series-card">
          <p>${name}</p>
          <strong>${count}</strong>
        </article>
      `
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Ben 10 API Console</title>
  <style>
    :root {
      --bg1: #02111f;
      --bg2: #0a304a;
      --surface: rgba(255,255,255,0.12);
      --line: rgba(255,255,255,0.16);
      --text: #eaf8ff;
      --muted: #a6d4e8;
      --accent: #ffb329;
      --cyan: #35dcff;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: var(--text);
      font-family: Segoe UI, sans-serif;
      background:
        radial-gradient(circle at 12% 0%, #17668c 0, transparent 40%),
        radial-gradient(circle at 100% 0%, #d17d07 0, transparent 30%),
        linear-gradient(150deg, var(--bg1), var(--bg2));
      min-height: 100vh;
    }
    .wrap { width: min(1100px, 94vw); margin: 2rem auto; display: grid; gap: 1rem; }
    .hero, .card {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 1.2rem;
      backdrop-filter: blur(8px);
    }
    .hero h1 { margin: .1rem 0 .5rem; font-size: clamp(1.6rem, 3vw, 2.4rem); }
    .muted { color: var(--muted); margin: 0; }
    .stats { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: .8rem; }
    .stat {
      background: rgba(0,0,0,.2);
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: .8rem;
    }
    .stat span { display:block; color: var(--muted); font-size: .82rem; }
    .stat strong { font-size: 1.5rem; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
    .series-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: .6rem; }
    .series-card {
      margin: 0;
      background: rgba(0,0,0,.23);
      border: 1px solid var(--line);
      border-radius: 10px;
      padding: .6rem .7rem;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: .6rem;
    }
    .series-card p { margin: 0; color: var(--muted); font-size: .9rem; }
    .series-card strong { color: var(--accent); font-size: 1.05rem; }
    .endpoint {
      display: block;
      margin: .45rem 0;
      padding: .55rem .7rem;
      background: rgba(0,0,0,.2);
      border: 1px solid var(--line);
      border-radius: 10px;
      color: var(--text);
      text-decoration: none;
    }
    .endpoint small { color: var(--cyan); }
    @media (max-width: 860px) {
      .stats, .grid { grid-template-columns: 1fr; }
      .series-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <section class="hero">
      <p style="margin:0;color:var(--cyan);letter-spacing:.12em;text-transform:uppercase;font-size:.78rem;">Backend Control Deck</p>
      <h1>Ben 10 Local Alien API</h1>
      <p class="muted">Premium backend panel with local image serving, live archive metrics, and direct endpoint access.</p>
    </section>
    <section class="stats">
      <article class="stat"><span>Total Entries</span><strong>${aliens.length}</strong></article>
      <article class="stat"><span>Unique Aliens</span><strong>${uniqueNames}</strong></article>
      <article class="stat"><span>Image Assets</span><strong>${aliens.filter((a) => a.image_url).length}</strong></article>
    </section>
    <section class="grid">
      <article class="card">
        <h3 style="margin-top:0">Series Breakdown</h3>
        <div class="series-grid">${seriesCards}</div>
      </article>
      <article class="card">
        <h3 style="margin-top:0">API Endpoints</h3>
        <a class="endpoint" href="/api/meta"><small>GET</small> /api/meta</a>
        <a class="endpoint" href="/api/aliens?limit=20"><small>GET</small> /api/aliens?limit=20</a>
        <a class="endpoint" href="/api/aliens?series=Classic"><small>GET</small> /api/aliens?series=Classic</a>
        <a class="endpoint" href="/api/aliens?search=alien"><small>GET</small> /api/aliens?search=alien</a>
        <a class="endpoint" href="/health"><small>GET</small> /health</a>
      </article>
    </section>
  </div>
</body>
</html>`;
}

function sendFile(res, filePath) {
  if (!fs.existsSync(filePath)) {
    sendJson(res, 404, { error: "File not found" });
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentTypeMap = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8",
  };

  res.writeHead(200, {
    "Content-Type": contentTypeMap[ext] || "application/octet-stream",
    "Access-Control-Allow-Origin": "*",
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  if (!req.url) {
    sendJson(res, 400, { error: "Invalid request URL" });
    return;
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  const parsed = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = parsed.pathname;

  if (pathname.startsWith("/images/")) {
    const fileName = pathname.slice("/images/".length);
    const safePath = path.normalize(fileName).replace(/^(\.\.(\/|\\|$))+/, "");
    const filePath = path.join(IMAGE_DIR, safePath);
    sendFile(res, filePath);
    return;
  }

  const aliens = readAliens().map((alien) => ({
    ...alien,
    slug: alien.slug || toSlug(`${alien.name}-${alien.series}`),
    image_url: alien.local_image || alien.image_url || null,
  }));

  if (pathname === "/api/meta") {
    const uniqueNames = new Set(aliens.map((a) => a.name)).size;
    const bySeries = aliens.reduce((acc, alien) => {
      acc[alien.series] = (acc[alien.series] || 0) + 1;
      return acc;
    }, {});
    sendJson(res, 200, {
      totalEntries: aliens.length,
      uniqueAliens: uniqueNames,
      bySeries,
    });
    return;
  }

  if (pathname === "/api/aliens") {
    const search = (parsed.searchParams.get("search") || "").trim().toLowerCase();
    const series = (parsed.searchParams.get("series") || "").trim().toLowerCase();
    const limit = Number(parsed.searchParams.get("limit") || "1000");

    let filtered = aliens;

    if (search) {
      filtered = filtered.filter((alien) => {
        const joined = `${alien.name} ${alien.species || ""} ${alien.home_planet || ""}`.toLowerCase();
        return joined.includes(search);
      });
    }

    if (series) {
      filtered = filtered.filter((alien) => alien.series.toLowerCase() === series);
    }

    sendJson(res, 200, {
      total: filtered.length,
      items: filtered.slice(0, Math.max(1, limit)),
    });
    return;
  }

  if (pathname.startsWith("/api/aliens/")) {
    const slug = pathname.slice("/api/aliens/".length);
    const alien = aliens.find((item) => item.slug === slug);
    if (!alien) {
      sendJson(res, 404, { error: "Alien not found" });
      return;
    }
    sendJson(res, 200, alien);
    return;
  }

  if (pathname === "/") {
    sendHtml(res, 200, renderHomePage(aliens));
    return;
  }

  if (pathname === "/health") {
    sendJson(res, 200, { ok: true, service: "ben10-api" });
    return;
  }

  sendJson(res, 404, { error: "Not found" });
});

server.listen(PORT, () => {
  console.log(`Ben10 API running on http://localhost:${PORT}`);
});
