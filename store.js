// Login e banco de dados (Firebase).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, setDoc, onSnapshot, writeBatch } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

export const configurado = firebaseConfig.apiKey !== 'COLE_AQUI';
let auth, db, uid, parar = [];
if (configurado) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
}
export const login = (usuario, senha) => signInWithEmailAndPassword(auth, usuario.trim().toLowerCase() + '@example.com', senha);
export const sair = () => signOut(auth);

// aoMudar(usuarioLogado, dados)
export function iniciar(aoMudar, aoErrar) {
  onAuthStateChanged(auth, u => {
    parar.forEach(f => f()); parar = [];
    if (!u) return aoMudar(false);
    uid = u.uid;
    aoMudar(true, null);   // mostra "Carregando" enquanto os dados chegam
    const d = { regs: null, cronograma: undefined, ajustes: undefined };
    const emitir = () => { if (d.regs && d.cronograma !== undefined && d.ajustes !== undefined) aoMudar(true, { ...d }); };
    const ouvir = (ref, f) => parar.push(onSnapshot(ref, { includeMetadataChanges: true }, f, aoErrar));
    ouvir(collection(db, 'users', uid, 'registros'), s => { d.regs = s.docs.map(x => x.data()); emitir(); });
    ouvir(doc(db, 'users', uid, 'config', 'cronograma'), s => {
      if (s.exists()) d.cronograma = s.data(); else if (!s.metadata.fromCache) d.cronograma = null;
      emitir();
    });
    ouvir(doc(db, 'users', uid, 'config', 'ajustes'), s => {
      if (s.exists()) d.ajustes = s.data(); else if (!s.metadata.fromCache) d.ajustes = null;
      emitir();
    });
  });
}
// Sem "await": offline, o Firestore grava no aparelho e envia depois.
export const gravar = (r, falha) => setDoc(doc(db, 'users', uid, 'registros', r.id), r).catch(falha);
export const salvarConfig = (nome, valor, falha) => setDoc(doc(db, 'users', uid, 'config', nome), valor).catch(falha);
export function restaurar(regs, falha) {
  for (let i = 0; i < regs.length; i += 400) {
    const b = writeBatch(db);
    for (const r of regs.slice(i, i + 400)) b.set(doc(db, 'users', uid, 'registros', r.id), r);
    b.commit().catch(falha);
  }
}
