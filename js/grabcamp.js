// Oberfläche von „Runengrab“: Heldenwahl, Lager mit Dungeons, Ausrüstung und Talenten, Ergebnis nach einem Beutezug.
import * as D from './grabdata.js';
import { bagIn, recover } from './grabmode.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v, d = 0) => Number(v).toLocaleString('de-DE', { maximumFractionDigits: d }), pct = v => num(v * 100, v < 0.1 ? 1 : 0) + ' %';
const { SLOTS, RARE, RUNES, STATS, WEAPONS, TALENTS, TREES } = D;

// app: { save, show(view, arg), toast, enter(depth), dress(), isTouch(), view(), koop() → Lobby aus kooplobby.js }
export function makeCamp(app) {
  const save = app.save; let tab = 'tiefe', depth = 0, open = null, arm = '';
  const S = () => save.S, bagSort = b => [...b].sort((x, y) => y.r - x.r || y.l - x.l), find = id => S().bag.find(i => i.id === id) || Object.values(S().eq).find(i => i?.id === id);
  const put = () => { if (!save.put()) app.toast('Der Speicher dieses Geräts ist voll.'); }, redraw = () => app.show('camp');

  /* Kennzahlen, auch für den Vergleich */
  const rate = s => { const P = D.calc(s), W = P.W; return { Schaden: P.dmg * W.dmg / W.cd * (1 + P.as) * (1 + P.crit * (P.critD - 1)), Leben: P.hp, Schutz: 1 - (1 - D.armor(P.ar, s.lv)) * (1 - P.guard) * (1 + P.frail), Krit: P.crit, Abkling: 1 - P.cdr }; };
  const show = (k, v) => (k === 'Schaden' || k === 'Leben' ? num(v) : pct(v)), LABEL = { Schaden: 'Schaden je s', Leben: 'Leben', Schutz: 'Schutz', Krit: 'Krit-Chance', Abkling: 'kürzere Abklingzeit' };
  const stats = () => `<div class="gstats">${Object.entries(rate(S())).map(([k, v]) => `<div><b>${show(k, v)}</b>${LABEL[k]}</div>`).join('')}</div>`;
  const delta = it => { const s = S(), a = rate(s), b = rate({ ...s, eq: { ...s.eq, [it.s]: it } }); return Object.keys(a).map(k => { const d = b[k] - a[k]; if (Math.abs(d) < (k === 'Schaden' || k === 'Leben' ? 0.5 : 0.0005)) return ''; return `<span class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '+' : '−'}${show(k, Math.abs(d))} ${LABEL[k]}</span>`; }).join(''); };
  const better = it => { const s = S(); if (it.s === 'waffe' && it.w !== s.eq.waffe.w) return false; const a = rate(s), b = rate({ ...s, eq: { ...s.eq, [it.s]: it } }), f = r => Math.log(r.Schaden) + Math.log(r.Leben / (1 - r.Schutz)); return f(b) > f(a) + 0.002; };
  const tile = (it, on) => `<button class="gi" style="--c:${RARE[it.r].c}" data-a="gitem" data-v="${esc(it.id)}" aria-label="${esc(it.n)}, ${RARE[it.r].name}"><i>${D.itemIcon(it)}</i><b>${it.l}${it.up ? `<u>+${it.up}</u>` : ''}</b>${it.neu && !on ? '<s></s>' : ''}${!on && better(it) ? '<em>▲</em>' : ''}${it.fav ? '<q>★</q>' : ''}</button>`;
  const runes = it => it.ab.map(([k, v]) => `<p class="gr"><i>${RUNES[k].i}</i><span><b>${RUNES[k].n}</b>${RUNES[k].t(v)}</span></p>`).join('');
  // Runenübersicht: Beschreibung mit der ganzen Spanne, dazu ob die Rune angelegt ist oder im Beutel liegt
  const span = r => { if (r.leg === 2) return r.t(1); const re = /\d+(,\d+)?/g, hi = r.t(r.hi).match(re); return r.t(r.lo).replace(re, a => { const b = hi.shift(); return a === b ? a : `${a} bis ${b}`; }); };
  const runeRow = (k, on, bag) => { const r = RUNES[k], v = on[k], its = bag.filter(i => i.ab.some(a => a[0] === k)); return `<div class="gr ${v || its.length ? '' : 'miss'}"><i>${r.i}</i><span><b>${r.n}</b>${span(r)}${v ? `<small class="up">✓ Angelegt${r.leg === 2 ? '' : `: ${r.t(v)}`}</small>` : ''}${its.length ? `<small>Im Beutel:</small>` : ''}</span></div>${its.length ? `<div class="gbag grin">${bagSort(its).map(i => tile(i)).join('')}</div>` : ''}`; };
  const facts = it => { const m = D.mainOf(it); return `<p class="gm">${[m.dmg && `${num(m.dmg)} Grundschaden`, m.hp && `${num(m.hp)} Leben`, m.ar && `${num(m.ar)} Rüstung`].filter(Boolean).join(' · ')}</p><p>${Object.keys(it.st).map(k => `+${D.statOf(it, k)} ${STATS[k].name}`).join(' · ')}</p>${runes(it)}`; };

  /* Einzelner Gegenstand */
  function sheet(it) {
    const s = S(), on = s.eq[it.s]?.id === it.id, old = s.eq[it.s], sc = D.scrap(it), up = D.upCost(it), full = it.up >= D.MAX_UP, own = it.ab.findIndex(a => RUNES[a[0]].leg !== 2);
    return `<div class="gsheet" data-a="gclose"><div class="gcard" data-a="gnop" style="--c:${RARE[it.r].c}"><div class="ghead"><i>${D.itemIcon(it)}</i><div><h3>${esc(it.n)}${it.up ? ` +${it.up}` : ''}</h3><p>${RARE[it.r].name} · ${it.w ? WEAPONS[it.w].name : SLOTS[it.s].name} · Stufe ${it.l}</p></div><button data-a="gclose" aria-label="Schließen">✕</button></div>
    ${it.w ? `<p class="dim sm">${WEAPONS[it.w].text}</p>` : ''}${facts(it)}${on ? '' : `<div class="gdelta">${delta(it) || '<span>Kein Unterschied bei den Werten</span>'}</div>${old ? `<details><summary>Angelegt: ${esc(old.n)}</summary>${facts(old)}</details>` : ''}`}
    <div class="stack">${on ? '' : `<button class="btn main" data-a="gwear" data-v="${esc(it.id)}">Anlegen</button>`}<div class="row"><button class="btn" data-a="gup" data-v="${esc(it.id)}" ${full || s.iron < up ? 'disabled' : ''}>Verstärken<small>${full ? 'höchste Stufe' : `+5 % für ${num(up)} Eisen`}</small></button>${it.ab.length && own >= 0 ? `<button class="btn" data-a="groll" data-v="${esc(it.id)}" ${s.dust < D.REROLL ? 'disabled' : ''}>${arm === 'roll' + it.id ? 'Wirklich?' : 'Rune neu würfeln'}<small>${D.REROLL} Runenstaub</small></button>` : ''}</div>
    ${on ? '' : `<div class="row"><button class="btn" data-a="gfav" data-v="${esc(it.id)}">${it.fav ? '★ Geschützt' : '☆ Schützen'}</button><button class="btn" data-a="gscrap" data-v="${esc(it.id)}" ${it.fav ? 'disabled' : ''}>${arm === 'scrap' + it.id ? 'Wirklich zerlegen?' : 'Zerlegen'}<small>${sc.iron} Eisen${sc.dust ? `, ${sc.dust} Runenstaub` : ''}</small></button></div>`}</div></div></div>`;
  }

  const locked = d => (S().max < D.TWIN_FROM ? `Öffnet sich, wenn du Tiefe ${D.TWIN_FROM} geschafft hast.` : '');
  const TAB = {
    tiefe() {
      const s = S(), top = s.max + 1, K = app.koop(), mate = K.mate; if (K.guest) return `<div class="gsel"><i>🤝</i><div><h3>Zu zweit mit ${esc(mate.player.name)}</h3><p>${esc(mate.player.name)} wählt den Dungeon und startet. Rüste dich solange aus.</p></div></div><button class="btn" data-a="kend">Verbindung trennen</button>`; if (!depth || !D.isOpen(s, depth)) depth = top; const twin = depth < 0, shut = locked(), TT = D.themeOf(-1); const list = Array.from({ length: top }, (_, i) => top - i), t = D.themeOf(depth), base = D.depthLevel(depth), gap = base + 1 - s.lv, how = gap > 3 ? ['tödlich', '#ff5a46'] : gap > 0 ? ['schwer', '#ff9d5a'] : gap > -4 ? ['machbar', '#ffd447'] : ['leicht, wenig Erfahrung', '#8fe08a'];
      return `<div class="gsel"><i>${t.icon}</i><div><h3>${D.depthName(depth)}</h3><p>${D.label(depth)} · Gegner Level ${base} bis ${base + 3} · <b style="color:${how[1]}">${how[0]}</b></p><p class="dim sm">Endboss: ${D.FOES[t.boss].title || D.FOES[t.boss].name}</p></div></div>${twin ? '<p class="sm">Nur zu zweit: Runentore, Farbschilde und ein Seelenband verlangen Absprache. Aufhelfen geht nur dreimal.</p>' : ''}<button class="btn main" data-a="ggo" ${K.waiting ? 'disabled' : ''}>${mate ? 'Zu zweit aufbrechen' : twin ? 'Mitspieler einladen' : 'Aufbrechen'}${mate ? `<small>mit ${esc(mate.player.name)}, Level ${mate.S.lv}</small>` : (twin ? -depth > s.twin : depth === top) ? '<small>noch nicht bezwungen</small>' : ''}</button><button class="btn" data-a="${mate ? 'kend' : 'koop'}">${mate ? 'Verbindung trennen' : '🤝 Zu zweit spielen'}</button><h4>${TT.name}, nur zu zweit</h4>${shut ? `<p class="dim sm">🔒 ${shut}</p>` : `<div class="gdepth twin">${Array.from({ length: s.twin + 1 }, (_, i) => -(s.twin + 1 - i)).map(d => `<button data-a="gdepth" data-v="${d}" class="${d === depth ? 'on' : ''}"><i>${TT.icon}</i><b>${-d}</b><span>${-d <= s.twin ? '✓' : 'neu'}</span></button>`).join('')}</div>`}<h4>Dungeon wählen</h4><div class="gdepth">${list.map(d => `<button data-a="gdepth" data-v="${d}" class="${d === depth ? 'on' : ''}"><i>${D.themeOf(d).icon}</i><b>${d}</b><span>${d <= s.max ? '✓' : 'neu'}</span></button>`).join('')}</div><p class="dim sm">Zu schwer? Ältere Dungeons bringen Erfahrung und Beute. Je höher das Level der Gegner, desto mehr.</p>`;
    },
    zeug() {
      const s = S(), P = D.calc(s), low = s.bag.filter(i => i.r < 2 && !i.fav), bag = bagSort(s.bag);
      return `<div class="geq">${Object.keys(SLOTS).map(k => (s.eq[k] ? tile(s.eq[k], 1) : `<div class="gi no"><i>${SLOTS[k].icon}</i><b>${SLOTS[k].name}</b></div>`)).join('')}</div>${stats()}${Object.keys(P.ab).length ? `<details class="grs"><summary>${Object.keys(P.ab).length} aktive Runen</summary>${runes({ ab: Object.entries(P.ab) })}</details>` : ''}
      <h4>Beutel ${s.bag.length} / ${D.BAG}</h4>${bag.length ? `<div class="gbag">${bag.map(i => tile(i)).join('')}</div>` : '<p class="dim">Noch leer. In den Dungeons liegt genug.</p>'}${low.length ? `<button class="btn" data-a="gjunk">${arm === 'junk' ? 'Wirklich zerlegen?' : 'Gewöhnliches und Magisches zerlegen'}<small>${low.length} Teile, ${num(low.reduce((n, i) => n + D.scrap(i).iron, 0))} Eisen</small></button>` : ''}`;
    },
    runen() {
      const s = S(), on = D.calc(s).ab, all = Object.keys(RUNES), has = all.filter(k => on[k] || s.bag.some(i => i.ab.some(a => a[0] === k))).length, part = (head, text, keys) => `<h4>${head}</h4><p class="dim sm">${text}</p><div>${keys.map(k => runeRow(k, on, s.bag)).join('')}</div>`;
      return `<p><b>${has} von ${all.length} Runen</b> hast du gerade angelegt oder im Beutel.</p>${part('Runen', 'Ab Seltenheit Selten auf jedem Teil, manchmal schon auf Magischem. Je seltener das Teil, desto stärker meist die Rune.', all.filter(k => !RUNES[k].leg))}${part('Nur auf Legendärem', 'Auf Rüstung und Schmuck, nie auf Waffen.', all.filter(k => RUNES[k].leg === 1))}${part('Waffenrunen', 'Jede legendäre Waffe trägt die Rune ihrer Art.', all.filter(k => RUNES[k].leg === 2))}`;
    },
    talent() {
      const s = S(), free = D.freePoints(s), sp = D.spent(s);
      return `<p>${free ? `<b style="color:var(--gold)">${free} ${free === 1 ? 'Punkt' : 'Punkte'} zu verteilen</b>` : 'Mit jedem Level bekommst du einen Punkt.'}</p>${Object.entries(TREES).map(([t, n]) => `<h4>${n} <span class="dim">${D.spent(s, t)}</span></h4><div class="gtal">${Object.entries(TALENTS).filter(([, x]) => x.tree === t).map(([k, x]) => { const r = s.tp[k] || 0, ok = D.canLearn(s, k); return `<button data-a="gtal" data-v="${k}" class="${r ? 'has' : ''} ${ok ? 'ok' : ''}" ${ok ? '' : 'disabled'}><b>${x.n}</b><em>${r}/${x.max}</em><span>${x.t(r || 1)}${r && r < x.max ? ` → ${x.t(r + 1)}` : ''}</span>${x.need && D.spent(s, t) < x.need ? `<small>ab ${x.need} Punkten in ${n}</small>` : ''}</button>`; }).join('')}</div>`).join('')}${sp ? `<button class="btn" data-a="greset">${arm === 'reset' ? 'Wirklich zurücksetzen?' : 'Talente zurücksetzen'}<small>kostenlos</small></button>` : ''}`;
    },
  };
  const pinForm = (head, text, go) => `<main class="page"><h2>${head}</h2><p>${text}</p><label class="l" for="gpin">PIN, vier Ziffern</label><input class="field" id="gpin" inputmode="numeric" autocomplete="off" maxlength="4" pattern="[0-9]*"><div class="stack"><button class="btn main" data-a="gpin">${go}</button><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
  const wait = t => `<main class="page"><h2>${t}</h2><div class="stack"><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;

  const count = alts => (alts.length ? ` · dazu ${alts.length} ${alts.length === 1 ? 'weiterer Held' : 'weitere Helden'}` : '');
  const pages = {
    camp() {
      const s = S(), st = save.state;
      if (st === 'wahl' && save.other) { const row = (x, n, v) => `<button class="btn" data-a="gchoose" data-v="${v}">${n}<small>Level ${x.lv} · ${x.max} Tiefen geschafft · ${num(x.kills)} besiegt${v === 'mine' ? count(save.alts) : count(save.other.alts)}</small></button>`; return `<main class="page"><h2>Zwei Spielstände</h2><p>Du hast auf einem anderen Gerät weitergespielt, und hier gibt es Fortschritt, der noch nicht übertragen war. Welcher Stand soll gelten? Der andere wird überschrieben.</p><div class="stack">${s ? row(s, 'Dieses Gerät', 'mine') : ''}${row(save.other.S, 'Anderes Gerät', 'theirs')}</div></main>`; }
      if (!s) {
        if (save.mode === 'api' && !st) return wait('Lager wird aufgebaut …'); if (st === 'pin' || st === 'falsch') return pinForm(st === 'falsch' ? 'Das war die falsche PIN' : 'Willkommen zurück', 'Zu deinem Namen gibt es schon einen Helden. Mit deiner PIN spielst du ihn hier weiter.', 'Weiterspielen'); if (st === 'warten') return wait('Zu viele falsche PINs. Bitte in zehn Minuten noch mal.');
        return `<main class="page"><h2>Womit kämpfst du?</h2><p class="dim">Im Dungeon findest du alle Waffenarten, du kannst jederzeit wechseln.</p><div class="gweap">${Object.entries(WEAPONS).map(([k, w]) => `<button data-a="gnew" data-v="${k}"><i>${w.icon}</i><div><b>${w.name}</b><span>${w.text}</span><small>${w.sk.map(x => `${x.icon} ${x.name}`).join(' · ')}</small></div></button>`).join('')}</div><div class="stack"><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
      }
      const free = D.freePoints(s), neu = s.bag.filter(i => i.neu).length, note = { neu: ['Sichere deinen Helden mit einer PIN', 1], pin: ['Gib deine PIN ein, um Spielstände abzugleichen', 1], falsch: ['PIN stimmt nicht. Noch mal eingeben', 1], warten: ['Zu viele falsche PINs, Abgleich pausiert'], netz: ['Kein Netz: Fortschritt liegt auf diesem Gerät und wird später übertragen'], alt: ['Spielstand liegt nur auf diesem Gerät, das Google-Skript muss noch aktualisiert werden'] }[st], it = open && find(open);
      return `<div class="gcamp"><header><div><button class="hname" data-a="go" data-v="crew" aria-label="Held wechseln">${esc(s.name || 'Held 1')} ▾</button><h2>Level ${s.lv}</h2><div class="gxp"><u style="width:${s.lv >= D.MAX_LEVEL ? 100 : s.xp / D.xpNeed(s.lv) * 100}%"></u></div><p class="sm">${s.lv >= D.MAX_LEVEL ? 'Höchstes Level' : `${num(s.xp)} / ${num(D.xpNeed(s.lv))} Erfahrung`}</p></div><p class="gcoin"><span title="Eisen">🔩 ${num(s.iron)}</span><span title="Runenstaub">✨ ${num(s.dust)}</span></p><button data-a="go" data-v="home" aria-label="Lager verlassen">✕</button></header>
      <div class="gpanel page">${note ? (note[1] ? `<button class="warn" data-a="gaskpin">${note[0]}</button>` : `<p class="warn sm">${note[0]}</p>`) : ''}<div class="gtabs">${[['tiefe', 'Dungeons', 0], ['zeug', 'Ausrüstung', neu], ['talent', 'Talente', free], ['runen', 'Runen', 0]].map(([k, n, c]) => `<button data-a="gtab" data-v="${k}" class="${tab === k ? 'on' : ''}">${n}${c ? `<em>${c}</em>` : ''}</button>`).join('')}</div>${TAB[tab]()}</div>${it ? sheet(it) : ''}</div>`;
    },
    grabpin() { return pinForm(save.state === 'neu' ? 'Wähle eine PIN' : 'Deine PIN', save.state === 'neu' ? 'Damit nur du deinen Helden auf anderen Geräten weiterspielen kannst. Nimm keine PIN, die du woanders benutzt.' : 'Die PIN, die du für deinen Helden festgelegt hast.', 'Speichern'); },
    grabend(r) {
      const st = r.st, s = S(), up = s.lv - r.was.lv, won = st.won, dead = st.done === 'tot', t = Math.round(st.t), items = bagSort(r.kept), next = won && D.nextOf(r.depth);
      return `<main class="page"><p style="color:var(--gold);font-weight:700">${D.depthName(r.depth)} · ${D.label(r.depth)}</p><p class="big" style="font-size:clamp(40px,13vw,68px)">${won ? 'Bezwungen!' : dead ? 'Gefallen' : st.done === 'flucht' ? 'Geflohen' : 'Heimgekehrt'}</p>${dead ? `<p class="dim">Zuletzt getroffen von: ${esc(st.by)}</p>` : ''}${won === 'neu' ? `<p>${D.label(next)} ist jetzt offen: <b>${D.depthName(next)}</b></p>` : ''}
      <div class="stats"><div><b>${num(st.kills)}</b>besiegt</div><div><b>+${num(st.xp)}</b>Erfahrung</div><div><b>${s.lv}${up > 0 ? ` <span style="color:var(--gold)">+${up}</span>` : ''}</b>Level</div><div><b>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</b>Minuten</div></div>
      <h3>Beute</h3><p class="dim sm">🔩 ${num(st.iron)} Eisen${st.dust ? ` · ✨ ${num(st.dust)} Runenstaub` : ''}${r.lost ? ` · ${r.lost} ${r.lost === 1 ? 'Teil' : 'Teile'} verloren` : ''}${r.extra ? ` · Beutel voll: ${r.extra} zerlegt` : ''}</p>${items.length ? `<div class="gbag">${items.filter(i => find(i.id)).map(i => tile(find(i.id))).join('')}</div>` : '<p class="dim">Diesmal nichts.</p>'}
      <div class="stack"><button class="btn main" data-a="gcamp">Ins Lager<small>${D.freePoints(s) ? `${D.freePoints(s)} Talentpunkte frei` : 'Beute ansehen und anlegen'}</small></button>${app.koop().guest ? `<p class="dim">${esc(app.koop().mate.player.name)} startet die nächste Runde.</p>` : `<button class="btn" data-a="gagain">${r.depth < 0 && !app.koop().mate ? 'Mitspieler einladen' : won && D.isOpen(s, next) ? `Weiter zu ${D.label(next)}` : 'Gleich noch mal'}</button>`}</div></main>`;
    },
    grabhow() {
      const T = app.isTouch();
      return `<main class="page"><h2>Hinab, erbeuten, stärker werden</h2><p>Jeder Dungeon wird neu ausgewürfelt. Am Ende wartet immer ein Endboss, erst wenn er fällt, geht es eine Tiefe weiter.</p>
      <h3>Steuerung</h3><p>${T ? 'Links ziehen: laufen. Rechts den großen Knopf halten: angreifen, das Ziel findet sich selbst. Zieh den Knopf, um genau zu zielen. Daneben liegen Ausweichen, zwei Fähigkeiten und der Trank.' : 'WASD laufen, Maus zielt, linke Maustaste halten greift an. Leertaste weicht aus, Q und E sind die Fähigkeiten, R trinkt einen Trank.'}</p>
      <h3>Überleben</h3><p>Rote Flächen zeigen, wo gleich ein Angriff einschlägt. Lauf hinaus oder weich aus, dabei bist du kurz unverwundbar. Schildwächter triffst du am besten von der Seite, nach ihrem Hieb oder mit einer Fähigkeit.</p>
      <h3>Schwer? Soll so sein</h3><p>Reicht deine Stärke nicht, spiel ältere Dungeons noch mal. Erfahrung hängt vom Level der Gegner ab, starke bringen am meisten, viel schwächere fast nichts.</p>
      <h3>Beute</h3><p>Fünf Seltenheiten von Gewöhnlich bis Legendär. Ab Selten trägt jedes Teil Runen mit eigenen Fähigkeiten, etwa Kettenblitze, Raben oder einen Geisterwolf. Fällst du oder fliehst mitten im Kampf, geht die Hälfte der Beute verloren, Legendäres und Erfahrung bleiben immer.</p>
      <h3>Zwillingsgräber</h3><p>Ab Tiefe ${D.TWIN_FROM} gibt es Dungeons nur für zwei. Einer ist Blau, der andere Gold. Leuchtende Gegner verletzt nur der Held in ihrer Farbe. Runentore öffnen sich, wenn beide auf ihrer Rune stehen bleiben. Elitegegner am Seelenband müsst ihr fast gleichzeitig besiegen. Aufhelfen geht nur dreimal je Dungeon.</p>
      <h3>Schmiede</h3><p>Zerlegte Teile werden zu Eisen, damit verstärkst du Ausrüstung. Episches und Legendäres gibt Runenstaub, damit würfelst du Runen neu.</p>
      <div class="stack"><button class="btn main" data-a="gcamp">Ins Lager</button><button class="btn" data-a="go" data-v="home">Zurück</button></div></main>`;
    },
  };
  // Zweimal tippen bei allem, was sich nicht zurücknehmen lässt
  const sure = k => { if (arm === k) { arm = ''; return true; } arm = k; redraw(); return false; }, drop = it => { const s = S(), p = D.scrap(it); s.bag.splice(s.bag.indexOf(it), 1); s.iron += p.iron; s.dust += p.dust; };
  // Beute eines abgebrochenen Beutezugs sichern, bevor ein neuer sie überschreibt
  const rescue = () => { const n = recover(S()); if (n) { put(); app.toast(`Letzter Beutezug abgebrochen: ${n} ${n === 1 ? 'Teil' : 'Teile'} gerettet.`); } };
  const go = d => (d < 0 && !app.koop().mate ? app.show('koop') : app.enter(d)); // Zwillingsgräber gibt es nur zu zweit
  const act = {
    gcamp() { open = null; arm = ''; rescue(); redraw(); },
    gtab(v) { if (tab === 'zeug' && v !== 'zeug') for (const i of S().bag) delete i.neu; tab = v; arm = ''; redraw(); document.querySelector('.gpanel').scrollTop = 0; }, gdepth(v) { depth = +v; redraw(); }, ggo() { go(depth); }, gnew(v) { save.S = D.newSave(v); depth = 1; tab = 'tiefe'; put(); redraw(); },
    gagain() { const r = app.scene(), n = D.nextOf(r.depth); go(r.st.won && D.isOpen(S(), n) ? n : r.depth); }, gitem(v) { open = v; arm = ''; const it = find(v); if (it) delete it.neu; if (app.view() === 'grabend') tab = 'zeug'; redraw(); }, gclose() { open = null; arm = ''; redraw(); }, gnop() { /* Klick auf die Karte schließt sie nicht */ },
    gwear(v) { const s = S(), i = s.bag.findIndex(x => x.id === v); if (i < 0) return; const it = s.bag[i], old = s.eq[it.s]; delete it.neu; if (old) s.bag[i] = old; else s.bag.splice(i, 1); s.eq[it.s] = it; open = null; put(); app.dress(); redraw(); },
    gup(v) { const s = S(), it = find(v), c = it && D.upCost(it); if (!it || it.up >= D.MAX_UP || s.iron < c) return; s.iron -= c; it.up++; put(); app.dress(); redraw(); }, gfav(v) { const it = find(v); if (it.fav) delete it.fav; else it.fav = 1; put(); redraw(); },
    groll(v) { const s = S(), it = find(v); if (!it || s.dust < D.REROLL || !sure('roll' + v)) return; const list = it.ab.map((a, i) => i).filter(i => RUNES[it.ab[i][0]].leg !== 2), i = list[Math.floor(Math.random() * list.length)]; s.dust -= D.REROLL; it.ab[i] = D.runesFor(it.r, it.ab.map(a => a[0])); put(); app.toast(`${RUNES[it.ab[i][0]].i} ${RUNES[it.ab[i][0]].n}`); app.dress(); redraw(); },
    gscrap(v) { const it = S().bag.find(x => x.id === v); if (!it || it.fav || (it.r > 1 && !sure('scrap' + v))) return; drop(it); open = null; put(); redraw(); }, gjunk() { if (!sure('junk')) return; for (const i of S().bag.filter(i => i.r < 2 && !i.fav)) drop(i); put(); redraw(); },
    gtal(v) { const s = S(); if (!D.canLearn(s, v)) return; s.tp[v] = (s.tp[v] || 0) + 1; put(); app.dress(); redraw(); }, greset() { if (!sure('reset')) return; S().tp = {}; put(); app.dress(); redraw(); },
    gaskpin() { app.show('grabpin'); }, async gpin() { const v = document.querySelector('#gpin').value.replace(/\D/g, ''); if (v.length !== 4) return app.toast('Bitte genau vier Ziffern.'); const p = save.pin(v); redraw(); await p; if (save.state === 'falsch') app.toast('Diese PIN passt nicht zu deinem Helden.'); redraw(); },
    gchoose(v) { save.choose(v === 'theirs'); app.dress(); redraw(); }, gflee() { app.scene().flee?.(); },
  };
  return { pages, act, rescue, reset() { tab = 'tiefe'; depth = 0; open = null; arm = ''; } }; // reset: ein anderer Held betritt das Lager
}
export { bagIn };
