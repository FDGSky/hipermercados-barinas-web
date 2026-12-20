/**
 * Discovery Home Controller (index.html)
 * - ZERO product grid on Home (all product browsing lives in buscar.html)
 * - Trending search bar, 3 co-branded store cards, Rappi/Dino logo-pin map (HIDES GPS map on Retiro en tienda)
 * - 6 real Promo Flyers -> buscar.html?promo=<key>
 * - 8 Category tiles -> buscar.html?cat=<slug>
 * - Playable @hipermercadoelplacer TikTok Contests section synced from assets/data/live.json
 */
(function () {
  "use strict";

  const E = window.HiperEngine;
  const UI = window.HiperUI;
  const CFG = window.HIPER_CONFIG || {};

  let db = null;
  let homeMapController = null;
  let tiktokClips = [];
  let activeClipIdx = 0;

  const FALLBACK_CLIPS = [
    {
      id: "7696154399197924629",
      isContest: true,
      tag: "Concurso Activo",
      title: "¡BARINAS! Es muy FÁCIL participar por un CARRO o MOTO 0 KM",
      fullDesc:
        "Al hacer tu mercado desde $50 en nuestras sedes, incluye 4 productos de nuestras marcas patrocinantes oficiales (Plumrose, Magna Alimentos, Masía, Agrolaz, Kaly, Caricias, Harina La Pampa, Frutys, Sardinas Omega, Alive) y deposita tu cupón.",
      plays: "1.4K",
      thumb: "./assets/tiktok/clip_1.webp",
      url: "https://www.tiktok.com/@hipermercadoelplacer/video/7696154399197924629",
      embedUrl: "https://www.tiktok.com/player/v1/7696154399197924629?autoplay=1&rel=0"
    },
    {
      id: "7709199609217699090",
      isContest: true,
      tag: "Concurso Activo",
      title: "Sorteo 30 de Diciembre: 2 Motos 0 KM, electrodomésticos y 20 mercados de $100",
      fullDesc:
        "Este 30 de diciembre premiamos tu fidelidad con 2 motos 0 km, 2 Smart TV, 2 cocinas, 2 neveras, 2 freidoras de aire, 2 licuadoras, 2 aires acondicionados y 20 mercados de $100.",
      plays: "6.6K",
      thumb: "./assets/tiktok/clip_2.webp",
      url: "https://www.tiktok.com/@hipermercadoelplacer/video/7709199609217699090",
      embedUrl: "https://www.tiktok.com/player/v1/7709199609217699090?autoplay=1&rel=0"
    }
  ];

  function renderTrendingStrip() {
    const row = document.getElementById("home-trending-row");
    if (!row) return;
    row.innerHTML = (CFG.TRENDING_SEARCHES || [])
      .map(t => {
        const href = t.promo
          ? `./buscar.html?promo=${encodeURIComponent(t.promo)}`
          : `./buscar.html?q=${encodeURIComponent(t.query)}`;
        return `<a class="trend-chip" href="${href}">${E.esc(t.label)}</a>`;
      })
      .join("");
  }

  function renderHomeZones() {
    const row = document.getElementById("home-zones-row");
    if (!row) return;
    row.innerHTML = (CFG.BARINAS_SECTORS || [])
      .slice(0, 7)
      .map(z => `<button type="button" class="zone-chip" data-zone-id="${E.esc(z.id)}" aria-pressed="false">${E.esc(z.name)}</button>`)
      .join("");
  }

  function renderStoresAndLocationPanel() {
    if (!db) return;
    const loc = E.getLocation();
    const isPickup = loc.fulfillmentMode === "pickup";
    const stores = E.getStoresWithDistance(db, loc);
    const nearest = stores[0];

    // Mode switch buttons
    document.querySelectorAll("[data-home-mode]").forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.homeMode === loc.fulfillmentMode));
    });

    // CRITICAL: Hide GPS map & controls completely when Retiro en tienda is selected!
    const gpsWrap = document.getElementById("home-gps-wrap");
    const pickupWrap = document.getElementById("home-pickup-wrap");
    const heading = document.getElementById("home-map-heading");
    if (gpsWrap) gpsWrap.hidden = isPickup;
    if (pickupWrap) pickupWrap.hidden = !isPickup;
    if (heading) {
      heading.textContent = isPickup ? "Retiro en Tienda · Elige tu Sede" : "Ubicación y Entrega en Barinas";
    }

    if (!isPickup) {
      document.querySelectorAll("#home-zones-row .zone-chip").forEach(chip => {
        chip.setAttribute("aria-pressed", String(chip.dataset.zoneId === loc.sectorId));
      });
      const secEl = document.getElementById("home-sector-readout");
      const nearEl = document.getElementById("home-nearest-readout");
      const gmLink = document.getElementById("home-gmaps-link");
      if (secEl) secEl.textContent = loc.sectorName;
      if (nearEl && nearest) {
        nearEl.textContent = `${nearest.name.replace("Hipermercado ", "").replace("Inversiones ", "")} (${nearest.distanceKm?.toFixed(1)} km)`;
      }
      if (gmLink) gmLink.href = `https://maps.google.com/?q=${loc.lat},${loc.lng}`;

      if (!homeMapController) {
        homeMapController = UI.mountBarinasMap("home-map-canvas", { zoom: 13 });
      } else {
        homeMapController.sync(loc);
        homeMapController.invalidate();
      }
    } else {
      const pickupList = document.getElementById("home-pickup-list");
      if (pickupList) {
        pickupList.innerHTML = db.stores
          .map(s => {
            const active = s.slug === loc.pickupStoreSlug;
            const gm = `https://maps.google.com/?q=${s.lat},${s.lng}`;
            return `
              <button type="button" class="fp-store-pick" data-pickup-slug="${E.esc(s.slug)}" aria-pressed="${String(active)}">
                <img src="${E.esc(s.logo)}" alt="${E.esc(s.name)}" />
                <div style="flex:1;min-width:0">
                  <strong>${E.esc(s.name)} ${active ? "✓" : ""}</strong>
                  <span>${E.esc(s.address)}</span>
                  <span style="color:var(--brand);font-weight:700">${E.esc(s.hours)}</span>
                </div>
              </button>
            `;
          })
          .join("");
      }
    }

    // 3 Equal Co-Branded Store Cards
    const trio = document.getElementById("stores-trio");
    if (trio) {
      trio.innerHTML = stores
        .map((s, idx) => {
          const isHighlight = isPickup ? s.slug === loc.pickupStoreSlug : idx === 0;
          const badgeText = isPickup
            ? s.slug === loc.pickupStoreSlug
              ? "Retiro elegido"
              : s.sector
            : idx === 0
            ? `Más cercana · ${s.distanceKm?.toFixed(1)} km`
            : `${s.distanceKm?.toFixed(1)} km`;
          return `
            <article class="store-mini-card ${isHighlight ? "is-nearest" : ""}" data-store="${E.esc(s.slug)}">
              <div class="store-mini-top">
                <img src="${E.esc(s.logo)}" alt="${E.esc(s.name)}" />
                <span class="dist-pill tabular">${E.esc(badgeText)}</span>
              </div>
              <div class="store-mini-name">${E.esc(s.name)}</div>
              <div class="store-mini-meta">${E.esc(s.sector)} · ${E.esc(s.hours)}</div>
              <div class="store-mini-foot">
                <a class="store-ig-link" href="${E.safeUrl(s.instagram)}" target="_blank" rel="noopener noreferrer" title="${E.esc(s.instagramHandle)}">Instagram ↗</a>
                <a class="store-ig-link" style="color:var(--brand-dark)" href="./buscar.html?store=${encodeURIComponent(s.slug)}">Ver stock →</a>
              </div>
            </article>
          `;
        })
        .join("");
    }
  }

  function renderFlyers() {
    const grid = document.getElementById("flyers-grid");
    if (!grid) return;
    grid.innerHTML = (CFG.FLYERS || [])
      .map(f => {
        const count = (f.productIds || []).length;
        return `
          <a href="./buscar.html?promo=${encodeURIComponent(f.key)}" class="flyer-card" style="--flyer-accent:${E.esc(f.accent)}">
            <div class="flyer-media">
              <img src="${E.esc(f.image)}" alt="Flyer ${E.esc(f.title)}" loading="lazy" />
            </div>
            <div class="flyer-body">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <span class="badge badge-promo">${E.esc(f.badge)}</span>
                <span style="font-size:11.5px;font-weight:700;color:var(--muted)">${count} productos</span>
              </div>
              <h3>${E.esc(f.title)}</h3>
              <p>${E.esc(f.subtitle)}</p>
              <span class="flyer-cta">Abrir oferta en el buscador →</span>
            </div>
          </a>
        `;
      })
      .join("");
  }

  function renderCategories() {
    const grid = document.getElementById("home-cats-grid");
    if (!grid) return;
    grid.innerHTML = (CFG.HOME_CATEGORIES || [])
      .map(c => {
        return `
          <a href="./buscar.html?cat=${encodeURIComponent(c.slug)}" class="cat-home-card" style="--cat-accent:${E.esc(c.accent)}">
            <img src="${E.esc(c.image)}" alt="${E.esc(c.name)}" loading="lazy" />
            <div class="cat-home-body">
              <strong>${E.esc(c.name)}</strong>
              <span>${E.esc(c.sub)}</span>
            </div>
          </a>
        `;
      })
      .join("");
  }

  function renderTikTokStage(autoplayEmbed) {
    const clip = tiktokClips[activeClipIdx] || FALLBACK_CLIPS[0];
    const screen = document.getElementById("tt-screen");
    const rulesEl = document.getElementById("tt-rules-text");
    if (rulesEl) {
      rulesEl.textContent = clip.fullDesc || clip.title;
    }
    if (!screen) return;

    if (autoplayEmbed) {
      screen.innerHTML = `
        <iframe
          src="${E.safeUrl(clip.embedUrl)}"
          title="Video TikTok @hipermercadoelplacer"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"
        ></iframe>
      `;
    } else {
      screen.innerHTML = `
        <img src="${E.esc(clip.thumb)}" alt="${E.esc(clip.title)}" />
        <button type="button" id="tt-play-btn" class="tt-play-overlay" aria-label="Reproducir video de concurso en TikTok">
          <span class="tt-play-circle" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
          </span>
          <span class="tt-clip-tag" style="background:var(--accent-orange);color:#FFF">${E.esc(clip.tag)} · ${E.esc(clip.plays)} vistas</span>
          <strong style="font-size:14px;line-height:1.3;margin-top:4px">${E.esc(clip.title)}</strong>
        </button>
      `;
    }
  }

  function renderTikTokPlaylist() {
    const list = document.getElementById("tt-playlist");
    if (!list) return;
    list.innerHTML = tiktokClips
      .slice(0, 4)
      .map((c, idx) => {
        const selected = idx === activeClipIdx;
        return `
          <button type="button" class="tt-clip-btn" data-tt-idx="${idx}" role="tab" aria-selected="${String(selected)}">
            <img src="${E.esc(c.thumb)}" alt="${E.esc(c.title)}" loading="lazy" />
            <div style="min-width:0">
              <span class="tt-clip-tag">${E.esc(c.tag)} · ${E.esc(c.plays)}</span>
              <strong>${E.esc(c.title)}</strong>
              <p>Toca para ver el video y las reglas de participación</p>
            </div>
            <span style="font-weight:800;color:var(--accent-orange);font-size:18px" aria-hidden="true">▶</span>
          </button>
        `;
      })
      .join("");
  }

  async function initTikTokContests() {
    const live = await E.fetchLiveFeed();
    tiktokClips = live?.tiktok?.clips?.length ? live.tiktok.clips : FALLBACK_CLIPS;
    activeClipIdx = 0;
    renderTikTokStage(false);
    renderTikTokPlaylist();
  }

  function bindHomeEvents() {
    document.querySelectorAll("[data-home-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.homeMode;
        E.setLocation({ fulfillmentMode: mode });
        UI.showToast(mode === "pickup" ? "Retiro en tienda activado — mapa GPS oculto." : "Modo Delivery activado.");
      });
    });

    document.getElementById("home-gps-btn")?.addEventListener("click", () => {
      UI.requestBrowserGps(document.getElementById("home-gps-feedback"));
    });

    document.getElementById("tt-playlist")?.addEventListener("click", e => {
      const btn = e.target.closest("[data-tt-idx]");
      if (!btn) return;
      activeClipIdx = Number(btn.dataset.ttIdx) || 0;
      renderTikTokPlaylist();
      renderTikTokStage(true);
    });

    document.getElementById("tt-screen")?.addEventListener("click", e => {
      if (e.target.closest("#tt-play-btn")) {
        renderTikTokStage(true);
      }
    });
  }

  async function boot() {
    db = await UI.bootShared({ page: "home" });
    renderTrendingStrip();
    renderHomeZones();
    renderStoresAndLocationPanel();
    renderFlyers();
    renderCategories();
    bindHomeEvents();
    await initTikTokContests();

    E.subscribe(async () => {
      db = await E.initDb();
      renderStoresAndLocationPanel();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
