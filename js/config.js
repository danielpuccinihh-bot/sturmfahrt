// Alles, was man ohne Programmieren ändern kann.
export const CFG = {
  // Web-App-URL des Google-Skripts (endet auf /exec). Leer = Ergebnisse bleiben nur auf diesem Handy.
  API: 'https://script.google.com/macros/s/AKfycbwAqrhiXpp3n5-6plfXMuTY5TxrTPBXlxV2c34gOx6JItC-c1gHuw-2Z6P3Ic4MEsAI/exec',
  // Erster Spieltag, z. B. '2027-02-13'. null = wird einmal in der App unter "Mehr" festgelegt.
  START: null,
  DAYS: 7,
  TRIES: 3,
  // Neuer Spieltag beginnt um diese Uhrzeit (deutsche/dänische Zeit).
  DAY_STARTS_AT: 4,
  // Andere Zahl = komplett andere Strecken.
  SEED: 'nordsee-1',
  LENGTH: 2000,        // Meter pro Tagesrennen
  LENGTH_FINAL: 3200,  // Meter im Finale
  // Punkte nach Tagesplatz. Wer danach kommt, kriegt 1. Wer nicht fährt, 0.
  POINTS: [12, 10, 8, 7, 6, 5, 4, 3, 2, 1],
  FINAL_FACTOR: 2,
  // Punkte pro verschiedenem Opfer deiner Falle, höchstens so viele pro Tag.
  TRAP_POINT: 1,
  TRAP_MAX: 3,
  // Ort am ersten Tag (danach wünscht sich der Tagessieger einen).
  FIRST_PLACE: { n: 'Blåvand, Dänemark', lat: 55.56, lon: 8.02 },
};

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
