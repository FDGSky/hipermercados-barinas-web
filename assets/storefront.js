/**
 * Storefront Controller — Co-branding Puro (El Placer · Fresh Market · Mega Market)
 */
(function () {
  "use strict";

  const E = window.HiperEngine;
  const CFG = window.HIPER_CONFIG || { BARINAS_SECTORS: [] };

  let db = null;
  let state = {
    category: "all",
    search: "",
    storeFilter: "all",
    sort: "featured",
    onlyInStock: false,
    authTab: "login"
  };

  let map = null;
  let userMarker = null;
  let storeMarkers = {};

  // === TOAST & OFFLINE ===
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function syncOfflineBanner() {
    const b = document.getElementById("offline-banner");
    if (b) b.hidden = navigator.onLine !== false;
  }
  window.addEventListener("online", syncOfflineBanner);
  window.addEventListener("offline", syncOfflineBanner);
  syncOfflineBanner();

  // === MODAL / DRAWER HELPERS ===
  function openModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.add("open");
    m.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
  }
  function closeModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.remove("open");
    m.setAttribute("aria-hidden", "true");
    syncBodyLock();
  }
  function setCartDrawer(open) {
    const d = document.getElementById("cart-drawer");
    const bd = document.getElementById("drawer-backdrop");
    if (!d || !bd) return;
    d.classList.toggle("open", open);
    d.setAttribute("aria-hidden", open ? "false" : "true");
    bd.classList.toggle("open", open);
    bd.setAttribute("aria-hidden", open ? "false" : "true");
    syncBodyLock();
  }
  function syncBodyLock() {
    const anyOpen =
      document.querySelector(".modal-bg.open") ||
      document.querySelector(".drawer.open");
    document.body.classList.toggle("modal-open", Boolean(anyOpen));
  }

  document.addEventListener("click", e => {
    const closeBtn = e.target.closest("[data-close-modal]");
    if (closeBtn) closeModal(closeBtn.dataset.closeModal);
    if (e.target.classList.contains("modal-bg")) closeModal(e.target.id);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      setCartDrawer(false);
      document.querySelectorAll(".modal-bg.open").forEach(m => closeModal(m.id));
    }
  });

  // === LEAFLET MAP (BARINAS PROXIMITY) ===
  function initMap() {
    const box = document.getElementById("barinas-map");
    if (!box || typeof L === "undefined") {
      if (box) {
        box.innerHTML = `<div style="height:100%;display:grid;place-items:center;padding:16px;text-align:center;color:var(--muted);font-size:13px">Mapa interactivo disponible con conexión. El cálculo exacto de distancia por sector sigue activo.</div>`;
      }
      return;
    }
    const loc = E.getLocation();
    map = L.map(box, { zoomControl: true, scrollWheelZoom: false }).setView([loc.lat, loc.lng], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 18
    }).addTo(map);

    db.stores.forEach(s => {
      if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) return;
      const icon = L.divIcon({
        className: "store-map-pin",
        html: `<div style="background:${E.esc(s.color)};color:#fff;font:800 11px/1 Plus Jakarta Sans,sans-serif;padding:5px 8px;border-radius:999px;border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.28);white-space:nowrap">${E.esc(s.shortCode)}</div>`,
        iconSize: [34, 24],
        iconAnchor: [17, 12]
      });
      const mk = L.marker([s.lat, s.lng], { icon })
        .addTo(map)
        .bindPopup(`<strong>${E.esc(s.name)}</strong><br/>${E.esc(s.address)}`);
      storeMarkers[s.slug] = mk;
    });

    const userIcon = L.divIcon({
      className: "user-map-pin",
      html: `<div style="width:18px;height:18px;border-radius:50%;background:#111827;border:3px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.35)"></div>`,
      iconSize: [18, 18],
      iconAnchor: [9, 9]
    });
    userMarker = L.marker([loc.lat, loc.lng], { icon: userIcon, draggable: true })
      .addTo(map)
      .bindPopup("Tu ubicación (arrastra el pin para ajustar)");

    userMarker.on("dragend", () => {
      const pos = userMarker.getLatLng();
      E.setLocation({
        sectorId: "custom",
        sectorName: "Pin personalizado en Barinas",
        lat: Number(pos.lat.toFixed(6)),
        lng: Number(pos.lng.toFixed(6)),
        source: "map"
      });
      showToast("Ubicación ajustada en el mapa — recalculando sede más cercana.");
    });

    map.on("click", ev => {
      userMarker.setLatLng(ev.latlng);
      E.setLocation({
        sectorId: "custom",
        sectorName: "Pin personalizado en Barinas",
        lat: Number(ev.latlng.lat.toFixed(6)),
        lng: Number(ev.latlng.lng.toFixed(6)),
        source: "map"
      });
    });
  }

  function syncMapPin() {
    const loc = E.getLocation();
    if (userMarker && map) {
      userMarker.setLatLng([loc.lat, loc.lng]);
      map.panTo([loc.lat, loc.lng], { animate: true, duration: 0.35 });
    }
  }

  // === RENDER FUNCTIONS ===
  function renderHeaderAndLocation() {
    const loc = E.getLocation();
    const stores = E.getStoresWithDistance(db, loc);
    const nearest = stores[0];

    const topBcv = document.getElementById("top-bcv-chip");
    if (topBcv) topBcv.textContent = `Ref. BCV: ${E.formatBs(db.bcvRate)}`;

    const topLoc = document.getElementById("top-loc-text");
    if (topLoc && nearest) {
      topLoc.innerHTML = `${E.esc(loc.sectorName)} · Más cercano: <span class="loc-store-tag">${E.esc(nearest.name.replace("Hipermercado ", "").replace("Inversiones ", ""))} (${nearest.distanceKm?.toFixed(1)} km)</span>`;
    }

    const mapSum = document.getElementById("map-route-summary");
    if (mapSum && nearest) {
      mapSum.innerHTML = `Sede más cercana: <strong>${E.esc(nearest.name)} (${nearest.distanceKm?.toFixed(1)} km)</strong>`;
    }

    // Delivery / Pickup toggle
    document.querySelectorAll(".mode-switch button[data-mode]").forEach(btn => {
      btn.setAttribute("aria-pressed", String(btn.dataset.mode === loc.fulfillmentMode));
    });

    // Sector select
    const sel = document.getElementById("sector-select");
    if (sel) {
      if (!sel.options.length) {
        (CFG.BARINAS_SECTORS || []).forEach(sec => {
          const opt = document.createElement("option");
          opt.value = sec.id;
          opt.textContent = sec.name;
          sel.appendChild(opt);
        });
        const customOpt = document.createElement("option");
        customOpt.value = "custom";
        customOpt.textContent = "Pin personalizado / GPS en Barinas";
        sel.appendChild(customOpt);
      }
      sel.value = loc.sectorId || "custom";
    }

    // 3 Partner Store Cards (Co-branding puro: same card layout for all 3)
    const trio = document.getElementById("stores-trio");
    if (trio) {
      trio.innerHTML = stores
        .map((s, idx) => {
          const isNearest = idx === 0;
          return `
            <article class="store-mini-card ${isNearest ? "is-nearest" : ""}" data-store="${E.esc(s.slug)}">
              <div class="store-mini-top">
                <img src="${E.esc(s.logo)}" alt="${E.esc(s.legalName)}" loading="eager" />
                <span class="dist-pill tabular">${s.distanceKm != null ? s.distanceKm.toFixed(1) + " km" : "Barinas"}</span>
              </div>
              <div class="store-mini-name">${E.esc(s.name)}</div>
              <div class="store-mini-meta">${E.esc(s.sector)} · ${s.inStockProducts} prod. disponibles</div>
              <div class="store-mini-foot">
                <span>${isNearest ? "Más cercana a ti" : "Sede aliada"}</span>
                <a href="${E.safeUrl(s.instagram)}" target="_blank" rel="noopener noreferrer" class="store-ig-link">Instagram ↗</a>
              </div>
            </article>
          `;
        })
        .join("");
    }

    // Account button state
    const user = E.getCurrentUser(db);
    const accLabel = document.getElementById("account-btn-label");
    if (accLabel) {
      accLabel.textContent = user ? user.fullName.split(" ")[0] : "Mi Cuenta";
    }

    // DB mode badge
    const modeBadge = document.getElementById("db-mode-badge");
    if (modeBadge) {
      modeBadge.textContent = E.isSupabaseConfigured()
        ? "Conectado a Supabase Realtime"
        : "Modo Piloto Local · Listo para Supabase Realtime";
    }
  }

  function renderCategories() {
    const bar = document.getElementById("cat-bar");
    if (!bar) return;
    const allCats = [{ slug: "all", name: "Todos" }, ...db.categories];
    bar.innerHTML = allCats
      .map(
        c => `
        <button type="button" class="cat-pill ${c.slug === "ofertas" ? "is-promo" : ""}" data-cat="${E.esc(c.slug)}" role="tab" aria-selected="${String(state.category === c.slug)}">
          ${E.esc(c.name)}
        </button>
      `
      )
      .join("");
  }

  function getFilteredProducts() {
    const loc = E.getLocation();
    const nearest = E.getStoresWithDistance(db, loc)[0];
    const prefSlug = state.storeFilter !== "all" ? state.storeFilter : nearest?.slug;
    const q = state.search.trim().toLowerCase();

    let list = db.products.filter(p => {
      if (state.category === "ofertas") {
        const hasPromo = Object.values(p.inventory || {}).some(i => i.promoPrice != null && i.promoPrice < i.price);
        if (!hasPromo) return false;
      } else if (state.category !== "all" && p.category !== state.category) {
        return false;
      }

      if (q) {
        const hay = `${p.name} ${p.brand} ${p.sku} ${p.presentation} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (state.onlyInStock) {
        const avail = E.getProductMaxStock(p, state.storeFilter !== "all" ? state.storeFilter : null);
        if (avail <= 0) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const aStock = E.getProductMaxStock(a, state.storeFilter !== "all" ? state.storeFilter : null);
      const bStock = E.getProductMaxStock(b, state.storeFilter !== "all" ? state.storeFilter : null);
      if ((aStock > 0) !== (bStock > 0)) return aStock > 0 ? -1 : 1; // Agotados al final
      const pa = E.getProductDisplayPrice(a, prefSlug).effective;
      const pb = E.getProductDisplayPrice(b, prefSlug).effective;
      if (state.sort === "price-asc") return pa - pb;
      if (state.sort === "price-desc") return pb - pa;
      if (state.sort === "name-asc") return a.name.localeCompare(b.name, "es");
      // featured: promos first
      if (Boolean(a.isPromo) !== Boolean(b.isPromo)) return a.isPromo ? -1 : 1;
      return 0;
    });

    return { list, prefSlug };
  }

  function renderProducts() {
    const grid = document.getElementById("products-grid");
    const countEl = document.getElementById("results-count");
    if (!grid) return;

    const { list, prefSlug } = getFilteredProducts();
    const cart = E.getCart();
    const cartMap = new Map(cart.map(c => [c.productId, c.qty]));
    const filterSlug = state.storeFilter !== "all" ? state.storeFilter : null;

    if (countEl) {
      countEl.textContent = `${list.length} ${list.length === 1 ? "producto" : "productos"}`;
    }

    if (!list.length) {
      grid.innerHTML = `
        <div class="empty-box">
          <h3>No encontramos productos con esos filtros</h3>
          <p>Prueba con otra palabra clave o limpia los filtros para ver todo el catálogo de las 3 sedes.</p>
          <button type="button" id="reset-filters-btn" class="btn btn-primary">Limpiar búsqueda y filtros</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = list
      .map(p => {
        const maxStock = E.getProductMaxStock(p, filterSlug);
        const isOut = maxStock <= 0;
        const pricing = E.getProductDisplayPrice(p, prefSlug);
        const discountPct =
          pricing.promoPrice && pricing.price > pricing.promoPrice
            ? Math.round(((pricing.price - pricing.promoPrice) / pricing.price) * 100)
            : 0;
        const bsVal = pricing.effective * db.bcvRate;
        const inCartQty = cartMap.get(p.id) || 0;

        let stockBadge = `<span class="badge badge-ok">Disponible</span>`;
        if (isOut) stockBadge = `<span class="badge badge-out">Agotado</span>`;
        else if (maxStock <= 5) stockBadge = `<span class="badge badge-low tabular">Quedan ${E.formatQty(maxStock, p.unitType)}</span>`;

        const storeDots = db.stores
          .map(s => {
            const st = Math.max(0, Number(p.inventory?.[s.slug]?.stock) || 0);
            const title = `${s.name}: ${st > 0 ? E.formatQty(st, p.unitType) + " disp." : "Agotado"}`;
            return `<span class="store-dot ${st <= 0 ? "is-zero" : ""}" title="${E.esc(title)}"><i></i>${E.esc(s.shortCode)} ${st > 0 ? E.formatQty(st, p.unitType) : "0"}</span>`;
          })
          .join("");

        let actionHtml = "";
        if (isOut) {
          actionHtml = `<button type="button" class="btn btn-outline btn-sm btn-full" disabled>Agotado</button>`;
        } else if (inCartQty > 0) {
          actionHtml = `
            <div class="qty-stepper" aria-label="Cantidad de ${E.esc(p.name)}">
              <button type="button" data-qty-dec="${E.esc(p.id)}" aria-label="Restar ${E.esc(p.name)}">−</button>
              <span class="tabular">${E.formatQty(inCartQty, p.unitType)}</span>
              <button type="button" data-qty-inc="${E.esc(p.id)}" ${inCartQty >= maxStock ? "disabled" : ""} aria-label="Sumar ${E.esc(p.name)}">+</button>
            </div>
          `;
        } else {
          actionHtml = `<button type="button" class="btn btn-primary btn-sm btn-full" data-add-prod="${E.esc(p.id)}">+ Agregar</button>`;
        }

        return `
          <article class="prod-card ${isOut ? "is-out" : ""}" data-prod-id="${E.esc(p.id)}">
            <div class="prod-media">
              <img src="${E.esc(p.image)}" width="640" height="480" loading="lazy" alt="${E.esc(p.brand)} ${E.esc(p.name)}" />
              <div class="prod-badges">
                <span>${discountPct > 0 ? `<span class="badge badge-promo tabular">-${discountPct}%</span>` : ""}</span>
                ${stockBadge}
              </div>
            </div>
            <div class="prod-body">
              <span class="prod-brand">${E.esc(p.brand)} · ${E.esc(p.presentation)}</span>
              <h3 class="prod-name">${E.esc(p.name)}</h3>
              <div class="prod-stores-dots" aria-label="Stock por sede">${storeDots}</div>
              <div class="prod-pricing">
                <div class="price-line">
                  <strong class="price-main tabular">${E.formatUsd(pricing.effective)}</strong>
                  ${discountPct > 0 ? `<span class="price-old tabular">${E.formatUsd(pricing.price)}</span>` : ""}
                </div>
                <div class="price-bs tabular">${E.formatBs(bsVal)}</div>
              </div>
              ${actionHtml}
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderCart() {
    const cart = E.getCart();
    const loc = E.getLocation();
    const routing = E.evaluateCartRouting(db, cart, loc);

    const badge = document.getElementById("cart-count-badge");
    const subTop = document.getElementById("cart-subtotal-label");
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
          <p>Agrega productos de las 3 sedes y calcularemos automáticamente el hipermercado más cercano con todo en stock.</p>
          <button type="button" id="empty-cart-explore" class="btn btn-primary">Ver ofertas del día</button>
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

      const skipNote = routing.skippedNearest
        ? `<p><em>Nota:</em> ${E.esc(routing.skippedNearest.store.name)} (${routing.skippedNearest.store.distanceKm?.toFixed(1)} km) no tiene stock completo de ${routing.skippedNearest.missing.map(m => E.esc(m.product.name)).join(", ")}, por eso asignamos automáticamente la siguiente sede más cercana con el 100% disponible.</p>`
        : `<p>Tiene el 100% de tus productos en inventario y es la sede más cercana a <strong>${E.esc(loc.sectorName)}</strong>.</p>`;

      routingHtml = `
        <div class="routing-box">
          <div class="routing-box-head">
            <img src="${E.esc(win.logo)}" alt="${E.esc(win.name)}" />
            <div>
              <strong>Despacha: ${E.esc(win.name)}</strong>
              <div class="tabular" style="font-size:12px;color:var(--brand);font-weight:700">A ${win.distanceKm?.toFixed(1)} km · ${loc.fulfillmentMode === "pickup" ? "Retiro en tienda" : "Delivery"}</div>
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
        const maxAvail = E.getProductMaxStock(p, state.storeFilter !== "all" ? state.storeFilter : null);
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

  // === CHECKOUT FLOW ===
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
              ${(win.paymentMethods || ["Pago Móvil (BCV)", "Efectivo USD", "Punto de Venta"])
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

  // === ACCOUNT MODAL (EMAIL SIGNUP / LOGIN / ADDRESSES / ORDERS) ===
  function renderAccountModal() {
    const body = document.getElementById("account-modal-body");
    const title = document.getElementById("account-title");
    const user = E.getCurrentUser(db);

    if (!user) {
      title.textContent = "Mi Cuenta";
      const isSignup = state.authTab === "signup";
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
    const myOrders = (db.orders || []).filter(
      o => o.userId === user.id || o.customerEmail === user.email
    );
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

  // === LEGAL MODAL ===
  const LEGAL_CONTENT = {
    pagos: {
      title: "Métodos de Pago y Tasa BCV",
      html: `<p>Los precios del catálogo se expresan en <strong>USD referencial</strong> junto a su equivalente estimado en bolívares a la <strong>tasa oficial BCV vigente</strong>.</p><p>Cada sede acepta <strong>Pago Móvil (BCV)</strong>, <strong>Efectivo USD</strong> y <strong>Punto de Venta</strong> al momento de confirmar o entregar tu pedido vía WhatsApp.</p>`
    },
    enrutamiento: {
      title: "¿Cómo elegimos el hipermercado más cercano?",
      html: `<p>Hipermercado El Placer, Hipermercado Fresh Market e Inversiones Mega Market son tiendas independientes con inventario y número de WhatsApp propios.</p><p>Al ingresar tu sector o ubicación GPS en Barinas, calculamos la distancia exacta a las 3 sedes y asignamos automáticamente <strong>la sede más cercana que tenga el 100% de los productos de tu carrito</strong>. Si la sede más cercana no tiene un artículo, el sistema salta automáticamente a la siguiente sede más cercana que sí lo tenga.</p>`
    },
    privacidad: {
      title: "Privacidad y Manejo de Datos",
      html: `<p>Tu correo electrónico, teléfono y dirección se utilizan únicamente para gestionar tu cuenta, recordar tus direcciones en Barinas y enviar el detalle de tu pedido a la sede asignada.</p><p>En modo piloto local tus datos permanecen únicamente en tu navegador. Al activar Supabase, el acceso queda protegido con políticas Row-Level Security (RLS) por usuario y por sede.</p>`
    }
  };

  // === EVENT WIRING ===
  function bindEvents() {
    document.getElementById("top-loc-btn")?.addEventListener("click", () => {
      document.getElementById("ubicacion")?.scrollIntoView({ behavior: "smooth" });
      document.getElementById("sector-select")?.focus();
    });

    // Sector select
    document.getElementById("sector-select")?.addEventListener("change", e => {
      const sec = (CFG.BARINAS_SECTORS || []).find(s => s.id === e.target.value);
      if (sec) {
        E.setLocation({ sectorId: sec.id, sectorName: sec.name, lat: sec.lat, lng: sec.lng, source: "sector" });
        syncMapPin();
        showToast(`Ubicación actualizada: ${sec.name}`);
      }
    });

    // Delivery / Pickup switch
    document.querySelectorAll(".mode-switch button[data-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        E.setLocation({ fulfillmentMode: btn.dataset.mode });
      });
    });

    // GPS Button (with graceful permission-denied fallback!)
    document.getElementById("gps-btn")?.addEventListener("click", () => {
      const fb = document.getElementById("gps-feedback");
      if (!navigator.geolocation) {
        if (fb) fb.textContent = "Tu navegador no soporta GPS — elige tu sector arriba.";
        showToast("Selecciona tu sector en el menú desplegable.");
        return;
      }
      if (fb) fb.textContent = "Localizando...";
      navigator.geolocation.getCurrentPosition(
        pos => {
          E.setLocation({
            sectorId: "custom",
            sectorName: "Mi ubicación GPS",
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            source: "gps"
          });
          syncMapPin();
          if (fb) fb.textContent = "GPS activo · sede recalculada";
          showToast("Ubicación GPS detectada.");
        },
        () => {
          if (fb) fb.textContent = "Permiso GPS denegado — elige tu sector en la lista.";
          showToast("Sin permiso GPS: selecciona tu sector de Barinas o toca el mapa.");
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });

    // Search
    const sInput = document.getElementById("search-input");
    const sClear = document.getElementById("search-clear");
    if (sInput) {
      sInput.addEventListener("input", () => {
        state.search = sInput.value;
        if (sClear) sClear.hidden = !state.search.trim();
        renderProducts();
      });
    }
    if (sClear) {
      sClear.addEventListener("click", () => {
        sInput.value = "";
        state.search = "";
        sClear.hidden = true;
        renderProducts();
        sInput.focus();
      });
    }

    // Category tabs
    document.getElementById("cat-bar")?.addEventListener("click", e => {
      const pill = e.target.closest(".cat-pill");
      if (!pill) return;
      state.category = pill.dataset.cat;
      renderCategories();
      renderProducts();
    });

    // Store filter, sort, stock toggle
    document.getElementById("store-filter")?.addEventListener("change", e => {
      state.storeFilter = e.target.value;
      E.setLocation({ forcedStoreSlug: state.storeFilter === "all" ? null : state.storeFilter });
      renderProducts();
      renderCart();
    });
    document.getElementById("sort-select")?.addEventListener("change", e => {
      state.sort = e.target.value;
      renderProducts();
    });
    document.getElementById("only-instock")?.addEventListener("change", e => {
      state.onlyInStock = e.target.checked;
      renderProducts();
    });

    // Delegated clicks for products & cart
    document.addEventListener("click", async e => {
      const addBtn = e.target.closest("[data-add-prod]");
      if (addBtn) {
        const pid = addBtn.dataset.addProd;
        const p = db.products.find(x => x.id === pid);
        if (!p) return;
        const res = E.setCartItemQty(db, pid, p.minStep || 1, state.storeFilter !== "all" ? state.storeFilter : null);
        if (!res.ok) showToast(res.error);
        else showToast(`Agregado: ${p.brand} ${p.name}`);
        return;
      }

      const incBtn = e.target.closest("[data-qty-inc]");
      if (incBtn) {
        const pid = incBtn.dataset.qtyInc;
        const p = db.products.find(x => x.id === pid);
        const cur = (E.getCart().find(c => c.productId === pid) || {}).qty || 0;
        const res = E.setCartItemQty(db, pid, cur + (p?.minStep || 1), state.storeFilter !== "all" ? state.storeFilter : null);
        if (res.capped) showToast(`Máximo stock disponible: ${E.formatQty(res.maxAvail, p.unitType)}`);
        return;
      }

      const decBtn = e.target.closest("[data-qty-dec]");
      if (decBtn) {
        const pid = decBtn.dataset.qtyDec;
        const p = db.products.find(x => x.id === pid);
        const cur = (E.getCart().find(c => c.productId === pid) || {}).qty || 0;
        E.setCartItemQty(db, pid, cur - (p?.minStep || 1), state.storeFilter !== "all" ? state.storeFilter : null);
        return;
      }

      if (e.target.id === "reset-filters-btn") {
        state.category = "all";
        state.search = "";
        state.storeFilter = "all";
        state.onlyInStock = false;
        if (sInput) sInput.value = "";
        if (sClear) sClear.hidden = true;
        document.getElementById("store-filter").value = "all";
        document.getElementById("only-instock").checked = false;
        E.setLocation({ forcedStoreSlug: null });
        renderCategories();
        renderProducts();
        return;
      }

      if (e.target.id === "empty-cart-explore") {
        setCartDrawer(false);
        state.category = "ofertas";
        renderCategories();
        renderProducts();
        document.getElementById("catalogo")?.scrollIntoView({ behavior: "smooth" });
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

      const authTab = e.target.closest("[data-auth-tab]");
      if (authTab) {
        state.authTab = authTab.dataset.authTab;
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
            source: "saved"
          });
          syncMapPin();
          closeModal("account-modal");
          showToast(`Dirección activa: ${addr.label}`);
        }
        return;
      }

      const delAddr = e.target.closest("[data-del-addr]");
      if (delAddr) {
        await E.deleteUserAddress(delAddr.dataset.delAddr);
        renderAccountModal();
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
        showToast(
          skipped > 0
            ? `Agregados ${added} productos (${skipped} agotados actualmente).`
            : `Listo: ${added} productos agregados a tu carrito.`
        );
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

    // Cart Drawer & Account triggers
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
        renderHeaderAndLocation();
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

  async function boot() {
    const grid = document.getElementById("products-grid");
    if (grid) {
      grid.innerHTML = Array.from({ length: 4 })
        .map(
          () => `<div class="prod-card" style="min-height:280px;background:var(--surface)"></div>`
        )
        .join("");
    }
    db = await E.initDb();
    renderHeaderAndLocation();
    renderCategories();
    renderProducts();
    renderCart();
    initMap();
    bindEvents();

    E.subscribe(async () => {
      db = await E.initDb();
      renderHeaderAndLocation();
      renderProducts();
      renderCart();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
