/**
 * Configuración central — Co-Branding Puro (v3)
 * Hipermercado El Placer · Hipermercado Fresh Market · Inversiones Mega Market (Barinas)
 */
window.HIPER_CONFIG = {
  // === CONEXIÓN SUPABASE (OPCIONAL PARA PRODUCCIÓN REAL) ===
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",

  // === CLAVE DE ACCESO AL PANEL ADMIN (SOLO GERENCIA — MODO PILOTO) ===
  // En producción se reemplaza por Supabase Auth (roles store_staff / super_admin).
  ADMIN_PIN: "HIPER2026",

  // === TASA OFICIAL BCV (AUTO-ACTUALIZADA EN VIVO DESDE ve.dolarapi.com) ===
  BCV_API_URL: "https://ve.dolarapi.com/v1/dolares/oficial",
  DEFAULT_BCV_RATE: 947.40,

  // === LAS 3 SEDES ALIADAS (COORDENADAS VERIFICADAS EN BARINAS + POSICIONES EXACTAS EN HERO MAP) ===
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
      activationEmail: "mercadeo@hipermercadoelplacer.com",
      address: "Av. Los Andes, Centro Empresarial Atef, PB, Alto Barinas Norte, Barinas",
      sector: "Alto Barinas Norte",
      plusCode: "67WFJP8X+V6F",
      lat: 8.617188,
      lng: -70.251953,
      heroPin: { leftPct: 40.63, topPct: 58.53 },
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
      activationEmail: "mercadeo@hipermercadofreshmarket.com",
      address: "Parroquia Alto Barinas (zona Av. Universidad / Alto Barinas Sur), Barinas",
      sector: "Alto Barinas Sur",
      plusCode: "67WFJQ43+PPM",
      lat: 8.606837,
      lng: -70.245703,
      heroPin: { leftPct: 46.08, topPct: 82.88 },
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
      activationEmail: "mercadeo@inversionesmegamarket.com",
      address: "Av. Cuatricentenaria, al lado de Makro, Urb. Barinas Primero, Barinas",
      sector: "Av. Cuatricentenaria",
      plusCode: "Al lado de Makro Barinas",
      lat: 8.634621,
      lng: -70.230492,
      heroPin: { leftPct: 59.35, topPct: 17.51 },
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

  // === MEGA-MENÚ ESTILO FARMATODO (5 CATEGORÍAS CONCISAS QUE SE EXTIENDEN EN COLUMNAS) ===
  MEGA_MENU: [
    {
      id: "alimentos",
      label: "Alimentos y Bebidas",
      href: "./buscar.html?cat=viveres",
      columns: [
        {
          heading: "Pastas y Granos",
          links: [
            { label: "Pastas Primor 1 kg", href: "./buscar.html?q=Primor" },
            { label: "Pasta Corta Tornillos", href: "./buscar.html?q=Tornillos" },
            { label: "Pasta Larga Vermicelli", href: "./buscar.html?q=Vermicelli" },
            { label: "Arroz Mary Tipo I", href: "./buscar.html?q=Arroz+Mary" }
          ]
        },
        {
          heading: "Harinas y Desayuno",
          links: [
            { label: "Harina P.A.N. Blanca", href: "./buscar.html?q=Harina+P.A.N." },
            { label: "Café Fama de América", href: "./buscar.html?q=Fama+de+Am%C3%A9rica" },
            { label: "Todo en Víveres", href: "./buscar.html?cat=viveres" }
          ]
        },
        {
          heading: "Salsas y Untables",
          links: [
            { label: "Mayonesa Mavesa", href: "./buscar.html?q=Mavesa" },
            { label: "Rikesa Cheddar Original", href: "./buscar.html?q=Rikesa" }
          ]
        },
        {
          heading: "Bebidas y Ofertas",
          links: [
            { label: "Rockstar Energy 355 ml", href: "./buscar.html?q=Rockstar" },
            { label: "Flyer Víveres 20% OFF", href: "./buscar.html?promo=viveres" }
          ]
        }
      ]
    },
    {
      id: "frescos",
      label: "Frescos y Carnes",
      href: "./buscar.html?cat=carniceria",
      columns: [
        {
          heading: "Carnicería",
          links: [
            { label: "Pechuga de Pollo Fresca", href: "./buscar.html?q=Pollo" },
            { label: "Res de Primera (Solomo)", href: "./buscar.html?q=Carne" },
            { label: "Toda la Carnicería", href: "./buscar.html?cat=carniceria" }
          ]
        },
        {
          heading: "Charcutería",
          links: [
            { label: "Jamón de Pierna Rebanado", href: "./buscar.html?q=Jam%C3%B3n" },
            { label: "Queso Blanco Llanero", href: "./buscar.html?q=Queso+Llanero" }
          ]
        },
        {
          heading: "Frutas y Verduras",
          links: [
            { label: "Tomate Perita Fresco", href: "./buscar.html?q=Tomate" },
            { label: "Plátano Maduro del Llano", href: "./buscar.html?q=Pl%C3%A1tano" },
            { label: "Toda la Frutería", href: "./buscar.html?cat=frutas" }
          ]
        },
        {
          heading: "Por Sucursal",
          links: [
            { label: "Stock en El Placer", href: "./buscar.html?store=el-placer" },
            { label: "Stock en Fresh Market", href: "./buscar.html?store=fresh-market" },
            { label: "Stock en Mega Market", href: "./buscar.html?store=megamarket" }
          ]
        }
      ]
    },
    {
      id: "lacteos",
      label: "Lácteos y Fríos",
      href: "./buscar.html?cat=lacteos",
      columns: [
        {
          heading: "Leches y Quesos",
          links: [
            { label: "Leche Los Andes 1 L", href: "./buscar.html?q=Los+Andes" },
            { label: "Queso Llanero Semiduro", href: "./buscar.html?q=Queso+Llanero" },
            { label: "Queso Fundido Rikesa", href: "./buscar.html?q=Rikesa" }
          ]
        },
        {
          heading: "Helados y Postres",
          links: [
            { label: "Helado EFE Napolitano", href: "./buscar.html?q=EFE" },
            { label: "Flyer Helados y Fríos 20%", href: "./buscar.html?promo=lacteos" }
          ]
        },
        {
          heading: "Todos los Lácteos",
          links: [
            { label: "Ver toda la categoría", href: "./buscar.html?cat=lacteos" },
            { label: "Ofertas 20% OFF", href: "./buscar.html?promo=all" }
          ]
        }
      ]
    },
    {
      id: "cuidado",
      label: "Cuidado Personal",
      href: "./buscar.html?cat=bucal",
      columns: [
        {
          heading: "Cuidado Bucal · Oral-B",
          links: [
            { label: "Crema Dental 3D White", href: "./buscar.html?q=3D+White" },
            { label: "Cepillo Dental Oral-B", href: "./buscar.html?q=Cepillo" },
            { label: "Hilo Dental Essential 50 m", href: "./buscar.html?q=Hilo+Dental" },
            { label: "Flyer Bucal 20% OFF", href: "./buscar.html?promo=bucal" }
          ]
        },
        {
          heading: "Cuidado Femenino",
          links: [
            { label: "Toallas Always Ultra Suave", href: "./buscar.html?q=Always" },
            { label: "Protectores Diarios", href: "./buscar.html?q=Protectores" },
            { label: "Tampax Pearl Regular", href: "./buscar.html?q=Tampax" },
            { label: "Flyer Femenino 20% OFF", href: "./buscar.html?promo=femenino" }
          ]
        },
        {
          heading: "Cuidado del Cabello",
          links: [
            { label: "Pantene Restauración 400 ml", href: "./buscar.html?q=Pantene" },
            { label: "Herbal Essences 400 ml", href: "./buscar.html?q=Herbal+Essences" },
            { label: "Flyer Cabello 20% OFF", href: "./buscar.html?promo=cabello" }
          ]
        }
      ]
    },
    {
      id: "mascotas",
      label: "Mascotas y Hogar",
      href: "./buscar.html?cat=mascotas",
      columns: [
        {
          heading: "Perros · Dogourmet",
          links: [
            { label: "Dogourmet Pollo a la Brasa 4 kg", href: "./buscar.html?q=Dogourmet+Pollo" },
            { label: "Dogourmet Parrilla Mixta 18 kg", href: "./buscar.html?q=Dogourmet+18" },
            { label: "Dogourmet Carne 1 kg", href: "./buscar.html?q=Dogourmet+Carne" }
          ]
        },
        {
          heading: "Ofertas Especiales",
          links: [
            { label: "Flyer Mascotas 20% OFF", href: "./buscar.html?promo=mascotas" },
            { label: "Todas las Ofertas 20%", href: "./buscar.html?promo=all" }
          ]
        }
      ]
    }
  ],

  // === BANNERS PROMOCIONALES EN MOVIMIENTO (CARRUSEL PRINCIPAL) ===
  PROMO_BANNERS: [
    {
      id: "bn-viveres",
      eyebrow: "HASTA 20% OFF · VÍVERES",
      title: "Pastas Primor, Mayonesa Mavesa y Rockstar al mejor precio de Barinas",
      desc: "Descuentos vigentes en nuestras 3 sedes con despacho desde la más cercana y precios a tasa BCV oficial.",
      cta: "Ver productos del flyer →",
      href: "./buscar.html?promo=viveres",
      theme: "linear-gradient(120deg, #134E1A 0%, #1F7A29 60%, #165B20 100%)",
      images: [
        "./assets/products/real/primor_corta.webp",
        "./assets/products/real/mayonesa_mavesa.webp",
        "./assets/products/real/rockstar_lata.webp"
      ]
    },
    {
      id: "bn-mascotas",
      eyebrow: "20% OFF · MASCOTAS",
      title: "Dogourmet 1 kg, 4 kg y sacos de 18 kg disponibles hoy",
      desc: "Pollo a la Brasa y Carne a la Parrilla con inventario verificado en El Placer, Fresh Market y Mega Market.",
      cta: "Ver ofertas Dogourmet →",
      href: "./buscar.html?promo=mascotas",
      theme: "linear-gradient(120deg, #4C1D95 0%, #6D28D9 60%, #5B21B6 100%)",
      images: [
        "./assets/products/real/dogourmet_pollo_4kg.webp",
        "./assets/products/real/dogourmet_parrilla_18kg.webp",
        "./assets/products/real/dogourmet_carne_1kg.webp"
      ]
    },
    {
      id: "bn-frios",
      eyebrow: "20% OFF · HELADOS Y FRÍOS",
      title: "Helado EFE Napolitano y Rikesa Cheddar en oferta esta semana",
      desc: "Llévate tus favoritos para compartir en casa con retiro en tienda o delivery rápido en Barinas.",
      cta: "Explorar fríos 20% OFF →",
      href: "./buscar.html?promo=lacteos",
      theme: "linear-gradient(120deg, #9A3412 0%, #EA580C 60%, #C2410C 100%)",
      images: [
        "./assets/products/real/efe_napolitano.webp",
        "./assets/products/real/rikesa_original.webp",
        "./assets/products/real/leche_los_andes.webp"
      ]
    },
    {
      id: "bn-personal",
      eyebrow: "20% OFF · CUIDADO PERSONAL",
      title: "Oral-B, Always, Tampax, Pantene y Herbal Essences con descuento",
      desc: "Las marcas originales que prefieres con stock real por sucursal y pago en cuotas con Cashea.",
      cta: "Ver cuidado personal →",
      href: "./buscar.html?promo=all",
      theme: "linear-gradient(120deg, #071E58 0%, #0B2B7A 58%, #1E40AF 100%)",
      images: [
        "./assets/products/real/oralb_3dwhite.webp",
        "./assets/products/real/always_dia.webp",
        "./assets/products/real/pantene_restauracion.webp"
      ]
    }
  ],

  // === BANNERS ROTATIVOS DE CONCURSOS (REDIRECCIONAN A LA PUBLICACIÓN / VIDEO OFICIAL) ===
  CONTEST_BANNERS: [
    {
      id: "con-carro-moto",
      badge: "CONCURSO ACTIVO · VEHÍCULOS 0 KM",
      title: "¡Gana un Carro o una Moto 0 KM en Barinas!",
      desc: "Haz tu mercado desde $50 en cualquiera de nuestras 3 sedes, incluye 4 productos de las marcas patrocinantes oficiales (Plumrose, Magna, Masía, Agrolaz, Kaly, Caricias, La Pampa, Frutys, Omega, Alive) y deposita tu cupón.",
      image: "./assets/tiktok/clip_1.webp",
      ctaLabel: "Ver video oficial en TikTok ↗",
      href: "https://www.tiktok.com/@hipermercadoelplacer/video/7696154399197924629",
      external: true,
      accent: "#EA580C"
    },
    {
      id: "con-30-dic",
      badge: "GRAN SORTEO 30 DE DICIEMBRE",
      title: "¡Renueva tu casa! 2 Motos 0 KM, electrodomésticos y 20 mercados de $100",
      desc: "Premiamos tu fidelidad con 2 motos 0 km, 2 Smart TV, 2 cocinas, 2 neveras, 2 freidoras de aire, 2 licuadoras, 2 aires acondicionados y 20 mercados de $100.",
      image: "./assets/tiktok/clip_2.webp",
      ctaLabel: "Ver video del sorteo 30 Dic ↗",
      href: "https://www.tiktok.com/@hipermercadoelplacer/video/7709199609217699090",
      external: true,
      accent: "#0B2B7A"
    },
    {
      id: "con-primor",
      badge: "ALIANZA PASTAS PRIMOR",
      title: "Gran Rifa con Pastas Primor · Participa por una Moto 0 KM",
      desc: "Por cada 2 paquetes de Pasta Primor que incluyas en tu compra en El Placer, Fresh Market o Mega Market obtienes tu cupón para participar.",
      image: "./assets/promos/sorteo-primor.webp",
      ctaLabel: "Ver publicación en Instagram ↗",
      href: "https://www.instagram.com/hipermercadoelplacer/",
      secondaryLabel: "Buscar Pastas Primor →",
      secondaryHref: "./buscar.html?q=Primor",
      external: true,
      accent: "#1B6B24"
    }
  ],

  // === LOGOS REALES DE MARCAS DISPONIBLES ===
  BRAND_LOGOS: {
    "Harina P.A.N.": "./assets/brands/harina-pan.webp",
    "Oral-B": "./assets/brands/oral-b.webp",
    "Pantene": "./assets/brands/pantene.webp",
    "Always": "./assets/brands/always.webp"
  },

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
      subtitle: "Herbal Essences y Pantene Restauración 400 ml",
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
    { label: "Rockstar Energy", query: "Rockstar" },
    { label: "Queso y charcutería", query: "queso" },
    { label: "Ofertas 20%", promo: "all" }
  ]
};
