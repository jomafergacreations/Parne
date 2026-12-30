// Lectura de nóminas y contratos en el propio dispositivo. Funciones puras: reciben líneas de texto con su posición.
// Línea: { y, h, c: [{ t, x, x2 }] }. Nada de lo leído sale del dispositivo y todo se revisa antes de guardar.
(function (root) {
  const N = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100, igual = (a, b, t = .021) => Math.abs(a - b) <= t;
  const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
  const NUM = /(-?)((?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,4}|\d+\.\d{1,2}(?=\s*%))(-?)(?![\d,])\s*(%?)/g;
  const valor = s => +(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);

  // Trozos sueltos (del PDF o del OCR) agrupados en líneas y, dentro de cada una, en celdas
  function lineas(trozos) {
    const l = [];
    for (const t of trozos.filter(t => t.t.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
      const u = l.at(-1); u && Math.abs(u.y - t.y) < Math.max(2, .5 * Math.min(u.h, t.h || 8)) ? u.p.push(t) : l.push({ y: t.y, h: t.h || 8, p: [t] });
    }
    return l.map(({ y, h, p }) => {
      const c = [];
      for (const t of p.sort((a, b) => a.x - b.x)) {
        // Una misma cadena puede traer varias columnas separadas por espacios
        const ancho = (t.x2 - t.x) / t.t.length; let k = 0;
        for (const s of t.t.split(/(\s{3,})/)) { const x = t.x + k * ancho; k += s.length; if (!s.trim()) continue;
          const u = c.at(-1), hueco = u ? x - u.x2 : 0;
          if (u && hueco < h * .75) { u.t += (hueco > h * .15 || t.sep ? ' ' : '') + s; u.x2 = x + s.length * ancho; } else c.push({ t: s, x, x2: x + s.length * ancho }); }
      }
      return { y, h, c: c.map(z => ({ ...z, t: z.t.replace(/\s+/g, ' ').trim() })) };
    });
  }
  const texto = l => l.map(x => x.c.map(c => c.t).join(' ')).join('\n');

  // Cada concepto con los números que le siguen, aunque haya dos tablas en la misma línea
  function tramos(ls) {
    const out = [];
    ls.forEach((l, i) => {
      let s = null, antes = [];
      for (const c of l.c) {
        let resto = c.t, nums = []; resto = resto.replace(NUM, (m, a, n, b, p, pos) => { const w = (c.x2 - c.x) / c.t.length; nums.push({ v: valor(n) * (a || b ? -1 : 1), pct: !!p, x: c.x + pos * w, x2: c.x + (pos + m.length) * w }); return ' '; }).replace(/[€%*]|\bEUR(OS)?\b/gi, ' ').trim();
        if (!nums.length && /^\d{1,3}$/.test(resto) ) { nums.push({ v: +resto, ent: true, x: c.x, x2: c.x2 }); resto = ''; }
        if (/[A-Za-zÁ-ú]{2}/.test(resto) && !/^(s\/|de|a|por|x)$/i.test(resto)) { s = { i, raw: resto.replace(/^[\d\s*.-]+(?=[A-Za-zÁ-ú])/, '').replace(/\s+/g, ' ').trim(), x: c.x, x2: c.x2, nums: [...antes, ...nums] }; s.n = N(s.raw); antes = []; out.push(s); }
        else if (s) s.nums.push(...nums); else antes.push(...nums);
      }
      if (antes.length) out.push({ i, raw: '', n: '', x: antes[0].x, x2: antes.at(-1).x2, nums: antes });
    });
    return out;
  }
  // Valor de una etiqueta: a su derecha o, si es cabecera de una casilla, justo debajo
  function busca(T, re, no) {
    for (const s of T) { if (!re.test(s.n) || no?.test(s.n)) continue; const d = s.nums.filter(n => !n.ent && !n.pct); if (d.length) return d.at(-1).v;
      const b = T.filter(q => q.i > s.i && q.i <= s.i + 3).flatMap(q => q.nums.map(n => ({ ...n, i: q.i }))).filter(n => !n.ent && !n.pct && n.x2 > s.x - 12 && n.x < s.x2 + 45).sort((a, b) => a.i - b.i || Math.abs((a.x + a.x2) - (s.x + s.x2)) - Math.abs((b.x + b.x2) - (s.x + s.x2)));
      if (b.length) return b[0].v; }
    return null;
  }

  const CLAVE = [['atrasos', /ATRASO/], ['extra_prorrateada', /PRORR|\bP\.? ?P\.? ?(P\.? ?)?(EXTRA|PAGA)|PARTE PROP/], ['base', /(SALARIO|SUELDO|S\.?) ?BASE/], ['progresion', /PROGRES/], ['funciones', /FUNCION|JEFATURA|RESPONSAB/], ['ad_personam', /PERSONAM/],
    ['hora_perentoria', /PERENTOR/], ['hora_extra', /(HORAS?|H\.?|HRS?\.?) ?EXTRA/], ['nocturnidad', /NOCTURN/], ['comp_festivo', /COMP.*FESTIV/], ['festivo', /FESTIV/], ['domingo', /DOMING/], ['fraccionada', /FRACCION|PARTIDA/], ['madrugue', /MADRUG/],
    ['transporte', /TRANSP/], ['manutencion', /MANUTEN|DIETA|COMIDA/], ['turnicidad', /TURNIC|TURNOS/], ['irregular', /IRREGULAR|FIJI/], ['ftp', /\bF\.?T\.?P\b|TIEMPO PARCIAL/], ['antiguedad', /ANTIG/], ['incapacidad', /\bI\.?T\.?\b|INCAPAC|ENFERM|\bBAJA|ACCIDENTE/]];
  const clave = n => CLAVE.find(([, r]) => r.test(n))?.[0] || 'otro';
  const SS = { cc: [/CONT\w*\.? ?COM|\bC\. ?C\.?\b/, [4.7, 4.82, 4.83, 4.85, 4.87]], des: [/DESEMPLEO/, [1.55, 1.6]], fp: [/FORMACION|\bF\.? ?P\.?\b/, [.1]], mei: [/\bM\.?E\.?I\b|EQUIDAD/, [.1, .12, .13, .15, .17]], he: [/EXTRA/, [2, 4.7]] };
  const IRPF = /I\.? ?R\.? ?P\.? ?F|RENTA DE LAS PERSONAS|TRIBUTACION|RETENCION/, NOCONC = /BASE|TOTAL|LIQUID|NETO|PERIODO|DOMICIL|\bC\.?I\.?F|\bN\.?I\.?F|IBAN|CUENTA|AFILIA|APORTAC|REMUNERACION|TOPE|EMPRES|COSTE|ACUMULAD|DEDUC|ANTICIPO|EMBARGO|SINDICA|CUOTA|DESCUENTO/;

  function cuota(s, pcts) {
    const v = s.nums.filter(n => !n.ent), p = v.find(n => pcts.some(q => igual(n.v, q, .001)));
    if (!p) return v.length === 1 && !v[0].pct && v[0].v < 400 ? { imp: v[0].v } : null;
    for (const b of v) for (const a of v) if (a !== b && a !== p && b !== p && b.v > a.v && igual(b.v * p.v / 100, a.v)) return { base: b.v, imp: a.v };
    const o = v.filter(n => n !== p && !n.pct); return o.length ? { imp: (v[v.indexOf(p) + 1] || o.at(-1)).v } : null;
  }

  function leerNomina(ls) {
    const T = tramos(ls), tx = texto(ls), t = N(tx), d = { conceptos: [] };
    // Periodo
    let m = t.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*(?:A|AL|HASTA|-|–)?\s*(?:EL )?(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    const mes = MESES.join('|');
    if (m && +m[5] <= 12 && m[2] === m[5] && m[3] === m[6]) { d.m = +m[5]; d.y = +m[6]; if (+m[1] === 1 && +m[4] >= 28) d.dias = 30; }
    else if ((m = t.match(new RegExp(`(?:AL|HASTA|-)\\s*(?:EL )?(\\d{1,2})\\s*(?:DE )?(${mes})\\s*(?:DE(?:L)? )?(\\d{4})`))) || (m = t.match(new RegExp(`()(${mes})\\s*(?:DE(?:L)? |[/-]\\s*)?(20\\d{2})`)))) { d.m = MESES.indexOf(m[2]) + 1; d.y = +m[3]; }
    if ((m = t.match(/(?:TOTAL |N\S* ?)?DIAS\D{0,12}(\d{1,2})\b(?![/.,]\d)/) || t.match(/\b(\d{1,2})\s*DIAS/)) && +m[1] >= 1 && +m[1] <= 31) d.dias = Math.min(30, +m[1]);
    // Totales
    const RD = /TOTAL ?DEVENG|T\. ?DEVENG|DEVENGOS? TOTAL|TOTAL (PERCEP|INTEGR|BRUTO)/, RX = /TOTAL ?(A )?(DEDUC|DEDUCIR|DESCUENT|RETENC)|T\. ?(A )?DEDUC/, RL = /LIQUIDO|NETO A (PERCIB|COBRAR)|TOTAL A (PERCIBIR|COBRAR)/;
    d.dev = busca(T, RD); d.ded = busca(T, RX); d.liq = busca(T, RL);
    const cuadra = () => d.dev != null && d.ded != null && d.liq != null && igual(d.dev - d.ded, d.liq);
    if (!cuadra()) { // Los tres importes que cumplen devengado − deducciones = líquido, cerca de esas etiquetas
      const is = T.filter(s => RD.test(s.n) || RX.test(s.n) || RL.test(s.n)).map(s => s.i), v = [...new Set(T.filter(s => is.some(i => s.i >= i && s.i <= i + 3)).flatMap(s => s.nums.filter(n => !n.ent && !n.pct && n.v > 0).map(n => n.v)))].sort((a, b) => b - a);
      busco: for (const a of v) for (const c of v) if (c < a) for (const b of v) if (b < c && igual(a - b, c) && [d.dev, d.ded, d.liq].filter(z => [a, b, c].includes(z)).length >= (is.length ? 1 : 2)) { d.dev = a; d.ded = b; d.liq = c; break busco; }
    }
    if (d.dev != null && d.liq != null && d.ded == null && d.dev >= d.liq) d.ded = r2(d.dev - d.liq);
    // Cotizaciones de la persona trabajadora
    const usados = new Set(); let suma = 0;
    for (const [k, [re, pcts]] of Object.entries(SS)) for (const s of T) {
      if (!re.test(s.n) || /TOTAL|BASE|EMPRES/.test(s.n) || (k !== 'he' && k !== 'mei' && SS.mei[0].test(s.n)) || (k === 'he' && !(s.nums.some(n => n.pct) || /COTIZ|CONTING/.test(s.n)))) continue;
      const q = cuota(s, pcts); if (!q) continue; usados.add(s); suma += q.imp; if (k === 'cc' || k === 'des') { const p = s.nums.find(n => pcts.some(z => igual(n.v, z, .001)))?.v, b = q.base || (p && T.flatMap(z => z.nums).find(n => !n.ent && n.v > 100 && igual(n.v * p / 100, q.imp))?.v); if (b) d[k === 'cc' ? 'baseCC' : 'baseCP'] = b; } break;
    }
    const tot = busca(T, /TOTAL (APORTAC|SEG|COTIZ|S\.? ?S)/, /EMPRES/); d.ss = tot != null && (!suma || Math.abs(tot - suma) < 60 && d.ded >= tot) ? tot : suma ? r2(suma) : null;
    d.baseCC ??= busca(T, /BASE.*(CONT\w*\.? ?COM|\bC\. ?C|\bS\. ?S)/); d.baseCP ??= busca(T, /BASE.*(PROF|DESEMP|\bC\. ?P|A\. ?T)/);
    // IRPF
    for (const s of T) {
      if (!IRPF.test(s.n) || /TOTAL|BASE|ACUM/.test(s.n)) continue; const v = s.nums.filter(n => !n.ent); if (v.length < 2) continue; let q = null;
      const bases = [...v.map(n => n.v), d.dev].filter(Boolean);
      for (const p of v) for (const b of bases) for (const a of v) if (!q && a !== p && p.v <= 47 && b > a.v && b !== p.v && igual(b * p.v / 100, a.v, .03)) q = { p: p.v, b, a: a.v };
      if (!q) { const p = v.find(n => n.pct) || v.find(n => n.v <= 47), a = v.filter(n => n !== p && !n.pct).at(-1); if (p && a) q = { p: p.v, a: a.v }; }
      if (q) { usados.add(s); d.irpfPct = q.p; d.irpf = q.a; d.baseIrpf = q.b; break; }
    }
    d.baseIrpf ??= busca(T, /BASE.*(I\.? ?R\.? ?P|SUJETA|RETENC)/);
    // Conceptos cobrados: por encima del total devengado y fuera de la columna de deducciones
    const cab = (re) => ls.flatMap((l, i) => l.c.filter(c => re.test(N(c.t)) && !/TOTAL|\d/.test(N(c.t))).map(c => ({ i, x0: c.x, x: (c.x + c.x2) / 2 })))[0], cD = cab(/^(DEVENGOS?|PERCEPCIONES|HABERES|DEVENGADO)/), cX = cab(/^(DEDUCCIONES|DESCUENTOS|RETENCIONES|A DEDUCIR)/), fin = T.find(s => RD.test(s.n))?.i ?? 1e9, der = Math.max(0, ...ls.flatMap(l => l.c.map(c => c.x2)));
    const lado = cX && [...usados].some(s => s.x >= cX.x0 - 8); // dos tablas, una junto a la otra
    const lista = T.filter(s => s.n && s.i < fin + (cX && cD ? 0 : 1) && !usados.has(s) && (clave(s.n) === 'base' || !NOCONC.test(s.n)) && !RD.test(s.n) && !(IRPF.test(s.n)) && !SS.cc[0].test(s.n) && !SS.des[0].test(s.n) && !/FORMACION|EQUIDAD/.test(s.n) && s.nums.some(n => !n.ent && !n.pct)).filter(s => {
      const a = s.nums.filter(n => !n.pct).at(-1), x = (a.x + a.x2) / 2; if (!cD || !cX || s.i <= Math.min(cD.i, cX.i)) return !(cD && s.i <= cD.i); if (lado) return s.x < cX.x0 - 8; return Math.abs(x - cD.x) < Math.abs(x - cX.x); });
    let con = lista.map(s => { const v = s.nums.filter(n => !n.pct), a = v.at(-1).v; let u = null; for (const x of v.slice(0, -1)) for (const y of v.slice(0, -1)) if (u == null && x !== y && igual(x.v * y.v, a, .06)) u = v.indexOf(x) < v.indexOf(y) ? x.v : y.v;
      return { n: s.raw.slice(0, 60), clave: clave(s.n), u, imp: a }; }).filter(c => c.imp);
    if (d.dev != null && con.length) { const S = l => l.reduce((a, c) => a + c.imp, 0), sobra = r2(S(con) - d.dev); if (!igual(sobra, 0)) { let q = con.findIndex(c => igual(c.imp, sobra)); if (q >= 0) con.splice(q, 1); else fuera: for (let i = 0; i < con.length; i++) for (let j = i + 1; j < con.length; j++) if (igual(con[i].imp + con[j].imp, sobra)) { con = con.filter((_, k) => k !== i && k !== j); break fuera; } } }
    d.conceptos = con;
    d.tipo = /FINIQUITO/.test(t) ? 'finiquito' : con.length && con.every(c => c.clave === 'atrasos') ? 'atrasos' : /PAGA EXTRA|EXTRAORDINARIA|EXTRA (DE )?(JUNIO|VERANO|DICIEMBRE|NAVIDAD)/.test(t) && !con.some(c => c.clave === 'base' || c.clave === 'extra_prorrateada') ? 'extra' : 'mensual';
    const pide = { dev: 'total devengado', ded: 'total de deducciones', liq: 'líquido', ss: 'Seguridad Social', irpf: 'IRPF', m: 'mes' };
    d.faltan = Object.keys(pide).filter(k => d[k] == null).map(k => pide[k]); if (!con.length) d.faltan.push('conceptos');
    d.cuadra = cuadra() && igual(con.reduce((a, c) => a + c.imp, 0), d.dev, .05); d.es = d.dev != null || d.liq != null; return d;
  }

  const letraDni = s => { const m = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(s); return !!m && 'TRWAGMYFPDXBNJZSQVHLCKE'[+(m[1] ? 'XYZ'.indexOf(m[1]) + m[2] : m[2]) % 23] === m[3]; };
  const limpiaDni = s => N(s).replace(/[^A-Z0-9]/g, '');
  const dnis = t => [...new Set((N(t).match(/\b(?:[XYZ][ -]?\d{7}|\d{1,2}\.?\d{3}\.?\d{3})[ -]?[A-Z]\b/g) || []).map(limpiaDni).map(s => /^\d{7}[A-Z]/.test(s) ? '0' + s : s).filter(letraDni))];

  const FECHA = `(\\d{1,2})\\s*(?:[/.-]|DE)\\s*(\\d{1,2}|${MESES.join('|')})\\s*(?:[/.-]|DE(?:L)?)\\s*(\\d{4})`;
  const iso = (a, b, c) => { const m = /^\d/.test(b) ? +b : MESES.indexOf(b) + 1; return m >= 1 && m <= 12 && +a >= 1 && +a <= 31 ? `${c}-${String(m).padStart(2, '0')}-${String(+a).padStart(2, '0')}` : null; };
  // Datos del puesto. Los modelos oficiales imprimen todas las opciones con casillas: si no queda claro cuál vale, no se propone
  function leerContrato(ls) {
    const t = N(texto(ls)), out = [], pon = (campo, v, m) => { const i = Math.max(0, m.index - 25); out.push({ campo, valor: v, de: t.slice(i, m.index + m[0].length + 25).trim() }); }; let m, notas = [];
    if ((m = t.match(new RegExp(`NACIMIENTO\\D{0,25}${FECHA}`)) || t.match(new RegExp(`NACID[OA] EL\\D{0,10}${FECHA}`)))) { const y = +m[3]; if (y > 1930 && y < 2015) pon('nac', y, m); }
    const TIPOC = c => ({ 1: 'indefinido', 2: 'indefinido', 3: 'discontinuo', 4: 'temporal', 5: 'temporal' })[c[0]];
    const F = { discontinuo: /FIJ[OA]S?[ -]*DISCONTINU[OA]/, indefinido: /\bINDEFINID[OA]/, temporal: /DURACION DETERMINADA|CONTRATO (DE TRABAJO )?(TEMPORAL|EVENTUAL)|CIRCUNSTANCIAS DE LA PRODUCCION/ };
    const uno = s => { if (/INDEFINID[OA],? (DE )?(PERSONAL |CARACTER |TRABAJO |TRABAJADORES )*FIJ[OA]S?[ -]*DISCONTINU/.test(s) && !F.temporal.test(s)) return 'discontinuo'; const k = Object.keys(F).filter(x => F[x].test(s)); return k.length === 1 ? k[0] : null; };
    const marca = Object.entries(F).filter(([, r]) => new RegExp(`(?:\\bX\\b|☒|☑|✓|\\[X\\])\\s*(?:CONTRATO |DE |TRABAJO )*(?:${r.source})`).test(t));
    const cab = N(texto(ls.slice(0, 15)));
    if ((m = t.match(/(?:CODIGO|CLAVE|TIPO)(?: DE| DEL)? CONTRATO\D{0,15}([1-5]\d{2})\b/))) pon('contrato', TIPOC(m[1]), m);
    else { const k = marca.length === 1 ? marca[0][0] : uno(cab) || uno(t); if (k) pon('contrato', k, t.match(F[k])); else if (Object.values(F).some(r => r.test(t))) notas.push('El contrato nombra varios tipos y no queda claro cuál es el tuyo. Elígelo en los ajustes.'); }
    const parcial = /TIEMPO PARCIAL|JORNADA PARCIAL/.test(t), completo = t.match(/(?:TIEMPO|JORNADA) COMPLET[OA]/);
    if ((m = t.match(/(?:JORNADA|PARCIALIDAD)[^%\n]{0,60}?(\d{1,3}(?:[.,]\d{1,2})?)\s*%/) || t.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*%\s*(?:DE )?(?:LA )?JORNADA/)) && +m[1].replace(',', '.') >= 10 && +m[1].replace(',', '.') <= 100) pon('jornada', +m[1].replace(',', '.'), m);
    else if (parcial && (m = t.match(/(\d{3,4}|\d\.\d{3})(?:,\d+)?\s*HORAS\s*(?:AL ANO|ANUALES)/))) { const p = Math.round(+m[1].replace('.', '') / 17.12 * 10) / 10; if (p < 100) pon('jornada', p, m); }
    else if (completo && !parcial) pon('jornada', 100, completo);
    else if ((m = t.match(/(\d{1,2}(?:[.,]\d+)?)\s*HORAS\s*(?:A LA SEMANA|SEMANALES|POR SEMANA)/))) notas.push(`El contrato habla de ${m[1].toLowerCase()} horas a la semana. Pon tú el porcentaje de jornada en los ajustes.`);
    const CATS = [[/JEF[EA] DE AREA\D{0,8}TIPO ([ABC])/, m => 'area_' + m[1].toLowerCase()], [/JEF[EA] DE (TURNO|SERVICIO)[^.\n]{0,25}(RAMPA|ADMINISTRA)/, m => (m[2] === 'RAMPA' ? 'rampa_' : 'adm_') + m[1].toLowerCase()],
      [/AGENTE (?:DE )?RAMPA/, (m, z) => 'rampa_agente' + z], [/AGENTE ADMINISTRATIV[OA]/, (m, z) => 'adm_agente' + z], [/AUXILIAR (?:DE )?RAMPA/, () => 'rampa_auxiliar'], [/AUXILIAR ADMINISTRATIV[OA]/, () => 'adm_auxiliar']];
    const cs = CATS.map(([re, f]) => { const m = t.match(re); return m && [m, f(m, /^.{0,20}(SUPERVISOR|COORDINADOR)/.test(t.slice(m.index + m[0].length).replace(/\n/g, ' ')) ? '_sup' : '')]; }).filter(Boolean);
    if (cs.length === 1) pon('cat', cs[0][1], cs[0][0]); else if (cs.length > 1) notas.push('Aparecen varias categorías. Elige la tuya en los ajustes.');
    if ((m = t.match(/NIVEL(?: DE PROGRESION| SALARIAL| RETRIBUTIVO)?\s*[:.]?\s*([1-7])\b(?![.,/]?\d)/))) pon('nivel', +m[1], m);
    if ((m = t.match(/\b(12|14|DOCE|CATORCE)\b[^.\n]{0,12}(?:PAGAS|MENSUALIDADES)/))) pon('pagas', /12|DOCE/.test(m[1]) ? 12 : 14, m);
    const ini = t.match(new RegExp(`(?:FECHA DE INICIO|INICIO DE LA RELACION|SE INICIARA|INICIANDOSE|INICIARA|CON EFECTOS|A PARTIR|SE EXTENDERA DESDE|DESDE)\\D{0,30}?${FECHA}`));
    return { datos: out, notas, fecha: ini ? iso(ini[1], ini[2], ini[3]) : null, dnis: dnis(t) };
  }

  // Copia del formato sin datos: números a cero y palabras desconocidas tapadas, para poder ajustar la lectura sin ver la nómina
  const VOC = new Set(('DE DEL LA EL LOS LAS A AL EN Y O POR CON SIN TOTAL DEVENGADO DEVENGOS DEVENGADOS DEDUCCIONES DEDUCIR LIQUIDO NETO PERCIBIR PERIODO LIQUIDACION DIAS BASE BASES SALARIO SUELDO PLUS FUNCION FUNCIONES PROGRESION PERSONAM AD PRORRATA PRORRATEADA PAGAS PAGA EXTRA EXTRAS EXTRAORDINARIAS HORA HORAS NOCTURNA NOCTURNAS NOCTURNIDAD FESTIVO FESTIVA FESTIVAS DOMINGO DOMINGOS COMPENSACION FRACCIONADA JORNADA PARTIDA MADRUGUE TRANSPORTE MANUTENCION PERENTORIA PERENTORIAS TURNICIDAD IRREGULAR FIJI FTP TIEMPO PARCIAL ANTIGUEDAD INCAPACIDAD TEMPORAL ENFERMEDAD ACCIDENTE ATRASOS CONTINGENCIAS COMUNES PROFESIONALES DESEMPLEO FORMACION PROFESIONAL MEI MECANISMO EQUIDAD INTERGENERACIONAL IRPF I.R.P.F. RETENCION TRIBUTACION APORTACION APORTACIONES TRABAJADOR EMPRESA COTIZACION SEGURIDAD SOCIAL TIPO IMPORTE CUANTIA PRECIO UNIDADES CONCEPTO CONCEPTOS CODIGO CATEGORIA GRUPO NIVEL FECHA CONTRATO INDEFINIDO FIJO DISCONTINUO COMPLETO AGENTE AUXILIAR ADMINISTRATIVO RAMPA CUOTA SINDICAL ANTICIPO REMUNERACION MENSUAL PRORRATEO SUJETA RETENCION PERCEPCIONES SALARIALES NO COMPLEMENTO COMPLEMENTOS SALARIALES ' + MESES.join(' ')).split(' '));
  const mascara = ls => ls.map(l => l.c.map(c => `${Math.round(c.x)}:` + c.t.replace(/\d/g, '0').replace(/[A-Za-zÁ-úÑñÜü][A-Za-zÁ-úÑñÜü.]*/g, w => VOC.has(N(w)) || VOC.has(N(w).replace(/\.$/, '')) ? w : 'x'.repeat(Math.min(w.length, 6)))).join(' | ')).join('\n');

  root.Leer = { lineas, texto, leerNomina, leerContrato, dnis, letraDni, limpiaDni, mascara };
})(typeof window === 'undefined' ? module.exports : window);
