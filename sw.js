// Service worker del Libro di Ricette — generato, non modificare a mano.
const VERSIONE = '073d482790';
const GUSCIO = 'ricette-guscio-' + VERSIONE;
const FOTO = 'ricette-foto';
const BASE_FILES = ['./', 'manifest.json', 'icone/icona-180.png', 'icone/icona-192.png'];
// quanto si aspetta la rete prima di aprire la copia salvata sul dispositivo (millisecondi)
const ATTESA_RETE = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(GUSCIO).then(c => c.addAll(BASE_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('ricette-guscio-') && k !== GUSCIO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // il controllo della versione chiede sw.js "senza copie": deve arrivare dalla rete, o fallire
  if (e.request.cache === 'no-store') return;
  if (u.pathname.includes('/foto/')) {
    // ogni foto ha nell'indirizzo l'impronta del contenuto (?v=...): prima la copia sul
    // dispositivo, poi la rete. Una foto rifatta ha un indirizzo nuovo: si scarica e
    // la copia vecchia viene tolta.
    e.respondWith(caches.open(FOTO).then(c => c.match(e.request).then(r => r ||
      fetch(e.request).then(n => {
        if (n.ok) { const copia = n.clone();
          c.delete(e.request, {ignoreSearch: true}).then(() => c.put(e.request, copia)); }
        return n;
      }))));
    return;
  }
  // pagina e dati: prima la rete (sempre l'ultima versione), copia locale se manca la rete.
  // Con poca rete: se dopo ATTESA_RETE non e' arrivato niente e sul dispositivo c'e' una
  // copia, si apre la copia. La rete continua in sottofondo, aggiorna la copia e, se e'
  // la pagina, le dice quale versione e' arrivata (la pagina mostra "Aggiorna" se e' nuova).
  const salvata = () => caches.match(e.request, {ignoreSearch: true});
  const pagina = u.pathname.endsWith('/') || u.pathname.endsWith('/index.html');
  let deciso = false, apertaCopia = false;
  const rete = fetch(e.request);
  e.waitUntil(rete.then(n => {
    if (!n.ok) return;
    const copia = n.clone(), nuova = apertaCopia && pagina ? n.clone() : null;
    return caches.open(GUSCIO).then(c => c.put(e.request, copia)).then(() => nuova && nuova.text()).then(t => {
      const m = t && t.match(/VERSIONE_PAGINA = '([0-9a-f]+)'/);
      if (!m) return;
      // alla pagina che ha fatto la richiesta; se il browser non dice quale, a tutte quelle aperte
      // (ognuna confronta la versione con la propria)
      const id = e.resultingClientId || e.clientId;
      return (id ? self.clients.get(id) : Promise.resolve())
        .then(c => c ? [c] : self.clients.matchAll({type: 'window'}))
        .then(cs => cs.forEach(c => c.postMessage({tipo: 'pagina-aggiornata', versione: m[1]})));
    });
  }).catch(() => {}));
  e.respondWith(new Promise((risolvi, rifiuta) => {
    const attesa = setTimeout(() => salvata().then(r => {
      if (r && !deciso) { deciso = apertaCopia = true; risolvi(r); }
    }), ATTESA_RETE);
    rete.then(n => { clearTimeout(attesa); if (!deciso) { deciso = true; risolvi(n); } }, () => {
      clearTimeout(attesa);
      if (deciso) return;
      salvata().then(r => r || caches.match('./')).then(r => {
        if (deciso) return;
        deciso = true;
        r ? risolvi(r) : rifiuta(new TypeError('rete assente e nessuna copia salvata'));
      }, rifiuta);
    });
  }));
});
