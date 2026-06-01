import { useEffect, useMemo, useRef, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "https://benapiserver.onrender.com";
const FAVORITES_KEY = "ben10_favorites";

function baseName(name) {
  return String(name).replace(/\s*\(.*?\)\s*/g, "").trim();
}

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function mixRgb(a, b, t) {
  return [
    clampByte(a[0] + (b[0] - a[0]) * t),
    clampByte(a[1] + (b[1] - a[1]) * t),
    clampByte(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgbToCss(rgb) {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image failed to load"));
    img.src = url;
  });
}

async function extractPaletteFromImage(url) {
  const img = await loadImage(url);
  if (!img.naturalWidth || !img.naturalHeight) throw new Error("Invalid image");

  const canvas = document.createElement("canvas");
  canvas.width = 40;
  canvas.height = 40;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas context unavailable");

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  let bestScore = -1;
  let best = [255, 177, 31];

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 120) continue;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const bright = (r + g + b) / 3;
    if (bright < 28) continue;

    sumR += r;
    sumG += g;
    sumB += b;
    count += 1;

    const score = sat * 1.7 + bright / 255;
    if (score > bestScore) {
      bestScore = score;
      best = [r, g, b];
    }
  }

  const avg = count > 0 ? [sumR / count, sumG / count, sumB / count] : best;
  const primary = mixRgb(best, avg, 0.35);
  const accent = mixRgb(primary, [255, 255, 255], 0.12);
  const accentSoft = mixRgb(primary, [255, 255, 255], 0.42);
  const accent2 = mixRgb(primary, [48, 228, 255], 0.42);
  const glow = mixRgb(primary, [10, 20, 35], 0.45);

  return {
    accent: rgbToCss(accent),
    accentSoft: rgbToCss(accentSoft),
    accent2: rgbToCss(accent2),
    glow: rgbToCss(glow),
  };
}

function App() {
  const audioRef = useRef(null);
  const [aliens, setAliens] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [series, setSeries] = useState("All");
  const [activeSlug, setActiveSlug] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [favorites, setFavorites] = useState(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    async function load() {
      try {
        const [aliensRes, metaRes] = await Promise.all([
          fetch(`${API_BASE}/api/aliens?limit=5000`),
          fetch(`${API_BASE}/api/meta`),
        ]);
        if (!aliensRes.ok || !metaRes.ok) {
          throw new Error("Backend API did not respond correctly");
        }
        const aliensJson = await aliensRes.json();
        const metaJson = await metaRes.json();

        setAliens(aliensJson.items || []);
        setMeta(metaJson);
        setLoadError("");
      } catch (error) {
        setLoadError("Could not load API data. Ensure backend is running on port 4000.");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  useEffect(() => {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === "Escape") setModalOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.volume = 0.35;
    audio.loop = true;

    const tryPlay = async () => {
      try {
        await audio.play();
        setAudioPlaying(true);
        setAudioBlocked(false);
      } catch {
        setAudioBlocked(true);
      }
    };

    tryPlay();

    const unlock = () => {
      if (!audioBlocked) return;
      tryPlay();
    };

    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, [audioBlocked]);

  const seriesOptions = useMemo(() => {
    const values = new Set(aliens.map((item) => item.series));
    return ["All", ...Array.from(values).sort()];
  }, [aliens]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    return aliens.filter((item) => {
      const okSeries = series === "All" || item.series === series;
      const okSearch =
        !s ||
        `${item.name} ${item.species || ""} ${item.home_planet || ""}`
          .toLowerCase()
          .includes(s);
      const okFavorite = !favoritesOnly || favorites.includes(item.slug);
      return okSeries && okSearch && okFavorite;
    });
  }, [aliens, search, series, favoritesOnly, favorites]);

  const activeAlien = useMemo(() => {
    if (!activeSlug) return filtered[0] || null;
    return filtered.find((item) => item.slug === activeSlug) || filtered[0] || null;
  }, [filtered, activeSlug]);

  useEffect(() => {
    const root = document.documentElement;
    if (!activeAlien?.image_url) return;
    let disposed = false;

    extractPaletteFromImage(`${API_BASE}${activeAlien.image_url}`)
      .then((palette) => {
        if (disposed) return;
        root.style.setProperty("--dynamic-accent", palette.accent);
        root.style.setProperty("--dynamic-accent-soft", palette.accentSoft);
        root.style.setProperty("--dynamic-accent-2", palette.accent2);
        root.style.setProperty("--dynamic-glow", palette.glow);
      })
      .catch(() => {
        if (disposed) return;
        root.style.setProperty("--dynamic-accent", "rgb(255, 177, 31)");
        root.style.setProperty("--dynamic-accent-soft", "rgb(255, 214, 155)");
        root.style.setProperty("--dynamic-accent-2", "rgb(48, 228, 255)");
        root.style.setProperty("--dynamic-glow", "rgba(48, 228, 255, 0.26)");
      });

    return () => {
      disposed = true;
    };
  }, [activeAlien]);

  const activeIndex = useMemo(
    () => filtered.findIndex((item) => item.slug === activeAlien?.slug),
    [filtered, activeAlien]
  );

  const seriesBreakdown = useMemo(() => {
    return filtered.reduce((acc, item) => {
      acc[item.series] = (acc[item.series] || 0) + 1;
      return acc;
    }, {});
  }, [filtered]);

  const relatedForms = useMemo(() => {
    if (!activeAlien) return [];
    const key = baseName(activeAlien.name).toLowerCase();
    return aliens
      .filter((item) => baseName(item.name).toLowerCase() === key && item.slug !== activeAlien.slug)
      .slice(0, 8);
  }, [aliens, activeAlien]);

  function pickRandom() {
    if (!filtered.length) return;
    const randomItem = filtered[Math.floor(Math.random() * filtered.length)];
    setActiveSlug(randomItem.slug);
  }

  function openPrev() {
    if (!filtered.length) return;
    const prev = (activeIndex - 1 + filtered.length) % filtered.length;
    setActiveSlug(filtered[prev].slug);
  }

  function openNext() {
    if (!filtered.length) return;
    const next = (activeIndex + 1) % filtered.length;
    setActiveSlug(filtered[next].slug);
  }

  function toggleFavorite(slug) {
    setFavorites((prev) =>
      prev.includes(slug) ? prev.filter((item) => item !== slug) : [...prev, slug]
    );
  }

  async function toggleAudio() {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audio.paused) {
      audio.pause();
      setAudioPlaying(false);
      return;
    }

    try {
      await audio.play();
      setAudioPlaying(true);
      setAudioBlocked(false);
    } catch {
      setAudioBlocked(true);
    }
  }

  return (
    <div className="page-shell">
      <audio ref={audioRef} src="/Ben 10.mp3" autoPlay loop preload="auto" />
      <header className="hero reveal">
        <div>
          <p className="eyebrow">Galactic Intelligence</p>
          <h1>Ben 10 Alien Archive</h1>
          <p className="lead">
            Cinematic local archive with synced backend API, downloadable image assets, and
            high-speed tactical search.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn-primary" onClick={pickRandom}>
              Surprise Me
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setFavoritesOnly((prev) => !prev)}
            >
              {favoritesOnly ? "Show All" : "Favorites Only"}
            </button>
            <button type="button" className="btn-ghost" onClick={toggleAudio}>
              {audioPlaying ? "Pause Music" : "Play Music"}
            </button>
          </div>
          {audioBlocked ? <p className="audio-note">Tap anywhere once to enable autoplay music.</p> : null}
        </div>
        <div className="meta-cards">
          <div className="meta-card">
            <span>Total Entries</span>
            <strong>{meta?.totalEntries ?? "..."}</strong>
          </div>
          <div className="meta-card">
            <span>Unique Aliens</span>
            <strong>{meta?.uniqueAliens ?? "..."}</strong>
          </div>
          <div className="meta-card">
            <span>Favorites</span>
            <strong>{favorites.length}</strong>
          </div>
        </div>
      </header>

      <section className="controls reveal delay-1">
        <input
          type="text"
          placeholder="Search by name, species, or planet"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={series} onChange={(e) => setSeries(e.target.value)}>
          {seriesOptions.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </section>

      <section className="series-strip reveal delay-2">
        {Object.entries(seriesBreakdown).map(([key, count]) => (
          <article key={key}>
            <span>{key}</span>
            <strong>{count}</strong>
          </article>
        ))}
      </section>

      {loadError ? <p className="status error">{loadError}</p> : null}

      {loading ? (
        <p className="status">Loading archive...</p>
      ) : (
        <main className="layout reveal delay-3">
          <aside className="list-panel">
            <p className="panel-title">Aliens ({filtered.length})</p>
            <div className="alien-list">
              {filtered.map((alien) => (
                <button
                  key={alien.slug}
                  type="button"
                  className={`alien-item ${activeAlien?.slug === alien.slug ? "active" : ""}`}
                  onClick={() => setActiveSlug(alien.slug)}
                >
                  <img src={`${API_BASE}${alien.image_url}`} alt={alien.name} loading="lazy" />
                  <div>
                    <h3>{alien.name}</h3>
                    <p>{alien.series}</p>
                  </div>
                  {favorites.includes(alien.slug) ? <span className="star">★</span> : null}
                </button>
              ))}
            </div>
          </aside>

          <section className="detail-panel">
            {activeAlien ? (
              <>
                <img
                  className="hero-image"
                  src={`${API_BASE}${activeAlien.image_url}`}
                  alt={activeAlien.name}
                  onClick={() => setModalOpen(true)}
                />
                <div className="detail-content">
                  <h2>{activeAlien.name}</h2>
                  <p className="detail-tag">{activeAlien.series}</p>
                  <div className="inline-actions">
                    <button type="button" className="btn-primary" onClick={() => setModalOpen(true)}>
                      View Full Image
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={() => toggleFavorite(activeAlien.slug)}
                    >
                      {favorites.includes(activeAlien.slug) ? "Remove Favorite" : "Add Favorite"}
                    </button>
                    <button type="button" className="btn-ghost" onClick={openPrev}>
                      Prev
                    </button>
                    <button type="button" className="btn-ghost" onClick={openNext}>
                      Next
                    </button>
                  </div>
                  <div className="detail-grid">
                    <article>
                      <span>Species</span>
                      <strong>{activeAlien.species || "Unknown"}</strong>
                    </article>
                    <article>
                      <span>Home Planet</span>
                      <strong>{activeAlien.home_planet || "Unknown"}</strong>
                    </article>
                  </div>
                  {relatedForms.length ? (
                    <div className="related">
                      <p className="panel-title">Related Forms</p>
                      <div className="related-list">
                        {relatedForms.map((item) => (
                          <button
                            key={item.slug}
                            type="button"
                            className="related-item"
                            onClick={() => setActiveSlug(item.slug)}
                          >
                            <img src={`${API_BASE}${item.image_url}`} alt={item.name} loading="lazy" />
                            <span>{item.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  <a href={activeAlien.wiki_url} target="_blank" rel="noreferrer">
                    Open Fandom Page
                  </a>
                </div>
              </>
            ) : (
              <p className="status">No alien matched your filters.</p>
            )}
          </section>
        </main>
      )}

      {modalOpen && activeAlien ? (
        <div
          className="modal-backdrop"
          onClick={() => setModalOpen(false)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Escape") setModalOpen(false);
          }}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setModalOpen(false)}>
              ×
            </button>
            <img src={`${API_BASE}${activeAlien.image_url}`} alt={activeAlien.name} />
            <div className="modal-caption">
              <h3>{activeAlien.name}</h3>
              <p>{activeAlien.series}</p>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default App;
