/**
 * Discovery Home Controller v3.1 (index.html)
 * - Full-width Panoramic Barinas HD Map Hero with 3 exact geographic logo dots
 * - Auto-moving Promotional Banners Carousel (zero eyebrow tags)
 * - Ofertas cards (uncropped 1:1 flyers -> buscar.html?promo=<key>)
 * - Productos Nuevos banner strip -> buscar.html?nuevo=1 / direct product search
 * - Rotating Contests Banner Carousel (uncropped square flyers + direct video/IG links)
 * - TikTok Contests Player displaying ONLY genuine contest videos (7696154399197924629 & 7709199609217699090)
 */
(function () {
  "use strict";

  const E = window.HiperEngine;
  const UI = window.HiperUI;
  const CFG = window.HIPER_CONFIG || {};

  let db = null;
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
      tag: "Sorteo 30 Dic",
      title: "Sorteo 30 de Diciembre: 2 Motos 0 KM, electrodomésticos y 20 mercados de $100",
      fullDesc:
        "Este 30 de diciembre premiamos tu fidelidad con 2 motos 0 km, 2 Smart TV, 2 cocinas, 2 neveras, 2 freidoras de aire, 2 licuadoras, 2 aires acondicionados y 20 mercados de $100.",
      plays: "6.6K",
      thumb: "./assets/tiktok/clip_2.webp",
      url: "https://www.tiktok.com/@hipermercadoelplacer/video/7709199609217699090",
      embedUrl: "https://www.tiktok.com/player/v1/7709199609217699090?autoplay=1&rel=0"
    }
  ];

  // Verified linear Mercator projection of barinas-map-hero.webp anchored at El Placer
  const HERO_REF = { lat: 8.617188, lng: -70.251953, leftPct: 40.63, topPct: 58.53, dLeftPerLng: 872.2, dTopPerLat: -2352.7 };

  function latLngToHeroPct(lat, lng) {
    const rawLeft = HERO_REF.leftPct + (lng - HERO_REF.lng) * HERO_REF.dLeftPerLng;
    const rawTop = HERO_REF.topPct + (lat - HERO_REF.lat) * HERO_REF.dTopPerLat;
    return {
      leftPct: Math.min(96, Math.max(4, rawLeft)),
      topPct: Math.min(94, Math.max(6, rawTop))
    };
  }

  function heroPctToLatLng(leftPct, topPct) {
    return {
      lat: Number((HERO_REF.lat + (topPct - HERO_REF.topPct) / HERO_REF.dTopPerLat).toFixed(6)),
      lng: Number((HERO_REF.lng + (leftPct - HERO_REF.leftPct) / HERO_REF.dLeftPerLng).toFixed(6))
    };
  }

  function renderHeroMapDots() {
    const mount = document.getElementById("hero-map-dots");
    if (!mount || !db) return;
    const loc = E.getLocation();
    const stores = E.getStoresWithDistance(db, loc);
    const nearest = stores[0];
    const storeDotsHtml = stores
      .map(s => {
        const pin = s.heroPin || { leftPct: 50, topPct: 50 };
        const shortName = s.name.replace("Hipermercado ", "").replace("Inversiones ", "");
        const dist = s.distanceKm != null ? `${s.distanceKm.toFixed(1)} km` : s.sector;
        return `
          <a
            href="./buscar.html?store=${encodeURIComponent(s.slug)}"
            class="hero-store-dot"
            data-hero-store="${E.esc(s.slug)}"
            style="--pin-x:${pin.leftPct}%;--pin-y:${pin.topPct}%;--dot-color:${E.esc(s.color || "#1B6B24")}"
            title="Ver stock en ${E.esc(s.name)} (${E.esc(s.sector)})"
          >
            <img src="${E.esc(s.logo)}" alt="${E.esc(s.name)}" />
            <span class="hero-store-dot-meta">
              <strong>${E.esc(shortName)}</strong>
              <span>${E.esc(s.sector)} · ${E.esc(dist)}</span>
            </span>
          </a>
        `;
      })
      .join("");

    let userDotHtml = "";
    if (loc.fulfillmentMode !== "pickup" && nearest && Number.isFinite(loc.lat) && Number.isFinite(loc.lng)) {
      const pos = latLngToHeroPct(loc.lat, loc.lng);
      const nearShort = nearest.name.replace("Hipermercado ", "").replace("Inversiones ", "");
      const col = nearest.color || "#EA580C";
      userDotHtml = `
        <div
          id="hero-user-dot"
          class="hero-user-dot"
          data-nearest-store="${E.esc(nearest.slug)}"
          style="--user-x:${pos.leftPct.toFixed(2)}%;--user-y:${pos.topPct.toFixed(2)}%;--user-dot-color:${E.esc(col)}"
          title="Tu ubicación en Barinas · Más cercana: ${E.esc(nearShort)}"
          aria-label="Tu ubicación en Barinas · Más cercana: ${E.esc(nearShort)}"
        ></div>
      `;
    }

    mount.innerHTML = storeDotsHtml + userDotHtml;
  }

  function mountCarousel({ shellId, trackId, dotsId, prevId, nextId, count, intervalMs }) {
    const shell = document.getElementById(shellId);
    const track = document.getElementById(trackId);
    const dotsWrap = document.getElementById(dotsId);
    const prevBtn = document.getElementById(prevId);
    const nextBtn = document.getElementById(nextId);
    if (!shell || !track || !count) return;

    let idx = 0;
    let timer = null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (dotsWrap) {
      dotsWrap.innerHTML = Array.from({ length: count })
        .map(
          (_, i) =>
            `<button type="button" class="carousel-dot" data-slide-idx="${i}" role="tab" aria-selected="${String(i === 0)}" aria-label="Ir al banner ${i + 1}"></button>`
        )
        .join("");
    }

    function goTo(nextIdx) {
      idx = ((nextIdx % count) + count) % count;
      track.style.transform = `translateX(-${idx * 100}%)`;
      if (dotsWrap) {
        dotsWrap.querySelectorAll(".carousel-dot").forEach((d, i) => {
          d.setAttribute("aria-selected", String(i === idx));
        });
      }
    }

    function start() {
      if (reducedMotion || count <= 1) return;
      clearInterval(timer);
      timer = setInterval(() => goTo(idx + 1), intervalMs);
    }
    function stop() {
      clearInterval(timer);
    }

    prevBtn?.addEventListener("click", () => {
      goTo(idx - 1);
      start();
    });
    nextBtn?.addEventListener("click", () => {
      goTo(idx + 1);
      start();
    });
    dotsWrap?.addEventListener("click", e => {
      const dot = e.target.closest("[data-slide-idx]");
      if (!dot) return;
      goTo(Number(dot.dataset.slideIdx) || 0);
      start();
    });

    shell.addEventListener("mouseenter", stop);
    shell.addEventListener("mouseleave", start);
    shell.addEventListener("focusin", stop);
    shell.addEventListener("focusout", start);

    goTo(0);
    start();
  }

  function renderPromoCarousel() {
    const track = document.getElementById("promo-carousel-track");
    const banners = CFG.PROMO_BANNERS || [];
    if (!track || !banners.length) return;

    track.innerHTML = banners
      .map(
        b => `
        <a href="${E.esc(b.href)}" class="promo-slide" style="--slide-bg:${E.esc(b.theme)}">
          <div>
            <h2>${E.esc(b.title)}</h2>
            <p>${E.esc(b.desc)}</p>
            <span class="promo-slide-cta">${E.esc(b.cta)}</span>
          </div>
          <div class="promo-slide-visuals" aria-hidden="true">
            ${(b.images || [])
              .map(src => `<img src="${E.esc(src)}" alt="" width="240" height="180" decoding="async" />`)
              .join("")}
          </div>
        </a>`
      )
      .join("");

    mountCarousel({
      shellId: "promo-carousel",
      trackId: "promo-carousel-track",
      dotsId: "promo-carousel-dots",
      prevId: "promo-prev",
      nextId: "promo-next",
      count: banners.length,
      intervalMs: 5500
    });
  }

  function renderOffers() {
    const grid = document.getElementById("flyers-grid");
    if (!grid) return;
    grid.innerHTML = (CFG.FLYERS || [])
      .map(f => {
        const count = (f.productIds || []).length;
        return `
          <a href="./buscar.html?promo=${encodeURIComponent(f.key)}" class="flyer-card" style="--flyer-accent:${E.esc(f.accent)}">
            <div class="flyer-media">
              <img src="${E.esc(f.image)}" alt="Ofertas ${E.esc(f.title)}" loading="lazy" />
            </div>
            <div class="flyer-body">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
                <span class="badge badge-promo">${E.esc(f.badge)}</span>
                <span style="font-size:11.5px;font-weight:700;color:var(--muted)">${count} productos</span>
              </div>
              <h3>${E.esc(f.title)}</h3>
              <p>${E.esc(f.subtitle)}</p>
              <span class="flyer-cta">Ver productos en oferta →</span>
            </div>
          </a>
        `;
      })
      .join("");
  }

  function renderNewProducts() {
    const grid = document.getElementById("new-products-grid");
    if (!grid || !db) return;
    const list = (db.products || []).filter(p => p.isNew).slice(0, 6);
    grid.innerHTML = list
      .map(p => {
        const pricing = E.getProductDisplayPrice(p, null);
        return `
          <a href="./buscar.html?q=${encodeURIComponent(p.brand + " " + p.name)}" class="new-prod-tile">
            <img src="${E.esc(p.image)}" class="new-prod-img" alt="${E.esc(p.brand)} ${E.esc(p.name)}" loading="lazy" />
            <span class="new-prod-brand">${E.esc(p.brand)}</span>
            <span class="new-prod-name">${E.esc(p.name)}</span>
            <div class="new-prod-price tabular">
              <strong>${E.formatUsd(pricing.effective)}</strong>
              <span>Nuevo</span>
            </div>
          </a>
        `;
      })
      .join("");
  }

  function renderContestCarousel() {
    const track = document.getElementById("contest-carousel-track");
    const contests = CFG.CONTEST_BANNERS || [];
    if (!track || !contests.length) return;

    track.innerHTML = contests
      .map(c => {
        const extAttrs = c.external ? 'target="_blank" rel="noopener noreferrer"' : "";
        const secondaryBtn = c.secondaryHref
          ? `<a href="${E.esc(c.secondaryHref)}" class="btn btn-outline btn-sm">${E.esc(c.secondaryLabel)}</a>`
          : "";
        const mediaStyle = c.flyerBg ? `style="--contest-media-bg:${E.esc(c.flyerBg)}"` : "";
        const imgClass = c.isSquareFlyer ? "is-square-flyer" : "";
        return `
          <article class="contest-slide" style="--contest-accent:${E.esc(c.accent || "#EA580C")}">
            <div class="contest-slide-media" ${mediaStyle}>
              <img src="${E.esc(c.image)}" class="${imgClass}" alt="${E.esc(c.title)}" decoding="async" />
            </div>
            <div class="contest-slide-body">
              <h3>${E.esc(c.title)}</h3>
              <p>${E.esc(c.desc)}</p>
              <div class="contest-slide-actions">
                <a href="${E.safeUrl(c.href)}" ${extAttrs} class="btn btn-orange btn-sm">${E.esc(c.ctaLabel)}</a>
                ${secondaryBtn}
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    mountCarousel({
      shellId: "contest-carousel",
      trackId: "contest-carousel-track",
      dotsId: "contest-carousel-dots",
      prevId: "contest-prev",
      nextId: "contest-next",
      count: contests.length,
      intervalMs: 6500
    });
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
          <strong style="font-size:14px;line-height:1.3;margin-top:4px">${E.esc(clip.title)}</strong>
        </button>
      `;
    }
  }

  function renderTikTokPlaylist() {
    const list = document.getElementById("tt-playlist");
    if (!list) return;
    list.innerHTML = tiktokClips
      .map((c, idx) => {
        const selected = idx === activeClipIdx;
        return `
          <button type="button" class="tt-clip-btn" data-tt-idx="${idx}" role="tab" aria-selected="${String(selected)}">
            <img src="${E.esc(c.thumb)}" alt="${E.esc(c.title)}" loading="lazy" />
            <div style="min-width:0">
              <strong>${E.esc(c.title)}</strong>
              <p>Toca para ver el video oficial y los pasos del sorteo (${E.esc(c.plays)} vistas)</p>
            </div>
            <span style="font-weight:800;color:var(--accent-orange);font-size:18px" aria-hidden="true">▶</span>
          </button>
        `;
      })
      .join("");
  }

  async function initTikTokContests() {
    const live = await E.fetchLiveFeed();
    const rawClips = live?.tiktok?.clips || [];
    const contestOnly = rawClips.filter(c => c.isContest === true);
    tiktokClips = contestOnly.length ? contestOnly : FALLBACK_CLIPS;
    activeClipIdx = 0;
    renderTikTokStage(false);
    renderTikTokPlaylist();
  }

  function bindHomeEvents() {
    document.querySelector(".map-hero-stage")?.addEventListener("click", e => {
      if (e.target.closest("a, button")) return;
      const stage = e.currentTarget;
      const rect = stage.getBoundingClientRect();
      const leftPct = ((e.clientX - rect.left) / rect.width) * 100;
      const topPct = ((e.clientY - rect.top) / rect.height) * 100;
      const { lat, lng } = heroPctToLatLng(leftPct, topPct);
      const near = E.getStoresWithDistance(db, { lat, lng })[0];
      E.setLocation({
        sectorId: "custom",
        sectorName: near ? `Cerca de ${near.name.replace("Hipermercado ", "").replace("Inversiones ", "")}` : "Punto en Barinas",
        lat,
        lng,
        source: "map",
        fulfillmentMode: "delivery"
      });
      if (near) {
        UI.showToast(`Ubicación actualizada · Sede más cercana: ${near.name.replace("Hipermercado ", "").replace("Inversiones ", "")}`);
      }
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
    renderHeroMapDots();
    renderPromoCarousel();
    renderOffers();
    renderNewProducts();
    renderContestCarousel();
    bindHomeEvents();
    await initTikTokContests();

    E.subscribe(async () => {
      db = await E.initDb();
      renderHeroMapDots();
      renderNewProducts();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
