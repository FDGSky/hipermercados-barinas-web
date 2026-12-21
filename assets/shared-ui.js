/**
 * Shared UI Chrome & Interactive Engines (Home + Dedicated Search Page)
 * - Vibrant 3-Brand Header (ZERO top utility strip above header)
 * - Walmart-style "¿Cómo quieres tu pedido?" Popover (Delivery with Rappi/Dino GPS Map vs Pickup that HIDES GPS Map!)
 * - Smart Predictive Search Dropdown (NLP Intent + Typo Tolerance + Trending Chips + Error state)
 * - Preserved 10/10 Cart Drawer, Checkout Modal, Email Account Modal & Legal Modal
 * - Reusable Barinas Map Builder (Google Street Tiles + OSM fallback + 3 Real Store Logo Pins + Nominatim)
 */
(function (global) {
  "use strict";

  const E = global.HiperEngine;
  const CFG = global.HIPER_CONFIG || {};

  let db = null;
  let pageOpts = { page: "home", onSearchSubmit: null, getStoreFilter: null };
  let authTab = "login";
  let toastTimer = null;
  let fpMapController = null;
  const activeMaps = new Set();

  // === TOAST ===
  function showToast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
  }

  // === OFFLINE BANNER ===
  function syncOnlineState() {
    const b = document.getElementById("offline-banner");
    if (b) b.hidden = navigator.onLine;
  }
  global.addEventListener("online", syncOnlineState);
  global.addEventListener("offline", syncOnlineState);

  // === REVERSE GEOCODING (NOMINATIM - SAME AS RAPPI/DINO) ===
  async function reverseGeocodeBarinas(lat, lng) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=16`;
      const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
      if (!res.ok) return null;
      const data = await res.json();
      const addr = data.address || {};
      const parts = [addr.road || addr.neighbourhood || addr.suburb || addr.quarter, addr.city || addr.town || "Barinas"].filter(Boolean);
      return parts.length ? parts.join(", ") : null;
    } catch (_) {
      return null;
    }
  }

  // === REUSABLE RAPPI/DINO-STYLE BARINAS MAP WITH 3 REAL LOGO PINS ===
  function mountBarinasMap(containerId, opts) {
    const el = document.getElementById(containerId);
    if (!el || typeof global.L === "undefined") return null;

    const loc = E.getLocation();
    const map = global.L.map(containerId, {
      scrollWheelZoom: false,
      zoomControl: true
    }).setView([loc.lat, loc.lng], (opts && opts.zoom) || 13);

    // Google Street Tiles (Rappi / Dino style) with automatic OpenStreetMap fallback
    const gTiles = global.L.tileLayer("https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
      maxZoom: 19,
      attribution: "Map data © Google"
    });
    let fallbackAdded = false;
    gTiles.on("tileerror", () => {
      if (fallbackAdded) return;
      fallbackAdded = true;
      global.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap"
      }).addTo(map);
    });
    gTiles.addTo(map);

    // Plot the 3 Partner Hypermarkets using their REAL LOGOS as pins!
    const stores = (db && db.stores) || CFG.STORES || [];
    const boundsPts = [];
    stores.forEach(s => {
      if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) return;
      boundsPts.push([s.lat, s.lng]);
      const pinIcon = global.L.divIcon({
        className: "logo-pin-wrapper",
        html: `<div class="logo-map-pin" style="--pin-color:${E.esc(s.color || "#1B6B24")}" title="${E.esc(s.name)}"><img src="${E.esc(s.logo)}" alt="${E.esc(s.name)}" style="height:22px;max-width:44px;width:auto;object-fit:contain" /></div>`,
        iconSize: [62, 36],
        iconAnchor: [31, 18],
        popupAnchor: [0, -18]
      });
      const gmUrl = `https://maps.google.com/?q=${s.lat},${s.lng}`;
      global.L.marker([s.lat, s.lng], { icon: pinIcon, zIndexOffset: 200 })
        .addTo(map)
        .bindPopup(
          `<div style="min-width:170px">
            <strong style="display:block;margin-bottom:3px;color:#111827">${E.esc(s.name)}</strong>
            <span style="display:block;font-size:12px;color:#4B5563;margin-bottom:4px">${E.esc(s.address)}</span>
            <span style="display:block;font-size:11.5px;color:#1B6B24;font-weight:700;margin-bottom:6px">${E.esc(s.hours)}</span>
            <a href="${E.safeUrl(gmUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;font-weight:700;color:#0B2B7A;text-decoration:underline">Abrir sede en Google Maps ↗</a>
          </div>`
        );
    });

    function getNearestForCoords(lat, lng) {
      const ranked = E.getStoresWithDistance(db || { stores }, { lat, lng });
      return ranked[0] || stores[0] || { slug: "el-placer", name: "Hipermercado El Placer", color: "#EA580C", distanceKm: 0 };
    }

    function buildUserDotIcon(nearest) {
      const col = (nearest && nearest.color) || "#EA580C";
      const shortName = nearest ? nearest.name.replace("Hipermercado ", "").replace("Inversiones ", "") : "El Placer";
      return global.L.divIcon({
        className: "user-pin-wrapper",
        html: `<div class="user-map-dot" data-nearest-store="${E.esc(nearest?.slug || "")}" style="--user-dot-color:${E.esc(col)}" title="Tu ubicación · Más cercana: ${E.esc(shortName)}"></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11]
      });
    }

    function updateUserMarkerAppearance(lat, lng) {
      const near = getNearestForCoords(lat, lng);
      const col = near.color || "#EA580C";
      const dotEl = userMarker.getElement()?.querySelector(".user-map-dot");
      if (dotEl) {
        dotEl.style.setProperty("--user-dot-color", col);
        dotEl.dataset.nearestStore = near.slug || "";
      } else {
        userMarker.setIcon(buildUserDotIcon(near));
      }
      const distStr = near.distanceKm != null ? `${near.distanceKm.toFixed(1)} km` : "";
      userMarker.setPopupContent(
        `<strong>Tu ubicación en Barinas</strong><br>Más cercana: <strong style="color:${E.esc(col)}">${E.esc(near.name)}</strong>${distStr ? ` (${distStr})` : ""}`
      );
      return near;
    }

    // Draggable User Delivery Pin (color dynamically matches the nearest hypermarket!)
    const initialNearest = getNearestForCoords(loc.lat, loc.lng);
    const userMarker = global.L.marker([loc.lat, loc.lng], {
      draggable: true,
      icon: buildUserDotIcon(initialNearest),
      zIndexOffset: 500
    })
      .addTo(map)
      .bindPopup(
        `<strong>Tu ubicación en Barinas</strong><br>Más cercana: <strong style="color:${E.esc(initialNearest.color || "#EA580C")}">${E.esc(initialNearest.name)}</strong>`
      );

    async function applyMapPoint(lat, lng) {
      const cLat = Number(lat.toFixed(6));
      const cLng = Number(lng.toFixed(6));
      const near = updateUserMarkerAppearance(cLat, cLng);
      E.setLocation({
        sectorId: "custom",
        sectorName: "Punto seleccionado en Barinas",
        lat: cLat,
        lng: cLng,
        source: "map",
        fulfillmentMode: "delivery"
      });
      const resolved = await reverseGeocodeBarinas(cLat, cLng);
      if (resolved) {
        const cur = E.getLocation();
        if (Math.abs(cur.lat - cLat) < 0.0001 && Math.abs(cur.lng - cLng) < 0.0001) {
          E.setLocation({ sectorName: resolved });
        }
      }
      return near;
    }

    map.on("click", async ev => {
      const near = await applyMapPoint(ev.latlng.lat, ev.latlng.lng);
      showToast(`Sede más cercana: ${near.name.replace("Hipermercado ", "").replace("Inversiones ", "")}`);
    });
    // Live color update while dragging the marker across Barinas!
    userMarker.on("drag", () => {
      const pos = userMarker.getLatLng();
      updateUserMarkerAppearance(pos.lat, pos.lng);
    });
    userMarker.on("dragend", async () => {
      const pos = userMarker.getLatLng();
      const near = await applyMapPoint(pos.lat, pos.lng);
      showToast(`Sede más cercana: ${near.name.replace("Hipermercado ", "").replace("Inversiones ", "")}`);
    });

    if (boundsPts.length >= 2) {
      boundsPts.push([loc.lat, loc.lng]);
      map.fitBounds(boundsPts, { padding: [26, 26], maxZoom: 13 });
    }

    const controller = {
      map,
      userMarker,
      sync(nextLoc) {
        const l = nextLoc || E.getLocation();
        userMarker.setLatLng([l.lat, l.lng]);
        updateUserMarkerAppearance(l.lat, l.lng);
      },
      invalidate() {
        setTimeout(() => {
          try {
            map.invalidateSize();
          } catch (_) {}
        }, 120);
      }
    };
    activeMaps.add(controller);
    return controller;
  }

  // === UNIFIED RAPPI/DINO GPS HANDLER ===
  function requestBrowserGps(statusEl, onResolved) {
    if (!navigator.geolocation) {
      if (statusEl) statusEl.textContent = "Tu navegador no soporta GPS — toca un sector o el mapa.";
      showToast("Elige tu sector de Barinas o toca directamente en el mapa.");
      return;
    }
    if (statusEl) statusEl.textContent = "Detectando ubicación GPS...";
    navigator.geolocation.getCurrentPosition(
      async pos => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        E.setLocation({
          sectorId: "custom",
          sectorName: "Mi ubicación GPS",
          lat,
          lng,
          source: "gps",
          fulfillmentMode: "delivery"
        });
        if (statusEl) statusEl.textContent = "GPS detectado · resolviendo calle...";
        const label = await reverseGeocodeBarinas(lat, lng);
        if (label) {
          E.setLocation({ sectorName: label });
          if (statusEl) statusEl.textContent = `GPS activo: ${label}`;
        } else if (statusEl) {
          statusEl.textContent = "GPS activo · sede más cercana recalculada";
        }
        activeMaps.forEach(c => c.map.setView([lat, lng], 14));
        showToast("Ubicación GPS actualizada.");
        if (onResolved) onResolved(lat, lng, label);
      },
      () => {
        if (statusEl) statusEl.textContent = "Sin permiso GPS — elige un sector de Barinas o toca el mapa.";
        showToast("Permiso GPS denegado: selecciona tu sector o marca tu pin en el mapa.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  // === BUILD SHARED CHROME HTML ===
  function renderHeaderShell() {
    const mount = document.getElementById("site-header-mount");
    if (!mount) return;
    const isHome = pageOpts.page === "home";
    const isSearch = pageOpts.page === "search";
    const zonesHtml = (CFG.BARINAS_SECTORS || [])
      .slice(0, 6)
      .map(z => `<button type="button" class="zone-chip" data-zone-id="${E.esc(z.id)}" aria-pressed="false">${E.esc(z.name)}</button>`)
      .join("");

    mount.innerHTML = `
      <header class="site-header">
        <div class="wrap header-main">
          <div class="cobrand-trio" aria-label="Hipermercado El Placer, Fresh Market y Mega Market">
            <a href="./index.html" class="cobrand-logo-link" title="Inicio · Hipermercado El Placer">
              <img src="./assets/logos/el-placer.webp" width="92" height="96" alt="Hipermercado El Placer" />
            </a>
            <span class="cobrand-sep" aria-hidden="true"></span>
            <a href="./index.html" class="cobrand-logo-link" title="Inicio · Hipermercado Fresh Market">
              <img src="./assets/logos/fresh-market.webp" width="104" height="80" alt="Hipermercado Fresh Market" />
            </a>
            <span class="cobrand-sep" aria-hidden="true"></span>
            <a href="./index.html" class="cobrand-logo-link is-mega" title="Inicio · Inversiones Mega Market">
              <img src="./assets/logos/mega-market.webp" width="126" height="48" alt="Inversiones Mega Market" />
            </a>
          </div>

          <div class="fulfillment-wrap" id="fulfillment-wrap">
            <button type="button" id="fulfillment-trigger" class="fulfillment-pill" aria-expanded="false" aria-controls="fulfillment-popover">
              <span class="fulfillment-ico" aria-hidden="true">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
              </span>
              <span class="fulfillment-copy">
                <strong>¿Cómo quieres tu pedido?</strong>
                <span id="fp-summary-text">Delivery · Alto Barinas Norte</span>
              </span>
              <svg class="fulfillment-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>
            </button>

            <div id="fulfillment-popover" class="fulfillment-popover" role="region" aria-label="Elegir Delivery o Retiro en tienda" hidden>
              <div class="fp-modes">
                <button type="button" class="fp-mode-btn" data-fp-mode="delivery" aria-pressed="true">
                  <span class="fp-mode-circle" aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
                  </span>
                  Delivery
                </button>
                <button type="button" class="fp-mode-btn" data-fp-mode="pickup" aria-pressed="false">
                  <span class="fp-mode-circle" aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l2-5h14l2 5"/><path d="M3 9h18v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9z"/><path d="M9 21V13h6v8"/></svg>
                  </span>
                  Retiro en tienda
                </button>
              </div>

              <div id="fp-gps-wrap" class="fp-card">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
                  <strong style="font-size:13.5px">Tu ubicación en Barinas</strong>
                  <button type="button" id="fp-gps-btn" class="btn btn-navy btn-sm">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
                    Usar mi GPS
                  </button>
                </div>
                <div class="map-zones-row" id="fp-zones-row">${zonesHtml}</div>
                <div id="fp-map-canvas" class="map-canvas" style="height:184px" role="application" aria-label="Mapa de Barinas con los 3 hipermercados"></div>
                <p class="map-status-note">
                  <span id="fp-gps-status">Sede más cercana: <strong id="fp-nearest-name">El Placer</strong></span>
                  <a id="fp-gmaps-link" href="https://maps.google.com/?q=8.6185,-70.2528" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
                </p>
              </div>

              <div id="fp-pickup-wrap" class="fp-card" hidden>
                <strong style="font-size:13.5px">Elige tu sede de retiro en Barinas</strong>
                <p class="pickup-banner-note">Modo Retiro en tienda activo — el mapa GPS permanece oculto porque retiras directamente en la sede.</p>
                <div id="fp-pickup-list" class="pickup-cards-list"></div>
              </div>
            </div>
          </div>

          <div class="search-wrap" id="global-search-wrap">
            <form id="global-search-form" class="search-form" role="search">
              <label for="global-search-input" class="sr-only">Buscar productos, marcas o pasillos</label>
              <input id="global-search-input" class="search-input" type="search" autocomplete="off" placeholder="Buscar productos, marcas o categorías (ej. Pasta Primor, comida para perro)..." />
              <button type="submit" class="search-submit-btn" aria-label="Buscar productos">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              </button>
            </form>
            <div id="search-dropdown" class="search-dropdown" hidden></div>
          </div>

          <div class="header-actions">
            <button type="button" id="account-btn" class="hdr-btn" aria-label="Mi cuenta">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              <span class="hdr-label" id="account-btn-label">Mi Cuenta</span>
            </button>
            <button type="button" id="cart-btn" class="cart-trigger" aria-label="Abrir carrito de compras">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
              <span id="cart-count" class="cart-count-badge tabular">0</span>
              <span id="cart-top-subtotal" class="cart-subtotal-label tabular">$0.00</span>
            </button>
          </div>
        </div>

        <nav id="megamenu-bar" class="megamenu-bar" aria-label="Categorías y navegación principal">
          <div class="wrap megamenu-inner">
            <div class="megamenu-nav" role="menubar">
              ${(CFG.MEGA_MENU || [])
                .map(
                  cat => `
                  <button type="button" class="mm-trigger" data-mm-id="${E.esc(cat.id)}" aria-expanded="false" aria-controls="megamenu-panel">
                    <span>${E.esc(cat.label)}</span>
                    <span class="mm-caret" aria-hidden="true">▾</span>
                  </button>`
                )
                .join("")}
              <a href="./buscar.html?promo=all" class="mm-link is-promo">Ofertas</a>
              <a href="${isHome ? "#nuevos" : "./buscar.html?nuevo=1"}" class="mm-link">Nuevos</a>
              <a href="${isHome ? "#concursos" : "./index.html#concursos"}" class="mm-link">Concursos</a>
              <a href="./activaciones.html" class="mm-link">Promotores</a>
            </div>
            <span id="bcv-live-pill" class="bcv-live-pill tabular" title="Tasa oficial del Banco Central de Venezuela actualizada automáticamente">
              <i aria-hidden="true"></i>
              <span id="bcv-live-text">Tasa BCV: Bs. ${Number(CFG.DEFAULT_BCV_RATE || 947.40).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
            </span>
          </div>
          <div id="megamenu-panel" class="megamenu-panel" role="region" aria-label="Subcategorías de productos" hidden>
            <div class="wrap" id="megamenu-panel-inner"></div>
          </div>
        </nav>
      </header>
    `;
  }

  function renderFooterShell() {
    const mount = document.getElementById("site-footer-mount");
    if (!mount) return;
    mount.innerHTML = `
      <footer class="site-footer">
        <div class="wrap">
          <div class="footer-grid">
            <div>
              <div class="cobrand-trio" style="margin-bottom:14px">
                <a href="./index.html" class="cobrand-logo-link"><img src="./assets/logos/el-placer.webp" width="92" height="96" alt="El Placer" loading="lazy" /></a>
                <span class="cobrand-sep" aria-hidden="true"></span>
                <a href="./index.html" class="cobrand-logo-link"><img src="./assets/logos/fresh-market.webp" width="104" height="80" alt="Fresh Market" loading="lazy" /></a>
                <span class="cobrand-sep" aria-hidden="true"></span>
                <a href="./index.html" class="cobrand-logo-link is-mega"><img src="./assets/logos/mega-market.webp" width="126" height="48" alt="Mega Market" loading="lazy" /></a>
              </div>
              <p style="margin:0;font-size:13.5px;color:#B8D4BE;max-width:34ch">
                Plataforma compartida de pedidos en línea e inventario en vivo para nuestros 3 hipermercados aliados en Barinas, Venezuela.
              </p>
            </div>
            <div>
              <h3 class="footer-h">Nuestras 3 Sedes</h3>
              <ul class="footer-list">
                <li><a href="https://www.instagram.com/hipermercadoelplacer/" target="_blank" rel="noopener noreferrer">El Placer · Alto Barinas Norte</a></li>
                <li><a href="https://www.instagram.com/hipermercadofreshmarket/" target="_blank" rel="noopener noreferrer">Fresh Market · Alto Barinas Sur</a></li>
                <li><a href="https://www.instagram.com/inversionesmegamarket/" target="_blank" rel="noopener noreferrer">Mega Market · Av. Cuatricentenaria</a></li>
                <li><a href="https://www.tiktok.com/@hipermercadoelplacer" target="_blank" rel="noopener noreferrer">TikTok @hipermercadoelplacer ↗</a></li>
              </ul>
            </div>
            <div>
              <h3 class="footer-h">Explorar</h3>
              <ul class="footer-list">
                <li><a href="./buscar.html">Buscador de productos</a></li>
                <li><a href="./index.html#ofertas">Ofertas</a></li>
                <li><a href="./buscar.html?nuevo=1">Productos nuevos</a></li>
                <li><a href="./index.html#concursos">Concursos activos</a></li>
                <li><a href="./activaciones.html">Activaciones y ofrecer productos</a></li>
              </ul>
            </div>
            <div>
              <h3 class="footer-h">Información</h3>
              <ul class="footer-list">
                <li><button type="button" data-legal="pagos">Métodos de Pago, Cashea y BCV</button></li>
                <li><button type="button" data-legal="enrutamiento">¿Cómo elegimos tu sede?</button></li>
                <li><button type="button" data-legal="privacidad">Privacidad y Manejo de Datos</button></li>
              </ul>
            </div>
          </div>
          <div class="footer-bottom">
            <span>© 2026 Hipermercado El Placer C.A. · Hipermercado Fresh Market C.A. · Inversiones Mega Market · Barinas, Venezuela.</span>
            <span>Pago Móvil (BCV) · Cashea · Efectivo USD · Punto de Venta</span>
          </div>
        </div>
      </footer>
    `;
  }

  function renderOverlaysShell() {
    const mount = document.getElementById("shared-overlays-mount");
    if (!mount) return;
    mount.innerHTML = `
      <div id="drawer-backdrop" class="backdrop"></div>
      <aside id="cart-drawer" class="drawer" role="dialog" aria-modal="true" aria-labelledby="cart-drawer-title" aria-hidden="true">
        <div class="drawer-head">
          <h2 id="cart-drawer-title">Tu Carrito</h2>
          <button type="button" id="cart-close" class="icon-close" aria-label="Cerrar carrito">✕</button>
        </div>
        <div id="cart-drawer-body" class="drawer-body"></div>
        <div id="cart-drawer-foot" class="drawer-foot" hidden>
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px">
            <span style="font-size:14px;font-weight:700;color:var(--muted)">Subtotal estimado</span>
            <div style="text-align:right">
              <strong id="cart-foot-usd" class="tabular" style="font-size:22px;display:block">$0.00</strong>
              <span id="cart-foot-bs" class="tabular" style="font-size:12.5px;color:var(--mega-navy);font-weight:700">Ref. BCV: Bs. 0,00</span>
            </div>
          </div>
          <button type="button" id="open-checkout-btn" class="btn btn-wa btn-full">Continuar al pedido por WhatsApp →</button>
          <button type="button" id="clear-cart-btn" class="btn btn-outline btn-sm btn-full">Vaciar carrito</button>
        </div>
      </aside>

      <div id="checkout-modal" class="modal-bg" role="dialog" aria-modal="true" aria-labelledby="checkout-title" aria-hidden="true">
        <div class="modal-card">
          <div class="modal-head">
            <h2 id="checkout-title">Confirmar pedido</h2>
            <button type="button" class="icon-close" data-close-modal="checkout-modal" aria-label="Cerrar">✕</button>
          </div>
          <div id="checkout-modal-body" class="modal-body"></div>
        </div>
      </div>

      <div id="account-modal" class="modal-bg" role="dialog" aria-modal="true" aria-labelledby="account-title" aria-hidden="true">
        <div class="modal-card">
          <div class="modal-head">
            <h2 id="account-title">Mi Cuenta</h2>
            <button type="button" class="icon-close" data-close-modal="account-modal" aria-label="Cerrar">✕</button>
          </div>
          <div id="account-modal-body" class="modal-body"></div>
        </div>
      </div>

      <div id="legal-modal" class="modal-bg" role="dialog" aria-modal="true" aria-labelledby="legal-title" aria-hidden="true">
        <div class="modal-card">
          <div class="modal-head">
            <h2 id="legal-title">Información</h2>
            <button type="button" class="icon-close" data-close-modal="legal-modal" aria-label="Cerrar">✕</button>
          </div>
          <div id="legal-modal-body" class="modal-body"></div>
        </div>
      </div>

      <div id="toast" class="toast" role="status" aria-live="polite"></div>
    `;
  }

  // === DRAWER & MODAL OPEN/CLOSE ===
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
  }
  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
    if (!document.querySelector(".modal-bg.open") && !document.getElementById("cart-drawer")?.classList.contains("open")) {
      document.body.classList.remove("modal-open");
    }
  }
  function setCartDrawer(open) {
    const dr = document.getElementById("cart-drawer");
    const bd = document.getElementById("drawer-backdrop");
    if (!dr || !bd) return;
    dr.classList.toggle("open", open);
    bd.classList.toggle("open", open);
    dr.setAttribute("aria-hidden", String(!open));
    document.body.classList.toggle("modal-open", open || Boolean(document.querySelector(".modal-bg.open")));
  }

  function setFulfillmentPopover(open) {
    const btn = document.getElementById("fulfillment-trigger");
    const pop = document.getElementById("fulfillment-popover");
    if (!btn || !pop) return;
    if (open) closeMegaMenu();
    pop.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) {
      const loc = E.getLocation();
      if (loc.fulfillmentMode !== "pickup") {
        if (!fpMapController) {
          fpMapController = mountBarinasMap("fp-map-canvas", { zoom: 13 });
        }
        fpMapController?.invalidate();
      }
    }
  }

  let activeMegaId = null;
  let megaCloseTimer = null;

  function closeMegaMenu() {
    clearTimeout(megaCloseTimer);
    activeMegaId = null;
    const panel = document.getElementById("megamenu-panel");
    if (panel) panel.hidden = true;
    document.querySelectorAll(".mm-trigger").forEach(btn => btn.setAttribute("aria-expanded", "false"));
  }

  function openMegaMenu(catId) {
    clearTimeout(megaCloseTimer);
    const cat = (CFG.MEGA_MENU || []).find(c => c.id === catId);
    const panel = document.getElementById("megamenu-panel");
    const inner = document.getElementById("megamenu-panel-inner");
    if (!cat || !panel || !inner) return;
    setFulfillmentPopover(false);
    const sDropdown = document.getElementById("search-dropdown");
    if (sDropdown) sDropdown.hidden = true;

    activeMegaId = catId;
    document.querySelectorAll(".mm-trigger").forEach(btn => {
      btn.setAttribute("aria-expanded", String(btn.dataset.mmId === catId));
    });

    const cols = cat.columns || [];
    const colCount = Math.min(4, Math.max(2, cols.length));
    inner.innerHTML = `
      <div class="megamenu-cols" style="--mm-cols:${colCount}">
        ${cols
          .map(
            col => `
            <div class="mm-col">
              <h4>${E.esc(col.heading)}</h4>
              <ul>
                ${(col.links || [])
                  .map(l => `<li><a href="${E.esc(l.href)}">${E.esc(l.label)}</a></li>`)
                  .join("")}
              </ul>
            </div>`
          )
          .join("")}
      </div>
      <div class="mm-panel-foot">
        <span style="font-size:12.5px;color:var(--muted);font-weight:600">Inventario verificado en El Placer · Fresh Market · Mega Market</span>
        <a href="${E.esc(cat.href)}" class="btn btn-primary btn-sm">Ver todo en ${E.esc(cat.label)} →</a>
      </div>
    `;
    panel.hidden = false;
  }

  // === SYNC HEADER, WALMART POPOVER & LIVE BCV ===
  function syncHeaderState() {
    if (!db) return;
    const loc = E.getLocation();
    const stores = E.getStoresWithDistance(db, loc);
    const nearest = stores[0];
    const pickupStore = db.stores.find(s => s.slug === loc.pickupStoreSlug) || db.stores[0];

    // Live BCV pill
    const bcvTxt = document.getElementById("bcv-live-text");
    if (bcvTxt) {
      bcvTxt.textContent = `Tasa BCV: ${E.formatBs(db.bcvRate)}`;
    }

    // Account button label
    const user = E.getCurrentUser(db);
    const accLabel = document.getElementById("account-btn-label");
    if (accLabel) {
      accLabel.textContent = user ? user.fullName.split(" ")[0] : "Mi Cuenta";
    }

    // Walmart pill summary + dynamic color pin matching nearest / selected hypermarket
    const activeStore = loc.fulfillmentMode === "pickup" ? pickupStore : nearest;
    const activeColor = (activeStore && activeStore.color) || "#EA580C";
    const fpIco = document.querySelector("#fulfillment-trigger .fulfillment-ico");
    if (fpIco) {
      fpIco.style.setProperty("--nearest-color", activeColor);
      fpIco.dataset.nearestStore = activeStore ? activeStore.slug : "";
    }
    const sumEl = document.getElementById("fp-summary-text");
    if (sumEl) {
      if (loc.fulfillmentMode === "pickup") {
        const shortName = pickupStore.name.replace("Hipermercado ", "").replace("Inversiones ", "");
        sumEl.textContent = `Retiro · ${shortName}`;
      } else {
        sumEl.textContent = `Delivery · ${loc.sectorName}`;
      }
    }

    // Mode buttons inside popover
    document.querySelectorAll("[data-fp-mode]").forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.fpMode === loc.fulfillmentMode));
    });

    // CRITICAL: Hide GPS map completely when Retiro en tienda is selected!
    const fpGpsWrap = document.getElementById("fp-gps-wrap");
    const fpPickupWrap = document.getElementById("fp-pickup-wrap");
    const isPickup = loc.fulfillmentMode === "pickup";
    if (fpGpsWrap) fpGpsWrap.hidden = isPickup;
    if (fpPickupWrap) fpPickupWrap.hidden = !isPickup;

    if (!isPickup) {
      document.querySelectorAll("#fp-zones-row .zone-chip").forEach(chip => {
        chip.setAttribute("aria-pressed", String(chip.dataset.zoneId === loc.sectorId));
      });
      const nearName = document.getElementById("fp-nearest-name");
      if (nearName && nearest) {
        nearName.innerHTML = `<i class="nearest-dot-swatch" style="--user-dot-color:${E.esc(nearest.color || "#EA580C")}" aria-hidden="true"></i>${E.esc(nearest.name.replace("Hipermercado ", "").replace("Inversiones ", ""))} (${nearest.distanceKm?.toFixed(1)} km)`;
      }
      const gmLink = document.getElementById("fp-gmaps-link");
      if (gmLink) gmLink.href = `https://maps.google.com/?q=${loc.lat},${loc.lng}`;
      if (fpMapController && !document.getElementById("fulfillment-popover")?.hidden) {
        fpMapController.sync(loc);
        fpMapController.invalidate();
      }
    } else {
      const list = document.getElementById("fp-pickup-list");
      if (list) {
        list.innerHTML = db.stores
          .map(s => {
            const active = s.slug === loc.pickupStoreSlug;
            return `
              <button type="button" class="fp-store-pick" data-pickup-slug="${E.esc(s.slug)}" aria-pressed="${String(active)}">
                <img src="${E.esc(s.logo)}" alt="${E.esc(s.name)}" />
                <div>
                  <strong>${E.esc(s.name)}</strong>
                  <span>${E.esc(s.sector)} · ${E.esc(s.hours)}</span>
                </div>
              </button>
            `;
          })
          .join("");
      }
    }

    activeMaps.forEach(c => c.sync(loc));
  }

  // === PREDICTIVE SEARCH DROPDOWN ===
  function renderSearchDropdown(queryText) {
    const dd = document.getElementById("search-dropdown");
    if (!dd || !db) return;
    const raw = String(queryText || "").trim();

    if (!raw) {
      const chips = (CFG.TRENDING_SEARCHES || [])
        .map(t => {
          const href = t.promo ? `./buscar.html?promo=${encodeURIComponent(t.promo)}` : `./buscar.html?q=${encodeURIComponent(t.query)}`;
          return `<a class="trend-chip" href="${href}">${E.esc(t.label)}</a>`;
        })
        .join("");
      dd.innerHTML = `
        <p class="sd-label">Búsquedas sugeridas</p>
        <div class="sd-trending">${chips}</div>
      `;
      dd.hidden = false;
      return;
    }

    const res = E.predictSearch(db, raw);
    if (!res.matched) {
      dd.innerHTML = `
        <div class="sd-error" role="alert">
          <strong>Sin coincidencia:</strong> ${E.esc(res.errorMessage)}
        </div>
        <p class="sd-label" style="margin-top:12px">Prueba con estas búsquedas frecuentes</p>
        <div class="sd-trending">
          ${(CFG.TRENDING_SEARCHES || [])
            .slice(0, 6)
            .map(t => `<a class="trend-chip" href="${t.promo ? "./buscar.html?promo=all" : "./buscar.html?q=" + encodeURIComponent(t.query)}">${E.esc(t.label)}</a>`)
            .join("")}
        </div>
      `;
      dd.hidden = false;
      return;
    }

    const intentHtml = res.predictedIntent
      ? `<div class="sd-intent">Predicción de búsqueda: <strong>${E.esc(res.predictedIntent)}</strong> (${res.products.length} resultado${res.products.length === 1 ? "" : "s"})</div>`
      : "";

    const rows = res.products
      .slice(0, 5)
      .map(p => {
        const pr = E.getProductDisplayPrice(p, null);
        return `
          <button type="button" class="sd-row" data-sd-query="${E.esc(p.name)}">
            <img src="${E.esc(p.image)}" alt="${E.esc(p.name)}" />
            <div style="min-width:0;flex:1">
              <strong>${E.esc(p.brand)} · ${E.esc(p.name)}</strong>
              <span class="tabular">${E.formatUsd(pr.effective)} · ${E.formatBs(pr.effective * db.bcvRate)}</span>
            </div>
          </button>
        `;
      })
      .join("");

    dd.innerHTML = `
      ${intentHtml}
      <div>${rows}</div>
      <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);display:flex;justify-content:flex-end">
        <a href="./buscar.html?q=${encodeURIComponent(raw)}" class="btn btn-orange btn-sm">Ver todos los resultados (${res.products.length}) →</a>
      </div>
    `;
    dd.hidden = false;
  }

  // === PRESERVED 10/10 CART DRAWER ===
  function renderCart() {
    if (!db) return;
    const cart = E.getCart();
    const loc = E.getLocation();
    const routing = E.evaluateCartRouting(db, cart, loc);
    const activeFilter = pageOpts.getStoreFilter ? pageOpts.getStoreFilter() : null;

    const badge = document.getElementById("cart-count");
    const subTop = document.getElementById("cart-top-subtotal");
    const body = document.getElementById("cart-drawer-body");
    const foot = document.getElementById("cart-drawer-foot");
    const footUsd = document.getElementById("cart-foot-usd");
    const footBs = document.getElementById("cart-foot-bs");
    const checkoutBtn = document.getElementById("open-checkout-btn");

    const itemCount = cart.length;
    const subtotalUsd = routing.assigned
      ? routing.assigned.subtotalUsd
      : routing.recommendedPartial
      ? routing.recommendedPartial.subtotalUsd
      : 0;

    if (badge) badge.textContent = String(itemCount);
    if (subTop) subTop.textContent = E.formatUsd(subtotalUsd);
    if (!body || !foot) return;

    if (routing.empty) {
      foot.hidden = true;
      body.innerHTML = `
        <div class="empty-box" style="margin:auto 0">
          <h3>Tu carrito está vacío</h3>
          <p>Busca productos de las 3 sedes y calcularemos automáticamente el hipermercado más cercano con todo en stock.</p>
          <a href="./buscar.html?promo=all" class="btn btn-primary">Ver ofertas del día</a>
        </div>
      `;
      return;
    }

    foot.hidden = false;
    if (footUsd) footUsd.textContent = E.formatUsd(subtotalUsd);
    if (footBs) footBs.textContent = `Ref. BCV: ${E.formatBs(subtotalUsd * db.bcvRate)}`;

    let routingHtml = "";
    if (routing.mode === "full" && routing.assigned) {
      const win = routing.assigned.store;
      const compareChips = routing.evaluations
        .map(ev => {
          const isWin = ev.store.slug === win.slug;
          const stTxt = ev.fullMatch ? "Stock 100%" : `Faltan ${ev.missing.length}`;
          return `<span class="routing-mini-chip ${isWin ? "is-winner" : ""} tabular">${E.esc(ev.store.shortCode)} · ${ev.store.distanceKm?.toFixed(1)} km · ${stTxt}</span>`;
        })
        .join("");

      const skipNote =
        loc.fulfillmentMode === "pickup"
          ? `<p>Retiro en tienda confirmado en <strong>${E.esc(win.name)}</strong> (${E.esc(win.address)}).</p>`
          : routing.skippedNearest
          ? `<p><em>Nota:</em> ${E.esc(routing.skippedNearest.store.name)} (${routing.skippedNearest.store.distanceKm?.toFixed(1)} km) no tiene stock completo de ${routing.skippedNearest.missing.map(m => E.esc(m.product.name)).join(", ")}, por eso asignamos automáticamente la siguiente sede más cercana con el 100% disponible.</p>`
          : `<p>Tiene el 100% de tus productos en inventario y es la sede más cercana a <strong>${E.esc(loc.sectorName)}</strong>.</p>`;

      routingHtml = `
        <div class="routing-box">
          <div class="routing-box-head">
            <img src="${E.esc(win.logo)}" alt="${E.esc(win.name)}" />
            <div>
              <strong>Despacha: ${E.esc(win.name)}</strong>
              <div class="tabular" style="font-size:12px;color:var(--brand);font-weight:700">
                ${loc.fulfillmentMode === "pickup" ? "Retiro en tienda" : `A ${win.distanceKm?.toFixed(1)} km · Delivery`}
              </div>
            </div>
          </div>
          ${skipNote}
          <div class="routing-stores-compare">${compareChips}</div>
        </div>
      `;
      if (checkoutBtn) {
        checkoutBtn.disabled = false;
        checkoutBtn.textContent = `Pedir en ${win.name.replace("Hipermercado ", "").replace("Inversiones ", "")} por WhatsApp →`;
      }
    } else if (routing.recommendedPartial) {
      const rec = routing.recommendedPartial;
      const missingList = rec.missing
        .map(m => `<li>${E.esc(m.product.name)} (pides ${E.formatQty(m.qty, m.product.unitType)}, stock en ${E.esc(rec.store.shortCode)}: ${E.formatQty(m.avail, m.product.unitType)})</li>`)
        .join("");
      routingHtml = `
        <div class="routing-box is-warn">
          <div class="routing-box-head">
            <img src="${E.esc(rec.store.logo)}" alt="${E.esc(rec.store.name)}" />
            <div>
              <strong>Stock dividido entre sedes</strong>
              <div style="font-size:12px;color:#92400E;font-weight:700">Ninguna sola sede tiene el 100% de este carrito</div>
            </div>
          </div>
          <p><strong>${E.esc(rec.store.name)}</strong> (${rec.store.distanceKm?.toFixed(1)} km) cubre ${rec.covered.length} de ${cart.length} productos. Faltantes en esa sede:</p>
          <ul style="margin:6px 0 10px 18px;padding:0;font-size:12.5px;color:#78350F">${missingList}</ul>
          <button type="button" id="adjust-partial-btn" class="btn btn-primary btn-sm" data-adjust-store="${E.esc(rec.store.slug)}">Ajustar carrito al stock de ${E.esc(rec.store.shortCode)}</button>
        </div>
      `;
      if (checkoutBtn) {
        checkoutBtn.disabled = true;
        checkoutBtn.textContent = "Ajusta los faltantes para continuar";
      }
    }

    const activeSlug = routing.assigned?.store.slug || routing.recommendedPartial?.store.slug || db.stores[0].slug;
    const itemsHtml = cart
      .map(ci => {
        const p = db.products.find(x => x.id === ci.productId);
        if (!p) return "";
        const inv = p.inventory?.[activeSlug];
        const unitPrice = E.getEffectivePrice(inv);
        const maxAvail = E.getProductMaxStock(p, activeFilter && activeFilter !== "all" ? activeFilter : null);
        return `
          <div class="cart-item">
            <img src="${E.esc(p.image)}" alt="${E.esc(p.name)}" />
            <div>
              <div class="cart-item-title">${E.esc(p.brand)} ${E.esc(p.name)}</div>
              <div class="cart-item-sub tabular">${E.formatUsd(unitPrice)} × ${E.formatQty(ci.qty, p.unitType)} = <strong>${E.formatUsd(unitPrice * ci.qty)}</strong></div>
            </div>
            <div class="qty-stepper" style="width:108px">
              <button type="button" data-qty-dec="${E.esc(p.id)}" aria-label="Restar">−</button>
              <span class="tabular">${E.formatQty(ci.qty, p.unitType)}</span>
              <button type="button" data-qty-inc="${E.esc(p.id)}" ${ci.qty >= maxAvail ? "disabled" : ""} aria-label="Sumar">+</button>
            </div>
          </div>
        `;
      })
      .join("");

    body.innerHTML = routingHtml + `<div>${itemsHtml}</div>`;
  }

  // === CHECKOUT MODAL ===
  function openCheckoutModal() {
    const cart = E.getCart();
    const loc = E.getLocation();
    const routing = E.evaluateCartRouting(db, cart, loc);
    if (routing.mode !== "full" || !routing.assigned) {
      showToast("Ajusta los productos sin stock completo antes de confirmar.");
      return;
    }
    const win = routing.assigned.store;
    const user = E.getCurrentUser(db);
    const defaultAddr = user?.addresses?.[0]?.addressText || "";

    const body = document.getElementById("checkout-modal-body");
    document.getElementById("checkout-title").textContent = "Confirmar y enviar pedido";
    body.innerHTML = `
      <div class="routing-box">
        <div class="routing-box-head">
          <img src="${E.esc(win.logo)}" alt="${E.esc(win.name)}" />
          <div>
            <strong>${E.esc(win.name)}</strong>
            <div class="tabular" style="font-size:12.5px;color:var(--brand);font-weight:700">
              ${loc.fulfillmentMode === "pickup" ? "Retiro en tienda" : `Delivery a ${E.esc(loc.sectorName)} (${win.distanceKm?.toFixed(1)} km)`}
              · Total: ${E.formatUsd(routing.assigned.subtotalUsd)} (${E.formatBs(routing.assigned.totalBs)})
            </div>
          </div>
        </div>
        <p>Al confirmar, se descuenta el inventario de esta sede al instante y se genera tu ticket listo para WhatsApp.</p>
      </div>

      <form id="checkout-form" novalidate style="display:flex;flex-direction:column;gap:14px">
        <div class="form-grid">
          <div class="field">
            <label for="co-name">Nombre y apellido *</label>
            <input id="co-name" name="customerName" class="input-field" type="text" autocomplete="name" required value="${E.esc(user?.fullName || "")}" placeholder="Ej. María Pérez" />
            <p class="field-err" data-err="customerName" hidden></p>
          </div>
          <div class="field">
            <label for="co-phone">Teléfono / WhatsApp *</label>
            <input id="co-phone" name="customerPhone" class="input-field" type="tel" inputmode="tel" autocomplete="tel" required value="${E.esc(user?.phone || "")}" placeholder="Ej. 0414-1234567" />
            <p class="field-err" data-err="customerPhone" hidden></p>
          </div>
          <div class="field span-2">
            <label for="co-email">Correo electrónico *</label>
            <input id="co-email" name="customerEmail" class="input-field" type="email" inputmode="email" autocomplete="email" required value="${E.esc(user?.email || "")}" placeholder="Ej. maria@correo.com" />
            <p class="field-err" data-err="customerEmail" hidden></p>
          </div>
          ${
            loc.fulfillmentMode === "delivery"
              ? `<div class="field span-2">
                  <label for="co-addr">Dirección exacta y referencia en ${E.esc(loc.sectorName)} *</label>
                  <input id="co-addr" name="deliveryAddress" class="input-field" type="text" autocomplete="street-address" required value="${E.esc(defaultAddr)}" placeholder="Ej. Urb. Alto Barinas Norte, Calle 4, Casa #12" />
                  <p class="field-err" data-err="deliveryAddress" hidden></p>
                </div>`
              : `<input type="hidden" name="deliveryAddress" value="${E.esc(win.address)}" />`
          }
          <div class="field">
            <label for="co-pay">Método de pago</label>
            <select id="co-pay" name="paymentMethod" class="select-field">
              ${(win.paymentMethods || ["Pago Móvil (BCV)", "Cashea", "Efectivo USD", "Punto de Venta"])
                .map(pm => `<option value="${E.esc(pm)}">${E.esc(pm)}</option>`)
                .join("")}
            </select>
          </div>
          <div class="field">
            <label for="co-notes">Nota adicional (opcional)</label>
            <input id="co-notes" name="notes" class="input-field" type="text" placeholder="Ej. Corte delgado / llamar al llegar" />
          </div>
        </div>

        <p id="co-general-err" class="field-err" hidden></p>
        <button type="submit" class="btn btn-wa btn-full">Confirmar pedido y descontar stock →</button>
      </form>
    `;
    setCartDrawer(false);
    openModal("checkout-modal");
  }

  function renderOrderSuccess(result) {
    const { order, store, ticket } = result;
    const body = document.getElementById("checkout-modal-body");
    document.getElementById("checkout-title").textContent = `Pedido #${order.orderNumber} registrado`;

    const waAction = ticket.hasValidWa
      ? `<a href="${E.safeUrl(ticket.waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-wa btn-full">Enviar pedido por WhatsApp a ${E.esc(store.name)} ↗</a>`
      : `<div class="routing-box is-warn" style="margin-bottom:4px">
           <strong>WhatsApp de ${E.esc(store.name)} pendiente por configurar</strong>
           <p>Aún no se ha cargado el número real de WhatsApp de esta sede. Copia el ticket aquí abajo o configura los 3 números en <a href="./admin.html" style="text-decoration:underline;font-weight:700">Panel Stock (Admin)</a>.</p>
         </div>`;

    body.innerHTML = `
      <div class="routing-box">
        <div class="routing-box-head">
          <img src="${E.esc(store.logo)}" alt="${E.esc(store.name)}" />
          <div>
            <strong>Inventario descontado en ${E.esc(store.name)}</strong>
            <div class="tabular" style="font-size:12.5px;color:var(--brand);font-weight:700">Total: ${E.formatUsd(order.subtotalUsd)} (${E.formatBs(order.totalBs)})</div>
          </div>
        </div>
        <p>Los productos que llegaron a 0 unidades ya aparecen como <strong>Agotado</strong> en tiempo real.</p>
      </div>
      ${waAction}
      <div class="ticket-pre" id="order-ticket-pre">${E.esc(ticket.text)}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" id="copy-ticket-btn" class="btn btn-primary" style="flex:1">Copiar resumen del pedido</button>
        <button type="button" class="btn btn-outline" data-close-modal="checkout-modal">Seguir comprando</button>
      </div>
    `;
  }

  // === ACCOUNT MODAL ===
  function renderAccountModal() {
    const body = document.getElementById("account-modal-body");
    const title = document.getElementById("account-title");
    const user = E.getCurrentUser(db);

    if (!user) {
      title.textContent = "Mi Cuenta";
      const isSignup = authTab === "signup";
      body.innerHTML = `
        <div class="tabs-row" role="tablist">
          <button type="button" data-auth-tab="login" role="tab" aria-selected="${String(!isSignup)}">Iniciar sesión</button>
          <button type="button" data-auth-tab="signup" role="tab" aria-selected="${String(isSignup)}">Crear cuenta con email</button>
        </div>

        <form id="auth-form" data-auth-mode="${isSignup ? "signup" : "login"}" novalidate style="display:flex;flex-direction:column;gap:12px">
          ${
            isSignup
              ? `<div class="field">
                  <label for="au-name">Nombre y apellido *</label>
                  <input id="au-name" name="fullName" class="input-field" type="text" autocomplete="name" required placeholder="Ej. Carlos Ramírez" />
                  <p class="field-err" data-err="fullName" hidden></p>
                </div>
                <div class="field">
                  <label for="au-phone">Teléfono / WhatsApp</label>
                  <input id="au-phone" name="phone" class="input-field" type="tel" inputmode="tel" autocomplete="tel" placeholder="Ej. 0414-1234567" />
                </div>`
              : ""
          }
          <div class="field">
            <label for="au-email">Correo electrónico *</label>
            <input id="au-email" name="email" class="input-field" type="email" inputmode="email" autocomplete="email" required placeholder="Ej. correo@ejemplo.com" />
            <p class="field-err" data-err="email" hidden></p>
          </div>
          <div class="field">
            <label for="au-pass">Contraseña * ${isSignup ? "(mínimo 6 caracteres)" : ""}</label>
            <input id="au-pass" name="password" class="input-field" type="password" autocomplete="${isSignup ? "new-password" : "current-password"}" required placeholder="••••••" />
            <p class="field-err" data-err="password" hidden></p>
          </div>
          <p id="au-general-err" class="field-err" hidden></p>
          <button type="submit" class="btn btn-primary btn-full">${isSignup ? "Crear cuenta" : "Entrar a mi cuenta"}</button>
        </form>
      `;
      return;
    }

    title.textContent = `Hola, ${user.fullName.split(" ")[0]}`;
    const myOrders = (db.orders || []).filter(o => o.userId === user.id || o.customerEmail === user.email);
    const loc = E.getLocation();

    const addrHtml = (user.addresses || []).length
      ? user.addresses
          .map(
            a => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 12px;border:1px solid var(--border);border-radius:10px">
              <div style="min-width:0">
                <strong style="font-size:13.5px">${E.esc(a.label)} · ${E.esc(a.sectorName)}</strong>
                <div style="font-size:12.5px;color:var(--muted)">${E.esc(a.addressText)}</div>
              </div>
              <div style="display:flex;gap:6px;flex-shrink:0">
                <button type="button" class="btn btn-soft btn-sm" data-use-addr="${E.esc(a.id)}">Usar</button>
                <button type="button" class="btn btn-outline btn-sm" data-del-addr="${E.esc(a.id)}" aria-label="Eliminar dirección">✕</button>
              </div>
            </div>`
          )
          .join("")
      : `<p style="margin:0;font-size:13px;color:var(--muted)">Aún no has guardado direcciones. Guarda tu ubicación actual para pedir más rápido.</p>`;

    const ordersHtml = myOrders.length
      ? myOrders
          .slice(0, 6)
          .map(
            o => `
            <div style="padding:12px;border:1px solid var(--border);border-radius:12px;display:flex;flex-direction:column;gap:6px">
              <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
                <strong class="tabular">#${E.esc(o.orderNumber)} · ${E.esc(o.assignedStoreName)}</strong>
                <span class="badge ${o.status === "cancelled" ? "badge-out" : "badge-ok"}">${E.esc(o.status)}</span>
              </div>
              <div class="tabular" style="font-size:12.5px;color:var(--muted)">${o.items.length} prod. · ${E.formatUsd(o.subtotalUsd)} · ${new Date(o.createdAt).toLocaleString("es-VE")}</div>
              <div>
                <button type="button" class="btn btn-soft btn-sm" data-repeat-order="${E.esc(o.id)}">Repetir pedido (verificar stock)</button>
              </div>
            </div>`
          )
          .join("")
      : `<p style="margin:0;font-size:13px;color:var(--muted)">Todavía no has realizado pedidos con esta cuenta.</p>`;

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 14px;background:var(--surface);border-radius:12px">
        <div>
          <strong>${E.esc(user.fullName)}</strong>
          <div style="font-size:13px;color:var(--muted)">${E.esc(user.email)}</div>
        </div>
        <button type="button" id="signout-btn" class="btn btn-outline btn-sm">Cerrar sesión</button>
      </div>

      <div>
        <h3 style="margin:0 0 8px;font-size:15px">Direcciones guardadas</h3>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px">${addrHtml}</div>
        <form id="save-addr-form" style="display:flex;gap:8px;flex-wrap:wrap">
          <input name="label" class="input-field" style="width:110px" placeholder="Casa / Of." value="Casa" />
          <input name="addressText" class="input-field" style="flex:1;min-width:180px" placeholder="Dirección en ${E.esc(loc.sectorName)}" required />
          <button type="submit" class="btn btn-primary btn-sm">Guardar</button>
        </form>
      </div>

      <div>
        <h3 style="margin:0 0 8px;font-size:15px">Mis Pedidos Recientes</h3>
        <div style="display:flex;flex-direction:column;gap:8px">${ordersHtml}</div>
      </div>
    `;
  }

  const LEGAL_CONTENT = {
    pagos: {
      title: "Métodos de Pago, Cashea y Tasa BCV",
      html: `<p>Los precios del catálogo se expresan en <strong>USD referencial</strong> junto a su equivalente estimado en bolívares calculado automáticamente a la <strong>tasa oficial del BCV vigente</strong>.</p><p>Cada una de nuestras 3 sedes acepta <strong>Pago Móvil (BCV)</strong>, <strong>Cashea</strong>, <strong>Efectivo USD</strong> y <strong>Punto de Venta</strong> al confirmar o recibir tu pedido vía WhatsApp.</p>`
    },
    enrutamiento: {
      title: "¿Cómo elegimos el hipermercado más cercano?",
      html: `<p>Hipermercado El Placer (Alto Barinas Norte), Hipermercado Fresh Market (Alto Barinas Sur) e Inversiones Mega Market (Av. Cuatricentenaria, al lado de Makro) son socios independientes con inventario y número de WhatsApp propios.</p><p>En modo <strong>Delivery</strong>, usamos tu sector o pin GPS en Barinas para calcular la distancia a las 3 sedes y asignar automáticamente <strong>la más cercana que tenga el 100% de los productos de tu carrito</strong>. En modo <strong>Retiro en tienda</strong>, eliges directamente tu sede y ocultamos el mapa GPS.</p>`
    },
    privacidad: {
      title: "Privacidad y Manejo de Datos",
      html: `<p>Tu correo electrónico, teléfono y dirección se utilizan únicamente para gestionar tu cuenta, recordar tus direcciones en Barinas y enviar el detalle de tu pedido a la sede asignada.</p><p>No solicitamos números de cédula ni documentos de identidad por formularios web.</p>`
    }
  };

  // === SHARED EVENT LISTENERS ===
  function bindSharedEvents() {
    // Fulfillment popover trigger
    document.getElementById("fulfillment-trigger")?.addEventListener("click", e => {
      e.stopPropagation();
      const pop = document.getElementById("fulfillment-popover");
      setFulfillmentPopover(pop ? pop.hidden : true);
    });

    // Mode toggle inside Walmart popover
    document.querySelectorAll("[data-fp-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.fpMode;
        E.setLocation({ fulfillmentMode: mode });
        if (mode === "delivery" && !fpMapController) {
          fpMapController = mountBarinasMap("fp-map-canvas", { zoom: 13 });
        }
        fpMapController?.invalidate();
        showToast(mode === "pickup" ? "Retiro en tienda activado — selecciona tu sede." : "Modo Delivery activado.");
      });
    });

    // GPS inside popover
    document.getElementById("fp-gps-btn")?.addEventListener("click", () => {
      requestBrowserGps(document.getElementById("fp-gps-status"));
    });

    // Global Search input & dropdown
    const sForm = document.getElementById("global-search-form");
    const sInput = document.getElementById("global-search-input");
    const sDropdown = document.getElementById("search-dropdown");

    if (sInput) {
      sInput.addEventListener("focus", () => renderSearchDropdown(sInput.value));
      sInput.addEventListener("input", () => renderSearchDropdown(sInput.value));
    }

    if (sForm) {
      sForm.addEventListener("submit", e => {
        e.preventDefault();
        const q = (sInput?.value || "").trim();
        if (sDropdown) sDropdown.hidden = true;
        if (pageOpts.onSearchSubmit) {
          pageOpts.onSearchSubmit(q);
        } else {
          global.location.href = q ? `./buscar.html?q=${encodeURIComponent(q)}` : "./buscar.html";
        }
      });
    }

    // Farmatodo-style Mega-Menu interactions (hover on desktop, click toggle on all devices)
    const mmBar = document.getElementById("megamenu-bar");
    const mmPanel = document.getElementById("megamenu-panel");
    let mmHoverOpenedAt = 0;
    if (mmBar) {
      mmBar.querySelectorAll(".mm-trigger").forEach(btn => {
        btn.addEventListener("pointerenter", e => {
          if (e.pointerType === "mouse") {
            const wasClosed = !mmPanel || mmPanel.hidden || activeMegaId !== btn.dataset.mmId;
            openMegaMenu(btn.dataset.mmId);
            if (wasClosed) mmHoverOpenedAt = Date.now();
          }
        });
        btn.addEventListener("click", e => {
          e.stopPropagation();
          const id = btn.dataset.mmId;
          const justOpenedByHover = activeMegaId === id && Date.now() - mmHoverOpenedAt < 450;
          if (activeMegaId === id && mmPanel && !mmPanel.hidden && !justOpenedByHover) {
            closeMegaMenu();
          } else {
            openMegaMenu(id);
          }
        });
      });
      mmBar.addEventListener("pointerleave", e => {
        if (e.pointerType === "mouse") {
          clearTimeout(megaCloseTimer);
          megaCloseTimer = setTimeout(closeMegaMenu, 170);
        }
      });
      mmBar.addEventListener("pointerenter", () => clearTimeout(megaCloseTimer));
    }

    // Close popovers / dropdowns when clicking outside
    document.addEventListener("click", e => {
      const fWrap = document.getElementById("fulfillment-wrap");
      const fPop = document.getElementById("fulfillment-popover");
      if (fWrap && fPop && !fPop.hidden && !fWrap.contains(e.target)) {
        setFulfillmentPopover(false);
      }

      const sWrap = document.getElementById("global-search-wrap");
      if (sWrap && sDropdown && !sDropdown.hidden && !sWrap.contains(e.target)) {
        sDropdown.hidden = true;
      }

      if (mmBar && mmPanel && !mmPanel.hidden && !mmBar.contains(e.target)) {
        closeMegaMenu();
      }

      // Zone chip click (works in popover AND home map!)
      const zChip = e.target.closest("[data-zone-id]");
      if (zChip) {
        const sec = (CFG.BARINAS_SECTORS || []).find(z => z.id === zChip.dataset.zoneId);
        if (sec) {
          E.setLocation({
            sectorId: sec.id,
            sectorName: sec.name,
            lat: sec.lat,
            lng: sec.lng,
            source: "sector",
            fulfillmentMode: "delivery"
          });
          activeMaps.forEach(c => c.map.setView([sec.lat, sec.lng], 14));
          showToast(`Zona seleccionada: ${sec.name}`);
        }
        return;
      }

      // Pickup store click (works in popover AND home pickup panel!)
      const pickBtn = e.target.closest("[data-pickup-slug]");
      if (pickBtn) {
        const slug = pickBtn.dataset.pickupSlug;
        const st = db.stores.find(s => s.slug === slug);
        E.setLocation({ fulfillmentMode: "pickup", pickupStoreSlug: slug, forcedStoreSlug: slug });
        showToast(`Sede de retiro: ${st ? st.name : slug}`);
        return;
      }

      // Search dropdown product row click
      const sdRow = e.target.closest("[data-sd-query]");
      if (sdRow) {
        const q = sdRow.dataset.sdQuery;
        if (sDropdown) sDropdown.hidden = true;
        if (sInput) sInput.value = q;
        if (pageOpts.onSearchSubmit) pageOpts.onSearchSubmit(q);
        else global.location.href = `./buscar.html?q=${encodeURIComponent(q)}`;
        return;
      }

      // Close modal button or backdrop click
      const closeBtn = e.target.closest("[data-close-modal]");
      if (closeBtn) {
        closeModal(closeBtn.dataset.closeModal);
        return;
      }
      if (e.target.classList?.contains("modal-bg")) {
        closeModal(e.target.id);
        return;
      }

      // Cart item add / inc / dec (delegated across all pages)
      const activeFilter = pageOpts.getStoreFilter ? pageOpts.getStoreFilter() : null;
      const storeLim = activeFilter && activeFilter !== "all" ? activeFilter : null;

      const addBtn = e.target.closest("[data-add-prod]");
      if (addBtn) {
        const pid = addBtn.dataset.addProd;
        const p = db.products.find(x => x.id === pid);
        if (!p) return;
        const res = E.setCartItemQty(db, pid, p.minStep || 1, storeLim);
        if (!res.ok) showToast(res.error);
        else showToast(`Agregado: ${p.brand} ${p.name}`);
        return;
      }
      const incBtn = e.target.closest("[data-qty-inc]");
      if (incBtn) {
        const pid = incBtn.dataset.qtyInc;
        const p = db.products.find(x => x.id === pid);
        const cur = (E.getCart().find(c => c.productId === pid) || {}).qty || 0;
        const res = E.setCartItemQty(db, pid, cur + (p?.minStep || 1), storeLim);
        if (res.capped) showToast(`Máximo stock disponible: ${E.formatQty(res.maxAvail, p.unitType)}`);
        return;
      }
      const decBtn = e.target.closest("[data-qty-dec]");
      if (decBtn) {
        const pid = decBtn.dataset.qtyDec;
        const p = db.products.find(x => x.id === pid);
        const cur = (E.getCart().find(c => c.productId === pid) || {}).qty || 0;
        E.setCartItemQty(db, pid, cur - (p?.minStep || 1), storeLim);
        return;
      }

      const adjBtn = e.target.closest("[data-adjust-store]");
      if (adjBtn) {
        const sl = adjBtn.dataset.adjustStore;
        const nextCart = [];
        E.getCart().forEach(ci => {
          const p = db.products.find(x => x.id === ci.productId);
          const avail = Math.max(0, Number(p?.inventory?.[sl]?.stock) || 0);
          if (avail > 0) nextCart.push({ productId: ci.productId, qty: Math.min(ci.qty, avail) });
        });
        E.saveCart(nextCart);
        showToast("Carrito ajustado al stock disponible en esa sede.");
        return;
      }

      if (e.target.id === "copy-ticket-btn") {
        const pre = document.getElementById("order-ticket-pre");
        if (pre && navigator.clipboard) {
          navigator.clipboard.writeText(pre.textContent).then(() => {
            e.target.textContent = "✓ Resumen copiado";
          }).catch(() => {});
        }
        return;
      }

      const tab = e.target.closest("[data-auth-tab]");
      if (tab) {
        authTab = tab.dataset.authTab;
        renderAccountModal();
        return;
      }
      if (e.target.id === "signout-btn") {
        E.signOut();
        renderAccountModal();
        showToast("Sesión cerrada.");
        return;
      }
      const useAddr = e.target.closest("[data-use-addr]");
      if (useAddr) {
        const user = E.getCurrentUser(db);
        const addr = user?.addresses?.find(a => a.id === useAddr.dataset.useAddr);
        if (addr) {
          E.setLocation({
            sectorId: addr.sectorId || "custom",
            sectorName: addr.sectorName,
            lat: addr.lat,
            lng: addr.lng,
            source: "saved",
            fulfillmentMode: "delivery"
          });
          closeModal("account-modal");
          showToast(`Dirección activa: ${addr.label}`);
        }
        return;
      }
      const delAddr = e.target.closest("[data-del-addr]");
      if (delAddr) {
        E.deleteUserAddress(delAddr.dataset.delAddr).then(() => renderAccountModal());
        return;
      }
      const repBtn = e.target.closest("[data-repeat-order]");
      if (repBtn) {
        const ord = db.orders.find(o => o.id === repBtn.dataset.repeatOrder);
        if (!ord) return;
        let added = 0;
        let skipped = 0;
        ord.items.forEach(it => {
          const res = E.setCartItemQty(db, it.productId, it.qty, null);
          if (res.ok) added++;
          else skipped++;
        });
        closeModal("account-modal");
        setCartDrawer(true);
        showToast(skipped > 0 ? `Agregados ${added} productos (${skipped} agotados).` : `Listo: ${added} productos agregados.`);
        return;
      }
      const legBtn = e.target.closest("[data-legal]");
      if (legBtn) {
        const info = LEGAL_CONTENT[legBtn.dataset.legal];
        if (!info) return;
        document.getElementById("legal-title").textContent = info.title;
        document.getElementById("legal-modal-body").innerHTML = info.html;
        openModal("legal-modal");
      }
    });

    // Escape closes everything cleanly
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape") return;
      closeMegaMenu();
      setFulfillmentPopover(false);
      if (sDropdown) sDropdown.hidden = true;
      setCartDrawer(false);
      document.querySelectorAll(".modal-bg.open").forEach(m => closeModal(m.id));
    });

    document.getElementById("cart-btn")?.addEventListener("click", () => {
      renderCart();
      setCartDrawer(true);
    });
    document.getElementById("cart-close")?.addEventListener("click", () => setCartDrawer(false));
    document.getElementById("drawer-backdrop")?.addEventListener("click", () => setCartDrawer(false));
    document.getElementById("open-checkout-btn")?.addEventListener("click", openCheckoutModal);
    document.getElementById("clear-cart-btn")?.addEventListener("click", () => {
      E.saveCart([]);
      showToast("Carrito vaciado.");
    });
    document.getElementById("account-btn")?.addEventListener("click", () => {
      renderAccountModal();
      openModal("account-modal");
    });

    // Delegated form submissions (Checkout, Auth, Save Address)
    document.addEventListener("submit", async e => {
      if (e.target.id === "checkout-form") {
        e.preventDefault();
        const form = e.target;
        form.querySelectorAll(".field-err").forEach(el => { el.hidden = true; el.textContent = ""; });
        form.querySelectorAll("[aria-invalid]").forEach(el => el.removeAttribute("aria-invalid"));
        const fd = new FormData(form);
        const res = await E.placeOrder({
          customerName: fd.get("customerName"),
          customerEmail: fd.get("customerEmail"),
          customerPhone: fd.get("customerPhone"),
          deliveryAddress: fd.get("deliveryAddress"),
          paymentMethod: fd.get("paymentMethod"),
          notes: fd.get("notes")
        });
        if (!res.ok) {
          if (res.field) {
            const inp = form.querySelector(`[name="${res.field}"]`);
            const err = form.querySelector(`[data-err="${res.field}"]`);
            if (inp) { inp.setAttribute("aria-invalid", "true"); inp.focus(); }
            if (err) { err.textContent = res.error; err.hidden = false; }
          } else {
            const g = document.getElementById("co-general-err");
            if (g) { g.textContent = res.error; g.hidden = false; }
          }
          return;
        }
        renderOrderSuccess(res);
        showToast(`Pedido #${res.order.orderNumber} creado — stock actualizado.`);
        return;
      }

      if (e.target.id === "auth-form") {
        e.preventDefault();
        const form = e.target;
        form.querySelectorAll(".field-err").forEach(el => { el.hidden = true; el.textContent = ""; });
        form.querySelectorAll("[aria-invalid]").forEach(el => el.removeAttribute("aria-invalid"));
        const fd = new FormData(form);
        const mode = form.dataset.authMode;
        const res =
          mode === "signup"
            ? await E.signUpWithEmail({
                fullName: fd.get("fullName"),
                phone: fd.get("phone"),
                email: fd.get("email"),
                password: fd.get("password")
              })
            : await E.signInWithEmail({
                email: fd.get("email"),
                password: fd.get("password")
              });
        if (!res.ok) {
          if (res.field) {
            const inp = form.querySelector(`[name="${res.field}"]`);
            const err = form.querySelector(`[data-err="${res.field}"]`);
            if (inp) { inp.setAttribute("aria-invalid", "true"); inp.focus(); }
            if (err) { err.textContent = res.error; err.hidden = false; }
          } else {
            const g = document.getElementById("au-general-err");
            if (g) { g.textContent = res.error; g.hidden = false; }
          }
          return;
        }
        syncHeaderState();
        renderAccountModal();
        showToast(mode === "signup" ? "Cuenta creada correctamente." : "Sesión iniciada.");
        return;
      }

      if (e.target.id === "save-addr-form") {
        e.preventDefault();
        const fd = new FormData(e.target);
        const loc = E.getLocation();
        const res = await E.saveUserAddress({
          label: fd.get("label"),
          sectorId: loc.sectorId,
          sectorName: loc.sectorName,
          addressText: fd.get("addressText"),
          lat: loc.lat,
          lng: loc.lng
        });
        if (!res.ok) showToast(res.error);
        else {
          renderAccountModal();
          showToast("Dirección guardada en tu cuenta.");
        }
      }
    });
  }

  async function bootShared(opts) {
    pageOpts = Object.assign({ page: "home", onSearchSubmit: null, getStoreFilter: null }, opts || {});
    renderHeaderShell();
    renderFooterShell();
    renderOverlaysShell();
    syncOnlineState();

    db = await E.initDb();
    syncHeaderState();
    renderCart();
    bindSharedEvents();

    E.subscribe(async () => {
      db = await E.initDb();
      syncHeaderState();
      renderCart();
    });

    return db;
  }

  global.HiperUI = {
    bootShared,
    mountBarinasMap,
    requestBrowserGps,
    showToast,
    setCartDrawer,
    openModal,
    closeModal,
    renderCart,
    syncHeaderState,
    getDb: () => db
  };
})(window);
