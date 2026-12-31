'use strict';
/* Ma Santé — données gardées sur le téléphone (localStorage). */
const CLE = 'sante-v1';
const VERSION = '6.4';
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
// Données des soins, relevées le 31/12/2026
const SOINS = {
 "cheveux": {
  "nom": "Cheveux",
  "e": "💇‍♀️",
  "c": "linear-gradient(135deg,#B56BFF,#FF7FB0)",
  "schemas": [
   {
    "e": "🚿",
    "titre": "Lavage habituel",
    "quand": "1 fois par semaine",
    "etapes": [
     {
      "e": "🫧",
      "g": "Laver les racines",
      "d": "1 noisette, masser 1 minute, rincer à l'eau tiède",
      "p": "figuier"
     },
     {
      "e": "🥣",
      "g": "Adoucir les longueurs",
      "d": "1 noix, jamais aux racines, démêler aux doigts, bien rincer",
      "p": "g2"
     },
     {
      "e": "👕",
      "g": "Essorer",
      "d": "Presser sans frotter",
      "n": "T-shirt en coton"
     },
     {
      "e": "💦",
      "g": "Démêler",
      "d": "Agiter, 3 ou 4 pulvérisations, sans rincer",
      "p": "equave"
     },
     {
      "e": "💧",
      "g": "Réparer les pointes",
      "d": "1 petite noisette, sans rincer",
      "p": "redken"
     },
     {
      "e": "🌀",
      "g": "Dessiner les boucles",
      "d": "À acheter : voir Produits conseillés",
      "n": "Gelée légère"
     },
     {
      "e": "🌬️",
      "g": "Sécher",
      "d": "Froisser vers le haut, ne plus toucher",
      "n": "Air libre ou diffuseur tiède"
     }
    ]
   },
   {
    "e": "💜",
    "titre": "Lavage soin",
    "quand": "1 fois par semaine",
    "etapes": [
     {
      "e": "🌰",
      "g": "Avant de mouiller",
      "d": "3 ou 4 gouttes sur les pointes, 20 minutes",
      "p": "sobio"
     },
     {
      "e": "🫧",
      "g": "Laver les racines",
      "d": "Masser, rincer",
      "p": "figuier"
     },
     {
      "e": "🏺",
      "g": "Masque",
      "d": "2 semaines sur 3 : temps de pose écrit sur le pot",
      "p": "g2"
     },
     {
      "e": "🧱",
      "g": "Ou masque réparateur",
      "d": "1 semaine sur 3, à la place de l'autre masque",
      "p": "pantm"
     },
     {
      "e": "💦",
      "g": "Démêler",
      "d": "3 ou 4 pulvérisations",
      "p": "equave"
     },
     {
      "e": "🌀",
      "g": "Dessiner les boucles",
      "d": "Puis séchage à l'air ou au diffuseur",
      "n": "Gelée légère"
     }
    ]
   },
   {
    "e": "✨",
    "titre": "Entre deux lavages",
    "quand": "2 fois par semaine",
    "etapes": [
     {
      "e": "💦",
      "g": "Réveiller les boucles",
      "d": "3 pulvérisations, froisser avec les mains",
      "p": "g4"
     },
     {
      "e": "🌙",
      "g": "Le soir, pointes sèches",
      "d": "1 goutte",
      "p": "redken"
     },
     {
      "e": "💛",
      "g": "Frisottis",
      "d": "1 seule goutte sur les pointes",
      "p": "keras"
     }
    ]
   },
   {
    "e": "🍃",
    "titre": "Grand nettoyage",
    "quand": "1 fois par mois, quand les boucles sont lourdes",
    "etapes": [
     {
      "e": "🍋",
      "g": "Enlever les dépôts",
      "d": "1 seul shampoing, sur cheveux bien mouillés",
      "p": "plantes"
     },
     {
      "e": "🏺",
      "g": "Masque juste après",
      "d": "Temps de pose écrit sur le pot",
      "p": "g2"
     }
    ]
   }
  ],
  "semaine": [
   [
    "Lun",
    "😌",
    "Repos",
    "#F6F2FA"
   ],
   [
    "Mar",
    "💦",
    "Raviver",
    "#E4F2FF"
   ],
   [
    "Mer",
    "🚿",
    "Lavage",
    "#EFE4FF"
   ],
   [
    "Jeu",
    "😌",
    "Repos",
    "#F6F2FA"
   ],
   [
    "Ven",
    "💦",
    "Raviver",
    "#E4F2FF"
   ],
   [
    "Sam",
    "😌",
    "Repos",
    "#F6F2FA"
   ],
   [
    "Dim",
    "💜",
    "Lavage soin",
    "#FFE6EF"
   ]
  ],
  "regles": [
   "Cheveux très fins : toujours de petites doses, sur les longueurs seulement.",
   "Cheveux poreux : ils absorbent vite et sèchent vite. Eau tiède, jamais très chaude.",
   "Une seule huile, un seul démêlant et un seul masque le même jour.",
   "Sèche-cheveux chaud : spray Franck Provost avant."
  ],
  "conseils": [
   {
    "nom": "Boost Curl, gelée capillaire · Les Secrets de Loly",
    "note": 18.8,
    "pourquoi": "Il manque un produit qui fixe la boucle sans l'alourdir. Une noisette sur cheveux mouillés, froisser.",
    "q": "Les Secrets de Loly Boost Curl gelée",
    "clients": [
     {
      "note": 5.0,
      "nb": 4,
      "site": "Pharmacie des Drakkars"
     }
    ],
    "plus": "Hydrate et dessine les boucles, coiffage plus rapide, composition appréciée.",
    "fins": "Bouclés : hydratation et définition."
   },
   {
    "nom": "Pink Paradise, après-shampoing · Les Secrets de Loly",
    "note": 15.9,
    "pourquoi": "Pour remplacer KeraCare : démêle, sans être un masque. Une noisette suffit.",
    "q": "Les Secrets de Loly Pink Paradise après-shampoing",
    "clients": [
     {
      "note": 5.0,
      "nb": 3,
      "site": "Pharmacie des Drakkars"
     }
    ],
    "plus": "Démêle vite et sans douleur, cheveux très doux."
   },
   {
    "nom": "Shampoing solide cheveux bouclés bio · Avril",
    "note": 19.2,
    "pourquoi": "Quand les shampoings Klorane seront finis.",
    "q": "Avril shampoing solide cheveux bouclés bio",
    "clients": [
     {
      "note": 5.0,
      "nb": 1,
      "site": "Atida"
     }
    ],
    "plus": "Cheveux brillants."
   }
  ],
  "produits": [
   {
    "k": "figuier",
    "type": "Shampoings",
    "nom": "Désaltérant au Figuier de Barbarie",
    "marque": "Klorane",
    "note": 13.8,
    "avis": "oui",
    "pourquoi": "Lave en douceur, hydrate sans alourdir : le shampoing principal.",
    "usage": "1 noisette sur les racines, 1 à 2 fois par semaine.",
    "rem": "Une autre version contient du « Sodium Laureth Sulfate », qui lave plus fort : à vérifier au dos du flacon.",
    "inci": "Water (Aqua), Lauryl Glucoside, Sodium Cocoyl Alaninate, Coco-Betaine, Opuntia Ficus-Indica Stem Extract, Citric Acid, Disodium Phosphate, Ext. Violet 2 (CI 60730), Fragrance (Parfum), Glycerin, Hydroxypropyl Guar Hydroxypropyltrimonium Chloride, Red 33 (CI 17200), Red 40 (CI 16035), Sodium Benzoate",
    "clients": [
     {
      "note": 5.0,
      "nb": 2,
      "site": "Pharmacie des Drakkars"
     }
    ],
    "plus": "Parfum frais, cheveux très doux et brillants, n'alourdit pas.",
    "moins": "Prix jugé élevé par certains ; racines plus vite grasses ou cheveux moins doux pour quelques-uns.",
    "fins": "Ondulés et bouclés (dont sujets aux nœuds) : hydratation sans lourdeur (avis Beauty Crew, Australie)."
   },
   {
    "k": "mangue",
    "type": "Shampoings",
    "nom": "Shampoing à la Mangue",
    "marque": "Klorane",
    "note": 7.3,
    "avis": "oui",
    "pourquoi": "Lave en douceur et nourrit. À alterner avec le Figuier quand les longueurs sont sèches.",
    "usage": "1 noisette sur les racines.",
    "avisRem": "Ancien nom du produit : Mango Butter.",
    "inci": "Water (Aqua), Sodium Cocoyl Isethionate, Decyl Glucoside, Disodium Cocoamphodiacetate, Disodium Laureth Sulfosuccinate, Glycerin, Acrylates Copolymer, Mangifera Indica (Mango) Seed Butter (Mangifera Indica Seed Butter), Tocopherol, Caprylyl Glycol, Ceteareth-60 Myristyl Glycol, Citric Acid, Coco-Glucoside, Fragrance (Parfum), Glyceryl Oleate, Glycol Stearate, Helianthus Annuus (Sunflower) Seed Oil (Helianthus Annuus Seed Oil), Hydrogenated Vegetable Glycerides Citrate, Polyquaternium-22, Sodium Benzoate, Sodium Hydroxide, Trisodium Ethylenediamine Disuccinate, Yellow 5 (CI 19140), Yellow 6 (CI 15985)",
    "clients": [
     {
      "note": 4.7,
      "nb": 78,
      "site": "Lookfantastic (200 ml, version Mango Butter)"
     },
     {
      "note": 5.0,
      "nb": 5,
      "site": "Pharma GDD"
     }
    ],
    "plus": "Odeur de mangue, cheveux secs plus doux, brillants et nourris, sans lourdeur.",
    "moins": "Pas assez hydratant ou sans effet pour certains ; parfum fort.",
    "fins": "Bouclés/ondulés : un avis le trouve moins hydratant qu'espéré, soin sans rinçage encore nécessaire."
   },
   {
    "k": "g1",
    "type": "Shampoings",
    "nom": "Fructis Méthode Boucles, étape 1",
    "marque": "Garnier",
    "note": 7.6,
    "avis": "moy",
    "pourquoi": "Sans sulfate, mais son nettoyant reste fort pour des cheveux poreux. À finir une fois sur trois.",
    "usage": "1 noisette sur les racines, toujours suivi du masque.",
    "avisRem": "Site britannique de la marque : certains clients ont pu recevoir le produit gratuitement.",
    "inci": "Aqua / Water, Sodium C14-16 Olefin Sulfonate, Cocamidopropyl Betaine, Glycerin, Cocamide MIPA, Sodium Chloride, Sodium Benzoate, Sodium Hydroxide, Sodium Lauryl Sulfoacetate, Trethyl Citrate, Parfum / Fragrance, Coco-Betaine, Disodium EDTA, Salicylic Acid, Polyquaternium-10, Polyquaternium-7, Sodium Acetate, Arginine, Propylene Glycol, Citric Acid, Limonene, Linalool, Citronellol, Carvone, Benzyl Alcohol",
    "clients": [
     {
      "note": 4.7,
      "nb": 295,
      "site": "Garnier UK"
     }
    ],
    "plus": "Nettoie sans dessécher ; boucles disciplinées, moins de frisottis ; prix abordable.",
    "moins": "Ondulations aplaties et cheveux ternes pour certains ; présence d'un nettoyant jugé proche d'un sulfate.",
    "fins": "Bouclés : bons retours. Ondulés 2b-2c faciles à alourdir : nettoie bien. Un avis sur cheveux ondulés : boucles aplaties."
   },
   {
    "k": "plantes",
    "type": "Shampoings",
    "nom": "Ultra Doux Détox 5 plantes",
    "marque": "Garnier",
    "note": 12.8,
    "avis": "moy",
    "pourquoi": "Lave fort (sulfates). Utile seulement pour enlever les dépôts.",
    "usage": "1 fois par mois, suivi du masque.",
    "pao": 12,
    "paoSrc": "relevée sur l'emballage par Open Beauty Facts",
    "avisRem": "Note relevée dans un moteur de recherche.",
    "inci": "Aqua/Water, Sodium Laureth Sulfate, Citric Acid, Cocamidopropyl Betaine, Glycerin, Ammonium Hydroxide, Sodium Chloride, Alcohol, Eucalyptus Globulus Leaf Extract, Sodium Benzoate, Sodium Acetate, Sodium Hydroxide, Polyquaternium-10, Salicylic Acid, Maltodextrin, Limonene, Camellia Sinensis Leaf Extract, Lamium Album Flower/Leaf/Stem Extract, Linalool, Isopropyl Alcohol, Aloe Barbadensis Leaf Juice Powder, Lippia Citriodora Leaf Extract, Citrus Limon Fruit Extract / Lemon Fruit Extract, Citral, Potassium Sorbate, Hexylene Glycol, Hexyl Cinnamal, Parfum/Fragrance (Fil C192315/2)",
    "clients": [
     {
      "note": 4.9,
      "nb": 7,
      "site": "Influenster"
     }
    ]
   },
   {
    "k": "fanola",
    "type": "Shampoings",
    "nom": "No Yellow",
    "marque": "Fanola",
    "note": 0.8,
    "avis": "moy",
    "pourquoi": "Seulement en cas de reflets jaunes. Les cheveux poreux prennent vite le violet.",
    "usage": "Gants, 1 minute au plus, bien rincer, puis masque. Toutes les 2 semaines au maximum.",
    "inci": "Aqua (Water), Sodium Laureth Sulfate, Sodium Cocoamphoacetate, Decyl Glucoside, Cocamidopropyl Betaine, Citric Acid, Acid Violet 43, Parfum Extract, Benzyl Alcohol, Triethylene Glycol, Propylene Glycol, Sodium Chloride, Methylchloroisothiazolinone, Methylisothiazolinone, Magnesium Nitrate, Magnesium Chloride, Chlorphenesin, Potassium Metabisulfite",
    "clients": [
     {
      "note": 4.5,
      "nb": 91,
      "site": "Parfumdreams"
     }
    ],
    "plus": "Neutralise bien les reflets jaunes, bon rapport qualité-prix.",
    "moins": "Peut dessécher ; effet qui s'estompe vite pour certains."
   },
   {
    "k": "herbal",
    "type": "Shampoings",
    "nom": "Réparation huile d'argan",
    "marque": "Herbal Essences",
    "note": 8.7,
    "avis": "non",
    "pourquoi": "Lave fort (sulfates) : dessèche les cheveux poreux.",
    "usage": "À donner ou à finir pour laver les brosses.",
    "avisRem": "Version australienne, avis anciens.",
    "inci": "Aqua, Sodium Laureth Sulfate, Sodium Citrate, Cocamidopropyl Betaine, Sodium Xylenesulfonate, Sodium Chloride, Parfum, Sodium Benzoate, Glycerin, Citric Acid, Stearyl Alcohol, Sodium Salicylate, Guar Hydroxypropyltrimonium Chloride, Cetyl Alcohol, Trihydroxystearin, Sodium Hydroxide, Polyquaternium-6, Benzyl Benzoate, Tetrasodium EDTA, Hexyl Cinnamal, Histidine, Limonene, Alpha-Isomethyl Ionone, Coumarin, Argania Spinosa Kernel Oil, Ci 19140, Ci 17200",
    "clients": [
     {
      "note": 3.4,
      "nb": 8,
      "site": "ProductReview.com.au"
     }
    ],
    "plus": "Cheveux plus lisses, brillants ; parfum apprécié par certains.",
    "moins": "Parfum trop fort, pointes pas adoucies, cheveux vite gras."
   },
   {
    "k": "riz",
    "type": "Shampoings",
    "nom": "Ultra Doux Eau de riz & amidon",
    "marque": "Garnier",
    "note": 13.9,
    "avis": "non",
    "pourquoi": "Lissant et sulfate fort : détend les boucles et dessèche.",
    "usage": "À éviter sur des boucles.",
    "avisRem": "Site britannique de la marque : certains clients ont pu recevoir le produit gratuitement.",
    "inci": "Aqua / Water, Ammonium Lauryl Sulfate, Sodium Chloride, Cocamidopropyl Betaine, Sorbitol, Saccharomyces/Rice Ferment Filtrate, Triethyl Citrate, Sodium Hydroxide, Guar Hydroxypropyltrimonium Chloride, Citric Acid, Pentylene Glycol, Sodium Benzoate, Benzoic Acid, Linalool, Parfum / Fragrance",
    "clients": [
     {
      "note": 4.6,
      "nb": 258,
      "site": "Garnier UK"
     },
     {
      "note": 4.0,
      "nb": 2,
      "site": "Auchan"
     }
    ],
    "plus": "Parfum, mousse, rinçage facile, cheveux doux et brillants.",
    "moins": "Dessèche ou laisse un résidu pour quelques-uns ; rares démangeaisons."
   },
   {
    "k": "pantsh",
    "type": "Shampoings",
    "nom": "Smooth & Sleek",
    "marque": "Pantene",
    "note": 0,
    "avis": "non",
    "pourquoi": "Lissant et sulfate fort : le contraire de ce qu'il faut à des boucles poreuses.",
    "usage": "À éviter sur des boucles.",
    "avisRem": "Version nord-américaine.",
    "inci": "Aqua, Sodium Laureth Sulfate, Sodium Citrate, Cocamidopropyl Betaine, Sodium Xylenesulfonate, Sodium Chloride, Stearyl Alcohol, Cocamide MEA, Glycol Distearate, Parfum, Sodium Benzoate, Glycerin, Citric Acid, Cetyl Alcohol, Sodium Salicylate, Guar Hydroxypropyltrimonium Chloride, Hexamethylindanopyran, Trihydroxystearin, Sodium Hydroxide, Panthenol, Polyquaternium-6, Dimethyl Phenethyl Acetate, Tetrasodium EDTA, Hexyl Cinnamal, Histidine, Tetramethyl Acetyloctahydronaphthalenes, Argania Spinosa Kernel Oil",
    "clients": [
     {
      "note": 4.0,
      "nb": 49,
      "site": "ChickAdvisor"
     }
    ],
    "plus": "Cheveux lisses et doux, moins de frisottis, parfum qui dure.",
    "moins": "Peu de mousse, cheveux gras le lendemain pour certains."
   },
   {
    "k": "g2",
    "type": "Après-shampoings et masques",
    "nom": "Masque Méthode Boucles, étape 2",
    "marque": "Garnier Fructis",
    "note": 13.2,
    "avis": "oui",
    "pourquoi": "Hydrate les boucles, sans silicone. Sert aussi d'après-shampoing en petite dose.",
    "usage": "1 noix sur les longueurs, puis rincer.",
    "avisRem": "Site britannique de la marque : certains clients ont pu recevoir le produit gratuitement.",
    "inci": "Aqua/Water, Cetearyl Alcohol, Stearamidopropyl Dimethylamine, Isopropyl Myristate, Cetyl Esters, Helianthus Annuus Seed Oil/Sunflower Seed Oil, Butyrospermum Parkii Butter/Shea Butter, Glycine Soja Oil/Soybean Oil, Glycerin, Arginine, Caprylyl Glycol, Citric Acid, Tartaric Acid, Trideceth-6, Lactic Acid, Sodium Benzoate, Salicylic Acid, Benzyl Alcohol, Methyl-2-Octynoate, Coumarin, Linalool, Citronellol, Parfum/Fragrance",
    "clients": [
     {
      "note": 4.5,
      "nb": 451,
      "site": "Garnier UK"
     }
    ],
    "plus": "Cheveux doux, hydratation qui dure, boucles rebondies sans lourdeur, parfum.",
    "moins": "Texture un peu liquide pour un masque ; composition critiquée par certains.",
    "fins": "Bouclés (dont 3b) et ondulés : douceur et définition."
   },
   {
    "k": "pantm",
    "type": "Après-shampoings et masques",
    "nom": "Keratin Protect Mask",
    "marque": "Pantene",
    "note": 4.3,
    "avis": "moy",
    "pourquoi": "Répare et lisse les longueurs abîmées, mais contient un silicone qui s'accumule.",
    "usage": "1 semaine sur 3, sur les longueurs, bien rincer.",
    "avisRem": "Produit au nom voisin.",
    "inci": "Aqua, Stearyl Alcohol, Bis-Aminopropyl Dimethicone, Behentrimonium Methosulfate, Cetyl Alcohol, Oleic Acid, Isopropyl Alcohol, Parfum, Benzyl Alcohol, Sodium Benzoate, Disodium EDTA, Citric Acid, Panthenol, Polysorbate 20, Hexamethylindanopyran, Dimethyl Phenethyl Acetate, Histidine, Hexyl Cinnamal, Tetramethyl Acetyloctahydronaphthalenes",
    "clients": [
     {
      "note": 4.8,
      "nb": 2,
      "site": "ChickAdvisor"
     }
    ],
    "plus": "Cheveux décolorés ou colorés plus doux, faciles à démêler ; économique à l'usage."
   },
   {
    "k": "keracare",
    "type": "Après-shampoings et masques",
    "nom": "Humecto Creme Conditioner",
    "marque": "KeraCare",
    "note": 0,
    "avis": "moy",
    "pourquoi": "Démêle très bien, mais riche : alourdit les cheveux fins.",
    "usage": "Seulement en cas de gros nœuds, 1 noisette, bien rincer.",
    "inci": "Aqua/Water/Eau, Glycerin, Polyquaternium-37, Dimethicone PEG-7 Isostearate, Propylene Glycol Dicaprylate/Dicaprate, PPG-1 Trideceth-6, Cetearyl Alcohol, PEG-40 Castor Oil, Stearalkonium Chloride, Quaternium-80, Dimethicone, Panthenol, Propylene Glycol, Lamium Album Flower Extract, Pinus Sylvestris Cone Extract, Arctium Lappa Root Extract, Anthemis Nobilis Flower Extract, Rosmarinus Officinalis (Rosemary) Leaf Extract, Hedera Helix (Ivy) Extract, Arnica Montana Flower Extract, Nasturtium Officinale Extract, Allium Sativum (Garlic) Bulb Extract, Calendula Officinalis Flower Extract, Tilia Cordata Flower Extract, Centaurea Cyanus Flower Extract, Chamomilla Recutita (Matricaria) Flower Extract, Hypericum Perforatum Extract, Fragrance/Parfum, Amyl Cinnamal, Benzyl Salicylate, Benzyl Benzoate, Citronellol, Hexyl Cinnamal, Glutaral",
    "clients": [
     {
      "note": 4.5,
      "nb": 38,
      "site": "Lookfantastic (16 oz)"
     }
    ],
    "plus": "Démêle très bien, beaucoup de glisse, cheveux doux et hydratés.",
    "moins": "Peut alourdir ou coller ; sans effet pour quelques-uns.",
    "fins": "Bouclés et épais : démêlage immédiat. Un avis 3b : cheveux restés mousseux et secs."
   },
   {
    "k": "equave",
    "type": "Sans rinçage",
    "nom": "Equave spécial boucles",
    "marque": "Revlon Professional",
    "note": 10.7,
    "avis": "oui",
    "pourquoi": "Léger, sans silicone, démêle et tient la boucle.",
    "usage": "Agiter, 3 ou 4 pulvérisations sur cheveux humides.",
    "avisRem": "Note relevée dans un moteur de recherche.",
    "inci": "Aqua, Undecane, Tridecane, Pvp, Prunus Armeniaca (Apricot) Kernel Oil, Cetrimonium Chloride, Gluconolactone, Lactic Acid, Panthenol, Polyglyceryl-4 Caprate, Polyglyceryl-6 Caprylate, Polyquaternium-16, Polyquaternium-6, Parfum (Fragrance), Linalyl Acetate, Tetramethyl Acetyloctahydronaphthalenes, Sodium Benzoate, Calcium Gluconate, Tocopherol",
    "clients": [
     {
      "note": 4.0,
      "nb": 1,
      "site": "Notino"
     }
    ]
   },
   {
    "k": "redken",
    "type": "Sans rinçage",
    "nom": "Acidic Bonding Concentrate 24/7",
    "marque": "Redken",
    "note": 5.3,
    "avis": "oui",
    "pourquoi": "Fait pour les cheveux abîmés et poreux. Léger pour la plupart des clients.",
    "usage": "1 petite noisette sur les longueurs, jour ou nuit.",
    "rem": "Composition relevée sur un site non officiel : à comparer avec le flacon.",
    "inci": "Aqua/Water/Eau, Isopropyl Myristate, Dimethicone, Triethanolamine, Amodimethicone, Phenoxyethanol, Squalane, Parfum/Fragrance, Carbomer, Polyquaternium-4, Potato Starch Modified, Hydroxypropyl Guar, Citric Acid, Behentrimonium Chloride, Sodium Polyglutamate, Coco-Betaine, Trideceth-6, Isopropyl Alcohol, Sodium Chloride, Cetrimonium Chloride, Limonene, Linalool, Geraniol, Citronellol, Coumarin, Alpha-Isomethyl Ionone",
    "clients": [
     {
      "note": 4.7,
      "nb": 686,
      "site": "Lookfantastic"
     }
    ],
    "plus": "Douceur, moins de frisottis, léger, aide les cheveux colorés ou décolorés.",
    "moins": "Un avis : cheveux paille et casse sur cheveux très décolorés.",
    "fins": "Bouclés : discipline au brushing, très doux. Cheveux fins : un avis négatif (très décolorés) ; dans l'ensemble, n'alourdit pas."
   },
   {
    "k": "g4",
    "type": "Sans rinçage",
    "nom": "Raviveur de boucles, étape 4",
    "marque": "Garnier Fructis",
    "note": 15.3,
    "avis": "oui",
    "pourquoi": "Redonne de l'eau et de la forme entre deux lavages. Trop de produit colle.",
    "usage": "3 pulvérisations, froisser.",
    "rem": "Composition du spray hydratant vendu en France sous le numéro 3 : à comparer avec le flacon.",
    "avisRem": "Site britannique de la marque : certains clients ont pu recevoir le produit gratuitement.",
    "inci": "Aqua / Water, Glycerin, Glucose, Sorbitol, PEG-60 Hydrogenated Castor Oil, Carrageenan, Butyrospermum Parkii Butter / Shea Butter, Sodium Hyaluronate, Sodium Hydroxide, Sucrose, Caprylyl Glycol, Pectin, Linalool, Geraniol, Dimethyl Phenethyl Acetate, Rose Ketones, Alpha-Isomethyl Ionone, Trimethylcyclopentenyl Methylisopentenol, Coumarin, Limonene, Citronellol, Carvone, Benzaldehyde, Benzyl Alcohol, Parfum / Fragrance",
    "clients": [
     {
      "note": 4.6,
      "nb": 172,
      "site": "Garnier UK"
     }
    ],
    "plus": "Léger, hydratant, facile à utiliser, sent bon, redéfinit les boucles.",
    "moins": "Collant ou résidus pour certains ; cheveux alourdis, boucles aplaties, nœuds.",
    "fins": "Bouclés : efficace sur cheveux humides séchés à l'air. Ondulés : avis partagés (collant ou cheveux plats pour certains)."
   },
   {
    "k": "wella",
    "type": "Sans rinçage",
    "nom": "Elements Renewing Leave-in Spray",
    "marque": "Wella",
    "note": 15.4,
    "avis": "moy",
    "pourquoi": "Bien noté, mais l'alcool est son 2e ingrédient : dessèche les cheveux poreux. Fait double emploi avec Equave.",
    "usage": "À la place d'Equave, jamais en plus.",
    "paoSrc": "indiquée par un revendeur",
    "inci": "Aqua/Water/Eau, Alcohol Denat, Cetyl Alcohol, Hydrogenated Ethylhexyl Olivate, Cetrimonium Chloride, Parfum/Fragrance, Tocopheryl Acetate, Hydrogenated Olive Oil Unsaponifiables, Citric Acid, Aloe Barbadensis Leaf Juice, Potassium Sorbate, Sodium Benzoate, Sodium Sulfite",
    "pao": 12,
    "clients": [
     {
      "note": 4.7,
      "nb": 89,
      "site": "Lookfantastic"
     }
    ],
    "plus": "Aide à démêler, léger, cheveux doux.",
    "moins": "Démêlage insuffisant pour certains ; parfum moins aimé."
   },
   {
    "k": "yvesb",
    "type": "Sans rinçage",
    "nom": "Baume disciplinant Réparation",
    "marque": "Yves Rocher",
    "note": 13.7,
    "avis": "moy",
    "pourquoi": "Pour les jours de frisottis, à la place d'Equave.",
    "usage": "1 petite noisette sur cheveux essorés, sans rincer.",
    "avisRem": "Note relevée dans un moteur de recherche.",
    "clients": [
     {
      "note": 4.3,
      "nb": 176,
      "site": "Yves Rocher Canada"
     },
     {
      "note": 4.6,
      "nb": 14,
      "site": "Amazon Espagne"
     }
    ],
    "plus": "Moins de frisottis, aide les cheveux abîmés."
   },
   {
    "k": "provost",
    "type": "Sans rinçage",
    "nom": "Spray Brillance 5-en-1",
    "marque": "Franck Provost",
    "note": 3.5,
    "avis": "moy",
    "pourquoi": "Seulement avant un séchage chaud : protège de la chaleur. Très parfumé.",
    "usage": "3 pulvérisations avant le sèche-cheveux.",
    "inci": "Aqua / Water, Stearyl Alcohol, Linalool, Edta, Sorbitan Oleate, Glycine Soja Oil / Soybean Oil, Candelilla Cera / Candelilla Wax, Behentrimonium Chloride, Eugenol, Sodium Benzoate, Amyl Salicylate, Limonene, Propylene Glycol Dicaprylate/Dicaprate, Propylene Glycol, Isopropyl Alcohol, Caprylyl Glycol, Citric Acid, Tetramethyl Acetyloctahydronaphthalenes, Citronellol, Citrus Aurantium Peel Oil, Quaternium-87, Acetyl Cedrene, Carvone, Polyquaternium-37, Polysorbate 20, Acrylates/Stearyl Methacrylate Copolymer, Polyquaternium-11, Hexyl Cinnamal, Benzyl Salicylate, Benzyl Alcohol, Benzaldehyde, Ppg-1 Trideceth-6, Parfum / Fragrance",
    "clients": [
     {
      "note": 4.0,
      "nb": 1,
      "site": "Atida"
     }
    ],
    "plus": "Bien pour les petits frisottis.",
    "moins": "Brillance jugée insuffisante."
   },
   {
    "k": "sobio",
    "type": "Huiles",
    "nom": "Huile d'amande douce",
    "marque": "So'Bio étic",
    "note": 20,
    "avis": "oui",
    "pourquoi": "Pure et simple. S'utilise avant le lavage pour ne pas alourdir.",
    "usage": "3 ou 4 gouttes sur les pointes sèches, 20 minutes avant le shampoing.",
    "inci": "Prunus Amygdalus Dulcis (Sweet Almond) Oil, Tocopherol, Helianthus Annuus (Sunflower) Seed Oil",
    "clients": [
     {
      "note": 5.0,
      "nb": 1,
      "site": "Auchan"
     }
    ],
    "plus": "Produit bio jugé de qualité."
   },
   {
    "k": "keras",
    "type": "Huiles",
    "nom": "Elixir Ultime, l'huile originale",
    "marque": "Kérastase",
    "note": 9.8,
    "avis": "moy",
    "pourquoi": "Très aimée, mais peut alourdir et regraisser les cheveux fins.",
    "usage": "1 seule goutte sur les pointes sèches.",
    "avisRem": "Petit format de 30 ml.",
    "inci": "Isododecane, Dimethicone, Dimethiconol, Camellia Oleifera Seed Oil, Zea Mays Germ Oil / Corn Germ Oil, Argania Spinosa Kernel Oil, Sclerocarya Birrea Seed Oil, Pentaclethra Macroloba Seed Oil, Caprylic/Capric Triglyceride, Camelina Sativa Seed Oil, Linalool, Alpha-Isomethyl Ionone, Limonene, Coumarin, Benzyl Alcohol, Camellia Japonica Flower Extract, Phyllanthus Emblica Fruit Extract, Tocopherol, Parfum / Fragrance",
    "clients": [
     {
      "note": 4.8,
      "nb": 745,
      "site": "Lookfantastic Irlande (30 ml)"
     }
    ],
    "plus": "Pas collante, lisse, démêle, sent bon.",
    "moins": "Peut être lourde et faire regraisser ; pas plus de brillance pour certains ; prix et petit flacon."
   },
   {
    "k": "fino",
    "type": "Huiles",
    "nom": "Hair Oil Serum Airy Smooth",
    "marque": "Fino",
    "note": 3.2,
    "avis": "non",
    "pourquoi": "Bien notée par les clients, mais surtout des silicones : alourdit les cheveux très fins. Fait double emploi avec Kérastase.",
    "usage": "À garder pour un brushing lisse : 1 demi-pression.",
    "avisRem": "Notes sans commentaires écrits.",
    "inci": "Isododecane, Hydrogenated Polyisobutene, Dimethicone, Dimethiconol, Isopropyl Myristate, Fragrance, C13-16 Isoparaffin, Polysilicone-13, C10-13 Isoparaffin, Squalane, Tocopherol, Phytosteryl/Octyldodecyl Lauroyl Glutamate, Water, Butylene Glycol, Sericin, Potassium Sorbate, Citric Acid, Hydrolyzed Conchiolin Protein, Amodimethicone, PPG-2-Deceth-12, Glycerin, Phenoxyethanol, Lactic Acid",
    "clients": [
     {
      "note": 4.9,
      "nb": 105,
      "site": "Life Pharmacy"
     }
    ]
   },
   {
    "k": "cienrouge",
    "type": "Cuir chevelu",
    "nom": "Sérum fortifiant (rouge)",
    "marque": "Cien Vital Hair",
    "note": 15.8,
    "avis": "moy",
    "pourquoi": "Facultatif : arginine, caféine et biotine pour les racines. Aucun effet sur les longueurs.",
    "usage": "Sur le cuir chevelu, selon le flacon.",
    "clientsTxt": "1 avis écrit positif, sans note",
    "plus": "Un client en est à son deuxième flacon et voit une différence (INCI Beauty, 28/10/2026)."
   },
   {
    "k": "cienviolet",
    "type": "Cuir chevelu",
    "nom": "Sérum Hydra Purifying (violet)",
    "marque": "Cien Vital Hair",
    "note": 11.2,
    "avis": "non",
    "pourquoi": "Fait pour les racines grasses.",
    "usage": "Inutile sans racines grasses.",
    "noteSrc": "moyenne INCI Beauty du shampoing (10,6) et de l'après-shampoing (11,7) de la même gamme. Ce sérum lui-même n'est noté nulle part"
   }
  ]
 },
 "visage": {
  "nom": "Visage",
  "e": "🧖‍♀️",
  "c": "linear-gradient(135deg,#FF9A8B,#FFC46B)",
  "schemas": [
   {
    "e": "🌞",
    "titre": "Le matin",
    "quand": "Tous les jours",
    "etapes": [
     {
      "e": "💧",
      "g": "Rincer",
      "d": "Pas de nettoyant le matin",
      "n": "Eau tiède"
     },
     {
      "e": "🌿",
      "g": "Apaiser",
      "d": "Quelques gouttes",
      "p": "centella"
     },
     {
      "e": "👁️",
      "g": "Contour des yeux",
      "d": "1 goutte pour les deux yeux, tapoter",
      "p": "caf"
     },
     {
      "e": "🍯",
      "g": "Hydrater",
      "d": "1 noisette",
      "p": "mkl"
     },
     {
      "e": "☀️",
      "g": "Protéger",
      "d": "2 doigts de produit, visage et cou",
      "p": "cerave"
     }
    ]
   },
   {
    "e": "🌙",
    "titre": "Le soir",
    "quand": "Tous les jours sauf le mardi",
    "etapes": [
     {
      "e": "🍚",
      "g": "Démaquiller",
      "d": "Sur peau sèche, 30 secondes, ajouter de l'eau, rincer",
      "p": "haru"
     },
     {
      "e": "🫧",
      "g": "Nettoyer",
      "d": "À acheter : voir Produits conseillés",
      "n": "Nettoyant doux"
     },
     {
      "e": "🌿",
      "g": "Apaiser",
      "d": "Quelques gouttes",
      "p": "centella"
     },
     {
      "e": "🍯",
      "g": "Hydrater",
      "d": "1 noisette",
      "p": "mkl"
     }
    ]
   },
   {
    "e": "💜",
    "titre": "Le mardi soir, rétinol",
    "quand": "À commencer après 4 semaines de routine douce sans rougeur",
    "etapes": [
     {
      "e": "🍚",
      "g": "Démaquiller",
      "d": "Puis rincer et bien sécher la peau",
      "p": "haru"
     },
     {
      "e": "🍯",
      "g": "Protéger la peau d'abord",
      "d": "1 noisette, attendre 10 minutes",
      "p": "mkl"
     },
     {
      "e": "🌙",
      "g": "Rétinol par-dessus",
      "d": "1 petit pois, loin des yeux et des lèvres",
      "p": "olay"
     }
    ]
   },
   {
    "e": "🏺",
    "titre": "Le dimanche soir, masque",
    "quand": "Une semaine sur deux, seulement si la peau est calme",
    "etapes": [
     {
      "e": "🍚",
      "g": "Démaquiller",
      "d": "Puis rincer",
      "p": "haru"
     },
     {
      "e": "🏺",
      "g": "Masque",
      "d": "5 minutes, rincer avant qu'il sèche",
      "p": "masque"
     },
     {
      "e": "🌿",
      "g": "Apaiser",
      "d": "Quelques gouttes",
      "p": "centella"
     },
     {
      "e": "🍯",
      "g": "Hydrater",
      "d": "1 noisette",
      "p": "mkl"
     }
    ]
   }
  ],
  "semaine": [
   [
    "Lun",
    "🌿",
    "Douceur",
    "#E3F6EC"
   ],
   [
    "Mar",
    "💜",
    "Rétinol",
    "#EFE4FF"
   ],
   [
    "Mer",
    "🌿",
    "Douceur",
    "#E3F6EC"
   ],
   [
    "Jeu",
    "🌿",
    "Douceur",
    "#E3F6EC"
   ],
   [
    "Ven",
    "🌿",
    "Douceur",
    "#E3F6EC"
   ],
   [
    "Sam",
    "🌿",
    "Douceur",
    "#E3F6EC"
   ],
   [
    "Dim",
    "🏺",
    "Masque",
    "#FFF2D6"
   ]
  ],
  "regles": [
   "Peau normale et fragile : peu de produits, toujours les mêmes.",
   "Un seul produit nouveau à la fois, avec 1 semaine d'écart. Essai de 48 heures au creux du bras avant.",
   "Rétinol : jamais pendant une grossesse, un allaitement ou un projet de grossesse.",
   "SPF 50 tous les matins, même en hiver.",
   "Peau qui brûle, pèle ou rougit : seulement nettoyant doux, Centella et crème pendant 1 semaine.",
   "Rougeurs qui restent : dermatologue."
  ],
  "conseils": [
   {
    "nom": "Toleriane Dermo-nettoyant · La Roche-Posay",
    "note": 16,
    "pourquoi": "Il manque un nettoyant doux après l'huile. Sans savon, fait pour les peaux sensibles.",
    "q": "La Roche-Posay Toleriane dermo-nettoyant",
    "clients": [
     {
      "note": 4.7,
      "nb": 714,
      "site": "Lookfantastic (UK, 400 ml)"
     },
     {
      "note": 4.6,
      "nb": 354,
      "site": "Lookfantastic (UK, 200 ml)"
     }
    ],
    "plus": "Très doux, convient aux peaux sensibles et sèches, ne tiraille pas.",
    "moins": "Démaquillage parfois incomplet."
   },
   {
    "nom": "Toleriane Sensitive Fluide · La Roche-Posay",
    "note": 16.3,
    "pourquoi": "Hydratant pour peau sensible, sans parfum. À prendre si la crème MKL pique ou quand elle est finie.",
    "q": "La Roche-Posay Toleriane Sensitive Fluide 40 ml",
    "clients": [
     {
      "note": 4.6,
      "nb": 401,
      "site": "Dermstore (USA)"
     },
     {
      "note": 4.5,
      "nb": 39,
      "site": "Lookfantastic Irlande"
     }
    ]
   },
   {
    "nom": "Crème lavante hydratante · CeraVe",
    "note": 11.6,
    "pourquoi": "L'autre choix possible, avec des céramides. Un seul des deux suffit.",
    "q": "CeraVe crème lavante hydratante",
    "clients": [
     {
      "note": 4.6,
      "nb": 930,
      "site": "Lookfantastic (UK, 236 ml)"
     },
     {
      "note": 4.8,
      "nb": 575,
      "site": "Lookfantastic (UK, 473 ml)"
     }
    ],
    "plus": "Douce, hydratante, ne tiraille pas, bon rapport qualité-prix.",
    "moins": "Ne mousse pas ; maquillage tenace mal retiré ; jugée desséchante par quelques-uns."
   }
  ],
  "produits": [
   {
    "k": "haru",
    "type": "Nettoyer",
    "nom": "Black Rice Moisture Cleansing Oil",
    "marque": "Haruharu Wonder",
    "note": 17.7,
    "avis": "oui",
    "pourquoi": "Démaquille et enlève la crème solaire en douceur, sans parfum.",
    "usage": "Le soir sur peau sèche, masser 30 secondes, ajouter de l'eau, rincer.",
    "paoSrc": "indiquée par un revendeur",
    "avisRem": "Note relevée dans un moteur de recherche.",
    "inci": "Oryza Sativa (Rice) Bran Oil, Caprylic/Capric Triglyceride, Helianthus Annuus (Sunflower) Seed Oil, Olea Europaea (Olive) Fruit Oil, Sorbeth-30 Tetraoleate, Simmondsia Chinensis (Jojoba) Seed Oil, Macadamia Integrifolia Seed Oil, Tocopherol, Ethylhexylglycerin",
    "pao": 12,
    "clients": [
     {
      "note": 4.6,
      "nb": 27,
      "site": "Soko Glam (USA)"
     },
     {
      "note": 4.5,
      "nb": 11,
      "site": "TikTok Shop (vendeur iHerb)"
     },
     {
      "note": 3.3,
      "nb": 4,
      "site": "Walmart (USA)"
     }
    ],
    "plus": "Douce, sans parfum, retire maquillage et crème solaire, se rince bien.",
    "moins": "Un peu d'huile autour de la pompe ; un avis signale une brûlure à l'œil."
   },
   {
    "k": "demaq",
    "type": "Nettoyer",
    "nom": "Démaquillant express yeux waterproof",
    "marque": "Cien",
    "note": 17.1,
    "avis": "moy",
    "pourquoi": "Seulement avec un mascara waterproof. Sinon l'huile Haruharu suffit.",
    "usage": "Agiter, coton posé 10 secondes sur l'œil fermé, sans frotter.",
    "noteSrc": "note INCI Beauty du « bi-phasé waterproof » Cien, version proche",
    "avisRem": "Version exacte non confirmée. Note relevée dans un moteur de recherche.",
    "inci": "Aqua, Ethylhexyl stearate, Isopropyl palmitate, 1,2-hexanediol, Panthenol, Dodecane, Helianthus annuus hybrid oil, Levulinic acid, Glycerin, Sodium levulinate, Methylpropanediol, Phenylpropanol, Caprylyl glycol, Sodium chloride, Sodium hydroxide, Citric acid, Ci 61565, Ci 60725",
    "clients": [
     {
      "note": 3.7,
      "nb": 14,
      "site": "We Are Eves"
     }
    ],
    "plus": "Très bon marché, retire le waterproof sans frotter.",
    "moins": "Un peu huileux."
   },
   {
    "k": "tonic",
    "type": "Exfolier",
    "nom": "Lotion tonifiante EGCG, AHA et PHA",
    "marque": "Cien",
    "note": 18.3,
    "avis": "non",
    "pourquoi": "Acides exfoliants : trop fort pour une peau fragile, surtout avec un rétinol dans la semaine.",
    "usage": "À ne pas utiliser pour le moment.",
    "al": [
     [
      "Acides exfoliants (AHA, PHA)",
      "Annoncés sur l'étiquette. Pas le même soir que le rétinol, SPF 50 le lendemain.",
      "o"
     ]
    ],
    "avisRem": "Nom italien un peu différent du flacon.",
    "clients": [
     {
      "note": 3.5,
      "nb": 1,
      "site": "test du site italien Business Online (7/10)"
     }
    ],
    "plus": "Peau plus lisse et uniforme, pas de brûlure.",
    "moins": "Rougeurs chez un ami à la peau réactive ; quantité d'acides non indiquée."
   },
   {
    "k": "masque",
    "type": "Exfolier",
    "nom": "Masque argile rose Exotic Coconut",
    "marque": "Cien",
    "note": 17.2,
    "avis": "oui",
    "pourquoi": "Nettoie les pores, 1 dimanche sur 2. L'argile dessèche si elle reste trop longtemps.",
    "usage": "5 minutes, rincer avant que l'argile craquelle.",
    "pao": 12,
    "paoSrc": "lue par une blogueuse sur ce masque",
    "rem": "Composition de la version « Pure Coconut » (2021) : à comparer avec le pot.",
    "inci": "Aqua, Talc, Glycerin, Caprylic/capric triglyceride, Cetearyl alcohol, Montmorillonite, Polyglyceryl-3 dicitrate/stearate, Glyceryl stearate, Pentaerythrityl distearate, Illite, Cocos nucifera oil, Distarch phosphate, Panthenol, Caprylyl glycol, Parfum, Xanthan gum, Kaolin, Ethylhexylglycerin, Allantoin, Hydroxyacetophenone, Alcohol, Rosa canina fruit extract, Ci 77491, Camellia sinensis leaf extract",
    "clients": [
     {
      "note": 5.0,
      "nb": 1,
      "site": "client Lidl, 10/10 pour toute la gamme"
     }
    ]
   },
   {
    "k": "gommage",
    "type": "Exfolier",
    "nom": "Gommage café Exotic Coconut",
    "marque": "Cien",
    "note": 18.5,
    "avis": "non",
    "pourquoi": "Grains et alcool : trop agressif pour un visage fragile. À garder pour le corps.",
    "usage": "Sur les jambes et les bras, 1 fois par semaine.",
    "noteSrc": "note INCI Beauty du gommage Cien « Café & Coco », version proche",
    "rem": "Composition de la version « Pure Coconut » : à comparer avec le tube.",
    "inci": "Aqua, Alcohol, Glyceryl stearate SE, Glycerin, Coffea arabica seed powder, Hydrated silica, Coco-glucoside, Butyrospermum parkii butter, Cocos nucifera oil, Persea gratissima oil, Panthenol, Parfum, Prunus amygdalus dulcis oil, Levulinic acid, Xanthan gum, Sodium hydroxide, Palmitic acid, Stearic acid, Tocopherol, Sodium levulinate, Glycine soja oil, Tocopheryl acetate, Helianthus annuus seed oil, Rosa canina fruit extract, Ci 77499, Camellia sinensis leaf extract, Ci 77492",
    "clients": [
     {
      "note": 5.0,
      "nb": 1,
      "site": "client Lidl, 10/10 pour toute la gamme"
     }
    ]
   },
   {
    "k": "glow",
    "type": "Sérums",
    "nom": "Glow Energie C+, sérum activateur éclat",
    "marque": "Yves Rocher",
    "note": 14.4,
    "avis": "moy",
    "pourquoi": "Parfumé : des clients le déconseillent aux peaux sensibles. Centella passe avant.",
    "usage": "1 matin sur 3 au plus, à la place de Centella, si la peau est calme.",
    "avisRem": "Nombre d'avis non trouvé. Note relevée dans un moteur de recherche.",
    "inci": "Aqua, Coco-caprylate/caprate, Glycerin, Diglycerin, Pentylene glycol, Undecane, C10-18 triglycerides, Sodium ascorbyl phosphate, Carpobrotus edulis extract, Tropaeolum majus flower/leaf/stem extract, Parfum, Arachidyl alcohol, Tridecane, Hydroxyacetophenone, Polyacrylate crosspolymer-6, Inositol, Betaine, Behenyl alcohol, Ethylhexylglycerin, Methyl glucose sesquistearate, Arachidyl glucoside, Citric acid, Sclerotium gum, Sodium stearoyl glutamate, Xanthan gum, Tetramethyl acetyloctahydronaphthalenes, Maris aqua, Trisodium ethylenediamine disuccinate, Tocopherol, Helianthus annuus seed oil, Dimethyl phenethyl acetate, Aphloia theiformis leaf extract, Capsanthin/capsorubin, 1,2-hexanediol, Caprylyl glycol, Tetraselmis suecica extract, Potassium sorbate",
    "clients": [
     {
      "note": 4.2,
      "nb": null,
      "site": "Yves Rocher Suisse"
     }
    ],
    "plus": "Éclat progressif, texture légère, odeur discrète.",
    "moins": "Pas adapté aux peaux sensibles (vitamine C, AHA, parfum) ; effet subtil."
   },
   {
    "k": "centella",
    "type": "Sérums",
    "nom": "Madagascar Centella Probio-Cica",
    "marque": "SKIN1004",
    "note": 12.5,
    "avis": "oui",
    "pourquoi": "Apaise et répare : le sérum principal d'une peau fragile.",
    "usage": "Quelques gouttes sur peau propre.",
    "paoSrc": "indiquée par un site tiers",
    "avisRem": "Certains avis viennent d'échantillons gratuits.",
    "inci": "Centella Asiatica Extract, Butylene Glycol, Glycerin, Water, Propanediol, Caprylic/Capric Triglyceride, Niacinamide, Lactobacillus/Centella Asiatica Extract Ferment Filtrate, 1,2-Hexanediol, Dipropylene Glycol, Polyglyceryl-3 Distearate, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, C14-22 Alcohols, Arginine, Hydrogenated Lecithin, Betaine, Allantoin, Panthenol, Hydroxystearic Acid, Ethylhexylglycerin, Hydroxyethyl Acrylate/Sodium Acryloyldimethyl Taurate Copolymer, Glyceryl Stearate Citrate, Sodium Polyacrylate, Adenosine, C12-20 Alkyl Glucoside, Cetearyl Alcohol, Xanthan Gum, Macadamia Ternifolia Seed Oil, Sodium Phytate, Sodium Hyaluronate, Stearic Acid, Ceramide, Glyceryl Acrylate/Acrylic Acid Copolymer, Sorbitan Isostearate, Polyglyceryl-10 Myristate, Madecassic Acid, Asiaticoside, Phytosphingosine, Asiatic Acid, Sucrose Distearate, Polyglutamic Acid, Glucose, Lauric Acid, Phytosterols",
    "pao": 12,
    "clients": [
     {
      "note": 4.8,
      "nb": 1737,
      "site": "Walmart (USA, 95 ml)"
     },
     {
      "note": 4.7,
      "nb": 60,
      "site": "Ulta (USA)"
     }
    ],
    "plus": "Apaise, texture légère ou crémeuse non collante.",
    "moins": "Picotements ou tiraillements chez certains ; pas assez hydratant pour les peaux sèches."
   },
   {
    "k": "caf",
    "type": "Sérums",
    "nom": "Caffeine Solution 5% + EGCG",
    "marque": "The Ordinary",
    "note": 12.8,
    "avis": "oui",
    "pourquoi": "Pour les poches. À arrêter si le contour des yeux pique.",
    "usage": "1 goutte pour les deux yeux, matin ou soir. À garder au réfrigérateur.",
    "pao": 12,
    "paoSrc": "relevée sur l'emballage par Open Beauty Facts",
    "inci": "Aqua (Water), Caffeine, Maltodextrin, Glycerin, Propanediol, Epigallocatechin Gallatyl Glucoside, Gallyl Glucoside, Hyaluronic Acid, Oxidized Glutathione, Melanin, Glycine Soja (Soybean) Seed Extract, Pentylene Glycol, Hydroxyethylcellulose, Polyacrylate Crosspolymer-6, Xanthan Gum, Lactic Acid, Dehydroacetic Acid, Trisodium Ethylenediamine Disuccinate, Propyl Gallate, Dimethyl Isosorbide, Benzylalcohol, 1,2-Hexanediol, Ethylhexylglycerin, Phenoxyethanol, Caprylyl Glycol",
    "clients": [
     {
      "note": 4.3,
      "nb": 2382,
      "site": "Lookfantastic (UK)"
     },
     {
      "note": 4.3,
      "nb": 1844,
      "site": "Sephora (UK)"
     }
    ],
    "plus": "Pénètre vite, frais, réduit les poches chez certains, pas cher.",
    "moins": "Résultats inégaux, peu d'effet sur les cernes ; sécheresse ou irritation parfois."
   },
   {
    "k": "olay",
    "type": "Rétinol",
    "nom": "Retinol24 Night Cream",
    "marque": "Olay",
    "note": 2.5,
    "avis": "moy",
    "pourquoi": "Le plus doux des deux rétinols. Après 4 semaines de routine douce, 1 soir par semaine.",
    "usage": "1 petit pois, par-dessus la crème hydratante.",
    "rem": "Composition d'une version britannique sans parfum : à comparer avec le pot.",
    "avisRem": "Version américaine ; une partie des avis vient de promotions.",
    "inci": "Aqua, Dimethicone, Glycerin, Distarch Phosphate, Dimethicone Crosspolymer, Retinol, Retinyl Propionate, Tocopheryl Acetate, Caprylic/Capric Triglyceride, Niacinamide, Carnosine, Hydroxyacetophenone, Bht, Dimethiconol, Laureth-4, Laureth-7, Disodium EDTA, Polyacrylamide, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Ammonium Polyacrylate, Titanium Dioxide, C13-14 Alkane, Sodium Sulfite, Phenoxyethanol",
    "clients": [
     {
      "note": 4.7,
      "nb": 6280,
      "site": "Target (USA)"
     },
     {
      "note": 4.7,
      "nb": 5265,
      "site": "Sam's Club (USA)"
     }
    ],
    "plus": "Peau plus douce et hydratée, texture qui pénètre vite, sans parfum.",
    "moins": "Peluche parfois ; quelques cas de rougeurs, brûlure ou fini gras."
   },
   {
    "k": "ret1",
    "type": "Rétinol",
    "nom": "Retinol 1% in Squalane",
    "marque": "The Ordinary",
    "note": 14.6,
    "avis": "non",
    "pourquoi": "Dose très forte : la limite européenne pour le visage est maintenant de 0,3 %. La marque le déconseille en cas de grossesse ou d'allaitement.",
    "usage": "À ne pas utiliser en même temps qu'Olay.",
    "paoSrc": "donnée par la marque, au réfrigérateur",
    "inci": "Squalane, Caprylic/Capric Triglyceride, Simmondsia Chinensis (Jojoba) Seed Oil, Retinol, Solanum Lycopersicum (Tomato) Fruit Extract, Rosmarinus Officinalis (Rosemary) Leaf Extract, Hydroxymethoxyphenyl Decanone, Bht",
    "pao": 3,
    "clients": [
     {
      "note": 4.5,
      "nb": 1015,
      "site": "Lookfantastic (UK)"
     },
     {
      "note": 4.5,
      "nb": 856,
      "site": "Cult Beauty (UK)"
     }
    ],
    "plus": "Bon rapport qualité-prix, doux, texture légère.",
    "moins": "Irritation possible, texture liquide lente à pénétrer, résultats pas toujours visibles."
   },
   {
    "k": "mkl",
    "type": "Hydrater et protéger",
    "nom": "Crème régénérante redensifiante",
    "marque": "MKL Green Nature",
    "note": 12.6,
    "avis": "oui",
    "pourquoi": "Annoncée pour peaux sensibles, normales à sèches, mais parfumée : à garder seulement si elle ne pique pas.",
    "usage": "1 noisette matin et soir.",
    "inci": "Aqua (Water), Helianthus Annuus (Sunflower) Seed Oil, Octyldodecanol, Glycerin, Myristyl Myristate, Cetearyl Alcohol, Butyrospermum Parkii (Shea) Butter, Silybum Marianum Seed Oil, Sodium Hyaluronate, Royal Jelly Extract, Mel Extract (Honey Extract), Aloe Barbadensis Leaf Juice Powder, Parfum (Fragrance), Xanthan Gum, Caprylyl Glycol, Cetearyl Glucoside, Cera Alba (Beeswax), Sodium Stearoyl Glutamate, Tocopherol, Citric Acid, Hexamethylindanopyran, Tetramethyl Acetyloctahydronaphthalenes, Coumarin, Trimethylcyclopentenyl Methylisopentenol, Benzaldehyde",
    "clients": [
     {
      "note": 5.0,
      "nb": 2,
      "site": "Atida"
     }
    ],
    "plus": "Agréable, utilisée en crème de nuit."
   },
   {
    "k": "cerave",
    "type": "Hydrater et protéger",
    "nom": "Fluide invisible toucher sec SPF 50+",
    "marque": "CeraVe",
    "note": 8.8,
    "avis": "oui",
    "pourquoi": "Indispensable le matin. Contient beaucoup d'alcool : à changer si elle pique ou dessèche.",
    "usage": "Tous les matins, 2 doigts de produit, en dernier.",
    "avisRem": "Home Tester Club : des testeurs qui ont pu recevoir le produit. Note relevée dans un moteur de recherche.",
    "inci": "Aqua / Water, Alcohol Denat, Diisopropyl Sebacate, Dicaprylyl Carbonate, Bis-Ethylhexyloxyphenol Methoxyphenyl Triazine, Ethylhexyl Triazone, Butyl Methoxydibenzoylmethane, Isopropyl Myristate, Glycerin, Niacinamide, Silica, Propylene Glycol Dicaprylate/Dicaprate, Tocopherol, Potassium Cetyl Phosphate, Copernicia Cerifera Cera / Carnauba Wax, Diethylamino Hydroxybenzoyl Hexyl Benzoate, Stearic Acid, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Glyceryl Stearate, Triethanolamine, Cetearyl Alcohol, Behentrimonium Methosulfate, Triethyl Citrate, Silica Silylate, Sodium Lauroyl Lactylate, Myristic Acid, Perlite, Cholesterol, Palmitic Acid, Chlorphenesin, Hydroxyacetophenone, Citric Acid, Caprylyl Glycol, Trisodium Ethylenediamine Disuccinate, Xanthan Gum, Phytosphingosine, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Benzoic Acid, PEG-100 Stearate",
    "clients": [
     {
      "note": 4.8,
      "nb": 197,
      "site": "Home Tester Club"
     },
     {
      "note": 4.8,
      "nb": 193,
      "site": "Nocibé"
     }
    ],
    "plus": "Pas de traces blanches, toucher sec, bonne base de maquillage.",
    "moins": "Effet matifiant jugé insuffisant par certains."
   },
   {
    "k": "clarins",
    "type": "Corps",
    "nom": "Body Firming, crème lift-fermeté",
    "marque": "Clarins",
    "note": 14.2,
    "avis": "non",
    "pourquoi": "Crème pour le corps, pas pour le visage.",
    "usage": "Sur le corps, matin ou soir, en massant.",
    "avisRem": "Version américaine, nom un peu différent. Note relevée dans un moteur de recherche.",
    "inci": "Aqua, Cocoglycerides, Butyrospermum parkii butter, Coco-caprylate/caprate, Propanediol, C14-22 alcohols, Cetearyl alcohol, Glycerin, 1,2-hexanediol, C12-20 alkyl glucoside, Cetearyl glucoside, Glyceryl caprylate, Parfum, Potassium cetyl phosphate, Acrylates/c10-30 alkyl acrylate crosspolymer, Ethylhexylglycerin, Tocopheryl acetate, Aloe barbadensis leaf juice powder, Disodium edta, Sodium hydroxide, Actinidia chinensis fruit extract, Betaine, Sorbitol, Petasites hybridus leaf extract, Mitracarpus scaber extract",
    "clients": [
     {
      "note": 4.4,
      "nb": 169,
      "site": "Macy's (USA)"
     },
     {
      "note": 4.1,
      "nb": 26,
      "site": "Landys Chemist (UK)"
     }
    ],
    "plus": "Texture, parfum et hydratation.",
    "moins": "Prix élevé ; raffermissement pas toujours visible."
   }
  ]
 },
 "complements": {
  "nom": "Compléments alimentaires",
  "e": "💊",
  "c": "linear-gradient(135deg,#5CC6A0,#6FA8FF)",
  "complement": true,
  "schemas": [
   {
    "e": "🌞",
    "titre": "Au petit-déjeuner",
    "quand": "Tous les jours pendant la cure",
    "etapes": [
     {
      "e": "🟠",
      "g": "Vitamines",
      "d": "2 gélules, grand verre d'eau",
      "p": "multi"
     },
     {
      "e": "💧",
      "g": "Vitamine D",
      "d": "1 goutte, avec un aliment gras",
      "p": "d3k2"
     }
    ]
   },
   {
    "e": "🌙",
    "titre": "Au dîner",
    "quand": "Tous les jours pendant la cure",
    "etapes": [
     {
      "e": "🔵",
      "g": "Magnésium",
      "d": "1 gélule avec les multivitamines, 2 gélules sans elles",
      "p": "magnesium"
     }
    ]
   },
   {
    "e": "🩸",
    "titre": "Seulement en cas de manque de fer",
    "quand": "Après une prise de sang et l'avis d'un médecin",
    "etapes": [
     {
      "e": "🟤",
      "g": "Fer",
      "d": "1 gélule avec un jus d'orange",
      "p": "fer"
     },
     {
      "e": "⏱️",
      "g": "Attendre 2 heures",
      "d": "Ils empêchent le fer de passer",
      "n": "Thé, café, laitages, zinc et multivitamines"
     }
    ]
   },
   {
    "e": "🔁",
    "titre": "Après la cure de multivitamines",
    "quand": "L'une après l'autre, jamais ensemble",
    "etapes": [
     {
      "e": "🟠",
      "g": "D'abord",
      "d": "1 mois par sachet",
      "p": "multi"
     },
     {
      "e": "💇‍♀️",
      "g": "Ensuite, au choix",
      "d": "1 gélule par jour, au déjeuner",
      "p": "biotine"
     }
    ]
   }
  ],
  "bilan": [
   [
    "Magnésium",
    425,
    250,
    "mg",
    "300 (Nutrimea) + 125 (multivitamines)"
   ],
   [
    "Zinc",
    20,
    25,
    "mg",
    "10 (biotine) + 10 (multivitamines), sans compter les repas"
   ],
   [
    "Fer",
    25,
    40,
    "mg",
    "25 (Solgar)"
   ],
   [
    "Sélénium",
    105,
    255,
    "µg",
    "50 (biotine) + 55 (multivitamines)"
   ],
   [
    "Vitamine B6",
    2.8,
    12,
    "mg",
    "1,4 (Nutrimea) + 1,4 (multivitamines)"
   ],
   [
    "Vitamine D",
    17.5,
    100,
    "µg",
    "12,5 (gouttes) + 5 (multivitamines)"
   ]
  ],
  "regles": [
   "Biotine et multivitamines ensemble : zinc et sélénium en double.",
   "Avant une prise de sang : prévenir le laboratoire, la biotine peut fausser des résultats.",
   "Grossesse, projet de grossesse ou allaitement : pas de multivitamines Novoma (vitamine A), avis médical pour le reste.",
   "Traitement en cours : demander au pharmacien avant de commencer, surtout pour un anticoagulant."
  ],
  "produits": [
   {
    "k": "multi",
    "type": "Vitamines",
    "nom": "Multivitamines, 15 nutriments",
    "marque": "Essentials by Novoma",
    "note": 17.0,
    "avis": "oui",
    "pourquoi": "La base : 15 nutriments, sans dose excessive.",
    "usage": "2 gélules par jour avec un grand verre d'eau. Cure de 3 mois conseillée par la marque.",
    "al": [
     [
      "Vitamine A",
      "Déconseillé par la marque en cas de grossesse, de projet de grossesse, d'allaitement ou de ménopause.",
      "r"
     ],
     [
      "Biotine",
      "Peut fausser certaines prises de sang : prévenir le laboratoire.",
      "o"
     ],
     [
      "Zinc et sélénium",
      "En double avec la Biotine Novoma.",
      "o"
     ]
    ],
    "inci": "Complexe bisglycinate de magnésium (80% bisglycinate de magnésium, 20% oxyde de magnésium), gélule végétale (hydroxypropylméthylcellulose), acide L-ascorbique, acétate de D-alpha-tocophéryle, bisglycinate de zinc, acide folique, nicotinamide, L-sélénométhionine, D-pantothénate de calcium, acétate de rétinyle, D-biotine, cyanocobalamine, pyridoxal 5'-phosphate, cholécalciférol (lichen), riboflavine, chlorhydrate de thiamine",
    "noteSrc": "note estimée par Claude, aucune n'est publiée : forme des ingrédients 6,5/8, dose 5,5/6, additifs 3/3, clarté de l'étiquette 2/3",
    "nutri": [
     [
      "Magnésium",
      "125 mg",
      "33 %"
     ],
     [
      "Vitamine C",
      "80 mg",
      "100 %"
     ],
     [
      "Niacine (B3)",
      "16 mg",
      "100 %"
     ],
     [
      "Vitamine E",
      "12 mg",
      "100 %"
     ],
     [
      "Sélénium",
      "55 µg",
      "100 %"
     ],
     [
      "Zinc",
      "10 mg",
      "100 %"
     ],
     [
      "Acide pantothénique (B5)",
      "6 mg",
      "100 %"
     ],
     [
      "Vitamine B6",
      "1,4 mg",
      "100 %"
     ],
     [
      "Vitamine B2",
      "1,4 mg",
      "100 %"
     ],
     [
      "Vitamine B1",
      "1,1 mg",
      "100 %"
     ],
     [
      "Vitamine A",
      "800 µg",
      "100 %"
     ],
     [
      "Acide folique (B9)",
      "200 µg",
      "100 %"
     ],
     [
      "Biotine",
      "50 µg",
      "100 %"
     ],
     [
      "Vitamine D",
      "5 µg",
      "100 %"
     ],
     [
      "Vitamine B12",
      "2,5 µg",
      "100 %"
     ]
    ],
    "allerg": "La marque ne publie pas de liste d'allergènes.",
    "clients": [
     {
      "note": 4.5,
      "nb": 1246,
      "site": "Amazon, repris par les-calories.com"
     }
    ]
   },
   {
    "k": "biotine",
    "type": "Vitamines",
    "nom": "Biotine 450 µg, sélénium et zinc",
    "marque": "Essentials by Novoma",
    "note": 16.8,
    "avis": "moy",
    "pourquoi": "Utile surtout en cas de carence, ce qui est rare. Jamais en même temps que les multivitamines.",
    "usage": "1 gélule par jour au repas.",
    "al": [
     [
      "Biotine",
      "Peut fausser certaines prises de sang (thyroïde, cœur) : prévenir le laboratoire. Alerte de l'ANSM.",
      "r"
     ],
     [
      "Zinc et sélénium",
      "En double avec les multivitamines.",
      "o"
     ],
     [
      "Farine de coco",
      "Présente dans les ingrédients.",
      "j"
     ]
    ],
    "inci": "Amidon de riz, gomme d'acacia, gélule végétale (agent d'enrobage : hydroxypropylméthylcellulose), bisglycinate de zinc, farine de coco, L-sélénométhionine, D-biotine",
    "noteSrc": "note 4,2/5 du test les-calories.com, site à liens commerciaux",
    "nutri": [
     [
      "Biotine",
      "450 µg",
      "900 %"
     ],
     [
      "Zinc",
      "10 mg",
      "100 %"
     ],
     [
      "Sélénium",
      "50 µg",
      "91 %"
     ]
    ],
    "allerg": "Contient de la farine de coco.",
    "clients": [
     {
      "note": 4.4,
      "nb": 3632,
      "site": "Amazon, repris par les-calories.com"
     }
    ]
   },
   {
    "k": "d3k2",
    "type": "Vitamines",
    "nom": "Vitamine D3 + K2 kids",
    "marque": "Gloryfeel",
    "note": 17.5,
    "avis": "oui",
    "pourquoi": "Version enfants, mais 1 goutte (500 UI) convient aussi à un adulte, surtout en hiver.",
    "usage": "1 goutte par jour. Ne pas ajouter un autre produit avec de la vitamine D.",
    "al": [
     [
      "Vitamine K2",
      "Diminue l'effet des anticoagulants AVK : interdit sans avis médical.",
      "r"
     ],
     [
      "Vitamine D",
      "La marque demande l'avis d'un médecin, surtout pour une prise longue.",
      "o"
     ]
    ],
    "inci": "Huile de coco (huile MCT), vitamine D (cholécalciférol issu de lichen), vitamine K2 (ménaquinone-7, 99,7+% all-trans, K2VITAL)",
    "noteSrc": "note estimée par Claude, aucune n'est publiée : forme des ingrédients 8/8, dose 4,5/6, additifs 3/3, clarté de l'étiquette 2/3",
    "nutri": [
     [
      "Vitamine D3",
      "12,5 µg (500 UI) = 1 goutte",
      "250 %"
     ],
     [
      "Vitamine K2",
      "25 µg = 1 goutte",
      "30 %"
     ]
    ],
    "allerg": "Huile de coco. Annoncé sans gluten ni lactose.",
    "avisRem": "Même marque, mais gouttes pour adultes. Note relevée dans un moteur de recherche.",
    "clients": [
     {
      "note": 4.7,
      "nb": 2655,
      "site": "Amazon Allemagne, version adulte"
     },
     {
      "note": 4.9,
      "nb": 322,
      "site": "boutique Gloryfeel, version adulte"
     }
    ]
   },
   {
    "k": "magnesium",
    "type": "Minéraux",
    "nom": "Magnésium bisglycinate + B6",
    "marque": "Nutrimea",
    "note": 17.4,
    "avis": "oui",
    "pourquoi": "Forme bien tolérée. 3 gélules (300 mg) dépassent le repère européen de 250 mg par jour en complément.",
    "usage": "1 gélule au dîner avec les multivitamines, 2 sans elles.",
    "al": [
     [
      "Dose",
      "Au-delà de 250 mg par jour en complément : risque de diarrhée.",
      "o"
     ],
     [
      "Antibiotiques",
      "Pas en même temps que les cyclines et les quinolones.",
      "o"
     ],
     [
      "Reins",
      "Maladie des reins : avis médical.",
      "r"
     ]
    ],
    "inci": "Bisglycinate de magnésium, chlorhydrate de pyridoxine, gélule végétale (hydroxypropylméthylcellulose), antiagglomérants : acides gras et carbonate de magnésium",
    "noteSrc": "note 8,7/10 du comparatif EDP Nutrition, site à liens commerciaux",
    "nutri": [
     [
      "Magnésium",
      "300 mg",
      "80 %"
     ],
     [
      "Vitamine B6",
      "1,40 mg",
      "100 %"
     ]
    ],
    "allerg": "Annoncé sans gluten, sans lactose, sans allergène.",
    "avisRem": "Avis du site de la marque. Note relevée dans un moteur de recherche.",
    "clients": [
     {
      "note": 4.8,
      "nb": 1214,
      "site": "Nutrimea (site de la marque)"
     }
    ],
    "plus": "Bien toléré ; les clients disent ressentir moins de fatigue, mieux dormir, moins de crampes (ressentis non vérifiés).",
    "moins": "Certains ne remarquent aucun effet."
   },
   {
    "k": "fer",
    "type": "Minéraux",
    "nom": "Fer doux 25 mg",
    "marque": "Solgar",
    "note": 16.4,
    "avis": "moy",
    "pourquoi": "Seulement si une prise de sang montre un manque : trop de fer est toxique.",
    "usage": "1 gélule par jour, à 2 heures du thé, du café, des laitages et du zinc.",
    "al": [
     [
      "Fer sans carence",
      "Le fer s'accumule. Prise de sang (ferritine) avant de commencer.",
      "r"
     ],
     [
      "Enfants",
      "Surdosage dangereux avant 6 ans : hors de portée.",
      "r"
     ],
     [
      "Thyroïde",
      "À espacer d'un traitement pour la thyroïde.",
      "o"
     ]
    ],
    "inci": "Bisglycinate de fer (Ferrochel), cellulose microcristalline, hydroxypropylméthylcellulose (gélule), stéarate de magnésium végétal",
    "noteSrc": "note 8,2/10 du test Super Achiever Club, site à liens commerciaux",
    "nutri": [
     [
      "Fer (bisglycinate)",
      "25 mg",
      "179 %"
     ]
    ],
    "allerg": "Annoncé sans blé, soja, gluten ni lait.",
    "avisRem": "Note relevée dans un moteur de recherche.",
    "clients": [
     {
      "note": 4.8,
      "nb": 47416,
      "site": "iHerb (90 gélules)"
     },
     {
      "note": 4.8,
      "nb": 4592,
      "site": "Walmart (USA, 180 gélules)"
     }
    ],
    "plus": "Bien toléré par l'estomac, peu de constipation, gélules faciles à avaler.",
    "moins": "Quelques cas de gêne ou pression à l'estomac, odeur métallique, couvercle parfois bloqué, dose jugée faible par certains."
   },
   {
    "k": "ginger",
    "type": "Plantes",
    "nom": "Ginger Shot",
    "marque": "Detox Organica",
    "note": 10,
    "avis": "moy",
    "pourquoi": "Boisson d'épices, pas un soin. Le poivre augmente l'absorption du curcuma : à prendre de temps en temps, pas en cure.",
    "usage": "½ cuillère à café dans une boisson, 2 ou 3 fois par semaine au plus.",
    "al": [
     [
      "Curcuma et poivre",
      "L'Anses a reçu des signalements d'hépatites avec des compléments au curcuma. À éviter en cas de maladie du foie ou de la bile.",
      "r"
     ],
     [
      "Anticoagulants",
      "Pas sans avis médical.",
      "r"
     ],
     [
      "Piment",
      "Peut brûler l'estomac.",
      "j"
     ],
     [
      "Quantité de curcuma",
      "Non indiquée par la marque.",
      "j"
     ]
    ],
    "inci": "Gingembre, Curcuma, Cayenne, Poivre noir, Poudre de jus d'orange",
    "noteSrc": "note estimée par Claude, aucune n'est publiée : forme des ingrédients 5/8, dose 1/6, additifs 3/3, clarté de l'étiquette 1/3",
    "allerg": "Pas de liste d'allergènes trouvée.",
    "clients": [
     {
      "note": 3.9,
      "nb": 39,
      "site": "Amazon, repris par les-calories.com"
     }
    ]
   }
  ]
 }
};
/* ---------- Soins : fiches, alertes, dates ---------- */
// Repérage automatique dans la composition : [motif, titre, explication, couleur]
const ALERTES = [
  [/\bretinol\b|retinyl|\bretinal\b/i, 'Rétinol (vitamine A)', 'À éviter pendant une grossesse ou un projet de grossesse. Rend la peau sensible au soleil : le soir seulement, SPF 50 le matin.', 'r'],
  [/butylphenyl methylpropional/i, 'Lilial', 'Interdit dans les cosmétiques en Europe depuis mars 2022 : ancienne formule.', 'r'],
  [/hydroxyisohexyl 3-cyclohexene/i, 'Lyral', 'Allergène interdit dans les cosmétiques en Europe depuis 2021 : ancienne formule.', 'r'],
  [/methylisothiazolinone|methylchloroisothiazolinone/i, 'Isothiazolinones', 'Conservateurs connus pour provoquer des allergies. Interdits en Europe dans les produits sans rinçage pour la méthylisothiazolinone.', 'r'],
  [/dmdm hydantoin|imidazolidinyl urea|diazolidinyl urea|quaternium-15|bronopol/i, 'Libérateur de formaldéhyde', 'Conservateur qui peut provoquer des allergies.', 'r'],
  [/cyclotetrasiloxane/i, 'Silicone volatil D4', 'Interdit dans les cosmétiques en Europe (suspecté de nuire à la fertilité).', 'r'],
  [/cyclopentasiloxane|cyclohexasiloxane|cyclomethicone/i, 'Silicone volatil D5 / D6', 'Polluant persistant de l\'eau, usage restreint en Europe.', 'o'],
  [/propylparaben|butylparaben/i, 'Parabènes à longue chaîne', 'Suspectés d\'agir sur les hormones ; dose limitée en Europe.', 'o'],
  [/methylparaben|ethylparaben/i, 'Parabènes', 'Conservateurs autorisés, à dose limitée.', 'j'],
  [/\bbht\b/i, 'BHT', 'Antioxydant dont l\'effet sur les hormones est étudié en Europe ; dose limitée.', 'o'],
  [/ethylhexyl methoxycinnamate/i, 'Filtre octinoxate', 'Filtre solaire suspecté d\'agir sur les hormones.', 'o'],
  [/homosalate/i, 'Filtre homosalate', 'Filtre solaire suspecté d\'agir sur les hormones ; dose limitée en Europe.', 'o'],
  [/octocrylene/i, 'Filtre octocrylène', 'Peut provoquer des allergies ; se dégrade en vieillissant : ne pas garder d\'une année sur l\'autre.', 'o'],
  [/ammonium lauryl sulfate|sodium lauryl sulfate|sodium laureth sulfate|sodium coco-sulfate|ammonium laureth sulfate/i, 'Sulfates', 'Lavent fort : peuvent dessécher les cheveux poreux et la peau.', 'o'],
  [/olefin sulfonate/i, 'Sulfonate d\'oléfine', 'Lave presque aussi fort qu\'un sulfate, même avec la mention « sans sulfate ».', 'o'],
  [/alcohol denat|sd alcohol/i, 'Alcool dénaturé', 'Peut dessécher.', 'o'],
  [/dimethicone|dimethiconol|amodimethicone|trisiloxane|[a-z]methicone|silsesquioxane/i, 'Silicones', 'Gainent et font briller, mais s\'accumulent et peuvent alourdir des cheveux fins. S\'éliminent au shampoing.', 'j'],
  [/paraffinum liquidum|mineral oil|petrolatum|isoparaffin/i, 'Huile minérale', 'Issue du pétrole : protège en surface, ne nourrit pas.', 'j'],
  [/salicylic acid/i, 'Acide salicylique', 'Exfoliant ou conservateur selon la dose. À éviter en cas d\'allergie à l\'aspirine.', 'j'],
  [/glycolic acid|mandelic acid|gluconolactone|lactobionic acid/i, 'Acides exfoliants (AHA, PHA)', 'Pas le même soir que le rétinol. SPF 50 le lendemain.', 'o'],
  [/phenoxyethanol/i, 'Phénoxyéthanol', 'Conservateur autorisé, limité à 1 %.', 'j'],
  [/\bedta\b/i, 'EDTA', 'Peu biodégradable ; sans danger connu pour la peau.', 'j'],
  [/parfum|fragrance|aroma\b/i, 'Parfum', 'Peut irriter les peaux sensibles ou provoquer une allergie.', 'j'],
  [/\bci 1[0-9]{4}|ci 60730|ext\. violet 2|acid violet/i, 'Colorants de synthèse', 'Peuvent tacher la peau, les ongles et le linge.', 'j'],
];
const ALLERGENES = ['Amyl Cinnamal', 'Amylcinnamyl Alcohol', 'Anise Alcohol', 'Benzyl Alcohol', 'Benzyl Benzoate', 'Benzyl Cinnamate', 'Benzyl Salicylate', 'Butylphenyl Methylpropional', 'Cinnamal', 'Cinnamyl Alcohol', 'Citral', 'Citronellol', 'Coumarin', 'Eugenol', 'Farnesol', 'Geraniol', 'Hexyl Cinnamal', 'Hydroxycitronellal', 'Isoeugenol', 'Limonene', 'Linalool', 'Methyl 2-Octynoate', 'Alpha-Isomethyl Ionone', 'Evernia Prunastri', 'Evernia Furfuracea', 'Carvone', 'Menthol', 'Vanillin', 'Linalyl Acetate', 'Geranyl Acetate', 'Camphor', 'Pinene', 'Terpineol', 'Tetramethyl Acetyloctahydronaphthalenes', 'Hexamethylindanopyran', 'Trimethylcyclopentenyl Methylisopentenol', 'Beta-Caryophyllene', 'Benzaldehyde', 'Rose Ketones', 'Lavandula', 'Mentha Piperita', 'Citrus Aurantium', 'Eucalyptus Globulus'];
const ALIMENTS = [[/prunus amygdalus|sweet almond/i, 'Amande'], [/arachis|peanut/i, 'Arachide'], [/glycine soja|soybean|glycine max/i, 'Soja'], [/triticum|wheat/i, 'Blé'], [/\bmilk\b|\blac\b|lactose|casein/i, 'Lait'], [/sesamum/i, 'Sésame'], [/cocos nucifera|coconut/i, 'Coco'], [/\bmel\b|honey|royal jelly|propolis/i, 'Produits de la ruche'], [/macadamia|corylus|juglans|anacardium/i, 'Fruits à coque'], [/avena/i, 'Avoine']];
const sansTiret = s => s.toLowerCase().replace(/[-\s]+/g, ' ');
// Comparaison ingrédient par ingrédient : « Hexyl Cinnamal » n'est pas « Cinnamal »
const allergenesDe = inci => { const L = (inci || '').split(',').map(x => sansTiret(x).trim()); return ALLERGENES.filter(a => { const s = sansTiret(a); return L.some(x => x === s || x.startsWith(s + ' ')); }); };
const estCheveux = p => SOINS.cheveux.produits.some(x => x.k === p.k), estCompl = p => SOINS.complements.produits.some(x => x.k === p.k);
// Alertes : celles du produit, puis celles repérées dans la composition
const alertesDe = p => (p.al || []).concat(estCompl(p) ? [] : ALERTES.filter(a => a[0].test(p.inci || '') && !(estCheveux(p) && /Acides exfoliants/.test(a[1]))).map(a => [a[1], a[1] === 'Silicones' && !estCheveux(p) ? 'Lissent la surface de la peau, ne nourrissent pas. Sans danger connu.' : a[2], a[3]])
  .filter(a => !(p.al || []).some(b => b[0] === a[0])));

const tousProduits = () => Object.values(SOINS).flatMap(s => s.produits);
const produitDe = k => tousProduits().find(p => p.k === k);
const datesSoin = k => (D.soinsDates || {})[k] || {};
const paoDe = p => { const s = datesSoin(p.k).pao; return s != null ? s : p.pao || null; };
const ajouteMois = (k, n) => { const [a, m, j] = k.split('-').map(Number), dernier = new Date(a, m - 1 + n + 1, 0).getDate(); return cle(new Date(a, m - 1 + n, Math.min(j, dernier))); };
const jolieDate = k => k.split('-').reverse().join('/');
// Date limite : la plus proche entre « ouverture + durée » et la date imprimée
function limiteDe(p) {
  const d = datesSoin(p.k), pao = paoDe(p), L = [];
  if (d.ouvert && pao) L.push(ajouteMois(d.ouvert, pao));
  if (d.imprimee) L.push(d.imprimee);
  return L.sort()[0] || null;
}
function etatDe(p) {
  const l = limiteDe(p); if (!l) return { e: 'inconnu', t: estCompl(p) ? 'Date imprimée à noter' : datesSoin(p.k).ouvert ? 'Durée à noter' : 'Date d\'ouverture à noter' };
  const n = Math.round((new Date(l + 'T12:00') - new Date(auj() + 'T12:00')) / 864e5);
  return n < 0 ? { e: 'perime', t: 'Périmé depuis le ' + jolieDate(l), l } : n <= 30 ? { e: 'bientot', t: 'À finir avant le ' + jolieDate(l), l } : { e: 'bon', t: 'Bon jusqu\'au ' + jolieDate(l), l };
}
const couleurNote = n => n == null ? '#A79BB8' : n >= 15 ? '#1FA971' : n >= 10 ? '#7DB928' : n >= 5 ? '#F0932B' : '#E0405E';
const motNote = n => n == null ? '' : n >= 15 ? 'Excellent' : n >= 10 ? 'Bon' : n >= 5 ? 'Médiocre' : 'Mauvais';
const fr = n => String(n).replace('.', ',');
const rond = p => p.note == null && p.clients && p.clients.length
  ? `<span class="note" style="background:${couleurNote(p.clients[0].note * 4 - 2)}">${fr(p.clients[0].note)}<small>/5</small></span>`
  : `<span class="note" style="background:${couleurNote(p.note)}">${p.note == null ? '?' : fr(p.note)}<small>/20</small></span>`;
const milliers = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const etoiles = n => `<span class="et5" style="--p:${n * 20}%">★★★★★</span>`;
const clientsCourt = p => p.clients && p.clients.length ? `<small class="cl">${etoiles(p.clients[0].note)} ${fr(p.clients[0].note)}/5${p.clients[0].nb ? ` · ${milliers(p.clients[0].nb)} avis` : ''}</small>` : `<small class="cl">${p.clientsTxt ? esc(p.clientsTxt) : 'Pas d\'avis client trouvé'}</small>`;
const clientsFiche = p => `<h3>Avis des clients</h3>${p.clients && p.clients.length ? p.clients.map(c => `<div class="sf-cl">${etoiles(c.note)}<b>${fr(c.note)}/5</b><span>${c.nb ? milliers(c.nb) + ' avis · ' : ''}${esc(c.site)}</span></div>`).join('') : `<p>${p.clientsTxt ? esc(p.clientsTxt) + '.' : 'Aucun avis client trouvé pour ce produit.'}</p>`}${p.clients && p.clients.length ? `<p class="sf-src">${esc([p.clients.reduce((s, c) => s + (c.nb || 0), 0) < 10 && p.clients[0].nb ? 'Très peu d\'avis : note peu fiable.' : '', p.avisRem || ''].filter(Boolean).join(' '))}</p>` : ''}
  ${p.fins ? `<div class="sf-ret f"><b>Cheveux fins ou bouclés</b><p>${esc(p.fins)}</p></div>` : ''}${p.plus ? `<div class="sf-ret p"><b>👍 Ce qu'ils aiment</b><p>${esc(p.plus)}</p></div>` : ''}${p.moins ? `<div class="sf-ret m"><b>👎 Ce qu'ils reprochent</b><p>${esc(p.moins)}</p></div>` : ''}`;
const AVIS = { oui: ['✅', 'Adapté'], moy: ['🟠', 'À utiliser peu'], non: ['⛔', 'Pas adapté'] };
const amazon = q => 'https://www.amazon.fr/s?k=' + encodeURIComponent(q).replace(/%20/g, '+');

let soinVue = 'cheveux', soinFiche = null;
function ficheSoin() {
  const p = produitDe(soinFiche); if (!p) return '';
  const d = datesSoin(p.k), pao = paoDe(p), et = etatDe(p), al = alertesDe(p), co = estCompl(p), ag = allergenesDe(p.inci), food = ALIMENTS.filter(a => a[0].test(p.inci || '')).map(a => a[1]);
  const coul = { r: '#E0405E', o: '#F0932B', j: '#E3B505' };
  return `<div class="fiche-fond" id="calFermer"></div><div class="soin-fiche" id="soinFiche">
    <div class="sf-tete">${rond(p)}<div><b>${esc(p.nom)}</b><small>${esc(p.marque)}</small></div><button data-sfermer="1" aria-label="Fermer">✕</button></div>
    <p class="sf-src">${p.note == null ? (p.noteSrc ? esc(p.noteSrc) : 'Aucune note de composition publiée.') : `Composition : ${motNote(p.note).toLowerCase()} · ${esc(p.noteSrc || 'note INCI Beauty')}`}</p>
    ${clientsFiche(p)}
    ${p.avis ? `<div class="sf-avis ${p.avis}"><b>${AVIS[p.avis][0]} ${AVIS[p.avis][1]}</b><p>${esc(p.pourquoi || '')}</p></div>` : ''}
    ${p.usage ? `<h3>Utilisation</h3><p>${esc(p.usage)}</p>` : ''}
    <h3>${co ? 'Péremption' : 'Ouverture et péremption'}</h3>
    <div class="sf-etat ${et.e}">${et.t}</div>
    <label>Ouvert le <input type="date" data-sdate="ouvert" max="${auj()}" value="${d.ouvert || ''}"></label>
    <label>Durée après ouverture <span class="sf-pm"><button data-spao="-1">−</button><b>${pao ? pao + ' mois' : '?'}</b><button data-spao="1">+</button></span></label>
    <label>Date imprimée <input type="date" data-sdate="imprimee" value="${d.imprimee || ''}"></label>
    <p class="sf-src">${d.pao != null ? 'Durée notée à la main.' : co ? 'Pour un complément, la date imprimée sur le paquet compte en premier.' : p.pao ? 'Durée ' + (p.paoSrc || 'annoncée pour ce produit') + '. À comparer avec le petit pot ouvert dessiné sur l\'emballage.' : 'Durée non trouvée : elle est écrite dans le petit pot ouvert dessiné sur l\'emballage (6M, 12M…).'}</p>
    <h3>Alertes</h3>
    ${al.length ? al.map(a => `<div class="sf-al"><i style="background:${coul[a[2]]}"></i><div><b>${esc(a[0])}</b><p>${esc(a[1])}</p></div></div>`).join('') : p.inci ? '<p>Aucune alerte repérée dans la composition.</p>' : ''}${p.inci ? '' : '<p>Composition non trouvée : les autres alertes sont impossibles à vérifier.</p>'}
    ${p.nutri ? `<h3>Doses par jour</h3>${p.nutri.map(n => `<div class="sf-nut"><span>${esc(n[0])}</span><b>${esc(n[1])}</b><small>${esc(n[2])}</small></div>`).join('')}<p class="sf-src">Pour la dose complète conseillée par la marque. Le pourcentage est celui des apports de référence.</p>` : ''}
    <h3>Allergènes</h3>
    ${p.allerg ? `<p>${esc(p.allerg)}</p>` : p.inci ? `<p class="sf-puces">${ag.length || food.length ? ag.concat(food).map(a => `<span>${esc(a)}</span>`).join('') : 'Aucun allergène déclaré repéré.'}</p>` : '<p>Composition non trouvée.</p>'}
    <h3>Composition</h3>
    <p class="sf-inci">${p.inci ? esc(p.inci) : 'Non trouvée. Une photo du dos du produit, envoyée à Claude, permettra de l\'ajouter.'}</p>
    ${p.rem ? `<p class="sf-src">${esc(p.rem)}</p>` : ''}</div>`;
}
const schemaEtape = (x, i) => {
  const p = x.p && produitDe(x.p), et = p && etatDe(p), corps = `<span class="sc-n">${i + 1}</span><span class="sc-e">${x.e}</span><span class="sc-t"><em>${esc(x.g)}</em><b>${esc(p ? p.nom : x.n || '')}</b>${x.d ? `<small>${esc(x.d)}</small>` : ''}${et && et.e === 'perime' ? '<small class="sc-x">⛔ Périmé, ne pas utiliser</small>' : ''}</span>`;
  return p ? `<button class="sc-pas" data-sprod="${p.k}">${corps}${rond(p)}</button>` : `<div class="sc-pas">${corps}</div>`;
};
function ecranSoins() {
  const S = SOINS[soinVue];
  const tete = (e, l) => `<div class="carte-tete"><div class="pastille" style="background:${S.c}">${e}</div><h2>${l}</h2></div>`;
  const dates = S.produits.map(p => [p, etatDe(p)]), urg = dates.filter(x => x[1].e === 'perime' || x[1].e === 'bientot').sort((x, y) => x[1].l < y[1].l ? -1 : 1), anoter = dates.filter(x => x[1].e === 'inconnu').length;
  const ligne = p => { const et = etatDe(p); return `<button class="soin-ligne" data-sprod="${p.k}">${rond(p)}<span><b>${esc(p.nom)}</b><small>${esc(p.marque)}</small>${clientsCourt(p)}<small>${p.avis ? AVIS[p.avis].join(' ') : ''}</small><small class="et ${et.e}">${et.t}</small></span><i>›</i></button>`; };
  return `<header class="tete soins"><h1>Soins</h1>
    <div class="periodes">${Object.entries(SOINS).map(([k, s]) => `<button data-soin="${k}" class="${k === soinVue ? 'choisi' : ''}">${s.e} ${s.nom}</button>`).join('')}</div></header>
    ${urg.length ? `<section class="carte">${tete('⏳', 'À jeter ou à finir')}<div class="liste">${urg.map(x => ligne(x[0])).join('')}</div></section>` : ''}
    ${(S.schemas || []).map(s => `<section class="carte">${tete(s.e, esc(s.titre))}<p class="sc-quand">${esc(s.quand)}</p><div class="sc">${s.etapes.map(schemaEtape).join('')}</div></section>`).join('')}
    ${S.semaine ? `<section class="carte">${tete('🗓️', 'Semaine type')}<div class="sc-sem">${S.semaine.map(x => `<div style="background:${x[3]}"><em>${x[0]}</em><span>${x[1]}</span><small>${esc(x[2])}</small></div>`).join('')}</div>${S.semaineNote ? `<p class="sc-quand">${esc(S.semaineNote)}</p>` : ''}</section>` : ''}
    ${S.bilan ? `<section class="carte">${tete('⚖️', 'Tout pris le même jour')}<div class="sc-bil">${S.bilan.map(b => { const x = b[1] / b[2] * 100, c = x > 100 ? '#E0405E' : x >= 75 ? '#F0932B' : '#1FA971'; return `<div><p><b>${esc(b[0])}</b><em style="color:${c}">${fr(b[1])} ${b[3]} sur ${b[2]}</em></p><span><i style="width:${Math.min(100, x)}%;background:${c}"></i></span><small>${x > 100 ? '⛔ Au-dessus de la limite · ' : ''}${esc(b[4])}</small></div>`; }).join('')}</div><p class="sc-quand">Limites européennes par jour pour un adulte (EFSA). Magnésium : limite des compléments seulement. Fer : niveau jugé sûr.</p></section>` : ''}
    ${S.regles ? `<section class="carte">${tete('💡', 'À retenir')}<div class="soin-moment"><ul>${S.regles.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></section>` : ''}
    ${S.produits.some(p => p.avis === 'non') ? `<section class="carte">${tete('⛔', 'À exclure')}<div class="liste">${S.produits.filter(p => p.avis === 'non').map(p => `<button class="soin-ligne" data-sprod="${p.k}">${rond(p)}<span><b>${esc(p.nom)}</b><small>${esc(p.pourquoi || '')}</small></span><i>›</i></button>`).join('')}</div></section>` : ''}
    ${S.conseils ? `<section class="carte">${tete('🛒', 'Produits conseillés')}<div class="liste">${S.conseils.map(c => `<div class="soin-conseil">${rond(c)}<span><b>${esc(c.nom)}</b>${clientsCourt(c)}<small>${esc(c.pourquoi)}</small><a href="${amazon(c.q)}">Voir sur Amazon</a></span></div>`).join('')}</div></section>` : ''}
    <section class="carte">${tete(S.complement ? '💊' : '🧴', 'Mes produits')}${S.produits.length ? `${anoter ? `<p class="sc-quand">${anoter} date${anoter > 1 ? 's' : ''} à noter : toucher un produit pour l'ajouter.</p>` : ''}<div class="liste">${S.produits.map((p, n) => `${n && S.produits[n - 1].type === p.type ? '' : `<h3 class="soin-groupe">${esc(p.type)}</h3>`}${ligne(p)}`).join('')}</div>` : '<p class="petit">Aucun produit pour le moment. Photos à envoyer à Claude dans la conversation.</p>'}</section>`;
}
function clicFiche(b) {
  if (b.dataset.sfermer || b.id === 'calFermer') { soinFiche = null; dessiner(); return; }
  if (b.dataset.spao) {
    const p = produitDe(soinFiche), T = D.soinsDates = D.soinsDates || {}, d = T[p.k] = T[p.k] || {};
    d.pao = Math.max(1, Math.min(60, (paoDe(p) || (b.dataset.spao > 0 ? 11 : 13)) + +b.dataset.spao)); sauver(); dessiner();
  }
}
$('#cal').addEventListener('change', e => {
  const i = e.target.closest('[data-sdate]'); if (!i || !soinFiche) return;
  const T = D.soinsDates = D.soinsDates || {}, d = T[soinFiche] = T[soinFiche] || {};
  if (i.value) d[i.dataset.sdate] = i.value; else delete d[i.dataset.sdate];
  sauver(); dessiner(); toast('📅 Date notée');
});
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
  const yf = ($('#soinFiche') || {}).scrollTop || 0;
  $('#cal').innerHTML = soinFiche ? ficheSoin() : calendrier();
  if ($('#soinFiche')) $('#soinFiche').scrollTop = yf;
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
  else if (b.dataset.soin) { soinVue = b.dataset.soin; $('#ecran').scrollTop = 0; dessiner(); }
  else if (b.dataset.sprod) { soinFiche = b.dataset.sprod; dessiner(); }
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
window.retour = () => { if (soinFiche) { soinFiche = null; dessiner(); return true; } if (onglet !== 'jour') { onglet = 'jour'; dessiner(); return true; } if (jour !== auj()) { jour = auj(); dessiner(); return true; } return false; };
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
  if (soinFiche) { clicFiche(b); return; }
  if (b.id === 'calFermer') { calOuvert = false; dessiner(); }
  else if (b.dataset.calm) { const [a, m] = calMois.split('-').map(Number), d = new Date(a, m - 1 + +b.dataset.calm, 1); calMois = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; dessiner(); }
  else if (b.dataset.cal) { jour = b.dataset.cal; calOuvert = false; if (onglet !== 'jour' && onglet !== 'sport') onglet = 'jour'; dessiner(); }
});
