/**
 * Configuración central — Plataforma Co-Branding Puro
 * Hipermercado El Placer · Hipermercado Fresh Market · Inversiones Mega Market (Barinas)
 *
 * Para conectar a tu base de datos real en Supabase:
 * 1. Ejecuta supabase/schema.sql en el SQL Editor de tu proyecto Supabase.
 * 2. Pega tu Project URL y Anon Public Key abajo (NUNCA pegues la service_role key aquí).
 * 3. Reemplaza los números de WhatsApp reales de cada sede (formato E.164 sin "+", ej. "584141234567").
 *
 * Mientras SUPABASE_URL esté vacío, la web corre en Modo Piloto Persistente
 * (base de datos local con descuento atómico de stock, Agotado en vivo entre pestañas,
 * cuentas por correo, historial de pedidos y panel admin por sede).
 */
window.HIPER_CONFIG = {
  // === CONEXIÓN SUPABASE (OPCIONAL PARA PRODUCCIÓN REAL) ===
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",

  // === TASA DE REFERENCIA BCV (EDITABLE EN ADMIN) ===
  DEFAULT_BCV_RATE: 64.5,

  // === LAS 3 SEDES ALIADAS (CO-BRANDING PURO, IGUALDAD DE PESO) ===
  STORES: [
    {
      id: "store-el-placer",
      slug: "el-placer",
      shortCode: "EP",
      name: "Hipermercado El Placer",
      legalName: "Hipermercado El Placer C.A.",
      slogan: "Donde comprar es siempre un placer",
      instagram: "https://www.instagram.com/hipermercadoelplacer/",
      instagramHandle: "@hipermercadoelplacer",
      whatsappE164: "", // Reemplazar con número real de El Placer, ej. "584140000001"
      whatsappPlaceholderLabel: "WhatsApp El Placer (por confirmar)",
      address: "Av. Los Andes, Centro Empresarial Atef, PB, Alto Barinas Norte, Barinas",
      sector: "Alto Barinas Norte",
      plusCode: "67WFJP8X+V6F",
      lat: 8.617188,
      lng: -70.251953,
      maxDeliveryKm: 15,
      hours: "Lun a Dom · 8:00 a.m. a 10:00 p.m.",
      logo: "./assets/logos/el-placer.webp",
      color: "#D95204",
      paymentMethods: ["Pago Móvil (BCV)", "Efectivo USD", "Punto de Venta"]
    },
    {
      id: "store-fresh-market",
      slug: "fresh-market",
      shortCode: "FM",
      name: "Hipermercado Fresh Market",
      legalName: "Hipermercado Fresh Market C.A.",
      slogan: "Frescura y calidad al mejor precio",
      instagram: "https://www.instagram.com/hipermercadofreshmarket/",
      instagramHandle: "@hipermercadofreshmarket",
      whatsappE164: "", // Reemplazar con número real de Fresh Market, ej. "584140000002"
      whatsappPlaceholderLabel: "WhatsApp Fresh Market (por confirmar)",
      address: "Parroquia Alto Barinas (zona Av. Universidad / Alto Barinas Sur), Barinas",
      sector: "Alto Barinas Sur",
      plusCode: "67WFJQ43+PPM",
      lat: 8.606837,
      lng: -70.245703,
      maxDeliveryKm: 15,
      hours: "Lun a Dom · 8:00 a.m. a 9:30 p.m.",
      logo: "./assets/logos/fresh-market.webp",
      color: "#2D6A14",
      paymentMethods: ["Pago Móvil (BCV)", "Efectivo USD", "Punto de Venta"]
    },
    {
      id: "store-megamarket",
      slug: "megamarket",
      shortCode: "MM",
      name: "Inversiones Mega Market",
      legalName: "Inversiones Mega Market C.A.",
      slogan: "Variedad y ahorro en Barinas",
      instagram: "https://www.instagram.com/inversionesmegamarket/",
      instagramHandle: "@inversionesmegamarket",
      whatsappE164: "", // Reemplazar con número real de Mega Market, ej. "584140000003"
      whatsappPlaceholderLabel: "WhatsApp Mega Market (por confirmar)",
      address: "Av. Cuatricentenaria, al lado de Makro, Barinas",
      sector: "Av. Cuatricentenaria",
      plusCode: "Ref. Av. Cuatricentenaria",
      lat: 8.61052,
      lng: -70.21948,
      maxDeliveryKm: 15,
      hours: "Lun a Dom · 8:00 a.m. a 9:00 p.m.",
      logo: "./assets/logos/mega-market.webp",
      color: "#00288A",
      paymentMethods: ["Pago Móvil (BCV)", "Efectivo USD", "Punto de Venta"]
    }
  ],

  // === SECTORES DE BARINAS CON COORDENADAS BASE PARA CENTRALIZACIÓN DE UBICACIÓN ===
  BARINAS_SECTORS: [
    { id: "alto-barinas-norte", name: "Alto Barinas Norte", lat: 8.6185, lng: -70.2528 },
    { id: "alto-barinas-sur", name: "Alto Barinas Sur", lat: 8.6054, lng: -70.2471 },
    { id: "cuatricentenaria", name: "Av. Cuatricentenaria", lat: 8.6114, lng: -70.2212 },
    { id: "la-cinquena", name: "La Cinqueña", lat: 8.6022, lng: -70.2364 },
    { id: "centro", name: "Centro de Barinas", lat: 8.6226, lng: -70.2075 },
    { id: "23-de-enero", name: "Av. 23 de Enero", lat: 8.6288, lng: -70.2218 },
    { id: "ciudad-varyna", name: "Ciudad Varyná", lat: 8.5872, lng: -70.2645 },
    { id: "don-samuel", name: "Don Samuel", lat: 8.5988, lng: -70.2562 },
    { id: "mi-jardin", name: "Mi Jardín / Av. Industrial", lat: 8.6148, lng: -70.2325 }
  ]
};
