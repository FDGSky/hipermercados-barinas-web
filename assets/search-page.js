/**
 * Dedicated Walmart-Style Search & Catalog Page Controller (buscar.html)
 * - Handles URL params: ?q=, ?cat=, ?promo=, ?store=
 * - Runs Spanish/Venezuelan NLP & Fuzzy prediction (HiperEngine.predictSearch)
 * - Displays explicit role="alert" error when nothing matches the query
 * - Displays ONLY flyer products when opened from a promo flyer (?promo=<key>)
 * - Collapsible left filter sidebar + live multi-store inventory badges + 10/10 Cart sync
 */
(function () {
  "use strict";

  const E = window.HiperEngine;
  const UI = window.HiperUI;
  const CFG = window.HIPER_CONFIG || {};

  let db = null;
  const state = {
    query: "",
    promo: "",
    category: "all",
    store: "all",
    brands: new Set(),
    onlyInStock: false,
    onlyPromo: false,
    maxPrice: 0,
    sort: "featured"
  };

  function readUrlParams() {
    const sp = new URLSearchParams(window.location.search);
    state.query = (sp.get("q") || "").trim();
    state.promo = (sp.get("promo") || "").trim();
    state.category = (sp.get("cat") || "all").trim() || "all";
    state.store = (sp.get("store") || "all").trim() || "all";
    if (state.promo === "all") {
      state.onlyPromo = true;
    }
  }

  function syncUrl() {
    const sp = new URLSearchParams();
    if (state.query) sp.set("q", state.query);
    if (state.promo) sp.set("promo", state.promo);
    if (state.category && state.category !== "all") sp.set("cat", state.category);
    if (state.store && state.store !== "all") sp.set("store", state.store);
    const qs = sp.toString();
    const nextUrl = qs ? `./buscar.html?${qs}` : "./buscar.html";
    window.history.replaceState(null, "", nextUrl);
  }

  function renderTrendingStrip() {
    const row = document.getElementById("search-trending-row");
    if (!row) return;
    row.innerHTML = (CFG.TRENDING_SEARCHES || [])
      .map(t => {
        if (t.promo) {
          return `<button type="button" class="trend-chip" data-quick-promo="${E.esc(t.promo)}">${E.esc(t.label)}</button>`;
        }
        return `<button type="button" class="trend-chip" data-quick-q="${E.esc(t.query)}">${E.esc(t.label)}</button>`;
      })
      .join("");
  }

  function renderSidebarControls() {
    if (!db) return;

    // Stores radio
    const storesMount = document.getElementById("flt-stores");
    if (storesMount) {
      const opts = [
        { slug: "all", name: "Todas las sedes (3)" },
        ...db.stores.map(s => ({ slug: s.slug, name: s.name.replace("Hipermercado ", "").replace("Inversiones ", "") }))
      ];
      storesMount.innerHTML = opts
        .map(
          o => `
          <label class="filter-opt">
            <input type="radio" name="fltStore" value="${E.esc(o.slug)}" ${state.store === o.slug ? "checked" : ""} />
            <span>${E.esc(o.name)}</span>
          </label>`
        )
        .join("");
    }

    // Categories radio
    const catsMount = document.getElementById("flt-cats");
    if (catsMount) {
      const catOpts = [
        { slug: "all", name: "Todas las categorías" },
        ...(db.categories || []).filter(c => c.slug !== "ofertas")
      ];
      catsMount.innerHTML = catOpts
        .map(
          c => `
          <label class="filter-opt">
            <input type="radio" name="fltCat" value="${E.esc(c.slug)}" ${state.category === c.slug ? "checked" : ""} />
            <span>${E.esc(c.name)}</span>
          </label>`
        )
        .join("");
    }

    // Brands checkboxes
    const brandsMount = document.getElementById("flt-brands");
    if (brandsMount) {
      const uniqueBrands = Array.from(new Set(db.products.map(p => p.brand).filter(Boolean))).toSorted((a, b) => a.localeCompare(b, "es"));
      brandsMount.innerHTML = uniqueBrands
        .map(
          b => `
          <label class="filter-opt">
            <input type="checkbox" name="fltBrand" value="${E.esc(b)}" ${state.brands.has(b) ? "checked" : ""} />
            <span>${E.esc(b)}</span>
          </label>`
        )
        .join("");
    }

    // Sync checkboxes & radios
    const inStockEl = document.getElementById("flt-instock");
    const promoEl = document.getElementById("flt-promo-only");
    if (inStockEl) inStockEl.checked = state.onlyInStock;
    if (promoEl) promoEl.checked = state.onlyPromo;
    document.querySelectorAll('input[name="maxPrice"]').forEach(r => {
      r.checked = Number(r.value) === state.maxPrice;
    });

    // Sync header search input
    const inp = document.getElementById("global-search-input");
    if (inp && inp.value !== state.query) {
      inp.value = state.query;
    }
  }

  function renderActiveChips() {
    const row = document.getElementById("active-filters-row");
    if (!row) return;
    const chips = [];
    if (state.query) chips.push({ key: "query", label: `Búsqueda: "${state.query}"` });
    if (state.promo) {
      const fl = E.getFlyerByKey(state.promo);
      chips.push({ key: "promo", label: fl ? `Flyer: ${fl.title}` : "Ofertas 20%" });
    }
    if (state.category !== "all") {
      const cat = (db.categories || []).find(c => c.slug === state.category);
      chips.push({ key: "cat", label: `Categoría: ${cat ? cat.name : state.category}` });
    }
    if (state.store !== "all") {
      const st = db.stores.find(s => s.slug === state.store);
      chips.push({ key: "store", label: `Sede: ${st ? st.shortCode : state.store}` });
    }
    if (state.onlyInStock) chips.push({ key: "instock", label: "Solo en stock" });
    if (state.onlyPromo && state.promo !== "all") chips.push({ key: "onlypromo", label: "Solo ofertas 20%" });
    if (state.maxPrice > 0) chips.push({ key: "price", label: `Hasta $${state.maxPrice}` });
    state.brands.forEach(b => chips.push({ key: `brand:${b}`, label: `Marca: ${b}` }));

    if (!chips.length) {
      row.hidden = true;
      row.innerHTML = "";
      return;
    }
    row.hidden = false;
    row.innerHTML = chips
      .map(c => `<button type="button" class="active-chip" data-remove-chip="${E.esc(c.key)}">${E.esc(c.label)} <span aria-hidden="true">✕</span></button>`)
      .join("");
  }

  function renderResults() {
    if (!db) return;
    const loc = E.getLocation();
    const storesByDist = E.getStoresWithDistance(db, loc);
    const preferredSlug = state.store !== "all" ? state.store : storesByDist[0]?.slug || "el-placer";
    const cartMap = new Map(E.getCart().map(c => [c.productId, c.qty]));

    const titleEl = document.getElementById("search-results-title");
    const countEl = document.getElementById("search-results-count");
    const promoMount = document.getElementById("promo-banner-mount");
    const predMount = document.getElementById("prediction-banner-mount");
    const errMount = document.getElementById("search-error-mount");
    const grid = document.getElementById("products-grid");

    promoMount.innerHTML = "";
    predMount.innerHTML = "";
    errMount.innerHTML = "";
    renderActiveChips();

    let baseList = [];
    let prediction = null;

    // 1. Determine base product set: Flyer promo vs NLP Search vs Full Catalog
    if (state.promo && !state.query) {
      baseList = E.getFlyerProducts(db, state.promo);
      const flyer = E.getFlyerByKey(state.promo);
      if (flyer) {
        if (titleEl) titleEl.textContent = `Oferta del Flyer: ${flyer.title}`;
        promoMount.innerHTML = `
          <div class="promo-active-banner">
            <div style="display:flex;align-items:center;gap:14px">
              <img src="${E.esc(flyer.image)}" alt="${E.esc(flyer.title)}" />
              <div>
                <span class="badge badge-promo" style="margin-bottom:4px">${E.esc(flyer.badge)} · FLYER ACTIVO</span>
                <strong style="display:block;font-size:15.5px">${E.esc(flyer.title)}</strong>
                <span style="font-size:13px;color:var(--muted)">${E.esc(flyer.subtitle)} · Mostrando únicamente los ${baseList.length} productos de este flyer.</span>
              </div>
            </div>
            <button type="button" id="exit-promo-btn" class="btn btn-outline btn-sm">Ver todo el catálogo</button>
          </div>
        `;
      } else {
        if (titleEl) titleEl.textContent = "Todas las Ofertas hasta 20% OFF";
      }
    } else if (state.query) {
      prediction = E.predictSearch(db, state.query);
      if (titleEl) titleEl.textContent = `Resultados para «${state.query}»`;

      if (!prediction.matched) {
        if (countEl) countEl.textContent = "0 productos encontrados";
        grid.innerHTML = "";
        errMount.innerHTML = `
          <div class="search-error-box" role="alert">
            <h2>No encontramos relación con «${E.esc(state.query)}»</h2>
            <p>${E.esc(prediction.errorMessage)}</p>
            <div class="sd-trending" style="justify-content:center;margin-bottom:18px">
              ${(CFG.TRENDING_SEARCHES || [])
                .slice(0, 6)
                .map(t =>
                  t.promo
                    ? `<button type="button" class="trend-chip" data-quick-promo="${E.esc(t.promo)}">${E.esc(t.label)}</button>`
                    : `<button type="button" class="trend-chip" data-quick-q="${E.esc(t.query)}">${E.esc(t.label)}</button>`
                )
                .join("")}
            </div>
            <button type="button" id="error-reset-btn" class="btn btn-primary">Ver todos los productos disponibles</button>
          </div>
        `;
        return;
      }

      baseList = prediction.products;
      if (prediction.predictedIntent) {
        const corr = prediction.correctedTerm ? ` (relacionado con «${E.esc(prediction.correctedTerm)}»)` : "";
        predMount.innerHTML = `
          <div class="prediction-banner">
            <span><strong>Predicción inteligente:</strong> Interpretamos tu búsqueda dentro de <strong>${E.esc(prediction.predictedIntent)}</strong>${corr}.</span>
            <button type="button" id="clear-query-btn" class="btn btn-outline btn-sm">Limpiar búsqueda</button>
          </div>
        `;
      }
    } else {
      baseList = db.products.slice();
      if (state.category !== "all") {
        const cat = (db.categories || []).find(c => c.slug === state.category);
        if (titleEl) titleEl.textContent = cat ? cat.name : "Catálogo de Productos";
      } else {
        if (titleEl) titleEl.textContent = "Todos los Productos en Barinas";
      }
    }

    // 2. Apply sidebar filters
    let list = baseList.filter(p => {
      if (state.category !== "all" && p.category !== state.category) return false;
      if (state.brands.size > 0 && !state.brands.has(p.brand)) return false;
      if (state.onlyPromo) {
        const hasPromo = Object.values(p.inventory || {}).some(i => i.promoPrice != null && i.promoPrice < i.price);
        if (!hasPromo) return false;
      }
      if (state.store !== "all") {
        const stStock = Number(p.inventory?.[state.store]?.stock) || 0;
        if (state.onlyInStock && stStock <= 0) return false;
      } else if (state.onlyInStock) {
        if (E.getProductMaxStock(p, null) <= 0) return false;
      }
      if (state.maxPrice > 0) {
        const pr = E.getProductDisplayPrice(p, preferredSlug).effective;
        if (pr > state.maxPrice) return false;
      }
      return true;
    });

    // 3. Sort
    if (state.sort === "price-asc") {
      list = list.toSorted((a, b) => E.getProductDisplayPrice(a, preferredSlug).effective - E.getProductDisplayPrice(b, preferredSlug).effective);
    } else if (state.sort === "price-desc") {
      list = list.toSorted((a, b) => E.getProductDisplayPrice(b, preferredSlug).effective - E.getProductDisplayPrice(a, preferredSlug).effective);
    } else if (state.sort === "stock-desc") {
      const fSlug = state.store !== "all" ? state.store : null;
      list = list.toSorted((a, b) => E.getProductMaxStock(b, fSlug) - E.getProductMaxStock(a, fSlug));
    } else if (!state.query) {
      list = list.toSorted((a, b) => {
        const aOut = E.getProductMaxStock(a, state.store !== "all" ? state.store : null) <= 0 ? 1 : 0;
        const bOut = E.getProductMaxStock(b, state.store !== "all" ? state.store : null) <= 0 ? 1 : 0;
        if (aOut !== bOut) return aOut - bOut;
        return (b.isPromo ? 1 : 0) - (a.isPromo ? 1 : 0);
      });
    }

    if (countEl) {
      countEl.textContent = `Mostrando ${list.length} producto${list.length === 1 ? "" : "s"} · Tasa BCV oficial: ${E.formatBs(db.bcvRate)}`;
    }

    if (!list.length) {
      grid.innerHTML = `
        <div class="empty-box">
          <h3>Ningún producto coincide con los filtros activos</h3>
          <p>Ajusta los filtros de sede, precio o categoría en el panel izquierdo para ver más opciones.</p>
          <button type="button" id="error-reset-btn" class="btn btn-primary">Restablecer filtros</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = list
      .map(p => {
        const scopeSlug = state.store !== "all" ? state.store : null;
        const maxStock = E.getProductMaxStock(p, scopeSlug);
        const isOut = maxStock <= 0;
        const pricing = E.getProductDisplayPrice(p, preferredSlug);
        const hasPromo = pricing.promoPrice != null && pricing.promoPrice < pricing.price;
        const pct = hasPromo ? Math.round((1 - pricing.promoPrice / pricing.price) * 100) : 0;
        const inCartQty = cartMap.get(p.id) || 0;

        const storeDots = db.stores
          .map(s => {
            const st = Number(p.inventory?.[s.slug]?.stock) || 0;
            return `<span class="store-dot ${st <= 0 ? "is-zero" : ""}" title="${E.esc(s.name)}: ${E.formatQty(st, p.unitType)}"><i aria-hidden="true"></i>${E.esc(s.shortCode)} ${st > 0 ? E.formatQty(st, p.unitType) : "0"}</span>`;
          })
          .join("");

        let stockBadge = `<span class="badge badge-ok">Disponible</span>`;
        if (isOut) stockBadge = `<span class="badge badge-out">Agotado</span>`;
        else if (maxStock <= 4) stockBadge = `<span class="badge badge-low">Quedan ${E.formatQty(maxStock, p.unitType)}</span>`;

        const actionHtml = isOut
          ? `<button type="button" class="btn btn-outline btn-sm btn-full" disabled>Agotado</button>`
          : inCartQty > 0
          ? `<div class="qty-stepper" data-stepper="${E.esc(p.id)}">
               <button type="button" data-qty-dec="${E.esc(p.id)}" aria-label="Quitar una unidad de ${E.esc(p.name)}">−</button>
               <span class="tabular">${E.formatQty(inCartQty, p.unitType)}</span>
               <button type="button" data-qty-inc="${E.esc(p.id)}" ${inCartQty >= maxStock ? "disabled" : ""} aria-label="Sumar una unidad de ${E.esc(p.name)}">+</button>
             </div>`
          : `<button type="button" class="btn btn-primary btn-sm btn-full" data-add-prod="${E.esc(p.id)}">+ Agregar</button>`;

        const brandLogo = (CFG.BRAND_LOGOS || {})[p.brand] || "";
        const isStudioPack = String(p.image || "").includes("/real/");

        return `
          <article class="prod-card ${isOut ? "is-out" : ""}" data-prod-id="${E.esc(p.id)}">
            <div class="prod-media">
              <img src="${E.esc(p.image)}" class="${isStudioPack ? "" : "is-cover"}" alt="${E.esc(p.brand)} ${E.esc(p.name)}" loading="lazy" />
              <div class="prod-badges">
                ${hasPromo ? `<span class="badge badge-promo">-${pct}%</span>` : `<span></span>`}
                ${stockBadge}
              </div>
            </div>
            <div class="prod-body">
              <div class="prod-brand-row">
                ${brandLogo ? `<img src="${E.esc(brandLogo)}" class="brand-mini-logo" alt="${E.esc(p.brand)}" loading="lazy" />` : ""}
                <div class="prod-brand">${E.esc(p.brand)} · ${E.esc(p.presentation)}</div>
              </div>
              <h2 class="prod-name">${E.esc(p.name)}</h2>
              <div class="prod-stores-dots" aria-label="Disponibilidad por sede">${storeDots}</div>
              <div class="prod-pricing">
                <div class="price-line tabular">
                  <span class="price-main">${E.formatUsd(pricing.effective)}</span>
                  ${hasPromo ? `<span class="price-old">${E.formatUsd(pricing.price)}</span>` : ""}
                </div>
                <div class="price-bs tabular">${E.formatBs(pricing.effective * db.bcvRate)}</div>
              </div>
              ${actionHtml}
            </div>
          </article>
        `;
      })
      .join("");
  }

  function resetAllFilters() {
    state.query = "";
    state.promo = "";
    state.category = "all";
    state.store = "all";
    state.brands.clear();
    state.onlyInStock = false;
    state.onlyPromo = false;
    state.maxPrice = 0;
    state.sort = "featured";
    const sortEl = document.getElementById("search-sort");
    if (sortEl) sortEl.value = "featured";
    syncUrl();
    renderSidebarControls();
    renderResults();
  }

  function bindSearchEvents() {
    document.getElementById("flt-instock")?.addEventListener("change", e => {
      state.onlyInStock = e.target.checked;
      renderResults();
    });
    document.getElementById("flt-promo-only")?.addEventListener("change", e => {
      state.onlyPromo = e.target.checked;
      if (!e.target.checked && state.promo === "all") state.promo = "";
      syncUrl();
      renderResults();
    });
    document.getElementById("search-sort")?.addEventListener("change", e => {
      state.sort = e.target.value;
      renderResults();
    });
    document.getElementById("clear-all-filters")?.addEventListener("click", resetAllFilters);

    document.addEventListener("change", e => {
      if (e.target.name === "fltStore") {
        state.store = e.target.value;
        syncUrl();
        renderResults();
      } else if (e.target.name === "fltCat") {
        state.category = e.target.value;
        state.promo = "";
        syncUrl();
        renderResults();
      } else if (e.target.name === "fltBrand") {
        if (e.target.checked) state.brands.add(e.target.value);
        else state.brands.delete(e.target.value);
        renderResults();
      } else if (e.target.name === "maxPrice") {
        state.maxPrice = Number(e.target.value) || 0;
        renderResults();
      }
    });

    document.addEventListener("click", e => {
      const qq = e.target.closest("[data-quick-q]");
      if (qq) {
        state.query = qq.dataset.quickQ;
        state.promo = "";
        state.category = "all";
        syncUrl();
        renderSidebarControls();
        renderResults();
        return;
      }
      const qp = e.target.closest("[data-quick-promo]");
      if (qp) {
        state.query = "";
        state.promo = qp.dataset.quickPromo;
        state.onlyPromo = state.promo === "all";
        state.category = "all";
        syncUrl();
        renderSidebarControls();
        renderResults();
        return;
      }
      if (e.target.id === "exit-promo-btn" || e.target.id === "error-reset-btn") {
        resetAllFilters();
        return;
      }
      if (e.target.id === "clear-query-btn") {
        state.query = "";
        syncUrl();
        renderSidebarControls();
        renderResults();
        return;
      }
      const remChip = e.target.closest("[data-remove-chip]");
      if (remChip) {
        const key = remChip.dataset.removeChip;
        if (key === "query") state.query = "";
        else if (key === "promo") { state.promo = ""; state.onlyPromo = false; }
        else if (key === "cat") state.category = "all";
        else if (key === "store") state.store = "all";
        else if (key === "instock") state.onlyInStock = false;
        else if (key === "onlypromo") state.onlyPromo = false;
        else if (key === "price") state.maxPrice = 0;
        else if (key.startsWith("brand:")) state.brands.delete(key.slice(6));
        syncUrl();
        renderSidebarControls();
        renderResults();
      }
    });
  }

  async function boot() {
    readUrlParams();
    if (window.matchMedia("(max-width: 820px)").matches) {
      document.querySelectorAll(".filter-sidebar .filter-group").forEach(d => d.removeAttribute("open"));
    }
    db = await UI.bootShared({
      page: "search",
      getStoreFilter: () => state.store,
      onSearchSubmit: q => {
        state.query = q;
        state.promo = "";
        syncUrl();
        renderSidebarControls();
        renderResults();
      }
    });
    renderTrendingStrip();
    renderSidebarControls();
    renderResults();
    bindSearchEvents();

    E.subscribe(async () => {
      db = await E.initDb();
      renderResults();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
