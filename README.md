# El Placer · Fresh Market · Mega Market — Plataforma E-Commerce Multitienda (Barinas)

Portal web en **Co-branding puro** para los 3 hipermercados socios en Barinas, Venezuela:
- **Hipermercado El Placer C.A.** (`@hipermercadoelplacer` · Alto Barinas Norte)
- **Hipermercado Fresh Market C.A.** (`@hipermercadofreshmarket` · Alto Barinas Sur)
- **Inversiones Mega Market** (`@inversionesmegamarket` · Av. Cuatricentenaria, al lado de Makro)

## Funcionalidades incluidas (v2)
- **Portada editorial enfocada en descubrimiento (`index.html`):** sin saturación de productos en el inicio — reúne tendencias de búsqueda, los **6 flyers promocionales reales** con `20% OFF` (que al hacer clic abren el buscador filtrando únicamente los productos de esa oferta), exploración por categorías, mapa GPS interactivo y los **concursos activos conectados a TikTok `@hipermercadoelplacer`**.
- **Buscador inteligente predictivo (`buscar.html`):** página dedicada estilo Walmart con barra lateral colapsable de filtros (disponibilidad, sede, categoría, marca, precio USD, ofertas), predicción de lenguaje natural en español venezolano + tolerancia a errores tipográficos (ej. *«comida para perro»* → Mascotas / Dogourmet) y estado de error explícito si la consulta no guarda relación con ningún producto o categoría.
- **Menú *«¿Cómo quieres tu pedido?»* estilo Walmart + Mapa GPS estilo Rappi/Dino:** mapa de Barinas con tiles de calles Google/OSM, botón GPS con geocodificación inversa (Nominatim), zonas rápidas y **pines con los logos reales de los 3 hipermercados** (incluyendo Mega Market en Av. Cuatricentenaria). Al elegir **Retiro en tienda**, el mapa GPS se oculta por completo y muestra las 3 sedes seleccionables.
- **Tasa BCV oficial auto-actualizable:** consulta en vivo la tasa oficial del BCV (`ve.dolarapi.com/v1/dolares/oficial`) con respaldo automatizado mediante GitHub Actions (`scripts/sync_live.py` → `assets/data/live.json`) dos veces al día.
- **Carrito inteligente con descuento atómico de inventario (`EP · FM · MM`):** enrutamiento por cercanía (Haversine) al hipermercado más cercano con stock completo, descuento instantáneo al confirmar pedido (`0` → `Agotado` en tiempo real vía `BroadcastChannel`), despacho directo a WhatsApp y soporte para **Pago Móvil (BCV), Cashea, Efectivo USD y Punto de Venta**.
- **Cuentas de usuario con correo electrónico:** registro/inicio de sesión por email, direcciones guardadas, historial y botón **Repetir pedido** con re-validación de stock.
- **Panel de Administración (`admin.html`) y Activaciones (`activaciones.html`):** gestión de inventario/CSV, pedidos con reposición automática al cancelar, botón de sincronización BCV en vivo y pre-registro para marcas/promotores.

## Pasar de Modo Piloto Local a Producción (Supabase)
1. Crea un proyecto en [Supabase](https://supabase.com).
2. Ejecuta [`supabase/schema.sql`](./supabase/schema.sql) en el SQL Editor (crea tablas, índices, RLS estricto por sede/usuario, trigger de perfiles y los RPCs atómicos `create_order_with_proximity_routing` y `cancel_order_and_restore_stock`).
3. Configura `SUPABASE_URL`, `SUPABASE_ANON_KEY` y los 3 números reales de WhatsApp (`whatsappE164`) en [`assets/config.js`](./assets/config.js) (nunca pongas la `service_role` key en el frontend).
