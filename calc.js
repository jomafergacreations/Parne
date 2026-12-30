// Cálculos puros (sin pantalla ni datos personales). Importes en euros.
// Fuentes: Agencia Tributaria (manual Renta 2025, algoritmo de retenciones 2026, notas RDL 5/2026 y RDL 38/2026),
// Ley 5/2021 de Andalucía, bases de cotización 2026, convenio de Menzies (BOE-A-2023-25956) y revisión 2026 del V Convenio de handling (BOE-A-2026-7015).
(function (root) {
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const INF = Infinity;
  const ESTATAL = [[12450, 9.5], [20200, 12], [35200, 15], [60000, 18.5], [300000, 22.5], [INF, 24.5]];
  const ANDALUCIA = [[13000, 9.5], [21100, 12], [35200, 15], [60000, 18.5], [INF, 22.5]];
  const RETENCION = [[12450, 19], [20200, 24], [35200, 30], [60000, 37], [300000, 45], [INF, 47]];
  const MIN_E = { c: 5550, m65: 1150, m75: 1400, h: [2400, 2700, 4000, 4500], h3: 2800, d33: 3000, d65: 9000, asis: 3000 };
  const MIN_A = { c: 5790, m65: 1200, m75: 1460, h: [2510, 2820, 4170, 4700], h3: 2920, d33: 3130, d65: 9390, asis: 3130 };
  // Deducción por obtención de rendimientos del trabajo (DA 61ª LIRPF)
  const DED = { 2025: [340, 16576], 2026: [590.89, 17094], 2027: [1033.58, 18004] };
  const MEI = { 2024: 0.12, 2025: 0.13, 2026: 0.15, 2027: 0.17 };

  const escala = (base, tramos) => {
    let c = 0, desde = 0;
    for (const [hasta, t] of tramos) {
      if (base <= desde) break;
      c += (Math.min(base, hasta) - desde) * t / 100;
      desde = hasta;
    }
    return c;
  };
  const art20 = r => r <= 14852 ? 7302
    : r <= 17673.52 ? 7302 - 1.75 * (r - 14852)
    : r < 19747.5 ? Math.max(0, 2364.34 - 1.14 * (r - 17673.52)) : 0;
  const deduccionTrabajo = (year, bruto) => {
    const d = DED[Math.min(2027, Math.max(2025, year))];
    return year < 2025 ? 0 : bruto <= d[1] ? d[0] : Math.max(0, d[0] - 0.2 * (bruto - d[1]));
  };
  const minimo = (M, contribs, hijos, menores3, factor) => {
    let t = M.c;
    for (const c of contribs) {
      if (c.edad > 65) t += M.m65;
      if (c.edad > 75) t += M.m75;
      if (c.disc >= 65) t += M.d65 + M.asis; else if (c.disc >= 33) t += M.d33;
    }
    for (let i = 0; i < hijos; i++) t += M.h[Math.min(i, 3)] * factor;
    return t + Math.min(menores3, hijos) * M.h3 * factor;
  };

  // laboral y ssLab: la parte que viene de trabajar; el paro y las prestaciones no dan derecho a la deducción de la DA 61ª
  // personas: [{bruto, ss, laboral, ssLab, retenido, sindicato, plan, otrasDed, edad, disc, otras6500}]
  function irpf(year, personas, { hijos = 0, menores3 = 0, conjunta = false } = {}) {
    const s = k => personas.reduce((a, p) => a + (+p[k] || 0), 0);
    const bruto = s('bruto'), previo = Math.max(0, bruto - s('ss') - s('sindicato'));
    const disc = Math.max(0, ...personas.map(p => +p.disc || 0));
    const gastos = Math.min(previo, 2000 + (disc >= 65 ? 7750 : disc >= 33 ? 3500 : 0)), gastosBase = Math.min(previo, 2000);
    const otras = personas.some(p => p.otras6500);
    const reduccion = otras ? 0 : Math.min(previo - gastos, art20(previo));
    const neto = Math.max(0, previo - gastos - reduccion);
    const plan = personas.reduce((a, p) => a + Math.min(+p.plan || 0, 1500), 0);
    const planOk = Math.min(plan, neto, 0.3 * Math.max(0, previo - gastos));
    const base = Math.max(0, neto - planOk - (conjunta ? 3400 : 0));
    const f = conjunta ? 1 : 0.5;
    const mE = minimo(MIN_E, personas, hijos, menores3, f), mA = minimo(MIN_A, personas, hijos, menores3, f);
    const cE = Math.max(0, escala(base, ESTATAL) - escala(Math.min(mE, base), ESTATAL));
    const cA = Math.max(0, escala(base, ANDALUCIA) - escala(Math.min(mA, base), ANDALUCIA));
    const otrasDed = Math.min(cA, s('otrasDed')), liquida = cE + cA - otrasDed;
    const laboral = personas.reduce((a, p) => a + (+(p.laboral ?? p.bruto) || 0), 0), ssLab = personas.reduce((a, p) => a + (+(p.ssLab ?? p.ss) || 0), 0);
    const parte = bruto - s('ss') > 0 ? Math.min(1, Math.max(0, laboral - ssLab) / (bruto - s('ss'))) : 0;
    const ded = otras || bruto - laboral > 6500 || !laboral ? 0 : Math.min(liquida, (cE + cA) * parte, deduccionTrabajo(year, laboral));
    const cuota = liquida - ded, retenido = s('retenido');
    return { bruto: r2(bruto), ss: r2(s('ss')), sindicato: r2(s('sindicato')), gastos: r2(gastos), reduccion: r2(reduccion), plan: r2(planOk), conjunta: conjunta ? 3400 : 0,
      base: r2(base), minE: r2(mE), minA: r2(mA), cuotaE: r2(cE), cuotaA: r2(cA), otrasDed: r2(otrasDed), previo: r2(previo), gastosBase: r2(gastosBase), neto: r2(previo - gastos), reducido: r2(neto), ded: r2(ded),
      cuota: r2(cuota), retenido: r2(retenido), resultado: r2(cuota - retenido), tipo: bruto ? r2(cuota / bruto * 100) : 0 };
  }

  // Artículo 96 LIRPF: los pagadores se ordenan por cuantía y cuentan todos menos el mayor
  function obligado(brutos, { plan = 0 } = {}) {
    const l = brutos.filter(x => x > 0).sort((a, b) => b - a), total = r2(l.reduce((a, x) => a + x, 0)), resto = r2(total - (l[0] || 0)), limite = resto > 1500 ? 15876 : 22000;
    return { total, resto, limite, pagadores: l.length, si: total > limite || plan > 0, porPlan: !(total > limite) && plan > 0 };
  }

  // Algoritmo oficial de retenciones de la Agencia Tributaria (documentos «Algoritmo 2026», versión de septiembre, y «Algoritmo 2027»)
  // Situación 1: con hijos y sin pareja; 2: su pareja gana menos de 1.500 € al año; 3: cualquier otra
  const EXENTO = { 1: [17644, 17644, 18694], 2: [17197, 18130, 19262], 3: [15876, 16342, 16867] };
  function retencion(year, { bruto = 0, ss = 0, hijos = 0, menores3 = 0, edad = 0, disc = 0, situacion = 3, temporal = false }) {
    const umbral = EXENTO[situacion][Math.min(hijos, 2)], exento = bruto <= umbral, previo = Math.max(0, bruto - ss);
    const gastos = Math.min(previo, 2000 + (disc >= 65 ? 7750 : disc >= 33 ? 3500 : 0)), red = r2(art20(previo));
    const base = r2(Math.max(0, previo - gastos - red - (hijos > 2 ? 600 : 0))), min = minimo(MIN_E, [{ edad, disc }], hijos, menores3, situacion === 1 ? 1 : 0.5);
    const ded = year >= 2027 ? r2(deduccionTrabajo(year, bruto)) : 0; let cuota = exento ? 0 : Math.max(0, escala(base, RETENCION) - escala(min, RETENCION) - ded);
    if (bruto <= 35200) cuota = Math.min(cuota, Math.max(0, 0.43 * (bruto - umbral)));
    let tipo = bruto ? Math.floor(cuota / bruto * 10000 + 1e-7) / 100 : 0; const minimo2 = temporal && bruto > 0 && tipo < 2; if (minimo2) tipo = 2; // contratos de menos de un año
    return { tipo, anual: r2(bruto * tipo / 100), exento, umbral, base, min, red, gastos, ded, minimo2 };
  }
  const tipoRetencion = (year, x) => retencion(year, x).tipo;

  // ---------- Convenio ----------
  // Anexo I del convenio de Menzies (BOE-A-2023-25956), tablas de 2025: [grupo, nombre, salario base, plus de función, progresión]
  const PROG = { a: [0, 33.66, 60.59, 87.51, 114.43, 143.22, 249.05], b: [0, 33.66, 60.59, 90.64, 139.67, 241.35, 347.18], c: [0, 33.66, 60.59, 97.13, 146.26, 247.93, 353.76],
    adm: [0, 33.66, 60.59, 87.51, 114.43, 188.2, 270], rampa: [0, 33.66, 81.9, 119.35, 157.01, 234.99, 315.99], no: [0] };
  const CAT = {
    rampa_auxiliar: ['aux', 'Auxiliar de rampa', 1345, 0, 'no'], rampa_agente: ['aux', 'Agente de rampa', 1538, 0, 'rampa'], rampa_agente_sup: ['aux', 'Agente de rampa, supervisor o coordinador', 1538, 128.15, 'rampa'],
    rampa_servicio: ['aux', 'Jefe de servicio, rampa', 1538, 215.97, 'rampa'], rampa_turno: ['aux', 'Jefe de turno, rampa', 1538, 367.17, 'rampa'],
    adm_auxiliar: ['admin', 'Auxiliar administrativo', 1347, 0, 'no'], adm_agente: ['admin', 'Agente administrativo', 1595, 0, 'adm'], adm_agente_sup: ['admin', 'Agente administrativo, supervisor o coordinador', 1595, 131.09, 'adm'],
    adm_servicio: ['admin', 'Jefe de servicio, administración', 1595, 220.95, 'adm'], adm_turno: ['admin', 'Jefe de turno, administración', 1595, 375.59, 'adm'],
    area_a: ['gestor', 'Jefe de área tipo A', 1767, 441.87, 'a'], area_b: ['gestor', 'Jefe de área tipo B', 2062, 0, 'b'], area_c: ['gestor', 'Jefe de área tipo C', 1739, 370.31, 'c'] };
  const PERENT = { gestor: [29.09, 29.15, 30.02, 30.62, 31.22, 32.47, 33.77], admin: [19.05, 22.56, 23.23, 23.7, 24.16, 25.13, 26.13], aux: [18.86, 22.34, 23.01, 23.47, 23.93, 24.88, 25.88] };
  // Transporte: 4,67 € de 2023 con las subidas del 3 % de 2024 y 2025 (artículo 81)
  const UNI = { fraccionada: 11.45, nocturnidad: 1.65, domingo: 2.86, festivo: 2.86, madrugue: 6.77, transporte: r2(r2(4.67 * 1.03) * 1.03) };
  // Mínimo fijo anual del V Convenio sectorial (BOE-A-2026-7015)
  const SECTOR = {
    2025: { gestor: [28390.42, 28445.94, 29295.16, 29881.07, 30466.97, 31685.66, 32953.08], admin: [18586.38, 22011.02, 22672.85, 23126.3, 23579.76, 24522.95, 25503.87], aux: [18405.31, 21796.79, 22452.17, 22901.21, 23350.26, 24284.27, 25255.63] },
    2026: { gestor: [29763.95, 29822.15, 30712.46, 31326.72, 31940.97, 33218.61, 34547.35], admin: [19485.59, 23075.92, 23769.76, 24245.15, 24720.55, 25709.37, 26737.75], aux: [19295.76, 22851.32, 23538.41, 24009.17, 24479.94, 25459.14, 26477.5] } };
  // 2026: subida del 1 % y después del 3,8 %, la cláusula de la disposición adicional cuarta de Menzies con el diferencial de IPC que fijó la comisión del sector
  const sube = (v, y) => y >= 2026 ? r2(r2(v * 1.01) * 1.038) : v;
  const maxNivel = cat => CAT[cat]?.[4] === 'no' ? 1 : 7;
  function tablaDe(year, perfil) {
    if (year < 2025 || !CAT[perfil?.cat]) return null;
    const y = Math.min(year, 2026), [g, nombre, base, func, pr] = CAT[perfil.cat], i = Math.min(Math.max(1, +perfil.nivel || 1), maxNivel(perfil.cat)) - 1;
    return { year: y, cat: nombre, nivel: i + 1, base: sube(base, y), funciones: sube(func, y), progresion: sube(PROG[pr][i], y), sector: SECTOR[y][g][i],
      unidad: { ...Object.fromEntries(Object.entries(UNI).map(([k, v]) => [k, sube(v, y)])), hora_perentoria: sube(PERENT[g][i], y), hora_extra: r2(SECTOR[y][g][i] / 1712 * 1.5) } };
  }
  const CLAVES = { base: 'Salario base', funciones: 'Plus de función', progresion: 'Plus de progresión', ad_personam: 'Ad personam', extra_prorrateada: 'Extra prorrateada', nocturnidad: 'Hora nocturna', festivo: 'Hora festiva', domingo: 'Hora de domingo',
    comp_festivo: 'Compensación de festivo', fraccionada: 'Jornada partida (día)', madrugue: 'Madrugue (día)', transporte: 'Transporte (día)', manutencion: 'Manutención', hora_perentoria: 'Hora perentoria', hora_extra: 'Hora extra', turnicidad: 'Turnicidad',
    irregular: 'Jornada irregular o FIJI', ftp: 'Plus tiempo parcial', antiguedad: 'Antigüedad', incapacidad: 'Baja médica (IT)', atrasos: 'Atrasos', otro: 'Otro' };
  function convenio(n, perfil) {
    const T = tablaDe(n.y, perfil); if (!T) return null;
    const j = (+perfil.jornada || 100) / 100, dias = n.dias > 0 ? Math.min(n.dias, 30) / 30 : 1, filas = [], l = n.conceptos || [];
    const sum = k => l.filter(c => c.clave === k).reduce((a, c) => a + (+c.imp || 0), 0);
    const fila = (que, esperado, cobrado, nota) => filas.push({ que, esperado: r2(esperado), cobrado: r2(cobrado), dif: r2(cobrado - esperado), nota });
    if (n.tipo === 'mensual' && l.length) {
      for (const k of ['base', 'funciones', 'progresion']) if (T[k] || sum(k)) fila(CLAVES[k], T[k] * j * dias, sum(k));
      const pr = sum('extra_prorrateada'); if (pr) fila(CLAVES.extra_prorrateada, T.base / 6 * j * dias, pr);
      const fijo = sum('base') + sum('funciones') + sum('progresion') + sum('ad_personam') + sum('antiguedad') + (pr || sum('base') / 6);
      if (!sum('incapacidad')) fila('Fijo con extras frente al mínimo del sector', T.sector / 12 * j * dias, fijo, 'Media mensual del año');
    } else if (n.tipo === 'extra') fila('Paga extra', T.base * j, l.length ? l.filter(c => c.clave !== 'atrasos').reduce((a, c) => a + (+c.imp || 0), 0) : n.dev || 0, 'Con el semestre completo trabajado');
    for (const c of l) if (T.unidad[c.clave] && c.u > 0) fila(CLAVES[c.clave], T.unidad[c.clave] * c.u, +c.imp || 0, `${c.u} × ${T.unidad[c.clave]} €`);
    return filas;
  }

  // ---------- Coherencia de la nómina ----------
  function revisar(n, perfil) {
    const a = [], cerca = (x, y, t) => Math.abs(x - y) <= t, sum = (n.conceptos || []).reduce((s, c) => s + (+c.imp || 0), 0);
    if ((n.conceptos || []).length && n.dev && !cerca(sum, n.dev, 0.05)) a.push(`Los conceptos suman ${r2(sum)} € y el total devengado es ${n.dev} €.`);
    if (n.dev && n.liq && n.ded != null && !cerca(n.dev - n.ded, n.liq, 0.05)) a.push(`Devengado menos deducciones da ${r2(n.dev - n.ded)} €, pero el líquido es ${n.liq} €.`);
    if (n.baseIrpf && n.irpfPct != null && n.irpf != null && !cerca(n.baseIrpf * n.irpfPct / 100, n.irpf, 0.5)) a.push(`El ${n.irpfPct} % de la base de IRPF serían ${r2(n.baseIrpf * n.irpfPct / 100)} €, no ${n.irpf} €.`);
    if (n.baseCC && n.baseCP && n.ss) {
      const e = n.baseCC * (4.7 + (MEI[n.y] ?? 0.17)) / 100 + n.baseCP * ((perfil?.contrato === 'temporal' ? 1.6 : 1.55) + 0.1) / 100;
      if (!cerca(e, n.ss, 2)) a.push(`La cotización esperada es de unos ${r2(e)} € y la nómina descuenta ${n.ss} €.`);
    }
    return a;
  }

  // ---------- Año completo ----------
  function resumen(nominas, perfil, proyectar, previstos) {
    const br = n => n.baseIrpf || n.dev || 0, tot = (l, f) => l.reduce((a, n) => a + (f(n) || 0), 0);
    const mens = nominas.filter(n => n.tipo === 'mensual'), extra = nominas.filter(n => n.tipo === 'extra');
    const o = { bruto: tot(nominas, br), ss: tot(nominas, n => n.ss), retenido: tot(nominas, n => n.irpf), neto: tot(nominas, n => n.liq), meses: new Set(mens.map(n => n.m)).size, proyectado: false };
    // Un fijo discontinuo solo se completa hasta los meses de trabajo que indique; sin ese dato no se estima nada
    const fd = perfil?.contrato === 'discontinuo', anual = fd ? Math.min(12, +previstos || 0) : 12;
    if (proyectar && o.meses > 0 && anual >= o.meses) {
      const f = anual - o.meses, k = mens.length ? 1 / o.meses : 0;
      const nx = String(perfil?.pagas || 14) === '14' ? Math.max(0, 2 * anual / 12 - extra.length) : 0;
      if (f || nx) {
        const ultima = [...mens].sort((a, b) => b.m - a.m)[0];
        const baseMes = tot([ultima], n => tot((n.conceptos || []).filter(c => c.clave === 'base'), c => +c.imp)) || tot(mens, br) * k;
        const ex = extra.length ? tot(extra, br) / extra.length : baseMes;
        const pct = o.bruto ? o.retenido / o.bruto : 0;
        const add = tot(mens, br) * k * f + ex * nx;
        o.bruto += add; o.ss += tot(mens, n => n.ss) * k * f; o.retenido += add * pct; o.neto = null; o.proyectado = true;
      }
    }
    for (const x of ['bruto', 'ss', 'retenido', 'neto']) if (o[x] != null) o[x] = r2(o[x]);
    return o;
  }
  root.Calc = { r2, escala, ESTATAL, ANDALUCIA, art20, deduccionTrabajo, irpf, obligado, retencion, tipoRetencion, CAT, CLAVES, maxNivel, tablaDe, convenio, revisar, resumen, MEI };
})(typeof window === 'undefined' ? globalThis : window);
