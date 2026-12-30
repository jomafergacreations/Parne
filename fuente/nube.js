// Acceso y datos en Firebase. La contraseña que recibe Firebase es una derivación del código, nunca el código.
import { initializeApp, deleteApp } from 'firebase/app';
import { initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, doc, collection, getDoc, getDocFromServer, setDoc, deleteDoc, onSnapshot, writeBatch, connectFirestoreEmulator } from 'firebase/firestore';

let cfg, app, auth, fs;
const abrirApp = nombre => {
  const a = initializeApp(cfg, nombre), au = initializeAuth(a, { persistence: inMemoryPersistence }), f = getFirestore(a);
  if (cfg.emulador) { connectAuthEmulator(au, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(f, '127.0.0.1', 8080); }
  return { a, au, f };
};
// Sin conexión, Firestore deja las escrituras en espera sin avisar: se convierte en un error visible.
const plazo = p => navigator.onLine === false ? Promise.reject({ code: 'unavailable' })
  : Promise.race([p, new Promise((_, no) => setTimeout(() => no({ code: 'unavailable' }), 30000))]);
async function clave(secreto, correo) {
  const te = new TextEncoder(), k = await crypto.subtle.importKey('raw', te.encode(secreto), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('parne-acceso-1|' + correo), iterations: 600000 }, k, 256);
  return btoa(String.fromCharCode(...new Uint8Array(b)));
}
const correo = t => `${t}-${[...crypto.getRandomValues(new Uint8Array(8))].map(x => x.toString(16).padStart(2, '0')).join('')}@${cfg.projectId}.firebaseapp.com`;
const norm = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
async function conApp(fn) { const t = abrirApp('t' + Date.now()); try { return await fn(t); } finally { await signOut(t.au).catch(() => {}); await deleteApp(t.a).catch(() => {}); } }
const alta = async (au, tipo, secreto) => { const c = correo(tipo), r = await createUserWithEmailAndPassword(au, c, await clave(secreto, c)); return { correo: c, uid: r.user.uid }; };
const foto = s => ({ id: s.id, exists: s.exists(), data: () => s.data(), metadata: { fromCache: s.metadata.fromCache } });

window.Nube = {
  iniciar(c) { cfg = c; ({ a: app, au: auth, f: fs } = abrirApp('parne')); },
  db: {
    doc: p => ({ get: async () => foto(await plazo(getDoc(doc(fs, p)))), set: o => plazo(setDoc(doc(fs, p), o)), delete: () => plazo(deleteDoc(doc(fs, p))) }),
    collection: c => ({ onSnapshot: (f, e) => onSnapshot(collection(fs, c), { includeMetadataChanges: true }, s => f({ docs: s.docs.map(foto), metadata: { fromCache: s.metadata.fromCache } }), e) })
  },
  // Documento público mínimo: dos correos aleatorios y dos identificadores. No sirve para entrar.
  async puerta() { const s = await plazo(getDocFromServer(doc(fs, 'acceso/puerta'))); return s.exists() ? s.data() : null; },
  async crear(codigo, llave, sobre) {
    const l = await conApp(t => alta(t.au, 'llave', norm(llave))), c = await alta(auth, 'codigo', codigo), b = writeBatch(fs);
    b.set(doc(fs, 'acceso/puerta'), { correoCodigo: c.correo, uidCodigo: c.uid, correoLlave: l.correo, uidLlave: l.uid });
    b.set(doc(fs, 'seguridad/llave'), sobre); await plazo(b.commit());
  },
  async entrar(p, codigo) { await plazo(signInWithEmailAndPassword(auth, p.correoCodigo, await clave(codigo, p.correoCodigo))); return (await plazo(getDocFromServer(doc(fs, 'seguridad/llave')))).data(); },
  // Entra con la llave, da de alta el código nuevo y retira el anterior en una sola operación.
  async cambiar(p, llave, codigo, rehacer) {
    const r = await conApp(async t => {
      await plazo(signInWithEmailAndPassword(t.au, p.correoLlave, await clave(norm(llave), p.correoLlave)));
      const n = await rehacer((await plazo(getDocFromServer(doc(t.f, 'seguridad/llave')))).data()), c = await alta(auth, 'codigo', codigo), b = writeBatch(t.f);
      b.set(doc(t.f, 'acceso/puerta'), { ...p, correoCodigo: c.correo, uidCodigo: c.uid }); b.set(doc(t.f, 'seguridad/llave'), n.doc); await plazo(b.commit()); return n;
    });
    return r;
  },
  salir: () => signOut(auth).catch(() => {})
};
