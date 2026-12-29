// Koop im Runengrab: Runde eröffnen, Code eingeben, gemeinsam starten.
import { Link, cleanCode, CODE } from './koop.js';
import { VERSION, strip, cleanPlayer } from './koopsync.js';
import { sane } from './grabdata.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const WHY = {
  netz: 'Der Vermittler ist nicht erreichbar. Prüfe deine Internetverbindung.', stumm: 'Unter diesem Code antwortet niemand. Stimmt er, und ist das Spiel beim anderen noch offen?',
  sperre: 'Eure Netze lassen keine direkte Verbindung zu. Im selben WLAN klappt es meistens.', weg: 'Die Verbindung ist abgerissen.', bye: 'Dein Mitspieler hat die Verbindung beendet.', alt: 'Ihr habt verschiedene Spielversionen. Ladet beide die Seite neu.', fehler: 'Die Verbindung hat nicht geklappt. Versucht es noch mal.',
};

// app: { me() → Spieler, save, toast, show, view, busy() → gerade in einem anderen Spiel, scene, enter(depth, koop) }
export function makeLobby(app) {
  let link = null, mate = null, want = 0, note = '', typed = '';
  const redraw = () => { if (app.view() === 'koop' || app.view() === 'camp') app.show(app.view()); }, me = () => strip(app.save.S);
  const drop = why => { const l = link, had = mate; link = null; mate = null; want = 0; note = WHY[why] || ''; if (l && l.state !== 'zu') l.close(); const s = app.scene(); if (s?.koop) s.lost(why); else if (had && note) app.toast(note); redraw(); };
  function open(go) {
    if (link) drop('selbst'); note = ''; const l = (link = new Link({
      state(s, why) { if (l !== link) return; if (s === 'offen') l.send({ t: 'hi', v: VERSION, p: app.me(), S: me() }); if (s === 'zu') return drop(why); redraw(); },
      msg(m) { if (l === link) hear(m); }, fast(m) { if (l === link) app.scene()?.fast?.(m); },
    })); go(l); redraw();
  }
  function hear(m) {
    if (m.t === 'hi') { if (m.v !== VERSION) { link.close('alt'); return; } const S = sane(m.S); if (!S) return link.close('fehler'); mate = { player: cleanPlayer(m.p), S }; app.toast(`${mate.player.name} ist dabei!`); return redraw(); }
    if (!mate) return; const guest = link.role === 'gast';
    // Vor jeder Runde kommt der Held des Gastes frisch, er kann ja umgerüstet haben
    if (m.t === 'frag' && guest) return link.send(app.busy() || !app.save.S ? { t: 'nein' } : { t: 'held', S: me() });
    if (m.t === 'nein' && !guest) { want = 0; app.toast(`${mate.player.name} ist gerade beschäftigt.`); return redraw(); }
    if (m.t === 'held' && !guest) { const S = sane(m.S), d = want; want = 0; if (!S || !d || app.busy()) return; mate.S = S; return app.enter(d, { host: true, link, mate }); }
    if (m.t === 'los' && guest) { const S = sane(m.S); if (!S || app.busy()) return; mate.S = S; return app.enter(m.w.depth, { host: false, link, mate, world: m.w }); }
    app.scene()?.hear?.(m);
  }
  const url = () => { const u = new URL(location.href); u.search = ''; u.hash = ''; if (new URLSearchParams(location.search).has('demo')) u.searchParams.set('demo', ''); u.searchParams.set('koop', link.code); return u.href; };
  const page = (h, body) => `<main class="page"><h2>${h}</h2>${body}</main>`, back = '<button class="btn" data-a="kcamp">Ins Lager</button>';

  const pages = {
    koop() {
      if (!app.save.S) return page('Zu zweit spielen', `<p>Du brauchst zuerst einen Helden.</p><div class="stack"><button class="btn main" data-a="gcamp">Waffe wählen</button></div>`);
      const s = link?.state;
      if (mate) return page('Ihr seid zu zweit', `<p><b>${esc(mate.player.name)}</b> ist verbunden, Level ${mate.S.lv}.</p><p>${link.role === 'gast' ? `${esc(mate.player.name)} wählt den Dungeon und startet. Rüste dich solange im Lager aus.` : 'Du wählst den Dungeon und startest.'}</p><div class="stack"><button class="btn main" data-a="kcamp">${link.role === 'gast' ? 'Ins Lager' : 'Dungeon wählen'}</button><button class="btn" data-a="kend">Verbindung trennen</button></div>`);
      if (link?.role === 'host') return page('Runde eröffnet', s === 'suche' ? `<p>Code wird geholt …</p><div class="stack"><button class="btn" data-a="kend">Abbrechen</button></div>` : `<p>Dein Mitspieler tippt im Runengrab auf „Zu zweit spielen“ und gibt diesen Code ein:</p><p class="kcode">${esc(link.code)}</p><p class="dim">${s === 'verbinde' ? 'Verbindung wird aufgebaut …' : 'Warte auf deinen Mitspieler …'}</p><div class="stack"><button class="btn main" data-a="kshare">Einladung verschicken</button><button class="btn" data-a="kend">Abbrechen</button></div>`);
      if (link) return page('Verbindung wird aufgebaut', `<p>Code ${esc(link.code)}. Das kann ein paar Sekunden dauern.</p><div class="stack"><button class="btn" data-a="kend">Abbrechen</button></div>`);
      return page('Zu zweit spielen', `${note ? `<p class="warn">${note}</p>` : ''}<p>Einer eröffnet die Runde, der andere gibt den Code ein. Gespielt wird direkt von Gerät zu Gerät.</p><div class="stack"><button class="btn main" data-a="khost">Runde eröffnen</button></div>
      <label class="l" for="kc">Oder Code eingeben</label><input class="field kin" id="kc" maxlength="${CODE}" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(typed)}" placeholder="${'·'.repeat(CODE)}"><div class="stack"><button class="btn" data-a="kjoin">Beitreten</button>${back}</div>
      <h3>So läuft es</h3><p>Zu zweit halten die Gegner mehr aus, dafür bekommt jeder eigene Beute und volle Erfahrung. Wer fällt, steht wieder auf, wenn sich der andere kurz danebenstellt. Verloren ist erst, wenn beide liegen.</p><p class="dim sm">Beim Verbinden sehen die Geräte gegenseitig ihre Internetadresse. Teile den Code nur mit Leuten, die du kennst.</p>`);
    },
  };
  const act = {
    koop() { app.show('koop'); }, kcamp() { app.show('camp'); }, khost() { open(l => l.host()); }, kend() { drop('selbst'); },
    kjoin() { typed = cleanCode(document.querySelector('#kc').value); if (typed.length !== CODE) return app.toast(`Der Code hat ${CODE} Zeichen.`); open(l => l.join(typed)); },
    async kshare() { const text = `Komm mit ins Runengrab! Code: ${link.code}`; try { if (navigator.share) return await navigator.share({ text, url: url() }); await navigator.clipboard.writeText(`${text}\n${url()}`); app.toast('Einladung kopiert.'); } catch (e) { if (e.name !== 'AbortError') app.toast(`Teilen klappt hier nicht. Sag einfach den Code durch: ${link?.code}`); } },
  };
  addEventListener('pagehide', () => link?.close());
  return {
    pages, act, get mate() { return mate; }, get busy() { return !!link; }, get guest() { return !!mate && link.role === 'gast'; }, get waiting() { return want !== 0; },
    invite(code) { typed = cleanCode(code); }, get invited() { return typed.length === CODE; },
    start(depth) { if (want) return; want = depth; const l = link; l.send({ t: 'frag' }); redraw(); setTimeout(() => { if (link === l && want === depth) { want = 0; app.toast(`${mate?.player.name || 'Dein Mitspieler'} antwortet nicht.`); redraw(); } }, 6000); },
  };
}
