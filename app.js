'use strict';
/* Ma Santé — données gardées sur le téléphone (localStorage). */
const CLE = 'sante-v1';
const VERSION = '6.2';
const nomAppli = p => /withings/.test(p) ? 'Withings' : /clue/.test(p) ? 'Clue' : /shealth|samsung/.test(p) ? 'Samsung Health' : /google|fit/.test(p) ? 'Google' : p === 'android' ? 'le téléphone' : p.split('.').pop();
const FATIGUE = [['😄', 'En forme'], ['🙂', 'Bien'], ['😐', 'Moyen'], ['😩', 'Fatiguée'], ['😴', 'Épuisée']];
if (localStorage.getItem(CLE) && !JSON.parse(localStorage.getItem(CLE)).hc) { const v = JSON.parse(localStorage.getItem(CLE)); v.hc = v.montre; localStorage.setItem(CLE, JSON.stringify(v)); }
const D = Object.assign({ entrees: [], poids: [], montre: null, fatigue: {}, ecran: { jours: {} }, sport: [] }, JSON.parse(localStorage.getItem(CLE) || '{}'));
// Vos saisies (repas, médicaments, poids, fatigue, sport, règles) sont gardées à part des données de la montre,
// qui sont trop volumineuses : un trop-plein ne doit jamais empêcher d'enregistrer vos saisies.
const MONTRE = ['montre', 'hc', 'withings'];
try { const m = JSON.parse(localStorage.getItem('sante-montre') || '{}'); MONTRE.forEach(k => { if (m[k]) D[k] = m[k]; }); } catch (e) {}
const sauver = () => {
  const perso = {}; Object.keys(D).forEach(k => { if (!MONTRE.includes(k)) perso[k] = D[k]; });
  try { localStorage.setItem(CLE, JSON.stringify(perso)); } catch (e) { toast('⚠️ Enregistrement impossible'); }
  try { localStorage.setItem('sante-montre', JSON.stringify({ hc: D.hc, withings: D.withings })); } catch (e) { try { localStorage.removeItem('sante-montre'); } catch (_) {} }
};
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = n => String(n).padStart(2, '0');
const cle = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const aJour = (k, n) => { const d = new Date(k + 'T12:00'); d.setDate(d.getDate() + n); return cle(d); };
const auj = () => cle(new Date());
const heure = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const min = h => { const [a, b] = h.split(':'); return +a * 60 + +b; };
const joli = s => s.charAt(0).toUpperCase() + s.slice(1);

const CATS = [
  { id: 'matin', nom: 'Petit-déjeuner', e: '☀️', c: '#FFB830', c2: '#FF8A3D', fond: '#FFF5E0', base: [] },
  { id: 'midi', nom: 'Déjeuner', e: '🥗', c: '#2ECC8F', c2: '#14A87A', fond: '#E6FAF2', base: [] },
  { id: 'soir', nom: 'Dîner', e: '🌙', c: '#7B5CFF', c2: '#5A3FE0', fond: '#EFEBFF', base: [] },
  { id: 'boire', nom: 'Boissons', e: '💧', c: '#3BA7FF', c2: '#1F7FD0', fond: '#E8F4FF', base: [] },
  { id: 'medoc', nom: 'Médicaments', e: '💊', c: '#FF4F8B', c2: '#E0306C', fond: '#FFE9F1', base: ['Coginko'] },
];
const cat = id => CATS.find(c => c.id === id);

let onglet = 'jour', jour = auj();

function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('vu'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('vu'), 1600); }
const ecg = `<svg class="ecg" viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 22 H120 L132 22 L140 6 L150 36 L160 14 L168 22 H260 L270 22 L278 10 L286 32 L294 22 H400" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>`;

/* ---------- Suggestions : fréquence + habitude d'heure ---------- */
function suggestions(catId) {
  const maintenant = min(heure()), stats = {};
  const dejaPris = new Set(D.entrees.filter(e => e.jour === jour && e.cat === catId).map(e => e.nom.toLowerCase()));
  const hier = new Set(D.entrees.filter(e => e.jour === aJour(jour, -1) && e.cat === catId).map(e => e.nom.toLowerCase()));
  for (const e of D.entrees) {
    if (e.cat !== catId) continue;
    const k = e.nom.toLowerCase();
    const s = stats[k] || (stats[k] = { nom: e.nom, n: 0, proche: 0 });
    s.n++;
    if (Math.abs(min(e.h) - maintenant) <= 90) s.proche++;   // ex. « café » le matin
  }
  cat(catId).base.forEach(b => { const k = b.toLowerCase(); if (!stats[k]) stats[k] = { nom: b, n: 0, proche: 0 }; });
  return Object.entries(stats)
    .filter(([k]) => !dejaPris.has(k))
    .map(([k, s]) => ({ ...s, score: s.n + s.proche * 2 + (hier.has(k) ? 3 : 0) }))
    .sort((a, b) => b.score - a.score || a.nom.localeCompare(b.nom))
    .slice(0, 12);
}

function ajouter(catId, nom) {
  nom = joli(nom.trim()); if (!nom) return;
  D.entrees.push({ id: Date.now() + Math.random(), jour, cat: catId, nom, h: jour === auj() ? heure() : '12:00' });
  sauver(); dessiner(); toast(`${cat(catId).e} ${nom} ajouté`);
}
function retirer(id) { D.entrees = D.entrees.filter(e => e.id !== id); sauver(); dessiner(); }

/* ---------- Écran Ma journée ---------- */
function anneau(c, n, obj) {
  const r = 22, L = 2 * Math.PI * r, p = Math.min(1, n / obj);
  return `<div class="anneau"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="${r}" fill="none" stroke="${c.fond}" stroke-width="6"/>
    <circle cx="26" cy="26" r="${r}" fill="none" stroke="${c.c}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${L * p} ${L}" transform="rotate(-90 26 26)"/>
    <text x="26" y="32" text-anchor="middle" font-size="17">${c.e}</text></svg>${{ matin: 'Matin', midi: 'Midi', soir: 'Soir', boire: 'Boissons', medoc: 'Médocs' }[c.id]}</div>`;
}
function ecranJour() {
  const d = new Date(jour + 'T12:00');
  const titreJour = jour === auj() ? "Aujourd'hui" : jour === aJour(auj(), -1) ? 'Hier' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const du = D.entrees.filter(e => e.jour === jour);
  const h = new Date().getHours();
  const salut = h < 12 ? 'Bonjour Anne ☀️' : h < 18 ? 'Bon après-midi Anne 🌿' : 'Bonsoir Anne 🌙';
  let html = `<header class="tete"><div class="sous">${salut}</div><h1>Ma journée santé</h1>
    <div class="jours"><button data-j="-1">‹</button><button class="date" id="calOuvrir">📅 ${titreJour}</button><button data-j="1" ${jour === auj() ? 'style="visibility:hidden"' : ''}>›</button></div>${ecg}</header>
    ${carteDictee()}`;
  const fat = D.fatigue[jour];
  html += `<section class="carte fatigue"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#FFB830,#FF4F8B,#7B5CFF)">🔋</div><h2>Ma fatigue</h2>
    <span class="nb" style="background:#FFF0F5;color:#E0306C">${fat ? FATIGUE[fat - 1][1] : 'à noter'}</span></div>
    <div class="jauge"><div class="piste"><div class="curseur" style="left:${fat ? (fat - 1) * 25 : -100}%"></div></div>
    <div class="niveaux">${FATIGUE.map((f, i) => `<button data-fat="${i + 1}" class="${fat === i + 1 ? 'choisi' : ''}"><span>${f[0]}</span>${f[1]}</button>`).join('')}</div></div></section>`;
  const ch = coucher(jour), ec = D.ecran.jours[jour];
  html += carteMesures(jour) + carteNuit(jour);
  const tous = [...new Set(D.entrees.map(e => e.nom))];
  for (const c of CATS) {
    const pris = du.filter(e => e.cat === c.id);
    const sg = suggestions(c.id);
    html += `<section class="carte" style="--c:${c.c}">
      <div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,${c.c},${c.c2})">${c.e}</div><h2>${c.nom}</h2>
        <span class="nb" style="background:${c.fond};color:${c.c2}">${pris.length || '—'}</span></div>
      ${pris.length ? `<div class="pris">${pris.map(e => `<span class="p" style="background:linear-gradient(135deg,${c.c},${c.c2})">${esc(e.nom)} <small>${e.h}</small><button data-suppr="${e.id}" aria-label="Retirer">✕</button></span>`).join('')}</div>`
        : `<div class="vide">Rien de noté pour l'instant.</div>`}
      ${sg.length ? `<div class="titre-sugg">En un clic</div><div class="sugg">${sg.map((s, i) => `<button data-add="${c.id}" data-nom="${esc(s.nom)}" class="${i < 2 && s.n ? 'top' : ''}" style="border-color:${c.c};${i < 2 && s.n ? `background:${c.c}` : `color:${c.c2}`}">${i < 2 && s.n ? '★ ' : '+ '}${esc(s.nom)}${s.n ? `<span class="x">${s.n}×</span>` : ''}</button>`).join('')}</div>` : ''}
      <form class="ajout" data-cat="${c.id}"><input list="noms" placeholder="${c.id === 'medoc' ? 'Nom du médicament…' : 'Autre chose…'}" autocomplete="off"><button style="background:${c.c}">+</button></form>
    </section>`;
  }
  html += `<datalist id="noms">${tous.map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
  return html;
}

/* ---------- Écran Poids ---------- */
function ecranPoids() {
  const pj = {}; ((D.montre && D.montre.poids) || []).forEach(p => { pj[cle(new Date(p.t))] = { jour: cle(new Date(p.t)), kg: p.kg, montre: true }; });
  D.poids.forEach(p => pj[p.jour] = p);
  const P = Object.values(pj).sort((a, b) => a.jour.localeCompare(b.jour));
  const der = P[P.length - 1];
  const ref = P.filter(p => p.jour <= aJour(auj(), -7)).pop();
  let tend = '';
  if (der && ref) { const e = +(der.kg - ref.kg).toFixed(1); tend = `<span class="tend ${e > 0 ? 'haut' : ''}">${e > 0 ? '▲ +' : e < 0 ? '▼ ' : '● '}${String(e).replace('.', ',')} kg en 1 semaine</span>`; }
  const v = der ? der.kg : 60;
  let html = `<header class="tete poids"><div class="sous">Suivi du poids</div><h1>Ma balance</h1>${ecg}</header>
  <section class="grand"><div class="val">${der ? der.kg.toFixed(1).replace('.', ',') : '—'} <small>kg</small></div>${tend}
    <div class="saisie"><button class="pm" data-pm="-0.1">−</button><input id="kg" inputmode="decimal" value="${v.toFixed(1).replace('.', ',')}"><button class="pm" data-pm="0.1">+</button></div>
    <button class="btn" id="noterPoids">Noter mon poids du jour</button></section>`;
  if (P.length > 1) html += `<section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#2ECC8F,#3BA7FF)">📈</div><h2>Mon évolution</h2></div><div class="periodes nv">${[[30, '1 mois'], [90, '3 mois'], [180, '6 mois'], [365, '1 an'], [0, 'Tout']].map(([n, l]) => `<button data-pdur="${n}" class="${n === poidsDur ? 'choisi' : ''}">${l}</button>`).join('')}</div><div class="graph">${courbe(poidsDur ? P.filter(p => p.jour > aJour(auj(), -poidsDur)) : P)}</div></section>`;
  if (P.length) html += `<section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#3BA7FF,#7B5CFF)">🗓️</div><h2>Mes pesées</h2></div><div class="liste">${P.slice(-15).reverse().map(p =>
    `<div class="ligne"><span>${new Date(p.jour + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}</span><span><b>${p.kg.toFixed(1).replace('.', ',')} kg</b>${p.montre ? '<small>⌚</small>' : `<button data-supprpoids="${p.jour}">✕</button>`}</span></div>`).join('')}</div></section>`;
  return html;
}
let poidsDur = 90;
// Courbe de poids avec axes : dates en bas (axe du temps réel), kilos à gauche
function courbeAxes(P, U = 'kg', C = '#2EA8C9', DEC = 1) {
  const W = 340, H = 200, g = 38, d = 10, haut = 10, bas = 24;
  const t0 = new Date(P[0].jour + 'T12:00').getTime(), t1 = new Date(P[P.length - 1].jour + 'T12:00').getTime() || t0 + 1;
  const kg = P.map(p => p.kg); let lo = Math.min(...kg), hi = Math.max(...kg); const mg = Math.max(.3, (hi - lo) * .15); lo -= mg; hi += mg;
  const x = t => g + (t - t0) / Math.max(1, t1 - t0) * (W - g - d), y = v => haut + (hi - v) / (hi - lo) * (H - haut - bas);
  let s = [0, 1, 2, 3, 4].map(i => lo + (hi - lo) * i / 4).map(v => `<line x1="${g}" x2="${W - d}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#EEE6F2"/><text x="${g - 4}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" font-size="8.5" fill="#7A7090">${virg(v, DEC)}</text>`).join('');
  const jours = (t1 - t0) / 864e5, n = 5;
  for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; s += `<text x="${x(t).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8.5" fill="#7A7090">${new Date(t).toLocaleDateString('fr-FR', jours > 200 ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'numeric' })}</text>`; }
  s += `<text x="4" y="9" font-size="8.5" fill="#7A7090">${U}</text>`;
  const pts = P.map(p => [x(new Date(p.jour + 'T12:00').getTime()), y(p.kg), p]);
  s += `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${C}" stroke-width="1.4" stroke-linejoin="round"/>`;
  s += pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="1.3" fill="${C}"><title>${new Date(p[2].jour + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} : ${virg(p[2].kg, DEC)} ${U}</title></circle>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%">${s}</svg>`;
}
function courbe(P) {
  if (P.length < 2) return '<p class="petit">Pas assez de pesées sur cette période.</p>';
  return courbeAxes(P);
}
function courbeAncienne(P) {
  const W = 340, H = 190, m = 26, kg = P.map(p => p.kg), lo = Math.min(...kg) - 0.5, hi = Math.max(...kg) + 0.5;
  const x = i => m + i * (W - 2 * m) / (P.length - 1), y = k => H - m - (k - lo) / (hi - lo) * (H - 2 * m);
  const pts = P.map((p, i) => `${x(i).toFixed(1)},${y(p.kg).toFixed(1)}`);
  return `<svg viewBox="0 0 ${W} ${H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2ECC8F" stop-opacity=".35"/><stop offset="1" stop-color="#3BA7FF" stop-opacity="0"/></linearGradient>
    <linearGradient id="l" x1="0" x2="1"><stop offset="0" stop-color="#2ECC8F"/><stop offset="1" stop-color="#3BA7FF"/></linearGradient></defs>
    <text x="4" y="${y(hi - .5) + 4}" font-size="10" fill="#7A7090">${(hi - .5).toFixed(1)}</text><text x="4" y="${y(lo + .5) + 4}" font-size="10" fill="#7A7090">${(lo + .5).toFixed(1)}</text>
    <polygon points="${m},${H - m} ${pts.join(' ')} ${x(P.length - 1)},${H - m}" fill="url(#g)"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="url(#l)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${x(P.length - 1)}" cy="${y(kg[kg.length - 1])}" r="6" fill="#fff" stroke="#3BA7FF" stroke-width="3"/>
    <text x="${m}" y="${H - 6}" font-size="10" fill="#7A7090">${new Date(P[0].jour + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</text>
    <text x="${W - m}" y="${H - 6}" font-size="10" fill="#7A7090" text-anchor="end">${new Date(P[P.length - 1].jour + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</text></svg>`;
}

/* ---------- Écran Montre (Health Connect) ---------- */
const ETAPES = { 1: ['Éveil', '#FFB830'], 2: ['Sommeil', '#9C8CFF'], 3: ['Hors lit', '#FFD27A'], 4: ['Léger', '#9C8CFF'], 5: ['Profond', '#4B32C8'], 6: ['Paradoxal', '#3BA7FF'], 7: ['Éveillé au lit', '#FFB830'] };
const dur = ms => { const m = Math.round(ms / 60000); return `${Math.floor(m / 60)} h ${pad(m % 60)}`; };
function ecranMontre() {
  const M = D.montre;
  let html = `<header class="tete montre"><div class="sous">Tout ce que contient Santé Connect</div><h1>Mes connexions</h1>${ecg}</header>`;
  if (!window.Sante) return html + `<div class="info" style="margin-top:-52px;position:relative;z-index:2"><div class="gros">📱</div>Cet écran fonctionne dans l'appli sur le téléphone.</div>`;
  // Carte des connexions : toujours en haut
  const ok = M && M.etat === 'ok', orig = (M && M.origines) || [], inst = (M && M.installees) || {};
  const a = p => orig.some(o => o.includes(p));
  const ligne = (e, nom, etat, vert, bouton) => `<div class="cx"><span class="cx-e">${e}</span><div><b>${nom}</b><small class="${vert ? 'vert' : 'rouge'}">${etat}</small></div>${bouton || ''}</div>`;
  const sc = ok && M.autorisees === M.total;
  html += `<section class="carte connexions" style="margin-top:-52px;position:relative;z-index:2"><div class="carte-tete"><h2>État des connexions</h2></div>
    ${ligne('🔗', 'Santé Connect', !M ? 'vérification…' : M.etat === 'absent' ? 'indisponible' : sc ? 'connectée' : ok ? `connectée en partie (${M.autorisees}/${M.total})` : 'pas connectée', sc, sc ? '' : `<button class="cx-b" id="autoriser">Connecter</button>`)}
    ${ligne('⌚', 'Compte Withings', D.withingsEtat === 'ok' ? ('connecté · ' + (D.withings ? D.withings.poids.length + ' pesées, ' + D.withings.temp.length + ' températures, ' + D.withings.sommeil.length + ' nuits' : 'lecture…')) : D.withingsEtat === 'connexion' ? 'connexion en cours…' : D.withingsEtat === 'erreur' ? 'erreur : ' + (D.withingsMsg || '') + ' · reconnectez' : 'pas connecté', D.withingsEtat === 'ok', D.withingsEtat === 'ok' ? '' : '<button class="cx-b" id="wConnecter">Connecter</button>')}
    <div style="padding:4px 16px 14px"><button class="btn violet" id="actualiser">Tout synchroniser maintenant</button></div>
    <p class="petit">Version ${VERSION} · ${ok ? 'ont écrit dans Santé Connect : ' + (orig.map(nomAppli).join(', ') || 'personne') : ''}</p></section>`;
  if (!ok) return html;
  // Sommeil : regroupé par nuit (jour du réveil)
  const nuits = {};
  M.sommeil.forEach(s => { const k = cle(new Date(s.f)); (nuits[k] = nuits[k] || []).push(s); });
  const derNuit = Object.keys(nuits).sort().pop();
  const totalNuit = k => (nuits[k] || []).reduce((t, s) => t + s.f - s.d, 0);
  const temps = M.temp.slice().sort((a, b) => a.t - b.t);
  const derT = temps.filter(t => t.v != null).pop(), derPeau = temps.filter(t => t.k === 'peau').pop();
  const regles = M.cycle.filter(c => c.k === 'regles').map(c => c.d);
  M.cycle.filter(c => c.k === 'flux').forEach(c => { if (!regles.some(r => Math.abs(r - c.d) < 3 * 864e5)) regles.push(c.d); });
  regles.sort((a, b) => a - b);
  const debuts = regles.filter((r, i) => i === 0 || r - regles[i - 1] > 10 * 864e5);
  const derDebut = debuts[debuts.length - 1];
  const jCycle = derDebut ? Math.floor((Date.now() - derDebut) / 864e5) + 1 : null;



  // Cycle : roue (retirée de l'onglet Montre, le cycle est dans Ma journée)
  if (false) {
    const ecarts = debuts.slice(1).map((d, i) => (d - debuts[i]) / 864e5).filter(e => e > 18 && e < 45);
    const moy = ecarts.length ? Math.round(ecarts.reduce((a, b) => a + b) / ecarts.length) : 28;
    const prochain = new Date(derDebut + moy * 864e5);
    const r = 46, L = 2 * Math.PI * r, p = Math.min(1, jCycle / moy);
    html += `<section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#FF4F8B,#FF7A59)">🌸</div><h2>Mon cycle</h2></div>
      <div class="cycle"><svg viewBox="0 0 110 110"><circle cx="55" cy="55" r="${r}" fill="none" stroke="#FFE9F1" stroke-width="12"/>
        <circle cx="55" cy="55" r="${r}" fill="none" stroke="url(#gc)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${L * p} ${L}" transform="rotate(-90 55 55)"/>
        <defs><linearGradient id="gc"><stop offset="0" stop-color="#FF4F8B"/><stop offset="1" stop-color="#FF7A59"/></linearGradient></defs>
        <text x="55" y="52" text-anchor="middle" font-size="24" font-weight="800" fill="#2B2140">${jCycle}</text><text x="55" y="70" text-anchor="middle" font-size="11" fill="#7A7090">sur ${moy} j</text></svg>
        <div><p>Cycle moyen : <b>${moy} jours</b></p><p>Prochaines règles vers le <b>${prochain.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</b></p><p style="color:#7A7090;font-size:12px">Estimation à partir des données de la montre.</p></div></div></section>`;
  }
  // Température : liste récente
  const parJour = {}; temps.forEach(t => { parJour[cle(new Date(t.t))] = t; });
  const recents = Object.values(parJour).sort((a, b) => b.t - a.t);

  html += `<p class="petit">Mis à jour ${new Date(M.quand).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${M.autorisees}/${M.total} autorisations
    · <a href="#" id="reglages" style="color:#7B5CFF">ouvrir Connexion Santé</a></p>`;
  return html;
}
// Heure du coucher de la nuit qui précède le jour k (en heures : 23,5 = 23 h 30 ; 25 = 1 h)
/* ---------- Ma nuit (Ma journée) : tout le détail Withings, vue nuit / semaine / mois ---------- */
let nuitVue = 'nuit';
function nuitsParJour() {
  const n = {};
  ((D.montre && D.montre.sommeil) || []).forEach(s => { const k = cle(new Date(s.f)); (n[k] = n[k] || []).push(s); });
  return n;
}
function detailNuit(ss) {
  const ph = { 5: 0, 4: 0, 6: 0, 1: 0, 2: 0 }; let info = null;
  ss.forEach(s => { if (s.info) info = s.info; (s.etapes && s.etapes.length ? s.etapes : [{ t: 2, d: s.d, f: s.f }]).forEach(e => { const t = [5, 4, 6, 1].includes(+e.t) ? +e.t : (+e.t === 7 ? 1 : 2); ph[t] += e.f - e.d; }); });
  const d = Math.min(...ss.map(s => s.d)), f = Math.max(...ss.map(s => s.f));
  const dort = ph[5] + ph[4] + ph[6] + ph[2];
  return { d, f, ph, dort, info };
}
const hm = ms => { const m = Math.round(ms / 6e4); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const PH = [[5, 'Profond', '#4B32C8'], [4, 'Léger', '#9C8CFF'], [6, 'Paradoxal', '#3BA7FF'], [2, 'Sommeil', '#B7AEF0'], [1, 'Éveil', '#FFB830']];
function carteNuit(k) {
  const N = nuitsParJour();
  const onglets = `<div class="periodes nv">${[['nuit', 'Nuit'], ['semaine', 'Semaine'], ['mois', 'Mois']].map(([v, l]) => `<button data-nv="${v}" class="${nuitVue === v ? 'choisi' : ''}">${l}</button>`).join('')}</div>`;
  let corps = '';
  if (nuitVue === 'nuit') {
    const ss = N[k];
    if (!ss) corps = `<p class="petit">Pas de nuit enregistrée par la montre pour ce jour.</p>`;
    else {
      const n = detailNuit(ss), i = n.info || {}, tot = Object.values(n.ph).reduce((a, b) => a + b, 0) || 1;
      const ligne = (l, v) => v == null || v === '' ? '' : `<div class="ligne"><span>${l}</span><b>${v}</b></div>`;
      corps = `<div class="duo"><div><small>Couchée</small><b>${new Date(n.d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</b></div><div><small>Levée</small><b>${new Date(n.f).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</b></div><div><small>Sommeil</small><b>${hm(n.dort)}</b></div></div>
        <div class="phases">${PH.filter(p => n.ph[p[0]]).map(p => `<i style="width:${n.ph[p[0]] / tot * 100}%;background:${p[2]}"></i>`).join('')}</div>
        <div class="liste">${PH.filter(p => n.ph[p[0]]).map(p => ligne(`<i class="pt" style="background:${p[2]}"></i>${p[1]}`, hm(n.ph[p[0]]))).join('')}
        ${ligne('Temps au lit', i.total_timeinbed ? hm(i.total_timeinbed * 1000) : hm(n.f - n.d))}
        ${ligne('Endormissement', i.durationtosleep != null ? Math.round(i.durationtosleep / 60) + ' min' : null)}
        ${ligne('Réveils', i.wakeupcount)}
        ${ligne('Efficacité', i.sleep_efficiency != null ? Math.round(i.sleep_efficiency * (i.sleep_efficiency <= 1 ? 100 : 1)) + ' %' : null)}
        ${ligne('Score de sommeil', i.sleep_score)}
        ${ligne('Cœur moyen', i.hr_average ? i.hr_average + ' bpm' : null)}
        ${ligne('Cœur minimum', i.hr_min ? i.hr_min + ' bpm' : null)}
        ${ligne('Respiration', i.rr_average ? i.rr_average + ' /min' : null)}</div>`;
    }
  } else {
    const nb = nuitVue === 'semaine' ? 7 : 30, js = [...Array(nb)].map((_, i) => aJour(k, i - nb + 1));
    const W = 340, H = 180, g = 30, haut = 10, bas = 22, bw = (W - g - 6) / nb;
    const ns = js.map(j => N[j] ? detailNuit(N[j]) : null), max = Math.max(10 * 36e5, ...ns.map(n => n ? Object.values(n.ph).reduce((a, b) => a + b, 0) : 0));
    const y = ms => H - bas - ms / max * (H - haut - bas);
    let svg = [0, 2, 4, 6, 8, 10, 12].filter(h => h * 36e5 <= max).map(h => `<line x1="${g}" x2="${W - 6}" y1="${y(h * 36e5)}" y2="${y(h * 36e5)}" stroke="#EEE6F2"/><text x="${g - 4}" y="${y(h * 36e5) + 3}" text-anchor="end" font-size="8.5" fill="#7A7090">${h} h</text>`).join('');
    ns.forEach((n, i) => {
      const x = g + i * bw + bw * .15, w = bw * .7; let base = H - bas;
      if (n) PH.forEach(p => { const v = n.ph[p[0]]; if (!v) return; const h = v / max * (H - haut - bas); base -= h; svg += `<rect x="${x.toFixed(1)}" y="${base.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${p[2]}"><title>${new Date(js[i] + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} · ${p[1]} ${hm(v)} · sommeil ${hm(n.dort)}</title></rect>`; });
      if (nb === 7 || i % 5 === (nb - 1) % 5) svg += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8.5" fill="#7A7090">${new Date(js[i] + 'T12:00').toLocaleDateString('fr-FR', nb === 7 ? { weekday: 'short', day: 'numeric' } : { day: 'numeric', month: 'numeric' })}</text>`;
    });
    corps = `<svg viewBox="0 0 ${W} ${H}" style="width:100%">${svg}</svg>
      <div class="legende">${PH.map(p => `<span><i style="background:${p[2]}"></i>${p[1]}</span>`).join('')}</div>
      <div class="liste" style="max-height:260px;overflow:auto">${js.slice().reverse().map((j, r) => { const n = ns[nb - 1 - r]; return n ? `<div class="ligne"><span>${new Date(j + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} · ${new Date(n.d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} → ${new Date(n.f).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span><b>${hm(n.dort)}</b></div>` : ''; }).join('')}</div>`;
  }
  return `<section class="carte nuit"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#1F3A93,#7B5CFF)">🛏️</div><h2>Ma nuit</h2></div>${onglets}${corps}</section>`;
}
/* ---------- Onglet Calendrier : règles, jour du cycle, accès à chaque journée ---------- */
let calTab = null, calJour = null, calFiche = false;
function ecranCalendrier() {
  if (!calTab) calTab = auj().slice(0, 7);
  if (!calJour) calJour = auj();
  const [a, m] = calTab.split('-').map(Number), premier = new Date(a, m - 1, 1), nb = new Date(a, m, 0).getDate();
  const decal = (premier.getDay() + 6) % 7, regles = joursRegles(), { debuts, moy } = infosCycle();
  const dr = (D.cycleInfo && D.cycleInfo.regles) || 5;
  // règles prévues : à partir du dernier début, tous les « moy » jours
  const prevues = new Set(); const der = debuts[debuts.length - 1];
  if (der) for (let c = 1; c <= 6; c++) { const d0 = cle(new Date(der + c * moy * 864e5)); if (d0 > auj()) for (let i = 0; i < dr; i++) prevues.add(aJour(d0, i)); }
  const cases = [];
  for (let i = 0; i < decal; i++) cases.push('<span></span>');
  for (let d = 1; d <= nb; d++) {
    const k = `${a}-${pad(m)}-${pad(d)}`, h = hormones(k);
    const repas = D.entrees.some(e => e.jour === k), sport = D.sport.some(s => s.jour === k);
    cases.push(`<button data-cj2="${k}" class="${k === calJour ? 'choisi' : ''} ${k === auj() ? 'auj' : ''} ${regles.has(k) ? 'regles' : prevues.has(k) ? 'prevue' : ''} ${h && !regles.has(k) && Math.abs(h.j - h.ov) <= 1 ? 'ovu' : ''}">
      <b>${d}</b><small>${h && h.j <= 45 ? 'J' + h.j : ''}</small><i>${repas ? '<b style="background:#2ECC8F"></b>' : ''}${sport ? '<b style="background:#FF7A59"></b>' : ''}${D.fatigue[k] ? `<b style="background:${FATIGUE_COUL[D.fatigue[k] - 1]}"></b>` : ''}</i></button>`);
  }
  const k = calJour, h = hormones(k), estRegle = regles.has(k), estDebut = (D.regles || []).includes(k);
  const dl = new Date(k + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const fiche = calFiche ? ficheJour(k, dl, h, estRegle) : '';
  return fiche + `<header class="tete calendrier"><div class="sous">Mon cycle et mes journées</div><h1>Calendrier</h1>${ecg}</header>
    <section class="carte calt">
      <div class="cal-tete"><button data-ctm="-1">‹</button><b>${premier.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</b><button data-ctm="1">›</button></div>
      <div class="cal-grille">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(j => `<em>${j}</em>`).join('')}${cases.join('')}</div>
      <div class="legende"><span><i style="background:#FF4F8B"></i>règles</span><span><i style="background:#FFB3C8"></i>règles prévues</span><span><i style="background:#2E7BFF"></i>ovulation</span><span><i style="background:#2ECC8F"></i>repas</span><span><i style="background:#FF7A59"></i>sport</span></div>
    </section>
    `;
}
// Fiche d'un jour : toutes ses données, modifiables au même endroit
function ficheJour(k, dl, h, estRegle) {
  const du = D.entrees.filter(e => e.jour === k), N = nuitsParJour()[k], n = N ? detailNuit(N) : null;
  const pj = {}; ((D.montre && D.montre.poids) || []).forEach(p => pj[cle(new Date(p.t))] = p.kg); D.poids.forEach(p => pj[p.jour] = p.kg);
  const tj = ((D.montre && D.montre.temp) || []).filter(t => cle(new Date(t.t)) === k && t.v != null).pop();
  const sp = D.sport.filter(s => s.jour === k), fat = D.fatigue[k];
  const lst = cat => du.filter(e => e.cat === cat).map(e => e.nom).join(', ');
  const ligne = (l, v) => `<div class="ligne"><span>${l}</span><b>${v || '—'}</b></div>`;
  const passe = k <= auj();
  return `<div class="fiche-fond" data-cfermer></div><div class="fiche"><b>${joli(dl)}</b><small>${h ? `Jour ${h.j} du cycle · ${phaseDuJour(k)}` : 'Jour du cycle inconnu'}</small>
    <button class="btn ${estRegle ? 'violet' : ''}" data-cbascule="${k}">🩸 Règles : ${estRegle ? 'oui (toucher pour retirer)' : 'non (toucher pour ajouter)'}</button>
    <div class="liste">
      ${ligne('⚖️ Poids', pj[k] ? virg(pj[k], 1) + ' kg' : '')}
      ${ligne('🌡️ Température', tj ? virg(tj.v, 2) + ' °C' : '')}
      ${ligne('🛏️ Nuit', n ? `${hm(n.dort)} · ${new Date(n.d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} → ${new Date(n.f).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '')}
      ${ligne('🔋 Fatigue', fat ? FATIGUE[fat - 1][1] : '')}
      ${ligne('🍽️ Repas', [lst('matin'), lst('midi'), lst('soir')].filter(Boolean).join(' · '))}
      ${ligne('💧 Boissons', lst('boire'))}
      ${ligne('💊 Médicaments', lst('medoc'))}
      ${ligne('🏃‍♀️ Sport', sp.map(s => s.nom || s.type).join(', '))}
    </div>
    ${passe ? `<button class="btn" data-cvoir="${k}">✏️ Modifier ce jour</button>` : ''}
    <button class="btn gris" data-cfermer>Fermer</button></div>`;
}
function coucher(k) {
  const s = (D.montre && D.montre.sommeil || []).filter(n => cle(new Date(n.f)) === k && new Date(n.d).getHours() >= 17 || cle(new Date(n.f)) === k && new Date(n.d).getHours() < 6);
  if (!s.length) return null;
  const d = new Date(Math.min(...s.map(n => n.d))); let h = d.getHours() + d.getMinutes() / 60; if (h < 12) h += 24; return h;
}
const hhmm = h => { const m = Math.round(h * 60) % 1440; return `${Math.floor(m / 60)} h ${pad(m % 60)}`; };
const duree = m => m >= 60 ? `${Math.floor(m / 60)} h ${pad(m % 60)}` : `${m} min`;
window.recevoirEcran = txt => {
  const o = JSON.parse(txt);
  if (o.etat === 'ok') D.ecran = { etat: 'ok', jours: Object.assign(D.ecran.jours || {}, o.jours) }; else D.ecran.etat = o.etat;
  sauver(); if (onglet === 'jour' || onglet === 'bilan') dessiner();
};
// Fusion : Santé Connect + compte Withings, dans D.montre (utilisé par tous les écrans)
function fusion() {
  const h = D.hc && D.hc.etat === 'ok' ? D.hc : null, w = D.withings && D.withings.etat === 'ok' ? D.withings : null;
  if (!h && !w) { D.montre = D.hc || null; return; }
  const base = h || { etat: 'ok', sommeil: [], temp: [], cycle: [], poids: [], origines: [], sportJours: {}, seances: [], autorisees: 0, total: 0 };
  const m = Object.assign({}, base, { etat: 'ok', quand: Date.now() });
  if (w) {
    const nuitsHC = new Set(base.sommeil.map(s => cle(new Date(s.f))));
    m.sommeil = base.sommeil.concat(w.sommeil.filter(s => !nuitsHC.has(cle(new Date(s.f)))));
    m.temp = base.temp.concat(w.temp);
    m.poids = (base.poids || []).concat(w.poids);
    m.sportJours = Object.assign({}, w.sportJours, base.sportJours || {});
    m.origines = [...new Set((base.origines || []).concat(['com.withings.wiscale2']))];
  }
  D.montre = m;
}
window.recevoirMontre = txt => {
  const o = JSON.parse(txt); o.quand = Date.now();
  if (o.etat === 'ok' || !D.hc || D.hc.etat !== 'ok') D.hc = o;
  fusion(); sauver(); dessiner();
};
// Import Clue : lecture souple de toutes les formes de fichier (JSON, CSV)
window.recevoirClue = txt => {
  const jours = new Set(), RE = /(20\d\d-\d\d-\d\d)/;
  const estRegles = s => /period|menstrua|bleed|flow|regle|saign/i.test(s) && !/spotting|"none"|:\s*false|predict|pms/i.test(s);
  const parcourir = o => {
    if (Array.isArray(o)) return o.forEach(parcourir);
    if (!o || typeof o !== 'object') return;
    const date = Object.values(o).find(v => typeof v === 'string' && RE.test(v));
    if (date) { const s = JSON.stringify(o); if (estRegles(s)) jours.add(date.match(RE)[1]); }
    Object.values(o).forEach(v => { if (v && typeof v === 'object') parcourir(v); });
  };
  try { txt.split(/\n(?=\s*[\[{])/).forEach(bloc => { try { parcourir(JSON.parse(bloc)); } catch (e) {} }); } catch (e) {}
  if (!jours.size) txt.split('\n').forEach(l => { const m = l.match(RE); if (m && estRegles(l)) jours.add(m[1]); });
  if (!jours.size) { toast('Aucune date de règles trouvée dans ce fichier'); return; }
  D.regles = [...new Set((D.regles || []).concat([...jours]))].sort();
  sauver(); dessiner(); toast(`🩸 Clue : ${jours.size} jours de règles importés`);
};
window.recevoirWithings = txt => {
  const o = JSON.parse(txt);
  if (o.etat === 'ok') { D.withings = o; D.withingsEtat = 'ok'; toast(`⌚ Withings : ${o.sommeil.length} nuits, ${o.poids.length} pesées`); }
  else D.withingsEtat = o.etat;
  if (o.etat === 'non' || o.etat === 'refus') D.withings = null;
  // la connexion envoie parfois deux fois le même code : le second échoue alors que le premier a réussi.
  // On relit donc une fois avant d'annoncer une erreur.
  if (o.etat === 'erreur' && !recevoirWithings.essai) { recevoirWithings.essai = true; D.withingsEtat = 'connexion'; setTimeout(() => Sante.withingsLire(), 3000); dessiner(); return; }
  if (o.etat === 'ok' || o.etat === 'non') recevoirWithings.essai = false;
  D.withingsMsg = o.etat === 'erreur' ? (o.message || 'lecture impossible') : '';
  if (o.etat === 'erreur') toast('Withings : ' + (o.message || 'lecture impossible'));
  fusion(); sauver(); dessiner();
};

/* ---------- Écran Bilan : température × cycle × poids × fatigue ---------- */
let bilanJours = 60;
const moyenne = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const virg = (n, d = 1) => n.toFixed(d).replace('.', ',');
/* Hormones : courbe type du cycle, calée sur vos débuts de règles (et vos tests d'ovulation positifs) */
const HORMONES = [{ id: 'oe', nom: 'Œstrogènes', c: '#EC407A' }, { id: 'pg', nom: 'Progestérone', c: '#F9A825' }, { id: 'lh', nom: 'LH', c: '#26A69A' }, { id: 'fsh', nom: 'FSH', c: '#8D6E63' }];
const gauss = (x, m, s) => Math.exp(-((x - m) ** 2) / (2 * s * s));
function infosCycle() {
  const M = D.montre || {}, cyc = M.cycle || [];
  const r = (D.regles || []).map(k => new Date(k + 'T12:00').getTime()); cyc.forEach(c => { if (c.k === 'regles') r.push(c.d); else if (c.k === 'flux' && c.flux !== 0) r.push(c.d); });
  r.sort((a, b) => a - b);
  const debuts = r.filter((v, i) => i === 0 || v - r[i - 1] > 10 * 864e5);
  const ec = debuts.slice(1).map((d, i) => (d - debuts[i]) / 864e5).filter(e => e > 18 && e < 45);
  const ovul = cyc.filter(c => c.k === 'ovulation' && c.res === 1).map(c => c.d).concat((D.ovuls || []).map(k => new Date(k + 'T12:00').getTime()));
  const C = D.cycleInfo;
  if (C && C.debut && !(D.regles || []).length) { const L = C.duree || 28, d0 = new Date(C.debut + 'T12:00').getTime(); for (let k = 0; k < 8; k++) { const d = d0 - k * L * 864e5; if (!debuts.some(x => Math.abs(x - d) < 10 * 864e5)) debuts.push(d); } debuts.sort((a, b) => a - b); }
  return { debuts, moy: ec.length ? Math.round(moyenne(ec)) : C && C.duree ? C.duree : 28, ovul };
}
function hormones(k) {
  const { debuts, moy, ovul } = infosCycle(); const t = new Date(k + 'T12:00').getTime();
  const deb = debuts.filter(d => d <= t + 864e5 / 2).pop(); if (deb == null) return null;
  const suivant = debuts.find(d => d > deb); const L = suivant ? Math.round((suivant - deb) / 864e5) : moy;
  const j = (t - deb) / 864e5; if (j > L + 7) return null;
  const testPos = ovul.find(o => o > deb && o < deb + L * 864e5);
  const ov = testPos ? (testPos - deb) / 864e5 + 1 : L - 14;
  return { mesure: !!testPos, j: Math.floor(j) + 1, L, ov,
    oe: .15 + .85 * gauss(j, ov - 1.5, 2.2) + .45 * gauss(j, ov + 7, 3),
    pg: .05 + .95 * gauss(j, ov + 7, 3.2),
    lh: .08 + .92 * gauss(j, ov - .5, .7),
    fsh: .2 + .25 * gauss(j, 2, 2.5) + .45 * gauss(j, ov - .5, .9) };
}
function phaseDuJour(k) {
  const h = hormones(k); if (!h) return 'cycle inconnu';
  return h.j <= 5 ? 'règles' : h.j < h.ov - 1 ? 'folliculaire' : h.j <= h.ov + 1 ? 'ovulation' : 'lutéale';
}
// ---- Soins : produits possédés et routine conseillée (remplis d'après les photos envoyées à Claude) ----
// produits : { nom, marque, type, usage } ; routine : { moment, etapes: [texte] }
const SOINS = {
  cheveux: { nom: 'Cheveux', e: '💇‍♀️', c: 'linear-gradient(135deg,#B56BFF,#FF7FB0)',
    routine: [
      { moment: 'Règle de base · cheveux bouclés, très fins, poreux', etapes: [
        'Petites quantités : trop de produit aplatit les boucles fines.',
        'Soins sur les longueurs et les pointes seulement, jamais aux racines.',
        'Eau tiède, puis dernier rinçage plus frais.'] },
      { moment: 'Lavage habituel', etapes: [
        'Shampoing Garnier Méthode Boucles (étape 1), sur le cuir chevelu seulement.',
        'Après-shampoing KeraCare Humecto : une noisette sur les longueurs, démêler, bien rincer.'] },
      { moment: 'Lavage soin · 1 fois par semaine', etapes: [
        'Shampoing Garnier Méthode Boucles.',
        'À la place de l\'après-shampoing, une semaine sur deux : masque Garnier Méthode Boucles (étape 2), puis masque Pantene Keratin la semaine suivante.',
        'Une noix suffit. Temps de pose : celui du pot. Bien rincer.'] },
      { moment: 'Après le lavage · cheveux humides', etapes: [
        'Presser dans une serviette douce ou un t-shirt en coton, sans frotter.',
        'Revlon Equave boucles : agiter, 3 ou 4 pulvérisations, démêler. Ne pas rincer.',
        'Sérum Redken : une petite dose sur les longueurs et les pointes, puis froisser. Ne pas rincer.',
        'Avant un séchage chaud : spray Franck Provost (protège de la chaleur). Air tiède, avec un diffuseur.',
        'Cheveux secs : une demi-pression d\'huile Fino sur les pointes, seulement si elles frisottent.'] },
      { moment: 'Les jours sans lavage', etapes: [
        'Spray Garnier Raviveur (étape 4), froisser avec les mains.',
        'Le soir, si les pointes sont sèches : une goutte de sérum Redken.'] },
      { moment: 'De temps en temps', etapes: [
        'Reflets jaunes (cheveux blonds ou méchés) : Fanola No Yellow, avec des gants, 1 minute au plus. Les cheveux poreux prennent vite le violet. Masque ensuite. Toutes les 2 semaines au maximum.',
        'Boucles lourdes ou ternes : Ultra Doux 5 plantes, 1 fois par mois, puis masque.',
        'Pointes très sèches : 3 ou 4 gouttes d\'huile d\'amande douce, 20 minutes avant le shampoing.',
        'Volume aux racines : sérum rouge Cien sur le cuir chevelu, en suivant le flacon.'] },
      { moment: 'À ne pas cumuler le même jour', etapes: [
        'Une seule huile : Fino ou Kérastase.',
        'Un seul démêlant : Revlon ou Wella.',
        'Un seul masque ou après-shampoing.'] },
      { moment: 'Moins adaptés à ces cheveux', etapes: [
        'Risquent d\'alourdir : Klorane Mangue, baume Yves Rocher, huile Kérastase. En très petite quantité.',
        'Lissants, détendent les boucles : Ultra Doux Eau de riz, Pantene Smooth & Sleek. Pour les jours de coiffure lisse.',
        'Pour racines grasses : sérum violet Cien. Seulement en cas de besoin.',
        'À finir à la place du shampoing Garnier Boucles : Klorane Figuier de Barbarie, Herbal Essences Argan.'] },
    ],
    produits: [
      { type: 'Shampoings', nom: 'Fructis Méthode Boucles, étape 1', marque: 'Garnier', usage: 'Hydrate les boucles. Sans sulfate ni silicone. Le shampoing principal.' },
      { type: 'Shampoings', nom: 'No Yellow', marque: 'Fanola', usage: 'Violet, neutralise les reflets jaunes. Avec des gants, 1 minute au plus.' },
      { type: 'Shampoings', nom: 'Ultra Doux Détox 5 plantes', marque: 'Garnier', usage: 'Purifie le cuir chevelu.' },
      { type: 'Shampoings', nom: 'Shampoing à la Mangue', marque: 'Klorane', usage: 'Nourrit les cheveux secs.' },
      { type: 'Shampoings', nom: 'Désaltérant au Figuier de Barbarie', marque: 'Klorane', usage: 'Pour cheveux déshydratés et ternes.' },
      { type: 'Shampoings', nom: 'Réparation huile d\'argan', marque: 'Herbal Essences', usage: 'Pour cheveux abîmés. Sans silicone.' },
      { type: 'Shampoings', nom: 'Ultra Doux Eau de riz & amidon', marque: 'Garnier', usage: 'Lissant, pour cheveux longs.' },
      { type: 'Shampoings', nom: 'Smooth & Sleek', marque: 'Pantene', usage: 'Lissant.' },
      { type: 'Après-shampoings et masques', nom: 'Humecto Creme Conditioner', marque: 'KeraCare', usage: 'Après-shampoing hydratant, démêle. À rincer.' },
      { type: 'Après-shampoings et masques', nom: 'Masque Méthode Boucles, étape 2', marque: 'Garnier Fructis', usage: 'Hydrate les boucles. Une semaine sur deux.' },
      { type: 'Après-shampoings et masques', nom: 'Keratin Protect Mask', marque: 'Pantene', usage: 'Renforce les longueurs poreuses. Une semaine sur deux.' },
      { type: 'Après-shampoings et masques', nom: 'Baume disciplinant Réparation', marque: 'Yves Rocher', usage: 'Pour cheveux abîmés et cassants. Suivre le mode d\'emploi du tube.' },
      { type: 'Sprays et sérums sans rinçage', nom: 'Equave spécial boucles', marque: 'Revlon Professional', usage: 'Démêle et définit les boucles. Agiter avant.' },
      { type: 'Sprays et sérums sans rinçage', nom: 'Elements Renewing Leave-in Spray', marque: 'Wella', usage: 'Démêlant à l\'aloe vera. En alternance avec Revlon.' },
      { type: 'Sprays et sérums sans rinçage', nom: 'Raviveur de boucles, étape 4', marque: 'Garnier Fructis', usage: 'Entre deux lavages.' },
      { type: 'Sprays et sérums sans rinçage', nom: 'Acidic Bonding Concentrate 24/7', marque: 'Redken', usage: 'Répare les longueurs. Jour ou nuit, cheveux humides ou secs.' },
      { type: 'Sprays et sérums sans rinçage', nom: 'Spray Brillance 5-en-1', marque: 'Franck Provost', usage: 'Avant le sèche-cheveux : protège de la chaleur, anti-frisottis.' },
      { type: 'Huiles', nom: 'Hair Oil Serum Airy Smooth', marque: 'Fino', usage: 'Une demi-pression sur les pointes.' },
      { type: 'Huiles', nom: 'Elixir Ultime, l\'huile originale', marque: 'Kérastase', usage: 'Sur les pointes, pour la brillance.' },
      { type: 'Huiles', nom: 'Huile d\'amande douce', marque: 'So\'Bio étic', usage: 'En bain d\'huile avant le lavage.' },
      { type: 'Cuir chevelu', nom: 'Sérum Hydra Purifying (violet)', marque: 'Cien Vital Hair', usage: 'Acide salicylique. Pour racines grasses. À éviter si le cuir chevelu est irrité.' },
      { type: 'Cuir chevelu', nom: 'Sérum fortifiant (rouge)', marque: 'Cien Vital Hair', usage: 'Arginine, caféine et biotine. Pour cheveux fragilisés, aux racines.' },
    ] },
  visage: { nom: 'Visage', e: '🧖‍♀️', c: 'linear-gradient(135deg,#FF9A8B,#FFC46B)', produits: [], routine: [] },
};
let soinVue = 'cheveux';
function ecranSoins() {
  const S = SOINS[soinVue];
  const tete = (e, l) => `<div class="carte-tete"><div class="pastille" style="background:${S.c}">${e}</div><h2>${l}</h2></div>`;
  return `<header class="tete soins"><div class="sous">Mes produits et ma routine</div><h1>Soins</h1>
    <div class="periodes">${Object.entries(SOINS).map(([k, s]) => `<button data-soin="${k}" class="${k === soinVue ? 'choisi' : ''}">${s.e} ${s.nom}</button>`).join('')}</div></header>
    <section class="carte">${tete(S.e, 'Ma routine')}${S.routine.length ? S.routine.map(r => `<div class="soin-moment"><b>${esc(r.moment)}</b><ol>${r.etapes.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>`).join('') : '<p class="petit">Votre routine apparaîtra ici, une fois vos produits ajoutés.</p>'}</section>
    <section class="carte">${tete('🧴', 'Mes produits')}${S.produits.length ? `<div class="liste" style="padding:0 16px 14px">${S.produits.map((p, n) => `${n && S.produits[n - 1].type === p.type ? '' : `<h3 class="soin-groupe">${esc(p.type)}</h3>`}<div class="soin-produit"><b>${esc(p.nom)}</b><small>${esc(p.marque)}</small>${p.usage ? `<p>${esc(p.usage)}</p>` : ''}</div>`).join('')}</div>` : '<p class="petit">Aucun produit pour le moment. Envoyez leurs photos à Claude dans la conversation.</p>'}</section>`;
}
let tempDur = 90;
function ecranTemperature() {
  const parJour = {}; ((D.montre && D.montre.temp) || []).forEach(t => { if (t.v != null) parJour[cle(new Date(t.t))] = t.v; });
  const tous = Object.keys(parJour).sort().map(j => ({ jour: j, kg: parJour[j] })), debut = tempDur ? aJour(auj(), -tempDur + 1) : '0';
  const P = tous.filter(p => p.jour >= debut), r = joursRegles();
  return `<header class="tete"><button class="retour" data-aller="jour">‹ Ma journée</button><div class="sous">Toutes mes mesures</div><h1>Température</h1>${ecg}</header>
    <section class="carte"><div class="periodes" style="padding:12px 16px 0">${[[30, '1 mois'], [90, '3 mois'], [180, '6 mois'], [365, '1 an'], [0, 'Tout']].map(([n, l]) => `<button data-tdur="${n}" class="${n === tempDur ? 'choisi' : ''}">${l}</button>`).join('')}</div>
      <div style="padding:8px 10px">${P.length > 1 ? courbeAxes(P, '°C', '#FF7A59', 2) : '<p class="petit">Pas assez de mesures sur cette période.</p>'}</div>
      <p class="petit">${P.length} jours mesurés. En bas les dates, à gauche les degrés.</p></section>
    <section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#FF7A59,#FFB830)">🌡️</div><h2>Jour par jour</h2></div>
      <div class="liste" style="padding:0 16px 14px">${P.slice().reverse().map(p => `<div class="ligne"><span>${new Date(p.jour + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}${r.has(p.jour) ? ' 🩸' : ''}</span><b>${virg(p.kg, 2)} °C</b></div>`).join('') || '<p class="petit">Aucune mesure.</p>'}</div></section>`;
}
function ecranCycle() {
  const { debuts, moy, ovul } = infosCycle(), h = hormones(auj());
  const dt = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });
  const cycles = debuts.slice(1).map((d, i) => ({ d: debuts[i], L: Math.round((d - debuts[i]) / 864e5) }));
  // Mon graphique : la durée de chacun de mes cycles
  let g = '';
  if (cycles.length) {
    const W = 340, H = 180, gx = 30, bas = 26, haut = 10, mx = Math.max(35, ...cycles.map(c => c.L)), mn = Math.min(20, ...cycles.map(c => c.L));
    const y = v => haut + (mx - v) / (mx - mn) * (H - haut - bas), bw = (W - gx - 8) / cycles.length;
    g = [mn, Math.round((mn + mx) / 2), mx].map(v => `<line x1="${gx}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="#EEE6F2"/><text x="${gx - 4}" y="${y(v) + 3}" text-anchor="end" font-size="8.5" fill="#7A7090">${v}</text>`).join('') + `<text x="2" y="8" font-size="8.5" fill="#7A7090">jours</text>`;
    g += cycles.map((c, i) => `<rect x="${(gx + i * bw + bw * .15).toFixed(1)}" y="${y(c.L).toFixed(1)}" width="${(bw * .7).toFixed(1)}" height="${(H - bas - y(c.L)).toFixed(1)}" rx="3" fill="#E8233F"><title>${dt(c.d)} : ${c.L} jours</title></rect>` + (cycles.length <= 14 || i % 2 === 0 ? `<text x="${(gx + i * bw + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="8" fill="#7A7090">${new Date(c.d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric' })}</text>` : '')).join('');
    g = `<svg viewBox="0 0 ${W} ${H}" style="width:100%">${g}</svg>`;
  }
  const evts = debuts.map(d => ({ d, t: 'r' })).concat(ovul.map(d => ({ d, t: 'o' }))).sort((a, b) => b.d - a.d);
  return `<header class="tete calendrier"><button class="retour" data-aller="jour">‹ Ma journée</button><div class="sous">Mes règles</div><h1>${h ? 'Jour ' + h.j : 'Cycle inconnu'}</h1>${ecg}</header>
    <section class="carte"><div style="padding:14px 16px;display:grid;gap:8px"><label class="petit" style="margin:0">Date <input type="date" id="cyDate" value="${auj()}" max="${auj()}" style="font:inherit;padding:6px;border-radius:10px;border:1px solid #E2D8EC"></label>
      <button class="btn violet" data-cyadd="r">🩸 Ajouter un début de règles</button><button class="btn" data-cyadd="o" style="background:#2E7BFF;color:#fff">🥚 Ajouter une ovulation</button></div></section>
    <section class="carte"><div class="duo mes" style="padding:14px 16px"><div><small>Phase</small><b>${phaseDuJour(auj())}</b></div><div><small>Mon cycle moyen</small><b>${moy} j</b></div><div><small>Ovulation prévue</small><b>${h ? new Date(Date.now() + (h.ov - h.j) * 864e5).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—'}</b></div><div><small>Prochaines règles</small><b>${h ? new Date(Date.now() + (h.L - h.j + 1) * 864e5).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—'}</b></div></div></section>
    <section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#E8233F,#C2185B)">📊</div><h2>La durée de mes cycles</h2></div>
      <div style="padding:0 10px">${g || '<p class="petit">Ajoutez au moins deux débuts de règles pour voir vos cycles.</p>'}</div>${g ? '<p class="petit">Chaque barre = un de vos cycles, daté de son premier jour. À gauche : le nombre de jours.</p>' : ''}</section>
    <section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#FF4F8B,#2E7BFF)">🗓️</div><h2>Mes dates</h2></div>
      <div class="liste" style="padding:0 16px 14px">${evts.map(e => `<div class="ligne"><span>${e.t === 'r' ? '🩸 Règles' : '🥚 Ovulation'}</span><input type="date" class="cydate" data-cymod="${e.t}${cle(new Date(e.d))}" value="${cle(new Date(e.d))}" max="${auj()}"><button class="nb" data-cysup="${e.t}${cle(new Date(e.d))}">retirer</button></div>`).join('') || '<p class="petit">Aucune date.</p>'}</div></section>`;
}function carteMesures(k) {
  const pj = {}; ((D.montre && D.montre.poids) || []).forEach(p => pj[cle(new Date(p.t))] = p.kg); D.poids.forEach(p => pj[p.jour] = p.kg);
  const tj = ((D.montre && D.montre.temp) || []).filter(t => cle(new Date(t.t)) === k && t.v != null).pop();
  const sj = D.montre && D.montre.sportJours && D.montre.sportJours[k];
  const n = nuitsParJour()[k], i = n && n.map(s => s.info).filter(Boolean).pop();
  return `<section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#FF7A59,#2EA8C9)">📏</div><h2>Mes mesures</h2></div>
    <div class="duo mes"><button data-aller="temperature"><small>🌡️ Température ›</small><b>${tj ? virg(tj.v, 2) + ' °C' : '—'}</b></button><button data-aller="poids"><small>⚖️ Poids ›</small><b>${pj[k] ? virg(pj[k], 1) + ' kg' : '—'}</b></button><button data-aller="sport"><small>👟 Pas ›</small><b>${sj && sj.pas ? sj.pas.toLocaleString('fr-FR') : '—'}</b></button><button data-aller="cycle"><small>🩸 Règles ›</small><b>${hormones(k) ? 'jour ' + hormones(k).j : '—'}</b></button></div></section>`;
}
function carteCycle() {
  const h = hormones(jour), r = joursRegles().has(jour);
  return `<section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#FF4F8B,#C2185B)">🌸</div><h2>Mon cycle</h2><button class="nb" data-aller="cycle" style="background:#FFF0F5;color:#C2185B">${h ? 'jour ' + h.j : 'inconnu'} · tout voir ›</button></div>
    <div style="padding:0 16px 14px"><button class="btn ${r ? 'violet' : ''}" data-cbascule="${jour}">🩸 Règles ce jour : ${r ? 'oui (toucher pour retirer)' : 'non (toucher pour ajouter)'}</button></div></section>`;
}
function grapheHormones() {
  const { debuts, moy, ovul } = infosCycle(), h = hormones(auj());
  const L = h ? h.L : moy, ov = h ? h.ov : L - 14, W = 340, H = 190, g = 12, d = 12, haut = 22, bas = 30;
  const x = j => g + (j - 1) / (L - 1) * (W - g - d), y = v => H - bas - v * (H - haut - bas);
  const phases = [[1, 5, 'Règles', '#FFD0E0'], [5, ov - 1, 'Folliculaire', '#FFF1E6'], [ov - 1, ov + 1, 'Ovulation', '#E3F6EC'], [ov + 1, L, 'Lutéale', '#EEE9FF']];
  let svg = phases.map(p => `<rect x="${x(p[0])}" y="${haut - 14}" width="${Math.max(0, x(p[1]) - x(p[0]))}" height="${H - bas - haut + 14}" fill="${p[3]}"/><text x="${(x(p[0]) + x(p[1])) / 2}" y="${haut - 3}" text-anchor="middle" font-size="8.5" fill="#6B5B73">${p[2]}</text>`).join('');
  svg += HORMONES.map(o => {
    const p = [];
    for (let j = 1; j <= L; j += .25) { const k = j - 1, v = { oe: .15 + .85 * gauss(k, ov - 1.5, 2.2) + .45 * gauss(k, ov + 7, 3), pg: .05 + .95 * gauss(k, ov + 7, 3.2), lh: .08 + .92 * gauss(k, ov - .5, .7), fsh: .2 + .25 * gauss(k, 2, 2.5) + .45 * gauss(k, ov - .5, .9) }[o.id]; p.push([j, Math.min(1, v)]); }
    const max = p.reduce((a, b) => b[1] > a[1] ? b : a);
    return `<path d="${p.map((q, i) => (i ? 'L' : 'M') + x(q[0]).toFixed(1) + ',' + y(q[1]).toFixed(1)).join(' ')}" fill="none" stroke="${o.c}" stroke-width="2"/>`;
  }).join('');
  for (let j = 1; j <= L; j += 7) svg += `<text x="${x(j)}" y="${H - bas + 13}" text-anchor="middle" font-size="9" fill="#8A7B91">J${j}</text>`;
  if (h) { const xx = x(Math.min(h.j, L)); svg += `<line x1="${xx}" x2="${xx}" y1="${haut - 14}" y2="${H - bas}" stroke="#2B1B33" stroke-width="1.5" stroke-dasharray="3 2"/><text x="${Math.min(W - 50, Math.max(50, xx))}" y="${H - 4}" text-anchor="middle" font-size="10" font-weight="700" fill="#2B1B33">aujourd'hui · J${h.j}</text>`; }
  return `<section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#FF4F8B,#C2185B)">🌸</div><h2>Mes hormones sur mon cycle</h2></div>
    <p class="petit" style="margin:0 16px">${h ? `Jour ${h.j} sur ${L} · phase ${phaseDuJour(auj())}` : "Aucune date de règles connue : la courbe ne peut pas être placée sur votre cycle. Touchez « J'ai mes règles ce jour » dans Ma journée."}</p>
    <div class="strate"><svg viewBox="0 0 ${W} ${H}">${svg}</svg></div>
    <div class="legende">${HORMONES.map(o => `<span><i style="background:${o.c}"></i>${o.nom}</span>`).join('')}</div>
    <p class="petit">Ce ne sont pas des mesures : c'est la courbe habituelle des hormones pendant un cycle, calée sur vos dates de règles${ovul.length ? " et vos tests d'ovulation" : ''}. Cycle moyen : ${moy} jours (${debuts.length} début${debuts.length > 1 ? 's' : ''} de règles connu${debuts.length > 1 ? 's' : ''}).</p></section>`;
}
function courbesHormones(serie, x) {
  const H = 220, haut = 14, bas = 14;
  return HORMONES.map(h => {
    let d = '', avant = false;
    serie.forEach((v, i) => { if (!v) { avant = false; return; } const yy = H - bas - Math.min(1, v[h.id]) * (H - haut - bas); d += `${avant ? 'L' : 'M'}${x(i).toFixed(1)},${yy.toFixed(1)} `; avant = true; });
    return `<path d="${d}" fill="none" stroke="${h.c}" stroke-width="1.3" stroke-dasharray="4 3" opacity=".85"/>`;
  }).join('');
}
function joursRegles() {
  const M = D.montre, s = new Set(), dr = (D.cycleInfo && D.cycleInfo.regles) || 5;
  (D.regles || []).forEach(k => { for (let i = 0; i < dr; i++) s.add(aJour(k, i)); });
  (D.reglesOui || []).forEach(k => s.add(k)); (D.reglesNon || []).forEach(k => s.delete(k));
  if (!M || !M.cycle) return s;
  M.cycle.forEach(c => {
    if (c.k === 'regles') for (let t = c.d; t <= c.f; t += 864e5) s.add(cle(new Date(t)));
    else if (c.k === 'flux' && c.flux !== 0) s.add(cle(new Date(c.d)));
  });
  return s;
}
function ecranBilan() {
  const jours = [...Array(bilanJours)].map((_, i) => aJour(auj(), i - bilanJours + 1));
  const regles = joursRegles();
  const temps = (D.montre && D.montre.temp) || [];
  const abs = temps.filter(t => t.v != null), absolue = abs.length >= temps.length / 2 && abs.length > 0;
  const tJour = {};
  (absolue ? abs : temps).forEach(t => { const k = cle(new Date(t.t)); (tJour[k] = tJour[k] || []).push(absolue ? t.v : t.ecart); });
  const serieT = jours.map(k => tJour[k] ? moyenne(tJour[k]) : null);
  const pJour = {}; ((D.montre && D.montre.poids) || []).forEach(p => pJour[cle(new Date(p.t))] = p.kg); D.poids.forEach(p => pJour[p.jour] = p.kg);
  const serieH = jours.map(k => hormones(k));
  const serieP = jours.map(k => pJour[k] ?? null);
  const serieF = jours.map(k => D.fatigue[k] ?? null);
  const serieC = jours.map(k => coucher(k));
  const nuitsH = {}; ((D.montre && D.montre.sommeil) || []).forEach(s => { const k = cle(new Date(s.f)); nuitsH[k] = (nuitsH[k] || 0) + (s.f - s.d) / 36e5; });
  const serieE = jours.map(k => nuitsH[k] ? Math.min(14, nuitsH[k]) : null);

  const W = 340, x = i => 14 + i * (W - 28) / (jours.length - 1);
  const bandes = h => jours.map((k, i) => regles.has(k) ? `<rect x="${x(i) - (W - 28) / jours.length / 2}" y="0" width="${(W - 28) / jours.length + .5}" height="${h}" fill="#FF4F8B" opacity=".13"/>` : '').join('');
  function bande(titre, e, serie, coul, coul2, unite, d, barres) {
    const H = 92, vals = serie.filter(v => v != null);
    if (!vals.length) return `<div class="strate"><div class="st-titre"><span>${e} ${titre}</span><small>pas encore de données</small></div><svg viewBox="0 0 ${W} 40">${bandes(40)}</svg></div>`;
    let lo = Math.min(...vals), hi = Math.max(...vals); if (barres) { lo = 0; hi = 5; } if (hi - lo < .2) { lo -= .1; hi += .1; }
    const y = v => H - 10 - (v - lo) / (hi - lo) * (H - 22);
    let trace = '';
    if (barres) trace = serie.map((v, i) => v == null ? '' : `<rect x="${x(i) - 3}" y="${y(v)}" width="6" height="${H - 10 - y(v)}" rx="3" fill="${FATIGUE_COUL[v - 1]}"/>`).join('');
    else {
      const pts = serie.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
      trace = `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="url(#${coul.slice(1)})" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` +
        pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="${coul2}"/>`).join('');
    }
    const der = vals[vals.length - 1];
    return `<div class="strate"><div class="st-titre"><span>${e} ${titre}</span><b style="color:${coul2}">${barres ? FATIGUE[der - 1][1] : (unite === '°C' && !absolue && der > 0 ? '+' : '') + virg(der, d) + ' ' + unite}</b></div>
      <svg viewBox="0 0 ${W} ${H}"><defs><linearGradient id="${coul.slice(1)}" x1="0" x2="1"><stop offset="0" stop-color="${coul}"/><stop offset="1" stop-color="${coul2}"/></linearGradient></defs>${bandes(H)}${trace}</svg></div>`;
  }
  // Graphique complet : axe des jours (x), axe des valeurs avec l'unité (y), légende
  const datesX = (H, g) => jours.map((k, i) => i % pas === (jours.length - 1) % pas ? `<line x1="${gx(i, g)}" x2="${gx(i, g)}" y1="6" y2="${H - 18}" stroke="#EEE6F2"/><text x="${gx(i, g)}" y="${H - 5}" text-anchor="middle" font-size="8.5" fill="#7A7090">${new Date(k + 'T12:00').toLocaleDateString('fr-FR', jours.length > 120 ? { month: 'short' } : { day: 'numeric', month: 'numeric' })}</text>` : '').join('');
  const pas = Math.max(7, Math.ceil(jours.length / 6));
  const gx = (i, g) => g + i * (W - g - 8) / (jours.length - 1);
  function graphe(titre, e, serie, coul, unite, dec) {
    const H = 170, g = 40, vals = serie.filter(v => v != null);
    if (!vals.length) return `<div class="carte-sous"><b>${e} ${titre}</b><p class="petit">Aucune mesure sur cette période.</p></div>`;
    let lo = Math.min(...vals), hi = Math.max(...vals); const marge = Math.max((hi - lo) * .15, unite === '°C' ? .1 : .3); lo -= marge; hi += marge;
    const y = v => 8 + (hi - v) / (hi - lo) * (H - 30);
    const graduations = [0, 1, 2, 3].map(n => lo + (hi - lo) * n / 3).map(v => `<line x1="${g}" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="#EEE6F2"/><text x="${g - 4}" y="${y(v) + 3}" text-anchor="end" font-size="8.5" fill="#7A7090">${virg(v, dec)}</text>`).join('');
    const regl = jours.map((k, i) => regles.has(k) ? `<rect x="${gx(i, g) - (W - g - 8) / jours.length / 2}" y="8" width="${(W - g - 8) / jours.length + .5}" height="${H - 30}" fill="#FF4F8B" opacity=".12"/>` : '').join('');
    const pts = serie.map((v, i) => v == null ? null : [gx(i, g), y(v), v, jours[i]]).filter(Boolean);
    const trace = `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${coul}" stroke-width="${jours.length > 120 ? 1 : 1.4}" stroke-linejoin="round"/>` + pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${jours.length > 120 ? 0.9 : 1.3}" fill="${coul}"><title>${new Date(p[3] + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} : ${virg(p[2], dec)} ${unite}</title></circle>`).join('');
    return `<div class="carte-sous"><b>${e} ${titre} <small style="color:#7A7090;font-weight:500">(${unite}, ${vals.length} mesures)</small></b>
      <svg viewBox="0 0 ${W} ${H}">${regl}${graduations}${datesX(H, g)}<text x="4" y="10" font-size="8.5" fill="#7A7090">${unite}</text>${trace}</svg></div>`;
  }
  // Ce que montrent les croisements
  const obs = [];
  const parts = (serie) => { const a = [], b = []; serie.forEach((v, i) => v != null && (regles.has(jours[i]) ? a : b).push(v)); return [moyenne(a), moyenne(b), a.length, b.length]; };
  const [fR, fA, nfR, nfA] = parts(serieF);
  if (nfR >= 2 && nfA >= 2) { const e = fR - fA; obs.push(['🔋', Math.abs(e) < .3 ? 'Votre fatigue est à peu près la même pendant les règles et le reste du cycle.' : `Pendant les règles, vous êtes ${e > 0 ? 'plus' : 'moins'} fatiguée (${virg(fR)} contre ${virg(fA)} sur 5).`]); }
  const [tR, tA, ntR, ntA] = parts(serieT);
  if (ntR >= 2 && ntA >= 2) obs.push(['🌡️', `Température pendant les règles : ${virg(tR, 2)} °C${absolue ? '' : ' d\'écart'}, le reste du cycle : ${virg(tA, 2)} °C.`]);
  const [pR, pA, npR, npA] = parts(serieP);
  if (npR >= 1 && npA >= 2) obs.push(['⚖️', `Poids moyen pendant les règles : ${virg(pR)} kg, le reste du temps : ${virg(pA)} kg.`]);
  const tf = []; serieT.forEach((t, i) => t != null && serieF[i] != null && tf.push([t, serieF[i]]));
  if (tf.length >= 5) {
    const m = moyenne(tf.map(p => p[0])), haut = tf.filter(p => p[0] > m).map(p => p[1]), bas = tf.filter(p => p[0] <= m).map(p => p[1]);
    if (haut.length && bas.length) obs.push(['🔥', `Les jours où la température est plus haute, fatigue moyenne ${virg(moyenne(haut))} / 5 ; plus basse : ${virg(moyenne(bas))} / 5.`]);
  }
  const lien = (serie, seuil, oui, non) => { const a = [], b = []; serie.forEach((v, i) => v != null && serieF[i] != null && (v > seuil ? a : b).push(serieF[i])); if (a.length >= 2 && b.length >= 2) obs.push(['🔗', `${oui} : fatigue ${virg(moyenne(a))} / 5 ; ${non} : ${virg(moyenne(b))} / 5.`]); };
  const mc = moyenne(serieC.filter(v => v != null)); if (mc) lien(serieC, mc, `Couchée après ${hhmm(mc)}`, 'plus tôt');
  if (!obs.length) obs.push(['✨', 'Notez votre fatigue et votre poids quelques jours : les liens avec la température et le cycle apparaîtront ici.']);

  // ---- Un seul graphique : chaque donnée choisie a sa propre échelle (couleur), les dates en bas ----
  const nuitsInfo = nuitsParJour();
  const serieS = jours.map(k => (D.montre && D.montre.sportJours && D.montre.sportJours[k] && D.montre.sportJours[k].pas) || null);
  const serieHR = jours.map(k => { const n = nuitsInfo[k]; const i = n && n.map(s => s.info).filter(Boolean).pop(); return i && i.hr_average ? i.hr_average : null; });
  const SERIES = {
    t: { v: serieT, u: absolue ? '°C' : '°C écart', d: 2 },
    p: { v: serieP, u: 'kg', d: 1 },
    e: { v: serieE, u: 'h', d: 1 },
    s: { v: serieS, u: 'pas', d: 0 },
    r: { v: serieHR, u: 'bpm', d: 0 },
  };
  const choisies = COURBES.filter(c => bilanVus[c.id]);
  const num = choisies.filter(c => !c.hor), hs = choisies.filter(c => c.hor), avecH = hs.length > 0;
  const largAxe = 34, nAxes = num.length + (avecH ? 1 : 0), g = Math.max(10, nAxes * largAxe) + 4, Wg = 340, Hg = 250, haut = 12, bas = 26;
  const X = i => g + i * (Wg - g - 8) / (jours.length - 1), hauteur = Hg - haut - bas;
  let svg = '';
  // bandes des règles
  svg += jours.map((k, i) => regles.has(k) ? `<rect x="${(X(i) - (Wg - g - 8) / jours.length / 2).toFixed(1)}" y="${haut}" width="${((Wg - g - 8) / jours.length + .5).toFixed(1)}" height="${hauteur}" fill="#FF4F8B" opacity=".12"/>` : '').join('');
  // dates en bas
  const pasX = Math.max(7, Math.ceil(jours.length / 6));
  jours.forEach((k, i) => { if (i % pasX === (jours.length - 1) % pasX) svg += `<line x1="${X(i).toFixed(1)}" x2="${X(i).toFixed(1)}" y1="${haut}" y2="${Hg - bas}" stroke="#F1EAF4"/><text x="${X(i).toFixed(1)}" y="${Hg - 10}" text-anchor="middle" font-size="8.5" fill="#7A7090">${new Date(k + 'T12:00').toLocaleDateString('fr-FR', jours.length > 120 ? { month: 'short' } : { day: 'numeric', month: 'numeric' })}</text>`; });
  svg += `<line x1="${g}" x2="${Wg - 8}" y1="${Hg - bas}" y2="${Hg - bas}" stroke="#CFC4DA"/>`;
  // une échelle par donnée
  num.forEach((c, a) => {
    const S = SERIES[c.id], vals = S.v.filter(v => v != null); const ax = g - 4 - a * largAxe;
    svg += `<line x1="${ax + 2}" x2="${ax + 2}" y1="${haut}" y2="${Hg - bas}" stroke="${c.c}" opacity=".5"/><text x="${ax}" y="${haut - 3}" text-anchor="end" font-size="8" font-weight="700" fill="${c.c}">${S.u}</text>`;
    if (!vals.length) { svg += `<text x="${ax}" y="${haut + hauteur / 2}" text-anchor="end" font-size="8" fill="${c.c}">—</text>`; return; }
    let lo = Math.min(...vals), hi = Math.max(...vals); const mg = Math.max((hi - lo) * .1, c.id === 't' ? .05 : c.id === 's' ? 200 : .2); lo -= mg; hi += mg;
    const Y = v => haut + (hi - v) / (hi - lo) * hauteur;
    [0, .5, 1].forEach(f => { const v = lo + (hi - lo) * f; svg += `<text x="${ax}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" font-size="8" fill="${c.c}">${S.d ? virg(v, S.d) : Math.round(v)}</text>`; });
    const pts = S.v.map((v, i) => v == null ? null : [X(i), Y(v), v, jours[i]]).filter(Boolean);
    svg += `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="${c.c}" stroke-width="1.3" stroke-linejoin="round"/>`;
    svg += pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${jours.length > 120 ? .7 : 1.1}" fill="${c.c}"><title>${new Date(p[3] + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} : ${S.d ? virg(p[2], S.d) : Math.round(p[2])} ${S.u}</title></circle>`).join('');
  });
  if (avecH) {
    const ax = g - 4 - num.length * largAxe, Y = v => haut + (1 - Math.min(1, v)) * hauteur;
    svg += `<line x1="${ax + 2}" x2="${ax + 2}" y1="${haut}" y2="${Hg - bas}" stroke="#C2185B" opacity=".5"/><text x="${ax}" y="${haut - 3}" text-anchor="end" font-size="8" font-weight="700" fill="#C2185B">%</text>` + [0, 50, 100].map(v => `<text x="${ax}" y="${(Y(v / 100) + 3).toFixed(1)}" text-anchor="end" font-size="8" fill="#C2185B">${v}</text>`).join('');
    hs.forEach(o => { let dd = '', avant = false; serieH.forEach((h, i) => { if (!h) { avant = false; return; } dd += `${avant ? 'L' : 'M'}${X(i).toFixed(1)},${Y(h[o.id]).toFixed(1)} `; avant = true; }); svg += `<path d="${dd}" fill="none" stroke="${o.c}" stroke-width="1.2" stroke-dasharray="4 2"/>`; });
  }
  const derniere = id => { const v = SERIES[id] ? SERIES[id].v.filter(z => z != null).pop() : null; return v == null ? '—' : (SERIES[id].d ? virg(v, SERIES[id].d) : Math.round(v)) + ' ' + SERIES[id].u; };
  return `<header class="tete bilan"><div class="sous">Toutes mes données sur un même graphique</div><h1>Mon bilan</h1>
    <div class="periodes">${[30, 90, 180, 365].map(n => `<button data-per="${n}" class="${n === bilanJours ? 'choisi' : ''}">${n === 365 ? '1 an' : n + ' j'}</button>`).join('')}</div>${ecg}</header>
    <section class="carte croise">
      <div class="choix">${COURBES.map(c => `<button data-courbe="${c.id}" class="${bilanVus[c.id] ? 'vu' : ''}" style="--c:${c.c}">${c.e} ${c.nom}<small>${c.hor ? 'estimée' : derniere(c.id)}</small></button>`).join('')}</div>
      ${choisies.length ? `<div class="strate"><svg viewBox="0 0 ${Wg} ${Hg}" style="width:100%">${svg}</svg></div>
      <div class="legende">${num.map(c => `<span><i style="background:${c.c}"></i>${c.nom} (${SERIES[c.id].u})</span>`).join('')}${avecH ? hs.map(o => `<span><i style="background:${o.c}"></i>${o.nom}</span>`).join('') : ''}<span><i style="background:#FFD0E0"></i>règles</span></div>
      <p class="petit">En bas : les dates. À gauche : une échelle de la couleur de chaque donnée. Un point = la valeur exacte du jour.${avecH ? ' Hormones : courbe type calée sur vos règles, pas une mesure.' : ''}</p>`
      : `<p class="petit">Rien d'affiché. Touchez une donnée ci-dessus pour la voir.</p>`}
    </section>`;
}
const COURBES = [{ id: 't', nom: 'Température', e: '🌡️', c: '#FF7A59' }, { id: 'p', nom: 'Poids', e: '⚖️', c: '#2EA8C9' }, { id: 'e', nom: 'Sommeil', e: '😴', c: '#1F3A93' }, { id: 'r', nom: 'Cœur la nuit', e: '❤️', c: '#E53935' }, { id: 's', nom: 'Pas', e: '👟', c: '#2ECC8F' }, { id: 'oe', nom: 'Œstrogènes', e: '🌸', c: '#EC407A', hor: 1 }, { id: 'pg', nom: 'Progestérone', e: '🌼', c: '#F9A825', hor: 1 }, { id: 'lh', nom: 'LH', e: '🥚', c: '#26A69A', hor: 1 }, { id: 'fsh', nom: 'FSH', e: '🌱', c: '#8D6E63', hor: 1 }];
const bilanVus = { t: true };
// Chaque courbe a sa propre échelle, toutes dans le même cadre
function superpose(series, x) {
  const H = 220, haut = 14, bas = 14;
  return COURBES.filter(c => bilanVus[c.id] && series[c.id]).map(c => {
    // valeurs exactes du jour, sans moyenne
    const s = series[c.id];
    const vals = s.filter(v => v != null); if (!vals.length) return '';
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < .2) { lo -= .1; hi += .1; }
    const y = v => H - bas - (v - lo) / (hi - lo) * (H - haut - bas);
    const pts = s.map((v, i) => v == null ? null : [x(i), y(v)]).filter(Boolean);
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) d += ` L${pts[i][0].toFixed(1)},${pts[i][1].toFixed(1)}`;
    const der = pts[pts.length - 1];
    return `<path d="${d}" fill="none" stroke="${c.c}" stroke-width="1.4" stroke-linejoin="round" opacity=".95"/>${pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="0.9" fill="${c.c}"/>`).join('')}<circle cx="${der[0]}" cy="${der[1]}" r="3.5" fill="#fff" stroke="${c.c}" stroke-width="2"/>`;
  }).join('');
}
const FATIGUE_COUL =['#2ECC8F', '#8BD45E', '#FFB830', '#FF7A59', '#7B5CFF'];

/* ---------- Écran Sport ---------- */
const SPORTS_BASE = ['Course', 'Pilates', 'Roller'];
const SPORT_E = { Course: '🏃‍♀️', Pilates: '🧘‍♀️', Roller: '🛼' };
const TYPES_HC = { 56: 'Course', 57: 'Course', 48: 'Pilates', 45: 'Roller', 79: 'Marche', 8: 'Vélo', 74: 'Natation', 83: 'Yoga' };
function ecranSport() {
  const SJ = (D.montre && D.montre.sportJours) || {};
  const aujD = SJ[jour] || {};
  const du = D.sport.filter(s => s.jour === jour);
  const freq = {}; D.sport.forEach(s => freq[s.nom] = (freq[s.nom] || 0) + 1);
  const choix = [...new Set([...SPORTS_BASE, ...Object.keys(freq)])].sort((a, b) => (freq[b] || 0) - (freq[a] || 0));
  const seances = ((D.montre && D.montre.seances) || []).filter(s => cle(new Date(s.d)) === jour);
  const sept = [...Array(7)].map((_, i) => aJour(auj(), i - 6));
  const maxPas = Math.max(8000, ...sept.map(k => (SJ[k] || {}).pas || 0));
  const minSemaine = D.sport.filter(s => s.jour > aJour(auj(), -7)).reduce((t, s) => t + s.min, 0);
  return `<header class="tete sport"><div class="sous">Bouger, respirer, rouler</div><h1>Mon sport</h1>
    <div class="jours"><button data-j="-1">‹</button><button class="date" id="calOuvrir">📅 ${jour === auj() ? "Aujourd'hui" : new Date(jour + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</button><button data-j="1" ${jour === auj() ? 'style="visibility:hidden"' : ''}>›</button></div>${ecg}</header>
  <section class="tuiles">
    <div class="tuile"><div class="k">👟 Pas</div><div class="v">${aujD.pas != null ? aujD.pas.toLocaleString('fr-FR') : '—'}</div></div>
    <div class="tuile"><div class="k">🔥 Calories actives</div><div class="v">${aujD.kcal != null ? aujD.kcal + '<small> kcal</small>' : '—'}</div></div>
    <div class="tuile large"><div class="k">⏱️ Sport sur 7 jours</div><div class="v">${duree(minSemaine)} <small>${D.sport.filter(s => s.jour > aJour(auj(), -7)).length} séances</small></div></div></section>
  <section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#FF7A59,#FFB830)">🏅</div><h2>Mes séances</h2><span class="nb" style="background:#FFF3E6;color:#E06A1F">${du.length || '—'}</span></div>
    ${du.length ? `<div class="liste">${du.map(s => `<div class="ligne"><span>${SPORT_E[s.nom] || '💪'} <b>${esc(s.nom)}</b></span><span class="dureeS"><button data-sid="${s.id}" data-smin="-5">−</button><b>${s.min} min</b><button data-sid="${s.id}" data-smin="5">+</button><button data-ssuppr="${s.id}">✕</button></span></div>`).join('')}</div>` : `<div class="vide">Aucune séance notée.</div>`}
    <div class="titre-sugg">Ajouter</div><div class="sugg">${choix.map(n => `<button data-sport="${esc(n)}" style="border-color:#FF7A59;color:#E06A1F">${SPORT_E[n] || '+'} ${esc(n)}</button>`).join('')}</div>
    <form class="ajout" data-sportform="1"><input placeholder="Autre activité…" autocomplete="off"><button style="background:#FF7A59">+</button></form></section>
  ${seances.length ? `<section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#7B5CFF,#3BA7FF)">⌚</div><h2>Vu par la montre</h2></div><div class="liste">${seances.map(s => `<div class="ligne"><span>${TYPES_HC[s.type] || s.titre || 'Activité'} · ${new Date(s.d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span><b>${duree(Math.round((s.f - s.d) / 60000))}</b></div>`).join('')}</div></section>` : ''}
  <section class="carte"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#2ECC8F,#3BA7FF)">👟</div><h2>Mes pas, 7 jours</h2></div>
    <div class="barres">${sept.map(k => { const p = (SJ[k] || {}).pas || 0; return `<div class="b"><span>${p ? (p / 1000).toFixed(1).replace('.', ',') + 'k' : ''}</span><div class="col" style="height:${Math.max(3, p / maxPas * 100)}%;background:${p ? 'linear-gradient(#2ECC8F,#3BA7FF)' : '#EEE'}"></div>${new Date(k + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'narrow' })}</div>`; }).join('')}</div>
    <p class="petit">Pas et calories : lus dans Santé Connect (Withings ou téléphone).</p></section>`;
}

/* ---------- Calendrier ---------- */
let calOuvert = false, calMois = null; // calMois = 'AAAA-MM'
function calendrier() {
  if (!calOuvert) return '';
  if (!calMois) calMois = jour.slice(0, 7);
  const [a, m] = calMois.split('-').map(Number), premier = new Date(a, m - 1, 1), nb = new Date(a, m, 0).getDate();
  const decal = (premier.getDay() + 6) % 7, regles = joursRegles();
  const cases = [];
  for (let i = 0; i < decal; i++) cases.push('<span></span>');
  for (let d = 1; d <= nb; d++) {
    const k = `${a}-${pad(m)}-${pad(d)}`, futur = k > auj();
    const repas = D.entrees.some(e => e.jour === k && ['matin', 'midi', 'soir'].includes(e.cat));
    const sport = D.sport.some(s => s.jour === k), med = D.entrees.some(e => e.jour === k && e.cat === 'medoc');
    cases.push(`<button data-cal="${k}" class="${k === jour ? 'choisi' : ''} ${k === auj() ? 'auj' : ''} ${regles.has(k) ? 'regles' : ''}" ${futur ? 'disabled' : ''}>${d}
      <i>${repas ? '<b style="background:#2ECC8F"></b>' : ''}${sport ? '<b style="background:#FF7A59"></b>' : ''}${med ? '<b style="background:#FF4F8B"></b>' : ''}${D.fatigue[k] ? `<b style="background:${FATIGUE_COUL[D.fatigue[k] - 1]}"></b>` : ''}</i></button>`);
  }
  return `<div class="cal-fond" id="calFermer"></div><section class="cal">
    <div class="cal-tete"><button data-calm="-1">‹</button><b>${premier.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</b><button data-calm="1" ${calMois >= auj().slice(0, 7) ? 'style="visibility:hidden"' : ''}>›</button></div>
    <div class="cal-grille">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(j => `<em>${j}</em>`).join('')}${cases.join('')}</div>
    <div class="legende"><span><i style="background:#2ECC8F"></i>repas</span><span><i style="background:#FF7A59"></i>sport</span><span><i style="background:#FF4F8B"></i>médicament</span><span><i style="background:#FFD0E0"></i>règles</span></div>
    <button class="btn" data-cal="${auj()}">Aujourd'hui</button></section>`;
}

/* ---------- Dictée vocale : comprendre la phrase ---------- */
const sansAccent = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const BOISSONS = ['cafe', 'the', 'eau', 'tisane', 'jus', 'vin', 'biere', 'lait', 'chocolat', 'coca', 'soda', 'infusion', 'smoothie', 'cappuccino', 'expresso', 'espresso', 'champagne', 'kombucha'];
const SPORTS = { course: 'Course', couru: 'Course', courir: 'Course', running: 'Course', footing: 'Course', jogging: 'Course', pilates: 'Pilates', roller: 'Roller', yoga: 'Yoga', velo: 'Vélo', marche: 'Marche', natation: 'Natation', nage: 'Natation', muscu: 'Musculation', musculation: 'Musculation' };
let dictee = null, connexionEnCours = null; // { texte, items: [{type, cat|nom, nom, min}] }
function comprendre(texte) {
  const items = [], h = new Date().getHours();
  let repas = h < 11 ? 'matin' : h < 16 ? 'midi' : 'soir', mode = null;
  const medocs = new Set(D.entrees.filter(e => e.cat === 'medoc').map(e => sansAccent(e.nom)).concat(['coginko']));
  const morceaux = texte.replace(/\b(puis|ensuite|apres|après)\b/gi, ',').split(/,|\.|;|\bet\b/i).map(s => s.trim()).filter(Boolean);
  for (let m of morceaux) {
    const s = sansAccent(m);
    if (/petit[- ]?dej|ce matin|au matin/.test(s)) repas = 'matin';
    if (/\bmidi\b|dejeuner|dejeune/.test(s)) repas = 'midi';
    if (/ce soir|\bsoir\b|diner|dine\b/.test(s)) repas = 'soir';
    if (/petit[- ]?dej|ce matin|au matin|\bmidi\b|dejeuner|ce soir|\bsoir\b|diner/.test(s)) mode = 'repas';
    const f = /epuisee|crevee|a plat/.test(s) ? 5 : /tres fatiguee|fatiguee/.test(s) ? 4 : /moyen/.test(s) ? 3 : /en forme|pleine forme|super forme/.test(s) ? 1 : null;
    if (f) { items.push({ type: 'fatigue', n: f, nom: FATIGUE[f - 1][1] }); continue; }
    const sp = Object.keys(SPORTS).find(k => new RegExp('\\b' + k).test(s));
    if (sp || /\bfait (du|de la|de l)\b/.test(s) && !/mange|bu\b/.test(s)) {
      const d = s.match(/(\d+)\s*(min|minute|h\b|heure)/); let min = 30;
      if (d) min = /h|heure/.test(d[2]) ? +d[1] * 60 : +d[1]; else if (/une heure/.test(s)) min = 60; else if (/demi[- ]heure/.test(s)) min = 30;
      const nom = sp ? SPORTS[sp] : joli(nettoyer(m));
      if (nom) items.push({ type: 'sport', nom, min });
      mode = null; continue;
    }
    if (/\b(bu|boire|bois)\b/.test(s)) mode = 'boire';
    else if (/\b(mange|manger|mangeais)\b/.test(s)) mode = 'repas';
    else if (/\b(pris|prendre|medicament|comprime|cachet|gelule)\b/.test(s)) mode = 'medoc';
    const propre = nettoyer(m); if (!propre) continue;
    const p = sansAccent(propre);
    let cat = mode === 'boire' ? 'boire' : mode === 'medoc' ? 'medoc' : repas;
    if (BOISSONS.some(b => p === b || p === b + 's' || p.startsWith(b + ' ') || p.startsWith(b + 's '))) cat = 'boire';
    if (medocs.has(p)) cat = 'medoc';
    items.push({ type: 'entree', cat, nom: joli(propre) });
  }
  return items;
}
function nettoyer(m) {
  const B = '(?=[\\s,.;!?]|$)', A = '(?:^|\\s)';
  const ote = (s, mots) => s.replace(new RegExp(A + '(' + mots + ')' + B, 'gi'), ' ');
  let s = ' ' + m.replace(/[’]/g, "'") + ' ';
  s = ote(s, "ce matin|au petit[- ]d[ée]jeuner|au petit[- ]d[ée]j|petit[- ]d[ée]j(?:euner)?|ce midi|à midi|a midi|au d[ée]jeuner|ce soir|au d[ée]ner|le soir|le matin|aujourd'hui");
  s = ote(s, "j'ai|j ai|je suis|je|on a|aussi|encore|mang[ée]e?s?|bu|pris|fait|manger|boire|prendre|mon|ma|mes|un peu|beaucoup|deux|trois");
  s = s.replace(/(^|\s)(de l'|d'|l')/gi, ' ');
  s = ote(s, "du|de la|des|de|un|une|le|la|les");
  return s.replace(/\s+/g, ' ').trim();
}
window.recevoirDictee = texte => {
  if (!texte) { toast('Je n\'ai rien entendu'); return; }
  dictee = { texte, items: comprendre(texte) };
  if (onglet !== 'jour') onglet = 'jour';
  $('#ecran').scrollTop = 0; dessiner();
};
function carteDictee() {
  if (!dictee) return '';
  const lib = it => it.type === 'sport' ? `🏃‍♀️ Sport : ${esc(it.nom)} (${it.min} min)` : it.type === 'fatigue' ? `🔋 Fatigue : ${esc(it.nom)}` : `${cat(it.cat).e} ${cat(it.cat).nom} : ${esc(it.nom)}`;
  return `<section class="carte dictee"><div class="carte-tete"><div class="pastille" style="background:linear-gradient(135deg,#FF4F8B,#7B5CFF)">🎤</div><h2>J'ai compris</h2></div>
    <p class="phrase">« ${esc(dictee.texte)} »</p>
    ${dictee.items.length ? `<div class="liste">${dictee.items.map((it, i) => `<div class="ligne"><span>${lib(it)}</span><button data-dsuppr="${i}">✕</button></div>`).join('')}</div>` : '<div class="vide">Je n\'ai rien reconnu, réessayez.</div>'}
    <div class="duo-btn"><button class="btn" id="dValider" ${dictee.items.length ? '' : 'disabled'}>Tout ajouter</button><button class="btn gris" id="dAnnuler">Annuler</button></div></section>`;
}
function validerDictee() {
  const t = jour === auj() ? heure() : '12:00';
  dictee.items.forEach(it => {
    if (it.type === 'entree') D.entrees.push({ id: Date.now() + Math.random(), jour, cat: it.cat, nom: it.nom, h: t });
    else if (it.type === 'sport') D.sport.push({ id: Date.now() + Math.random(), jour, nom: it.nom, min: it.min });
    else if (it.type === 'fatigue') D.fatigue[jour] = it.n;
  });
  const n = dictee.items.length; dictee = null; sauver(); dessiner(); toast(`✅ ${n} élément${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''}`);
}

/* ---------- Dessin + évènements ---------- */
function dessiner() {
  const y = $('#ecran').scrollTop;
  $('#cal').innerHTML = calendrier();
  $('#ecran').innerHTML = onglet === 'jour' ? ecranJour() : onglet === 'poids' ? ecranPoids() : onglet === 'bilan' ? ecranBilan() : onglet === 'sport' ? ecranSport() : onglet === 'calendrier' ? ecranCalendrier() : onglet === 'temperature' ? ecranTemperature() : onglet === 'cycle' ? ecranCycle() : onglet === 'soins' ? ecranSoins() : ecranMontre();
  $('#ecran').scrollTop = y;
  document.querySelectorAll('.onglets button').forEach(b => b.classList.toggle('actif', b.dataset.o === onglet));
}
document.querySelector('.onglets').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  onglet = b.dataset.o; $('#ecran').scrollTop = 0; dessiner();
  if ((onglet === 'montre' || onglet === 'bilan' || onglet === 'sport') && window.Sante) Sante.montreLire(365);
});
$('#ecran').addEventListener('click', e => {
  const b = e.target.closest('button,a'); if (!b) return;
  if (b.dataset.j) { jour = aJour(jour, +b.dataset.j); if (jour > auj()) jour = auj(); dessiner(); }
  else if (b.dataset.add) ajouter(b.dataset.add, b.dataset.nom);
  else if (b.dataset.suppr) retirer(+b.dataset.suppr);
  else if (b.dataset.pm) { const i = $('#kg'); const v = parseFloat(i.value.replace(',', '.')) || 60; i.value = (v + +b.dataset.pm).toFixed(1).replace('.', ','); }
  else if (b.id === 'noterPoids') {
    const kg = parseFloat($('#kg').value.replace(',', '.'));
    if (!(kg > 20 && kg < 300)) return toast('Poids à vérifier');
    D.poids = D.poids.filter(p => p.jour !== auj()); D.poids.push({ jour: auj(), kg: Math.round(kg * 10) / 10 }); sauver(); dessiner(); toast('⚖️ Poids noté');
  }
  else if (b.dataset.fat) { const n = +b.dataset.fat; if (D.fatigue[jour] === n) delete D.fatigue[jour]; else D.fatigue[jour] = n; sauver(); dessiner(); }
  else if (b.dataset.courbe) { const k = b.dataset.courbe; bilanVus[k] = !bilanVus[k]; dessiner(); }
  else if (b.id === 'micro') { if (window.Sante && Sante.dicter) Sante.dicter(); else window.recevoirDictee(prompt('Phrase (essai sur ordinateur)') || ''); }
  else if (b.dataset.connect) { connexionEnCours = b.dataset.connect; Sante.connecterAppli(b.dataset.connect); dessiner(); }
  else if (b.dataset.ouvrir) Sante.ouvrirAppli(b.dataset.ouvrir);
  else if (b.id === 'calOuvrir') { calOuvert = true; calMois = jour.slice(0, 7); dessiner(); }
  else if (b.id === 'dValider') validerDictee();
  else if (b.id === 'dAnnuler') { dictee = null; dessiner(); }
  else if (b.dataset.dsuppr) { dictee.items.splice(+b.dataset.dsuppr, 1); dessiner(); }
  else if (b.dataset.sport) { D.sport.push({ id: Date.now() + Math.random(), jour, nom: b.dataset.sport, min: 30 }); sauver(); dessiner(); toast('🏃‍♀️ ' + b.dataset.sport + ' ajouté'); }
  else if (b.dataset.smin) { const s = D.sport.find(x => x.id === +b.dataset.sid); if (s) { s.min = Math.max(5, s.min + +b.dataset.smin); sauver(); dessiner(); } }
  else if (b.dataset.ssuppr) { D.sport = D.sport.filter(x => x.id !== +b.dataset.ssuppr); sauver(); dessiner(); }
  else if (b.dataset.per) { bilanJours = +b.dataset.per; dessiner(); }
  else if (b.dataset.supprpoids) { D.poids = D.poids.filter(p => p.jour !== b.dataset.supprpoids); sauver(); dessiner(); }
  else if (b.id === 'autoriserEcran') Sante.ecranAutoriser();
  else if (b.id === 'autoriser') Sante.montreAutoriser();
  else if (b.id === 'regles') { D.regles = D.regles || []; const i = D.regles.indexOf(jour); if (i >= 0) D.regles.splice(i, 1); else D.regles.push(jour); sauver(); dessiner(); }
  else if (b.id === 'clue') { toast('Choisissez le fichier enregistré depuis Clue'); Sante.importerClue(); }
  else if (b.id === 'rAjout') { const v = $('#rDate').value; if (v && v <= auj()) { D.regles = [...new Set((D.regles || []).concat(v))].sort(); sauver(); dessiner(); toast('🩸 Début des règles noté'); } }
  else if (b.dataset.rsuppr) { D.regles = (D.regles || []).filter(k => k !== b.dataset.rsuppr); sauver(); dessiner(); }
  else if (b.dataset.ctm) { const [a, m] = calTab.split('-').map(Number), d = new Date(a, m - 1 + +b.dataset.ctm, 1); calTab = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; dessiner(); }
  else if (b.dataset.cj2) { calJour = b.dataset.cj2; calFiche = true; dessiner(); }
  else if (b.dataset.cfermer !== undefined) { calFiche = false; dessiner(); }
  else if (b.dataset.cbascule) {
    const k = b.dataset.cbascule, r = joursRegles();
    D.regles = D.regles || []; D.reglesOui = (D.reglesOui || []).filter(x => x !== k); D.reglesNon = (D.reglesNon || []).filter(x => x !== k);
    if (r.has(k)) { if (D.regles.includes(k)) D.regles = D.regles.filter(x => x !== k); else D.reglesNon.push(k); }
    else if (r.has(aJour(k, -1))) D.reglesOui.push(k); else D.regles = [...D.regles, k].sort();
    sauver(); dessiner(); toast(r.has(k) ? 'Règles retirées ce jour' : '🩸 Règles notées');
  }
  else if (b.dataset.cdebut) { const k = b.dataset.cdebut; D.regles = D.regles || []; D.regles = D.regles.includes(k) ? D.regles.filter(x => x !== k) : [...D.regles, k].sort(); D.cycleInfo = Object.assign(D.cycleInfo || {}, { debut: null }); sauver(); dessiner(); }
  else if (b.dataset.cregle) { const k = b.dataset.cregle, r = joursRegles().has(k); D.reglesOui = (D.reglesOui || []).filter(x => x !== k); D.reglesNon = (D.reglesNon || []).filter(x => x !== k); (r ? D.reglesNon : D.reglesOui).push(k); sauver(); dessiner(); }
  else if (b.dataset.cvoir) { jour = b.dataset.cvoir; onglet = 'jour'; $('#ecran').scrollTop = 0; dessiner(); }
  else if (b.dataset.cdr) { D.cycleInfo = D.cycleInfo || {}; D.cycleInfo.regles = Math.max(2, Math.min(10, ((D.cycleInfo.regles) || 5) + +b.dataset.cdr)); sauver(); dessiner(); }  else if (b.dataset.pdur) { poidsDur = +b.dataset.pdur; dessiner(); }
  else if (b.dataset.cyadd) { const k = ($('#cyDate') || {}).value || auj(); if (b.dataset.cyadd === 'r') { D.regles = [...new Set([...(D.regles || []), k])].sort(); toast('🩸 Règles ajoutées'); } else { D.ovuls = [...new Set([...(D.ovuls || []), k])].sort(); toast('🥚 Ovulation ajoutée'); } sauver(); dessiner(); }
  else if (b.dataset.cysup) { const t = b.dataset.cysup[0], k = b.dataset.cysup.slice(1); if (t === 'r') D.regles = (D.regles || []).filter(x => x !== k); else D.ovuls = (D.ovuls || []).filter(x => x !== k); sauver(); dessiner(); }
  else if (b.dataset.soin) { soinVue = b.dataset.soin; dessiner(); }
  else if (b.dataset.tdur) { tempDur = +b.dataset.tdur; dessiner(); }
  else if (b.dataset.aller) { onglet = b.dataset.aller; $('#ecran').scrollTop = 0; dessiner(); }
  else if (b.dataset.nv) { nuitVue = b.dataset.nv; dessiner(); }
  else if (b.dataset.cj || b.dataset.cd) {
    const C = D.cycleInfo = D.cycleInfo || { duree: 28 }, h = hormones(auj());
    if (b.dataset.cd) C.duree = Math.max(20, Math.min(45, (C.duree || 28) + +b.dataset.cd));
    if (b.dataset.cj) { const j = Math.max(1, Math.min(45, (h ? h.j : 0) + +b.dataset.cj)); C.debut = aJour(auj(), -(j - 1)); if ((D.regles || []).length) { D.regles = D.regles.filter(k => k < aJour(auj(), -45) || k === C.debut ? k !== undefined : false); D.regles.push(C.debut); D.regles = [...new Set(D.regles)].sort(); } }
    sauver(); dessiner();
  }
  else if (b.id === 'wConnecter') Sante.withingsConnecter();
  else if (b.id === 'actualiser') { if (Sante.withingsLire) Sante.withingsLire(); Sante.montreLire(365); toast('Lecture de la montre…'); }
  else if (b.id === 'reglages') { e.preventDefault(); Sante.ouvrirHealthConnect(); }
});
$('#ecran').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, i = f.querySelector('input');
  if (f.dataset.sportform) { const n = joli(i.value.trim()); if (n) { D.sport.push({ id: Date.now() + Math.random(), jour, nom: n, min: 30 }); sauver(); dessiner(); } return; }
  ajouter(f.dataset.cat, i.value);
});
window.retour = () => { if (onglet !== 'jour') { onglet = 'jour'; dessiner(); return true; } if (jour !== auj()) { jour = auj(); dessiner(); return true; } return false; };
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && window.Sante) { Sante.montreLire(365); if (Sante.withingsLire) Sante.withingsLire(); } if (!document.hidden && jour !== auj() && onglet === 'jour') dessiner(); });
dessiner();
try { fusion(); sauver(); dessiner(); } catch (e) {}
if (window.Sante) { Sante.montreLire(365); if (Sante.withingsLire) Sante.withingsLire(); }
// Modifier une date de règles / ovulation
$('#ecran').addEventListener('change', e => {
  const i = e.target.closest('[data-cymod]'); if (!i || !i.value) return;
  const t = i.dataset.cymod[0], k = i.dataset.cymod.slice(1), cleL = t === 'r' ? 'regles' : 'ovuls';
  D[cleL] = [...new Set((D[cleL] || []).filter(x => x !== k).concat(i.value))].sort(); sauver(); dessiner(); toast('Date modifiée');
});
// Micro : on peut le déplacer en le faisant glisser ; sa place est gardée
(() => {
  const m = $('#micro'); let dep = null, bouge = false;
  try { const p = JSON.parse(localStorage.getItem('sante-micro')); if (p) { m.style.left = p.x + 'px'; m.style.top = p.y + 'px'; m.style.right = 'auto'; m.style.bottom = 'auto'; } } catch (e) {}
  m.addEventListener('pointerdown', e => { dep = [e.clientX, e.clientY, m.offsetLeft, m.offsetTop]; bouge = false; m.setPointerCapture(e.pointerId); });
  m.addEventListener('pointermove', e => { if (!dep) return; const dx = e.clientX - dep[0], dy = e.clientY - dep[1]; if (!bouge && Math.hypot(dx, dy) < 8) return; bouge = true;
    const x = Math.max(4, Math.min(innerWidth - m.offsetWidth - 4, dep[2] + dx)), y = Math.max(4, Math.min(innerHeight - m.offsetHeight - 70, dep[3] + dy));
    m.style.left = x + 'px'; m.style.top = y + 'px'; m.style.right = 'auto'; m.style.bottom = 'auto'; });
  m.addEventListener('pointerup', () => { if (bouge) localStorage.setItem('sante-micro', JSON.stringify({ x: m.offsetLeft, y: m.offsetTop })); dep = null; });
  m.addEventListener('click', e => { if (bouge) { bouge = false; return; } if (window.Sante && Sante.dicter) Sante.dicter(); else window.recevoirDictee(prompt('Phrase (essai sur ordinateur)') || ''); });
})();
$('#cal').addEventListener('click', e => {
  const b = e.target.closest('button,#calFermer'); if (!b) return;
  if (b.id === 'calFermer') { calOuvert = false; dessiner(); }
  else if (b.dataset.calm) { const [a, m] = calMois.split('-').map(Number), d = new Date(a, m - 1 + +b.dataset.calm, 1); calMois = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; dessiner(); }
  else if (b.dataset.cal) { jour = b.dataset.cal; calOuvert = false; if (onglet !== 'jour' && onglet !== 'sport') onglet = 'jour'; dessiner(); }
});
