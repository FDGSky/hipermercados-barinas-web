-- ============================================================================
-- Plataforma E-Commerce Multitienda (Co-branding puro):
-- Hipermercado El Placer · Hipermercado Fresh Market · Inversiones Mega Market
-- Schema PostgreSQL / Supabase con inventario en vivo, enrutamiento por
-- cercanía (Haversine), descuento atómico anti-sobreventa, activaciones en
-- tienda y Row-Level Security estricto por sede.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. TIENDAS ALIADAS (3 socios independientes)
create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null, -- 'el-placer' | 'fresh-market' | 'megamarket'
  name text not null,
  instagram_handle text,
  whatsapp_e164 text not null, -- Solo dígitos con código país, ej: '584140000000'
  address_text text not null,
  sector text,
  plus_code text,
  lat double precision,
  lng double precision,
  max_delivery_km numeric(6,2) not null default 15.00,
  hours_text text,
  logo_url text,
  brand_color text default '#2D6A14',
  payment_methods jsonb not null default '["Pago Móvil (BCV)","Cashea","Efectivo USD","Punto de Venta"]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. CATEGORÍAS Y CATÁLOGO MAESTRO DE PRODUCTOS
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  sort_order int not null default 0,
  is_active boolean not null default true
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  barcode text unique,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  brand text,
  presentation text,
  description text,
  unit_type text not null default 'unit' check (unit_type in ('unit', 'kg')),
  min_step numeric(10,3) not null default 1,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_category on public.products(category_id);
create index if not exists idx_products_name on public.products using gin (to_tsvector('spanish', coalesce(name,'') || ' ' || coalesce(brand,'')));

-- 3. INVENTARIO Y PRECIO INDEPENDIENTE POR SEDE
create table if not exists public.store_inventory (
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  price_usd numeric(10,2) not null check (price_usd >= 0),
  promo_price_usd numeric(10,2) check (promo_price_usd is null or promo_price_usd >= 0),
  stock_qty numeric(12,3) not null default 0 check (stock_qty >= 0),
  reserved_qty numeric(12,3) not null default 0 check (reserved_qty >= 0),
  low_stock_threshold numeric(10,3) not null default 5,
  available_qty numeric(12,3) generated always as (greatest(stock_qty - reserved_qty, 0)) stored,
  in_stock boolean generated always as ((stock_qty - reserved_qty) > 0) stored,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (store_id, product_id)
);

create index if not exists idx_inventory_product_instock on public.store_inventory(product_id, in_stock);

-- 4. TASA BCV / CONFIGURACIÓN COMERCIAL
create table if not exists public.exchange_rates (
  id bigserial primary key,
  currency text not null default 'USD_VES_BCV',
  rate numeric(12,4) not null check (rate > 0),
  effective_at timestamptz not null default now()
);

-- 5. PERFILES DE USUARIO (Supabase Auth por Email) Y DIRECCIONES
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  role text not null default 'customer' check (role in ('customer', 'store_staff', 'super_admin')),
  staff_store_id uuid references public.stores(id) on delete set null,
  preferred_store_id uuid references public.stores(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    'customer'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table if not exists public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Casa',
  sector text not null,
  address_text text not null,
  reference_note text,
  lat double precision not null,
  lng double precision not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_addresses_user on public.user_addresses(user_id);

-- 6. PEDIDOS, ITEMS Y AUDITORÍA DE MOVIMIENTOS DE STOCK
create sequence if not exists public.order_number_seq start 1001;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null default ('HB-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.order_number_seq')::text, 5, '0')),
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  customer_phone text not null,
  assigned_store_id uuid not null references public.stores(id),
  fulfillment_mode text not null default 'delivery' check (fulfillment_mode in ('delivery', 'pickup')),
  routing_reason text not null default 'nearest_full_stock',
  distance_km numeric(8,2),
  delivery_sector text,
  delivery_address text,
  delivery_lat double precision,
  delivery_lng double precision,
  payment_method text not null,
  notes text,
  subtotal_usd numeric(12,2) not null check (subtotal_usd >= 0),
  bcv_rate numeric(12,4),
  total_bs numeric(16,2),
  status text not null default 'pending_whatsapp' check (
    status in ('pending_whatsapp', 'confirmed', 'preparing', 'dispatched', 'delivered', 'cancelled', 'expired')
  ),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  product_name_snapshot text not null,
  unit_type_snapshot text not null,
  qty numeric(10,3) not null check (qty > 0),
  unit_price_usd numeric(10,2) not null check (unit_price_usd >= 0),
  line_total_usd numeric(12,2) not null check (line_total_usd >= 0)
);

create table if not exists public.stock_movements (
  id bigserial primary key,
  store_id uuid not null references public.stores(id),
  product_id uuid not null references public.products(id),
  order_id uuid references public.orders(id) on delete set null,
  delta_qty numeric(12,3) not null,
  reason text not null check (reason in ('order_created', 'order_cancelled', 'order_expired', 'pos_sync', 'manual_adjust')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 7. SOLICITUDES DE ACTIVACIONES Y DEGUSTACIONES EN TIENDA (PROMOTORES / MARCAS)
create table if not exists public.activation_requests (
  id uuid primary key default gen_random_uuid(),
  store_slug text not null,
  activity_date date not null,
  schedule_text text not null,
  brand_name text not null,
  supervisor_name text not null,
  supervisor_phone text not null,
  promoter_name text not null,
  promoter_phone text not null,
  notes text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

-- 8. FUNCIÓN HAVERSINE (KM) EN POSTGRESQL
create or replace function public.haversine_km(
  lat1 double precision, lon1 double precision,
  lat2 double precision, lon2 double precision
) returns double precision
language sql immutable
as $$
  select 6371.0 * 2.0 * asin(
    sqrt(
      power(sin(radians((lat2 - lat1) / 2.0)), 2) +
      cos(radians(lat1)) * cos(radians(lat2)) *
      power(sin(radians((lon2 - lon1) / 2.0)), 2)
    )
  );
$$;

-- 9. RPC ATÓMICO: ENRUTAMIENTO POR CERCANÍA + DESCUENTO DE STOCK ANTI-SOBREVENTA
create or replace function public.create_order_with_proximity_routing(
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_fulfillment_mode text,
  p_user_lat double precision,
  p_user_lng double precision,
  p_delivery_sector text,
  p_delivery_address text,
  p_payment_method text,
  p_notes text,
  p_items jsonb,
  p_forced_store_id uuid default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_store record;
  v_chosen_store record;
  v_item record;
  v_inv record;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_bcv numeric(12,4);
  v_total_bs numeric(16,2);
  v_item_count int;
  v_avail_count int;
  v_unit_price numeric(10,2);
  v_line_total numeric(12,2);
  v_caller uuid := auth.uid();
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío.';
  end if;

  select count(*) into v_item_count
  from jsonb_to_recordset(p_items) as x(product_id uuid, qty numeric);

  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(product_id uuid, qty numeric)
    where x.product_id is null or x.qty is null or x.qty <= 0 or x.qty > 500
  ) then
    raise exception 'Cantidad inválida en el carrito.';
  end if;

  for v_store in
    select
      s.id, s.slug, s.name, s.whatsapp_e164, s.address_text,
      case
        when p_user_lat is not null and p_user_lng is not null and s.lat is not null and s.lng is not null
        then round(public.haversine_km(p_user_lat, p_user_lng, s.lat, s.lng)::numeric, 2)
        else 999.99
      end as dist_km,
      s.max_delivery_km
    from public.stores s
    where s.is_active = true
      and (p_forced_store_id is null or s.id = p_forced_store_id)
    order by dist_km asc, s.name asc
  loop
    if p_fulfillment_mode = 'delivery' and p_user_lat is not null and v_store.dist_km > v_store.max_delivery_km then
      continue;
    end if;

    select count(*) into v_avail_count
    from (
      select si.product_id
      from public.store_inventory si
      join jsonb_to_recordset(p_items) as req(product_id uuid, qty numeric)
        on req.product_id = si.product_id
      where si.store_id = v_store.id
        and si.is_active = true
        and (si.stock_qty - si.reserved_qty) >= req.qty
      order by si.product_id
      for update
    ) locked_rows;

    if v_avail_count = v_item_count then
      v_chosen_store := v_store;
      exit;
    end if;
  end loop;

  if v_chosen_store is null then
    return jsonb_build_object(
      'ok', false,
      'error', 'PARTIAL_OR_OUT_OF_STOCK',
      'message', 'Ninguna sede individual cuenta con stock completo para todos los productos del carrito.'
    );
  end if;

  select rate into v_bcv from public.exchange_rates order by effective_at desc limit 1;

  insert into public.orders (
    user_id, customer_name, customer_email, customer_phone,
    assigned_store_id, fulfillment_mode, routing_reason, distance_km,
    delivery_sector, delivery_address, delivery_lat, delivery_lng,
    payment_method, notes, subtotal_usd, bcv_rate, total_bs, status
  )
  values (
    v_caller, trim(p_customer_name), trim(p_customer_email), trim(p_customer_phone),
    v_chosen_store.id, p_fulfillment_mode,
    case when p_forced_store_id is not null then 'customer_selected_store' else 'nearest_full_stock' end,
    case when v_chosen_store.dist_km < 900 then v_chosen_store.dist_km else null end,
    p_delivery_sector, p_delivery_address, p_user_lat, p_user_lng,
    p_payment_method, p_notes, 0, v_bcv, 0, 'pending_whatsapp'
  )
  returning id, order_number into v_order_id, v_order_number;

  for v_item in
    select req.product_id, req.qty, p.name as product_name, p.unit_type
    from jsonb_to_recordset(p_items) as req(product_id uuid, qty numeric)
    join public.products p on p.id = req.product_id
    order by req.product_id
  loop
    select * into v_inv
    from public.store_inventory
    where store_id = v_chosen_store.id and product_id = v_item.product_id
    for update;

    if (v_inv.stock_qty - v_inv.reserved_qty) < v_item.qty then
      raise exception 'Stock insuficiente para %', v_item.product_name;
    end if;

    v_unit_price := coalesce(v_inv.promo_price_usd, v_inv.price_usd);
    v_line_total := round((v_unit_price * v_item.qty)::numeric, 2);
    v_subtotal := v_subtotal + v_line_total;

    update public.store_inventory
    set stock_qty = stock_qty - v_item.qty,
        updated_at = now()
    where store_id = v_chosen_store.id and product_id = v_item.product_id;

    insert into public.order_items (
      order_id, product_id, product_name_snapshot, unit_type_snapshot,
      qty, unit_price_usd, line_total_usd
    )
    values (
      v_order_id, v_item.product_id, v_item.product_name, v_item.unit_type,
      v_item.qty, v_unit_price, v_line_total
    );

    insert into public.stock_movements (store_id, product_id, order_id, delta_qty, reason, created_by)
    values (v_chosen_store.id, v_item.product_id, v_order_id, -v_item.qty, 'order_created', v_caller);
  end loop;

  v_total_bs := case when v_bcv is not null then round((v_subtotal * v_bcv)::numeric, 2) else null end;

  update public.orders
  set subtotal_usd = v_subtotal,
      total_bs = v_total_bs,
      updated_at = now()
  where id = v_order_id;

  return jsonb_build_object(
    'ok', true,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'assigned_store', jsonb_build_object(
      'id', v_chosen_store.id,
      'slug', v_chosen_store.slug,
      'name', v_chosen_store.name,
      'whatsapp_e164', v_chosen_store.whatsapp_e164,
      'address_text', v_chosen_store.address_text,
      'distance_km', v_chosen_store.dist_km
    ),
    'subtotal_usd', v_subtotal,
    'bcv_rate', v_bcv,
    'total_bs', v_total_bs
  );
end;
$$;

-- 10. RPC ATÓMICO: CANCELAR PEDIDO Y DEVOLVER STOCK
create or replace function public.cancel_order_and_restore_stock(
  p_order_id uuid,
  p_reason text default 'order_cancelled'
)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  v_order record;
  v_item record;
  v_profile record;
begin
  select * into v_profile from public.user_profiles where id = auth.uid();
  select * into v_order from public.orders where id = p_order_id for update;

  if v_order is null then
    raise exception 'Pedido no encontrado.';
  end if;

  if v_profile is null or not (
    v_profile.role = 'super_admin' or
    (v_profile.role = 'store_staff' and v_profile.staff_store_id = v_order.assigned_store_id)
  ) then
    raise exception 'No autorizado para cancelar este pedido.';
  end if;

  if v_order.status in ('cancelled', 'expired', 'delivered') then
    return false;
  end if;

  for v_item in select * from public.order_items where order_id = p_order_id loop
    update public.store_inventory
    set stock_qty = stock_qty + v_item.qty,
        updated_at = now()
    where store_id = v_order.assigned_store_id and product_id = v_item.product_id;

    insert into public.stock_movements (store_id, product_id, order_id, delta_qty, reason, created_by)
    values (v_order.assigned_store_id, v_item.product_id, p_order_id, v_item.qty,
            case when p_reason = 'order_expired' then 'order_expired' else 'order_cancelled' end,
            auth.uid());
  end loop;

  update public.orders
  set status = case when p_reason = 'order_expired' then 'expired' else 'cancelled' end,
      updated_at = now()
  where id = p_order_id;

  return true;
end;
$$;

-- 11. ROW-LEVEL SECURITY
alter table public.stores enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.store_inventory enable row level security;
alter table public.exchange_rates enable row level security;
alter table public.user_profiles enable row level security;
alter table public.user_addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.stock_movements enable row level security;
alter table public.activation_requests enable row level security;

create policy "Public read active stores" on public.stores for select using (is_active = true);
create policy "Public read categories" on public.categories for select using (is_active = true);
create policy "Public read active products" on public.products for select using (is_active = true);
create policy "Public read active inventory" on public.store_inventory for select using (is_active = true);
create policy "Public read exchange rates" on public.exchange_rates for select using (true);
create policy "Public submit activation requests" on public.activation_requests for insert with check (true);

create policy "Users read own profile" on public.user_profiles for select using (auth.uid() = id);
create policy "Users update own safe fields" on public.user_profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select role from public.user_profiles where id = auth.uid())
    and staff_store_id is not distinct from (select staff_store_id from public.user_profiles where id = auth.uid())
  );

create policy "Users manage own addresses" on public.user_addresses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "Orders read scoped" on public.orders for select using (
  auth.uid() = user_id
  or exists (
    select 1 from public.user_profiles up
    where up.id = auth.uid()
      and (up.role = 'super_admin' or (up.role = 'store_staff' and up.staff_store_id = orders.assigned_store_id))
  )
);

create policy "Order items read scoped" on public.order_items for select using (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and (
        o.user_id = auth.uid()
        or exists (
          select 1 from public.user_profiles up
          where up.id = auth.uid()
            and (up.role = 'super_admin' or (up.role = 'store_staff' and up.staff_store_id = o.assigned_store_id))
        )
      )
  )
);

create policy "Store staff manage own inventory" on public.store_inventory
  for all using (
    exists (
      select 1 from public.user_profiles up
      where up.id = auth.uid()
        and (up.role = 'super_admin' or (up.role = 'store_staff' and up.staff_store_id = store_inventory.store_id))
    )
  );

create policy "Staff read activations" on public.activation_requests
  for select using (
    exists (
      select 1 from public.user_profiles up
      where up.id = auth.uid() and up.role in ('store_staff', 'super_admin')
    )
  );

-- 12. SEMILLA INICIAL DE LAS 3 SEDES VERIFICADAS EN BARINAS
insert into public.stores (slug, name, instagram_handle, whatsapp_e164, address_text, sector, plus_code, lat, lng, hours_text)
values
  ('el-placer', 'Hipermercado El Placer', '@hipermercadoelplacer', '580000000001',
   'Av. Los Andes, Centro Empresarial Atef, PB, Sector Alto Barinas Norte, Barinas', 'Alto Barinas Norte',
   '67WFJP8X+V6F', 8.617188, -70.251953, 'Lun a Dom · 8:00 a.m. a 10:00 p.m.'),
  ('fresh-market', 'Hipermercado Fresh Market', '@hipermercadofreshmarket', '580000000002',
   'Parroquia Alto Barinas (zona Av. Universidad / Alto Barinas Sur), Barinas', 'Alto Barinas Sur',
   '67WFJQ43+PPM', 8.606837, -70.245703, 'Lun a Dom · 8:00 a.m. a 9:30 p.m.'),
  ('megamarket', 'Inversiones Mega Market', '@inversionesmegamarket', '580000000003',
   'Av. Cuatricentenaria, al lado de Makro, Urb. Barinas Primero, Barinas', 'Av. Cuatricentenaria',
   'Al lado de Makro Barinas', 8.634621, -70.230492, 'Lun a Dom · 8:00 a.m. a 9:00 p.m.')
on conflict (slug) do nothing;
