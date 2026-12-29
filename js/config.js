// Alles, was man ohne Programmieren ändern kann.
export const CFG = {
  // Web-App-URL des Google-Skripts (endet auf /exec). Leer = Ergebnisse bleiben nur auf diesem Handy.
  API: 'https://script.google.com/macros/s/AKfycbwAqrhiXpp3n5-6plfXMuTY5TxrTPBXlxV2c34gOx6JItC-c1gHuw-2Z6P3Ic4MEsAI/exec',
  // Die Spiele. longer: true = länger ist besser, sonst gewinnt die kürzeste Zeit.
  GAMES: {
    schiff: { name: 'Sturmfahrt', icon: '⛵', text: 'Wikingerrennen über hohe Wellen' },
    auto: { name: 'Küstenrausch', icon: '🏎️', text: 'Driften, Turbo zünden, Bestzeit fahren' },
    klinge: { name: 'Klingentanz', icon: '⚔️', text: 'Überlebe so lange wie möglich', longer: true },
    grab: { name: 'Runengrab', icon: '🗝️', text: 'Dungeons, Endbosse, Beute', longer: true },
    zwilling: { name: 'Zwillingsgräber', icon: '♊', text: 'Runengrab nur zu zweit', longer: true, in: 'grab' }, // in: gehört zu diesem Spiel, hat nur eine eigene Rangliste
  },
  // Koop im Runengrab. SIGNAL: Vermittler, der die Geräte zusammenbringt (kostenloser öffentlicher PeerJS-Server).
  // ICE: hilft den Geräten, sich zu finden. Scheitert das in Mobilfunknetzen zu oft, hier einen TURN-Server ergänzen: { urls: 'turn:…', username: '…', credential: '…' }
  KOOP: { SIGNAL: 'wss://0.peerjs.com/peerjs', KEY: 'peerjs', ICE: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] },
  // Andere Zahl = andere Schiffsstrecke. Alte Bestzeiten passen dann nicht mehr dazu.
  SEED: 'nordsee-1',
  LENGTH: 2000,        // Meter pro Schiffsrennen
};

// Orte für Zufallsstrecken: bestimmen Landschaft, Licht und Meer.
export const PLACES = [
  { n: 'Blåvand, Dänemark', lat: 55.56, lon: 8.02 },
  { n: 'Skagen, Dänemark', lat: 57.76, lon: 10.65 },
  { n: 'Kap Hoorn, Chile', lat: -55.98, lon: -67.27 },
  { n: 'Lofoten, Norwegen', lat: 68.1, lon: 13.0 },
  { n: 'Reykjavík, Island', lat: 64.2, lon: -22.3 },
  { n: 'Nazaré, Portugal', lat: 39.6, lon: -9.15 },
  { n: 'Drakestraße', lat: -59.0, lon: -64.0 },
  { n: 'Färöer', lat: 62.0, lon: -7.4 },
  { n: 'Spitzbergen', lat: 78.1, lon: 13.2 },
  { n: 'Hawaii, North Shore', lat: 21.7, lon: -158.15 },
  { n: 'Bermudadreieck', lat: 28.0, lon: -68.0 },
  { n: 'Kap der Guten Hoffnung', lat: -34.5, lon: 18.3 },
  { n: 'Beringsee', lat: 57.5, lon: -175.0 },
  { n: 'Helgoland', lat: 54.2, lon: 7.8 },
  { n: 'Santorini, Griechenland', lat: 36.35, lon: 25.3 },
  { n: 'Malediven', lat: 4.2, lon: 73.3 },
  { n: 'Tasmanien', lat: -43.8, lon: 146.0 },
  { n: 'Grönland, Diskobucht', lat: 69.0, lon: -53.5 },
];

export const COLORS = ['#d8342b', '#f2b51d', '#1f7fd1', '#2aa35a', '#e8742a', '#8a4fc9', '#e85c9a', '#16a5a5', '#23303b', '#8a5a34', '#9cc42b', '#f0ece0'];
export const EMBLEMS = ['🐙', '🦀', '🐋', '⚓', '🦊', '🐻', '🧀', '🌭', '👑', '🦄', '🍺', '🐔', '🦖', '🍕', '👻', '🐝'];

// Feste Strecken für die Highscores: gleiche Strecke und gleiches Wetter für alle, damit die Zeiten vergleichbar bleiben.
export const SEEDS = { schiff: 'highscore', auto: 'kueste-1' };
export const WORLDS = {
  schiff: { place: PLACES[0], weather: { wind: 34, gust: 48, dir: 270, code: 2, temp: 9, cloud: 45, wave: 1.8, period: 7 } },
  auto: { place: PLACES[0], weather: { wind: 15, gust: 20, dir: 270, code: 1, temp: 12, cloud: 25 } },
};
