/**
 * Hipermercados Barinas (Co-branding puro: El Placer · Fresh Market · Mega Market)
 * Core E-Commerce Engine:
 * - Multi-store live inventory + atomic stock decrement + "Agotado" realtime sync (BroadcastChannel / Supabase Realtime)
 * - Haversine proximity routing to nearest store with full stock (+ partial-stock transparency)
 * - Direct WhatsApp dispatch ticket per winning store
 * - Email account creation & login (Supabase Auth or WebCrypto SHA-256 salted pilot auth)
 * - CSV bulk import/export + Store settings + Activations/Tastings intake
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "hiper_barinas_db_v1";
  const SESSION_KEY = "hiper_barinas_session_v1";
  const CART_KEY = "hiper_barinas_cart_v1";
  const LOC_KEY = "hiper_barinas_loc_v1";
  const SYNC_CHANNEL = "hiper_barinas_sync_v1";

  const CFG = global.HIPER_CONFIG || { STORES: [], BARINAS_SECTORS: [], DEFAULT_BCV_RATE: 64.5 };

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
    // Fallback for non-secure contexts (still salted)
    let h = 2166136261;
    for (let i = 0; i < data.length; i++) {
      h ^= data[i];
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function randomId(prefix) {
    const rnd = Math.random().toString(36).slice(2, 9);
    return `${prefix}_${Date.now().toString(36)}_${rnd}`;
  }

  // BroadcastChannel for live multi-tab sync ("Agotado" instantáneo entre pestañas)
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
    if (ev.key === STORAGE_KEY || ev.key === SESSION_KEY || ev.key === CART_KEY) {
      dbCache = null;
      listeners.forEach(fn => {
        try { fn("storage"); } catch (_) {}
      });
    }
  });

  let dbCache = null;
  let seedCatalogCache = null;

  function clone(obj) {
    return structuredClone(obj);
  }

  async function fetchSeedCatalog() {
    if (seedCatalogCache) return seedCatalogCache;
    const res = await fetch("./assets/data/catalog.json?v=20261220");
    if (!res.ok) throw new Error("No se pudo cargar el catálogo base.");
    seedCatalogCache = await res.json();
    return seedCatalogCache;
  }

  function buildInitialDb(catalog) {
    return {
      version: 1,
      bcvRate: Number(CFG.DEFAULT_BCV_RATE) || 64.5,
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

  async function initDb() {
    if (dbCache) return dbCache;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.stores) && parsed.stores.length === 3) {
          dbCache = parsed;
          return dbCache;
        }
      } catch (_) {}
    }
    const catalog = await fetchSeedCatalog();
    const fresh = buildInitialDb(catalog);
    saveDb(fresh);
    return fresh;
  }

  function getDbSync() {
    if (dbCache) return dbCache;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        dbCache = JSON.parse(raw);
        return dbCache;
      } catch (_) {}
    }
    return null;
  }

  async function resetPilotDb() {
    const catalog = await fetchSeedCatalog();
    const fresh = buildInitialDb(catalog);
    saveDb(fresh);
    localStorage.removeItem(CART_KEY);
    emitChange("reset");
    return fresh;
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
      .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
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
    return Math.max(
      0,
      ...Object.values(product.inventory).map(inv => Number(inv.stock) || 0)
    );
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
    // Prefer an in-stock store near user; fallback to any store price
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

    // If user explicitly chose a store (e.g. Pickup), evaluate it first
    const forced = location.forcedStoreSlug
      ? evaluations.find(e => e.store.slug === location.forcedStoreSlug)
      : null;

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

    // Nearest store with 100% of the cart in stock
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

    // Partial stock fallback: sort by highest coverage first, then shortest distance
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
      order.distanceKm != null ? `• *Distancia calculada:* ${order.distanceKm.toFixed(2)} km` : null,
      `• *Productos:*`,
      ...order.items.map(
        it =>
          `  - ${formatQty(it.qty, it.unitType)} × ${it.brand ? it.brand + " " : ""}${it.name} (${formatUsd(it.unitPrice)} c/u = ${formatUsd(it.lineTotal)})`
      ),
      `• *Total estimado:* ${formatUsd(order.subtotalUsd)} USD (Ref. BCV ${order.bcvRate}: ${formatBs(order.totalBs)})`,
      `• *Método de pago:* ${order.paymentMethod}`,
      order.notes ? `• *Notas:* ${order.notes}` : null
    ].filter(Boolean);

    const text = lines.join("\n");
    const digits = sanitizeDigits(store.whatsappE164);
    const hasValidWa = digits.length >= 10 && !/^5800000/.test(digits);
    const waUrl = hasValidWa
      ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
      : null;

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
        error: "Ninguna sede individual tiene stock completo para todo el carrito. Ajusta los productos faltantes antes de confirmar.",
        routing
      };
    }

    const chosenStore = db.stores.find(s => s.slug === routing.assigned.store.slug);
    const storeSlug = chosenStore.slug;

    // Re-check atomic availability + canonical price calculation from DB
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

    // Atomic deduction in DB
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

  // === EMAIL ACCOUNT SYSTEM ===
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
      role: "customer", // Strict allow-list: never accept client-supplied role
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
    if (candidate !== user.passHash) {
      return { ok: false, field: "password", error: "Contraseña incorrecta." };
    }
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
    if (!addressText || addressText.trim().length < 4) {
      return { ok: false, error: "Escribe la dirección o referencia." };
    }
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
    const lines = String(csvText || "")
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return { ok: false, error: "El archivo CSV debe incluir encabezado y al menos una fila." };

    const header = lines[0].toLowerCase().split(",").map(h => h.trim());
    const idxSku = header.indexOf("sku");
    const idxStore = header.indexOf("store_slug");
    const idxStock = header.indexOf("stock_qty");
    const idxPrice = header.indexOf("price_usd");
    const idxPromo = header.indexOf("promo_price_usd");

    if (idxSku < 0 || idxStore < 0 || idxStock < 0) {
      return { ok: false, error: "Columnas requeridas: sku, store_slug, stock_qty (opcionales: price_usd, promo_price_usd)." };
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
    if (patch.hours !== undefined) store.hours = String(patch.hours).trim().slice(0, 80);
    if (patch.lat != null && Number.isFinite(Number(patch.lat))) store.lat = Number(patch.lat);
    if (patch.lng != null && Number.isFinite(Number(patch.lng))) store.lng = Number(patch.lng);
    saveDb(db);
    emitChange("settings");
    return { ok: true, store };
  }

  async function updateBcvRate(rate) {
    const n = Number(rate);
    if (!Number.isFinite(n) || n <= 0) return { ok: false, error: "Tasa BCV inválida." };
    const db = await initDb();
    db.bcvRate = Math.round(n * 100) / 100;
    saveDb(db);
    emitChange("settings");
    return { ok: true, bcvRate: db.bcvRate };
  }

  async function submitActivationRequest(form) {
    const db = await initDb();
    const req = {
      id: randomId("act"),
      storeSlug: String(form.storeSlug || ""),
      storeName: (db.stores.find(s => s.slug === form.storeSlug) || {}).name || form.storeSlug,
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
    if (!req.storeSlug) return { ok: false, field: "storeSlug", error: "Selecciona una de las 3 sucursales." };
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
    return { ok: true, request: req };
  }

  function isSupabaseConfigured() {
    return Boolean(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  }

  global.HiperEngine = {
    esc,
    safeUrl,
    isValidEmail,
    sanitizeDigits,
    formatUsd,
    formatBs,
    formatQty,
    haversineKm,
    initDb,
    getDbSync,
    resetPilotDb,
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
    submitActivationRequest,
    isSupabaseConfigured,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
})(window);
