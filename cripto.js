// Cifrado en el dispositivo. La clave de datos es aleatoria y solo se guarda envuelta:
// una vez con el código de acceso y otra con la llave de recuperación. Sin una de las dos no se puede leer nada.
(function (root) {
  const te = new TextEncoder(), td = new TextDecoder(), ITER = 600000;
  const ALFA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  const un = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function derivar(secreto, salt, iter) {
    const k = await crypto.subtle.importKey('raw', te.encode(secreto), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function cerrar(key, bytes) { const iv = rnd(12); return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))) }; }
  async function abrir(key, o) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un(o.iv) }, key, un(o.ct))); }
  async function envolver(raw, secreto) { const s = rnd(16); return { salt: b64(s), iter: ITER, ...(await cerrar(await derivar(secreto, s, ITER), raw)) }; }
  const desenvolver = async (w, secreto) => abrir(await derivar(secreto, un(w.salt), w.iter), w);
  const normLlave = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
  root.Cripto = {
    disponible: () => !!(root.crypto && crypto.subtle),
    nuevaLlave: () => [...rnd(32)].map(x => ALFA[x % 32]).join('').replace(/(.{4})(?=.)/g, '$1-'),
    async crear(codigo, llave) { const raw = rnd(32); return { doc: { v: 1, codigo: await envolver(raw, codigo), llave: await envolver(raw, normLlave(llave)) }, key: await aes(raw) }; },
    async entrar(doc, codigo) { return aes(await desenvolver(doc.codigo, codigo)); },
    async cambiar(doc, llave, codigo) { const raw = await desenvolver(doc.llave, normLlave(llave)); return { doc: { ...doc, codigo: await envolver(raw, codigo) }, key: await aes(raw) }; },
    sellar: async (key, obj) => ({ v: 1, ...(await cerrar(key, te.encode(JSON.stringify(obj)))) }),
    leer: async (key, o) => JSON.parse(td.decode(await abrir(key, o))),
    sellarBytes: cerrar, leerBytes: abrir
  };
})(window);
