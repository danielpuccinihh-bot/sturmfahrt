// Runengrab: alles zum Abstimmen. Waffen, Runen, Talente, Gegner, Bosse, Dungeons, Beute. Kein DOM, kein Netz.
// Zeiten in Sekunden, Längen in Metern, Winkel in rad. Schaden ist immer ein Vielfaches des Grundschadens.
const R = Math.random, pick = a => a[Math.floor(R() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- Stärke nach Stufe ---------- */
export const GROW = 1.1;                                   // Zuwachs von Ausrüstung je Gegenstandsstufe
export const foeHp = l => 46 * 1.18 ** (l - 1);           // Gegner wachsen etwas schneller als die Ausrüstung: Level und Talente müssen den Rest bringen
export const foeDmg = l => 17 * 1.17 ** (l - 1);
export const foeXp = l => 8 + 4 * l;                       // Erfahrung hängt am Level des Gegners …
export const xpFactor = (foe, me) => clamp(1 + (foe - me) * 0.12, 0.1, 1.6); // … und daran, ob er dich noch fordert
export const xpNeed = l => Math.round((8 + 4 * l) * Math.min(50 + l * 8, 230));
// Tiefen sind positive Zahlen, Zwillingsgräber negative: −1 ist das erste, so schwer wie Tiefe 4
export const TWIN_FROM = 3, tierOf = d => (d < 0 ? TWIN_FROM - d : d), depthLevel = d => 1 + (tierOf(d) - 1) * 3;
export const MAX_LEVEL = 60, BAG = 60;

/* ---------- Waffen ---------- */
// dmg je Treffer, cd = Abstand der Angriffe, reach, arc = halber Winkel; shot = Fernkampf
export const WEAPONS = {
  schwert: { name: 'Schwert und Schild', short: 'Schwert', icon: '🗡️', text: 'Ausgewogen. Hält am meisten aus.', dmg: 1, cd: 0.44, reach: 2.8, arc: 1.1, guard: 0.15, sk: [
    { id: 'stoss', name: 'Schildstoß', icon: '🛡️', cd: 6, text: 'Stürmt vor und betäubt alle im Weg.' }, { id: 'wall', name: 'Schildwall', icon: '🧱', cd: 13, text: '3 s lang 75 % weniger Schaden, Pfeile prallen ab.' }] },
  axt: { name: 'Zweihandaxt', short: 'Axt', icon: '🪓', text: 'Langsam, trifft Gruppen mit voller Wucht.', dmg: 1.95, cd: 0.82, reach: 3.3, arc: 1.45, sk: [
    { id: 'wirbel', name: 'Wirbelsturm', icon: '🌪️', cd: 8, text: 'Knapp 2 s lang alles um dich herum zerhacken.' }, { id: 'spalter', name: 'Erdspalter', icon: '⛰️', cd: 10, text: 'Reißt den Boden in einer Linie auf und betäubt.' }] },
  speer: { name: 'Speer', short: 'Speer', icon: '🔱', text: 'Lange Stöße durch mehrere Gegner.', dmg: 1.2, cd: 0.52, reach: 4.5, line: 0.75, sk: [
    { id: 'sturm', name: 'Sturmstoß', icon: '💨', cd: 6, text: 'Unverwundbar durch alle Gegner hindurch.' }, { id: 'wurf', name: 'Speerwurf', icon: '☄️', cd: 8, text: 'Durchbohrt alles auf seinem Weg.' }] },
  bogen: { name: 'Bogen', short: 'Bogen', icon: '🏹', text: 'Hält Abstand, verzeiht aber keinen Fehler.', dmg: 0.95, cd: 0.55, reach: 13, shot: { v: 24, r: 0.35, kind: 'pfeil' }, frail: 0.12, sk: [
    { id: 'faecher', name: 'Fächerschuss', icon: '🎯', cd: 6, text: 'Sieben Pfeile auf einmal.' }, { id: 'regen', name: 'Pfeilregen', icon: '🌧️', cd: 12, text: 'Trifft 3 s lang ein Gebiet und verlangsamt.' }] },
  dolche: { name: 'Zwillingsdolche', short: 'Dolche', icon: '🔪', text: 'Rasend schnell, viele kritische Treffer.', dmg: 0.6, cd: 0.24, reach: 2.2, arc: 0.95, crit: 0.12, speed: 0.08, sk: [
    { id: 'schatten', name: 'Schattenschritt', icon: '👤', cd: 5, text: 'Hinter den Gegner springen, der Treffer ist immer kritisch.' }, { id: 'klingen', name: 'Klingenfächer', icon: '✴️', cd: 9, text: 'Zwölf Messer in alle Richtungen.' }] },
  stab: { name: 'Runenstab', short: 'Stab', icon: '🪄', text: 'Magie, die ihr Ziel selbst findet.', dmg: 0.95, cd: 0.62, reach: 11, shot: { v: 14, r: 0.45, kind: 'rune', home: 5, splash: 1.7 }, frail: 0.12, sk: [
    { id: 'blitz', name: 'Kettenblitz', icon: '⚡', cd: 6, text: 'Springt auf bis zu sechs Gegner über.' }, { id: 'nova', name: 'Frostnova', icon: '❄️', cd: 11, text: 'Friert alles um dich herum ein.' }] },
};

/* ---------- Beute ---------- */
export const RARE = [
  { name: 'Gewöhnlich', c: '#c9d3d8', q: 1, st: 1 }, { name: 'Magisch', c: '#5fb8ff', q: 1.07, st: 2 }, { name: 'Selten', c: '#ffd447', q: 1.14, st: 2 },
  { name: 'Episch', c: '#c77bff', q: 1.22, st: 3 }, { name: 'Legendär', c: '#ff8a2e', q: 1.32, st: 4 },
];
export const SLOTS = { waffe: { name: 'Waffe', icon: '⚔️' }, helm: { name: 'Helm', icon: '🪖', hp: 9, ar: 5 }, ruest: { name: 'Rüstung', icon: '🥋', hp: 15, ar: 9 }, stiefel: { name: 'Stiefel', icon: '🥾', hp: 7, ar: 4 }, amulett: { name: 'Amulett', icon: '📿', hp: 6, ar: 0 }, ring: { name: 'Ring', icon: '💍', hp: 5, ar: 0 } };
export const STATS = { str: { name: 'Stärke', t: 'Schaden' }, aus: { name: 'Ausdauer', t: 'Leben' }, ges: { name: 'Geschick', t: 'Krit und Angriffstempo' }, wei: { name: 'Weisheit', t: 'kürzere Abklingzeiten' } };

// Runenfähigkeiten auf Gegenständen. lo–hi: Spanne beim Würfeln (Schildrune: weniger ist besser)
export const RUNES = {
  kette: { n: 'Donnerrune', i: '⚡', lo: 8, hi: 20, t: v => `Treffer lösen zu ${v} % einen Kettenblitz aus` },
  brand: { n: 'Glutrune', i: '🔥', lo: 25, hi: 60, t: v => `Treffer setzen in Brand: ${v} % Schaden über 3 s` },
  frost: { n: 'Frostrune', i: '❄️', lo: 4, hi: 10, t: v => `Treffer verlangsamen und frieren zu ${v} % ein` },
  knall: { n: 'Grabrune', i: '💥', lo: 60, hi: 150, t: v => `Besiegte Gegner explodieren (${v} % Schaden)` },
  seuche: { n: 'Seuchenrune', i: '☠️', lo: 30, hi: 70, t: v => `Besiegte hinterlassen Giftwolken (${v} % Schaden je s)` },
  // heal: Heilrunen, in der Übersicht eine eigene Gruppe. Jede belohnt etwas anderes, keine heilt fürs Herumstehen.
  segen: { n: 'Walkürenrune', i: '🕊️', lo: 1, hi: 3, heal: 1, t: v => `Jeder besiegte Gegner heilt dich um ${v} % deines Lebens` },
  mond: { n: 'Mondrune', i: '🌙', lo: 2, hi: 5, heal: 1, t: v => `Fähigkeiten heilen dich im Kampf um ${v} % deines Lebens` },
  norne: { n: 'Nornenrune', i: '🧵', lo: 4, hi: 9, heal: 1, t: v => `Einem Angriff im letzten Moment ausweichen heilt ${v} % deines Lebens` },
  kraut: { n: 'Kräuterrune', i: '🌿', lo: 20, hi: 45, heal: 1, t: v => `Tränke wirken 6 s nach und heilen dabei noch ${v} % deines Lebens` },
  hain: { n: 'Hainrune', i: '🌳', lo: 15, hi: 35, heal: 1, t: v => `Unter halbem Leben wächst im Kampf alle 25 s ein Heilkreis. Wer 4 s darin bleibt, erhält ${v} % Leben, auch dein Mitspieler` },
  blut: { n: 'Blutrune', i: '🩸', lo: 2, hi: 5, heal: 1, t: v => `${v} % deines Schadens heilen dich` },
  dorn: { n: 'Dornenrune', i: '🌵', lo: 80, hi: 200, t: v => `Wer dich trifft, erleidet ${v} % Schaden` },
  wut: { n: 'Zornrune', i: '😡', lo: 25, hi: 60, t: v => `Unter 40 % Leben: +${v} % Schaden` },
  henker: { n: 'Henkersrune', i: '🪦', lo: 25, hi: 60, t: v => `+${v} % Schaden gegen Gegner unter 35 % Leben` },
  welle: { n: 'Wellenrune', i: '🌊', lo: 80, hi: 180, t: v => `Jeder 4. Angriff schickt eine Schockwelle (${v} % Schaden)` },
  raben: { n: 'Rabenrune', i: '🐦‍⬛', lo: 25, hi: 55, t: v => `Zwei Raben umkreisen dich und hacken zu (${v} % Schaden)` },
  wolf: { n: 'Wolfsrune', i: '🐺', lo: 45, hi: 100, t: v => `Ein Geisterwolf kämpft an deiner Seite (${v} % Schaden)` },
  schild: { n: 'Schildrune', i: '🔰', lo: 14, hi: 7, t: v => `Alle ${v} s fängt ein Schild einen Treffer ab` },
  zeit: { n: 'Zeitrune', i: '⏳', lo: 2, hi: 6, t: v => `Kritische Treffer verkürzen Abklingzeiten um ${(v / 10).toLocaleString('de-DE')} s` },
  spur: { n: 'Schattenrune', i: '🌑', lo: 90, hi: 200, t: v => `Ausweichen hinterlässt eine Explosion (${v} % Schaden)` },
  eile: { n: 'Windrune', i: '🍃', lo: 12, hi: 30, t: v => `Nach jedem Sieg 3 s lang ${v} % schneller` },
  riese: { n: 'Riesenrune', i: '🗿', lo: 8, hi: 20, t: v => `+${v} % Reichweite und Fläche` },
  gier: { n: 'Goldrune', i: '🍀', lo: 10, hi: 30, t: v => `+${v} % Glück bei der Beute` },
  phoenix: { n: 'Phönixrune', i: '🐦‍🔥', lo: 30, hi: 60, leg: 1, t: v => `Einmal je Dungeon stehst du mit ${v} % Leben wieder auf` },
  // nur auf legendären Waffen: verändern eine Fähigkeit der Waffe
  m_schwert: { n: 'Donnerschild', i: '✨', leg: 2, t: () => 'Schildstoß endet in einer gewaltigen Schockwelle' },
  m_axt: { n: 'Mahlstrom', i: '✨', leg: 2, t: () => 'Wirbelsturm hält doppelt so lange und zieht Gegner an' },
  m_speer: { n: 'Dreizack', i: '✨', leg: 2, t: () => 'Speerwurf wirft drei Speere' },
  m_bogen: { n: 'Feuerhimmel', i: '✨', leg: 2, t: () => 'Pfeilregen brennt und hält doppelt so lange' },
  m_dolche: { n: 'Schattentanz', i: '✨', leg: 2, t: () => 'Ein Sieg macht Schattenschritt sofort wieder bereit' },
  m_stab: { n: 'Gewittersturm', i: '✨', leg: 2, t: () => 'Kettenblitz trifft doppelt so viele Gegner' },
};
const POOL = Object.keys(RUNES).filter(k => !RUNES[k].leg);

const NOUN = { schwert: ['Klinge', 'Kurzschwert', 'Langschwert'], axt: ['Spaltaxt', 'Bartaxt', 'Kriegsaxt'], speer: ['Spieß', 'Jagdspeer', 'Langspeer'], bogen: ['Jagdbogen', 'Eibenbogen', 'Langbogen'], dolche: ['Zwillingsdolche', 'Reißzähne', 'Schnitter'], stab: ['Runenstab', 'Knochenstab', 'Sturmstab'], helm: ['Eisenhelm', 'Hörnerhelm', 'Maskenhelm'], ruest: ['Lederharnisch', 'Kettenhemd', 'Schuppenpanzer'], stiefel: ['Fellstiefel', 'Beinschienen', 'Eisenstiefel'], amulett: ['Thorshammer', 'Knochenkette', 'Bernstein'], ring: ['Armreif', 'Siegelring', 'Schlangenring'] };
const OF = ['des Raben', 'des Bären', 'der Nornen', 'der Tiefe', 'des Sturms', 'der Ahnen', 'des Jarls', 'der Walküre', 'des Wolfs', 'der Glut'];
const LEGEND = { schwert: ['Gram', 'Tyrfing', 'Dáinsleif'], axt: ['Weltenspalter', 'Riesentod', 'Leviathan'], speer: ['Gungnir', 'Sturmdorn', 'Seelenspieß'], bogen: ['Ulls Atem', 'Rabensehne', 'Himmelsweber'], dolche: ['Hati und Skalli', 'Lokis Lächeln', 'Nachtzwillinge'], stab: ['Völvas Auge', 'Yggdrasils Zweig', 'Gewitterherz'], helm: ['Tarnhelm', 'Fafnirs Blick', 'Krone der Toten'], ruest: ['Hel-Harnisch', 'Haut des Lindwurms', 'Walhalls Wacht'], stiefel: ['Vidars Schuh', 'Sleipnirs Lauf', 'Nebelgänger'], amulett: ['Brísingamen', 'Mimirs Träne', 'Herz des Riesen'], ring: ['Draupnir', 'Andvaris Fluch', 'Ring der Nornen'] };

let uid = 0;
const newId = () => Date.now().toString(36).slice(-6) + (uid++ % 1296).toString(36) + Math.floor(R() * 1296).toString(36);
const rollRune = (id, r) => { const a = RUNES[id]; if (a.leg === 2) return [id, 1]; const u = clamp(R() * 0.75 + (r - 1) * 0.09, 0, 1); return [id, Math.round(a.lo + (a.hi - a.lo) * u)]; };
export function runesFor(r, not = []) { const p = POOL.filter(k => !not.includes(k)); return rollRune(pick(p), r); }

// luck: Prozent; min: Mindestseltenheit; boost: vervielfacht die Chance auf Episches und Legendäres
export function rollRarity(luck = 0, min = 0, boost = 1) {
  const k = (1 + luck / 100) * boost, q = R(); let s = 0; const w = [0, 0.34, 0.15 * (1 + luck / 200), 0.035 * k, 0.005 * k];
  for (let i = 4; i > 0; i--) { s += w[i]; if (q < s) return Math.max(i, min); } return min;
}
export function makeItem(l, r, slot, weapon) {
  slot ||= pick(['waffe', 'waffe', 'helm', 'ruest', 'stiefel', 'amulett', 'ring']); l = Math.max(1, Math.round(l));
  const it = { id: newId(), s: slot, r, l, st: {}, ab: [], up: 0 }; if (slot === 'waffe') it.w = weapon || pick(Object.keys(WEAPONS)); const kind = it.w || slot;
  const keys = Object.keys(STATS).sort(() => R() - 0.5); for (let i = 0; i < RARE[r].st; i++) it.st[keys[i]] = Math.max(1, Math.round((3 + l * 0.75) * (0.7 + R() * 0.6) * (RARE[r].q)));
  const n = r === 4 ? 3 : r === 3 ? 2 : r === 2 ? 1 : r === 1 && R() < 0.35 ? 1 : 0;
  if (r === 4) it.ab.push(it.w ? ['m_' + it.w, 1] : R() < 0.35 ? rollRune('phoenix', 4) : runesFor(4));
  while (it.ab.length < n) it.ab.push(runesFor(r, it.ab.map(a => a[0])));
  it.n = r === 4 ? pick(LEGEND[kind]) : pick(NOUN[kind]) + (r > 1 ? ' ' + pick(OF) : ''); return it;
}
export const itemIcon = it => (it.w ? WEAPONS[it.w].icon : SLOTS[it.s].icon);
const power = it => GROW ** (it.l - 1) * RARE[it.r].q * (1 + 0.05 * it.up);
export const mainOf = it => (it.s === 'waffe' ? { dmg: 12 * power(it) } : { hp: SLOTS[it.s].hp * power(it), ar: SLOTS[it.s].ar * power(it) });
export const statOf = (it, k) => Math.round((it.st[k] || 0) * (1 + 0.05 * it.up));

/* Schmiede */
export const MAX_UP = 10;
export const upCost = it => Math.round((it.up + 1) * (3 + it.r * 2) * (1 + it.l / 12));
export const scrap = it => ({ iron: Math.round((1 + it.r * 2) * (1 + it.l / 12) + it.up * 3), dust: it.r === 4 ? 3 : it.r === 3 ? 1 : 0 });
export const REROLL = 2;

/* ---------- Talente: ein Punkt je Level ---------- */
export const TREES = { zorn: 'Zorn', wehr: 'Bollwerk', rune: 'Runenkunde' };
export const TALENTS = {
  kraft: { tree: 'zorn', n: 'Rohe Kraft', max: 5, t: r => `+${r * 4} % Schaden` }, praez: { tree: 'zorn', n: 'Scharfes Auge', max: 5, t: r => `+${r * 2} % kritische Trefferchance` },
  hast: { tree: 'zorn', n: 'Kampfeshast', max: 5, t: r => `+${r * 3} % Angriffstempo` }, wucht: { tree: 'zorn', n: 'Vernichter', max: 3, t: r => `+${r * 15} % kritischer Schaden` },
  raserei: { tree: 'zorn', n: 'Raserei', max: 1, need: 8, t: () => 'Jeder Sieg gibt 5 s lang +4 % Schaden, bis zu 10-mal' },
  leben: { tree: 'wehr', n: 'Bärenblut', max: 5, t: r => `+${r * 5} % Leben` }, haut: { tree: 'wehr', n: 'Eisenhaut', max: 5, t: r => `+${r * 8} % Rüstung` },
  rolle: { tree: 'wehr', n: 'Leichtfuß', max: 3, t: r => `Ausweichen ${r * 10} % schneller bereit` }, heil: { tree: 'wehr', n: 'Braukunst', max: 3, t: r => `Tränke heilen ${r * 15} % mehr` },
  trotz: { tree: 'wehr', n: 'Todestrotz', max: 1, need: 8, t: () => 'Einmal je Dungeon überlebst du einen tödlichen Treffer' },
  weis: { tree: 'rune', n: 'Klarer Geist', max: 5, t: r => `Fähigkeiten ${r * 4} % schneller bereit` }, macht: { tree: 'rune', n: 'Runenmacht', max: 5, t: r => `+${r * 6} % Schaden mit Fähigkeiten` },
  weite: { tree: 'rune', n: 'Weiter Schwung', max: 3, t: r => `+${r * 5} % Reichweite und Fläche` }, glueck: { tree: 'rune', n: 'Gunst der Nornen', max: 3, t: r => `+${r * 8} % Glück bei der Beute` },
  echo: { tree: 'rune', n: 'Echo', max: 1, need: 8, t: () => 'Fähigkeiten sind mit 20 % Chance sofort wieder bereit' },
};
export const spent = (S, tree) => Object.entries(S.tp).reduce((n, [k, v]) => n + (!tree || TALENTS[k]?.tree === tree ? v : 0), 0);
export const freePoints = S => S.lv - 1 - spent(S);
export const canLearn = (S, k) => { const t = TALENTS[k]; return freePoints(S) > 0 && (S.tp[k] || 0) < t.max && (!t.need || spent(S, t.tree) >= t.need); };

/* ---------- Held ---------- */
export function newSave(weapon) {
  const w = makeItem(1, 0, 'waffe', weapon); w.st = { str: 3 }; const eq = { waffe: w }; for (const s of ['ruest', 'stiefel']) { eq[s] = makeItem(1, 0, s); eq[s].st = { aus: 3 }; }
  return { v: 1, lv: 1, xp: 0, tp: {}, eq, bag: [], iron: 0, dust: 0, max: 0, twin: 0, kills: 0, deaths: 0, runs: 0 };
}
export function calc(S) {
  const W = WEAPONS[S.eq.waffe.w], t = k => S.tp[k] || 0, ab = {}, st = { str: 0, aus: 0, ges: 0, wei: 0 }; let wd = 0, hp = 88 * 1.055 ** (S.lv - 1), ar = 0;
  for (const it of Object.values(S.eq)) { if (!it) continue; const m = mainOf(it); wd += m.dmg || 0; hp += m.hp || 0; ar += m.ar || 0; for (const k in st) st[k] += statOf(it, k); for (const [k, v] of it.ab) ab[k] = k === 'schild' ? Math.min(ab[k] || 99, v) : (ab[k] || 0) + v; }
  const as = Math.min(0.6, st.ges * 0.0012 + t('hast') * 0.03);
  return {
    w: S.eq.waffe.w, W, ab, st, lv: S.lv, dmg: wd * (1 + st.str * 0.008) * (1 + 0.022 * (S.lv - 1)) * (1 + t('kraft') * 0.04), hp: Math.round(hp * (1 + st.aus * 0.006) * (1 + t('leben') * 0.05)), ar: ar * (1 + t('haut') * 0.08),
    crit: Math.min(0.65, 0.05 + (W.crit || 0) + st.ges * 0.0014 + t('praez') * 0.02), critD: 1.7 + t('wucht') * 0.15, as, cdr: Math.max(0.4, (100 / (100 + st.wei * 0.7)) * (1 - t('weis') * 0.04)), skill: 1 + t('macht') * 0.06,
    size: 1 + (ab.riese || 0) / 100 + t('weite') * 0.05, luck: (ab.gier || 0) + t('glueck') * 8, roll: 1.5 * (1 - t('rolle') * 0.1), heal: 1 + t('heil') * 0.15, speed: 5.7 * (1 + (W.speed || 0)), raserei: t('raserei'), trotz: t('trotz'), echo: t('echo'), guard: W.guard || 0, frail: W.frail || 0,
  };
}
// Anteil des Schadens, den Rüstung gegen einen Gegner dieser Stufe abfängt
export const armor = (ar, lv) => Math.min(0.7, ar / (ar + 48 * GROW ** (lv - 1)));
export function addXp(S, n) { let up = 0; if (S.lv >= MAX_LEVEL) return 0; S.xp += Math.round(n); while (S.lv < MAX_LEVEL && S.xp >= xpNeed(S.lv)) { S.xp -= xpNeed(S.lv); S.lv++; up++; } if (S.lv >= MAX_LEVEL) S.xp = 0; return up; }

/* ---------- Gegner ---------- */
// Angriffe: kegel, kreis, linie, ring, stern, regen (Flächen, die vorher rot aufleuchten), sprung, schuss, ruf, heil, knall, blink
// wind = Ausholen, rest = Pause danach, d = Schaden, at = greift ab dieser Entfernung an, ph = erst ab dieser Bossphase
export const FOES = {
  draugr: { name: 'Draugr', hp: 1, v: 3, r: 0.5, cost: 1, atk: [{ t: 'kegel', at: 1.9, r: 2.3, a: 0.7, wind: 0.5, rest: 0.8, d: 1 }] },
  spinne: { name: 'Grabspinne', hp: 0.45, v: 5, r: 0.45, cost: 0.5, atk: [{ t: 'kegel', at: 1.5, r: 1.8, a: 0.6, wind: 0.36, rest: 0.7, d: 0.55 }] },
  wolf: { name: 'Eiswolf', hp: 0.8, v: 4.8, r: 0.5, cost: 1, atk: [{ t: 'sprung', at: 6, v: 15, len: 7, wind: 0.5, rest: 1, d: 1.1 }] },
  schild: { name: 'Schildwächter', hp: 1.5, v: 2.7, r: 0.6, cost: 1.5, block: 1, atk: [{ t: 'kegel', at: 2, r: 2.5, a: 0.8, wind: 0.55, rest: 1, d: 1.1 }] },
  bogen: { name: 'Knochenschütze', hp: 0.7, v: 3, r: 0.5, cost: 1.2, keep: 8, atk: [{ t: 'schuss', at: 12, v: 13, wind: 0.6, rest: 1.5, d: 0.9 }] },
  irrlicht: { name: 'Irrlicht', hp: 0.5, v: 5.4, r: 0.45, cost: 0.8, atk: [{ t: 'knall', at: 1.9, r: 3, wind: 0.65, rest: 0.2, d: 2 }] },
  hexe: { name: 'Moorseherin', hp: 1.1, v: 2.8, r: 0.5, cost: 2, keep: 8, atk: [{ t: 'heil', at: 14, wind: 0.8, rest: 1.6, cd: 6 }, { t: 'regen', at: 12, n: 1, r: 2, spread: 0, wind: 0.95, rest: 1.6, d: 1, pool: 'gift' }] },
  rufer: { name: 'Totenrufer', hp: 1.3, v: 2.6, r: 0.5, cost: 2.5, keep: 9, atk: [{ t: 'ruf', k: 'draugr', n: 2, at: 15, wind: 0.9, rest: 1.5, cd: 8 }, { t: 'schuss', at: 12, v: 9, kind: 'seele', home: 1.4, wind: 0.6, rest: 1.6, d: 0.9 }] },
  berserker: { name: 'Berserker', hp: 1.8, v: 4.3, r: 0.6, cost: 2, atk: [{ t: 'sprung', at: 6, v: 13, len: 5, chain: 2, wind: 0.42, rest: 1.4, d: 1.1 }, { t: 'kegel', at: 2.3, r: 2.9, a: 1.2, wind: 0.42, rest: 0.6, d: 1.2 }] },
  golem: { name: 'Steingolem', hp: 4, v: 2.1, r: 1.1, cost: 3, big: 1, atk: [{ t: 'kreis', at: 3.2, off: 1.9, r: 2.9, wind: 0.95, rest: 1.1, d: 2.1 }] },
  geist: { name: 'Nachtmahr', hp: 1, v: 3.2, r: 0.5, cost: 1.6, atk: [{ t: 'kegel', at: 2.2, r: 2.8, a: 0.9, wind: 0.42, rest: 0.6, d: 1.2 }, { t: 'blink', at: 12, min: 3.5, wind: 0.35, rest: 0.25, cd: 3.5 }] },
  glut: { name: 'Glutwurm', hp: 1.6, v: 2.6, r: 0.7, cost: 2, keep: 4, atk: [{ t: 'linie', at: 7, len: 8.5, w: 1, wind: 0.8, rest: 1.4, d: 1.4, pool: 'feuer' }] },

  jarl: { name: 'Jarl Hrodgar der Ruhelose', boss: 1, hp: 25, v: 3.1, r: 1.2, big: 1, atk: [
    { t: 'kegel', at: 4, r: 4.8, a: 0.95, wind: 0.7, rest: 0.8, d: 1.7 }, { t: 'kreis', at: 5, off: 2.8, r: 3.5, wind: 0.95, rest: 0.9, d: 2.3 }, { t: 'sprung', at: 14, min: 5, v: 17, len: 12, w: 1.4, wind: 0.8, rest: 1.1, d: 2 },
    { t: 'ruf', k: 'draugr', n: 3, at: 20, wind: 1, rest: 0.8, cd: 15, ph: 1 }, { t: 'stern', at: 12, n: 6, len: 11, w: 0.9, wind: 1.05, rest: 1, d: 1.9, ph: 2 }] },
  // Die Zwillingsjarle teilen sich ein Leben. hunt 1 jagt den Gezeichneten und ist nur von hinten verwundbar, hunt 2 jagt den anderen und trägt einen Farbschild
  wall: { name: 'Hrodmar, der Wall', title: 'Die Zwillingsjarle', boss: 1, hunt: 1, rear: 1, hp: 24, v: 3.7, r: 1.2, big: 1, atk: [
    { t: 'kegel', at: 4, r: 4.8, a: 0.9, wind: 0.65, rest: 0.8, d: 1.7 }, { t: 'kreis', at: 5, off: 2.6, r: 3.4, wind: 0.9, rest: 1, d: 2.2 }, { t: 'sprung', at: 14, min: 5, v: 16, len: 11, w: 1.4, wind: 0.8, rest: 1.3, d: 1.9 },
    { t: 'ruf', k: 'draugr', n: 2, at: 20, wind: 1, rest: 0.8, cd: 15 }, { t: 'ring', at: 11, r0: 3.4, r: 9.5, wind: 1.15, rest: 0.9, d: 1.8, ph: 2 }] },
  jaeger: { name: 'Hrodulf, der Jäger', boss: 1, hunt: 2, hp: 24, v: 3.4, r: 1.1, big: 1, keep: 6, atk: [
    { t: 'schuss', at: 16, v: 11, n: 3, spread: 0.7, wind: 0.75, rest: 1.3, d: 1.1 }, { t: 'linie', at: 13, len: 14, w: 0.9, wind: 0.85, rest: 1.1, d: 1.6 }, { t: 'kreis', at: 4, off: 0, r: 4, wind: 0.85, rest: 0.9, d: 1.6 },
    { t: 'regen', at: 16, n: 5, r: 1.9, spread: 6, wind: 1.05, rest: 1, d: 1.4, ph: 2 }] },
  skoll: { name: 'Sköll, der Sonnenjäger', boss: 1, hp: 27, v: 4.6, r: 1.3, big: 1, atk: [
    { t: 'sprung', at: 13, v: 21, len: 10, w: 1.3, chain: 3, wind: 0.55, rest: 1.3, d: 1.7 }, { t: 'kegel', at: 3.6, r: 4.2, a: 0.9, wind: 0.5, rest: 0.6, d: 1.6 }, { t: 'kreis', at: 4.5, off: 0, r: 5, wind: 0.85, rest: 0.9, d: 1.9 },
    { t: 'ruf', k: 'wolf', n: 3, at: 20, wind: 1, rest: 0.7, cd: 16, ph: 1 }, { t: 'regen', at: 16, n: 7, r: 2.1, spread: 7, wind: 1, rest: 0.8, d: 1.6, ph: 2 }] },
  moorhexe: { name: 'Gryla, die Moorhexe', boss: 1, hp: 27, v: 3, r: 1, big: 1, keep: 7, atk: [
    { t: 'schuss', at: 16, v: 9.5, n: 7, spread: 1.4, kind: 'seele', wind: 0.65, rest: 0.9, d: 1.2 }, { t: 'regen', at: 16, n: 4, r: 2.4, spread: 4.5, wind: 1, rest: 0.9, d: 1.5, pool: 'gift' }, { t: 'blink', at: 20, wind: 0.4, rest: 0.2, cd: 6 },
    { t: 'kreis', at: 4.5, off: 0, r: 4.6, wind: 0.8, rest: 0.7, d: 1.8 }, { t: 'ruf', k: 'spinne', n: 6, at: 20, wind: 1, rest: 0.8, cd: 14, ph: 1 }, { t: 'schuss', at: 18, v: 7.5, n: 16, spread: 6.283, kind: 'seele', wind: 0.8, rest: 0.9, d: 1.3, ph: 2 }] },
  schmied: { name: 'Eitri, der verfluchte Schmied', boss: 1, hp: 31, v: 2.8, r: 1.3, big: 1, atk: [
    { t: 'kreis', at: 5, off: 2.8, r: 3.6, wind: 0.85, rest: 0.7, d: 2.2, pool: 'feuer' }, { t: 'linie', at: 13, len: 14, w: 1.3, wind: 0.8, rest: 0.8, d: 1.8, pool: 'feuer' }, { t: 'stern', at: 14, n: 8, len: 12, w: 0.85, wind: 1.05, rest: 0.9, d: 1.9 },
    { t: 'regen', at: 18, n: 6, r: 2.3, spread: 6, wind: 1.05, rest: 0.8, d: 1.8, pool: 'feuer', ph: 1 }, { t: 'ruf', k: 'irrlicht', n: 4, at: 20, wind: 1, rest: 0.8, cd: 13, ph: 2 }] },
  riese: { name: 'Thrym, König der Frostriesen', boss: 1, hp: 35, v: 2.7, r: 1.6, big: 1, atk: [
    { t: 'kreis', at: 6, off: 3.2, r: 4, wind: 0.9, rest: 0.7, d: 2.3 }, { t: 'ring', at: 13, r0: 4.2, r: 11, wind: 1.1, rest: 0.6, d: 2, slow: 1 }, { t: 'kegel', at: 7, r: 8.5, a: 0.55, wind: 0.85, rest: 0.8, d: 1.8, slow: 1 },
    { t: 'regen', at: 18, n: 9, r: 2, spread: 8, wind: 1, rest: 0.7, d: 1.7, slow: 1, ph: 1 }, { t: 'ruf', k: 'golem', n: 1, at: 20, wind: 1.1, rest: 0.7, cd: 20, ph: 2 }, { t: 'stern', at: 14, n: 10, len: 13, w: 0.8, wind: 1, rest: 0.8, d: 1.9, ph: 2 }] },
  nidhoegg: { name: 'Nidhöggr, der Wurzelnager', boss: 1, hp: 41, v: 3.3, r: 1.7, big: 1, atk: [
    { t: 'kegel', at: 10, r: 11, a: 0.45, wind: 0.95, rest: 0.8, d: 2.1, pool: 'feuer' }, { t: 'kreis', at: 5.5, off: 0, r: 5.8, wind: 0.85, rest: 0.6, d: 2 }, { t: 'schuss', at: 18, v: 9, n: 18, spread: 6.283, kind: 'feuer', wind: 0.75, rest: 0.8, d: 1.5 },
    { t: 'sprung', at: 16, min: 5, v: 20, len: 13, w: 1.8, chain: 2, wind: 0.65, rest: 1, d: 2 }, { t: 'regen', at: 20, n: 10, r: 2.2, spread: 8, wind: 1, rest: 0.6, d: 1.8, pool: 'feuer', ph: 1 }, { t: 'ruf', k: 'glut', n: 2, at: 20, wind: 1, rest: 0.8, cd: 18, ph: 2 }] },
};
export const AFFIXES = { rasend: 'Rasender', stein: 'Steinerner', blut: 'Blutsaugender', brand: 'Brennender', eis: 'Eisiger', split: 'Berstender' };

/* ---------- Dungeons: sechs Orte, danach wieder von vorn, aber tödlicher ---------- */
export const THEMES = [
  { name: 'Hügelgrab', icon: '🪦', boss: 'jarl', foes: { draugr: 6, spinne: 4, bogen: 2, schild: 2 }, floor: ['#6b6558', '#5a5549'], wall: '#7b7466', fog: '#14130f', light: '#ffd9a0', flame: '#ffa02e', prop: 'grab' },
  { name: 'Wolfsschlucht', icon: '🐺', boss: 'skoll', foes: { wolf: 6, draugr: 2, bogen: 2, berserker: 2 }, floor: ['#8fa3b0', '#7b909e'], wall: '#9db7c6', fog: '#10202c', light: '#cfe8ff', flame: '#7fd4ff', prop: 'eis' },
  { name: 'Moorheiligtum', icon: '🍄', boss: 'moorhexe', foes: { spinne: 6, hexe: 2, irrlicht: 3, schild: 2, draugr: 2 }, floor: ['#4d5f42', '#425238'], wall: '#5c6e4a', fog: '#0c170f', light: '#d8f2b0', flame: '#9dff6a', prop: 'moor' },
  { name: 'Verfluchte Schmiede', icon: '🌋', boss: 'schmied', foes: { glut: 3, irrlicht: 3, schild: 3, golem: 1.5, berserker: 2 }, floor: ['#574640', '#4a3a35'], wall: '#6b4f45', fog: '#1c0b06', light: '#ffc08a', flame: '#ff5a1e', prop: 'glut' },
  { name: 'Halle der Frostriesen', icon: '🧊', boss: 'riese', foes: { golem: 2, wolf: 3, geist: 3, rufer: 1.5, bogen: 2 }, floor: ['#7d95ad', '#6b839c'], wall: '#a9c7dd', fog: '#0c1a2c', light: '#bfe0ff', flame: '#5fc4ff', prop: 'eis' },
  { name: 'Wurzeln Yggdrasils', icon: '🐉', boss: 'nidhoegg', foes: { geist: 3, rufer: 2, glut: 2, berserker: 3, hexe: 2, golem: 1 }, floor: ['#4a4560', '#3f3a54'], wall: '#5e5478', fog: '#0f0a1c', light: '#e2c8ff', flame: '#c77bff', prop: 'wurzel' },
];
// Nur zu zweit. Blau ist der Platz des Gastgebers, Gold der des Gastes.
export const TWIN = { name: 'Zwillingsgrab', icon: '♊', boss: 'wall', twin: true, foes: { draugr: 4, wolf: 3, schild: 2, bogen: 2, berserker: 2, geist: 1.5 }, floor: ['#34323e', '#292733'], wall: '#3b3848', fog: '#08070e', light: '#d9d6ff', flame: '#ffffff', prop: 'zwilling' };
export const SIDES = [{ n: 'Blau', c: '#4aa8ff' }, { n: 'Gold', c: '#ffc53a' }];
const ROMAN = ['', '', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
export const themeOf = d => (d < 0 ? TWIN : THEMES[(d - 1) % THEMES.length]);
export const label = d => (d < 0 ? `Stufe ${-d}` : `Tiefe ${d}`), nextOf = d => (d < 0 ? d - 1 : d + 1), isOpen = (S, d) => (d < 0 ? S.max >= TWIN_FROM && -d <= S.twin + 1 : d <= S.max + 1);
export const depthName = d => { if (d < 0) return TWIN.name + (ROMAN[-d] ?? ' ' + -d); const n = Math.floor((d - 1) / THEMES.length) + 1; return themeOf(d).name + (ROMAN[n] ?? ' ' + n); };

// Geladene Spielstände prüfen: Nur bekannte Felder und gültige Zahlen kommen ins Spiel. Ungültiges ergibt null.
export function sane(S) {
  const n = (v, a, b, d = a) => (Number.isFinite(+v) ? clamp(Math.round(+v), a, b) : d), txt = (s, l) => String(s ?? '').slice(0, l);
  const item = it => { if (!it || !SLOTS[it.s] || (it.s === 'waffe' && !WEAPONS[it.w])) return null; const o = { id: txt(it.id, 20).replace(/\W/g, '') || newId(), s: it.s, r: n(it.r, 0, 4), l: n(it.l, 1, 999), st: {}, ab: [], up: n(it.up, 0, MAX_UP), n: txt(it.n, 40) }; if (it.s === 'waffe') o.w = it.w; for (const k in STATS) if (it.st?.[k] > 0) o.st[k] = n(it.st[k], 0, 99999); if (Array.isArray(it.ab)) o.ab = it.ab.filter(a => Array.isArray(a) && RUNES[a[0]]).slice(0, 3).map(a => [a[0], n(a[1], 1, 500)]); if (it.fav) o.fav = 1; if (it.neu) o.neu = 1; return o; };
  if (!S || typeof S !== 'object') return null; const o = { v: 1, lv: n(S.lv, 1, MAX_LEVEL), xp: n(S.xp, 0, 1e9), tp: {}, eq: {}, bag: (Array.isArray(S.bag) ? S.bag : []).map(item).filter(Boolean).slice(0, BAG), stamp: txt(S.stamp, 30) };
  for (const k of ['iron', 'dust', 'max', 'twin', 'kills', 'deaths', 'runs']) o[k] = n(S[k], 0, 1e9); for (const s in SLOTS) { const it = item(S.eq?.[s]); if (it && it.s === s) o.eq[s] = it; } for (const k in TALENTS) if (S.tp?.[k] > 0) o.tp[k] = n(S.tp[k], 0, TALENTS[k].max); if (spent(o) > o.lv - 1) o.tp = {}; if (Array.isArray(S.run)) o.run = S.run.map(item).filter(Boolean).slice(0, 200); return o.eq.waffe ? o : null;
}
