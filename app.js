'use strict';
(function () {
  const F = window.FORMATOS;
  const PAG_W = 612, PAG_H = 792;
  const $ = (id) => document.getElementById(id);
  const el = (tag, attrs, ...hijos) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    hijos.forEach((h) => h != null && e.append(h));
    return e;
  };

  let fmt = localStorage.getItem('acu_formato');
  if (!F[fmt]) fmt = 'acu';
  let datos = null;
  let pestana = null;
  let cambios = false;

  // ---------- Base de datos local ----------
  const claveBD = (k) => 'acu_bd_' + k;
  const leerBD = (k) => { try { return JSON.parse(localStorage.getItem(claveBD(k)) || '[]'); } catch (e) { return []; } };
  const escribirBD = (k, arr) => localStorage.setItem(claveBD(k), JSON.stringify(arr));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  const hoy = () => { const d = new Date(); return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); };
  const pad = (n) => String(n).padStart(2, '0');
  const ahora = () => hoy() + ' ' + pad(new Date().getHours()) + ':' + pad(new Date().getMinutes());
  const aISO = (s) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s || ''); return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : ''; };
  const deISO = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const num = (s) => parseFloat(String(s || '').replace(',', '.').replace(/[^0-9.]/g, '')) || 0;

  function siguienteExpediente() {
    const max = leerBD(fmt).reduce((m, p) => Math.max(m, parseInt(p.EXPEDIENTE, 10) || 0), 0);
    return String(max + 1).padStart(4, '0');
  }
  function calcular(d) {
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d.FECHA_NAC || '');
    if (m) {
      const n = new Date(+m[3], +m[2] - 1, +m[1]), h = new Date();
      if (n <= h) {
        let e = h.getFullYear() - n.getFullYear();
        if (new Date(h.getFullYear(), n.getMonth(), n.getDate()) > h) e--;
        d.EDAD = String(e);
      }
    }
    const p = num(d.PESO); let e = num(d.ESTATURA);
    if (e > 3) e = e / 100;
    if (p > 0 && e > 0.3) d.IMC = (p / (e * e)).toFixed(1);
  }
  const AUTOMATICOS = { EXPEDIENTE: 1, EDAD: 1, IMC: 1 };

  // ---------- Vista lista ----------
  function aplicarTema() {
    document.documentElement.style.setProperty('--accent', F[fmt].color);
    document.querySelector('meta[name=theme-color]').setAttribute('content', F[fmt].color);
  }
  function pintarSelector() {
    const s = $('selectorFormato'); s.innerHTML = '';
    for (const k of Object.keys(F)) {
      s.append(el('button', { type: 'button', role: 'tab', 'aria-selected': String(k === fmt), text: F[k].titulo,
        onclick: () => { fmt = k; localStorage.setItem('acu_formato', k); aplicarTema(); pintarSelector(); pintarLista(); } }));
    }
  }
  function pintarLista() {
    $('titulo').textContent = 'AcuHealth - ' + F[fmt].titulo;
    const q = $('buscar').value.trim().toLowerCase();
    const ul = $('listaPacientes'); ul.innerHTML = '';
    const arr = leerBD(fmt).filter((p) => !q || (p.NOMBRE || '').toLowerCase().includes(q) || (p.EXPEDIENTE || '').includes(q))
      .sort((a, b) => (b.EXPEDIENTE || '').localeCompare(a.EXPEDIENTE || ''));
    arr.forEach((p) => ul.append(el('li', { onclick: () => abrirEditor(p) },
      el('span', { class: 'exp', text: p.EXPEDIENTE || '' }),
      el('span', { class: 'nom', text: p.NOMBRE || '(sin nombre)' }),
      el('span', { class: 'fec', text: p.ULTIMA_MODIFICACION || '' }))));
    $('listaVacia').hidden = arr.length > 0;
    const r = localStorage.getItem('acu_ultimo_respaldo');
    $('infoRespaldo').textContent = r ? 'Último respaldo: ' + r : 'Todavía no hay respaldos.';
  }
  function mostrarLista() {
    if (cambios && !confirm('Hay cambios sin guardar. ¿Salir sin guardar?')) return;
    cambios = false; datos = null;
    $('vistaEditor').hidden = true; $('vistaLista').hidden = false;
    $('accionesEditor').hidden = true; $('btnVolver').classList.add('oculto');
    pintarLista(); window.scrollTo(0, 0);
  }

  // ---------- Vista editor ----------
  function nuevoPaciente() {
    const d = {};
    F[fmt].campos.forEach((c) => {
      const def = String(c.def || '');
      if (def.replace('=', '').toUpperCase() === 'HOY') d[c.id] = hoy();
      else if (def) d[c.id] = def;
    });
    d.EXPEDIENTE = siguienteExpediente();
    return d;
  }
  function abrirEditor(p) {
    datos = p ? JSON.parse(JSON.stringify(p)) : nuevoPaciente();
    cambios = !p;
    const tabs = [];
    F[fmt].campos.forEach((c) => { if (c.tipo !== 'ESP' && !tabs.includes(c.tab)) tabs.push(c.tab); });
    pestana = tabs[0];
    const nav = $('pestanas'); nav.innerHTML = '';
    tabs.forEach((t) => nav.append(el('button', { type: 'button', 'aria-selected': String(t === pestana), text: t,
      onclick: (ev) => { pestana = t; [...nav.children].forEach((b) => b.setAttribute('aria-selected', String(b === ev.currentTarget))); pintarFormulario(); window.scrollTo(0, 0); } })));
    $('vistaLista').hidden = true; $('vistaEditor').hidden = false;
    $('accionesEditor').hidden = false; $('btnVolver').classList.remove('oculto');
    $('btnEliminar').hidden = !p;
    actualizarTitulo(); pintarFormulario(); window.scrollTo(0, 0);
  }
  function actualizarTitulo() {
    $('titulo').textContent = (datos.EXPEDIENTE ? datos.EXPEDIENTE + ' · ' : '') + (datos.NOMBRE || 'Nuevo paciente');
    $('estadoGuardado').textContent = cambios ? 'Sin guardar' : 'Guardado';
  }
  function marcarCambio() { cambios = true; actualizarTitulo(); }
  function poner(id, v) {
    datos[id] = v;
    if (id === 'FECHA_NAC' || id === 'PESO' || id === 'ESTATURA') {
      calcular(datos);
      ['EDAD', 'IMC'].forEach((k) => { const i = document.querySelector(`[data-id="${k}"]`); if (i) i.value = datos[k] || ''; });
    }
    marcarCambio();
  }

  function pintarFormulario() {
    const form = $('formulario'); form.innerHTML = '';
    const campos = F[fmt].campos;
    let fs = null, cont = null, secActual = null, tipoCont = null;
    for (let i = 0; i < campos.length; i++) {
      const c = campos[i];
      if (c.tab !== pestana || c.tipo === 'ESP') continue;
      const grupo = (c.tipo === 'SINO' || c.tipo === 'CHECK') ? 'sino' : 'rejilla';
      if (c.sec !== secActual) {
        secActual = c.sec;
        fs = el('fieldset', {}, el('legend', { text: c.sec }));
        form.append(fs); cont = null;
      }
      if (!cont || tipoCont !== grupo) {
        cont = el('div', { class: grupo === 'sino' ? 'rejilla-sino' : 'rejilla' }); fs.append(cont); tipoCont = grupo;
      }
      const esp = campos[i + 1] && campos[i + 1].tipo === 'ESP' ? campos[i + 1] : null;
      cont.append(crearCampo(c, esp));
    }
  }

  function crearCampo(c, esp) {
    const v = datos[c.id] || '';
    switch (c.tipo) {
      case 'MEMO': {
        const t = el('textarea', { 'data-id': c.id, id: 'f_' + c.id, rows: '3' }); t.value = v;
        t.addEventListener('input', () => poner(c.id, t.value));
        return el('div', { class: 'campo ancho' }, el('label', { for: 'f_' + c.id, text: c.lab }), t);
      }
      case 'SINO': {
        const seg = el('div', { class: 'seg' });
        ['SI', 'NO'].forEach((op) => seg.append(el('button', { type: 'button', class: v.toUpperCase() === op ? 'on' : '', text: op === 'SI' ? 'Sí' : 'No',
          onclick: (ev) => {
            const nuevo = (datos[c.id] || '').toUpperCase() === op ? '' : op;
            [...seg.children].forEach((b) => b.classList.remove('on'));
            if (nuevo) ev.currentTarget.classList.add('on');
            poner(c.id, nuevo);
          } })));
        const fila = el('div', { class: 'sino' + (esp ? ' con-esp' : '') }, el('span', { class: 'lbl', text: c.lab }), seg);
        if (esp) {
          const e = el('input', { type: 'text', placeholder: 'Especifique', 'data-id': esp.id, 'aria-label': esp.lab });
          e.value = datos[esp.id] || '';
          e.addEventListener('input', () => poner(esp.id, e.value));
          fila.append(e);
        }
        return fila;
      }
      case 'CHECK': {
        const chk = el('input', { type: 'checkbox', 'data-id': c.id }); chk.checked = !!v;
        chk.addEventListener('change', () => poner(c.id, chk.checked ? 'X' : ''));
        return el('label', { class: 'check' }, chk, c.lab);
      }
      case 'PUNTOS': return crearPuntos(c);
      default: {
        const inp = el('input', { 'data-id': c.id, id: 'f_' + c.id, type: c.tipo === 'FECHA' ? 'date' : 'text' });
        if (c.tipo === 'FECHA') {
          inp.value = aISO(v);
          inp.addEventListener('change', () => poner(c.id, deISO(inp.value)));
        } else {
          inp.value = v;
          if (['PESO', 'ESTATURA', 'TALLA', 'TEMP', 'TEMPERATURA', 'FC', 'FR', 'CINTURA'].includes(c.id)) inp.setAttribute('inputmode', 'decimal');
          inp.addEventListener('input', () => poner(c.id, inp.value));
        }
        if (AUTOMATICOS[c.id]) { inp.readOnly = true; inp.title = 'Se calcula automáticamente'; }
        const etiqueta = c.lab + (AUTOMATICOS[c.id] ? ' (automático)' : '');
        return el('div', { class: 'campo' }, el('label', { for: 'f_' + c.id, text: etiqueta }), inp);
      }
    }
  }

  // ---------- Puntos ----------
  const leerPuntos = (v) => (v || '').split('|').map((s) => s.split(';')).filter((a) => a.length >= 2 && !isNaN(+a[0]) && !isNaN(+a[1]))
    .map((a) => ({ x: +a[0], y: +a[1], n: a.slice(2).join(' ') }));
  const escribirPuntos = (arr) => arr.map((p) => `${Math.round(p.x)};${Math.round(p.y)};${p.n}`).join('|');

  function crearPuntos(c) {
    const caja = el('div', { class: 'puntos-caja' }, el('img', { src: F[fmt].imgPuntos, alt: c.lab }));
    const nombre = el('input', { type: 'text', placeholder: 'Nombre del punto (opcional)', list: 'listaNombres' });
    const lista = el('datalist', { id: 'listaNombres' });
    (F[fmt].listaPuntos || []).forEach((n) => lista.append(el('option', { value: n })));
    const dibujar = () => {
      caja.querySelectorAll('.punto').forEach((p) => p.remove());
      leerPuntos(datos[c.id]).forEach((p, k) => {
        const b = el('button', { type: 'button', class: 'punto', title: 'Quitar ' + (p.n || 'punto'),
          style: `left:${(p.x - c.x) / c.w * 100}%;top:${(p.y - c.y) / c.h * 100}%`,
          onclick: (ev) => { ev.stopPropagation(); const a = leerPuntos(datos[c.id]); a.splice(k, 1); poner(c.id, escribirPuntos(a)); dibujar(); } });
        if (p.n) b.append(el('span', { text: p.n }));
        caja.append(b);
      });
    };
    caja.addEventListener('click', (ev) => {
      const r = caja.getBoundingClientRect();
      const x = c.x + (ev.clientX - r.left) / r.width * c.w, y = c.y + (ev.clientY - r.top) / r.height * c.h;
      const a = leerPuntos(datos[c.id]);
      a.push({ x, y, n: nombre.value.replace(/[|;\r\n]/g, '').trim() });
      poner(c.id, escribirPuntos(a)); dibujar();
    });
    const ctrl = el('div', { class: 'puntos-ctrl' }, nombre, lista,
      el('button', { type: 'button', class: 'btn', text: 'Quitar último', onclick: () => { const a = leerPuntos(datos[c.id]); a.pop(); poner(c.id, escribirPuntos(a)); dibujar(); } }),
      el('button', { type: 'button', class: 'btn', text: 'Quitar todos', onclick: () => { if (confirm('¿Quitar todos los puntos?')) { poner(c.id, ''); dibujar(); } } }));
    dibujar();
    return el('div', { class: 'campo ancho' },
      el('p', { class: 'ayuda', text: 'Toque la imagen para agregar un punto con el nombre escrito abajo. Toque un punto para quitarlo.' }), caja, ctrl);
  }

  // ---------- Guardar ----------
  function guardar() {
    if (!datos.EXPEDIENTE) datos.EXPEDIENTE = siguienteExpediente();
    calcular(datos);
    const arr = leerBD(fmt);
    const i = arr.findIndex((p) => p.EXPEDIENTE === datos.EXPEDIENTE);
    datos.ULTIMA_MODIFICACION = ahora();
    if (i >= 0) arr[i] = datos; else { datos.FECHA_ALTA = ahora(); arr.push(datos); }
    try { escribirBD(fmt, arr); } catch (e) { alert('No se pudo guardar: el almacenamiento del equipo está lleno.'); return false; }
    cambios = false; $('btnEliminar').hidden = false; actualizarTitulo();
    return true;
  }

  // ---------- PDF ----------
  const imgCache = {};
  const cargarImagen = (src) => imgCache[src] || (imgCache[src] = new Promise((ok, mal) => {
    const im = new Image(); im.onload = () => ok(im); im.onerror = () => mal(new Error('No se cargó ' + src)); im.src = src;
  }));
  const hexRGB = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];

  async function generarPDF(d) {
    const fm = F[fmt];
    const imgs = await Promise.all(fm.paginas.map(cargarImagen));
    const doc = new window.jspdf.jsPDF({ unit: 'pt', format: [PAG_W, PAG_H], compress: true });
    imgs.forEach((im, k) => { if (k) doc.addPage([PAG_W, PAG_H]); doc.addImage(im, 'JPEG', 0, 0, PAG_W, PAG_H, 'p' + k, 'FAST'); });
    for (const c of fm.campos) {
      let v = String(d[c.id] || '').trim();
      if (!v || !c.pag) continue;
      doc.setPage(c.pag);
      if (c.tipo === 'SINO') {
        v = v.toUpperCase().replace('Í', 'I');
        if (v === 'SI') marca(doc, c, c.x); else if (v === 'NO') marca(doc, c, c.x2);
      } else if (c.tipo === 'CHECK') marca(doc, c, c.x);
      else if (c.tipo === 'PUNTOS') puntosPDF(doc, c, v);
      else texto(doc, c, v, c.tipo === 'MEMO');
    }
    return doc.output('blob');
  }
  function marca(doc, c, x) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(c.h * 0.95); doc.setTextColor(0, 0, 140);
    doc.text('X', x + c.w / 2, c.y + c.h / 2, { align: 'center', baseline: 'middle' });
  }
  function texto(doc, c, v, multi) {
    doc.setFont('helvetica', 'normal'); doc.setTextColor(0, 0, 140);
    v = v.replace(/\r\n?/g, '\n');
    if (!multi) v = v.replace(/\n/g, ' ');
    let fs = c.fs > 0 ? c.fs : 8, lineas;
    for (; fs > 4; fs -= 0.5) {
      doc.setFontSize(fs);
      if (multi) { lineas = doc.splitTextToSize(v, c.w - 2); if (lineas.length * fs * 1.15 <= c.h + 0.5) break; }
      else if (doc.getTextWidth(v) <= c.w - 2) break;
    }
    doc.setFontSize(fs);
    if (c.fill && /^[0-9A-F]{6}$/i.test(c.fill)) { doc.setFillColor(...hexRGB(c.fill)); doc.rect(c.x, c.y, c.w, c.h, 'F'); }
    if (multi) {
      lineas = doc.splitTextToSize(v, c.w - 2);
      const max = Math.max(1, Math.floor((c.h + 0.5) / (fs * 1.15)));
      doc.text(lineas.slice(0, max), c.x + 1, c.y + 0.5, { baseline: 'top', lineHeightFactor: 1.15 });
    } else {
      doc.text(v, c.x + 1, c.y + c.h / 2, { baseline: 'middle' });
    }
  }
  function puntosPDF(doc, c, v) {
    leerPuntos(v).forEach((p) => {
      doc.setFillColor(220, 0, 0); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.5);
      doc.circle(p.x, p.y, 2.5, 'FD');
      if (p.n) {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(c.fs > 0 ? c.fs : 6);
        const w = doc.getTextWidth(p.n) + 1.5;
        doc.setFillColor(255, 255, 255); doc.rect(p.x + 3, p.y - 4, w, 8, 'F');
        doc.setTextColor(160, 0, 0); doc.text(p.n, p.x + 3.75, p.y, { baseline: 'middle' });
      }
    });
  }

  // ---------- Archivos (compartir / abrir) ----------
  let urlActual = null;
  function ofrecerArchivo(blob, nombre, titulo, texto) {
    if (urlActual) URL.revokeObjectURL(urlActual);
    urlActual = URL.createObjectURL(blob);
    const archivo = new File([blob], nombre, { type: blob.type });
    $('dlgTitulo').textContent = titulo; $('dlgTexto').textContent = texto;
    const a = $('dlgAbrir'); a.href = urlActual; a.setAttribute('download', nombre);
    const puede = navigator.canShare && navigator.canShare({ files: [archivo] });
    $('dlgCompartir').hidden = !puede;
    $('dlgCompartir').onclick = () => navigator.share({ files: [archivo], title: nombre }).catch(() => {});
    $('dlgArchivo').showModal();
  }
  const limpiarNombre = (s) => s.replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 80);

  async function guardarYPDF() {
    if (!guardar()) return;
    const b = $('btnPDF'); b.disabled = true; b.textContent = 'Generando…';
    try {
      const blob = await generarPDF(datos);
      const nombre = limpiarNombre(`${F[fmt].prefijo}_${datos.EXPEDIENTE}_${datos.NOMBRE || 'PACIENTE'}`) + '.pdf';
      ofrecerArchivo(blob, nombre, 'PDF listo', nombre + ' — puede compartirlo, imprimirlo o guardarlo en Archivos.');
    } catch (e) { alert('No se pudo generar el PDF: ' + e.message); }
    finally { b.disabled = false; b.textContent = 'Guardar y PDF'; }
  }

  function crearRespaldo() {
    const todo = { app: 'AcuHealth', version: 1, fecha: ahora(), formatos: {} };
    Object.keys(F).forEach((k) => { todo.formatos[k] = leerBD(k); });
    const blob = new Blob([JSON.stringify(todo, null, 1)], { type: 'application/json' });
    const d = new Date();
    const nombre = `Respaldo_AcuHealth_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
    localStorage.setItem('acu_ultimo_respaldo', ahora()); pintarLista();
    ofrecerArchivo(blob, nombre, 'Respaldo listo', nombre + ' — guárdelo en Archivos, iCloud Drive o envíelo por correo.');
  }
  function restaurar(file) {
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(r.result);
        if (!j.formatos) throw new Error('El archivo no es un respaldo de AcuHealth.');
        let n = 0;
        Object.keys(F).forEach((k) => {
          const arr = leerBD(k);
          (j.formatos[k] || []).forEach((p) => {
            const i = arr.findIndex((q) => q.EXPEDIENTE === p.EXPEDIENTE);
            if (i >= 0) arr[i] = p; else arr.push(p);
            n++;
          });
          escribirBD(k, arr);
        });
        alert(`Respaldo restaurado: ${n} pacientes.`); pintarLista();
      } catch (e) { alert('No se pudo restaurar: ' + e.message); }
    };
    r.readAsText(file);
  }
  function exportarCSV() {
    const campos = F[fmt].campos.map((c) => c.id).concat(['FECHA_ALTA', 'ULTIMA_MODIFICACION']);
    const q = (s) => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
    const filas = [campos.map(q).join(',')].concat(leerBD(fmt).map((p) => campos.map((k) => q(p[k])).join(',')));
    const blob = new Blob(['\ufeff' + filas.join('\r\n')], { type: 'text/csv' });
    ofrecerArchivo(blob, `Pacientes_${F[fmt].titulo}.csv`, 'Archivo para Excel listo', 'Se abre en Excel con una fila por paciente.');
  }

  // ---------- Eventos ----------
  $('btnNuevo').onclick = () => abrirEditor(null);
  $('btnVolver').onclick = mostrarLista;
  $('buscar').oninput = pintarLista;
  $('btnGuardar').onclick = () => { if (guardar()) $('estadoGuardado').textContent = 'Guardado ✓'; };
  $('btnPDF').onclick = guardarYPDF;
  $('btnEliminar').onclick = () => {
    if (!confirm(`¿Eliminar al paciente ${datos.EXPEDIENTE} ${datos.NOMBRE || ''}? No se puede deshacer.`)) return;
    escribirBD(fmt, leerBD(fmt).filter((p) => p.EXPEDIENTE !== datos.EXPEDIENTE));
    cambios = false; mostrarLista();
  };
  $('btnRespaldo').onclick = crearRespaldo;
  $('btnCSV').onclick = exportarCSV;
  $('archivoRestaurar').onchange = (e) => { if (e.target.files[0]) restaurar(e.target.files[0]); e.target.value = ''; };
  $('dlgCerrar').onclick = () => $('dlgArchivo').close();
  window.addEventListener('beforeunload', (e) => { if (cambios) { e.preventDefault(); e.returnValue = ''; } });

  aplicarTema(); pintarSelector(); pintarLista();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  window.__acu = { generarPDF, leerBD, F };
})();
