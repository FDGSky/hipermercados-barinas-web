# El Placer · Fresh Market · Mega Market — Plataforma E-Commerce Multitienda (Barinas)

Portal web en **Co-branding puro** para los 3 hipermercados socios en Barinas, Venezuela:
- **Hipermercado El Placer C.A.** (`@hipermercadoelplacer` · Alto Barinas Norte)
- **Hipermercado Fresh Market C.A.** (`@hipermercadofreshmarket` · Alto Barinas Sur)
- **Inversiones Mega Market** (`@inversionesmegamarket` · Av. Cuatricentenaria)

## Funcionalidades incluidas
- **Catálogo unificado con inventario independiente por sede (`EP · FM · MM`):** al confirmar un pedido se descuenta el stock atómicamente y cualquier producto en `0` cambia automáticamente a **`Agotado`** en tiempo real (incluso entre pestañas abiertas vía `BroadcastChannel` en modo piloto, o Supabase Realtime en producción).
- **Centralización de ubicación y enrutamiento por cercanía (Haversine):** mapa interactivo de Barinas (Leaflet + OpenStreetMap), botón GPS con fallback amigable y selector de sectores de Barinas. Si las 3 sedes tienen el carrito completo, asigna automáticamente la más cercana; si la más cercana no tiene un producto, salta a la siguiente más cercana con stock completo (o muestra el desglose parcial sin romper el flujo).
- **Despacho directo a WhatsApp por sede:** genera ticket estructurado con número de pedido, pin de Google Maps, productos, total en USD y referencia en Bs (BCV) dirigido al número de WhatsApp de la sede ganadora.
- **Cuentas de usuario con correo electrónico:** registro/inicio de sesión por email, direcciones guardadas en Barinas, historial de pedidos y botón **Repetir pedido** con re-validación de stock.
- **Panel de Administración por Sede (`admin.html`):** ajuste rápido de stock, marcar `Agotado`, importación/exportación CSV para sincronizar con el POS, gestión/cancelación de pedidos con reposición automática de stock y configuración de WhatsApp/tasa BCV.
- **Activaciones y Degustaciones (`activaciones.html`):** formulario de pre-registro para marcas y promotores conectado a la bandeja de `admin.html`.

## Pasar de Modo Piloto Local a Producción (Supabase)
1. Crea un proyecto en [Supabase](https://supabase.com).
2. Ejecuta [`supabase/schema.sql`](./supabase/schema.sql) en el SQL Editor (crea tablas, índices, RLS estricto por sede/usuario, trigger de perfiles y los RPCs atómicos `create_order_with_proximity_routing` y `cancel_order_and_restore_stock`).
3. Configura `SUPABASE_URL`, `SUPABASE_ANON_KEY` y los 3 números reales de WhatsApp (`whatsappE164`) en [`assets/config.js`](./assets/config.js) (nunca pongas la `service_role` key en el frontend).
