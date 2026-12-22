'use strict';
// Le jeton et les identifiants ne vivent que dans ces variables.
let jeton = '', compte = null, identifiants = null, tour = 0;
// Où l'on est : l'espace des parents ('P') ou celui d'un élève (son numéro).
let qui = null, rubrique = '';
let mois = null, lundi = lundiDe(new Date()), periode = '', montrerFaits = false;

const $ = (s) => document.querySelector(s);
const VUES = {};

// Tout texte venu d'École Directe passe par textContent.
function el(nom, attrs = {}, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e[k] = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...enfants.flat(Infinity).filter((x) => x != null && x !== false));
  return e;
}

function b64(s) {
  if (!s) return '';
  try { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0))); }
  catch { return s; }
}
const enB64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

// Le HTML reçu est reconstruit avec quelques balises seulement.
const BALISES = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'UL', 'OL', 'LI', 'DIV', 'SPAN', 'TABLE', 'TBODY', 'TR', 'TD', 'TH', 'H3', 'H4', 'A', 'SUB', 'SUP']);
function riche(html) {
  const source = new DOMParser().parseFromString(html, 'text/html').body;
  const copier = (n) => {
    if (n.nodeType === 3) return n.textContent;
    if (n.nodeType !== 1 || ['SCRIPT', 'STYLE', 'TEMPLATE'].includes(n.tagName)) return null;
    const enfants = [...n.childNodes].map(copier);
    if (!BALISES.has(n.tagName)) return el('span', {}, enfants);
    const attrs = {};
    if (n.tagName === 'A' && /^(https?:|mailto:)/i.test(n.getAttribute('href') || '')) {
      Object.assign(attrs, { href: n.getAttribute('href'), target: '_blank', rel: 'noopener noreferrer' });
    }
    return el(n.tagName.toLowerCase(), attrs, enfants);
  };
  return el('div', { class: 'contenu' }, [...source.childNodes].map(copier));
}

let effacement;
function dire(texte, bien) {
  clearTimeout(effacement);
  $('#message').textContent = texte || '';
  $('#message').hidden = !texte;
  $('#message').classList.toggle('bien', !!bien);
  if (texte) effacement = setTimeout(() => dire(''), 8000);
}

async function appeler(options) {
  let r;
  try { r = await fetch('api.php', { method: 'POST', ...options }); } catch { throw new Error('Le site ne répond pas.'); }
  return r;
}
async function reponseJson(r) {
  let j;
  try { j = await r.json(); } catch { throw new Error('Le site ne répond pas.'); }
  if (!r.ok) {
    if (r.status === 401 && compte) deconnecter();
    throw new Error(j.erreur || 'Erreur.');
  }
  return j;
}
const json = (corps) => ({ headers: { 'Content-Type': 'application/json', 'X-Indirect': '1' }, body: JSON.stringify(corps) });
const relais = async (corps) => reponseJson(await appeler(json(corps)));

async function lire(action, plus = {}) {
  const j = await relais({ action, jeton, eleve: qui === 'P' ? undefined : String(qui), ...plus });
  jeton = j.jeton;
  return j.data;
}

async function telecharger(fichier, type, nom, annee = '') {
  try {
    const r = await appeler(json({ action: 'telecharger', jeton, fichier: String(fichier), type, annee }));
    if (!r.ok) await reponseJson(r);
    const url = URL.createObjectURL(await r.blob());
    el('a', { href: url, download: nom }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { dire(e.message); }
}
const piecesJointes = (liste, type) => (liste?.length ? el('p', { class: 'pieces' }, 'Pièces jointes : ',
  liste.map((f) => el('button', { class: 'lien', onclick: () => telecharger(f.id, f.type || type, f.libelle) }, f.libelle))) : null);

/* ---------- connexion ---------- */
$('#compris').onchange = (e) => { $('#entrer').disabled = !e.target.checked; };

async function connecter(fa) {
  const j = await relais({ action: 'connexion', ...identifiants, ...(fa && { fa }) });
  jeton = j.jeton;
  if (j.question !== undefined) {
    if (fa) throw new Error('La vérification a échoué.');
    $('#connexion').hidden = true;
    $('#verification').hidden = false;
    $('#question').textContent = b64(j.question);
    $('#choix').replaceChildren(...j.propositions.map((p) =>
      el('label', {}, el('input', { type: 'radio', name: 'choix', value: p, required: true }), ' ' + b64(p))));
    return;
  }
  compte = j;
  identifiants = null;
  $('#connexion').reset();
  $('#nom').textContent = [compte.prenom, compte.famille ? '· Famille' : ''].join(' ');
  $('#accueil').hidden = true;
  $('#appli').hidden = $('#qui').hidden = false;
  if (compte.famille) ouvrir('accueil', 'P'); else ouvrir('accueil', compte.eleves[0].id);
}

async function envoyerFormulaire(formulaire, travail) {
  const bouton = formulaire.querySelector('button');
  bouton.disabled = true;
  dire('');
  try { await travail(); } catch (e) { dire(e.message); revenirAuFormulaire(); }
  bouton.disabled = false;
}
function revenirAuFormulaire() { $('#connexion').hidden = false; $('#verification').hidden = true; }

$('#connexion').onsubmit = (e) => {
  e.preventDefault();
  if (!$('#compris').checked) return;
  identifiants = Object.fromEntries(new FormData(e.target));
  envoyerFormulaire(e.target, () => connecter());
};
$('#verification').onsubmit = (e) => {
  e.preventDefault();
  const choix = new FormData(e.target).get('choix');
  envoyerFormulaire(e.target, async () => {
    const fa = await relais({ action: 'qcm', jeton, choix });
    await connecter(fa);
    revenirAuFormulaire();
  });
};

function deconnecter() {
  jeton = ''; compte = null; identifiants = null; qui = null; mois = null; periode = ''; tour++;
  for (const s of ['#vue', '#menu', '#choix', '#nom']) $(s).replaceChildren();
  $('#appli').hidden = $('#qui').hidden = true;
  $('#accueil').hidden = false;
  revenirAuFormulaire();
}
$('#quitter').onclick = deconnecter;

/* ---------- menu, comme l'original ---------- */
const MENU_PARENTS = [['accueil', 'Accueil'], ['messagerie', 'Messagerie'], ['documents', 'Documents'], ['coordonnees', 'Vos informations'],
  ['inscription', 'Dossier d’inscription'], ['formulaires', 'Formulaires & sondages'], ['espaces', 'Espaces de travail'], ['finances', 'Situation financière']];
const MENU_ELEVE = [['accueil', 'Accueil'], ['messagerie', 'Messagerie'], ['edt', 'Emploi du temps'], ['carnet', 'Carnet de correspondance'], ['viescolaire', 'Vie scolaire'],
  ['viedeclasse', 'Vie de classe'], ['notes', 'Notes'], ['devoirs', 'Cahier de textes'], ['manuels', 'Manuels & ressources'], ['formulaires', 'Formulaires & sondages'], ['cloud', 'Mon cloud']];
const eleveCourant = () => compte.eleves.find((e) => e.id === qui);

function dessinerMenu() {
  const groupes = [];
  if (compte.famille) groupes.push(['P', 'Menu parents', MENU_PARENTS]);
  for (const e of compte.eleves) groupes.push([e.id, `${e.prenom} ${e.nom}`.trim(), MENU_ELEVE]);
  $('#menu').replaceChildren(
    el('div', { class: 'espace' }, compte.famille ? 'Mon espace Famille' : 'Mon espace Élève'),
    ...groupes.map(([cle, titre, entrees]) => el('div', { class: 'groupe' },
      el('button', { class: 'tete', 'aria-expanded': String(cle === qui), onclick: () => ouvrir(cle === 'P' ? 'messagerie' : 'devoirs', cle) }, titre),
      cle === qui ? entrees.map(([vue, nom]) => el('button', { 'data-vue': vue, 'aria-current': vue === rubrique ? 'page' : false, onclick: () => ouvrir(vue, qui) }, nom)) : null)));
}

async function ouvrir(vue, pour = qui, ...args) {
  qui = pour;
  rubrique = vue === 'jour' ? 'devoirs' : vue;
  const moi = ++tour;
  dessinerMenu();
  $('#vue').replaceChildren(el('p', { class: 'petit' }, 'Chargement…'));
  try {
    const contenu = await VUES[vue](...args);
    if (moi === tour) $('#vue').replaceChildren(...contenu.filter(Boolean));
  } catch (e) {
    if (moi === tour && compte) { $('#vue').replaceChildren(); dire(e.message); }
  }
}

/* ---------- cahier de textes, emploi du temps, notes ---------- */
const dateLongue = (d) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function lundiDe(d) { const x = new Date(d); x.setHours(12); x.setDate(x.getDate() - ((x.getDay() + 6) % 7) + (x.getDay() === 0 ? 7 : 0)); return x; }
const titre = (t, ...outils) => el('div', { class: 'barre' }, el('h1', {}, t), ...outils);
const precision = () => el('span', { class: 'precision' }, [eleveCourant()?.prenom, eleveCourant()?.libelleClasse].filter(Boolean).join(' - '));

VUES.devoirs = async () => {
  const data = await lire('devoirs');
  const lignes = Object.keys(data).sort().map((date) => {
    const liste = data[date].filter((d) => montrerFaits || !d.effectue);
    if (!liste.length) return null;
    return el('button', { class: 'ligne', onclick: () => ouvrir('jour', qui, date) },
      el('b', {}, dateLongue(date)),
      el('span', {}, liste.map((d) => el('div', { class: d.effectue ? 'fait' : d.interrogation ? 'controle' : '' },
        d.matiere + (d.interrogation ? ' (contrôle)' : '')))));
  }).filter(Boolean);
  const faits = el('input', { type: 'checkbox', onchange: () => { montrerFaits = faits.checked; ouvrir('devoirs'); } });
  faits.checked = montrerFaits;
  const liste = lignes.length ? el('div', { class: 'liste' }, lignes) : el('p', {}, 'Rien à faire pour le moment.');
  return [titre('Cahier de textes', precision(), el('label', {}, faits, ' voir les devoirs faits')),
    el('div', { class: 'deux' }, calendrier(data), el('div', {}, el('h2', {}, 'À venir'), liste))];
};

VUES.jour = async (date) => {
  const data = await lire('jour', { date });
  return [titre(dateLongue(date), el('button', { class: 'simple', onclick: () => ouvrir('devoirs') }, 'Retour')),
    ...(data.matieres || []).filter((m) => m.aFaire).map((m) => el('article', { class: 'carte' },
      el('h3', {}, m.matiere, ' ', el('span', { class: 'petit' }, m.nomProf || '')),
      caseFait(m),
      riche(b64(m.aFaire.contenu)), piecesJointes(m.aFaire.documents, 'FICHIER_CDT')))];
};

function caseFait(m) {
  const numero = m.aFaire.idDevoir || m.id;
  const c = el('input', { type: 'checkbox', onchange: async () => {
    c.disabled = true;
    try { await lire('cocher', { devoir: String(numero), fait: c.checked }); dire(c.checked ? 'Marqué comme fait.' : 'Marqué à faire.', true); }
    catch (e) { c.checked = !c.checked; dire(e.message); }
    c.disabled = false;
  } });
  c.checked = !!m.aFaire.effectue;
  return el('label', { class: 'petit' }, c, ' Effectué');
}

VUES.edt = async () => {
  const fin = new Date(lundi); fin.setDate(fin.getDate() + 5);
  const cours = await lire('edt', { debut: iso(lundi), fin: iso(fin) });
  const jours = [];
  for (let i = 0; i < 6; i++) {
    const d = new Date(lundi); d.setDate(d.getDate() + i);
    const duJour = cours.filter((c) => c.start_date.startsWith(iso(d))).sort((a, b) => a.start_date.localeCompare(b.start_date));
    if (i < 5 || duJour.length) jours.push({ date: iso(d), cours: duJour });
  }
  const aller = (n) => () => {
    if (n) { lundi = new Date(lundi); lundi.setDate(lundi.getDate() + n); } else lundi = lundiDe(new Date());
    ouvrir('edt');
  };
  return [titre('Emploi du temps', precision(),
    el('button', { class: 'simple', onclick: aller(-7) }, 'Semaine précédente'),
    el('button', { class: 'simple', onclick: aller(0) }, 'Aujourd’hui'),
    el('button', { class: 'simple', onclick: aller(7) }, 'Semaine suivante')),
    grilleHoraire(jours)];
};

VUES.notes = async () => {
  const data = await lire('notes');
  const periodes = (data.periodes || []).filter((p) => !p.annuel);
  const notes = data.notes || [];
  // Par défaut, la dernière période qui contient des notes.
  if (!periodes.some((p) => p.codePeriode === periode)) {
    periode = ([...periodes].reverse().find((p) => notes.some((n) => n.codePeriode === p.codePeriode)) || periodes[0])?.codePeriode;
  }
  const p = periodes.find((x) => x.codePeriode === periode);
  if (!p) return [titre('Notes', precision()), el('p', {}, 'Pas encore de notes.')];
  const choix = el('select', { 'aria-label': 'Période', onchange: () => { periode = choix.value; ouvrir('notes'); } },
    periodes.map((x) => el('option', { value: x.codePeriode }, x.periode)));
  choix.value = periode;
  const ensemble = p.ensembleMatieres || {};
  const rangs = (ensemble.disciplines || []).filter((d) => !d.groupeMatiere).map((d) => el('tr', {},
    el('td', {}, d.discipline),
    el('td', {}, el('b', {}, d.moyenne || '')),
    el('td', {}, notes.filter((n) => n.codePeriode === periode && n.codeMatiere === d.codeMatiere && (n.codeSousMatiere || '') === (d.codeSousMatiere || ''))
      .map((n) => el('span', { class: 'n', title: `${n.devoir}, ${n.date}, coef. ${n.coef}` },
        n.valeur ? `${n.nonSignificatif ? '(' : ''}${n.valeur}/${n.noteSur}${n.nonSignificatif ? ')' : ''}` : 'évaluation')))));
  return [titre('Notes', precision(), choix),
    ensemble.moyenneGenerale ? el('p', {}, 'Moyenne générale : ', el('b', {}, ensemble.moyenneGenerale)) : null,
    el('table', {}, el('tr', {}, ['Matière', 'Moyenne', 'Notes'].map((t) => el('th', {}, t))), rangs)];
};

const couleur = (c) => (/^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#999999');

function blocCours(c) {
  const bloc = el('div', { class: 'cours' + (c.isAnnule ? ' annule' : '') },
    el('b', {}, c.matiere || c.text),
    el('span', {}, c.start_date.slice(11) + ' - ' + c.end_date.slice(11)),
    el('span', {}, [c.salle, c.prof].filter(Boolean).join(', ')),
    c.isAnnule ? el('b', {}, 'Annulé') : null);
  bloc.style.setProperty('--c', couleur(c));
  return bloc;
}

// Comme l'original : les heures à gauche, chaque cours placé à sa hauteur.
function grilleHoraire(jours) {
  const minutes = (s) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));
  const tous = jours.flatMap((j) => j.cours);
  if (!tous.length) return el('p', {}, 'Pas de cours cette semaine.');
  const debut = Math.floor(Math.min(...tous.map((c) => minutes(c.start_date))) / 60) * 60;
  const fin = Math.ceil(Math.max(...tous.map((c) => minutes(c.end_date))) / 60) * 60;
  const px = 1.6;
  const colonne = (contenu) => {
    const corps = el('div', { class: 'corps' }, contenu);
    corps.style.height = (fin - debut) * px + 'px';
    return corps;
  };
  const heures = [];
  for (let m = debut; m < fin; m += 60) {
    const h = el('span', { class: 'heure' }, `${m / 60} h`);
    h.style.top = (m - debut) * px + 'px';
    heures.push(h);
  }
  const grille = el('div', { class: 'horaire' }, el('div', {}, el('h3', {}, '\u00a0'), colonne(heures)),
    jours.map((j) => el('div', {}, el('h3', {}, new Date(j.date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })), colonne(j.cours.map((c) => {
      const bloc = blocCours(c);
      bloc.style.top = (minutes(c.start_date) - debut) * px + 'px';
      bloc.style.height = (minutes(c.end_date) - minutes(c.start_date)) * px - 2 + 'px';
      return bloc;
    })))));
  grille.style.setProperty('--jours', jours.length);
  return grille;
}

// Rouge : contrôle. Orange : devoir à faire. Vert : tout est fait.
function calendrier(data) {
  if (!mois) { mois = new Date(); mois.setDate(1); }
  const changer = (n) => () => { mois.setMonth(mois.getMonth() + n); ouvrir('devoirs'); };
  const cases = ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => el('span', { class: 'petit' }, x));
  for (let i = 0; i < (mois.getDay() + 6) % 7; i++) cases.push(el('span'));
  const dernier = new Date(mois.getFullYear(), mois.getMonth() + 1, 0).getDate();
  for (let n = 1; n <= dernier; n++) {
    const date = iso(new Date(mois.getFullYear(), mois.getMonth(), n));
    const devoirs = data[date];
    const etat = !devoirs?.length ? '' : devoirs.some((d) => d.interrogation && !d.effectue) ? 'rouge' : devoirs.some((d) => !d.effectue) ? 'orange' : 'vert';
    cases.push(el('button', { class: etat, onclick: () => ouvrir('jour', qui, date), 'aria-label': dateLongue(date) }, String(n)));
  }
  return el('div', { class: 'calendrier' },
    el('div', { class: 'barre' },
      el('button', { class: 'simple', onclick: changer(-1), 'aria-label': 'Mois précédent' }, '‹'),
      el('b', {}, mois.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })),
      el('button', { class: 'simple', onclick: changer(1), 'aria-label': 'Mois suivant' }, '›')),
    el('div', { class: 'jours' }, cases));
}

// Au bout de trente minutes sans rien faire, on oublie tout.
let veille;
for (const ev of ['click', 'keydown']) document.addEventListener(ev, () => {
  clearTimeout(veille);
  veille = setTimeout(() => compte && deconnecter(), 30 * 60000);
});
