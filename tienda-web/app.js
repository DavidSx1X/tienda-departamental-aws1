/* =========================================================================
   Almacenes Victoria — aplicación web de la tienda (proyecto académico)
   Modo API: usa el gateway de AWS a través de servidor_tienda.py
     catálogo  -> /api/catalogo   (MongoDB + caché Redis)
     carrito   -> /api/carrito    (Redis: sesiones y carritos)
     órdenes   -> /api/ordenes    (PostgreSQL: inventario, órdenes, historial)
   Modo demo: mismos datos semilla en el navegador (si AWS no responde).
   Los datos de tarjeta del pago simulado NUNCA se envían ni se guardan.
   ========================================================================= */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const vista = $('#vista');
  const fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
  const dinero = (n) => fmt.format(Number(n) || 0);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const guardar = (zona, k, v) => { try { zona.setItem(k, JSON.stringify(v)); } catch (e) { /* almacenamiento no disponible */ } };
  const leer = (zona, k, d) => { try { const v = zona.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const ses = window.sessionStorage, loc = window.localStorage;

  // ------------------------------------------------------------------ estado
  const E = {
    modo: 'api',
    sesion: leer(ses, 'av_sesion', null),           // { token, cliente: {cliente_id, nombre, email} }
    invitado: leer(ses, 'av_carrito_invitado', []), // [{ sku, cantidad }] antes de iniciar sesión
    articulos: 0,
    categorias: [],
    inventario: {},
    productos: {},                                   // caché local por SKU (solo para pintar)
    filtros: { categoria: '', q: '', precio_min: '', precio_max: '', orden: 'relevancia' },
    recibo: null,
  };

  // ------------------------------------------------------------------ API real (gateway de AWS)
  async function http(metodo, ruta, cuerpo) {
    const h = { 'Content-Type': 'application/json' };
    if (E.sesion && E.sesion.token) h.Authorization = 'Bearer ' + E.sesion.token;
    try {
      const r = await fetch('/api' + ruta, { method: metodo, headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
      let data = null; try { data = await r.json(); } catch (e) { /* sin cuerpo */ }
      if (r.status === 401 && E.sesion && ruta.startsWith('/carrito/carrito')) sesionExpirada();
      return { ok: r.ok, status: r.status, data, xcache: r.headers.get('X-Cache') };
    } catch (e) {
      return { ok: false, status: 0, data: { error: { codigo: 'SIN_CONEXION', mensaje: 'No hay conexión con el servidor de la tienda.' } } };
    }
  }
  const msg = (r) => (r && r.data && r.data.error && r.data.error.mensaje) || `Ocurrió un error (HTTP ${r ? r.status : '?'}).`;
  const fallo = (r) => { const e = new Error(msg(r)); e.r = r; throw e; };

  const API = {
    async categorias() { const r = await http('GET', '/catalogo/categorias'); return r.ok ? r.data : []; },
    async productos(f) {
      const p = new URLSearchParams({ por_pagina: '100' });
      if (f.categoria) p.set('categoria', f.categoria);
      if (f.q) p.set('q', f.q);
      if (f.precio_min) p.set('precio_min', f.precio_min);
      if (f.precio_max) p.set('precio_max', f.precio_max);
      const r = await http('GET', '/catalogo/productos?' + p); if (!r.ok) fallo(r);
      return { lista: r.data.productos, total: r.data.total, cache: r.xcache };
    },
    async producto(sku) { const r = await http('GET', '/catalogo/productos/' + encodeURIComponent(sku)); if (!r.ok) fallo(r); return { p: r.data, cache: r.xcache }; },
    async inventario() { const r = await http('GET', '/ordenes/inventario'); return r.ok ? Object.fromEntries(r.data.map((x) => [x.sku, x.existencias])) : {}; },
    async resenas(sku) { const r = await http('GET', `/catalogo/productos/${encodeURIComponent(sku)}/resenas`); return r.ok ? r.data.resenas : []; },
    async nuevaResena(sku, d) { const r = await http('POST', `/catalogo/productos/${encodeURIComponent(sku)}/resenas`, d); if (!r.ok) fallo(r); return r.data; },
    async recomendaciones(sku) { const r = await http('GET', `/ordenes/productos/${encodeURIComponent(sku)}/recomendaciones`); return r.ok ? r.data.tambien_compraron : []; },
    async login(email, password) { const r = await http('POST', '/carrito/sesiones', { email, password }); if (!r.ok) fallo(r); return r.data; },
    async registro(d) {
      const r = await http('POST', '/ordenes/clientes', d);
      if (r.status === 404 || r.status === 405) return { noDisponible: true };
      if (!r.ok) fallo(r); return r.data;
    },
    async logout() { await http('DELETE', '/carrito/sesiones'); },
    async carrito() { const r = await http('GET', '/carrito/carrito'); if (!r.ok) fallo(r); return r.data; },
    async agregar(sku, cantidad) { const r = await http('POST', '/carrito/carrito/items', { sku, cantidad }); if (!r.ok) fallo(r); },
    async cambiar(sku, cantidad) { const r = await http('PATCH', '/carrito/carrito/items/' + encodeURIComponent(sku), { cantidad }); if (!r.ok) fallo(r); },
    async quitar(sku) { const r = await http('DELETE', '/carrito/carrito/items/' + encodeURIComponent(sku)); if (!r.ok) fallo(r); },
    async checkout() { const r = await http('POST', '/carrito/carrito/checkout'); if (!r.ok) fallo(r); return r.data.orden; },
    async historial(id) { const r = await http('GET', `/ordenes/clientes/${id}/ordenes`); if (!r.ok) fallo(r); return r.data.ordenes; },
  };

  // ------------------------------------------------------------------ modo demo (mismos datos semilla, en el navegador)
  const DEMO = (function () {
    const base = JSON.parse(JSON.stringify(window.DATOS_DEMO || { categorias: [], productos: [], resenas: [], ordenes: [], clientes: [] }));
    const st = leer(loc, 'av_demo', null) || { inventario: Object.fromEntries(base.productos.map((p) => [p.sku, p.existencias])),
      ordenes: base.ordenes, resenas: base.resenas, clientes: [], carritos: {}, sig: 5 };
    base.productos.forEach((p) => { if (st.inventario[p.sku] === undefined) st.inventario[p.sku] = p.existencias; });
    const persistir = () => guardar(loc, 'av_demo', st);
    const prod = (sku) => base.productos.find((p) => p.sku === sku);
    const clientes = () => base.clientes.concat(st.clientes.map(({ hash, ...c }) => c));
    const pausa = (ms = 120) => new Promise((r) => setTimeout(r, ms));
    const err = (status, mensaje) => fallo({ status, data: { error: { mensaje } } });
    async function sha(t) {
      if (!(window.crypto && crypto.subtle)) return 'x' + t.length;
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
      return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
    }
    const carritoDe = (id) => (st.carritos[id] = st.carritos[id] || {});
    function armar(id) {
      const c = carritoDe(id);
      const renglones = Object.entries(c).sort().map(([sku, cantidad]) => {
        const p = prod(sku); return { sku, cantidad, nombre: p.nombre, precio: Number(p.precio), subtotal: Number(p.precio) * cantidad, existencias: st.inventario[sku] };
      });
      return { renglones, articulos: renglones.reduce((a, x) => a + x.cantidad, 0), total: renglones.reduce((a, x) => a + x.subtotal, 0) };
    }
    return {
      async categorias() { return base.categorias; },
      async productos(f) {
        await pausa();
        const q = norm(f.q);
        const lista = base.productos.filter((p) => (!f.categoria || p.categoria.ruta.includes(f.categoria))
          && (!f.precio_min || Number(p.precio) >= Number(f.precio_min)) && (!f.precio_max || Number(p.precio) <= Number(f.precio_max))
          && (!q || norm(`${p.nombre} ${p.marca} ${p.descripcion || ''}`).includes(q))).sort((a, b) => a.precio - b.precio);
        return { lista, cache: null };
      },
      async producto(sku) { await pausa(); const p = prod(sku); if (!p) err(404, 'El producto no existe.'); return { p: { ...p, existencias: st.inventario[sku] }, cache: null }; },
      async inventario() { return { ...st.inventario }; },
      async resenas(sku) { return st.resenas.filter((r) => r.producto_sku === sku).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))); },
      async nuevaResena(sku, d) {
        if (st.resenas.some((r) => r.producto_sku === sku && r.cliente_id === d.cliente_id)) err(409, 'Este cliente ya registró una reseña para el producto.');
        const r = { producto_sku: sku, ...d, compra_verificada: false, util: 0, fecha: new Date().toISOString() };
        st.resenas.push(r); persistir(); return r;
      },
      async recomendaciones(sku) {
        const cuenta = {};
        st.ordenes.filter((o) => o.renglones.some((x) => x[0] === sku)).forEach((o) => o.renglones.forEach((x) => { if (x[0] !== sku) cuenta[x[0]] = (cuenta[x[0]] || 0) + 1; }));
        return Object.entries(cuenta).map(([s, veces]) => ({ sku: s, veces })).sort((a, b) => b.veces - a.veces || a.sku.localeCompare(b.sku));
      },
      async login(email, password) {
        await pausa(300);
        email = email.trim().toLowerCase();
        const nuevo = st.clientes.find((c) => c.email === email);
        const ok = nuevo ? nuevo.hash === await sha(password) : (base.clientes.some((c) => c.email === email) && password === 'Demo2026!');
        if (!ok) err(401, 'Correo o contraseña incorrectos.');
        const cli = clientes().find((c) => c.email === email);
        return { token: 'demo-' + Math.random().toString(36).slice(2), cliente: cli };
      },
      async registro(d) {
        await pausa(300);
        if (clientes().some((c) => c.email === d.email)) err(409, 'Ya existe una cuenta con ese correo.');
        const c = { cliente_id: 100 + st.clientes.length, nombre: d.nombre, email: d.email, hash: await sha(d.password) };
        st.clientes.push(c); persistir(); return { cliente_id: c.cliente_id, nombre: c.nombre, email: c.email };
      },
      async logout() {},
      async carrito() { return armar(E.sesion.cliente.cliente_id); },
      async agregar(sku, n) { const c = carritoDe(E.sesion.cliente.cliente_id); c[sku] = Math.min(20, (c[sku] || 0) + n); persistir(); },
      async cambiar(sku, n) { const c = carritoDe(E.sesion.cliente.cliente_id); if (n <= 0) delete c[sku]; else c[sku] = n; persistir(); },
      async quitar(sku) { delete carritoDe(E.sesion.cliente.cliente_id)[sku]; persistir(); },
      async checkout() {
        await pausa(600);
        const id = E.sesion.cliente.cliente_id, cart = armar(id);
        if (!cart.renglones.length) err(400, 'El carrito está vacío.');
        const falta = cart.renglones.find((r) => st.inventario[r.sku] < r.cantidad);
        if (falta) err(409, `No hay existencias suficientes de ${falta.sku}. La compra no se registró. El carrito se conservó.`);
        cart.renglones.forEach((r) => { st.inventario[r.sku] -= r.cantidad; });
        const o = { orden_id: st.sig++, cliente_id: id, fecha: new Date().toISOString(), renglones: cart.renglones.map((r) => [r.sku, r.cantidad, r.precio]) };
        st.ordenes.push(o); st.carritos[id] = {}; persistir();
        return { orden_id: o.orden_id, fecha: o.fecha, estado: 'CONFIRMADA', total: cart.total,
          renglones: cart.renglones.map((r) => ({ sku: r.sku, nombre_producto: r.nombre, cantidad: r.cantidad, precio_unitario: r.precio, subtotal: r.subtotal })) };
      },
      async historial(id) {
        return st.ordenes.filter((o) => o.cliente_id === id).sort((a, b) => b.orden_id - a.orden_id).map((o) => ({
          orden_id: o.orden_id, fecha: o.fecha, estado: 'CONFIRMADA', total: o.renglones.reduce((a, x) => a + x[1] * x[2], 0),
          renglones: o.renglones.map(([sku, cantidad, precio]) => ({ sku, nombre: (prod(sku) || {}).nombre || sku, cantidad, precio_unitario: precio, subtotal: cantidad * precio })) }));
      },
      reiniciar() { try { loc.removeItem('av_demo'); } catch (e) { /* nada */ } },
    };
  })();
  const B = () => (E.modo === 'api' ? API : DEMO);

  // ------------------------------------------------------------------ utilidades de interfaz
  function toast(texto, tipo) {
    const t = document.createElement('div'); t.className = 'toast' + (tipo === 'error' ? ' error' : ''); t.textContent = texto;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
  }
  function modal(html) {
    const capa = $('#capa-modal');
    capa.innerHTML = `<div class="modal-fondo"><div class="modal">${html}</div></div>`;
    const cerrar = () => { capa.innerHTML = ''; };
    capa.firstChild.addEventListener('click', (e) => { if (e.target === capa.firstChild || e.target.closest('[data-cerrar]')) cerrar(); });
    return cerrar;
  }
  function pedirSesion(motivo, volver) {
    const textos = {
      pago: ['Inicia sesión para pagar', 'Para confirmar una compra necesitas una cuenta. Tu carrito se conserva: al entrar lo encontrarás igual.'],
      pedidos: ['Inicia sesión para ver tus pedidos', 'Tu historial de compras está ligado a tu cuenta.'],
      resena: ['Inicia sesión para opinar', 'Solo los clientes con cuenta pueden publicar reseñas.'],
    }[motivo] || ['Inicia sesión', 'Necesitas una cuenta para continuar.'];
    modal(`<div class="icono-grande">🔒</div><h3 style="margin:4px 0">${textos[0]}</h3><p style="color:var(--suave);margin:0">${textos[1]}</p>
      <div class="botones"><a class="btn bloque" href="#/acceso?volver=${encodeURIComponent(volver || '')}&motivo=${motivo}" data-cerrar>Iniciar sesión</a>
      <a class="btn sec bloque" href="#/acceso?modo=registro&volver=${encodeURIComponent(volver || '')}&motivo=${motivo}" data-cerrar>Crear cuenta</a>
      <button class="btn linea bloque" data-cerrar>Seguir comprando</button></div>`);
  }
  function sesionExpirada() {
    E.sesion = null; guardar(ses, 'av_sesion', null); pintarCabecera();
    toast('Tu sesión expiró. Vuelve a iniciar sesión.', 'error');
  }
  function estrellas(cal) {
    if (!cal || !cal.total) return '<span class="estrellas" style="color:var(--suave)">Sin reseñas</span>';
    const n = Math.round(cal.promedio);
    return `<span class="estrellas">${'★'.repeat(n)}${'☆'.repeat(5 - n)}<span>${Number(cal.promedio).toFixed(1)} (${cal.total})</span></span>`;
  }
  function etiquetaStock(n) {
    if (n === undefined || n === null) return '';
    if (n <= 0) return '<span class="etq agotado">Agotado</span>';
    if (n === 1) return '<span class="etq pocas">¡Última pieza!</span>';
    if (n <= 3) return `<span class="etq pocas">¡Últimas ${n} piezas!</span>`;
    return '<span class="etq ok">Disponible</span>';
  }
  const descuento = (p) => p.precio_anterior ? Math.round((1 - Number(p.precio) / Number(p.precio_anterior)) * 100) : 0;
  const ETIQUETAS = { eficiencia_energetica: 'Eficiencia energética', garantia_meses: 'Garantía', ram_gb: 'Memoria RAM', talla_mx: 'Talla (MX)',
    diametro_cm: 'Diámetro', apto_induccion: 'Apto para inducción', puertos_hdmi: 'Puertos HDMI', sistema_operativo: 'Sistema operativo',
    despachador_agua: 'Despachador de agua', tipo_carga: 'Tipo de carga', dimensiones_cm: 'Dimensiones', pantalla_pulgadas: 'Pantalla',
    genero: 'Género', resolucion: 'Resolución' };
  function etiquetaAtributo(k) { return ETIQUETAS[k] || (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, ' '); }
  function valorAtributo(k, v) {
    if (typeof v === 'boolean') return v ? 'Sí' : 'No';
    if (Array.isArray(v)) return v.join(', ');
    if (v && typeof v === 'object') {
      if ('valor' in v) return `${v.valor} ${String(v.unidad || '').replace('pies3', 'pies³')}`;
      if ('alto' in v) return `${v.alto} × ${v.ancho} × ${v.fondo} cm (alto × ancho × fondo)`;
      if ('gb' in v) return `${v.tipo || ''} ${v.gb} GB`;
      return Object.entries(v).map(([a, b]) => `${a}: ${b}`).join(', ');
    }
    if (k === 'garantia_meses') return `${v} meses`;
    if (k === 'ram_gb') return `${v} GB`;
    if (k === 'diametro_cm') return `${v} cm`;
    if (k === 'pantalla_pulgadas' || k === 'pulgadas') return `${v}"`;
    return String(v);
  }
  // Foto real si existe (tienda-web/fotos/<SKU>-1.jpg, -2.jpg, -3.jpg o una URL en fotos.js);
  // si no carga, la imagen se quita y queda la ilustración SVG que está debajo.
  const NUM_VISTA = { frente: 0, detalle: 1, ambiente: 2 };
  function urlFoto(p, vista) {
    const lista = (window.FOTOS || {})[p.sku];
    if (lista && lista.length) return lista[NUM_VISTA[vista] % lista.length];
    return `fotos/${encodeURIComponent(p.sku)}-${NUM_VISTA[vista] + 1}.jpg`;
  }
  // Con SOLO_CON_FOTO (fotos.js) la tienda muestra únicamente los productos que tienen foto; los demás
  // siguen en las bases de datos (las pruebas y la colección de Postman los usan), solo no se listan.
  const fotosDe = (p) => (window.FOTOS || {})[p.sku] || [];
  const visible = (p) => !window.SOLO_CON_FOTO || fotosDe(p).length > 0;
  const vistasDe = (p) => fotosDe(p).length ? window.VISTAS.slice(0, Math.min(fotosDe(p).length, window.VISTAS.length)) : window.VISTAS;
  const foto = (p, vista = 'frente') => window.ilustrar(p, vista) +
    `<img class="foto-real" src="${esc(urlFoto(p, vista))}" alt="${esc(p.nombre || p.sku)}" loading="lazy" onerror="this.remove()">`;
  function textoStock(n) {
    if (n === undefined || n === null) return '';
    if (n <= 0) return '<span class="stock-txt agotado">Sin existencias</span>';
    return `<span class="stock-txt ${n <= 3 ? 'pocas' : ''}">${n} ${n === 1 ? 'disponible' : 'disponibles'}</span>`;
  }

  function tarjetaProducto(p) {
    E.productos[p.sku] = Object.assign(E.productos[p.sku] || {}, p);
    const stock = E.inventario[p.sku] ?? p.existencias;
    const d = descuento(p);
    return `<article class="producto-tarjeta">
      <a class="foto" href="#/producto/${encodeURIComponent(p.sku)}" aria-label="${esc(p.nombre)}">${foto(p)}
        <div class="etiquetas-foto">${d > 0 ? `<span class="etq descuento">-${d}%</span>` : ''}${etiquetaStock(stock)}</div></a>
      <div class="info">
        <span class="marca">${esc(p.marca || '')}</span>
        <a class="nombre" href="#/producto/${encodeURIComponent(p.sku)}">${esc(p.nombre)}</a>
        ${estrellas(p.calificacion)}
        <div><span class="precio">${dinero(p.precio)}</span>${p.precio_anterior ? `<span class="precio-ant">${dinero(p.precio_anterior)}</span>` : ''}</div>
        ${textoStock(stock)}
        <button class="btn sec" data-agregar="${esc(p.sku)}" ${stock === 0 ? 'disabled' : ''}>${stock === 0 ? 'Agotado' : 'Agregar al carrito'}</button>
      </div></article>`;
  }

  // ------------------------------------------------------------------ carrito (invitado o en Redis)
  async function verCarrito() {
    if (E.sesion) return B().carrito();
    const renglones = [];
    for (const it of E.invitado) {
      let p = E.productos[it.sku];
      if (!p || p.precio === undefined) { try { p = (await B().producto(it.sku)).p; E.productos[it.sku] = p; } catch (e) { continue; } }
      renglones.push({ sku: it.sku, cantidad: it.cantidad, nombre: p.nombre, precio: Number(p.precio), subtotal: Number(p.precio) * it.cantidad, existencias: E.inventario[it.sku] ?? p.existencias });
    }
    return { renglones, articulos: renglones.reduce((a, x) => a + x.cantidad, 0), total: renglones.reduce((a, x) => a + x.subtotal, 0) };
  }
  async function agregarAlCarrito(sku, cantidad = 1) {
    try {
      if (E.sesion) await B().agregar(sku, cantidad);
      else {
        const it = E.invitado.find((x) => x.sku === sku);
        if (it) it.cantidad = Math.min(20, it.cantidad + cantidad); else E.invitado.push({ sku, cantidad });
        guardar(ses, 'av_carrito_invitado', E.invitado);
      }
      toast(E.sesion ? 'Agregado a tu carrito' : 'Agregado. Inicia sesión antes de pagar.');
      actualizarBurbuja();
    } catch (e) { toast(e.message, 'error'); }
  }
  async function cambiarCantidad(sku, cantidad) {
    if (E.sesion) { try { await B().cambiar(sku, cantidad); } catch (e) { toast(e.message, 'error'); } }
    else {
      E.invitado = E.invitado.map((x) => (x.sku === sku ? { ...x, cantidad } : x)).filter((x) => x.cantidad > 0);
      guardar(ses, 'av_carrito_invitado', E.invitado);
    }
  }
  async function quitarDelCarrito(sku) {
    if (E.sesion) { try { await B().quitar(sku); } catch (e) { toast(e.message, 'error'); } }
    else { E.invitado = E.invitado.filter((x) => x.sku !== sku); guardar(ses, 'av_carrito_invitado', E.invitado); }
  }
  async function actualizarBurbuja() {
    let n = 0;
    if (E.sesion) { try { n = (await B().carrito()).articulos; } catch (e) { n = 0; } }
    else n = E.invitado.reduce((a, x) => a + x.cantidad, 0);
    E.articulos = n;
    ['#burbuja', '#burbuja2'].forEach((s) => { const b = $(s); b.textContent = n; b.classList.toggle('oculto', !n); });
  }
  async function fusionarCarritoInvitado() {
    for (const it of E.invitado) { try { await B().agregar(it.sku, it.cantidad); } catch (e) { toast(`${it.sku}: ${e.message}`, 'error'); } }
    E.invitado = []; guardar(ses, 'av_carrito_invitado', []);
  }

  // ------------------------------------------------------------------ cabecera y navegación
  function pintarCabecera() {
    $('#txt-cuenta').textContent = E.sesion ? E.sesion.cliente.nombre.split(' ')[0] : 'Ingresar';
    $('#aviso-modo').innerHTML = E.modo === 'demo' ? ' · <b>Modo demo</b>: sin conexión a AWS, datos guardados en este navegador.' : '';
    const raiz = E.categorias.filter((c) => !c.padre);
    $('#barra-cat').innerHTML = `<button class="chip ${!E.filtros.categoria ? 'activo' : ''}" data-cat="">Todo</button>` +
      raiz.map((c) => `<button class="chip ${E.filtros.categoria === c.slug ? 'activo' : ''}" data-cat="${esc(c.slug)}">${esc(c.nombre)}</button>`).join('');
  }
  document.addEventListener('click', (e) => {
    const cat = e.target.closest('[data-cat]');
    if (cat) { E.filtros.categoria = cat.dataset.cat; E.filtros.q = ''; $('#q').value = ''; if (location.hash.replace('#', '') !== '/') location.hash = '/'; else render(); return; }
    const ag = e.target.closest('[data-agregar]');
    if (ag) { agregarAlCarrito(ag.dataset.agregar, 1); }
  });
  $('#form-buscar').addEventListener('submit', (e) => {
    e.preventDefault(); E.filtros.q = $('#q').value.trim(); E.filtros.categoria = '';
    if (location.hash.replace('#', '') !== '/') location.hash = '/'; else render();
  });

  // ------------------------------------------------------------------ vistas
  async function vistaInicio() {
    const f = E.filtros;
    const demo = (window.DATOS_DEMO || {}).productos || [];
    const destacados = ['REF-LG-GT32', 'TV-SAM-55CU'].map((s) => E.productos[s] || demo.find((p) => p.sku === s)).filter(Boolean);
    vista.innerHTML = `
      ${!f.q && !f.categoria ? `<section class="hero"><div><h1>Todo para tu hogar, en un solo lugar</h1>
        <p>Línea blanca, electrónica, ropa y más, con existencias en tiempo real y envío a todo Tamaulipas.</p>
        <a class="btn" href="#/producto/REF-LG-GT32">Ver oferta del refrigerador</a></div>
        <div class="hero-ilus">${destacados.map((p) => `<div>${foto(p, 'frente')}</div>`).join('')}</div></section>` : ''}
      <button class="btn linea bloque solo-movil" id="ver-filtros" style="margin-bottom:12px">Filtrar y ordenar</button>
      <div class="catalogo">
        <aside class="tarjeta filtros" id="filtros" aria-label="Filtros">
          <h3 class="solo-escritorio">Categorías</h3><div class="lista-cat solo-escritorio" id="lista-cat"></div>
          <h3 style="margin-top:16px">Precio</h3>
          <div class="rango"><div><label for="pmin">Mínimo</label><input id="pmin" type="number" min="0" step="100" placeholder="$0" value="${esc(f.precio_min)}"></div>
          <div><label for="pmax">Máximo</label><input id="pmax" type="number" min="0" step="100" placeholder="Sin límite" value="${esc(f.precio_max)}"></div></div>
          <label for="orden">Ordenar por</label>
          <select id="orden"><option value="relevancia">Precio: menor a mayor</option><option value="precio_desc">Precio: mayor a menor</option><option value="calificacion">Mejor calificados</option><option value="descuento">Mayor descuento</option></select>
          <button class="btn bloque" id="aplicar" style="margin-top:14px">Aplicar filtros</button>
          <button class="btn linea bloque" id="limpiar" style="margin-top:8px">Limpiar filtros</button>
        </aside>
        <section><div class="barra-resultados"><h2 class="titulo-seccion" style="margin:0" id="titulo-res">Productos</h2><span class="nota" id="nota-res"></span></div>
          <div class="rejilla" id="rejilla"><div class="vacio">Cargando productos…</div></div></section>
      </div>`;
    $('#orden').value = f.orden;
    $('#ver-filtros').onclick = () => $('#filtros').classList.toggle('abierto');
    const hijos = (p) => E.categorias.filter((c) => c.padre === p);
    $('#lista-cat').innerHTML = `<button data-cat="" class="${!f.categoria ? 'activo' : ''}">Todas</button>` + E.categorias.filter((c) => !c.padre).map((c) =>
      `<button data-cat="${esc(c.slug)}" class="${f.categoria === c.slug ? 'activo' : ''}">${esc(c.nombre)}</button>` +
      hijos(c.slug).map((h) => `<button data-cat="${esc(h.slug)}" class="hija ${f.categoria === h.slug ? 'activo' : ''}">${esc(h.nombre)}</button>`).join('')).join('');
    $('#aplicar').onclick = () => { f.precio_min = $('#pmin').value; f.precio_max = $('#pmax').value; f.orden = $('#orden').value; render(); };
    $('#limpiar').onclick = () => { Object.assign(f, { categoria: '', q: '', precio_min: '', precio_max: '', orden: 'relevancia' }); $('#q').value = ''; render(); };
    try {
      const { lista, total, cache } = await B().productos(f);
      const orden = { precio_desc: (a, b) => b.precio - a.precio, calificacion: (a, b) => ((b.calificacion || {}).promedio || 0) - ((a.calificacion || {}).promedio || 0),
        descuento: (a, b) => descuento(b) - descuento(a), relevancia: (a, b) => a.precio - b.precio }[f.orden];
      const res = lista.filter(visible).sort(orden);
      const cat = E.categorias.find((c) => c.slug === f.categoria);
      $('#titulo-res').textContent = f.q ? `Resultados para “${f.q}”` : (cat ? cat.nombre : 'Todos los productos');
      const n = window.SOLO_CON_FOTO ? res.length : Math.max(res.length, total || 0);
      $('#nota-res').textContent = `${n} producto${n === 1 ? '' : 's'}${n > res.length ? ` (se muestran ${res.length})` : ''}` + (cache ? ` · catálogo: X-Cache ${cache}` : '');
      $('#rejilla').innerHTML = res.length ? res.map(tarjetaProducto).join('') : '<div class="vacio">No encontramos productos con esos filtros.</div>';
    } catch (e) { $('#rejilla').innerHTML = `<div class="vacio">No se pudo cargar el catálogo: ${esc(e.message)}</div>`; }
  }

  async function vistaCategorias() {
    vista.innerHTML = `<h1 class="titulo-seccion">Categorías</h1><div class="rejilla">${E.categorias.filter((c) => !c.padre).map((c) => {
      const ej = Object.values(E.productos).concat((window.DATOS_DEMO || {}).productos || []).find((p) => p.categoria && p.categoria.ruta.includes(c.slug) && visible(p));
      return `<button class="producto-tarjeta" data-cat="${esc(c.slug)}" style="border:1px solid var(--borde);padding:0;text-align:left">
        <div class="foto">${ej ? foto(ej, fotosDe(ej).length ? 'frente' : 'ambiente') : ''}</div><div class="info"><b>${esc(c.nombre)}</b>
        <span class="marca">${E.categorias.filter((h) => h.padre === c.slug).map((h) => esc(h.nombre)).join(' · ') || 'Ver todo'}</span></div></button>`;
    }).join('')}</div>`;
  }

  async function vistaProducto(sku) {
    vista.innerHTML = '<div class="vacio">Cargando producto…</div>';
    let p, cache;
    try { ({ p, cache } = await B().producto(sku)); } catch (e) { vista.innerHTML = `<div class="vacio">${esc(e.message)}<br><br><a class="btn" href="#/">Volver al catálogo</a></div>`; return; }
    E.productos[sku] = p;
    const stock = p.existencias;
    const d = descuento(p);
    let cant = 1;
    vista.innerHTML = `
      <p style="margin:0 0 12px"><a class="enlace" href="#/">← Catálogo</a> <span style="color:var(--suave)">/ ${esc((E.categorias.find((c) => c.slug === p.categoria.slug) || {}).nombre || p.categoria.nombre)}</span></p>
      <div class="detalle">
        <section class="galeria" aria-label="Fotos del producto">
          <div class="galeria-principal" id="gal">
            <div class="vistas" id="vistas">${vistasDe(p).map((v) => `<div>${foto(p, v.id)}</div>`).join('')}</div>
            <button class="flecha izq" id="ant" aria-label="Foto anterior">‹</button><button class="flecha der" id="sig" aria-label="Foto siguiente">›</button>
            <div class="puntos" id="puntos">${vistasDe(p).map((_, i) => `<span class="${i ? '' : 'activo'}"></span>`).join('')}</div>
          </div>
          <div class="miniaturas" id="minis">${vistasDe(p).map((v, i) => `<button class="${i ? '' : 'activo'}" data-i="${i}" aria-label="${v.nombre}">${foto(p, v.id)}<small>${v.nombre}</small></button>`).join('')}</div>
        </section>
        <section class="det-info">
          <span class="marca">${esc(p.marca || '')} · SKU ${esc(p.sku)}</span>
          <h1>${esc(p.nombre)}</h1>${estrellas(p.calificacion)}
          <div class="det-precio"><span class="precio">${dinero(p.precio)}</span>${p.precio_anterior ? `<span class="precio-ant">${dinero(p.precio_anterior)}</span><span class="etq descuento">-${d}%</span>` : ''}</div>
          <div class="stock-linea"><span class="punto-stock" style="background:${stock > 3 ? 'var(--ok)' : stock > 0 ? 'var(--aviso)' : 'var(--error)'}"></span>
            ${stock === null || stock === undefined ? 'Existencias no disponibles en este momento' : stock > 0 ? `<b>${stock}</b>&nbsp;${stock === 1 ? 'pieza disponible' : 'piezas disponibles'} ${etiquetaStock(stock)}` : '<b>Agotado</b>&nbsp;· sin existencias en inventario'}
            <span style="color:var(--suave);font-size:12.5px">· inventario en vivo (PostgreSQL)</span></div>
          <p style="margin:0 0 6px">${esc(p.descripcion || '')}</p>
          <div class="compra-fila">
            <div class="cantidad"><button id="menos" aria-label="Menos">−</button><span id="cant">1</span><button id="mas" aria-label="Más">+</button></div>
            <button class="btn" id="agregar" style="flex:1" ${stock === 0 ? 'disabled' : ''}>${stock === 0 ? 'Agotado' : 'Agregar al carrito'}</button>
          </div>
          ${cache ? `<p style="font-size:12.5px;color:var(--suave);margin:0 0 10px">Detalle servido por el catálogo con <b>X-Cache: ${esc(cache)}</b> (${cache === 'HIT' ? 'desde Redis' : 'desde MongoDB'}).</p>` : ''}
          <h2 style="font-size:17px;margin:18px 0 6px">Características</h2>
          <table class="atributos"><tbody>${Object.entries(p.atributos || {}).map(([k, v]) => `<tr><td>${esc(etiquetaAtributo(k))}</td><td>${esc(valorAtributo(k, v))}</td></tr>`).join('')}
            <tr><td>Categoría</td><td>${esc(p.categoria.ruta.map((s) => (E.categorias.find((c) => c.slug === s) || { nombre: s }).nombre).join(' › '))}</td></tr></tbody></table>
        </section>
      </div>
      <section class="bloque"><h2>Quienes compraron esto también compraron</h2><div class="carrusel-recos" id="recos"><span style="color:var(--suave)">Calculando…</span></div></section>
      <section class="bloque tarjeta"><h2>Opiniones de clientes</h2><div id="resenas"></div><div id="form-resena"></div></section>`;

    // galería: flechas, puntos, miniaturas y deslizar con el dedo
    let i = 0; const n = vistasDe(p).length;
    if (n < 2) { ['#ant', '#sig', '#puntos', '#minis'].forEach((q) => { const el = $(q); if (el) el.style.display = 'none'; }); }
    const ir = (k) => {
      i = (k + n) % n; $('#vistas').style.transform = `translateX(-${i * 100}%)`;
      $$('#puntos span').forEach((s, j) => s.classList.toggle('activo', j === i)); $$('#minis button').forEach((b, j) => b.classList.toggle('activo', j === i));
    };
    $('#ant').onclick = () => ir(i - 1); $('#sig').onclick = () => ir(i + 1);
    $$('#minis button').forEach((b) => { b.onclick = () => ir(+b.dataset.i); });
    let x0 = null; const gal = $('#gal');
    gal.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
    gal.addEventListener('pointerup', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 40) ir(i + (e.clientX < x0 ? 1 : -1)); x0 = null; });
    const max = Math.max(1, Math.min(20, stock || 20));
    $('#menos').onclick = () => { cant = Math.max(1, cant - 1); $('#cant').textContent = cant; };
    $('#mas').onclick = () => { cant = Math.min(max, cant + 1); $('#cant').textContent = cant; };
    $('#agregar').onclick = () => agregarAlCarrito(sku, cant);

    // recomendaciones (PostgreSQL)
    B().recomendaciones(sku).then(async (recs) => {
      if (!recs.length) { $('#recos').innerHTML = '<span style="color:var(--suave);grid-column:1/-1;white-space:nowrap">Aún no hay suficientes compras de este producto para recomendar otros.</span>'; return; }
      const tarjetas = [];
      for (const r of recs.slice(0, 6)) {
        let q = E.productos[r.sku];
        if (!q || !q.nombre) { try { q = (await B().producto(r.sku)).p; } catch (e) { continue; } }
        tarjetas.push(tarjetaProducto(q).replace('<div class="info">', `<div class="info"><span class="marca" style="color:var(--primario)">Comprado junto ${r.veces} ${r.veces === 1 ? 'vez' : 'veces'}</span>`));
      }
      if ($('#recos')) $('#recos').innerHTML = tarjetas.join('');
    });
    pintarResenas(sku);
  }

  async function pintarResenas(sku) {
    const lista = await B().resenas(sku);
    const caja = $('#resenas'); if (!caja) return;
    caja.innerHTML = lista.length ? lista.map((r) => `<div class="resena"><b>${'★'.repeat(r.calificacion)}${'☆'.repeat(5 - r.calificacion)} ${esc(r.titulo || '')}</b>
      <small>${esc(r.autor)} · ${new Date(r.fecha).toLocaleDateString('es-MX')}${r.compra_verificada ? '<span class="verificada">✓ Compra verificada</span>' : ''}</small>
      <p style="margin:6px 0 0">${esc(r.comentario)}</p></div>`).join('') : '<p style="color:var(--suave)">Todavía no hay reseñas. ¡Sé el primero en opinar!</p>';
    const f = $('#form-resena');
    if (!E.sesion) { f.innerHTML = `<button class="btn sec" id="opinar" style="margin-top:12px">Escribir una reseña</button>`; $('#opinar').onclick = () => pedirSesion('resena', 'producto/' + sku); return; }
    f.innerHTML = `<form class="form-resena" id="fr"><h3 style="margin:14px 0 2px;font-size:15px">Escribe tu opinión</h3>
      <select id="r-cal" aria-label="Calificación">${[5, 4, 3, 2, 1].map((n) => `<option value="${n}">${'★'.repeat(n)} (${n})</option>`).join('')}</select>
      <input id="r-tit" maxlength="100" placeholder="Título (opcional)"><textarea id="r-com" rows="3" minlength="5" maxlength="1500" placeholder="¿Qué te pareció el producto? (mínimo 5 caracteres)" required></textarea>
      <button class="btn" type="submit">Publicar reseña</button></form>`;
    $('#fr').onsubmit = async (e) => {
      e.preventDefault();
      const c = E.sesion.cliente, partes = c.nombre.split(' ');
      try {
        await B().nuevaResena(sku, { cliente_id: Number(c.cliente_id), autor: `${partes[0]} ${partes[1] ? partes[1][0] + '.' : ''}`.trim(),
          calificacion: Number($('#r-cal').value), titulo: $('#r-tit').value.trim() || undefined, comentario: $('#r-com').value.trim() });
        toast('¡Gracias! Tu reseña se publicó.'); pintarResenas(sku);
      } catch (err) { toast(err.message, 'error'); }
    };
  }

  async function vistaCarrito() {
    vista.innerHTML = '<div class="vacio">Cargando tu carrito…</div>';
    let c;
    try { c = await verCarrito(); } catch (e) { vista.innerHTML = `<div class="vacio">${esc(e.message)}</div>`; return; }
    actualizarBurbuja();
    if (!c.renglones.length) { vista.innerHTML = `<div class="vacio"><div style="font-size:48px">🛒</div><h2>Tu carrito está vacío</h2><p>Explora el catálogo y agrega tus productos favoritos.</p><a class="btn" href="#/">Ir al catálogo</a></div>`; return; }
    vista.innerHTML = `<h1 class="titulo-seccion">Mi carrito</h1>
      ${!E.sesion ? '<div class="aviso-acceso">Estás comprando como invitado. Para pagar necesitas iniciar sesión o crear una cuenta; tu carrito se conserva.</div>' : ''}
      <div class="dos-col"><section class="tarjeta">${c.renglones.map((r) => {
        const p = E.productos[r.sku] || { sku: r.sku, nombre: r.nombre };
        const tope = Math.min(20, r.existencias ?? 20);
        return `<div class="renglon"><a class="mini" href="#/producto/${encodeURIComponent(r.sku)}">${foto(p)}</a>
          <div><a href="#/producto/${encodeURIComponent(r.sku)}" style="font-weight:600">${esc(r.nombre || r.sku)}</a>
            <div style="color:var(--suave);font-size:13px">${dinero(r.precio)} c/u ${r.existencias !== undefined && r.existencias !== null && r.existencias < r.cantidad ? '<span class="etq agotado">Solo hay ' + r.existencias + '</span>' : ''}</div>
            <div class="acciones-r"><div class="cantidad"><button data-menos="${esc(r.sku)}" data-c="${r.cantidad}" aria-label="Menos">−</button><span>${r.cantidad}</span><button data-mas="${esc(r.sku)}" data-c="${r.cantidad}" data-tope="${tope}" aria-label="Más">+</button></div>
            <button class="enlace" data-quitar="${esc(r.sku)}">Eliminar</button></div></div>
          <b>${dinero(r.subtotal)}</b></div>`;
      }).join('')}</section>
      <aside class="tarjeta resumen"><h2 style="margin:0 0 6px;font-size:18px">Resumen</h2>
        <div class="fila"><span>Artículos</span><span>${c.articulos}</span></div><div class="fila"><span>Envío</span><span style="color:var(--ok)">Gratis</span></div>
        <div class="fila total"><span>Total</span><span>${dinero(c.total)}</span></div>
        <button class="btn bloque" id="ir-pagar" style="margin-top:14px">${E.sesion ? 'Ir a pagar' : '🔒 Iniciar sesión para pagar'}</button>
        <a class="btn linea bloque" href="#/" style="margin-top:8px">Seguir comprando</a></aside></div>`;
    vista.onclick = async (e) => {
      const m = e.target.closest('[data-menos]'), p = e.target.closest('[data-mas]'), q = e.target.closest('[data-quitar]');
      if (m) { await cambiarCantidad(m.dataset.menos, Number(m.dataset.c) - 1); vistaCarrito(); }
      if (p) { const nueva = Number(p.dataset.c) + 1; if (nueva > Number(p.dataset.tope)) { toast('No hay más piezas disponibles.', 'error'); return; } await cambiarCantidad(p.dataset.mas, nueva); vistaCarrito(); }
      if (q) { await quitarDelCarrito(q.dataset.quitar); toast('Producto eliminado'); vistaCarrito(); }
    };
    $('#ir-pagar').onclick = () => (E.sesion ? (location.hash = '/pago') : pedirSesion('pago', 'pago'));
  }

  // ------------------------------------------------------------------ pago simulado
  function validarTarjeta(num) { return /^\d{17}$/.test(num); }
  function validarVencimiento(v) {
    const m = /^(\d{2})\/(\d{2})$/.exec(v); if (!m) return 'Usa el formato MM/AA.';
    const mes = Number(m[1]), anio = 2000 + Number(m[2]);
    if (mes < 1 || mes > 12) return 'El mes debe estar entre 01 y 12.';
    const fin = new Date(anio, mes, 0, 23, 59, 59), hoy = new Date();
    if (fin < hoy) return 'La tarjeta está vencida.';
    if (anio > hoy.getFullYear() + 15) return 'La fecha es demasiado lejana.';
    return '';
  }
  async function vistaPago() {
    if (!E.sesion) { location.replace('#/carrito'); pedirSesion('pago', 'pago'); return; }
    let c; try { c = await verCarrito(); } catch (e) { vista.innerHTML = `<div class="vacio">${esc(e.message)}</div>`; return; }
    if (!c.renglones.length) { location.replace('#/carrito'); return; }
    vista.innerHTML = `<h1 class="titulo-seccion">Pago</h1>
      <div class="dos-col"><section class="tarjeta">
        <div class="banner-simulado"><b>Pago simulado con fines académicos.</b> No se realiza ningún cargo y los datos de la tarjeta no se envían ni se guardan: solo se validan en tu navegador. <b>No escribas los datos de una tarjeta real.</b></div>
        <div class="tarjeta-visual" aria-hidden="true"><div style="display:flex;justify-content:space-between;align-items:center"><div class="chip-tarjeta"></div><span>Almacenes Victoria</span></div>
          <div class="num" id="tv-num">•••• •••• •••• •••• •</div>
          <div class="pie-t"><span id="tv-nom">NOMBRE DEL TITULAR</span><span id="tv-ven">MM/AA</span></div></div>
        <form id="form-pago" novalidate autocomplete="off">
          <div class="campo"><label for="titular">Nombre del titular</label><input id="titular" autocomplete="off" placeholder="Como aparece en la tarjeta"><span class="error-txt" id="e-titular"></span></div>
          <div class="campo"><label for="numero">Número de tarjeta (17 dígitos)</label><input id="numero" inputmode="numeric" autocomplete="off" placeholder="0000 0000 0000 0000 0" maxlength="21"><span class="error-txt" id="e-numero"></span></div>
          <div class="fila-campos">
            <div class="campo"><label for="venc">Vencimiento (MM/AA)</label><input id="venc" inputmode="numeric" autocomplete="off" placeholder="MM/AA" maxlength="5"><span class="error-txt" id="e-venc"></span></div>
            <div class="campo"><label for="cvv">Código de seguridad (CVV)</label><input id="cvv" type="password" inputmode="numeric" autocomplete="off" placeholder="3 o 4 dígitos" maxlength="4"><span class="error-txt" id="e-cvv"></span></div>
          </div>
          <button class="btn bloque" id="pagar" type="submit" disabled>Pagar ${dinero(c.total)} (simulado)</button>
        </form></section>
      <aside class="tarjeta resumen"><h2 style="margin:0 0 8px;font-size:18px">Tu pedido</h2>
        ${c.renglones.map((r) => `<div class="fila"><span>${r.cantidad} × ${esc(r.nombre)}</span><span>${dinero(r.subtotal)}</span></div>`).join('')}
        <div class="fila total"><span>Total</span><span>${dinero(c.total)}</span></div>
        <p style="font-size:12.5px;color:var(--suave)">Cliente: ${esc(E.sesion.cliente.nombre)}<br>Al pagar se crea la orden y se descuenta el inventario en una sola transacción (PostgreSQL).</p></aside></div>`;

    const campos = { titular: $('#titular'), numero: $('#numero'), venc: $('#venc'), cvv: $('#cvv') };
    const tocado = {};
    const errores = () => {
      const num = campos.numero.value.replace(/\D/g, '');
      return {
        titular: campos.titular.value.trim().length >= 3 && /^[\p{L} .'-]+$/u.test(campos.titular.value.trim()) ? '' : 'Escribe el nombre del titular (solo letras).',
        numero: validarTarjeta(num) ? '' : `Deben ser exactamente 17 dígitos (llevas ${num.length}).`,
        venc: validarVencimiento(campos.venc.value),
        cvv: /^\d{3,4}$/.test(campos.cvv.value) ? '' : 'El CVV tiene 3 o 4 dígitos.',
      };
    };
    const refrescar = () => {
      const er = errores();
      Object.keys(campos).forEach((k) => {
        const mostrar = tocado[k] && er[k];
        $('#e-' + k).textContent = mostrar ? er[k] : '';
        campos[k].classList.toggle('invalido', !!mostrar); campos[k].classList.toggle('valido', tocado[k] && !er[k]);
      });
      $('#pagar').disabled = Object.values(er).some(Boolean);
      const num = campos.numero.value.replace(/\D/g, '').padEnd(17, '•');
      $('#tv-num').textContent = `${num.slice(0, 4)} ${num.slice(4, 8)} ${num.slice(8, 12)} ${num.slice(12, 16)} ${num.slice(16)}`;
      $('#tv-nom').textContent = campos.titular.value.trim().toUpperCase() || 'NOMBRE DEL TITULAR';
      $('#tv-ven').textContent = campos.venc.value || 'MM/AA';
    };
    campos.numero.addEventListener('input', () => {
      const d = campos.numero.value.replace(/\D/g, '').slice(0, 17);
      campos.numero.value = d.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
    });
    campos.venc.addEventListener('input', (e) => {
      let d = campos.venc.value.replace(/\D/g, '').slice(0, 4);
      if (d.length >= 3 || (d.length === 2 && e.inputType !== 'deleteContentBackward')) d = d.slice(0, 2) + '/' + d.slice(2);
      campos.venc.value = d;
    });
    campos.cvv.addEventListener('input', () => { campos.cvv.value = campos.cvv.value.replace(/\D/g, '').slice(0, 4); });
    Object.entries(campos).forEach(([k, el]) => {
      el.addEventListener('input', refrescar);
      el.addEventListener('blur', () => { tocado[k] = true; refrescar(); });
    });
    $('#form-pago').addEventListener('submit', async (e) => {
      e.preventDefault();
      Object.keys(campos).forEach((k) => { tocado[k] = true; }); refrescar();
      if ($('#pagar').disabled) return;
      const ultimos = campos.numero.value.replace(/\D/g, '').slice(-4);
      Object.values(campos).forEach((el) => { el.value = ''; });      // los datos de la tarjeta se borran de inmediato
      $('#pagar').disabled = true; $('#pagar').textContent = 'Procesando pago simulado…';
      try {
        const orden = await B().checkout();
        E.recibo = { orden, ultimos, autorizacion: 'SIM-' + Math.random().toString(36).slice(2, 8).toUpperCase() };
        E.inventario = await B().inventario();
        actualizarBurbuja(); location.hash = '/recibo';
      } catch (err) {
        modal(`<div class="icono-grande">⚠️</div><h3 style="margin:4px 0">No se pudo confirmar la compra</h3><p style="color:var(--suave)">${esc(err.message)}</p>
          <div class="botones"><a class="btn bloque" href="#/carrito" data-cerrar>Revisar mi carrito</a></div>`);
        $('#pagar').textContent = 'Pagar (simulado)';
      }
    });
  }

  function vistaRecibo() {
    const r = E.recibo; if (!r) { location.replace('#/'); return; }
    const o = r.orden;
    vista.innerHTML = `<section class="tarjeta recibo" style="max-width:620px;margin:0 auto"><div class="check">✓</div>
      <h1 class="titulo-seccion" style="margin:0">¡Compra confirmada!</h1><p style="color:var(--suave);margin:4px 0 0">Orden <b>#${o.orden_id}</b> · ${new Date(o.fecha).toLocaleString('es-MX')}</p>
      <table><tbody>${o.renglones.map((x) => `<tr><td>${x.cantidad} × ${esc(x.nombre_producto || x.nombre)}</td><td style="text-align:right">${dinero(x.subtotal)}</td></tr>`).join('')}
        <tr><td><b>Total</b></td><td style="text-align:right"><b>${dinero(o.total)}</b></td></tr></tbody></table>
      <div class="banner-simulado" style="text-align:left">Pago <b>simulado</b> aprobado · tarjeta con terminación <b>${esc(r.ultimos)}</b> · autorización ${esc(r.autorizacion)}. No se realizó ningún cargo real. La orden sí quedó registrada en ${E.modo === 'api' ? 'PostgreSQL (AWS)' : 'el modo demo'} y el inventario se descontó.</div>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a class="btn" href="#/pedidos">Ver mis pedidos</a><a class="btn linea" href="#/">Seguir comprando</a></div></section>`;
  }

  async function vistaPedidos() {
    if (!E.sesion) { vista.innerHTML = `<div class="vacio"><div style="font-size:44px">📦</div><h2>Tus pedidos</h2><p>Inicia sesión para ver tu historial de compras.</p><a class="btn" href="#/acceso?volver=pedidos">Iniciar sesión</a></div>`; return; }
    vista.innerHTML = '<div class="vacio">Cargando pedidos…</div>';
    try {
      const ords = await B().historial(E.sesion.cliente.cliente_id);
      vista.innerHTML = `<h1 class="titulo-seccion">Mis pedidos</h1><p class="subtitulo">${E.modo === 'api' ? 'Historial guardado en PostgreSQL (AWS)' : 'Historial del modo demo'} · ${ords.length} pedido${ords.length === 1 ? '' : 's'}</p>` + (ords.length ? ords.map((o) => `
        <article class="tarjeta pedido"><div class="pedido-cab"><b>Pedido #${o.orden_id}</b><span class="estado">${esc(o.estado)}</span>
        <span style="color:var(--suave)">${new Date(o.fecha).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}</span><b>${dinero(o.total)}</b></div>
        ${o.renglones.map((x) => `<div class="fila" style="display:flex;justify-content:space-between;font-size:14px;padding:3px 0"><a href="#/producto/${encodeURIComponent(x.sku)}">${x.cantidad} × ${esc(x.nombre)}</a><span>${dinero(x.subtotal)}</span></div>`).join('')}</article>`).join('')
        : '<div class="vacio">Aún no tienes pedidos.</div>');
    } catch (e) { vista.innerHTML = `<div class="vacio">${esc(e.message)}</div>`; }
  }

  const TEMAS = [
    { id: 'boutique', nombre: 'Boutique frambuesa', desc: 'Cálido y comercial, ideal para ofertas.', c: ['#b0124f', '#fbe7ef', '#1f2430'] },
    { id: 'medianoche', nombre: 'Medianoche y oro', desc: 'Elegante, para una tienda premium.', c: ['#14213d', '#e0a526', '#f4f5f8'] },
    { id: 'esmeralda', nombre: 'Esmeralda y arena', desc: 'Fresco y natural, enfocado en hogar.', c: ['#0f7b5f', '#e76f51', '#f7f4ee'] },
  ];
  function vistaCuenta() {
    const t = document.documentElement.dataset.tema;
    vista.innerHTML = `<h1 class="titulo-seccion">Mi cuenta</h1>
      <section class="tarjeta" style="margin-bottom:14px">${E.sesion ? `<b style="font-size:18px">${esc(E.sesion.cliente.nombre)}</b><p style="color:var(--suave);margin:2px 0 12px">${esc(E.sesion.cliente.email)} · cliente #${esc(E.sesion.cliente.cliente_id)}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn sec" href="#/pedidos">Mis pedidos</a><button class="btn linea" id="salir">Cerrar sesión</button></div>`
        : `<p style="margin-top:0">No has iniciado sesión.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="#/acceso">Iniciar sesión</a><a class="btn sec" href="#/acceso?modo=registro">Crear cuenta</a></div>`}</section>
      <section class="tarjeta" style="margin-bottom:14px"><h2 style="margin:0 0 4px;font-size:18px">Estilo de la aplicación</h2><p class="subtitulo" style="margin:0 0 12px">Tres paletas propuestas; la elección se guarda en este navegador.</p>
        <div class="temas">${TEMAS.map((x) => `<button class="tema-opcion ${t === x.id ? 'activo' : ''}" data-tema="${x.id}"><div class="muestras">${x.c.map((c) => `<span style="background:${c}"></span>`).join('')}</div><b>${x.nombre}</b><div style="font-size:12.5px;color:var(--suave)">${x.desc}</div></button>`).join('')}</div></section>
      <section class="tarjeta"><h2 style="margin:0 0 4px;font-size:18px">Conexión</h2>
        <p style="margin:0 0 10px">${E.modo === 'api' ? 'Conectada al <b>gateway de AWS</b>: catálogo (MongoDB + Redis), carrito (Redis) y órdenes (PostgreSQL).' : '<b>Modo demo</b>: datos semilla guardados en este navegador. AWS no respondió o se eligió el modo demo.'}</p>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn sec" id="cambiar-modo">${E.modo === 'api' ? 'Usar modo demo' : 'Intentar conectar con AWS'}</button>
        ${E.modo === 'demo' ? '<button class="btn linea" id="reiniciar-demo">Reiniciar datos del demo</button>' : ''}</div></section>`;
    $$('.tema-opcion').forEach((b) => { b.onclick = () => { document.documentElement.dataset.tema = b.dataset.tema; guardar(loc, 'av_tema', b.dataset.tema); vistaCuenta(); }; });
    if ($('#salir')) $('#salir').onclick = async () => { await B().logout(); E.sesion = null; guardar(ses, 'av_sesion', null); pintarCabecera(); actualizarBurbuja(); toast('Sesión cerrada'); vistaCuenta(); };
    $('#cambiar-modo').onclick = async () => {
      if (E.modo === 'api') { E.modo = 'demo'; guardar(loc, 'av_modo', 'demo'); }
      else { guardar(loc, 'av_modo', 'auto'); await detectarModo(); if (E.modo === 'demo') toast('AWS no respondió; se mantiene el modo demo.', 'error'); }
      E.sesion = null; guardar(ses, 'av_sesion', null); await cargarBase(); vistaCuenta();
    };
    if ($('#reiniciar-demo')) $('#reiniciar-demo').onclick = () => { DEMO.reiniciar(); location.reload(); };
  }

  // ------------------------------------------------------------------ acceso: inicio de sesión y registro
  let detenerAnimacion = null;
  function abrirAcceso(params) {
    const capa = $('#capa-acceso'); capa.classList.remove('oculto');
    if (!detenerAnimacion) detenerAnimacion = animarTienda($('#lienzo-tienda'));
    const modo = params.get('modo') === 'registro' ? 'registro' : 'login';
    const volver = params.get('volver') || '';
    const motivo = params.get('motivo');
    const caja = $('#acceso-caja');
    caja.innerHTML = `<button class="cerrar-acceso" id="cerrar-acceso" aria-label="Cerrar">×</button>
      <div class="logo"><span class="logo-marca"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 7h12l-1 13H7L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg></span><span>Almacenes Victoria</span></div>
      <p style="text-align:center;color:var(--suave);margin:0">Tu tienda departamental en la nube</p>
      <div class="pestanas"><button data-p="login" class="${modo === 'login' ? 'activo' : ''}">Iniciar sesión</button><button data-p="registro" class="${modo === 'registro' ? 'activo' : ''}">Crear cuenta</button></div>
      ${motivo === 'pago' ? '<div class="aviso-acceso">Para confirmar tu compra necesitas iniciar sesión o registrarte. Tu carrito te espera.</div>' : ''}
      <div id="acceso-form"></div>`;
    $$('.pestanas button', caja).forEach((b) => { b.onclick = () => { params.set('modo', b.dataset.p); location.hash = '/acceso?' + params; }; });
    $('#cerrar-acceso').onclick = () => { location.hash = volver ? '/' + volver.replace(/^pago$/, 'carrito') : '/'; };
    const f = $('#acceso-form');
    const terminar = async (sesion) => {
      E.sesion = sesion; guardar(ses, 'av_sesion', sesion);
      await fusionarCarritoInvitado(); pintarCabecera(); actualizarBurbuja();
      toast(`¡Hola, ${sesion.cliente.nombre.split(' ')[0]}!`);
      location.hash = '/' + volver;
    };
    if (modo === 'login') {
      f.innerHTML = `<form id="fl" novalidate><div class="campo"><label for="l-email">Correo electrónico</label><input id="l-email" type="email" autocomplete="username" required></div>
        <div class="campo"><label for="l-pass">Contraseña</label><input id="l-pass" type="password" autocomplete="current-password" required><span class="error-txt" id="l-err"></span></div>
        <button class="btn bloque" type="submit">Entrar</button></form>
        <p style="font-size:12.5px;color:var(--suave);margin:14px 0 0">Cuentas de prueba del proyecto (contraseña de demostración en la documentación del equipo):</p>
        <div class="cuentas-demo">${(window.DATOS_DEMO.clientes || []).map((c) => `<button data-email="${esc(c.email)}">${esc(c.nombre.split(' ')[0])}</button>`).join('')}</div>`;
      $$('.cuentas-demo button', f).forEach((b) => { b.onclick = () => { $('#l-email').value = b.dataset.email; $('#l-pass').focus(); }; });
      $('#fl').onsubmit = async (e) => {
        e.preventDefault();
        const email = $('#l-email').value.trim(), pass = $('#l-pass').value;
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !pass) { $('#l-err').textContent = 'Escribe un correo válido y tu contraseña.'; return; }
        const btn = e.submitter || $('#fl button[type=submit]'); btn.disabled = true; btn.textContent = 'Verificando…';
        try { await terminar(await B().login(email, pass)); } catch (err) { $('#l-err').textContent = err.message; btn.disabled = false; btn.textContent = 'Entrar'; }
      };
    } else {
      f.innerHTML = `<form id="fr2" novalidate>
        <div class="campo"><label for="r-nombre">Nombre completo</label><input id="r-nombre" autocomplete="name"><span class="error-txt" id="re-nombre"></span></div>
        <div class="campo"><label for="r-email">Correo electrónico</label><input id="r-email" type="email" autocomplete="email"><span class="error-txt" id="re-email"></span></div>
        <div class="campo"><label for="r-tel">Teléfono (opcional, 10 dígitos)</label><input id="r-tel" inputmode="numeric" maxlength="10" autocomplete="tel"><span class="error-txt" id="re-tel"></span></div>
        <div class="campo"><label for="r-pass">Contraseña</label><input id="r-pass" type="password" autocomplete="new-password"><span class="error-txt" id="re-pass"></span></div>
        <div class="campo"><label for="r-pass2">Confirmar contraseña</label><input id="r-pass2" type="password" autocomplete="new-password"><span class="error-txt" id="re-pass2"></span></div>
        <button class="btn bloque" type="submit">Crear cuenta</button><span class="error-txt" id="re-general" style="display:block;margin-top:8px"></span></form>`;
      $('#fr2').onsubmit = async (e) => {
        e.preventDefault();
        const v = { nombre: $('#r-nombre').value.trim(), email: $('#r-email').value.trim().toLowerCase(), telefono: $('#r-tel').value.trim(), password: $('#r-pass').value };
        const er = {
          nombre: v.nombre.split(/\s+/).length >= 2 && /^[\p{L} .'-]{5,120}$/u.test(v.nombre) ? '' : 'Escribe nombre y apellido.',
          email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email) ? '' : 'Correo no válido.',
          tel: !v.telefono || /^\d{10}$/.test(v.telefono) ? '' : 'Deben ser 10 dígitos.',
          pass: v.password.length >= 8 && /\d/.test(v.password) && /[A-Za-z]/.test(v.password) ? '' : 'Mínimo 8 caracteres, con letras y números.',
          pass2: v.password === $('#r-pass2').value ? '' : 'Las contraseñas no coinciden.',
        };
        Object.entries(er).forEach(([k, m]) => { $('#re-' + k).textContent = m; });
        if (Object.values(er).some(Boolean)) return;
        try {
          const r = await B().registro({ nombre: v.nombre, email: v.email, password: v.password, telefono: v.telefono || undefined });
          if (r && r.noDisponible) {
            $('#re-general').innerHTML = 'El servidor de AWS todavía no tiene el endpoint de registro de clientes. Entra con una cuenta de prueba, o cambia al <b>modo demo</b> en “Mi cuenta” para probar el registro.';
            return;
          }
          toast('Cuenta creada'); await terminar(await B().login(v.email, v.password));
        } catch (err) { $('#re-general').textContent = err.message; }
      };
    }
    setTimeout(() => { const i = $('#acceso-form input'); if (i) i.focus(); }, 50);
  }
  function cerrarAcceso() {
    $('#capa-acceso').classList.add('oculto');
    if (detenerAnimacion) { detenerAnimacion(); detenerAnimacion = null; }
  }

  // ------------------------------------------------------------------ animación del fondo: compradores en la tienda
  function animarTienda(canvas) {
    const ctx = canvas.getContext('2d');
    const reducido = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, raf = 0, ultimo = performance.now(), t = 0;
    const azar = (function (s) { return () => ((s = (s * 16807) % 2147483647) / 2147483647); })(42);
    const cajas = Array.from({ length: 120 }, () => ({ c: ['#e85d75', '#f2a541', '#4f9dde', '#57b894', '#9b6dd6', '#f6d55c', '#ed7d3a'][Math.floor(azar() * 7)], w: 14 + azar() * 16, h: 14 + azar() * 22 }));
    const ropa = ['#e85d75', '#4f9dde', '#57b894', '#f2a541', '#9b6dd6', '#2f3b52', '#ed7d3a'];
    const piel = ['#f1c7a5', '#d8a27a', '#a8714f', '#7a4e33'];
    let gente = [];
    function crearGente() {
      const n = Math.max(5, Math.min(12, Math.round(W / 170)));
      gente = Array.from({ length: n }, (_, i) => {
        const carril = i % 3, dir = azar() < 0.5 ? 1 : -1;
        return { x: azar() * W, carril, dir, vel: 35 + azar() * 40, fase: azar() * 6, tipo: azar() < 0.6 ? 'carrito' : 'bolsas',
          camisa: ropa[i % ropa.length], piel: piel[Math.floor(azar() * piel.length)], pantalon: ['#34497a', '#3b3b45', '#6b4f3a'][i % 3],
          bolsas: [ropa[(i + 2) % ropa.length], ropa[(i + 4) % ropa.length]] };
      });
    }
    function tam() {
      const d = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      crearGente();
    }
    function fondo() {
      const pisoY = H * 0.6;
      let g = ctx.createLinearGradient(0, 0, 0, pisoY); g.addColorStop(0, '#f4f7fb'); g.addColorStop(1, '#e3eaf3');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, pisoY);
      g = ctx.createLinearGradient(0, pisoY, 0, H); g.addColorStop(0, '#d9dee6'); g.addColorStop(1, '#c9d0da');
      ctx.fillStyle = g; ctx.fillRect(0, pisoY, W, H - pisoY);
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1;
      for (let y = pisoY + 18; y < H; y += 26 + (y - pisoY) * 0.15) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      // anaqueles con productos
      const anchoA = 230, sep = 40; let k = 0;
      for (let x = 20; x < W; x += anchoA + sep) {
        const top = pisoY - 210;
        ctx.fillStyle = '#c9b49a'; ctx.fillRect(x, top, anchoA, 210);
        ctx.fillStyle = '#b39a7d'; ctx.fillRect(x, top, anchoA, 10);
        for (let n = 0; n < 4; n++) {
          const y = top + 50 + n * 50; ctx.fillStyle = '#e9e1d6'; ctx.fillRect(x + 6, y, anchoA - 12, 6);
          let cx = x + 12;
          while (cx < x + anchoA - 30) { const b = cajas[k++ % cajas.length]; ctx.fillStyle = b.c; ctx.fillRect(cx, y - b.h, b.w, b.h); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(cx + 2, y - b.h + 3, b.w - 4, 3); cx += b.w + 4; }
        }
      }
      // letreros colgantes
      ['OFERTAS', 'LÍNEA BLANCA', 'ROPA', 'ELECTRÓNICA', 'HOGAR'].forEach((txt, i) => {
        const x = 60 + i * (anchoA + sep); if (x > W) return;
        ctx.strokeStyle = '#8a8f98'; ctx.beginPath(); ctx.moveTo(x + 40, 0); ctx.lineTo(x + 40, 26); ctx.moveTo(x + 120, 0); ctx.lineTo(x + 120, 26); ctx.stroke();
        ctx.fillStyle = i === 0 ? '#e85d75' : '#2f3b52'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + 20, 26, 120, 30, 8) : ctx.rect(x + 20, 26, 120, 30); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 13px Segoe UI, Arial'; ctx.textAlign = 'center'; ctx.fillText(txt, x + 80, 46);
      });
    }
    function persona(p) {
      const pisoY = H * 0.6, escala = 0.85 + p.carril * 0.18, y = pisoY + 40 + p.carril * ((H - pisoY - 70) / 3);
      const paso = Math.sin(t * p.vel / 9 + p.fase);
      ctx.save(); ctx.translate(p.x, y); ctx.scale(escala * p.dir, escala);
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.beginPath(); ctx.ellipse(p.tipo === 'carrito' ? 22 : 0, 2, p.tipo === 'carrito' ? 52 : 22, 6, 0, 0, Math.PI * 2); ctx.fill();
      // piernas
      ctx.strokeStyle = p.pantalon; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(paso * 10, 0); ctx.moveTo(0, -38); ctx.lineTo(-paso * 10, 0); ctx.stroke();
      // cuerpo y cabeza
      ctx.fillStyle = p.camisa; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-11, -78, 22, 44, 9) : ctx.rect(-11, -78, 22, 44); ctx.fill();
      ctx.fillStyle = p.piel; ctx.beginPath(); ctx.arc(0, -90, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3b2a20'; ctx.beginPath(); ctx.arc(-1, -94, 10, Math.PI, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = p.piel; ctx.lineWidth = 5;
      if (p.tipo === 'carrito') {
        ctx.beginPath(); ctx.moveTo(4, -68); ctx.lineTo(26, -56); ctx.stroke();
        // carrito
        ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(24, -58); ctx.lineTo(30, -56); ctx.lineTo(36, -22); ctx.lineTo(78, -22); ctx.lineTo(84, -52); ctx.lineTo(32, -52); ctx.stroke();
        ctx.lineWidth = 1.5; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(40 + i * 11, -52); ctx.lineTo(42 + i * 10, -22); ctx.stroke(); }
        [['#e85d75', 40, -66, 14, 16], ['#4f9dde', 56, -70, 12, 20], ['#f6d55c', 69, -62, 11, 12]].forEach(([c, x, yy, w, h]) => { ctx.fillStyle = c; ctx.fillRect(x, yy, w, h); });
        ctx.fillStyle = '#374151'; [42, 74].forEach((x) => { ctx.beginPath(); ctx.arc(x, -6, 5, 0, Math.PI * 2); ctx.fill(); });
        ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(38, -22); ctx.lineTo(42, -10); ctx.moveTo(76, -22); ctx.lineTo(74, -10); ctx.stroke();
      } else {
        const balanceo = Math.sin(t * p.vel / 9 + p.fase) * 3;
        [[-12, p.bolsas[0]], [12, p.bolsas[1]]].forEach(([x, c], i) => {
          ctx.strokeStyle = p.piel; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x * 0.6, -70); ctx.lineTo(x, -46 + (i ? balanceo : -balanceo)); ctx.stroke();
          ctx.fillStyle = c; ctx.fillRect(x - 9, -44 + (i ? balanceo : -balanceo), 18, 22);
          ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, -44 + (i ? balanceo : -balanceo), 5, Math.PI, 0); ctx.stroke();
        });
      }
      ctx.restore();
    }
    function cuadro(ahora) {
      const dt = Math.min(0.05, (ahora - ultimo) / 1000); ultimo = ahora; t += dt;
      ctx.clearRect(0, 0, W, H); fondo();
      gente.forEach((p) => { p.x += p.dir * p.vel * dt; if (p.x > W + 120) p.x = -120; if (p.x < -120) p.x = W + 120; });
      gente.slice().sort((a, b) => a.carril - b.carril).forEach(persona);
      if (!reducido) raf = requestAnimationFrame(cuadro);
    }
    tam(); window.addEventListener('resize', tam);
    raf = requestAnimationFrame(cuadro);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', tam); };
  }

  // ------------------------------------------------------------------ enrutador
  function rutaActual() {
    const h = location.hash.replace(/^#\/?/, '');
    const [camino, qs] = h.split('?');
    return { partes: camino.split('/').filter(Boolean), params: new URLSearchParams(qs || '') };
  }
  async function render() {
    const { partes, params } = rutaActual();
    const r = partes[0] || 'inicio';
    if (r === 'acceso') { if (!vista.innerHTML) await vistaInicio(); abrirAcceso(params); return; }
    cerrarAcceso(); vista.onclick = null;
    $$('#barra-inferior a').forEach((a) => a.classList.toggle('activo', a.dataset.r === r));
    pintarCabecera();
    if (r === 'inicio') await vistaInicio();
    else if (r === 'categorias') await vistaCategorias();
    else if (r === 'producto') await vistaProducto(decodeURIComponent(partes[1] || ''));
    else if (r === 'carrito') await vistaCarrito();
    else if (r === 'pago') await vistaPago();
    else if (r === 'recibo') vistaRecibo();
    else if (r === 'pedidos') await vistaPedidos();
    else if (r === 'cuenta') vistaCuenta();
    else location.replace('#/');
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------------ arranque
  async function detectarModo() {
    if (leer(loc, 'av_modo', 'auto') === 'demo' || location.protocol === 'file:') { E.modo = 'demo'; return; }
    try {
      const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch('/api/catalogo/health', { signal: ctrl.signal }); clearTimeout(tm);
      E.modo = r.ok ? 'api' : 'demo';
    } catch (e) { E.modo = 'demo'; }
  }
  async function cargarBase() {
    [E.categorias, E.inventario] = await Promise.all([B().categorias(), B().inventario()]);
    const ocultas = window.CATEGORIAS_OCULTAS || [];
    E.categorias = E.categorias.filter((c) => !ocultas.includes(c.slug));
    if (E.sesion && E.modo === 'api') { try { await API.carrito(); } catch (e) { /* sesión vencida: http() ya la limpió */ } }
    pintarCabecera(); actualizarBurbuja();
  }
  (async function iniciar() {
    document.documentElement.dataset.tema = leer(loc, 'av_tema', 'boutique');
    await detectarModo();
    if (E.sesion && String(E.sesion.token || '').startsWith('demo-') !== (E.modo === 'demo')) { E.sesion = null; guardar(ses, 'av_sesion', null); }
    await cargarBase();
    window.addEventListener('hashchange', render);
    render();
  })();
})();
