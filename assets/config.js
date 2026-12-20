/**
 * Configuración central — Co-Branding Puro
 * Hipermercado El Placer · Hipermercado Fresh Market · Inversiones Mega Market (Barinas)
 */
window.HIPER_CONFIG = {
  // === CONEXIÓN SUPABASE (OPCIONAL PARA PRODUCCIÓN REAL) ===
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",

  // === TASA OFICIAL BCV (AUTO-ACTUALIZADA EN VIVO DESDE ve.dolarapi.com) ===
  BCV_API_URL: "https://ve.dolarapi.com/v1/dolares/oficial",
  DEFAULT_BCV_RATE: 940.77,

  // === LAS 3 SEDES ALIADAS (COORDENADAS VERIFICADAS EN BARINAS) ===
  STORES: [
    {
      id: "store-el-placer",
      slug: "el-placer",
      shortCode: "EP",
      name: "Hipermercado El Placer",
      legalName: "Hipermercado El Placer C.A.",
      slogan: "Donde comprar es siempre un placer",
      instagram: "https://www.instagram.com/hipermercadoelplacer/",
      tiktok: "https://www.tiktok.com/@hipermercadoelplacer",
      instagramHandle: "@hipermercadoelplacer",
      whatsappE164: "",
      address: "Av. Los Andes, Centro Empresarial Atef, PB, Alto Barinas Norte, Barinas",
      sector: "Alto Barinas Norte",
      plusCode: "67WFJP8X+V6F",
      lat: 8.617188,
      lng: -70.251953,
      maxDeliveryKm: 15,
      hours: "Lun a Dom · 8:00 a.m. a 10:00 p.m.",
      logo: "./assets/logos/el-placer.webp",
      color: "#EA580C",
      paymentMethods: ["Pago Móvil (BCV)", "Cashea", "Efectivo USD", "Punto de Venta"]
    },
    {
      id: "store-fresh-market",
      slug: "fresh-market",
      shortCode: "FM",
      name: "Hipermercado Fresh Market",
      legalName: "Hipermercado Fresh Market C.A.",
      slogan: "Frescura y calidad al mejor precio",
      instagram: "https://www.instagram.com/hipermercadofreshmarket/",
      tiktok: "https://www.tiktok.com/@hipermercadofreshmarket",
      instagramHandle: "@hipermercadofreshmarket",
      whatsappE164: "",
      address: "Parroquia Alto Barinas (zona Av. Universidad / Alto Barinas Sur), Barinas",
      sector: "Alto Barinas Sur",
      plusCode: "67WFJQ43+PPM",
      lat: 8.606837,
      lng: -70.245703,
      maxDeliveryKm: 15,
      hours: "Lun a Dom · 8:00 a.m. a 9:30 p.m.",
      logo: "./assets/logos/fresh-market.webp",
      color: "#1B6B24",
      paymentMethods: ["Pago Móvil (BCV)", "Cashea", "Efectivo USD", "Punto de Venta"]
    },
    {
      id: "store-megamarket",
      slug: "megamarket",
      shortCode: "MM",
      name: "Inversiones Mega Market",
      legalName: "Inversiones Mega Market C.A.",
      slogan: "Variedad y ahorro en Barinas",
      instagram: "https://www.instagram.com/inversionesmegamarket/",
      tiktok: "https://www.tiktok.com/@hipermercadoelplacer",
      instagramHandle: "@inversionesmegamarket",
      whatsappE164: "",
      address: "Av. Cuatricentenaria, al lado de Makro, Urb. Barinas Primero, Barinas",
      sector: "Av. Cuatricentenaria",
      plusCode: "Al lado de Makro Barinas",
      lat: 8.634621,
      lng: -70.230492,
      maxDeliveryKm: 15,
      hours: "Lun a Dom · 8:00 a.m. a 9:00 p.m.",
      logo: "./assets/logos/mega-market.webp",
      color: "#0B2B7A",
      paymentMethods: ["Pago Móvil (BCV)", "Cashea", "Efectivo USD", "Punto de Venta"]
    }
  ],

  // === ZONAS FRECUENTES DE BARINAS (ESTILO RAPPI / DINO) ===
  BARINAS_SECTORS: [
    { id: "alto-barinas-norte", name: "Alto Barinas Norte", lat: 8.6185, lng: -70.2528 },
    { id: "alto-barinas-sur", name: "Alto Barinas Sur", lat: 8.6054, lng: -70.2471 },
    { id: "cuatricentenaria", name: "Av. Cuatricentenaria", lat: 8.6340, lng: -70.2315 },
    { id: "cc-cima", name: "C.C. Cima", lat: 8.6392, lng: -70.2371 },
    { id: "cc-el-dorado", name: "C.C. El Dorado", lat: 8.6135, lng: -70.2238 },
    { id: "la-cinquena", name: "La Cinqueña", lat: 8.6061, lng: -70.2329 },
    { id: "centro", name: "Centro de Barinas", lat: 8.6226, lng: -70.2075 },
    { id: "23-de-enero", name: "Av. 23 de Enero", lat: 8.6272, lng: -70.2179 },
    { id: "ciudad-varyna", name: "Ciudad Varyná", lat: 8.5872, lng: -70.2645 }
  ],

  // === FLYERS REALES DE OFERTAS (AL HACER CLIC ABREN EL BUSCADOR SOLO CON ESOS PRODUCTOS) ===
  FLYERS: [
    {
      key: "viveres",
      title: "Víveres y Pastas Primor",
      subtitle: "Pastas 1 kg, Mavesa y Rockstar hasta 20% OFF",
      badge: "20% OFF",
      accent: "#1B6B24",
      image: "./assets/flyers/flyer_viveres.webp",
      productIds: ["p-primor-tornillos-clasica", "p-primor-tornillos-esp", "p-primor-vermicelli", "p-mayonesa-mavesa", "p-rockstar-lata"]
    },
    {
      key: "lacteos",
      title: "Helados EFE, Rikesa y Fríos",
      subtitle: "EFE Napolitano, Rikesa 200 g y Mayonesa Mavesa",
      badge: "20% OFF",
      accent: "#EA580C",
      image: "./assets/flyers/flyer_lacteos.webp",
      productIds: ["p-efe-napolitano", "p-rikesa-original", "p-mayonesa-mavesa", "p-rockstar-lata"]
    },
    {
      key: "mascotas",
      title: "Mascotas · Dogourmet",
      subtitle: "Alimento para perros 1 kg, 4 kg y 18 kg",
      badge: "20% OFF",
      accent: "#6D28D9",
      image: "./assets/flyers/flyer_mascotas.webp",
      productIds: ["p-dogourmet-pollo-4kg", "p-dogourmet-parrilla-18kg", "p-dogourmet-carne-1kg"]
    },
    {
      key: "bucal",
      title: "Cuidado Bucal · Oral-B",
      subtitle: "Cremas 3D White, cepillos 1-2-3 e hilo dental",
      badge: "20% OFF",
      accent: "#0B2B7A",
      image: "./assets/flyers/flyer_bucal.webp",
      productIds: ["p-oralb-3dwhite-90", "p-oralb-cepillo-123", "p-oralb-hilo-50m"]
    },
    {
      key: "femenino",
      title: "Cuidado Femenino · Always",
      subtitle: "Toallas Ultra Suave, protectores diarios y Tampax",
      badge: "20% OFF",
      accent: "#BE185D",
      image: "./assets/flyers/flyer_femenino.webp",
      productIds: ["p-always-dia-10", "p-always-protectores-80", "p-tampax-pearl-18"]
    },
    {
      key: "cabello",
      title: "Cuidado del Cabello",
      subtitle: "Herbal Essences Lavanda y Pantene Restauración",
      badge: "20% OFF",
      accent: "#0369A1",
      image: "./assets/flyers/flyer_cabello.webp",
      productIds: ["p-herbal-lavanda-400", "p-pantene-restauracion-400"]
    }
  ],

  // === TENDENCIAS EN LA BARRA DE BÚSQUEDA (ESTILO WALMART) ===
  TRENDING_SEARCHES: [
    { label: "Pasta Primor", query: "Pasta Primor" },
    { label: "Comida para perro", query: "comida para perro" },
    { label: "Harina P.A.N.", query: "Harina P.A.N." },
    { label: "Helado EFE", query: "Helado EFE" },
    { label: "Crema dental Oral-B", query: "Oral-B" },
    { label: "Shampoo Pantene", query: "shampoo" },
    { label: "Toallas Always", query: "Always" },
    { label: "Queso y charcutería", query: "queso" },
    { label: "Pollo y carnes", query: "pollo" },
    { label: "Ofertas 20%", promo: "all" }
  ],

  // === CATEGORÍAS VISUALES PARA LA PORTADA (CON FOTOS REALES DE REDES Y ESTUDIO) ===
  HOME_CATEGORIES: [
    { slug: "viveres", name: "Víveres y Bebidas", sub: "Pastas, harina, arroz, café y bebidas", image: "./assets/social/ofertas.webp", accent: "#1B6B24" },
    { slug: "frutas", name: "Frutas y Verduras", sub: "Cosecha fresca diaria en Barinas", image: "./assets/social/frutas.webp", accent: "#2F855A" },
    { slug: "carniceria", name: "Carnicería y Charcutería", sub: "Cortes de res, pollo y jamón rebanado", image: "./assets/products/carniceria_frescos.webp", accent: "#C9202B" },
    { slug: "lacteos", name: "Lácteos y Fríos", sub: "Queso llanero, Rikesa, leche y helados", image: "./assets/products/panaderia_quesos.webp", accent: "#EA580C" },
    { slug: "mascotas", name: "Mascotas", sub: "Dogourmet 1 kg, 4 kg y 18 kg", image: "./assets/products/mascotas_alimento.webp", accent: "#6D28D9" },
    { slug: "bucal", name: "Cuidado Bucal", sub: "Oral-B cremas, cepillos e hilo dental", image: "./assets/products/cuidado_bucal.webp", accent: "#0B2B7A" },
    { slug: "femenino", name: "Cuidado Femenino", sub: "Always Ultra Suave, protectores y Tampax", image: "./assets/products/cuidado_femenino.webp", accent: "#BE185D" },
    { slug: "cabello", name: "Cuidado del Cabello", sub: "Herbal Essences y Pantene", image: "./assets/products/cuidado_cabello.webp", accent: "#0369A1" }
  ]
};
