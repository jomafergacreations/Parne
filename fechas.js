// Vacaciones y vida laboral: cálculos con fechas AAAA-MM-DD, sin horas ni zonas horarias
(function (root) {
  const n = f => { const [y, m, d] = f.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const f = k => new Date(k * 864e5).toISOString().slice(0, 10);
  const vale = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && f(n(s)) === s;
  const dias = (a, b) => n(b) - n(a) + 1;
  const conjunto = l => { const s = new Set(); for (const x of l) for (let k = n(x.de); k <= n(x.a); k++) s.add(k); return s; };
  // Días de lunes a viernes. No descuenta festivos: se puede corregir a mano
  const laborables = (a, b) => { let c = 0; for (let k = n(a); k <= n(b); k++) { const d = new Date(k * 864e5).getUTCDay(); if (d && d < 6) c++; } return c; };
  // Festivos laborales en el municipio de Málaga, donde está el aeropuerto.
  // Andalucía: BOJA 93/2025 (2026) y BOE-A-2026-21254 (2027). Fiestas locales: BOJA 197/2025 (2026) y BOJA 210/2026 (2027)
  const FEST = {
    2026: { '01-01': 'Año Nuevo', '01-06': 'Reyes', '02-28': 'Día de Andalucía', '04-02': 'Jueves Santo', '04-03': 'Viernes Santo', '05-01': 'Día del Trabajo', '08-15': 'Asunción', '08-19': 'Fiesta local de Málaga', '09-08': 'Fiesta local de Málaga', '10-12': 'Fiesta Nacional', '11-02': 'Todos los Santos', '12-07': 'Día de la Constitución', '12-08': 'Inmaculada', '12-25': 'Navidad' },
    2027: { '01-01': 'Año Nuevo', '01-06': 'Reyes', '03-01': 'Día de Andalucía', '03-25': 'Jueves Santo', '03-26': 'Viernes Santo', '05-01': 'Día del Trabajo', '08-16': 'Asunción', '08-19': 'Fiesta local de Málaga', '09-08': 'Fiesta local de Málaga', '10-12': 'Fiesta Nacional', '11-01': 'Todos los Santos', '12-06': 'Día de la Constitución', '12-08': 'Inmaculada', '12-25': 'Navidad' }
  };
  const festivo = d => FEST[d.slice(0, 4)]?.[d.slice(5)] || null, hayFestivos = y => !!FEST[y];
  const libre = d => { const w = new Date(n(d) * 864e5).getUTCDay(); return w === 0 || w === 6 || !!festivo(d); };
  const rango = (a, b) => { const l = []; for (let q = n(a); q <= n(b); q++) l.push(f(q)); return l; };
  // Vacaciones guardadas día a día: { 'AAAA-MM-DD': 'y' (del año), 'p' (pendiente del anterior) o 'c' (cese) }. Convierte los periodos de versiones anteriores
  function mapa(v) {
    if (v?.m) return v.m; const m = {};
    for (const x of v?.l || []) for (const d of rango(x.de, x.a)) if (x.tipo === 'cese') m[d] = 'c'; else if (!libre(d)) m[d] = 'y'; return m;
  }
  // Une los días seguidos del mismo tipo. Un fin de semana o un festivo entre dos días de vacaciones no los separa
  function grupos(m, filtro = () => true) {
    const l = []; for (const d of Object.keys(m).filter(filtro).sort()) { const u = l.at(-1), t = m[d]; if (u && u.t === t && n(d) - n(u.a) <= 6 && rango(u.a, d).slice(1, -1).every(x => t !== 'c' && libre(x) && !m[x])) { u.a = d; u.dias.push(d); } else l.push({ t, de: d, a: d, dias: [d] }); }
    return l;
  }
  // Días en que esa persona no trabaja: vacaciones, cese y los descansos que quedan en medio
  function fuera(m) { const s = new Set(Object.keys(m)), q = Object.fromEntries(Object.entries(m).map(([d, t]) => [d, t === 'c' ? 'c' : 'v'])); for (const g of grupos(q)) for (const d of rango(g.de, g.a)) s.add(d); return s; }
  // Días de alta sin contar dos veces los periodos que se pisan. Lo que sigue abierto llega hasta hoy
  const alta = (l, hoy) => conjunto(l.filter(x => vale(x.alta) && (x.baja || hoy) >= x.alta).map(x => ({ de: x.alta, a: x.baja && x.baja < hoy ? x.baja : hoy })).filter(x => x.de <= x.a)).size;
  const tiempo = d => { const y = Math.floor(d / 365.25), r = d - y * 365.25, m = Math.floor(r / 30.4375); const u = (v, a, b) => v ? `${v} ${v === 1 ? a : b}` : ''; return [u(y, 'año', 'años'), u(m, 'mes', 'meses')].filter(Boolean).join(' y ') || u(d, 'día', 'días') || '0 días'; };

  // Informe de vida laboral: régimen, empresa, fecha de alta, fecha de efecto, fecha de baja, contrato, parcialidad, grupo y días
  const N = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(), MES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
  function vidaLaboral(ls) {
    const re = /(\d{2})[./-](\d{2})[./-](\d{4})(?!\d)/g, l = []; let ant = null;
    for (const x of ls) {
      const t = x.c.map(c => c.t).join(' '), d = [...t.matchAll(re)], iso = d.map(m => `${m[3]}-${m[2]}-${m[1]}`).filter(vale);
      if (d.length >= 2 && iso.length === d.length && d[0].index > 3 && !/NACI|EMISION|FECHA DE/.test(N(t))) {
        const antes = t.slice(0, d[0].index).trim(), cola = t.slice(d.at(-1).index + 10).replace(/-{2,}/g, ' ').trim();
        let emp = antes.replace(/^(GENERAL|R\.? ?GENERAL|AUTONOMOS?|AUT[OÓ]NOMOS?|AGRARIO|HOGAR|MAR)\b\.?\s*/i, '').replace(/^\d[\d ]{8,}\s*/, '').trim() || antes; const n1 = N(emp);
        ant = { emp: emp.slice(0, 80), tipo: /DESEMPLEO|SUBSIDIO/.test(n1) ? 'paro' : /VACACIONES/.test(n1) ? 'vacaciones' : 'trabajo', alta: iso[0], baja: iso.length > 2 ? iso[2] : null };
        const k = cola.split(/\s+/), ct = k.find(z => /^\d{3}$/.test(z)); if (ct && k.length > 1) ant.ct = ct; const p = k.find(z => /^\d{1,3}[.,]\d{1,2}$/.test(z)); if (p) ant.ctp = +p.replace(',', '.');
        if (ant.baja && ant.baja < ant.alta) { ant = null; continue; } l.push(ant); ant.y = x.y; ant.h = x.h;
      } else if (ant && !/\d{2,}|TOTAL|PAGINA|INFORME|REGIMEN|SITUACION/.test(N(t)) && x.y - ant.y > 0 && x.y - ant.y < 2.2 * (ant.h || 8) && x.c.length === 1) { ant.emp = (ant.emp + ' ' + t.trim()).slice(0, 80); ant.y = x.y; }
    }
    const tx = N(ls.map(x => x.c.map(c => c.t).join(' ')).join('\n')), e = tx.match(new RegExp(`(\\d{1,2}) DE (${MES.join('|')}) DE(?:L)? (\\d{4})`)), tot = tx.match(/TOTAL DE\D{0,30}?(\d{1,3}(?:\.\d{3})*|\d+)\s*DIAS/);
    return { tramos: l.map(({ y, h, ...z }) => z), emitido: e ? `${e[3]}-${String(MES.indexOf(e[2]) + 1).padStart(2, '0')}-${e[1].padStart(2, '0')}` : null, total: tot ? +tot[1].replace(/\./g, '') : null, es: /VIDA LABORAL/.test(tx) };
  }
  root.Fechas = { n, f, vale, dias, conjunto, laborables, festivo, hayFestivos, rango, mapa, grupos, fuera, alta, tiempo, vidaLaboral };
})(typeof window === 'undefined' ? module.exports : window);
