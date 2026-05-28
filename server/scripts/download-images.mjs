import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const sourcePath = path.join(rootDir, "data", "aliens.json");
const outPath = path.join(rootDir, "data", "aliens.local.json");
const imagesDir = path.join(rootDir, "public", "images");

function toSlug(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function extFromUrl(urlString) {
  try {
    const url = new URL(urlString);
    const ext = path.extname(url.pathname);
    if (ext && ext.length <= 5) return ext.toLowerCase();
  } catch {
    return ".png";
  }
  return ".png";
}

async function fetchWithRetry(url, maxRetries = 4) {
  let lastError;
  for (let i = 0; i <= maxRetries; i += 1) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Ben10APIBot/1.0" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (error) {
      lastError = error;
      const delayMs = 600 * (i + 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function main() {
  await fs.mkdir(imagesDir, { recursive: true });

  const raw = await fs.readFile(sourcePath, "utf-8");
  const aliens = JSON.parse(raw);

  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  const usedNames = new Set();

  for (let i = 0; i < aliens.length; i += 1) {
    const alien = aliens[i];
    const baseSlug = toSlug(`${alien.name}-${alien.series}`);
    let slug = baseSlug || `alien-${i + 1}`;
    let suffix = 2;
    while (usedNames.has(slug)) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
    usedNames.add(slug);

    const ext = extFromUrl(alien.image_url || "");
    const fileName = `${slug}${ext}`;
    const filePath = path.join(imagesDir, fileName);
    const localPath = `/images/${fileName}`;

    alien.slug = slug;
    alien.local_image = localPath;

    if (!alien.image_url) {
      failed += 1;
      continue;
    }

    try {
      await fs.access(filePath);
      skipped += 1;
      continue;
    } catch {
      // file does not exist yet
    }

    try {
      const res = await fetchWithRetry(alien.image_url);
      const arrayBuffer = await res.arrayBuffer();
      await fs.writeFile(filePath, Buffer.from(arrayBuffer));
      downloaded += 1;
      console.log(`[${i + 1}/${aliens.length}] downloaded ${fileName}`);
    } catch (error) {
      failed += 1;
      console.warn(`[${i + 1}/${aliens.length}] failed ${alien.name}: ${error.message}`);
    }
  }

  await fs.writeFile(outPath, JSON.stringify(aliens, null, 2), "utf-8");
  console.log(`Done. downloaded=${downloaded}, skipped=${skipped}, failed=${failed}`);
  console.log(`Saved data: ${outPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
