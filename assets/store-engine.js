/**
 * Hipermercados Barinas (Co-branding puro: El Placer · Fresh Market · Mega Market)
 * Core Engine:
 * - Auto-syncing official Venezuelan BCV rate (ve.dolarapi.com + live.json fallback)
 * - Predictive Spanish/Venezuelan NLP & Fuzzy Search Engine (synonyms + typo tolerance + explicit no-match error)
 * - Multi-store live inventory + atomic stock decrement + realtime BroadcastChannel sync
 * - Haversine proximity routing + WhatsApp ticket dispatch + Email accounts + Admin CSV
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "hiper_barinas_db_v4";
  const SESSION_KEY = "hiper_barinas_session_v1";
  const CART_KEY = "hiper_barinas_cart_v1";
  const LOC_KEY = "hiper_barinas_loc_v2";
  const SYNC_CHANNEL = "hiper_barinas_sync_v4";

  const CFG = global.HIPER_CONFIG || {
    STORES: [],
    BARINAS_SECTORS: [],
    DEFAULT_BCV_RATE: 947.40,
    FLYERS: [],
    TRENDING_SEARCHES: []
  };

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(url) {
    try {
      const u = new URL(url, global.location.href);
      return u.protocol === "https:" || u.protocol === "http:" ? u.href : "#";
    } catch (_) {
      return "#";
    }
  }

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let cur = [i];
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
    }
    return prev[b.length];
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());
  }

  function sanitizeDigits(v) {
    return String(v || "").replace(/\D+/g, "");
  }

  function roundQty(qty, step) {
    const s = Number(step) > 0 ? Number(step) : 1;
    const n = Math.round(Number(qty) / s) * s;
    return Math.round(n * 1000) / 1000;
  }

  function formatUsd(val) {
    const n = Number(val) || 0;
    return "$" + n.toFixed(2);
  }

  function formatBs(val) {
    const n = Number(val) || 0;
    return "Bs. " + n.toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatQty(qty, unitType) {
    const n = Number(qty) || 0;
    if (unitType === "kg") {
      return (n % 1 === 0 ? n.toFixed(0) : n.toFixed(2).replace(/0$/, "")) + " kg";
    }
    return String(Math.round(n));
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return null;
    const toRad = d => (d * Math.PI) / 180;
    const R = 6371.0;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Math.round(R * 2 * Math.asin(Math.sqrt(a)) * 100) / 100;
  }

  async function hashPassword(password, salt) {
    const data = new TextEncoder().encode(salt + "::" + password);
    if (global.crypto && global.crypto.subtle) {
      const buf = await global.crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf))
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");
    }
    let h = 2166136261;
    for (let i = 0; i < data.length; i++) {
      h ^= data[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function randomId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }

  // === REALTIME MULTI-TAB SYNC ===
  const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(SYNC_CHANNEL) : null;
  const listeners = new Set();

  function emitChange(type) {
    listeners.forEach(fn => {
      try { fn(type); } catch (_) {}
    });
    if (bc) {
      try { bc.postMessage({ type, at: Date.now() }); } catch (_) {}
    }
  }

  if (bc) {
    bc.addEventListener("message", ev => {
      dbCache = null;
      listeners.forEach(fn => {
        try { fn(ev.data?.type || "sync"); } catch (_) {}
      });
    });
  }
  global.addEventListener("storage", ev => {
    if (ev.key === STORAGE_KEY || ev.key === SESSION_KEY || ev.key === CART_KEY || ev.key === LOC_KEY) {
      dbCache = null;
      listeners.forEach(fn => {
        try { fn("storage"); } catch (_) {}
      });
    }
  });

  let dbCache = null;
  let seedCatalogCache = null;
  let liveFeedCache = null;
  let bcvSyncStarted = false;

  function clone(obj) {
    return structuredClone(obj);
  }

  async function fetchSeedCatalog() {
    if (seedCatalogCache) return seedCatalogCache;
    const res = await fetch("./assets/data/catalog.json?v=20261221b");
    if (!res.ok) throw new Error("No se pudo cargar el catálogo base.");
    seedCatalogCache = await res.json();
    return seedCatalogCache;
  }

  async function fetchLiveFeed() {
    if (liveFeedCache) return liveFeedCache;
    try {
      const res = await fetch("./assets/data/live.json?v=" + Math.floor(Date.now() / 1800000));
      if (res.ok) {
        liveFeedCache = await res.json();
        return liveFeedCache;
      }
    } catch (_) {}
    return null;
  }

  function buildInitialDb(catalog) {
    return {
      version: 3,
      bcvRate: Number(CFG.DEFAULT_BCV_RATE) || 947.40,
      bcvUpdatedAt: null,
      bcvSource: "BCV Oficial",
      bcvManualLock: false,
      orderSeq: 1001,
      stores: clone(CFG.STORES || []),
      categories: clone(catalog.categories || []),
      products: clone(catalog.products || []),
      users: [],
      orders: [],
      stockMovements: [],
      activations: []
    };
  }

  function saveDb(db) {
    dbCache = db;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  async function syncLiveBcv(db) {
    if (bcvSyncStarted || db.bcvManualLock) return;
    bcvSyncStarted = true;
    // 1. Try direct live official BCV endpoint (ve.dolarapi.com with CORS: *)
    try {
      const apiUrl = CFG.BCV_API_URL || "https://ve.dolarapi.com/v1/dolares/oficial";
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(6500) });
      if (res.ok) {
        const d = await res.json();
        const rate = Math.round(Number(d.promedio || 0) * 100) / 100;
        if (Number.isFinite(rate) && rate > 10) {
          db.bcvRate = rate;
          db.bcvUpdatedAt = d.fechaActualizacion || new Date().toISOString();
          db.bcvSource = "BCV Oficial (en vivo)";
          saveDb(db);
          emitChange("bcv");
          return;
        }
      }
    } catch (_) {}

    // 2. Fallback to GitHub Action synced assets/data/live.json
    const live = await fetchLiveFeed();
    if (live?.bcv?.rate && Number(live.bcv.rate) > 10) {
      db.bcvRate = Math.round(Number(live.bcv.rate) * 100) / 100;
      db.bcvUpdatedAt = live.bcv.updatedAt || null;
      db.bcvSource = live.bcv.source || "BCV Oficial";
      saveDb(db);
      emitChange("bcv");
    }
  }

  async function initDb() {
    if (dbCache) {
      syncLiveBcv(dbCache);
      return dbCache;
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.stores) && parsed.stores.length === 3) {
          dbCache = parsed;
          syncLiveBcv(dbCache);
          return dbCache;
        }
      } catch (_) {}
    }
    const catalog = await fetchSeedCatalog();
    const fresh = buildInitialDb(catalog);
    saveDb(fresh);
    syncLiveBcv(fresh);
    return fresh;
  }

  async function resetPilotDb() {
    const catalog = await fetchSeedCatalog();
    const fresh = buildInitialDb(catalog);
    saveDb(fresh);
    localStorage.removeItem(CART_KEY);
    bcvSyncStarted = false;
    await syncLiveBcv(fresh);
    emitChange("reset");
    return fresh;
  }

  // === PREDICTIVE SPANISH/VENEZUELAN GROCERY SEARCH ENGINE ===
  const STOP_WORDS = new Set(["de", "del", "la", "el", "los", "las", "un", "una", "unos", "unas", "para", "por", "con", "sin", "en", "y", "o", "a", "al", "que", "mi", "tu", "su"]);

  const INTENT_RULES = [
    {
      label: "Mascotas · Alimento para perros",
      category: "mascotas",
      terms: ["perro", "perros", "perrarina", "cachorro", "cachorros", "mascota", "mascotas", "canino", "dogourmet", "dogurmet", "dog", "alimento perro", "comida perro", "pienso", "croquetas", "comida para perro"]
    },
    {
      label: "Víveres · Pastas, Harinas y Despensa",
      category: "viveres",
      terms: ["pasta", "pastas", "espagueti", "spaghetti", "macarrones", "tornillos", "vermicelli", "fideos", "primor", "harina", "arepa", "arepas", "pan", "arroz", "mary", "cafe", "cafecito", "fama", "mayonesa", "mavesa", "salsa", "viveres", "despensa", "mercado", "bebida", "energizante", "rockstar", "refresco", "lata"]
    },
    {
      label: "Lácteos, Quesos y Helados",
      category: "lacteos",
      terms: ["helado", "helados", "efe", "napolitano", "postre", "postres", "queso", "quesos", "llanero", "rikesa", "fundido", "leche", "lacteos", "lacteo", "frios", "desayuno", "crema"]
    },
    {
      label: "Carnicería y Charcutería",
      category: "carniceria",
      terms: ["carne", "carnes", "res", "bistec", "solomo", "chocozuela", "molida", "pollo", "pechuga", "jamon", "embutido", "embutidos", "charcuteria", "carniceria", "proteina", "parrilla", "asado"]
    },
    {
      label: "Frutas y Verduras Frescas",
      category: "frutas",
      terms: ["fruta", "frutas", "verdura", "verduras", "vegetales", "hortalizas", "tomate", "tomates", "platano", "platanos", "tajadas", "fruteria", "ensalada", "fresco", "campo"]
    },
    {
      label: "Cuidado Bucal · Oral-B",
      category: "bucal",
      terms: ["diente", "dientes", "dental", "cepillo", "cepillos", "pasta dental", "crema dental", "colgate", "oral", "oralb", "hilo dental", "boca", "bucal", "enjuague", "blanqueamiento", "white"]
    },
    {
      label: "Cuidado Femenino · Always",
      category: "femenino",
      terms: ["toalla", "toallas", "sanitaria", "sanitarias", "nocturna", "nocturnas", "protector", "protectores", "diarios", "always", "seda", "femenino", "intimo", "intima", "higiene", "periodo", "menstruacion"]
    },
    {
      label: "Cuidado del Cabello · Pantene y Herbal Essences",
      category: "cabello",
      terms: ["shampoo", "champu", "shampu", "champo", "cabello", "pelo", "acondicionador", "pantene", "herbal", "essences", "lavanda", "keratina", "restauracion", "crema peinar", "bano", "ducha"]
    }
  ];

  function stemEs(word) {
    if (word.length <= 4) return word;
    if (word.endsWith("es") && word.length > 5) return word.slice(0, -2);
    if (word.endsWith("s") && word.length > 4) return word.slice(0, -1);
    return word;
  }

  function tokenMatchesWord(tok, word) {
    if (!tok || !word) return 0;
    if (word === tok) return 10;
    const st = stemEs(tok);
    const sw = stemEs(word);
    if (st.length >= 3 && sw === st) return 9;
    // Prefix match: require >= 4 chars OR >= 55% of target word length (prevents 'pro' matching 'protectores')
    if (word.startsWith(tok) && (tok.length >= 4 || (tok.length >= 3 && tok.length / word.length >= 0.55))) {
      return 7;
    }
    if (st.length >= 4 && sw.startsWith(st)) return 6;
    if (word.includes(tok) && tok.length >= 5) return 5;
    if (tok.length >= 4 && word.length >= 4) {
      const dist = levenshtein(tok, word);
      const maxDist = tok.length >= 7 ? 2 : 1;
      if (dist <= maxDist) return 5 - dist;
    }
    return 0;
  }

  function predictSearch(db, rawQuery) {
    const cleaned = normalizeText(rawQuery);
    if (!cleaned) {
      return {
        emptyQuery: true,
        matched: true,
        predictedIntent: null,
        predictedCategory: null,
        correctedTerm: null,
        products: db.products,
        suggestions: CFG.TRENDING_SEARCHES || []
      };
    }

    // Special promo keyword
    if (["oferta", "ofertas", "descuento", "descuentos", "promo", "promocion", "promociones"].some(k => cleaned.includes(k))) {
      const promoProds = db.products.filter(p => Object.values(p.inventory || {}).some(i => i.promoPrice != null && i.promoPrice < i.price));
      return {
        emptyQuery: false,
        matched: true,
        predictedIntent: "Ofertas activas hasta 20% OFF",
        predictedCategory: "ofertas",
        correctedTerm: null,
        products: promoProds,
        suggestions: []
      };
    }

    const tokens = cleaned
      .split(" ")
      .filter(t => t.length >= 2 && !STOP_WORDS.has(t));

    if (!tokens.length) {
      return {
        emptyQuery: false,
        matched: false,
        predictedIntent: null,
        predictedCategory: null,
        products: [],
        errorMessage: `No pudimos interpretar «${rawQuery.trim()}». Escribe el nombre de un producto, marca o pasillo (ej. Pasta Primor, comida para perro, Oral-B).`
      };
    }

    // 1. Detect natural-language intent / category prediction
    let bestIntent = null;
    let bestIntentScore = 0;
    let bestIntentHits = 0;
    let matchedTerm = null;

    INTENT_RULES.forEach(rule => {
      let score = 0;
      let hits = 0;
      let hitTerm = null;
      // Full phrase bonus
      rule.terms.forEach(t => {
        if (cleaned.includes(t) && t.includes(" ")) {
          score += 14;
          hits += 2;
          hitTerm = t;
        }
      });
      tokens.forEach(tok => {
        if (/^\d+$/.test(tok)) return;
        let tokBest = 0;
        let tokTerm = null;
        rule.terms.forEach(t => {
          t.split(" ").forEach(tw => {
            const s = tokenMatchesWord(tok, tw);
            if (s > tokBest) {
              tokBest = s;
              tokTerm = t;
            }
          });
        });
        if (tokBest >= 4) {
          score += tokBest;
          hits++;
          if (!hitTerm) hitTerm = tokTerm;
        }
      });
      if (score > bestIntentScore) {
        bestIntentScore = score;
        bestIntentHits = hits;
        bestIntent = rule;
        matchedTerm = hitTerm;
      }
    });

    // 2. Score every product directly (name + brand + sku + presentation + category)
    const alphaTokens = tokens.filter(t => /[a-z]/.test(t));
    const scored = [];
    db.products.forEach(p => {
      const hayWords = normalizeText(`${p.brand} ${p.name} ${p.sku} ${p.presentation} ${p.category}`).split(" ");
      let directScore = 0;
      let matchedTokens = 0;
      let strongAlphaHit = false;

      tokens.forEach(tok => {
        let tBest = 0;
        hayWords.forEach(hw => {
          const s = tokenMatchesWord(tok, hw);
          if (s > tBest) tBest = s;
        });
        if (tBest >= 4) {
          matchedTokens++;
          directScore += tBest;
          if (/[a-z]/.test(tok) && tBest >= 6) strongAlphaHit = true;
        }
      });

      let intentBonus = 0;
      if (bestIntent && bestIntentScore >= 6 && bestIntentHits > 0 && p.category === bestIntent.category) {
        intentBonus = Math.min(bestIntentScore, 12);
      }

      const total = directScore + intentBonus;
      const directQualifies =
        directScore >= 4 &&
        matchedTokens > 0 &&
        (alphaTokens.length <= 1 || strongAlphaHit || matchedTokens >= Math.ceil(alphaTokens.length / 2));

      if (directQualifies || intentBonus >= 6) {
        scored.push({ product: p, score: total, directScore });
      }
    });

    scored.sort((a, b) => b.score - a.score || b.directScore - a.directScore);

    if (!scored.length) {
      return {
        emptyQuery: false,
        matched: false,
        predictedIntent: null,
        predictedCategory: null,
        products: [],
        errorMessage: `No encontramos ningún producto, marca ni categoría relacionada con «${rawQuery.trim()}» en nuestros 3 hipermercados de Barinas.`
      };
    }

    const usedIntentOnly = scored.every(x => x.directScore < 4);
    const predictedLabel = bestIntent && bestIntentScore >= 6 ? bestIntent.label : null;
    const correctedTerm =
      matchedTerm && normalizeText(matchedTerm) !== cleaned && usedIntentOnly
        ? matchedTerm
        : null;

    return {
      emptyQuery: false,
      matched: true,
      predictedIntent: predictedLabel,
      predictedCategory: bestIntent && bestIntentScore >= 6 ? bestIntent.category : null,
      correctedTerm,
      products: scored.map(x => x.product),
      suggestions: scored.slice(0, 5).map(x => x.product)
    };
  }

  function getFlyerByKey(promoKey) {
    return (CFG.FLYERS || []).find(f => f.key === promoKey) || null;
  }

  function getFlyerProducts(db, promoKey) {
    if (promoKey === "all") {
      return db.products.filter(p => Object.values(p.inventory || {}).some(i => i.promoPrice != null && i.promoPrice < i.price));
    }
    const flyer = getFlyerByKey(promoKey);
    if (!flyer) return [];
    const idSet = new Set(flyer.productIds || []);
    return db.products.filter(p => idSet.has(p.id));
  }

  // === LOCATION STATE ===
  function getDefaultLocation() {
    const first = (CFG.BARINAS_SECTORS || [])[0] || {
      id: "alto-barinas-norte",
      name: "Alto Barinas Norte",
      lat: 8.6185,
      lng: -70.2528
    };
    return {
      sectorId: first.id,
      sectorName: first.name,
      lat: first.lat,
      lng: first.lng,
      source: "sector",
      fulfillmentMode: "delivery",
      pickupStoreSlug: "el-placer",
      forcedStoreSlug: null
    };
  }

  function getLocation() {
    try {
      const raw = localStorage.getItem(LOC_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) return Object.assign(getDefaultLocation(), p);
      }
    } catch (_) {}
    return getDefaultLocation();
  }

  function setLocation(patch) {
    const next = Object.assign(getLocation(), patch);
    if (next.fulfillmentMode === "pickup") {
      next.forcedStoreSlug = next.pickupStoreSlug || "el-placer";
    } else if (patch.fulfillmentMode === "delivery") {
      next.forcedStoreSlug = null;
    }
    localStorage.setItem(LOC_KEY, JSON.stringify(next));
    emitChange("location");
    return next;
  }

  function getStoresWithDistance(db, loc) {
    const location = loc || getLocation();
    return db.stores
      .map(s => {
        const d = haversineKm(location.lat, location.lng, s.lat, s.lng);
        const inStockProducts = db.products.filter(p => (p.inventory?.[s.slug]?.stock || 0) > 0).length;
        return Object.assign({}, s, {
          distanceKm: d,
          inStockProducts
        });
      })
      .toSorted((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }

  // === CART STATE ===
  function getCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(x => x && x.productId && Number(x.qty) > 0) : [];
    } catch (_) {
      return [];
    }
  }

  function saveCart(items) {
    const clean = items.filter(x => x && x.productId && Number(x.qty) > 0);
    localStorage.setItem(CART_KEY, JSON.stringify(clean));
    emitChange("cart");
    return clean;
  }

  function getProductMaxStock(product, storeSlug) {
    if (!product || !product.inventory) return 0;
    if (storeSlug && product.inventory[storeSlug]) {
      return Math.max(0, Number(product.inventory[storeSlug].stock) || 0);
    }
    return Math.max(0, ...Object.values(product.inventory).map(inv => Number(inv.stock) || 0));
  }

  function getEffectivePrice(inv) {
    if (!inv) return 0;
    return inv.promoPrice != null && Number(inv.promoPrice) > 0 ? Number(inv.promoPrice) : Number(inv.price) || 0;
  }

  function getProductDisplayPrice(product, preferredStoreSlug) {
    const invMap = product.inventory || {};
    const orderedSlugs = preferredStoreSlug
      ? [preferredStoreSlug, ...Object.keys(invMap).filter(k => k !== preferredStoreSlug)]
      : Object.keys(invMap);
    for (const sl of orderedSlugs) {
      if (invMap[sl] && Number(invMap[sl].stock) > 0) {
        return {
          price: Number(invMap[sl].price) || 0,
          promoPrice: invMap[sl].promoPrice != null ? Number(invMap[sl].promoPrice) : null,
          effective: getEffectivePrice(invMap[sl]),
          storeSlug: sl
        };
      }
    }
    const first = invMap[orderedSlugs[0]] || { price: 0, promoPrice: null };
    return {
      price: Number(first.price) || 0,
      promoPrice: first.promoPrice != null ? Number(first.promoPrice) : null,
      effective: getEffectivePrice(first),
      storeSlug: orderedSlugs[0] || "el-placer"
    };
  }

  function setCartItemQty(db, productId, desiredQty, filterStoreSlug) {
    const product = db.products.find(p => p.id === productId);
    if (!product) return { ok: false, error: "Producto no encontrado." };
    const maxAvail = getProductMaxStock(product, filterStoreSlug || null);
    if (desiredQty <= 0) {
      const next = getCart().filter(x => x.productId !== productId);
      saveCart(next);
      return { ok: true, qty: 0 };
    }
    if (maxAvail <= 0) {
      return { ok: false, error: "Este producto está agotado en este momento." };
    }
    const cleanQty = Math.min(roundQty(desiredQty, product.minStep), maxAvail, 200);
    const cart = getCart();
    const idx = cart.findIndex(x => x.productId === productId);
    if (idx >= 0) cart[idx].qty = cleanQty;
    else cart.push({ productId, qty: cleanQty });
    saveCart(cart);
    return { ok: true, qty: cleanQty, capped: desiredQty > maxAvail, maxAvail };
  }

  // === PROXIMITY & STOCK ROUTING ENGINE ===
  function evaluateCartRouting(db, cartItems, loc) {
    const location = loc || getLocation();
    const stores = getStoresWithDistance(db, location);
    const items = (cartItems || [])
      .map(ci => {
        const product = db.products.find(p => p.id === ci.productId);
        return product ? { product, qty: roundQty(ci.qty, product.minStep) } : null;
      })
      .filter(Boolean);

    if (!items.length) {
      return {
        empty: true,
        mode: "empty",
        stores,
        nearestStore: stores[0] || null,
        assignedStore: stores[0] || null,
        evaluations: []
      };
    }

    const evaluations = stores.map(store => {
      const covered = [];
      const missing = [];
      let subtotalUsd = 0;

      items.forEach(({ product, qty }) => {
        const inv = product.inventory?.[store.slug];
        const avail = Math.max(0, Number(inv?.stock) || 0);
        const unitPrice = getEffectivePrice(inv);
        if (avail >= qty) {
          const lineTotal = Math.round(unitPrice * qty * 100) / 100;
          subtotalUsd = Math.round((subtotalUsd + lineTotal) * 100) / 100;
          covered.push({ product, qty, avail, unitPrice, lineTotal });
        } else {
          missing.push({ product, qty, avail, unitPrice });
        }
      });

      const withinRadius =
        location.fulfillmentMode === "pickup" ||
        store.distanceKm == null ||
        store.distanceKm <= (store.maxDeliveryKm || 15);

      return {
        store,
        withinRadius,
        fullMatch: missing.length === 0 && withinRadius,
        covered,
        missing,
        coverageRatio: covered.length / items.length,
        subtotalUsd,
        totalBs: Math.round(subtotalUsd * db.bcvRate * 100) / 100
      };
    });

    const forcedSlug = location.fulfillmentMode === "pickup" ? location.pickupStoreSlug : location.forcedStoreSlug;
    const forced = forcedSlug ? evaluations.find(e => e.store.slug === forcedSlug) : null;

    if (forced && forced.fullMatch) {
      return {
        empty: false,
        mode: "full",
        reason: "customer_selected_store",
        assigned: forced,
        assignedStore: forced.store,
        nearestStore: stores[0],
        evaluations
      };
    }

    const bestFull = evaluations.find(e => e.fullMatch);
    if (bestFull) {
      const nearestWasSkipped = stores[0] && bestFull.store.slug !== stores[0].slug;
      return {
        empty: false,
        mode: "full",
        reason: nearestWasSkipped ? "next_nearest_full_stock" : "nearest_full_stock",
        skippedNearest: nearestWasSkipped ? evaluations[0] : null,
        assigned: bestFull,
        assignedStore: bestFull.store,
        nearestStore: stores[0],
        evaluations
      };
    }

    const rankedPartial = evaluations.toSorted((a, b) => {
      if (b.covered.length !== a.covered.length) return b.covered.length - a.covered.length;
      return (a.store.distanceKm ?? 999) - (b.store.distanceKm ?? 999);
    });

    return {
      empty: false,
      mode: "partial",
      reason: "partial_stock",
      recommendedPartial: rankedPartial[0] || null,
      assigned: null,
      assignedStore: null,
      nearestStore: stores[0],
      evaluations
    };
  }

  function buildWhatsAppTicket(order, store) {
    const modeLabel = order.fulfillmentMode === "pickup" ? "Retiro en tienda" : "Delivery";
    const lines = [
      `Hola *${store.name}*, acabo de registrar mi pedido *#${order.orderNumber}* desde la web:`,
      `• *Cliente:* ${order.customerName} (${order.customerEmail})`,
      `• *Teléfono:* ${order.customerPhone}`,
      `• *Modalidad:* ${modeLabel}`,
      order.fulfillmentMode === "delivery"
        ? `• *Sector / Dirección:* ${order.deliverySector} — ${order.deliveryAddress}`
        : `• *Sede de retiro:* ${store.address}`,
      order.fulfillmentMode === "delivery" && Number.isFinite(order.deliveryLat) && Number.isFinite(order.deliveryLng)
        ? `• *Mapa GPS:* https://maps.google.com/?q=${order.deliveryLat.toFixed(6)},${order.deliveryLng.toFixed(6)}`
        : null,
      order.fulfillmentMode === "delivery" && order.distanceKm != null
        ? `• *Distancia calculada:* ${order.distanceKm.toFixed(2)} km`
        : null,
      `• *Productos:*`,
      ...order.items.map(
        it =>
          `  - ${formatQty(it.qty, it.unitType)} × ${it.brand ? it.brand + " " : ""}${it.name} (${formatUsd(it.unitPrice)} c/u = ${formatUsd(it.lineTotal)})`
      ),
      `• *Total estimado:* ${formatUsd(order.subtotalUsd)} USD (Tasa BCV ${formatBs(order.bcvRate)}: ${formatBs(order.totalBs)})`,
      `• *Método de pago:* ${order.paymentMethod}`,
      order.notes ? `• *Notas:* ${order.notes}` : null
    ].filter(Boolean);

    const text = lines.join("\n");
    const digits = sanitizeDigits(store.whatsappE164);
    const hasValidWa = digits.length >= 10 && !/^5800000/.test(digits);
    const waUrl = hasValidWa ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;

    return { text, waUrl, hasValidWa };
  }

  async function placeOrder(payload) {
    const db = await initDb();
    const cart = getCart();
    if (!cart.length) return { ok: false, error: "Tu carrito está vacío." };

    const customerName = String(payload.customerName || "").trim();
    const customerEmail = String(payload.customerEmail || "").trim().toLowerCase();
    const customerPhone = String(payload.customerPhone || "").trim();
    const deliveryAddress = String(payload.deliveryAddress || "").trim();
    const paymentMethod = String(payload.paymentMethod || "Pago Móvil (BCV)").trim();
    const notes = String(payload.notes || "").trim();
    const loc = getLocation();

    if (customerName.length < 2) return { ok: false, field: "customerName", error: "Ingresa tu nombre y apellido." };
    if (!isValidEmail(customerEmail)) return { ok: false, field: "customerEmail", error: "Ingresa un correo electrónico válido (ej. nombre@correo.com)." };
    if (sanitizeDigits(customerPhone).length < 10) return { ok: false, field: "customerPhone", error: "Ingresa un teléfono de contacto válido (ej. 0414-1234567)." };
    if (loc.fulfillmentMode === "delivery" && deliveryAddress.length < 5) {
      return { ok: false, field: "deliveryAddress", error: "Indica tu dirección o punto de referencia en " + loc.sectorName + "." };
    }

    const routing = evaluateCartRouting(db, cart, loc);
    if (routing.mode !== "full" || !routing.assigned) {
      return {
        ok: false,
        code: "PARTIAL_OR_OUT_OF_STOCK",
        error: "Ninguna sede individual tiene stock completo para todo el carrito. Ajusta los faltantes antes de confirmar.",
        routing
      };
    }

    const chosenStore = db.stores.find(s => s.slug === routing.assigned.store.slug);
    const storeSlug = chosenStore.slug;

    const orderItems = [];
    let subtotalUsd = 0;
    for (const ci of cart) {
      const product = db.products.find(p => p.id === ci.productId);
      if (!product) return { ok: false, error: "Uno de los productos ya no existe." };
      const qty = roundQty(ci.qty, product.minStep);
      if (!Number.isFinite(qty) || qty <= 0 || qty > 200) {
        return { ok: false, error: "Cantidad inválida detectada en el carrito." };
      }
      const inv = product.inventory?.[storeSlug];
      const avail = Math.max(0, Number(inv?.stock) || 0);
      if (avail < qty) {
        return {
          ok: false,
          code: "STOCK_CHANGED",
          error: `Stock insuficiente en ${chosenStore.name} para "${product.name}" (disponible: ${avail}).`
        };
      }
      const unitPrice = getEffectivePrice(inv);
      const lineTotal = Math.round(unitPrice * qty * 100) / 100;
      subtotalUsd = Math.round((subtotalUsd + lineTotal) * 100) / 100;
      orderItems.push({
        productId: product.id,
        sku: product.sku,
        name: product.name,
        brand: product.brand,
        unitType: product.unitType,
        qty,
        unitPrice,
        lineTotal
      });
    }

    const seq = db.orderSeq || 1001;
    db.orderSeq = seq + 1;
    const orderNumber = `HB-${new Date().getFullYear()}-${String(seq).padStart(5, "0")}`;
    const orderId = randomId("ord");
    const totalBs = Math.round(subtotalUsd * db.bcvRate * 100) / 100;

    for (const item of orderItems) {
      const product = db.products.find(p => p.id === item.productId);
      const prev = Number(product.inventory[storeSlug].stock) || 0;
      product.inventory[storeSlug].stock = Math.max(0, roundQty(prev - item.qty, product.minStep));
      db.stockMovements.unshift({
        id: randomId("mov"),
        storeSlug,
        productId: item.productId,
        productName: item.name,
        orderId,
        orderNumber,
        deltaQty: -item.qty,
        reason: "order_created",
        createdAt: new Date().toISOString()
      });
    }

    const session = getSession();
    const order = {
      id: orderId,
      orderNumber,
      userId: session ? session.userId : null,
      customerName,
      customerEmail,
      customerPhone,
      assignedStoreSlug: storeSlug,
      assignedStoreName: chosenStore.name,
      fulfillmentMode: loc.fulfillmentMode,
      routingReason: routing.reason,
      distanceKm: routing.assigned.store.distanceKm,
      deliverySector: loc.sectorName,
      deliveryAddress: loc.fulfillmentMode === "delivery" ? deliveryAddress : chosenStore.address,
      deliveryLat: loc.lat,
      deliveryLng: loc.lng,
      paymentMethod,
      notes,
      subtotalUsd,
      bcvRate: db.bcvRate,
      totalBs,
      status: "pending_whatsapp",
      items: orderItems,
      createdAt: new Date().toISOString()
    };

    db.orders.unshift(order);
    saveDb(db);
    saveCart([]);
    emitChange("order_created");

    const ticket = buildWhatsAppTicket(order, chosenStore);
    return { ok: true, order, store: chosenStore, ticket };
  }

  async function cancelOrderAndRestore(orderId) {
    const db = await initDb();
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return { ok: false, error: "Pedido no encontrado." };
    if (order.status === "cancelled" || order.status === "delivered") {
      return { ok: false, error: "Este pedido ya fue cerrado o cancelado." };
    }
    const storeSlug = order.assignedStoreSlug;
    for (const item of order.items) {
      const product = db.products.find(p => p.id === item.productId);
      if (product && product.inventory?.[storeSlug]) {
        const cur = Number(product.inventory[storeSlug].stock) || 0;
        product.inventory[storeSlug].stock = roundQty(cur + item.qty, product.minStep);
        db.stockMovements.unshift({
          id: randomId("mov"),
          storeSlug,
          productId: item.productId,
          productName: item.name,
          orderId: order.id,
          orderNumber: order.orderNumber,
          deltaQty: +item.qty,
          reason: "order_cancelled",
          createdAt: new Date().toISOString()
        });
      }
    }
    order.status = "cancelled";
    saveDb(db);
    emitChange("order_cancelled");
    return { ok: true, order };
  }

  async function markOrderStatus(orderId, status) {
    const allowed = ["pending_whatsapp", "confirmed", "preparing", "dispatched", "delivered"];
    if (!allowed.includes(status)) return { ok: false, error: "Estado inválido." };
    const db = await initDb();
    const order = db.orders.find(o => o.id === orderId);
    if (!order) return { ok: false, error: "Pedido no encontrado." };
    order.status = status;
    saveDb(db);
    emitChange("order_updated");
    return { ok: true, order };
  }

  // === EMAIL ACCOUNTS ===
  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function getCurrentUser(db) {
    const sess = getSession();
    if (!sess || !db) return null;
    return db.users.find(u => u.id === sess.userId) || null;
  }

  async function signUpWithEmail({ email, password, fullName, phone }) {
    const db = await initDb();
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanName = String(fullName || "").trim();
    const cleanPhone = String(phone || "").trim();
    if (cleanName.length < 2) return { ok: false, field: "fullName", error: "Escribe tu nombre completo." };
    if (!isValidEmail(cleanEmail)) return { ok: false, field: "email", error: "Ingresa un correo válido (ej. maria@gmail.com)." };
    if (String(password || "").length < 6) return { ok: false, field: "password", error: "La contraseña debe tener al menos 6 caracteres." };
    if (db.users.some(u => u.email === cleanEmail)) {
      return { ok: false, field: "email", error: "Ya existe una cuenta registrada con ese correo. Inicia sesión." };
    }
    const salt = randomId("salt");
    const passHash = await hashPassword(password, salt);
    const user = {
      id: randomId("usr"),
      email: cleanEmail,
      fullName: cleanName,
      phone: cleanPhone,
      role: "customer",
      salt,
      passHash,
      addresses: [],
      createdAt: new Date().toISOString()
    };
    db.users.push(user);
    saveDb(db);
    localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: user.id, email: user.email }));
    emitChange("auth");
    return { ok: true, user };
  }

  async function signInWithEmail({ email, password }) {
    const db = await initDb();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) return { ok: false, field: "email", error: "Ingresa un correo válido." };
    const user = db.users.find(u => u.email === cleanEmail);
    if (!user) return { ok: false, field: "email", error: "No encontramos una cuenta con ese correo." };
    const candidate = await hashPassword(password || "", user.salt);
    if (candidate !== user.passHash) return { ok: false, field: "password", error: "Contraseña incorrecta." };
    localStorage.setItem(SESSION_KEY, JSON.stringify({ userId: user.id, email: user.email }));
    emitChange("auth");
    return { ok: true, user };
  }

  function signOut() {
    localStorage.removeItem(SESSION_KEY);
    emitChange("auth");
  }

  async function saveUserAddress({ label, sectorId, sectorName, addressText, lat, lng }) {
    const db = await initDb();
    const user = getCurrentUser(db);
    if (!user) return { ok: false, error: "Inicia sesión para guardar direcciones." };
    if (!addressText || addressText.trim().length < 4) return { ok: false, error: "Escribe la dirección o referencia." };
    const addr = {
      id: randomId("adr"),
      label: String(label || "Casa").trim().slice(0, 32),
      sectorId: sectorId || "custom",
      sectorName: sectorName || "Barinas",
      addressText: addressText.trim().slice(0, 180),
      lat: Number(lat),
      lng: Number(lng)
    };
    user.addresses = user.addresses || [];
    user.addresses.unshift(addr);
    saveDb(db);
    emitChange("auth");
    return { ok: true, address: addr };
  }

  async function deleteUserAddress(addressId) {
    const db = await initDb();
    const user = getCurrentUser(db);
    if (!user) return { ok: false };
    user.addresses = (user.addresses || []).filter(a => a.id !== addressId);
    saveDb(db);
    emitChange("auth");
    return { ok: true };
  }

  // === ADMIN / INVENTORY / CSV / SETTINGS / ACTIVATIONS ===
  async function updateInventoryItem(productId, storeSlug, patch) {
    const db = await initDb();
    const product = db.products.find(p => p.id === productId);
    if (!product || !product.inventory?.[storeSlug]) return { ok: false, error: "Producto o sede no encontrado." };
    const inv = product.inventory[storeSlug];
    if (patch.stock != null) {
      const nextStock = Math.max(0, roundQty(Number(patch.stock), product.minStep));
      const delta = roundQty(nextStock - (Number(inv.stock) || 0), product.minStep);
      inv.stock = nextStock;
      if (delta !== 0) {
        db.stockMovements.unshift({
          id: randomId("mov"),
          storeSlug,
          productId,
          productName: product.name,
          deltaQty: delta,
          reason: "manual_adjust",
          createdAt: new Date().toISOString()
        });
      }
    }
    if (patch.price != null && Number.isFinite(Number(patch.price)) && Number(patch.price) >= 0) {
      inv.price = Math.round(Number(patch.price) * 100) / 100;
    }
    if (patch.promoPrice !== undefined) {
      const pp = patch.promoPrice === "" || patch.promoPrice === null ? null : Number(patch.promoPrice);
      inv.promoPrice = pp != null && Number.isFinite(pp) && pp > 0 ? Math.round(pp * 100) / 100 : null;
    }
    saveDb(db);
    emitChange("inventory");
    return { ok: true, product };
  }

  async function bulkImportCsv(csvText) {
    const db = await initDb();
    const lines = String(csvText || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 2) return { ok: false, error: "El CSV debe incluir encabezado y al menos una fila." };
    const header = lines[0].toLowerCase().split(",").map(h => h.trim());
    const idxSku = header.indexOf("sku");
    const idxStore = header.indexOf("store_slug");
    const idxStock = header.indexOf("stock_qty");
    const idxPrice = header.indexOf("price_usd");
    const idxPromo = header.indexOf("promo_price_usd");
    if (idxSku < 0 || idxStore < 0 || idxStock < 0) {
      return { ok: false, error: "Columnas requeridas: sku, store_slug, stock_qty." };
    }
    let updated = 0;
    let skipped = 0;
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map(c => c.trim());
      const sku = cols[idxSku];
      const storeSlug = cols[idxStore];
      const stockVal = Number(cols[idxStock]);
      const product = db.products.find(p => p.sku.toLowerCase() === String(sku || "").toLowerCase());
      if (!product || !product.inventory?.[storeSlug] || !Number.isFinite(stockVal) || stockVal < 0) {
        skipped++;
        continue;
      }
      product.inventory[storeSlug].stock = roundQty(stockVal, product.minStep);
      if (idxPrice >= 0 && cols[idxPrice] !== "" && Number.isFinite(Number(cols[idxPrice]))) {
        product.inventory[storeSlug].price = Math.round(Number(cols[idxPrice]) * 100) / 100;
      }
      if (idxPromo >= 0) {
        const pv = cols[idxPromo];
        product.inventory[storeSlug].promoPrice = pv && Number.isFinite(Number(pv)) && Number(pv) > 0
          ? Math.round(Number(pv) * 100) / 100
          : null;
      }
      updated++;
    }
    saveDb(db);
    emitChange("inventory");
    return { ok: true, updated, skipped };
  }

  function exportInventoryCsv(db, storeSlugFilter) {
    const rows = ["sku,product_name,store_slug,price_usd,promo_price_usd,stock_qty"];
    db.products.forEach(p => {
      const slugs = storeSlugFilter && storeSlugFilter !== "all" ? [storeSlugFilter] : Object.keys(p.inventory);
      slugs.forEach(sl => {
        const inv = p.inventory[sl];
        if (!inv) return;
        const safeName = `"${String(p.name).replace(/"/g, '""')}"`;
        rows.push([p.sku, safeName, sl, inv.price.toFixed(2), inv.promoPrice != null ? inv.promoPrice.toFixed(2) : "", inv.stock].join(","));
      });
    });
    return rows.join("\n");
  }

  async function updateStoreSettings(storeSlug, patch) {
    const db = await initDb();
    const store = db.stores.find(s => s.slug === storeSlug);
    if (!store) return { ok: false, error: "Sede no encontrada." };
    if (patch.whatsappE164 !== undefined) store.whatsappE164 = sanitizeDigits(patch.whatsappE164);
    if (patch.activationEmail !== undefined) store.activationEmail = String(patch.activationEmail || "").trim().slice(0, 120);
    if (patch.hours !== undefined) store.hours = String(patch.hours).trim().slice(0, 80);
    if (patch.lat != null && Number.isFinite(Number(patch.lat))) store.lat = Number(patch.lat);
    if (patch.lng != null && Number.isFinite(Number(patch.lng))) store.lng = Number(patch.lng);
    saveDb(db);
    emitChange("settings");
    return { ok: true, store };
  }

  async function updateBcvRate(rate, manualLock) {
    const n = Number(rate);
    if (!Number.isFinite(n) || n <= 0) return { ok: false, error: "Tasa BCV inválida." };
    const db = await initDb();
    db.bcvRate = Math.round(n * 100) / 100;
    db.bcvUpdatedAt = new Date().toISOString();
    db.bcvManualLock = Boolean(manualLock);
    db.bcvSource = manualLock ? "Tasa manual (Admin)" : "BCV Oficial";
    saveDb(db);
    emitChange("settings");
    return { ok: true, bcvRate: db.bcvRate };
  }

  async function forceRefreshBcv() {
    const db = await initDb();
    db.bcvManualLock = false;
    bcvSyncStarted = false;
    await syncLiveBcv(db);
    return { ok: true, bcvRate: db.bcvRate, source: db.bcvSource };
  }

  function buildActivationDispatch(req, store, allStores) {
    const isProductOffer = req.requestType === "producto";
    const targetStores = req.storeSlug === "todas" && Array.isArray(allStores) && allStores.length
      ? allStores
      : [store || { name: req.storeName, whatsappE164: "", activationEmail: "" }];
    const primary = targetStores[0];

    const lines = isProductOffer
      ? [
          `PROPUESTA COMERCIAL — OFRECER PRODUCTO / PROVEEDOR`,
          `• Destino: ${req.storeName}`,
          `• Empresa / Marca: ${req.brandName}`,
          `• Producto(s): ${req.productName}`,
          req.productCategory ? `• Categoría: ${req.productCategory}` : null,
          req.presentationPrice ? `• Presentación y precio referencial: ${req.presentationPrice}` : null,
          `• Representante: ${req.supervisorName} (${req.supervisorPhone})`,
          req.contactEmail ? `• Correo de contacto: ${req.contactEmail}` : null,
          req.notes ? `• Condiciones / Notas: ${req.notes}` : null
        ].filter(Boolean)
      : [
          `SOLICITUD DE ACTIVACIÓN / DEGUSTACIÓN EN TIENDA`,
          `• Sucursal: ${req.storeName}`,
          `• Fecha propuesta: ${req.activityDate}`,
          `• Horario: ${req.scheduleText}`,
          `• Marca comercial: ${req.brandName}`,
          `• Supervisor: ${req.supervisorName} (${req.supervisorPhone})`,
          `• Promotor: ${req.promoterName} (${req.promoterPhone})`,
          req.notes ? `• Requerimientos / Notas: ${req.notes}` : null
        ].filter(Boolean);

    const text = lines.join("\n");
    const digits = sanitizeDigits(primary.whatsappE164);
    const hasValidWa = digits.length >= 10 && !/^5800000/.test(digits);
    const waUrl = hasValidWa ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null;

    const emails = targetStores
      .map(s => String(s.activationEmail || "").trim())
      .filter(em => isValidEmail(em));
    const uniqueEmails = Array.from(new Set(emails));
    const emailDisplay = uniqueEmails.join(", ");
    const hasValidEmail = uniqueEmails.length > 0;
    const subject = isProductOffer
      ? `Propuesta de Producto · ${req.brandName} · ${req.productName}`
      : `Solicitud Activación/Degustación · ${req.brandName} · ${req.activityDate}`;
    const mailtoUrl = hasValidEmail
      ? `mailto:${uniqueEmails.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`
      : null;

    return { text, waUrl, hasValidWa, email: emailDisplay, mailtoUrl, hasValidEmail, store: primary };
  }

  async function submitActivationRequest(form) {
    const db = await initDb();
    const requestType = form.requestType === "producto" ? "producto" : "activacion";
    const slug = String(form.storeSlug || "");
    const store = db.stores.find(s => s.slug === slug) || null;
    const storeName = slug === "todas" ? "Las 3 sedes (El Placer, Fresh Market y Mega Market)" : store ? store.name : slug;

    if (!slug) return { ok: false, field: "storeSlug", error: "Selecciona la sucursal destino." };

    if (requestType === "producto") {
      const req = {
        id: randomId("prd"),
        requestType: "producto",
        storeSlug: slug,
        storeName,
        brandName: String(form.brandName || "").trim(),
        productName: String(form.productName || "").trim(),
        productCategory: String(form.productCategory || "").trim(),
        presentationPrice: String(form.presentationPrice || "").trim(),
        supervisorName: String(form.supervisorName || "").trim(),
        supervisorPhone: String(form.supervisorPhone || "").trim(),
        contactEmail: String(form.contactEmail || "").trim().toLowerCase(),
        notes: String(form.notes || "").trim(),
        activityDate: new Date().toISOString().slice(0, 10),
        scheduleText: "Propuesta comercial",
        promoterName: "",
        promoterPhone: "",
        status: "pending",
        createdAt: new Date().toISOString()
      };
      if (req.brandName.length < 2) return { ok: false, field: "brandName", error: "Indica el nombre de tu empresa o marca." };
      if (req.productName.length < 2) return { ok: false, field: "productName", error: "Indica qué producto(s) deseas ofrecer." };
      if (req.supervisorName.length < 2) return { ok: false, field: "supervisorName", error: "Indica el nombre del representante comercial." };
      if (sanitizeDigits(req.supervisorPhone).length < 10) return { ok: false, field: "supervisorPhone", error: "Teléfono inválido (ej. 0414-0000000)." };
      if (req.contactEmail && !isValidEmail(req.contactEmail)) return { ok: false, field: "contactEmail", error: "Correo electrónico inválido." };

      db.activations = db.activations || [];
      db.activations.unshift(req);
      saveDb(db);
      emitChange("activation");
      return { ok: true, request: req, dispatch: buildActivationDispatch(req, store, db.stores) };
    }

    const req = {
      id: randomId("act"),
      requestType: "activacion",
      storeSlug: slug,
      storeName,
      activityDate: String(form.activityDate || "").trim(),
      scheduleText: String(form.scheduleText || "").trim(),
      brandName: String(form.brandName || "").trim(),
      supervisorName: String(form.supervisorName || "").trim(),
      supervisorPhone: String(form.supervisorPhone || "").trim(),
      promoterName: String(form.promoterName || "").trim(),
      promoterPhone: String(form.promoterPhone || "").trim(),
      notes: String(form.notes || "").trim(),
      status: "pending",
      createdAt: new Date().toISOString()
    };
    if (!req.activityDate) return { ok: false, field: "activityDate", error: "Indica la fecha propuesta." };
    if (req.scheduleText.length < 3) return { ok: false, field: "scheduleText", error: "Indica el horario (ej. 8:00 a.m. - 4:00 p.m.)." };
    if (req.brandName.length < 2) return { ok: false, field: "brandName", error: "Indica la marca comercial que representas." };
    if (req.supervisorName.length < 2) return { ok: false, field: "supervisorName", error: "Indica el nombre del supervisor." };
    if (sanitizeDigits(req.supervisorPhone).length < 10) return { ok: false, field: "supervisorPhone", error: "Teléfono del supervisor inválido (ej. 0414-0000000)." };
    if (req.promoterName.length < 2) return { ok: false, field: "promoterName", error: "Indica el nombre del promotor." };
    if (sanitizeDigits(req.promoterPhone).length < 10) return { ok: false, field: "promoterPhone", error: "Teléfono del promotor inválido (ej. 0412-0000000)." };

    db.activations = db.activations || [];
    db.activations.unshift(req);
    saveDb(db);
    emitChange("activation");
    return { ok: true, request: req, dispatch: buildActivationDispatch(req, store, db.stores) };
  }

  async function updateActivationStatus(actId, status) {
    if (!["pending", "approved", "rejected"].includes(status)) return { ok: false };
    const db = await initDb();
    const act = (db.activations || []).find(a => a.id === actId);
    if (!act) return { ok: false };
    act.status = status;
    saveDb(db);
    emitChange("activation");
    return { ok: true, request: act };
  }

  function isSupabaseConfigured() {
    return Boolean(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  }

  global.HiperEngine = {
    esc,
    safeUrl,
    normalizeText,
    isValidEmail,
    sanitizeDigits,
    formatUsd,
    formatBs,
    formatQty,
    haversineKm,
    initDb,
    fetchLiveFeed,
    forceRefreshBcv,
    resetPilotDb,
    predictSearch,
    getFlyerByKey,
    getFlyerProducts,
    getLocation,
    setLocation,
    getStoresWithDistance,
    getCart,
    saveCart,
    getProductMaxStock,
    getEffectivePrice,
    getProductDisplayPrice,
    setCartItemQty,
    evaluateCartRouting,
    buildWhatsAppTicket,
    placeOrder,
    cancelOrderAndRestore,
    markOrderStatus,
    getSession,
    getCurrentUser,
    signUpWithEmail,
    signInWithEmail,
    signOut,
    saveUserAddress,
    deleteUserAddress,
    updateInventoryItem,
    bulkImportCsv,
    exportInventoryCsv,
    updateStoreSettings,
    updateBcvRate,
    buildActivationDispatch,
    submitActivationRequest,
    updateActivationStatus,
    isSupabaseConfigured,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
})(window);
