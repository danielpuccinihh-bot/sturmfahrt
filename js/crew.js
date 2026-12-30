// Spieler und Helden: Übersicht, Spieler wechseln und hinzufügen, Aussehen ändern, Helden anlegen, wechseln und löschen.
import { CFG, COLORS, EMBLEMS } from './config.js';
import { ranking } from './core.js';
import { WEAPONS, newSave } from './grabdata.js';
import { MAX_HEROES, heroName } from './grabsave.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const same = (a, b) => a.toLowerCase() === b.toLowerCase(), any = a => a[Math.floor(Math.random() * a.length)], $ = s => document.querySelector(s);
const GAMES = Object.entries(CFG.GAMES).filter(([, g]) => !g.in);

// app: { me(), setMe(name), here → Spieler auf diesem Gerät, keepHere(liste), state() → Spieler und Läufe, savePlayer(name, aussehen), save, sail, player, score, nav, show, toast, camp(), invited(), wish }
export function makeCrew(app) {
  const save = app.save; let draft = null, cur = '', arm = '', busy = false;
  const known = n => Object.keys(app.state().players).find(p => same(p, n)) || app.here.find(p => same(p, n)), isHere = n => app.here.some(p => same(p, n));
  const label = (h, i) => h.name || `Held ${i + 1}`, titleOf = hid => { const i = save.heroes.findIndex(h => (h.hid || 'h1') === hid); return label(save.heroes[i], i); };
  const place = (game, n) => { const R = ranking(app.state(), game), i = R.findIndex(r => r.user === n); return i < 0 ? null : { pl: i + 1, r: R[i] }; };
  const sure = k => { if (arm === k) { arm = ''; return true; } arm = k; return false; };
  const line = n => GAMES.map(([k, g]) => [g.icon, place(k, n)]).filter(x => x[1]).map(([i, p]) => `<span>${i} ${p.pl}.</span>`).join('') || '<span>noch kein Ergebnis</span>';

  /* Bausteine */
  const look = d => `<label class="l">Farbe</label><div class="pick">${COLORS.map(c => `<button data-a="color" data-v="${c}" class="${c === d.color ? 'on' : ''}" style="background:${c}" aria-label="Farbe ${c}"></button>`).join('')}</div>
    <label class="l">Wappen</label><div class="pick">${EMBLEMS.map(c => `<button data-a="emblem" data-v="${c}" class="${c === d.emblem ? 'on' : ''}">${c}</button>`).join('')}</div>`;
  const others = () => { const L = Object.keys(app.state().players).filter(n => !isHere(n)).sort((a, b) => a.localeCompare(b, 'de')); return L.length ? `<h3>Hast du schon mal mitgespielt?</h3><p class="dim sm">Tipp auf deinen Namen, dann geht es mit deinen Ergebnissen weiter.</p><div class="who-list">${L.map(n => `<button class="who" data-a="cjoin" data-v="${esc(n)}">${app.sail(n)}<b>${esc(n)}</b></button>`).join('')}</div>` : ''; };
  const heroRow = (h, i) => { const on = h === save.S, hid = h.hid || 'h1'; return `<div class="li hero ${on ? 'me' : ''}"><button data-a="hplay" data-v="${esc(hid)}"><i>${WEAPONS[h.eq.waffe.w].icon}</i><div><b>${esc(label(h, i))}</b><span class="dim sm">Level ${h.lv} · ${h.max ? `Tiefe ${h.max} geschafft` : 'neu'}</span></div><em>${on ? 'Weiterspielen' : 'Spielen'}</em></button><button class="dots" data-a="hedit" data-v="${esc(hid)}" aria-label="${esc(label(h, i))} umbenennen oder löschen">✎</button></div>`; };
  const heroes = () => {
    const H = save.heroes, ask = ['pin', 'falsch', 'wahl', 'warten'].includes(save.state);
    if (save.state === 'wahl') return '<p class="warn">Es gibt zwei verschiedene Spielstände.</p><div class="stack"><button class="btn" data-a="hcamp">Spielstand auswählen</button></div>';
    if (!H.length) return ask ? '<p class="dim">Deine Helden sind mit einer PIN gesichert.</p><div class="stack"><button class="btn" data-a="hcamp">PIN eingeben und Helden holen</button></div>' : save.mode === 'api' && !save.state ? '<p class="dim">Helden werden geladen …</p>' : `<p class="dim">Noch kein Held.${save.state === 'netz' ? ' Gerade gibt es kein Netz: Hast du auf einem anderen Gerät schon Helden, warte mit dem Anlegen.' : ''}</p><div class="stack"><button class="btn" data-a="hnew">＋ Ersten Helden anlegen</button></div>`;
    return `<div class="list">${H.map(heroRow).join('')}</div>${ask ? '<div class="stack"><button class="btn" data-a="hcamp">PIN eingeben, um Spielstände abzugleichen</button></div>' : ''}${H.length < MAX_HEROES ? '<div class="stack"><button class="btn" data-a="hnew">＋ Neuer Held</button></div>' : `<p class="dim sm" style="margin-top:10px">Mehr als ${MAX_HEROES} Helden gehen nicht. Über ✎ kannst du einen löschen.</p>`}`;
  };

  const pages = {
    crew() {
      const me = app.me(), rest = app.here.filter(n => !same(n, me)), P = Object.keys(app.state().players).filter(n => n !== me && !rest.some(x => same(x, n))).sort((a, b) => a.localeCompare(b, 'de'));
      return `<main class="page"><p class="dim">Du spielst als</p><div class="mecard">${app.sail(me)}<h2>${esc(me)}</h2><button class="chip" data-a="ship">Aussehen</button></div>
      <div class="cgames">${GAMES.map(([k, g]) => { const p = place(k, me); return `<button data-a="cscore" data-v="${k}"><i>${g.icon}</i><b>${p ? app.score(k, p.r.time) : '–'}</b><span>${p ? `Platz ${p.pl}` : g.name}</span></button>`; }).join('')}</div>
      <h3>Deine Helden im Runengrab</h3>${heroes()}
      <h3>Spieler wechseln</h3>${rest.length ? `<div class="list">${rest.map(n => `<div class="li hero"><button data-a="cswitch" data-v="${esc(n)}">${app.sail(n)}<div><b>${esc(n)}</b><span class="dim sm cline">${line(n)}</span></div><em>Wechseln</em></button><button class="dots" data-a="cgone" data-v="${esc(n)}" aria-label="${esc(n)} von diesem Gerät entfernen">${arm === 'gone' + n ? 'Entfernen?' : '✕'}</button></div>`).join('')}</div>` : '<p class="dim">Teilt ihr euch dieses Gerät? Füge die anderen hinzu, dann wechselt ihr mit einem Tipp.</p>'}<div class="stack"><button class="btn" data-a="cadd">＋ Spieler hinzufügen</button></div>
      ${P.length ? `<h3>Alle anderen</h3><p class="dim sm">Ihre Plätze in den Highscores</p><div class="list">${P.map(n => `<div class="li">${app.sail(n)}<div><b>${esc(n)}</b><span class="dim sm cline">${line(n)}</span></div></div>`).join('')}</div>` : ''}</main>${app.nav('crew')}`;
    },
    // Neuer Spieler oder, mit draft.edit, das eigene Aussehen
    hello() {
      const me = app.me(), d = (draft ||= { name: me ? '' : app.wish, color: any(COLORS.slice(0, 11)), emblem: any(EMBLEMS) }), twin = d.known;
      if (d.edit) return `<main class="page"><h2>Dein Aussehen</h2><p class="dim">Farbe und Wappen gelten in allen Spielen.</p><div class="mecard"><span class="sail" style="background:${esc(d.color)}">${esc(d.emblem)}</span><h2>${esc(me)}</h2></div>${look(d)}<div class="stack"><button class="btn main" data-a="saveme">Speichern</button><button class="btn" data-a="go" data-v="crew">Abbrechen</button></div></main>`;
      return `<main class="page"><h2>${me ? 'Spieler hinzufügen' : 'Wer spielt?'}</h2>${me ? '' : '<p class="dim">Vier Spiele, ein Ziel: der Highscore.</p>'}
      ${twin ? `<div class="warn"><p><b>${esc(twin)}</b> spielt schon mit. Bist du das?</p><div class="row" style="margin-top:10px"><button class="btn" data-a="cjoin" data-v="${esc(twin)}">Ja, das bin ich</button><button class="btn" data-a="cother">Nein, anderer Name</button></div></div>` : ''}
      <div id="known">${others()}</div><h3>Neu dabei?</h3><label class="l" for="nm" style="margin-top:8px">Dein Name</label><input class="field" id="nm" maxlength="14" autocomplete="off" value="${esc(d.name)}" placeholder="z. B. Smilla">${look(d)}
      <div class="stack"><button class="btn main" data-a="saveme">Los geht’s</button>${me ? '<button class="btn" data-a="go" data-v="crew">Abbrechen</button>' : ''}</div></main>`;
    },
    heronew() {
      return `<main class="page"><h2>Neuer Held</h2><p class="dim">Er startet mit Level 1 und eigener Ausrüstung. Deine anderen Helden bleiben, wie sie sind.</p><label class="l" for="hn">Name des Helden</label><input class="field" id="hn" maxlength="14" autocomplete="off" placeholder="Held ${save.heroes.length + 1}">
      <h3>Womit kämpft er?</h3><p class="dim sm">Tipp auf eine Waffe, dann geht es los. Im Dungeon findest du alle Arten und kannst wechseln.</p><div class="gweap">${Object.entries(WEAPONS).map(([k, w]) => `<button data-a="hmake" data-v="${k}"><i>${w.icon}</i><div><b>${w.name}</b><span>${w.text}</span><small>${w.sk.map(x => `${x.icon} ${x.name}`).join(' · ')}</small></div></button>`).join('')}</div><div class="stack"><button class="btn" data-a="go" data-v="crew">Abbrechen</button></div></main>`;
    },
    heroedit() {
      const h = save.heroes.find(x => (x.hid || 'h1') === cur); if (!h) return pages.crew(); const n = titleOf(cur), last = save.heroes.length < 2;
      return `<main class="page"><h2>${WEAPONS[h.eq.waffe.w].icon} ${esc(n)}</h2><p class="dim">Level ${h.lv} · ${h.max} Tiefen geschafft · ${h.kills.toLocaleString('de-DE')} besiegt</p><label class="l" for="hn">Name des Helden</label><input class="field" id="hn" maxlength="14" autocomplete="off" value="${esc(h.name || '')}" placeholder="${esc(n)}">
      <div class="stack"><button class="btn main" data-a="hname">Speichern</button><button class="btn" data-a="go" data-v="crew">Abbrechen</button></div>
      <h3>Held löschen</h3><p class="dim sm">${last ? 'Das ist dein einziger Held. Leg zuerst einen neuen an, dann kannst du diesen löschen.' : 'Level, Ausrüstung und Beute sind dann endgültig weg. Highscores bleiben.'}</p><div class="stack"><button class="btn danger" data-a="hdrop" ${last ? 'disabled' : ''}>${arm === 'drop' + cur ? `${esc(n)} wirklich löschen?` : 'Löschen'}</button></div></main>`;
    },
  };

  const keep = ok => { if (!ok) app.toast('Der Speicher dieses Geräts ist voll.'); }, input = () => { const f = $('#nm'); if (f && draft) draft.name = f.value; };
  async function become(n) { if (busy) return; busy = true; try { const first = !app.me(); if (!first) await save.flush(); draft = null; arm = ''; app.setMe(n); if (!isHere(n)) app.keepHere([...app.here, n]); if (!first) app.toast(`Jetzt spielt ${n}.`); app.show(first && app.invited() ? 'koop' : 'home'); } finally { busy = false; } }
  const act = {
    /* Spieler */
    ship() { const p = app.player(app.me()); draft = { edit: true, color: p.color, emblem: p.emblem }; app.show('hello'); },
    color(v) { input(); draft.color = v; app.show('hello'); }, emblem(v) { input(); draft.emblem = v; app.show('hello'); },
    cadd() { draft = null; app.show('hello'); }, cother() { draft.known = ''; draft.name = ''; app.show('hello'); $('#nm').focus(); },
    cjoin: become, cswitch: become,
    cgone(n) { if (!sure('gone' + n)) return app.show('crew'); save.forget(n); app.keepHere(app.here.filter(x => x !== n)); app.show('crew'); app.toast(`${n} ist von diesem Gerät entfernt. Die Ergebnisse bleiben.`); },
    saveme() {
      const l = { color: draft.color, emblem: draft.emblem }; if (draft.edit) { draft = null; app.savePlayer(app.me(), l); return app.show('crew'); }
      const n = $('#nm').value.trim().replace(/\s+/g, ' ').replace(/^[=+\-@']+/, '').slice(0, 14); if (!n) return app.toast('Wie heißt du?');
      const twin = known(n); if (twin) { draft.name = n; draft.known = twin; app.show('hello'); $('.page').scrollTop = 0; return; }
      app.savePlayer(n, l); return become(n);
    },
    /* Helden */
    hcamp() { app.camp(); }, hnew() { arm = ''; app.show('heronew'); }, hedit(v) { cur = v; arm = ''; app.show('heroedit'); },
    hplay(v) { keep(save.use(v)); app.camp(); },
    hmake(v) { if (save.heroes.length >= MAX_HEROES) return app.show('crew'); keep(save.add(newSave(v), $('#hn').value || `Held ${save.heroes.length + 1}`)); app.camp(); },
    hname() { const h = save.heroes.find(x => (x.hid || 'h1') === cur); if (h) { h.name = heroName($('#hn').value) || titleOf(cur); keep(save.put()); } app.show('crew'); },
    hdrop() { if (!sure('drop' + cur)) return app.show('heroedit'); const n = titleOf(cur); save.drop(cur); app.show('crew'); app.toast(`${n} ist gelöscht.`); },
  };
  return {
    pages, act, clear() { draft = null; arm = ''; },
    // Die Liste der Spieler kam erst nach dem Öffnen der Seite an: nur sie auffrischen, damit Eingetipptes stehen bleibt
    refresh() { const k = $('#known'); if (k) k.innerHTML = others(); },
  };
}
