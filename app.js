{
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const TIPO = { mensual: 'Nómina mensual', extra: 'Paga extra', atrasos: 'Atrasos', finiquito: 'Finiquito' };
const DOCT = { contrato: 'Contrato', anexo: 'Anexo o prórroga', certificado: 'Certificado de retenciones', convenio: 'Convenio o tablas', otro: 'Otro documento' };
const CATS = Object.fromEntries(Object.entries(Calc.CAT).map(([k, v]) => [k, v[1]]));
const eur = n => n == null || isNaN(n) ? '—' : new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' }).format(n);
const num = s => { s = String(s ?? '').replace(/[€\s%]/g, ''); if (!s) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); const n = Number(s); return isFinite(n) ? n : null; };
const txt = n => n == null || n === '' ? '' : String(n).replace('.', ',');
const uid = () => [...crypto.getRandomValues(new Uint8Array(10))].map(x => x.toString(36).padStart(2, '0')).join('');
const hoy = new Date();

const S = { calc: {}, key: null, nombres: {}, vista: 'inicio', p: 'a', y: hoy.getFullYear(), proy: true, nominas: [], documentos: [], ajustes: {}, listo: {} };
let db, puertaDoc, bajas = [], reloj, hojaSucia = false;

const avisar = t => { const a = $('#aviso'); a.innerHTML = `${/^(Guardado|Borrado|Quitado|Nada|Llave copiada)/.test(t) ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}<span>${esc(t)}</span>`; clearTimeout(avisar.t); avisar.t = setTimeout(() => a.textContent = '', $('svg', a) ? 2600 : 5000); };
const fallo = e => ({ 'resource-exhausted': 'Se ha llegado al límite gratuito de hoy. Vuelve a probar mañana.', 'permission-denied': 'No hay permiso para acceder a los datos. Bloquea la app y vuelve a entrar.', 'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos y repite.' })[e?.code] || 'No se ha podido completar. Comprueba la conexión y repite.';
const malaClave = e => ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(e?.code) || e?.name === 'OperationError';
const nombre = p => S.nombres[p] || (p === 'a' ? 'Persona 1' : 'Persona 2');
const perfil = p => S.ajustes['perfil_' + p] || {};
const fiscal = (p, y) => S.ajustes['fiscal_' + p + '_' + y] || {};
const hogar = y => S.ajustes['hogar_' + y] || {};
const suyas = (p, y) => S.nominas.filter(n => n.p === p && n.y === y).sort((a, b) => b.m - a.m || a.tipo.localeCompare(b.tipo));

// ---------- Puerta ----------
const puerta = (titulo, cuerpo) => { $('#puerta').innerHTML = `<div class="campo"><img src="logo.svg" alt="" width="96" height="96"><h1>${titulo}</h1></div><div class="cuerpo">${cuerpo}</div>`; };
function portada(de) {
  $('#app').hidden = true; scrollTo(0, 0);
  $('#puerta').innerHTML = `<div class="quien">${['a', 'b'].map(p => `<button class="${p} ${de ? '' : 'llega'}" data-entra="${p}">${esc(nombre(p))}</button>`).join('')}</div>`;
}
function entrarComo(p) {
  if (!S.key) return arrancar();
  S.p = p; S.vista = 'inicio'; S.vacT = S.vacIni = null; if (S.vacB?.p !== p) S.vacB = null;
  pasar(p, `[data-entra=${p}]`, () => { $('#puerta').innerHTML = ''; $('#app').hidden = false; pintar(); scrollTo(0, 0); animarVista(); }, 'header').then(() => { contarNovedades(); if (!hoja.open) avisarVac(); });
}
// ---------- Versión y actualizaciones ----------
// El número sale de index.html (app.js?v=N); la última publicada, de version.json, que se pide siempre sin caché
const VERSION = +new URL(document.currentScript.src).searchParams.get('v') || 0;
let novedades = [];
const ultima = () => Math.max(0, ...novedades.map(n => n.v));
async function buscarVersion() {
  const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw Error('version'); novedades = await r.json();
  $('#nueva').hidden = !(ultima() > VERSION); return ultima() > VERSION;
}
async function actualizar() {
  $('#nueva').disabled = true; $('#nueva').textContent = 'Actualizando…';
  try { await fetch(location.pathname, { cache: 'reload' }); } catch {}
  location.replace(location.pathname + '?v=' + ultima());
}
async function pulsarVersion(b) {
  if (ultima() > VERSION) return actualizar();
  const antes = b.textContent; b.disabled = true; b.textContent = 'Buscando…';
  try { if (await buscarVersion()) { b.textContent = `Actualizar a la versión ${ultima()}`; } else { b.textContent = antes; avisar(`Ya tienes la última versión, la ${VERSION}`); } }
  catch { b.textContent = antes; avisar('No se ha podido comprobar. Revisa la conexión.'); }
  b.disabled = false;
}
const botonVersion = () => `<button type="button" data-version>${ultima() > VERSION ? `Actualizar a la versión ${ultima()}` : 'Buscar actualización'}</button>`;
const listaNovedades = l => l.map(n => `<section><h3>Versión ${n.v}</h3><p class="mut">${esc(n.fecha)}</p><ul>${n.cambios.map(c => `<li>${esc(c)}</li>`).join('')}</ul></section>`).join('');
function hojaNovedades(l = novedades.filter(n => n.v <= VERSION)) {
  H = { clase: 'novedades', pags: [] }; hojaSucia = false;
  hoja.innerHTML = `<div class="hoja"><div class="barra ${S.p}"><h2>Novedades</h2><button type="button" id="h-cerrar" class="plano">Cerrar</button></div>${listaNovedades(l) || '<p>No se han podido cargar.</p>'}</div>`;
  if (!hoja.open) hoja.showModal(); hoja.scrollTop = 0;
}
// Una sola vez por dispositivo y versión, al entrar en un perfil
function contarNovedades() {
  try { const v = +localStorage.getItem('parne-version') || 0, l = novedades.filter(n => n.v <= VERSION && n.v > v); if (!l.length || hoja.open || $('#app').hidden) return; hojaNovedades(l); localStorage.setItem('parne-version', VERSION); } catch {}
}
document.addEventListener('click', e => { const b = e.target.closest('[data-version],#nueva,#b-novedades'); if (!b) return; if (b.id === 'nueva') actualizar(); else if (b.id === 'b-novedades') hojaNovedades(); else pulsarVersion(b); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) buscarVersion().catch(() => {}); });
buscarVersion().catch(() => {});

async function arrancar() {
  puerta('Parné', '<p>Abriendo…</p>');
  if (!Cripto.disponible()) return puerta('Parné', '<p>Este navegador no permite cifrar los datos, así que la app no se puede abrir aquí. Prueba con otro navegador actualizado.</p>');
  if (!window.PARNE?.projectId) return puerta('Parné', '<p>Falta conectar la base de datos.</p>');
  try { if (!db) { Nube.iniciar(PARNE); db = Nube.db; } puertaDoc = await Nube.puerta(); }
  catch (e) { return puerta('Parné', `<p>${esc(fallo(e))}</p><button id="otra" class="pri">Reintentar</button>`); }
  puertaDoc ? pedirCodigo() : crearCodigo();
}
function pedirCodigo() {
  puerta('Parné', `<form id="f-entrar" class="cuerpo" style="padding:0;width:100%"><label>Código de acceso<input id="codigo-pass" type="password" autocomplete="current-password" required></label>
    <button class="pri">Entrar</button><p id="e-puerta" class="mal" role="alert"></p><button type="button" id="b-olvido" class="plano">Cambiar el código con la llave de recuperación</button></form><p class="mut ver">Versión ${VERSION} ${botonVersion()}</p>`);
  let fallos = 0;
  $('#f-entrar').onsubmit = async e => {
    e.preventDefault(); const b = $('#f-entrar .pri'), er = $('#e-puerta'); b.disabled = true; er.textContent = '';
    try { const c = $('#codigo-pass').value, doc = await Nube.entrar(puertaDoc, c); const key = await Cripto.entrar(doc, c); S.nombres = await Cripto.leer(key, doc.nombres); S.key = key; return abrirApp(); }
    catch (x) { if (!malaClave(x)) { er.textContent = fallo(x); b.disabled = false; return; } fallos++; er.textContent = 'Ese código no es correcto.'; const f = $('#f-entrar'); f.classList.remove('no'); void f.offsetWidth; f.classList.add('no'); $('#codigo-pass').value = ''; await new Promise(r => setTimeout(r, Math.min(30000, 500 * 2 ** fallos))); b.disabled = false; }
  };
  $('#b-olvido').onclick = () => cambiarCodigo();
}
const camposCodigo = `<label>Código nuevo, de 8 caracteres o más<input id="c1-pass" type="password" autocomplete="new-password" minlength="8" required></label><label>Repite el código<input id="c2-pass" type="password" autocomplete="new-password" required></label>`;
const codigoValido = er => { const a = $('#c1-pass').value; if (a.length < 8) er.textContent = 'Usa 8 caracteres o más.'; else if (/^(\d)\1+$|^12345678/.test(a)) er.textContent = 'Ese código es demasiado fácil.'; else if (a !== $('#c2-pass').value) er.textContent = 'Los dos códigos no coinciden.'; else return a; };
function crearCodigo() {
  const llave = Cripto.nuevaLlave();
  puerta('Pon vuestro código', `<form id="f-crear" class="cuerpo" style="padding:0;width:100%"><p>Es un único código para los dos. Cifra las nóminas en el dispositivo antes de guardarlas.</p><div class="campos"><label>Tu nombre<input id="n-a" required maxlength="20" autocomplete="off"></label><label>Nombre de tu pareja<input id="n-b" required maxlength="20" autocomplete="off"></label></div>${camposCodigo}
    <p>Esta es la llave de recuperación. Es lo único que permite cambiar el código, y solo se muestra ahora:</p><div class="llave" id="ll">${llave}</div><button type="button" id="b-copiar">Copiar la llave</button>
    <label class="chk"><input type="checkbox" id="c-guardada" required>He guardado la llave en un sitio seguro</label><p class="mut">Si se pierden el código y la llave, nadie puede recuperar los datos.</p>
    <button class="pri">Crear código y entrar</button><p id="e-puerta" class="mal" role="alert"></p></form>`);
  $('#b-copiar').onclick = () => navigator.clipboard.writeText(llave).then(() => avisar('Llave copiada'), () => avisar('Cópiala a mano'));
  $('#f-crear').onsubmit = async e => {
    e.preventDefault(); const er = $('#e-puerta'), c = codigoValido(er); if (!c) return;
    const b = $('#f-crear .pri'); b.disabled = true;
    try {
      if (await Nube.puerta()) return arrancar();
      const { doc, key } = await Cripto.crear(c, llave), nombres = { a: $('#n-a').value.trim(), b: $('#n-b').value.trim() }; doc.nombres = await Cripto.sellar(key, nombres);
      await Nube.crear(c, llave, doc); S.nombres = nombres; S.key = key; abrirApp();
    } catch (x) { er.textContent = fallo(x); b.disabled = false; }
  };
}
function cambiarCodigo() {
  puerta('Cambiar el código', `<form id="f-cambiar" class="cuerpo" style="padding:0;width:100%"><label>Llave de recuperación<input id="llave-pass" autocomplete="off" autocapitalize="characters" required></label>${camposCodigo}
    <button class="pri">Cambiar código</button><p id="e-puerta" class="mal" role="alert"></p><button type="button" class="plano" id="otra">Volver</button></form>`);
  $('#f-cambiar').onsubmit = async e => {
    e.preventDefault(); const er = $('#e-puerta'), c = codigoValido(er); if (!c) return; const b = $('#f-cambiar .pri'); b.disabled = true;
    const llave = $('#llave-pass').value;
    try { const r = await Nube.cambiar(puertaDoc, llave, c, doc => Cripto.cambiar(doc, llave, c)); S.nombres = await Cripto.leer(r.key, r.doc.nombres); S.key = r.key; puertaDoc = await Nube.puerta(); abrirApp(); avisar('Código cambiado'); }
    catch (x) { er.textContent = malaClave(x) ? 'Esa llave no es correcta.' : fallo(x); b.disabled = false; }
  };
}
$('#puerta').addEventListener('click', e => { if (e.target.id === 'otra') arrancar(); else if (e.target.dataset.entra) entrarComo(e.target.dataset.entra); });

function bloquear(seguir = arrancar) {
  bajas.forEach(f => f()); bajas = []; Nube.salir(); S.key = null; Object.assign(S, { calc: {}, vacB: null, vacT: null, vacIni: null, nombres: {},  nominas: [], documentos: [], ajustes: {}, listo: {} });
  hojaSucia = false; $('#visor').close(); $('#visor').innerHTML = ''; $('#hoja').close(); $('#hoja').innerHTML = ''; $('#vista').innerHTML = ''; $('#app').hidden = true; fotos.forEach(u => URL.revokeObjectURL(u)); fotos.clear(); seguir();
}
let ultimo = Date.now();
for (const ev of ['pointerdown', 'keydown', 'input']) addEventListener(ev, () => ultimo = Date.now(), true);
setInterval(() => { if (S.key && Date.now() - ultimo > 15 * 60000) bloquear(); }, 20000);

// ---------- Datos ----------
async function abrirApp() {
  portada();
  const cache = new Map(), key = S.key;
  const espera = setTimeout(() => { if (!S.listo.nominas) { $('#estado').hidden = false; $('#estado').textContent = 'Los datos tardan en llegar. Lo que ves puede estar incompleto.'; } }, 10000);
  const oir = (col, pon) => bajas.push(db.collection(col).onSnapshot(async snap => {
    const l = (await Promise.all(snap.docs.map(async d => {
      const o = d.data(), k = col + d.id + o.iv; if (!cache.has(k)) try { cache.set(k, { id: d.id, ...(await Cripto.leer(key, o)) }); } catch { return null; }
      return cache.get(k);
    }))).filter(Boolean);
    if (S.key !== key) return;
    pon(l); if (!snap.metadata.fromCache) { S.listo[col] = true; if (S.listo.nominas) { clearTimeout(espera); $('#estado').hidden = true; } }
    pintarSuave();
  }, e => { if (S.key === key) { $('#estado').hidden = false; $('#estado').textContent = fallo(e); } }));
  oir('nominas', l => S.nominas = l); oir('documentos', l => S.documentos = l); oir('ajustes', l => S.ajustes = Object.fromEntries(l.map(x => [x.id, x.valor])));
}
const guardar = async (col, id, o) => db.doc(`${col}/${id}`).set(await Cripto.sellar(S.key, o));
const ajuste = async (id, valor) => { S.ajustes[id] = valor; await guardar('ajustes', id, { valor }); };

// ---------- Adjuntos: cada página es una imagen cifrada y troceada ----------
const TROZO = 200000, fotos = new Map();
async function subir(blob) {
  const c = await Cripto.sellarBytes(S.key, new Uint8Array(await blob.arrayBuffer())), f = uid(), n = Math.ceil(c.ct.length / TROZO);
  for (let i = 0; i < n; i++) try { await db.doc(`adjuntos/${f}-${i}`).set({ d: c.ct.slice(i * TROZO, (i + 1) * TROZO) }); } catch (e) { await quitar({ f, n: i }); throw e; }
  return { f, n, iv: c.iv, kb: Math.round(c.ct.length / 1024) };
}
async function quitar(a) { for (let i = 0; i < a.n; i++) await db.doc(`adjuntos/${a.f}-${i}`).delete().catch(() => {}); }
async function foto(a) {
  if (fotos.has(a.f)) return fotos.get(a.f);
  const t = await Promise.all(Array.from({ length: a.n }, (_, i) => db.doc(`adjuntos/${a.f}-${i}`).get()));
  if (t.some(x => !x.exists)) throw new Error('falta');
  const u = URL.createObjectURL(new Blob([await Cripto.leerBytes(S.key, { iv: a.iv, ct: t.map(x => x.data().d).join('') })], { type: 'image/jpeg' })); fotos.set(a.f, u); return u;
}
const aJpeg = (cv, q = .78) => new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('imagen')), 'image/jpeg', q));
const lienzo = (w, h) => { const k = Math.min(1, 2300 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); return [c, x, k]; };
let pdfjs;
const cargarPdf = () => pdfjs ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdf.min.js'; s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js'; ok(pdfjsLib); }; s.onerror = no; document.head.append(s); });
// Abre el PDF en el móvil. Si tiene contraseña, prueba con los DNI guardados y, si no valen, la pide
async function abrirPdf(datos, h) {
  const lib = await cargarPdf(), abre = c => lib.getDocument({ data: datos.slice(0), password: c, isEvalSupported: false }).promise;
  const formas = v => { const d = Leer.limpiaDni(v), n = d.replace(/[A-Z]$/, ''); return [...new Set([v, d, d.toLowerCase(), n, n.replace(/^0+/, '')])].filter(Boolean); };
  const clave = e => e?.name === 'PasswordException', prueba = async v => { for (const c of formas(v)) try { return await abre(c); } catch (e) { if (!clave(e)) throw e; } };
  try { return { pdf: await abre() }; } catch (e) { if (!clave(e)) throw e; }
  const p0 = h.d.p; for (const p of [p0, p0 === 'a' ? 'b' : 'a']) if (perfil(p).dni) { const pdf = await prueba(perfil(p).dni); if (pdf) return { pdf, de: p }; }
  let mal = false;
  for (;;) {
    const x = await pedirClave(h, mal); if (!x) return null; const pdf = await prueba(x.v); if (!pdf) { mal = true; continue; }
    if (x.guardar) await ajuste('perfil_' + x.p, { ...perfil(x.p), dni: Leer.limpiaDni(x.v) }).catch(() => {}); return { pdf, de: x.guardar ? x.p : undefined };
  }
}
function pedirClave(h, mal) {
  return new Promise(ok => {
    const c = $('#h-clave'), p = $('#h-p').value; $('#h-est').textContent = '';
    c.innerHTML = `<h3>Este PDF tiene contraseña</h3><label>DNI con letra, o la contraseña que tenga<input id="cl-v" type="password" autocomplete="off" autocapitalize="characters"></label><p class="mal" role="alert">${mal ? 'Con esa contraseña no se abre.' : ''}</p>
      <label class="chk"><input type="checkbox" id="cl-g" checked>Recordar como DNI de ${esc(nombre(p))} para las próximas</label><div class="fila"><button type="button" class="pri" id="cl-ok">Abrir</button><button type="button" id="cl-no">Cancelar</button></div>`;
    c.hidden = false; $('#cl-v').focus(); c.scrollIntoView({ block: 'nearest' });
    const fin = x => { c.hidden = true; c.innerHTML = ''; ok(x); };
    const si = () => { const v = $('#cl-v').value.trim(); if (!v) return; const d = Leer.letraDni(Leer.limpiaDni(v)); fin({ v, p, guardar: $('#cl-g').checked && d }); };
    $('#cl-ok').onclick = si; $('#cl-no').onclick = () => fin(null); $('#cl-v').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); si(); } };
  });
}
// Reconocimiento de texto en imágenes, también en el móvil. Solo se descarga cuando hace falta
let ocr;
const cargarOcr = () => ocr ||= (async () => {
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/ocr/tesseract.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const b = new URL('vendor/ocr/', location.href.split('?')[0]).href;
  return Tesseract.createWorker('spa', 1, { workerPath: b + 'worker.min.js', corePath: b, langPath: b, gzip: true, workerBlobURL: false, cacheMethod: 'none' });
})().catch(e => { ocr = null; throw e; });
async function leerImagen(img) {
  const w = await cargarOcr(), { data } = await w.recognize(img, {}, { blocks: true });
  return Leer.lineas((data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words.map(z => ({ t: z.text, x: z.bbox.x0, x2: z.bbox.x1, y: (l.bbox.y0 + l.bbox.y1) / 2, h: (l.bbox.y1 - l.bbox.y0) * .8, sep: true }))))));
}
const cerrarOcr = () => { ocr?.then(w => w.terminate()).catch(() => {}); ocr = null; };
async function aPaginas(file, h, avisa = () => {}) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const x = await abrirPdf(await file.arrayBuffer(), h); if (!x) return null; const d = x.pdf, paginas = [], lineas = [], max = h.clase === 'nomina' ? 2 : 8;
    if (d.numPages > 30) throw { propio: 'Ese PDF tiene más de 30 páginas. Divide el documento o adjunta solo las que necesitas.' };
    let sinTexto = 0;
    for (let i = 1; i <= d.numPages; i++) {
      avisa(`Preparando página ${i} de ${d.numPages}…`);
      const pg = await d.getPage(i), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 2300 / Math.max(v0.width, v0.height) }), [c, g] = lienzo(v.width, v.height); await pg.render({ canvasContext: g, viewport: v }).promise; paginas.push(await aJpeg(c));
      const T = pg.getViewport({ scale: 1 }).transform, tz = (await pg.getTextContent()).items.filter(z => z.str?.trim()).map(z => { const m = pdfjsLib.Util.transform(T, z.transform); return { t: z.str, x: m[4], x2: m[4] + z.width, y: m[5], h: z.height || 8 }; });
      if (tz.reduce((a, z) => a + z.t.length, 0) > 60) lineas.push(...Leer.lineas(tz)); else if (i <= max) { sinTexto++; }
    }
    if (!lineas.length && sinTexto) for (let i = 1; i <= Math.min(max, d.numPages); i++) {
      avisa(`Leyendo página ${i} de ${Math.min(max, d.numPages)}. La primera vez tarda más…`); const pg = await d.getPage(i), v0 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: 2400 / Math.max(v0.width, v0.height) }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      try { lineas.push(...await leerImagen(c)); } catch { break; }
    }
    return { paginas, lineas, de: x.de, foto: !!sinTexto };
  }
  const u = URL.createObjectURL(file), im = new Image();
  try { im.src = u; await im.decode(); } catch { throw { propio: `«${file.name}» no se puede abrir. Usa una captura en JPG o PNG, o un PDF.` }; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
  const [c, x] = lienzo(im.naturalWidth, im.naturalHeight); x.drawImage(im, 0, 0, c.width, c.height); const paginas = [await aJpeg(c)]; let lineas = [];
  avisa('Leyendo la imagen. La primera vez tarda más…'); try { lineas = await leerImagen(c); } catch {}
  return { paginas, lineas, foto: true };
}

// ---------- Vistas ----------
const SEC = {
  inicio: ['Inicio', 'M4 11 12 4l8 7v9h-5v-6H9v6H4z'], nominas: ['Nóminas', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'], irpf: ['IRPF', 'M6 18 18 6M8 5.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM16 13.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z'],
  vacaciones: ['Vacaciones', 'M12 4a8 8 0 0 1 8 8H4a8 8 0 0 1 8-8zM12 12v6a2 2 0 0 0 4 0M12 2v2'], mas: ['Más', 'M5 12h.01M12 12h.01M19 12h.01']
};
const MASV = {
  calcula: ['Calculadora de IRPF', 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01'], vida: ['Vida laboral', 'M4 8h16v12H4zM9 8V4h6v4M4 13h16'],
  convenio: ['Convenio', 'M12 4v16M8 20h8M4 7h16M7 7l-3 7h6zM17 7l-3 7h6z'], documentos: ['Documentos', 'M4 6h6l2 2h8v11H4z'], ajustes: ['Ajustes', 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM9 14.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z']
};
const enNav = v => SEC[v] ? v : 'mas';
const icono = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const anios = () => [...new Set([hoy.getFullYear() + 1, hoy.getFullYear(), hoy.getFullYear() - 1, ...S.nominas.map(n => n.y)])].sort((a, b) => b - a);
let pendiente = false;
function pintarSuave() { if ($('#vista').contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { pendiente = true; return; } pintar(); }
$('#vista').addEventListener('focusout', () => setTimeout(() => { if (pendiente && S.key) { pendiente = false; pintarSuave(); } }, 50));
function pintar() {
  if (!S.key || $('#app').hidden) return;
  $('header').className = S.p + (scrollY > 6 ? ' alto' : ''); $('#b-quien span').textContent = nombre(S.p); $('#b-ajustes').toggleAttribute('aria-current', S.vista === 'ajustes');
  const sa = $('#s-anio'), ops = anios().map(y => `<option ${y === S.y ? 'selected' : ''}>${y}</option>`).join(''); if (sa.dataset.o !== ops) { sa.innerHTML = ops; sa.dataset.o = ops; } sa.hidden = ['documentos', 'ajustes', 'mas', 'vida'].includes(S.vista);
  $('#nav').style.setProperty('--i', Object.keys(SEC).indexOf(enNav(S.vista))); $('#nav').dataset.p = S.p;
  const act = $('#nav [aria-current]')?.dataset.ir; if (act !== enNav(S.vista) || !$('#nav').children.length) $('#nav').innerHTML = Object.entries(SEC).map(([k, [t, d]]) => `<button data-ir="${k}" ${enNav(S.vista) === k ? 'aria-current="page"' : ''}>${icono(d)}<span>${t}</span></button>`).join('');
  const doc = S.vista === 'documentos', f = $('#b-mas'); f.hidden = !['inicio', 'nominas', 'documentos'].includes(S.vista); $('span', f).textContent = doc ? 'Documento' : 'Nómina'; document.body.classList.toggle('en-vac', S.vista === 'vacaciones');
  $('#vista').innerHTML = (MASV[S.vista] ? '<button class="plano vuelve" data-ir="mas"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 6l-6 6 6 6"/></svg>Más</button>' : '') + V[S.vista]();
}
const totalDe = (p, y) => {
  const r = Calc.resumen(suyas(p, y), perfil(p), S.proy, fiscal(p, y).mesesFd), f = fiscal(p, y);
  return f.cert ? { ...r, bruto: f.bruto || 0, ss: f.ss || 0, retenido: f.ret || 0, cert: true, proyectado: false } : r;
};
const PAGA = { paro: 'Paro (SEPE)', trabajo: 'Otro trabajo', prestacion: 'Otra prestación (INSS, Fogasa…)' };
const otrosPag = (p, y) => fiscal(p, y).pagadores || [];
const persona = (p, y) => {
  const t = totalDe(p, y), f = fiscal(p, y), o = otrosPag(p, y), s = (l, k) => l.reduce((a, x) => a + (x[k] || 0), 0), lab = o.filter(x => x.tipo === 'trabajo');
  return { bruto: t.bruto + s(o, 'bruto'), ss: t.ss + s(o, 'ss'), retenido: t.retenido + s(o, 'ret'), laboral: t.bruto + s(lab, 'bruto'), ssLab: t.ss + s(lab, 'ss'), sindicato: f.sindicato, plan: f.plan, otrasDed: f.otrasDed, otras6500: f.otras6500, edad: y - (perfil(p).nac || y), disc: perfil(p).disc };
};
const huecos = (p, y) => { if (perfil(p).contrato === 'discontinuo') return []; const m = new Set(suyas(p, y).filter(n => n.tipo === 'mensual').map(n => n.m)), fin = y < hoy.getFullYear() ? 12 : y > hoy.getFullYear() ? 0 : hoy.getMonth(); return m.size ? Array.from({ length: fin }, (_, i) => i + 1).filter(i => i > Math.min(...m) && !m.has(i)) : []; };
const filasConv = n => Calc.convenio(n, perfil(n.p));
const lineaNomina = n => { const a = Calc.revisar(n, perfil(n.p)), c = (filasConv(n) || []).filter(f => f.dif < -2);
  return `<button data-nomina="${esc(n.id)}"><strong>${MES[n.m - 1]}${n.tipo === 'mensual' ? '' : ' · ' + TIPO[n.tipo]}</strong><strong class="num">${eur(n.liq)}</strong><span class="mut">${eur(n.dev)} brutos · IRPF ${n.irpfPct == null ? '—' : txt(n.irpfPct) + ' %'} · ${(n.files || []).length} ${(n.files || []).length === 1 ? 'captura' : 'capturas'}</span>${a.length || c.length ? `<span class="mal">${a.length ? 'Hay importes que no cuadran. ' : ''}${c.length ? 'Algo queda por debajo del convenio.' : ''}</span>` : ''}</button>`; };

const HOY = () => { const h = new Date(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}-${String(h.getDate()).padStart(2, '0')}`; };
const dmy = f => (f || '').split('-').reverse().join('/'), corta = f => { const [, m, d] = f.split('-'); return `${+d} ${MES[m - 1].slice(0, 3).toLowerCase()}`; };
const vida = p => ({ tramos: [], ...S.ajustes['vida_' + p] });
// Días laborables disponibles: los del año (24 por convenio, o los que se indiquen) más los pendientes del anterior
const cupo = (p, y) => { const d = S.ajustes['vac_' + p]?.dias?.[y] || {}, propios = d.propios ?? 24, previos = d.previos || 0; return { propios, previos, total: propios + previos, puesto: d.previos != null }; };
const mapaVac = p => Fechas.mapa(S.ajustes['vac_' + p]), otra = p => p === 'a' ? 'b' : 'a', esVac = t => t === 'y' || t === 'p';
const cuenta = (m, y, t) => Object.entries(m).filter(([d, z]) => +d.slice(0, 4) === y && (t ? z === t : esVac(z))).length;
const sobran = (p, y) => { const u = cuenta(mapaVac(p), y); return u ? Math.max(0, cupo(p, y).total - u) : null; };
// Días de vacaciones de p que no coinciden con la otra persona. Si la otra no ha puesto nada ese año, no hay con qué comparar
const sueltos = (m, p) => { const o = mapaVac(otra(p)), s = Fechas.fuera(o), con = new Set(Object.keys(o).map(d => d.slice(0, 4))); return Object.keys(m).filter(d => esVac(m[d]) && con.has(d.slice(0, 4)) && !s.has(d)).sort(); };
const tramo = g => g.de === g.a ? corta(g.de) : `${corta(g.de)} – ${corta(g.a)}`, nd = c => `${c} ${c === 1 ? 'día' : 'días'}`;

// Lo que se está eligiendo en el calendario, sin guardar todavía
const borrador = p => S.vacB?.p === p ? S.vacB.m : mapaVac(p);
const cambiosVac = p => { if (S.vacB?.p !== p) return 0; const a = mapaVac(p), b = S.vacB.m; return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(d => a[d] !== b[d]).length; };
const claseDia = (d, m, mo) => [esVac(m[d]) && 'yo-' + S.p, m[d] === 'p' && 'pend', m[d] === 'c' && 'ces', esVac(mo[d]) && 'ot-' + otra(S.p), mo[d] === 'c' && 'otc', Fechas.festivo(d) && 'fest', S.vacIni === d && 'ini'].filter(Boolean).join(' ');
const tipoVac = () => S.vacT || 'y';
function resumenVac() {
  const p = S.p, y = S.y, m = borrador(p), c = cupo(p, y), u = cuenta(m, y), up = cuenta(m, y, 'p');
  return `<span>Vacaciones de ${esc(nombre(p))} en ${y}</span><b class="medio">${u} de ${nd(c.total)}</b><span>${u > c.total ? `Se pasa en ${nd(u - c.total)}` : `Le quedan ${nd(c.total - u)}`}${c.previos ? `, ${Math.max(0, c.previos - up)} de ellos de ${y - 1}` : ''}</span>`;
}
function barraVac() {
  const p = S.p, y = S.y, m = borrador(p), c = cupo(p, y), t = tipoVac(), n = cambiosVac(p), cese = perfil(p).contrato === 'discontinuo' || !perfil(p).contrato || Object.values(m).includes('c');
  const chip = (k, a, b) => `<button data-vt="${k}" aria-pressed="${t === k}"><b>${a}</b><span>${b}</span></button>`;
  return `<div class="chips">${chip('y', `De ${y}`, `quedan ${Math.max(0, c.propios - cuenta(m, y, 'y'))}`)}${chip('p', `De ${y - 1}`, c.previos ? `quedan ${Math.max(0, c.previos - cuenta(m, y, 'p'))}` : 'pendientes')}${cese ? chip('c', 'Cese', S.vacIni ? 'toca el final' : 'del … al …') : ''}</div>${n ? `<div class="fila"><button id="va-des">Descartar</button><button class="pri" id="va-ok">Guardar ${n === 1 ? 'el cambio' : `${n} cambios`}</button></div>` : ''}`;
}
function refrescaVac() {
  const p = S.p, m = borrador(p), mo = mapaVac(otra(p)); $('#va-res').innerHTML = resumenVac(); $('#va-barra').innerHTML = barraVac();
  $$('[data-dia]').forEach(b => { const d = b.dataset.dia, c = claseDia(d, m, mo) + (d === HOY() ? ' hoy' : ''); if (b.className !== c) b.className = c; b.setAttribute('aria-pressed', !!m[d]); });
}
function tocaDia(d) {
  const p = S.p, y = +d.slice(0, 4), t = tipoVac(), m = { ...borrador(p) }, c = cupo(p, y), f = Fechas.festivo(d);
  if (t === 'c') {
    if (m[d] === 'c') { for (const g of Fechas.grupos(m)) if (g.t === 'c' && g.de <= d && g.a >= d) g.dias.forEach(x => delete m[x]); S.vacIni = null; }
    else if (!S.vacIni) { S.vacIni = d; avisar('Ahora toca el último día del cese.'); return refrescaVac(); }
    else { const [a, b] = [S.vacIni, d].sort(), l = Fechas.rango(a, b); if (l.length > 366) return avisar('Es más de un año. Toca otro día.'); if (l.some(x => esVac(m[x]))) return avisar('Hay vacaciones dentro de esas fechas. Quítalas antes.'); l.forEach(x => m[x] = 'c'); S.vacIni = null; }
  } else {
    if (f) return avisar(`El ${corta(d)} es festivo (${f}). No gasta vacaciones.`); if (m[d] === 'c') return avisar('Ese día está dentro del cese.');
    if (m[d] === t) delete m[d];
    else { const hay = t === 'p' ? c.previos : c.propios; if (cuenta(m, y, t) >= hay) return avisar(t === 'p' ? `Ya has puesto ${hay === 1 ? 'el día pendiente' : `los ${hay} días pendientes`} de ${y - 1}.` : `Ya has puesto los ${hay} días de ${y}. Puedes cambiar cuántos son arriba.`); m[d] = t; }
  }
  S.vacB = { p, m }; if (!cambiosVac(p)) S.vacB = null; refrescaVac();
}
function guardaVac(seguro) {
  const p = S.p, o = otra(p), m = borrador(p), antes = mapaVac(p), l = sueltos(m, p).filter(d => !esVac(antes[d]));
  if (l.length && !seguro) { // Pregunta antes de guardar días que no coinciden
    const ys = new Set(l.map(d => d.slice(0, 4))), suyo = Fechas.grupos(mapaVac(o), d => ys.has(d.slice(0, 4))), mios = Fechas.grupos(Object.fromEntries(l.map(d => [d, 'y']))); H = { clase: 'choque', pags: [] }; hojaSucia = false;
    hoja.innerHTML = `<div class="hoja"><div class="barra ${p}"><h2>Vacaciones</h2><button type="button" id="h-cerrar" class="plano">Cerrar</button></div><section class="caja" id="va-choque"><h3>Estas vacaciones no coinciden con las de ${esc(nombre(o))}</h3><p>No ${l.length === 1 ? 'coincide' : 'coinciden'}: ${mios.map(tramo).join(', ')}.</p><p>${esc(nombre(o))} tiene ${suyo.map(g => `${g.t === 'c' ? 'cese' : 'vacaciones'} ${g.de === g.a ? 'el ' + corta(g.de) : `del ${corta(g.de)} al ${corta(g.a)}`}`).join(', ')}.</p><p>¿Quieres ponerlas en esas fechas de todos modos?</p></section><div class="fila"><button class="pri" id="va-si">Sí, ponerlas ahí</button><button id="va-no">Cambiar días</button></div><p id="h-err" class="mal" role="alert"></p></div>`;
    $('#va-no').onclick = () => cerrarHoja(true); $('#va-si').onclick = async e => { e.target.disabled = true; if (await guardaVac(true)) cerrarHoja(true); else e.target.disabled = false; }; return abreHoja();
  }
  const { l: _, ...v } = S.ajustes['vac_' + p] || {};
  return ajuste('vac_' + p, { ...v, m }).then(() => { S.vacB = null; S.vacIni = null; pintar(); avisar('Guardado'); return true; }, e => { avisar(fallo(e)); return false; });
}

const V = {
  inicio() {
    const y = S.y, p = S.p, l = suyas(p, y), avisos = [], de = m => l.filter(n => n.m === m).reduce((a, n) => a + (n.liq || 0), 0);
    const h = huecos(p, y); if (h.length) avisos.push(['nominas', `Falta la nómina de ${h.map(i => MES[i - 1].toLowerCase()).join(', ')}`]);
    if (S.listo.ajustes && !perfil(p).cat) avisos.push(['ajustes', 'Indica la categoría y el nivel para comparar con el convenio']);
    const mal = l.filter(n => Calc.revisar(n, perfil(p)).length).length; if (mal) avisos.push(['nominas', `Hay ${mal} ${mal === 1 ? 'nómina con importes que no cuadran' : 'nóminas con importes que no cuadran'}`]);
    const sola = sueltos(mapaVac(p), p).filter(d => +d.slice(0, 4) === y).length; if (sola) avisos.push(['vacaciones', `${sola === 1 ? 'Un día de vacaciones no coincide' : `${sola} días de vacaciones no coinciden`} con las de ${nombre(p === 'a' ? 'b' : 'a')}`]);
    const max = Math.max(1, ...MES.map((_, i) => de(i + 1)));
    return `<div class="uno ${p}"><span>Neto cobrado en ${y}</span><b data-cuenta="${l.reduce((a, n) => a + (n.liq || 0), 0)}">${eur(l.reduce((a, n) => a + (n.liq || 0), 0))}</b></div>
    ${l.length ? `<section><h2>Neto de cada mes</h2><div class="barras">${MES.map((m, i) => de(i + 1) ? `<div><i>${m.slice(0, 3)}</i><div class="pis"><span class="${p} num" style="min-width:${Math.max(4, de(i + 1) / max * 100)}%">${eur(de(i + 1))}</span></div></div>` : '').join('')}</div></section>`
    : `<section class="caja"><h2>Empieza por la última nómina</h2><p>Pulsa «+ Nómina» y adjunta el PDF o una captura. La app lee los importes, los repasas y quedan guardados por persona y fecha.</p></section>`}
    ${l.length ? `<section><h2>Accesos</h2><div class="menu"><button data-ir="irpf">Borrador de la renta de ${y}</button><button data-ir="calcula">Calculadora de IRPF</button></div></section>` : ''}
    ${avisos.length ? `<section><h2>Pendiente</h2><div class="menu">${avisos.map(([v, t]) => `<button data-ir="${v}">${esc(t)}</button>`).join('')}</div></section>` : ''}`;
  },
  nominas() {
    const l = suyas(S.p, S.y);
    return `<h2>Nóminas de ${S.y}</h2>
    ${l.length ? `<div class="lista">${l.map(lineaNomina).join('')}</div>` : `<section class="caja"><h3>${S.listo.nominas ? `No hay nóminas de ${esc(nombre(S.p))} en ${S.y}` : 'Cargando nóminas…'}</h3></section>`}`;
  },
  irpf() {
    const y = S.y, h = hogar(y), op = { hijos: h.hijos || 0, menores3: h.menores3 || 0 }, P = { a: persona('a', y), b: persona('b', y) };
    const R = { a: Calc.irpf(y, [P.a], op), b: Calc.irpf(y, [P.b], op) }, J = Calc.irpf(y, [P.a, P.b], { ...op, conjunta: true });
    const sep = Calc.r2(R.a.resultado + R.b.resultado), hay = P.a.bruto && P.b.bruto, r = R[S.p], t = totalDe(S.p, y), f = fiscal(S.p, y), pf = perfil(S.p);
    const dice = v => v > 0 ? 'a pagar' : v < 0 ? 'a devolver' : 'sin diferencia', tipo = Calc.tipoRetencion(y, { ...P[S.p], ...op, temporal: pf.contrato === 'temporal' }), real = t.bruto ? Calc.r2(t.retenido / t.bruto * 100) : 0;
    const fila = (a, b, c = '') => `<tr class="${c}"><td>${a}</td><td>${b}</td></tr>`;
    const pg = otrosPag(S.p, y), ob = Calc.obligado([t.bruto, ...pg.map(x => x.bruto)], { plan: f.plan || 0 }), fd = pf.contrato === 'discontinuo';
    const linea = (t1, t2, t3, at) => `<button ${at}><strong>${t1}</strong><strong class="num">${t2}</strong><span class="mut">${t3}</span></button>`;
    return `<div class="uno ${S.p}"><span>Renta ${y} de ${esc(nombre(S.p))}, individual</span><b data-cuenta="${Math.abs(r.resultado)}">${r.bruto ? eur(Math.abs(r.resultado)) : '—'}</b><span>${r.bruto ? dice(r.resultado) : 'Añade una nómina para calcularla'}</span></div>
    ${r.bruto ? `<button class="pri" id="b-borrador">Ver el borrador con sus casillas</button>
    <section class="caja"><h3>${ob.si ? 'Tiene que presentarla' : 'No tiene obligación de presentarla'}</h3><p>${ob.porPlan ? 'Aplicar aportaciones a planes de pensiones obliga a declarar.' : `Suma ${eur(ob.total)} de ${ob.pagadores} ${ob.pagadores === 1 ? 'pagador' : 'pagadores'} y su límite es de ${eur(ob.limite)}${ob.resto > 1500 ? `, porque del segundo y siguientes cobra ${eur(ob.resto)}, más de 1.500 €` : ''}.`}${!ob.si && r.resultado < 0 ? ' Aun así le conviene, porque le sale a devolver.' : !ob.si && r.resultado > 0 ? ' Como le sale a pagar, no le conviene presentarla.' : ''}</p><p class="mut">Cuenta solo con las rentas del trabajo que hay en la app.</p></section>` : ''}
    <section><h2>Quién le paga</h2><div class="lista">${linea('Menzies', eur(t.bruto), `${t.cert ? 'Según el certificado' : t.proyectado ? `${t.meses} ${t.meses === 1 ? 'mes guardado' : 'meses guardados'} y el resto estimado` : 'Según las nóminas guardadas'} · Retenido ${eur(t.retenido)}`, 'data-ir="nominas"')}
      ${pg.map((x, k) => linea(esc(x.nombre || PAGA[x.tipo]), eur(x.bruto), `${x.nombre ? PAGA[x.tipo] + ' · ' : ''}Retenido ${eur(x.ret || 0)}`, `data-pag="${k}"`)).join('')}</div>
      <button data-pag="nuevo">Añadir otro pagador</button><button data-ir="calcula">Calcular qué IRPF le corresponde</button>
      ${fd && !pg.some(x => x.tipo === 'paro') ? '<p class="mut">Si ha cobrado el paro en los meses sin llamamiento, añade al SEPE con los importes de su certificado.</p>' : ''}</section>
    ${fd && !f.cert && !f.mesesFd ? '<p class="mut">Al ser fijo discontinuo, solo se cuentan los meses guardados. Para estimar el resto, indica abajo cuántos meses trabajará.</p>' : `<label class="chk"><input type="checkbox" id="c-proy" ${S.proy ? 'checked' : ''}>${fd ? 'Completar los meses de trabajo previstos' : 'Completar el año con una estimación'}</label>`}
    ${y >= 2027 ? '<p class="mal">2027 es provisional: usa la deducción y las retenciones ya aprobadas para 2027, con las escalas de la renta vigentes en 2026.</p>' : y < 2025 ? '<p class="mal">Los parámetros de la app son de 2025 en adelante. Este año es solo orientativo.</p>' : ''}
    <div class="dos" style="display:grid;gap:24px"><section><h2>Cómo sale la cuenta</h2><p class="mut">${t.cert ? 'Con el certificado de retenciones.' : t.proyectado ? `Con ${t.meses} ${t.meses === 1 ? 'mes guardado' : 'meses guardados'} y el resto estimado.` : 'Con las nóminas guardadas.'}</p>
    <table>${fila('Bruto anual', eur(r.bruto))}${fila('Seguridad Social', eur(-r.ss))}${r.sindicato ? fila('Cuota sindical', eur(-r.sindicato)) : ''}${fila('Gastos deducibles', eur(-r.gastos))}${r.reduccion ? fila('Reducción por trabajo', eur(-r.reduccion)) : ''}${r.plan ? fila('Plan de pensiones', eur(-r.plan)) : ''}${fila('Base liquidable', eur(r.base))}${fila('Cuota estatal', eur(r.cuotaE))}${fila('Cuota de Andalucía', eur(r.cuotaA))}${r.otrasDed ? fila('Otras deducciones', eur(-r.otrasDed)) : ''}${r.ded ? fila('Deducción por rentas bajas', eur(-r.ded)) : ''}${fila('IRPF del año', eur(r.cuota))}${fila('Ya retenido', eur(-r.retenido))}${fila(r.resultado >= 0 ? 'A pagar' : 'A devolver', eur(Math.abs(r.resultado)), 'tot')}</table>
    ${r.bruto && !pg.length ? `<p>Se le retiene un ${txt(real)} % de media. El algoritmo oficial da un ${txt(tipo)} % con estos datos.</p>` : ''}<p class="mut">Mínimos aplicados: ${eur(r.minE)} estatal y ${eur(r.minA)} andaluz. Es una estimación: el borrador de Hacienda es el que vale.</p></section>
    <section><details id="d-datos" ${S.datos ? 'open' : ''}><summary><b>Ajustar con hijos, deducciones o certificado</b></summary><form id="f-fiscal" class="campos">
      <label>Hijos a cargo<input id="i-hijos" inputmode="numeric" value="${txt(h.hijos)}"></label><label>De ellos, menores de 3<input id="i-men3" inputmode="numeric" value="${txt(h.menores3)}"></label>
      ${fd ? `<label>Meses de trabajo previstos en ${y}<input id="i-fd" inputmode="numeric" value="${txt(f.mesesFd)}"></label>` : ''}<label>Cuota sindical al año<input id="i-sind" inputmode="decimal" value="${txt(f.sindicato)}"></label><label>Aportación a pensiones<input id="i-plan" inputmode="decimal" value="${txt(f.plan)}"></label><label>Deducciones de Andalucía, en euros<input id="i-otrasd" inputmode="decimal" value="${txt(f.otrasDed)}"></label>
      <label class="chk" style="grid-column:1/-1"><input type="checkbox" id="i-6500" ${f.otras6500 ? 'checked' : ''}>Tiene más de 6.500 € de rentas que no son del trabajo</label>
      <label class="chk" style="grid-column:1/-1"><input type="checkbox" id="i-cert" ${f.cert ? 'checked' : ''}>Usar el certificado de Menzies en vez de las nóminas</label>
      <label>Bruto del certificado<input id="i-cb" inputmode="decimal" value="${txt(f.bruto)}"></label><label>Seguridad Social<input id="i-cs" inputmode="decimal" value="${txt(f.ss)}"></label><label>Retenciones<input id="i-cr" inputmode="decimal" value="${txt(f.ret)}"></label>
      <button class="pri" style="grid-column:1/-1">Guardar y recalcular</button></form></details>
      <details><summary><b>Deducciones de Andalucía que conviene mirar</b></summary><ul style="padding-left:20px"><li>Alquiler de la vivienda habitual, con requisitos de edad y renta.</li><li>Gastos educativos de los hijos.</li><li>Nacimiento o adopción, y familia numerosa.</li><li>Enfermedad celíaca, gimnasio o deporte, y gastos veterinarios.</li><li>Defensa jurídica en asuntos laborales.</li></ul><p class="mut">Comprueba los requisitos en el <a href="https://sede.agenciatributaria.gob.es/Sede/ayuda/manuales-videos-folletos/manuales-practicos/irpf-2025/presentacion.html" target="_blank" rel="noopener">manual de la Agencia Tributaria</a> y suma el importe en «Deducciones de Andalucía».</p></details></section></div>
    ${hay ? `<details><summary><b>Comparar con la declaración conjunta</b></summary><p>${J.resultado < sep ? `Si estáis casados, la conjunta saldría mejor por ${eur(sep - J.resultado)}.` : `Por separado sale mejor por ${eur(J.resultado - sep)}.`} Por separado: ${eur(Math.abs(sep))} ${dice(sep)} entre los dos. Conjunta: ${eur(Math.abs(J.resultado))} ${dice(J.resultado)}.</p></details>` : ''}`;
  },
  convenio() {
    const y = S.y, pf = perfil(S.p), T = Calc.tablaDe(y, pf), j = (pf.jornada || 100) / 100, l = suyas(S.p, y).map(n => [n, filasConv(n)]).filter(x => x[1]?.length);
    const suma = f => f.reduce((s, x) => s + (/sector$/.test(x.que) || x.dif > -2 ? 0 : x.dif), 0), falta = l.reduce((a, [, f]) => a + suma(f), 0), suelo = l.filter(([, f]) => f.some(x => /sector$/.test(x.que) && x.dif < -2)).length;
    const tabla = f => `<table><thead><tr><th>Concepto</th><th>Convenio</th><th>Cobrado</th><th>Diferencia</th></tr></thead><tbody>${f.map(x => `<tr><td>${esc(x.que)}${x.nota ? `<br><span class="mut">${esc(txt(x.nota).replace(/(\d)\.(\d)/g, '$1,$2'))}</span>` : ''}</td><td>${eur(x.esperado)}</td><td>${eur(x.cobrado)}</td><td class="${x.dif < -2 ? 'mal' : ''}">${eur(x.dif)}</td></tr>`).join('')}</tbody></table>`;
    return `${y < 2025 ? `<section class="caja"><h3>No hay tablas de ${y} en la app</h3><p>Las tablas cargadas son las de 2025 y 2026.</p></section>` : !T ? `<section class="caja"><h3>Falta el puesto de ${esc(nombre(S.p))}</h3><p>Indica en Ajustes su categoría, su nivel y su porcentaje de jornada. Suelen venir en la cabecera de la nómina o en el contrato.</p><button data-ir="ajustes" class="pri">Ir a Ajustes</button></section>`
    : `<section><h2>${!l.length ? 'Añade una nómina para comparar' : falta < -2 ? `Hasta ${eur(-falta)} por debajo de las tablas` : 'Lo comparado llega a las tablas'}</h2>
      ${suelo ? `<p class="mal">En ${suelo} ${suelo === 1 ? 'nómina' : 'nóminas'} el sueldo fijo no llega al mínimo del convenio del sector. El de Menzies obliga a compensarlo en cómputo anual.</p>` : ''}
      <p>${esc(T.cat)}, nivel ${T.nivel}, al ${txt(pf.jornada || 100)} % de jornada. Cada mes: ${eur(T.base * j)} de base${T.funciones ? `, ${eur(T.funciones * j)} de función` : ''}${T.progresion ? `, ${eur(T.progresion * j)} de progresión` : ''}. Dos pagas extra de ${eur(T.base * j)}.</p>
      <p class="mut">Una diferencia es una pista para revisar, no una prueba. Puede deberse a un ad personam, a días de baja o a un mes incompleto. Los variables se cobran al mes siguiente, así que los de enero pueden ir con el precio del año anterior.</p></section>
      ${l.map(([n, f]) => `<section><h3>${MES[n.m - 1]}${n.tipo === 'mensual' ? '' : ' · ' + TIPO[n.tipo]}</h3>${tabla(f)}</section>`).join('')}
      <section><details><summary><b>Precios de los variables en ${T.year}</b></summary><table><tbody>${Object.entries(T.unidad).map(([k, v]) => `<tr><td>${Calc.CLAVES[k]}</td><td>${eur(v)}</td></tr>`).join('')}</tbody></table></details></section>`}
    <section class="caja"><h3>De dónde salen las tablas</h3><p>Las de 2025 son las del <a href="https://www.boe.es/diario_boe/txt.php?id=BOE-A-2023-25956" target="_blank" rel="noopener">convenio de Menzies</a>, tal como están en el BOE. El mínimo del sector es el <a href="https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-7015" target="_blank" rel="noopener">publicado para 2025 y 2026</a>.</p>
      ${y >= 2026 ? `<p><b>Las de Menzies de 2026 están calculadas</b>: a las de 2025 se les suma el 1 % y luego el 3,8 % de IPC, según la cláusula de actualización del convenio. No hemos encontrado una tabla de Menzies de 2026 publicada.</p>` : ''}${y > 2026 ? `<p>Para ${y} se usan las de 2026 hasta que se publiquen otras.</p>` : ''}</section>`;
  },
  mas() {
    return `<h2>Más</h2><div class="menu grande">${Object.entries(MASV).map(([k, [t, d]]) => `<button data-ir="${k}">${icono(d)}<span>${t}</span></button>`).join('')}</div>`;
  },
  calcula() {
    const p = S.p, y = S.y, t = totalDe(p, y), pf = perfil(p), h = hogar(y), o = otrosPag(p, y), f = fiscal(p, y), c = S.calc[p + y] || { bruto: t.bruto || null, ss: t.ss || null, situacion: f.situacion || 3 };
    const r = Calc.retencion(y, { bruto: c.bruto || 0, ss: c.ss ?? 0, situacion: c.situacion, hijos: h.hijos || 0, menores3: h.menores3 || 0, edad: y - (pf.nac || y), disc: pf.disc, temporal: pf.contrato === 'temporal' });
    const ult = suyas(p, y).find(n => n.irpfPct != null && n.tipo === 'mensual'), dif = ult ? Calc.r2(ult.irpfPct - r.tipo) : null, pagas = pf.pagas === 12 ? 12 : 14;
    const R = Calc.irpf(y, [persona(p, y)], { hijos: h.hijos || 0, menores3: h.menores3 || 0 }), otroRet = o.reduce((a, x) => a + (x.ret || 0), 0), cero = t.bruto ? Math.max(0, (R.cuota - otroRet) / t.bruto * 100) : 0;
    const fila = (a, b, k = '') => `<tr class="${k}"><td>${a}</td><td>${b}</td></tr>`;
    return `<div class="uno ${p}"><span>IRPF que le corresponde a ${esc(nombre(p))} en ${y}</span><b>${c.bruto ? txt(r.tipo) + ' %' : '—'}</b><span>${c.bruto ? `${eur(r.anual)} al año` : 'Pon el sueldo bruto anual'}</span></div>
    ${dif != null && c.bruto ? `<section class="caja"><h3>${Math.abs(dif) < .5 ? 'La nómina retiene lo que toca' : dif < 0 ? 'Le están reteniendo de menos' : 'Le están reteniendo de más'}</h3><p>En ${MES[ult.m - 1].toLowerCase()} le retuvieron un ${txt(ult.irpfPct)} %${Math.abs(dif) < .5 ? '.' : ` y el cálculo oficial da un ${txt(r.tipo)} %.`}</p></section>` : ''}
    <section><h2>Datos del cálculo</h2><form id="f-calc" class="campos"><label>Bruto anual<input id="ca-bruto" inputmode="decimal" value="${txt(c.bruto)}"></label><label>Seguridad Social al año<input id="ca-ss" inputmode="decimal" value="${txt(c.ss)}"></label>
      <label style="grid-column:1/-1">Situación familiar<select id="ca-sit">${opt({ 3: 'Pareja con ingresos, o sin hijos', 2: 'Matrimonio, y su pareja gana menos de 1.500 € al año', 1: 'Sin pareja y con hijos a cargo' }, c.situacion)}</select></label>
      <label>Hijos a cargo<input id="ca-hijos" inputmode="numeric" value="${txt(h.hijos)}"></label><label>De ellos, menores de 3<input id="ca-men3" inputmode="numeric" value="${txt(h.menores3)}"></label><button class="pri" style="grid-column:1/-1">Calcular</button></form>
      <p class="mut">${t.bruto ? `El bruto y la Seguridad Social salen de ${t.cert ? 'su certificado' : t.proyectado ? 'sus nóminas, con el resto del año estimado' : 'sus nóminas guardadas'}. Puedes cambiarlos.` : 'Con nóminas guardadas, estos datos se rellenan solos.'} La edad, la discapacidad y el contrato salen de los ajustes.</p></section>
    ${c.bruto ? `<section><h2>Cómo sale</h2><table>${fila('Bruto anual', eur(c.bruto))}${fila('Seguridad Social', eur(-(c.ss || 0)))}${fila('Gastos deducibles', eur(-r.gastos))}${r.red ? fila('Reducción por trabajo', eur(-r.red)) : ''}${fila('Base', eur(r.base))}${fila('Mínimo personal y familiar', eur(r.min))}${r.ded ? fila('Deducción por rentas bajas', eur(-r.ded)) : ''}${fila('Tipo de retención', txt(r.tipo) + ' %', 'tot')}${fila('En cada paga, con ' + pagas, eur(r.anual / pagas))}</table>
      ${r.exento ? `<p>Hasta ${eur(r.umbral)} de bruto anual no se retiene IRPF en su situación.</p>` : ''}${r.minimo2 ? '<p>Los contratos de menos de un año tienen un mínimo del 2 %.</p>' : ''}</section>` : ''}
    ${t.bruto ? `<section class="caja"><h3>Para que la renta salga a cero</h3><p>El IRPF de todo el año será de unos ${eur(R.cuota)}. Menzies tendría que retenerle un ${txt(Calc.r2(cero))} % de media${o.length ? ', porque cada pagador retiene sin contar con el otro' : ''}. Puede pedir a la empresa que le suba la retención, pero no que se la baje.</p></section>` : ''}
    <p class="mut">Sigue el algoritmo de retenciones que publica la Agencia Tributaria para ${y >= 2027 ? 2027 : 2026}. No contempla casos como hijos con discapacidad, ascendientes a cargo o pensiones por alimentos. Para comprobarlo, usa <a href="https://sede.agenciatributaria.gob.es/Sede/ayuda/consultas-informaticas/presentacion-declaraciones-ayuda-tecnica/modelo-111/servicio-calculo-retenciones.html" target="_blank" rel="noopener">su calculadora oficial</a>.</p>`;
  },
  vida() {
    const p = S.p, v = vida(p), l = [...v.tramos].sort((a, b) => b.alta.localeCompare(a.alta)), d = Fechas.alta(l, HOY()), edad = v.emitido ? Fechas.dias(v.emitido, HOY()) - 1 : null, T = { trabajo: 'Trabajo', paro: 'Paro', vacaciones: 'Vacaciones no disfrutadas' };
    return `${l.length ? `<div class="uno ${p}"><span>Tiempo cotizado de ${esc(nombre(p))}</span><b class="medio">${Fechas.tiempo(d)}</b><span>${d.toLocaleString('es-ES')} días de alta hasta hoy</span></div>` : '<h2>Vida laboral</h2>'}
    ${edad > 180 ? `<section class="caja"><h3>Conviene actualizar el informe</h3><p>El que hay guardado es del ${dmy(v.emitido)}.</p></section>` : ''}
    <section><button class="pri" data-vida="informe">${l.length ? 'Actualizar con un informe nuevo' : 'Añadir el informe de vida laboral'}</button><p class="mut">Descárgalo en PDF desde <a href="https://portal.seg-social.gob.es/wps/portal/importass/importass/Categorias/Vida%20laboral%20e%20informes/Informes%20sobre%20tu%20situacion%20laboral/Informe%20de%20tu%20vida%20laboral" target="_blank" rel="noopener">la web de la Seguridad Social</a>. Los contratos en vigor siguen sumando días solos.</p></section>
    ${l.length ? `<section><h2>Periodos</h2><div class="lista linea-t">${l.map(x => `<button data-vida="${v.tramos.indexOf(x)}"><strong>${esc(x.emp)}</strong><span>${Fechas.dias(x.alta, x.baja && x.baja < HOY() ? x.baja : HOY()).toLocaleString('es-ES')} días</span><span class="mut">${dmy(x.alta)} – ${x.baja ? dmy(x.baja) : 'hoy'}${x.tipo !== 'trabajo' ? ' · ' + T[x.tipo] : ''}${x.ctp ? ` · Jornada del ${txt(x.ctp)} %` : ''}</span></button>`).join('')}</div></section>` : ''}
    <section><button data-vida="nuevo">Añadir un periodo a mano</button>${l.length ? `<p class="mut">Los periodos que se pisan se cuentan una sola vez.${v.total ? ` El informe${v.emitido ? ' del ' + dmy(v.emitido) : ''} decía ${v.total.toLocaleString('es-ES')} días.` : ''} El dato que vale es el del informe oficial.</p>` : ''}</section>`;
  },
  vacaciones() {
    const p = S.p, y = S.y, o = otra(p), m = borrador(p), mo = mapaVac(o), c = cupo(p, y), usados = cuenta(m, y), fd = perfil(p).contrato === 'discontinuo', enY = d => +d.slice(0, 4) === y, hoyD = HOY(), mal = new Set(sueltos(m, p)), malO = new Set(sueltos(mo, o));
    const lista = (mm, q, ms) => Fechas.grupos(mm, enY).map(g => { const x = g.dias.filter(d => ms.has(d)).length; return `<div class="it"><strong>${g.t === 'c' ? 'Cese' : 'Vacaciones'}</strong><span>${nd(g.dias.length)}</span><span class="mut">${tramo(g)}${g.t === 'p' ? ` · Pendientes de ${y - 1}` : ''}</span>${x ? `<span class="mal">${x === g.dias.length ? 'No coinciden' : `${x} de ${nd(g.dias.length)} no ${x === 1 ? 'coincide' : 'coinciden'}`} con las de ${esc(nombre(otra(q)))}</span>` : ''}</div>`; }).join('');
    const mes = i => { const mm = `${y}-${String(i + 1).padStart(2, '0')}`, num = new Date(y, i + 1, 0).getDate(), hueco = (new Date(y, i, 1).getDay() + 6) % 7, fs = [];
      const dias = Array.from({ length: num }, (_, j) => { const d = `${mm}-${String(j + 1).padStart(2, '0')}`, f = Fechas.festivo(d); if (f) fs.push(`${j + 1}, ${f}`); return `<button data-dia="${d}" class="${claseDia(d, m, mo)} ${d === hoyD ? 'hoy' : ''}" ${j ? '' : `style="grid-column:${hueco + 1}"`} aria-pressed="${!!m[d]}" ${f ? 'aria-disabled="true"' : ''} aria-label="${j + 1} de ${MES[i].toLowerCase()}${f ? ', festivo: ' + f : ''}${mo[d] ? `, ${mo[d] === 'c' ? 'cese' : 'vacaciones'} de ${esc(nombre(o))}` : ''}">${j + 1}</button>`; }).join('');
      return `<div class="mes"><h3>${MES[i]}</h3><div class="dias" aria-hidden="true">${'LMXJVSD'.split('').map(d => `<i>${d}</i>`).join('')}</div><div class="dias">${dias}</div>${fs.length ? `<p class="fs">${fs.join(' · ')}</p>` : ''}</div>`; };
    const desde = y === hoy.getFullYear() ? new Date().getMonth() : 0, meses = MES.map((_, i) => mes(i)), mia = lista(m, p, mal), suya = lista(mo, o, malO);
    return `<div class="uno ${p}" id="va-res">${resumenVac()}</div>
    <button data-cupo="1" class="cupo">Cambiar los días disponibles</button>
    ${Fechas.hayFestivos(y) ? '' : `<section class="caja"><h3>Faltan los festivos de ${y}</h3><p>La app solo tiene los oficiales de 2026 y 2027. No gastes vacaciones en un festivo de ${y} sin comprobarlo.</p></section>`}
    <section><h2>Elige los días</h2><p>Toca cada día de trabajo que quieras gastar. Vuelve a tocarlo para quitarlo.</p>
      <p class="leyenda"><span><i class="yo-${p}"></i>De ${y}</span><span><i class="yo-${p} pend"></i>De ${y - 1}</span><span><i class="ot-${o}"></i>${esc(nombre(o))}</span><span><i class="fest"></i>Festivo</span>${Object.values(m).includes('c') || Object.values(mo).includes('c') ? '<span><i class="ces"></i>Cese</span>' : ''}</p>
      ${desde ? `<details id="d-antes" ${S.antes ? 'open' : ''}><summary><b>Meses anteriores</b></summary><div class="meses">${meses.slice(0, desde).join('')}</div></details>` : ''}<div class="meses">${meses.slice(desde).join('')}</div></section>
    ${mia ? `<section><h2>Sus fechas</h2><div class="lista">${mia}</div></section>` : ''}
    ${suya ? `<section><h2>Las de ${esc(nombre(o))}</h2><div class="lista">${suya}</div></section>` : ''}
    <p class="mut">Los festivos son los de Málaga capital, donde está el aeropuerto. Una de las tandas debe durar al menos 15 días naturales, según el convenio. Las fechas las confirma la empresa.</p>
    <div id="va-barra" class="${p}">${barraVac()}</div>`;
  },
  documentos() {
    const l = S.documentos.filter(d => d.p === S.p).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
    return `<h2>Documentos</h2>
    ${l.length ? `<div class="lista">${l.map(d => `<button data-doc="${esc(d.id)}"><strong>${esc(d.titulo || DOCT[d.tipo])}</strong><span>${esc((d.fecha || '').split('-').reverse().join('/'))}</span><span class="mut">${DOCT[d.tipo] || 'Documento'} · ${(d.files || []).length} páginas</span></button>`).join('')}</div>` : `<section class="caja"><h3>${S.listo.documentos ? `Sin documentos de ${esc(nombre(S.p))}` : 'Cargando documentos…'}</h3><p>Pulsa «+ Documento» para guardar el contrato, sus anexos o el certificado de retenciones.</p></section>`}`;
  },
  ajustes() {
    const kb = [...S.nominas, ...S.documentos].flatMap(x => x.files || []).reduce((a, f) => a + (f.kb || 0), 0);
    return `<h2>Ajustes</h2><div>${[S.p].map(p => { const f = perfil(p); return `<form class="caja f-perfil" data-quien="${p}"><h3>Puesto y datos de ${esc(nombre(p))}</h3><div class="campos">
      <label>Año de nacimiento<input id="na-${p}" name="nac" inputmode="numeric" value="${txt(f.nac)}"></label>
      <label>DNI, para abrir sus nóminas<input id="dn-${p}" name="dni" autocomplete="off" autocapitalize="characters" maxlength="12" value="${esc(f.dni)}"></label>
      <label style="grid-column:1/-1">Categoría<select id="g-${p}" name="cat"><option value="">Sin indicar</option>${opt(CATS, f.cat)}</select></label>
      <label>Nivel de progresión<select id="ni-${p}" name="nivel">${[1, 2, 3, 4, 5, 6, 7].map(i => `<option ${f.nivel === i ? 'selected' : ''}>${i}</option>`).join('')}</select></label>
      <label>Jornada, en %<input id="j-${p}" name="jornada" inputmode="decimal" value="${txt(f.jornada ?? 100)}"></label>
      <label>Pagas<select id="pa-${p}" name="pagas"><option ${f.pagas !== 12 ? 'selected' : ''}>14</option><option ${f.pagas === 12 ? 'selected' : ''}>12</option></select></label>
      <label>Contrato<select id="c-${p}" name="contrato"><option value="indefinido">Indefinido</option><option value="discontinuo" ${f.contrato === 'discontinuo' ? 'selected' : ''}>Fijo discontinuo (FD)</option><option value="temporal" ${f.contrato === 'temporal' ? 'selected' : ''}>Temporal</option></select></label>
      <label>Discapacidad<select id="d-${p}" name="disc">${[[0, 'No'], [33, '33 % o más'], [65, '65 % o más']].map(([v, t]) => `<option value="${v}" ${f.disc === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div><button class="pri">Guardar</button></form>`; }).join('')}</div>
      <section><h3>Más opciones</h3><div class="menu"><button id="b-csv">Exportar las nóminas a Excel</button><button id="b-codigo">Cambiar el código</button><button id="b-cerrar">Bloquear la app</button></div>
      <p class="mut">Todo se cifra con vuestro código antes de guardarse. La app se bloquea tras 15 minutos sin uso. El código solo se cambia con la llave de recuperación.</p>
      <p class="mut">Adjuntos: ${txt((kb / 1024).toFixed(1))} MB de unos 1.000.</p></section>
    <section class="caja" id="c-version"><h3>Versión ${VERSION}</h3><div class="fila">${botonVersion()}<button type="button" id="b-novedades" class="plano">Ver novedades</button></div></section>`;
  }
};

// ---------- Hoja de nómina y documento ----------
let H = null;
const hoja = $('#hoja');
hoja.addEventListener('cancel', e => { e.preventDefault(); cerrarHoja(); });
function cerrarHoja(si) { if (hojaSucia && !si) { const c = $('#h-salir'); if (c) { c.hidden = false; c.scrollIntoView({ block: 'nearest' }); return; } } H?.pags?.forEach(x => x.nueva && URL.revokeObjectURL(x.url)); hojaSucia = false; H = null; hoja.close(); setTimeout(() => { if (!hoja.open) hoja.innerHTML = ''; }, 300); }
function abrirHoja(clase, d) { H = { clase, d: structuredClone(d), pags: (d.files || []).map(a => ({ a })), fuera: [] }; hojaSucia = false; pintarHoja(); if (!hoja.open) hoja.showModal(); hoja.scrollTop = 0; }
const opt = (o, v) => Object.entries(o).map(([k, t]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
function pintarHoja() {
  const { d, clase } = H, nom = clase === 'nomina', viejo = !!d.id;
  hoja.innerHTML = `<form class="hoja" id="f-hoja" novalidate><div class="barra ${d.p}"><h2>${nom ? (viejo ? 'Nómina' : 'Añadir nómina') : (viejo ? 'Documento' : 'Añadir documento')}</h2><button type="button" id="h-cerrar" class="plano">Cerrar</button></div>
  <div id="h-salir" class="caja" hidden><p>Hay cambios sin guardar.</p><div class="fila"><button type="button" class="pel" id="h-descartar">Descartar</button><button type="button" id="h-seguir">Seguir editando</button></div></div>
  <div class="campos"><label>De quién<select id="h-p">${opt({ a: nombre('a'), b: nombre('b') }, d.p)}</select></label>
  ${nom ? `<label>Mes<select id="h-m">${opt(Object.fromEntries(MES.map((m, i) => [i + 1, m])), d.m)}</select></label><label>Año<input id="h-y" inputmode="numeric" value="${d.y}"></label><label>Tipo<select id="h-tipo">${opt(TIPO, d.tipo)}</select></label>`
    : `<label>Tipo<select id="h-tipo">${opt(DOCT, d.tipo)}</select></label><label class="ancho">Fecha<input id="h-fecha" type="date" value="${esc(d.fecha)}"></label><label class="ancho">Título<input id="h-titulo" value="${esc(d.titulo)}"></label>`}</div>
  <section><label>Capturas, fotos o PDF<input id="h-file" type="file" accept="image/*,application/pdf" multiple></label><div class="minis" id="h-minis"></div>
  <p class="mut">Usa «Tapar» para cubrir el DNI, la cuenta bancaria o el número de la Seguridad Social antes de guardar.</p>
  <div id="h-clave" class="caja" hidden></div><p id="h-est" role="status"></p><div id="h-leido"></div></section>
  ${nom ? `<section><h3>Conceptos cobrados</h3><div id="h-con"></div><button type="button" id="h-mas">Añadir concepto</button></section>
  <section><h3>Totales</h3><div class="campos">${[['dev', 'Total devengado'], ['ss', 'Seguridad Social del trabajador'], ['irpfPct', 'IRPF, en %'], ['irpf', 'IRPF, en euros'], ['ded', 'Total deducciones'], ['liq', 'Líquido a percibir'], ['baseIrpf', 'Base de IRPF'], ['baseCC', 'Base contingencias comunes'], ['baseCP', 'Base contingencias profesionales'], ['dias', 'Días del mes (30 si completo)']].map(([k, t]) => `<label>${t}<input id="h-${k}" data-n="${k}" inputmode="decimal" value="${txt(d[k])}"></label>`).join('')}</div><div id="h-rev" class="mal"></div></section>` : ''}
  <label>Notas<textarea id="h-nota" rows="${nom ? 2 : 5}">${esc(d.nota)}</textarea></label>
  ${viejo ? '<button type="button" class="pel" id="h-borrar">Borrar</button>' : ''}
  <div id="h-conf" class="caja" hidden><p>Se borran los datos y sus capturas. No se puede deshacer.</p><button type="button" class="pel" id="h-borrar2">Borrar para siempre</button></div>
  <div class="pie"><p id="h-err" class="mal" role="alert"></p><button class="pri" id="h-ok">Guardar</button></div></form>`;
  pintarMinis(); pintarLeido(); if (nom) { pintarCon(); revisarHoja(); }
}
// Lo que se ha leído del archivo: qué falta por poner y qué datos pueden pasar a los ajustes de la persona
const CAMPO = { nac: 'Año de nacimiento', contrato: 'Contrato', jornada: 'Jornada', cat: 'Categoría', nivel: 'Nivel', pagas: 'Pagas', dni: 'DNI' }, CONT = { indefinido: 'Indefinido', discontinuo: 'Fijo discontinuo', temporal: 'Temporal' };
const dicho = (k, v) => k === 'contrato' ? CONT[v] : k === 'cat' ? CATS[v] : k === 'jornada' ? txt(v) + ' %' : v;
function pintarLeido() {
  const L = H.leido, c = $('#h-leido'); if (!c) return; if (!L) { c.innerHTML = ''; return; }
  c.innerHTML = `${L.aviso ? `<p>${esc(L.aviso)}</p>` : ''}${L.datos?.length ? `<div class="caja"><h3>Pasar a los datos de ${esc(nombre(H.d.p))}</h3>${L.datos.map((x, i) => `<label class="chk"><input type="checkbox" data-pasa="${i}" ${x.si ? 'checked' : ''}><span><b>${CAMPO[x.campo]}: ${esc(dicho(x.campo, x.valor))}</b>${x.de ? `<br><span class="mut">«…${esc(x.de.toLowerCase())}…»</span>` : ''}</span></label>`).join('')}<p class="mut">Se guardan al pulsar «Guardar». Desmarca lo que no sea correcto.</p></div>` : ''}${(L.notas || []).map(n => `<p class="mal">${esc(n)}</p>`).join('')}${L.mascara ? '<p class="mut">¿No ha leído bien este formato? Copia su plantilla y pégala en el chat con Claude. Lleva los números a cero y los nombres tapados.</p><button type="button" id="h-plantilla">Copiar plantilla sin datos</button>' : ''}`;
}
function usarLectura(h, r) {
  if (!r.lineas.length) { h.leido = { aviso: 'No se ha podido leer el texto. Escribe los datos a mano.' }; return; }
  const d = h.d, tx = Leer.texto(r.lineas), otro = d.p === 'a' ? 'b' : 'a', ids = Leer.dnis(tx); let cambio = '';
  // Si el archivo es de la otra persona, se cambia solo
  if (!d.id && !(perfil(d.p).dni && ids.includes(perfil(d.p).dni)) && (r.de === otro || (perfil(otro).dni && ids.includes(perfil(otro).dni)))) { d.p = otro; cambio = ` Es de ${nombre(otro)}, así que se guardará en su perfil.`; }
  const pf = perfil(d.p), c = Leer.leerContrato(r.lineas), nuevos = l => l.filter(x => String(pf[x.campo] ?? '') !== String(x.valor)).map(x => ({ ...x, si: true }));
  if (h.clase === 'nomina') {
    const n = Leer.leerNomina(r.lineas), con = n.conceptos;
    if (!n.es) { h.leido = { aviso: 'No parece una nómina, o su formato no se reconoce. Escribe los importes a mano.' + cambio, mascara: Leer.mascara(r.lineas) }; return; }
    if (!d.id) { if (n.m) { d.m = n.m; d.y = n.y; } d.tipo = n.tipo; if (n.dias) d.dias = n.dias; }
    for (const k of ['dev', 'ss', 'irpfPct', 'irpf', 'ded', 'liq', 'baseIrpf', 'baseCC', 'baseCP']) if (n[k] != null && d[k] == null) d[k] = n[k]; if (!d.conceptos?.length) d.conceptos = con;
    h.leido = { aviso: (n.faltan.length ? `Leída en parte. Falta: ${n.faltan.join(', ')}.` : n.cuadra ? 'Nómina leída y las sumas cuadran. Repásala antes de guardar.' : 'Nómina leída, pero las sumas no cuadran. Revisa los importes.') + cambio, mascara: n.faltan.length || !n.cuadra ? Leer.mascara(r.lineas) : '',
      datos: nuevos(c.datos.filter(x => (x.campo === 'cat' && !pf.cat) || (x.campo === 'nivel' && !pf.cat))) };
  } else {
    if (!d.fecha && c.fecha) d.fecha = c.fecha; const laboral = d.tipo === 'contrato' || d.tipo === 'anexo'; if (!laboral) { h.leido = { aviso: cambio.trim() }; return; }
    if (!d.titulo && d.tipo === 'contrato') d.titulo = 'Contrato de trabajo'; const datos = nuevos(c.datos); if (!pf.dni && c.dnis.length === 1) datos.push({ campo: 'dni', valor: c.dnis[0], si: true });
    h.leido = { aviso: (datos.length ? 'Contrato leído. Comprueba estos datos.' : c.datos.length ? 'Contrato leído. Coincide con los datos que ya tenías.' : 'No se han encontrado datos del puesto en este documento.') + cambio, datos, notas: c.notas, mascara: '' };
  }
}
function pintarCon() { $('#h-con').innerHTML = (H.d.conceptos ||= []).map((c, i) => `<div class="con" data-i="${i}"><div class="campos"><label>Concepto<input id="hc-n${i}" data-c="n" value="${esc(c.n)}"></label><label>Qué es<select id="hc-k${i}" data-c="clave">${opt(Calc.CLAVES, c.clave)}</select></label><label>Unidades<input id="hc-u${i}" data-c="u" inputmode="decimal" value="${txt(c.u)}"></label><label>Importe<input id="hc-i${i}" data-c="imp" inputmode="decimal" value="${txt(c.imp)}"></label></div><button type="button" class="plano" data-qc="${i}" aria-label="Quitar concepto">✕</button></div>`).join('') || '<p class="mut">Ninguno todavía.</p>'; }
async function pintarMinis() {
  const h = H, m = $('#h-minis'); if (!m) return;
  m.innerHTML = h.pags.map((x, i) => `<figure><button type="button" class="mini" data-ver="${i}" aria-label="Ver la página ${i + 1}"><img alt="" ${x.url ? `src="${x.url}"` : ''}><span>Ver</span></button>${x.nueva ? `<button type="button" data-tapar="${i}">Tapar</button>` : ''}<button type="button" data-qp="${i}">Quitar</button></figure>`).join('');
  for (const [i, x] of h.pags.entries()) if (!x.url) try { x.url = await foto(x.a); if (H === h) { const im = $$('#h-minis img')[i]; if (im) im.src = x.url; } } catch { if (H === h) $('#h-est').textContent = 'Alguna captura no se ha podido abrir.'; }
}
function recoger() {
  const d = H.d; d.p = $('#h-p').value; d.tipo = $('#h-tipo').value; d.nota = $('#h-nota').value;
  if (H.clase === 'nomina') { d.m = +$('#h-m').value; d.y = +$('#h-y').value; $$('[data-n]', hoja).forEach(i => d[i.dataset.n] = num(i.value)); $$('.con', hoja).forEach(f => { const c = d.conceptos[f.dataset.i]; $$('[data-c]', f).forEach(i => c[i.dataset.c] = /^(u|imp)$/.test(i.dataset.c) ? num(i.value) : i.value); }); }
  else { d.fecha = $('#h-fecha').value; d.titulo = $('#h-titulo').value; }
  return d;
}
function revisarHoja() { if (H?.clase !== 'nomina') return; const d = recoger(), a = Calc.revisar(d, perfil(d.p)); if (S.nominas.some(n => n.id !== d.id && n.p === d.p && n.y === d.y && n.m === d.m && n.tipo === d.tipo)) a.unshift(`Ya hay una ${TIPO[d.tipo].toLowerCase()} de ${nombre(d.p)} en ${MES[d.m - 1].toLowerCase()} de ${d.y}.`); $('#h-rev').innerHTML = a.map(x => `<p>${esc(txt(x).replace(/(\d)\.(\d{1,2})(?!\d)/g, '$1,$2'))}</p>`).join(''); }

async function guardarHoja() {
  const h = H, d = recoger(), er = $('#h-err'), b = $('#h-ok'), nom = h.clase === 'nomina'; er.textContent = '';
  if (nom && !(d.y > 2000 && d.y < 2100)) return er.textContent = 'Revisa el año.';
  if (nom && d.dev == null && d.liq == null) return er.textContent = 'Pon al menos el total devengado o el líquido.';
  if (!nom && !h.pags.length) return er.textContent = 'Adjunta el documento.';
  b.disabled = true; $$('button,input,select,textarea', hoja).forEach(x => x.disabled = true);
  try {
    let i = 0; for (const x of h.pags) { i++; if (!x.a) { b.textContent = `Guardando página ${i} de ${h.pags.length}…`; x.a = await subir(x.blob); } }
    const { id = uid(), ...o } = d; o.files = h.pags.map(x => x.a); await guardar(nom ? 'nominas' : 'documentos', id, o);
    for (const a of h.fuera) await quitar(a);
    const pasa = (h.leido?.datos || []).filter(x => x.si); if (pasa.length) await ajuste('perfil_' + d.p, { ...perfil(d.p), ...Object.fromEntries(pasa.map(x => [x.campo, x.valor])) });
    if (nom) { S.p = d.p; S.y = d.y; S.vista = 'nominas'; } else { S.p = d.p; S.vista = 'documentos'; }
    cerrarHoja(true); pintar(); avisar('Guardado');
  } catch (e) { $$('button,input,select,textarea', hoja).forEach(x => x.disabled = false); b.textContent = 'Guardar'; er.textContent = fallo(e); }
}
function tapar(i) {
  const h = H, x = h.pags[i], im = new Image(), d = recoger(); im.src = x.url;
  im.decode().then(() => {
    hoja.innerHTML = `<div class="hoja"><h2>Tapar datos</h2><p>Arrastra sobre lo que quieras cubrir. Lo tapado no se guarda.</p><canvas class="tapa"></canvas><div class="fila"><button id="tp-ok" class="pri">Aplicar</button><button id="tp-des">Deshacer</button><button id="tp-no">Cancelar</button></div></div>`;
    const c = $('canvas', hoja), g = c.getContext('2d'), rs = []; c.width = im.naturalWidth; c.height = im.naturalHeight; let ini = null;
    const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    const dib = () => { g.drawImage(im, 0, 0); g.fillStyle = '#000'; rs.forEach(r => g.fillRect(...r)); }; dib();
    c.onpointerdown = e => { ini = pt(e); c.setPointerCapture(e.pointerId); rs.push([...ini, 0, 0]); }; c.onpointermove = e => { if (!ini) return; const q = pt(e); rs[rs.length - 1] = [ini[0], ini[1], q[0] - ini[0], q[1] - ini[1]]; dib(); }; c.onpointerup = c.onpointercancel = () => ini = null;
    $('#tp-des').onclick = () => { rs.pop(); dib(); }; $('#tp-no').onclick = () => { h.d = d; pintarHoja(); };
    $('#tp-ok').onclick = async () => { x.blob = await aJpeg(c, .85); URL.revokeObjectURL(x.url); x.url = URL.createObjectURL(x.blob); h.d = d; hojaSucia = true; pintarHoja(); };
  });
}
function ver(i) { if (H.pags[i]?.url) abrirVisor(H.pags, i, $$('#h-minis img')[i]); }

hoja.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'f-hoja') guardarHoja(); });
hoja.addEventListener('input', e => { if (!H || !e.target.closest('#f-hoja') || e.target.id === 'h-file') return; hojaSucia = true; revisarHoja(); });
hoja.addEventListener('change', e => { if (e.target.dataset.pasa) { H.leido.datos[e.target.dataset.pasa].si = e.target.checked; hojaSucia = true; } else if (e.target.id === 'h-p' && H.leido) { recoger(); pintarLeido(); } });
hoja.addEventListener('change', async e => {
  if (e.target.id !== 'h-file') return; const h = H, est = $('#h-est'), fs = [...e.target.files], guarda = $('#h-ok'); e.target.value = ''; est.textContent = 'Preparando…'; e.target.disabled = guarda.disabled = true;
  const avisa = t => { if (H === h && est.isConnected) est.textContent = t; }, lineas = []; let de, foto, error = '';
  recoger();
  try { for (const f of fs) { const r = await aPaginas(f, h, avisa); if (H !== h) return cerrarOcr(); if (!r) continue; for (const blob of r.paginas) h.pags.push({ blob, nueva: true, url: URL.createObjectURL(blob) }); lineas.push(...r.lineas); de ??= r.de; foto ||= r.foto; } }
  catch (x) { error = x?.propio || 'No se ha podido abrir ese archivo.'; }
  cerrarOcr(); if (H !== h) return; hojaSucia = true;
  if (h.pags.some(x => x.nueva) && !error) { recoger(); usarLectura(h, { lineas, de }); if (foto && lineas.length) h.leido.aviso += ' Se ha leído de una imagen, así que puede haber cifras confundidas.'; pintarHoja(); $('#h-leido').scrollIntoView({ block: 'nearest' }); }
  else { est.textContent = error; e.target.disabled = guarda.disabled = false; pintarMinis(); }
});
hoja.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || !H) return; const D = b.dataset;
  if (b.id === 'h-cerrar') cerrarHoja(); else if (b.id === 'h-descartar') cerrarHoja(true); else if (b.id === 'h-seguir') $('#h-salir').hidden = true;
  else if (b.id === 'h-mas') { recoger(); H.d.conceptos.push({ n: '', clave: 'otro', u: null, imp: null }); hojaSucia = true; pintarCon(); $('#hc-n' + (H.d.conceptos.length - 1)).focus(); }
  else if (D.qc) { recoger(); H.d.conceptos.splice(D.qc, 1); hojaSucia = true; pintarCon(); revisarHoja(); }
  else if (D.qp) { const [x] = H.pags.splice(D.qp, 1); if (x.a) H.fuera.push(x.a); hojaSucia = true; pintarMinis(); }
  else if (b.id === 'h-plantilla') navigator.clipboard.writeText(H.leido.mascara).then(() => b.textContent = 'Plantilla copiada', () => b.textContent = 'No se ha podido copiar');
  else if (D.ver) ver(+D.ver); else if (D.tapar) tapar(+D.tapar);
  else if (b.id === 'h-borrar') $('#h-conf').hidden = false;
  else if (b.id === 'h-borrar2') { b.disabled = true; const { d, clase } = H; try { await db.doc(`${clase === 'nomina' ? 'nominas' : 'documentos'}/${d.id}`).delete(); for (const a of d.files || []) await quitar(a); cerrarHoja(true); avisar('Borrado'); } catch (x) { $('#h-err').textContent = fallo(x); b.disabled = false; } }
});

// ---------- Pagadores y borrador de la renta ----------
function hojaPagador(k) {
  const p = S.p, y = S.y, l = otrosPag(p, y), x = l[k] || { tipo: l.some(q => q.tipo === 'paro') ? 'trabajo' : 'paro' };
  H = { clase: 'pagador', pags: [] }; hojaSucia = false;
  hoja.innerHTML = `<form class="hoja" id="f-pag" novalidate><div class="barra ${p}"><h2>${l[k] ? 'Pagador' : 'Añadir pagador'}</h2><button type="button" id="h-cerrar" class="plano">Cerrar</button></div>
  <p>Copia los importes de ${y} de su certificado de retenciones. El del SEPE se descarga en su sede electrónica.</p>
  <label>Tipo<select id="pg-tipo">${opt(PAGA, x.tipo)}</select></label><label>Nombre, si quieres distinguirlo<input id="pg-nombre" maxlength="40" value="${esc(x.nombre)}"></label>
  <div class="campos"><label>Importe íntegro<input id="pg-bruto" inputmode="decimal" value="${txt(x.bruto)}"></label><label>Seguridad Social a su cargo<input id="pg-ss" inputmode="decimal" value="${txt(x.ss)}"></label><label>IRPF retenido<input id="pg-ret" inputmode="decimal" value="${txt(x.ret)}"></label></div>
  ${l[k] ? '<button type="button" class="pel" id="pg-borrar">Quitar pagador</button>' : ''}<div class="pie"><p id="h-err" class="mal" role="alert"></p><button class="pri" id="h-ok">Guardar</button></div></form>`;
  const pon = async nuevos => { const b = $('#h-ok'); b.disabled = true; try { await ajuste(`fiscal_${p}_${y}`, { ...fiscal(p, y), pagadores: nuevos }); cerrarHoja(true); pintar(); avisar('Guardado'); } catch (e) { b.disabled = false; $('#h-err').textContent = fallo(e); } };
  $('#f-pag').onsubmit = e => { e.preventDefault(); const v = i => num($('#pg-' + i).value), d = { tipo: $('#pg-tipo').value, nombre: $('#pg-nombre').value.trim(), bruto: v('bruto'), ss: v('ss') || 0, ret: v('ret') || 0 };
    if (!(d.bruto > 0)) return $('#h-err').textContent = 'Pon el importe íntegro.'; if (d.ss < 0 || d.ret < 0 || d.ss + d.ret > d.bruto) return $('#h-err').textContent = 'La Seguridad Social y el IRPF no pueden superar el importe íntegro.';
    const n = [...l]; l[k] ? n[k] = d : n.push(d); pon(n); };
  if (l[k]) $('#pg-borrar').onclick = () => pon(l.filter((_, i) => i !== +k));
  if (!hoja.open) hoja.showModal(); hoja.scrollTop = 0;
}
// Casillas del modelo 100 de 2025 (Orden HAC/277/2026, BOE-A-2026-7041)
function casillas(p, y) {
  const h = hogar(y), r = Calc.irpf(y, [persona(p, y)], { hijos: h.hijos || 0, menores3: h.menores3 || 0 }), R = Calc.r2, liqA = R(r.cuotaA - r.otrasDed);
  return { r, grupos: [
    ['Rendimientos del trabajo', [['0003', 'Retribuciones dinerarias', r.bruto], ['0012', 'Total ingresos íntegros', r.bruto], ['0013', 'Cotizaciones a la Seguridad Social', r.ss], ['0014', 'Cuotas a sindicatos', r.sindicato], ['0017', 'Rendimiento neto previo', r.previo], ['0019', 'Otros gastos deducibles', r.gastosBase], ['0021', 'Incremento por discapacidad', R(r.gastos - r.gastosBase)], ['0022', 'Rendimiento neto', r.neto], ['0023', 'Reducción por rendimientos del trabajo', r.reduccion], ['0025', 'Rendimiento neto reducido', r.reducido]]],
    ['Bases y mínimos', [['0435', 'Base imponible general', r.reducido], ['0492', 'Reducción por planes de pensiones', r.plan], ['0505', 'Base liquidable general', r.base], ['0519', 'Mínimo personal y familiar, estatal', r.minE], ['0520', 'Mínimo personal y familiar, andaluz', r.minA]]],
    ['Impuesto', [['0545', 'Cuota íntegra estatal', r.cuotaE], ['0546', 'Cuota íntegra autonómica', r.cuotaA], ['0564', 'Deducciones de Andalucía', r.otrasDed], ['0570', 'Cuota líquida estatal', r.cuotaE], ['0571', 'Cuota líquida autonómica', liqA], ['0587', 'Cuota líquida total', R(r.cuotaE + liqA)], ['0414', 'Deducción por rendimientos del trabajo', r.ded], ['0595', 'Cuota resultante', r.cuota]]],
    ['Resultado', [['0596', 'Retenciones del trabajo', r.retenido], ['0609', 'Total pagos a cuenta', r.retenido], ['0610', 'Cuota diferencial', r.resultado], ['0670', 'Resultado de la declaración', r.resultado]]]
  ].map(([t, l]) => [t, l.filter(([c, , v]) => v || !['0014', '0021', '0492', '0564', '0414'].includes(c))]) };
}
function hojaBorrador() {
  const p = S.p, y = S.y, { r, grupos } = casillas(p, y), t = totalDe(p, y), o = otrosPag(p, y); H = { clase: 'borrador', pags: [] }; hojaSucia = false;
  hoja.innerHTML = `<div class="hoja"><div class="barra ${p}"><h2>Borrador ${y}</h2><button type="button" id="h-cerrar" class="plano">Cerrar</button></div>
  <div class="uno"><span>${esc(nombre(p))}, declaración individual</span><b>${eur(Math.abs(r.resultado))}</b><span>${r.resultado > 0 ? 'a pagar' : r.resultado < 0 ? 'a devolver' : 'sin diferencia'}</span></div>
  ${t.proyectado ? '<p class="mal">Incluye meses estimados. Para presentarla, usa los importes de los certificados.</p>' : ''}
  <section><h3>Pagadores</h3><div class="scroll"><table><thead><tr><th>Pagador</th><th>Íntegro</th><th>Seg. Social</th><th>Retenido</th></tr></thead><tbody>${[{ nombre: 'Menzies', bruto: t.bruto, ss: t.ss, ret: t.retenido }, ...o].filter(x => x.bruto).map(x => `<tr><td>${esc(x.nombre || PAGA[x.tipo])}</td><td>${eur(x.bruto)}</td><td>${eur(x.ss || 0)}</td><td>${eur(x.ret || 0)}</td></tr>`).join('')}</tbody></table></div></section>
  ${grupos.map(([g, l]) => `<section><h3>${g}</h3><table class="cas"><tbody>${l.map(([c, n, v]) => `<tr class="${c === '0670' ? 'tot' : ''}"><td><span class="mut">${c}</span></td><td>${n}</td><td>${eur(v)}</td></tr>`).join('')}</tbody></table></section>`).join('')}
  <p class="mut">Los números son las casillas del modelo 100 de la Renta 2025${y > 2025 ? `. Los de ${y} pueden cambiar cuando se publique su modelo` : ''}. Solo incluye rentas del trabajo: revisa aparte cuentas, vivienda, alquileres o ventas.</p>
  <p>Este borrador no se presenta. Sirve para compararlo con el oficial en <a href="https://sede.agenciatributaria.gob.es/Sede/Renta.html" target="_blank" rel="noopener">la web de la Agencia Tributaria</a>.</p>
  <div class="pie"><button class="pri" id="bo-pdf">Imprimir o guardar en PDF</button></div></div>`;
  $('#bo-pdf').onclick = () => print(); if (!hoja.open) hoja.showModal(); hoja.scrollTop = 0;
}

// ---------- Vacaciones y vida laboral ----------
const marcoHoja = (id, p, t, cuerpo) => `<form class="hoja" id="${id}" novalidate><div class="barra ${p}"><h2>${t}</h2><button type="button" id="h-cerrar" class="plano">Cerrar</button></div>${cuerpo}<div class="pie"><p id="h-err" class="mal" role="alert"></p><button class="pri" id="h-ok">Guardar</button></div></form>`;
const abreHoja = () => { if (!hoja.open) hoja.showModal(); hoja.scrollTop = 0; };
async function guardaHoja(fn, dicho = 'Guardado') { const b = $('#h-ok'); if (b) b.disabled = true; try { await fn(); cerrarHoja(true); pintar(); avisar(dicho); } catch (e) { if (b) b.disabled = false; $('#h-err').textContent = fallo(e); } }
function hojaCupo() {
  const p = S.p, y = S.y, c = cupo(p, y), s = sobran(p, y - 1); H = { clase: 'cupo', pags: [] }; hojaSucia = false;
  hoja.innerHTML = marcoHoja('f-cupo', p, `Días de ${y}`, `<label>Días pendientes de ${y - 1}<input id="cu-prev" inputmode="numeric" value="${c.puesto ? c.previos : ''}"></label>${s ? `<div class="fila"><button type="button" id="cu-usa">Poner los ${s} que quedan</button></div><p class="mut">Es lo que sobra en ${y - 1} según las fechas guardadas en la app.</p>` : ''}
  <label>Días que le tocan en ${y}<input id="cu-prop" inputmode="numeric" value="${c.propios}"></label><p class="mut">Son 24 por año completo según el convenio. Si trabaja menos meses, pon los que le correspondan.</p><p class="mut">Confirma con la empresa que los días pendientes se pueden gastar en ${y} y hasta cuándo.</p>`);
  $('#f-cupo').oninput = () => hojaSucia = true; if (s) $('#cu-usa').onclick = () => { $('#cu-prev').value = s; hojaSucia = true; };
  $('#f-cupo').onsubmit = e => { e.preventDefault(); const a = num($('#cu-prev').value) ?? 0, b = num($('#cu-prop').value) ?? 24; if (![a, b].every(n => Number.isInteger(n) && n >= 0 && n <= 60)) return $('#h-err').textContent = 'Pon días enteros, entre 0 y 60.';
    const v = S.ajustes['vac_' + p] || {}; if (a) S.vacT = 'p'; guardaHoja(() => ajuste('vac_' + p, { ...v, dias: { ...v.dias, [y]: { propios: b, previos: a } } })); };
  abreHoja();
}
// Al entrar, avisa una vez de las vacaciones de la otra persona que no coinciden con las propias
function avisarVac() {
  const p = S.p, o = otra(p), vistos = S.ajustes['avisos_' + p]?.vistos || [], l = sueltos(mapaVac(o), o).filter(d => d >= HOY() && !vistos.includes(d));
  if (!l.length || hoja.open || $('#app').hidden || !S.key) return;
  H = { clase: 'aviso', pags: [] }; hojaSucia = false;
  hoja.innerHTML = `<div class="hoja"><div class="barra ${o}"><h2>Vacaciones de ${esc(nombre(o))}</h2><button type="button" id="h-cerrar" class="plano">Cerrar</button></div><section class="caja"><h3>Estas vacaciones no coinciden con las de ${esc(nombre(p))}</h3><p>${esc(nombre(o))} ha puesto ${nd(l.length)} que no ${l.length === 1 ? 'coincide' : 'coinciden'}: ${Fechas.grupos(Object.fromEntries(l.map(d => [d, 'y']))).map(tramo).join(', ')}.</p></section><div class="fila"><button class="pri" id="av-ver">Ver el calendario</button><button id="av-ok">Entendido</button></div></div>`;
  const visto = () => ajuste('avisos_' + p, { vistos: [...vistos.filter(d => d >= HOY() && d.length === 10), ...l] }).catch(() => {});
  $('#av-ok').onclick = () => { visto(); cerrarHoja(true); }; $('#av-ver').onclick = () => { visto(); cerrarHoja(true); S.y = +l[0].slice(0, 4); ir('vacaciones'); }; abreHoja();
}
function hojaVida(k) {
  const p = S.p, v = vida(p), T = { trabajo: 'Trabajo', paro: 'Paro o subsidio', vacaciones: 'Vacaciones no disfrutadas' }; H = { clase: 'vida', d: { p }, pags: [] }; hojaSucia = false; const h = H;
  if (k === 'informe') {
    hoja.innerHTML = marcoHoja('f-vida', p, 'Informe de vida laboral', `<p>Elige el PDF de la Seguridad Social. Se lee en este dispositivo y solo se guardan los periodos, no el archivo.</p><input type="hidden" id="h-p" value="${p}"><label>Informe en PDF o en foto<input id="vi-file" type="file" accept="application/pdf,image/*"></label><div id="h-clave" class="caja" hidden></div><p id="h-est" role="status"></p><div id="vi-lista"></div>`);
    let leido = null; $('#h-ok').disabled = true;
    $('#vi-file').onchange = async e => {
      const f = e.target.files[0], est = $('#h-est'); if (!f) return; est.textContent = 'Leyendo…'; $('#h-ok').disabled = true; $('#vi-lista').innerHTML = '';
      try { const r = await aPaginas(f, h, t => { if (H === h) est.textContent = t; }); cerrarOcr(); if (H !== h) return; if (!r) return est.textContent = '';
        leido = Fechas.vidaLaboral(r.lineas); if (!leido.tramos.length) { est.textContent = 'No se han encontrado periodos en ese archivo. Puedes añadirlos a mano.'; leido = null; return; }
        hojaSucia = true; est.textContent = `${leido.tramos.length} periodos leídos. Compáralos con el informe antes de guardar.${v.tramos.length ? ' Sustituirán a los que hay ahora.' : ''}`; $('#h-ok').disabled = false;
        const d = Fechas.alta(leido.tramos, leido.emitido || HOY()); if (leido.total && Math.abs(leido.total - d) > 3) est.textContent += ` El informe dice ${leido.total.toLocaleString('es-ES')} días y aquí salen ${d.toLocaleString('es-ES')}, así que puede faltar alguno.`;
        $('#vi-lista').innerHTML = `<div class="lista">${leido.tramos.map(x => `<div class="it"><strong>${esc(x.emp)}</strong><span class="mut">${dmy(x.alta)} – ${x.baja ? dmy(x.baja) : 'en vigor'}</span></div>`).join('')}</div>`;
      } catch (x) { cerrarOcr(); if (H === h) est.textContent = x?.propio || 'No se ha podido abrir ese archivo.'; }
    };
    $('#f-vida').onsubmit = e => { e.preventDefault(); if (leido) guardaHoja(() => ajuste('vida_' + p, { tramos: leido.tramos, emitido: leido.emitido || HOY(), total: leido.total })); };
    return abreHoja();
  }
  const x = v.tramos[k] || { emp: '', tipo: 'trabajo', alta: '', baja: '' }, viejo = !!v.tramos[k];
  hoja.innerHTML = marcoHoja('f-vida', p, viejo ? 'Periodo' : 'Añadir periodo', `<label>Empresa o situación<input id="vi-emp" maxlength="80" value="${esc(x.emp)}"></label><div class="campos"><label>Tipo<select id="vi-tipo">${opt(T, x.tipo)}</select></label><label>Jornada, en %<input id="vi-ctp" inputmode="decimal" value="${txt(x.ctp)}"></label><label class="ancho">Fecha de alta<input id="vi-alta" type="date" value="${x.alta}"></label><label class="ancho">Fecha de baja, si la hay<input id="vi-baja" type="date" value="${x.baja || ''}"></label></div>${viejo ? '<button type="button" class="pel" id="vi-borrar">Quitar periodo</button>' : ''}`);
  $('#f-vida').oninput = () => hojaSucia = true;
  $('#f-vida').onsubmit = e => { e.preventDefault(); const n = { ...x, emp: $('#vi-emp').value.trim(), tipo: $('#vi-tipo').value, ctp: num($('#vi-ctp').value), alta: $('#vi-alta').value, baja: $('#vi-baja').value || null }, er = $('#h-err');
    if (!n.emp) return er.textContent = 'Pon la empresa o la situación.'; if (!Fechas.vale(n.alta) || n.alta > HOY()) return er.textContent = 'Revisa la fecha de alta.'; if (n.baja && n.baja < n.alta) return er.textContent = 'La baja es anterior al alta.';
    const l = [...v.tramos]; viejo ? l[k] = n : l.push(n); guardaHoja(() => ajuste('vida_' + p, { ...v, tramos: l })); };
  if (viejo) $('#vi-borrar').onclick = () => guardaHoja(() => ajuste('vida_' + p, { ...v, tramos: v.tramos.filter((_, i) => i !== +k) }), 'Quitado');
  abreHoja();
}

// ---------- Visor de páginas a pantalla completa ----------
const visor = $('#visor');
function abrirVisor(pags, i, desde) {
  let k = 1, x = 0, y = 0, ult = 0, p0 = null; const dedos = new Map(); visor.classList.toggle('uno-solo', pags.length < 2);
  visor.innerHTML = `<div class="vm"><img alt="" draggable="false"></div><div class="vb"><span id="v-n" aria-live="polite"></span><button id="v-menos" aria-label="Reducir">−</button><button id="v-mas" aria-label="Ampliar">+</button><button id="v-no">Cerrar</button></div><button class="vf" id="v-ant" aria-label="Página anterior">${icono('M15 5l-7 7 7 7')}</button><button class="vf" id="v-sig" aria-label="Página siguiente">${icono('M9 5l7 7-7 7')}</button>`;
  const m = $('.vm', visor), im = $('img', visor), pon = suave => {
    const W = m.clientWidth, A = m.clientHeight, w = im.offsetWidth * k, a = im.offsetHeight * k, lx = Math.max(0, (w - W) / 2), ly = Math.max(0, (a - A) / 2); if (!dedos.size) { x = Math.max(-lx, Math.min(lx, x)); y = k > 1 ? Math.max(-ly, Math.min(ly, y)) : 0; }
    im.style.transition = suave && !quieto.matches ? 'transform .28s cubic-bezier(.2,.8,.2,1),opacity .2s' : 'none'; im.style.transform = `translate(${x}px,${y}px) scale(${k})`; };
  const amplia = (n, cx = 0, cy = 0, suave = true) => { n = Math.max(1, Math.min(6, n)); x = cx - (cx - x) * n / k; y = cy - (cy - y) * n / k; k = n; pon(suave); };
  const pagina = (n, dir = 0) => { if (n < 0 || n >= pags.length) return pon(true); i = n; k = 1; x = y = 0; im.src = pags[i].url || ''; im.alt = `Página ${i + 1}`; $('#v-n').textContent = pags.length > 1 ? `${i + 1} de ${pags.length}` : ''; $('#v-ant').disabled = !i; $('#v-sig').disabled = i === pags.length - 1; pon(); if (dir && !quieto.matches) im.animate([{ opacity: 0, transform: `translateX(${dir * 60}px)` }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); };
  const cierra = () => { visor.close(); visor.innerHTML = ''; }; visor.oncancel = e => { e.preventDefault(); cierra(); };
  $('#v-no').onclick = cierra; $('#v-mas').onclick = () => amplia(k * 1.6); $('#v-menos').onclick = () => amplia(k / 1.6); $('#v-ant').onclick = () => pagina(i - 1, -1); $('#v-sig').onclick = () => pagina(i + 1, 1);
  visor.onkeydown = e => { if (e.key === 'ArrowLeft') pagina(i - 1, -1); if (e.key === 'ArrowRight') pagina(i + 1, 1); };
  const centro = e => { const r = m.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  const gesto = () => { const v = [...dedos.values()]; return v.length > 1 ? { d: Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]) || 1, c: [(v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2] } : { d: 0, c: v[0] }; };
  m.onpointerdown = e => { m.setPointerCapture(e.pointerId); dedos.set(e.pointerId, centro(e)); p0 = { ...gesto(), x, y, k, t: Date.now(), n: dedos.size, ini: p0?.n ? p0.ini : centro(e) }; if (dedos.size === 1) p0.ini = centro(e); };
  m.onpointermove = e => { if (!dedos.has(e.pointerId) || !p0) return; dedos.set(e.pointerId, centro(e)); const g = gesto(); if (g.d && p0.d) { const n = Math.max(1, Math.min(6, p0.k * g.d / p0.d)); x = g.c[0] - (p0.c[0] - p0.x) * n / p0.k; y = g.c[1] - (p0.c[1] - p0.y) * n / p0.k; k = n; } else { x = p0.x + g.c[0] - p0.c[0]; y = p0.y + g.c[1] - p0.c[1]; } pon(); };
  m.onpointerup = m.onpointercancel = e => {
    if (!dedos.has(e.pointerId)) return; const fin = centro(e), uno = dedos.size === 1; dedos.delete(e.pointerId); if (dedos.size) { p0 = { ...gesto(), x, y, k, t: 0, n: 1, ini: null }; return; }
    const ini = p0?.ini, t = p0?.t; p0 = null; if (!uno || !ini) return pon(true); const dx = fin[0] - ini[0], dy = fin[1] - ini[1];
    if (Math.hypot(dx, dy) < 8 && Date.now() - t < 300) { if (Date.now() - ult < 320) { ult = 0; return k > 1.05 ? amplia(1) : amplia(2.6, fin[0], fin[1]); } ult = Date.now(); return pon(true); }
    if (k <= 1.02 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) && pags.length > 1) return pagina(i + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); if (k <= 1.02 && dy > 110) return cierra(); if (k <= 1.02) x = 0; pon(true);
  };
  m.onwheel = e => { e.preventDefault(); const [a, b] = centro(e); amplia(k * (e.deltaY < 0 ? 1.15 : 1 / 1.15), a, b, false); };
  visor.showModal(); pagina(i);
  // Crece desde la miniatura
  const r = desde?.getBoundingClientRect(); if (r?.width && !quieto.matches) im.decode().then(() => { const f = im.getBoundingClientRect(), e = r.width / f.width; im.animate([{ transform: `translate(${r.left + r.width / 2 - f.left - f.width / 2}px,${r.top + r.height / 2 - f.top - f.height / 2}px) scale(${e})`, opacity: .4 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }); }).catch(() => {});
}

// ---------- Movimiento ----------
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
// Del nombre elegido a su cabecera y al revés: un panel de color liso tapa el cambio y el nombre viaja encima.
// Solo se mueven el color y el texto, nunca una captura de la pantalla, para que no queden restos ni imágenes estiradas.
let pasando = false;
async function pasar(p, desde, cambiar, hasta) {
  if (pasando) return;
  if (quieto.matches || document.hidden || !document.body.animate) return cambiar();
  const mide = sel => { const e = $(sel), t = e.matches('header') ? $('#b-quien span') : e, g = document.createRange(); g.selectNodeContents(t); return { c: e.getBoundingClientRect(), t: g.getBoundingClientRect(), f: parseFloat(getComputedStyle(t).fontSize) }; };
  const W = innerWidth, A = innerHeight, F = Math.min(140, Math.max(64, W * .2)), capa = document.createElement('div'); capa.className = 'paso paso-' + p; capa.setAttribute('aria-hidden', 'true');
  capa.innerHTML = `<i></i><b style="font-size:${F}px">${esc(nombre(p))}</b>`; const [panel, texto] = capa.children;
  const caja = c => `translate(${c.left}px,${c.top}px) scale(${c.width / W},${c.height / A})`, letra = m => `translate(${m.t.left}px,${m.t.top + m.t.height / 2}px) scale(${m.f / F}) translateY(-50%)`;
  const todo = 'translate(0px,0px) scale(1,1)', mueve = (e, a, b, ms) => e.animate([{ transform: a }, { transform: b }], { duration: ms, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'both' }).finished;
  pasando = true;
  try {
    const m1 = mide(desde); panel.style.transform = caja(m1.c); texto.style.transform = letra(m1); document.body.append(capa);
    await mueve(panel, caja(m1.c), todo, 200);
    cambiar(); const m2 = mide(hasta);
    await Promise.all([mueve(panel, todo, caja(m2.c), 380), mueve(texto, letra(m1), letra(m2), 380)]);
  } finally { capa.remove(); pasando = false; }
}
function animarVista(dir = 0) {
  if (quieto.matches) return; const v = $('#vista'); v.style.setProperty('--dir', dir); v.classList.remove('entra'); void v.offsetWidth; v.classList.add('entra');
  clearTimeout(animarVista.t); animarVista.t = setTimeout(() => v.classList.remove('entra'), 1100);
  const b = $('[data-cuenta]', v), fin = +b?.dataset.cuenta; if (!fin) return; const final = b.textContent, t0 = performance.now();
  b.setAttribute('aria-label', final); const paso = t => { if (!b.isConnected) return; const k = Math.min(1, (t - t0) / 700); b.textContent = k < 1 ? eur(fin * (1 - (1 - k) ** 4)) : final; if (k < 1) requestAnimationFrame(paso); }; requestAnimationFrame(paso);
}
function ir(v) { const o = [...Object.keys(SEC), ...Object.keys(MASV)], a = o.indexOf(S.vista), b = o.indexOf(v); S.vista = v; pintar(); scrollTo(0, 0); animarVista(a < 0 || b < 0 || a === b ? 0 : Math.sign(b - a)); }

// ---------- Acciones de la página ----------
function csv() {
  const c = ['p', 'y', 'm', 'tipo', 'dev', 'ss', 'irpfPct', 'irpf', 'ded', 'liq', 'baseIrpf', 'baseCC', 'baseCP'], q = v => { v = String(v ?? ''); if (/^[=+@-]/.test(v) && isNaN(num(v))) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; };
  const f = [['Persona', 'Año', 'Mes', 'Tipo', 'Devengado', 'Seg. Social', 'IRPF %', 'IRPF', 'Deducciones', 'Líquido', 'Base IRPF', 'Base CC', 'Base CP'], ...[...S.nominas].sort((a, b) => a.p.localeCompare(b.p) || a.y - b.y || a.m - b.m).map(n => c.map(k => k === 'p' ? nombre(n.p) : k === 'tipo' ? TIPO[n.tipo] : typeof n[k] === 'number' ? txt(n[k]) : n[k]))];
  const u = URL.createObjectURL(new Blob(['\ufeff' + f.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = u; a.download = 'parne-nominas.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
$('#app').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
  if (D.ir) ir(D.ir); else if (D.pag) hojaPagador(D.pag); else if (b.id === 'b-borrador') hojaBorrador(); else if (b.id === 'b-quien') pasar(S.p, 'header', () => portada(S.p), `[data-entra=${S.p}]`); else if (b.id === 'b-cerrar') bloquear(); else if (b.id === 'b-codigo') bloquear(() => cambiarCodigo());
  else if (D.cupo) hojaCupo(); else if (D.dia) tocaDia(D.dia); else if (D.vt) { if (D.vt === 'p' && !cupo(S.p, S.y).previos) hojaCupo(); else { S.vacT = D.vt; S.vacIni = null; refrescaVac(); } } else if (b.id === 'va-ok') { b.disabled = true; Promise.resolve(guardaVac()).finally(() => b.disabled = false); } else if (b.id === 'va-des') { S.vacB = S.vacIni = null; refrescaVac(); } else if (D.vida) hojaVida(D.vida);
  else if (b.id === 'b-mas' && S.vista === 'documentos') abrirHoja('documento', { p: S.p, tipo: 'contrato', fecha: '', titulo: '' });
  else if (b.id === 'b-mas') { const h = new Date(); abrirHoja('nomina', { p: S.p, m: h.getMonth() + 1, y: h.getFullYear(), tipo: 'mensual', dias: 30, conceptos: [] }); }
  else if (D.nomina) abrirHoja('nomina', S.nominas.find(n => n.id === D.nomina)); else if (D.doc) abrirHoja('documento', S.documentos.find(n => n.id === D.doc));
  else if (b.id === 'b-csv') csv();
});
$('#s-anio').addEventListener('change', e => { S.y = +e.target.value; pintar(); animarVista(); });
$('#vista').addEventListener('toggle', e => { if (e.target.id === 'd-datos') S.datos = e.target.open; if (e.target.id === 'd-antes') S.antes = e.target.open; }, true);
$('#vista').addEventListener('change', e => { if (e.target.id === 'c-proy') { S.proy = e.target.checked; pintar(); } });
$('#vista').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, v = id => num($('#' + id).value), b = $('.pri', f); b.disabled = true;
  try {
    if (f.id === 'f-fiscal') { const h = { hijos: v('i-hijos') || 0, menores3: v('i-men3') || 0 }, x = { ...fiscal(S.p, S.y), mesesFd: $('#i-fd') ? v('i-fd') : fiscal(S.p, S.y).mesesFd ?? null, sindicato: v('i-sind'), plan: v('i-plan'), otrasDed: v('i-otrasd'), otras6500: $('#i-6500').checked, cert: $('#i-cert').checked, bruto: v('i-cb'), ss: v('i-cs'), ret: v('i-cr') }; await ajuste('hogar_' + S.y, h); await ajuste('fiscal_' + S.p + '_' + S.y, x); }
    else if (f.id === 'f-calc') { const y = S.y, h = { hijos: v('ca-hijos') || 0, menores3: Math.min(v('ca-men3') || 0, v('ca-hijos') || 0) }, sit = +$('#ca-sit').value; S.calc[S.p + y] = { bruto: v('ca-bruto'), ss: v('ca-ss'), situacion: sit }; await ajuste('hogar_' + y, { ...hogar(y), ...h }); await ajuste('fiscal_' + S.p + '_' + y, { ...fiscal(S.p, y), situacion: sit }); document.activeElement?.blur(); pintar(); animarVista(); return; }
    else { const p = f.dataset.quien, o = Object.fromEntries(new FormData(f)), dni = Leer.limpiaDni(o.dni); if (dni && !Leer.letraDni(dni)) throw { propio: 'Revisa el DNI: el número y la letra no coinciden.' }; await ajuste('perfil_' + p, { ...perfil(p), dni, nac: num(o.nac), cat: o.cat, nivel: +o.nivel || 1, jornada: num(o.jornada) || 100, pagas: +o.pagas, contrato: o.contrato, disc: +o.disc }); }
    document.activeElement?.blur(); avisar('Guardado'); pintar();
  } catch (x) { avisar(x?.propio || fallo(x)); b.disabled = false; }
});
addEventListener('scroll', () => $('header').classList.toggle('alto', scrollY > 6), { passive: true });
arrancar();
}
