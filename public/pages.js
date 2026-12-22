'use strict';
// Les autres menus. Les formats d'École Directe ne sont pas tous publiés :
// là où l'on ne sait pas, `fiche` affiche ce qui arrive, sans rien inventer.

const parents = () => qui === 'P';
const boiteCourante = () => (parents() ? { boite: 'familles', bid: String(compte.id), eleve: undefined } : { boite: 'eleves', bid: String(qui) });
const entete = (nom, ...plus) => titre(nom, parents() ? null : precision(), ...plus);
const vide = (t) => el('p', { class: 'petit' }, t);
const jourFr = (d) => String(d || '').slice(0, 10).replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3/$2/$1');
const euros = (n) => (typeof n === 'number' ? n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' }) : '');
const carte = (...c) => el('article', { class: 'carte' }, ...c);
const tableau = (lignes) => (lignes.length ? el('div', { class: 'liste' }, lignes) : null);
const rangee = (gauche, droite) => el('div', { class: 'rangee' }, el('span', {}, gauche), droite);
const fichier = (id, type, nom) => el('button', { class: 'lien', onclick: () => telecharger(id, type, nom) }, nom);
const onglets = (noms, actif, choisir) => el('div', { class: 'onglets' }, noms.map((n) =>
  el('button', { 'aria-current': n === actif ? 'page' : null, onclick: () => choisir(n) }, n)));
// Tableau à en-têtes ; il défile de côté sur les petits écrans.
const grille = (entetes, lignes) => el('div', { class: 'defile' }, el('table', {},
  el('tr', {}, entetes.map((t) => el('th', {}, t))), lignes.map((l) => el('tr', {}, l.map((c) => el('td', {}, c))))));
const texte64 = (s) => (s && /^[A-Za-z0-9+/=\s]+$/.test(s) && s.replace(/\s/g, '').length % 4 === 0 && s.length > 7 ? riche(b64(s)) : s ? riche(s) : null);

const TECHNIQUE = /^(id|uid|code|idLogin|token|photo|logo|couleur|color|html)$|^id[A-Z]|Id$|Token$/;
const libelle = (cle) => cle.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()).toLowerCase().replace(/^./, (c) => c.toUpperCase());
// Affichage lisible d'une réponse au format inconnu.
function fiche(v, profondeur = 0) {
  if (v == null || v === '' || profondeur > 4) return null;
  if (typeof v === 'boolean') return el('span', {}, v ? 'Oui' : 'Non');
  if (typeof v !== 'object') return el('span', {}, /^\d{4}-\d\d-\d\d/.test(v) ? jourFr(v) : String(v));
  if (Array.isArray(v)) {
    const l = v.map((x) => fiche(x, profondeur + 1)).filter(Boolean);
    return l.length ? el('div', {}, l.map((x) => carte(x))) : null;
  }
  const paires = Object.entries(v).filter(([k]) => !TECHNIQUE.test(k)).map(([k, x]) => {
    const rendu = /^(contenu|content|detail|resume)$/i.test(k) && typeof x === 'string' ? texte64(x) : fiche(x, profondeur + 1);
    return rendu ? [el('dt', {}, libelle(k)), el('dd', {}, rendu)] : null;
  }).filter(Boolean);
  return paires.length ? el('dl', { class: 'fiche' }, paires) : null;
}

VUES.accueil = async () => {
  const data = await lire('accueil', boiteCourante());
  const mots = data?.postits || [];
  return [entete('Accueil'), ...(mots.length ? mots.map((p) => carte(
    el('p', { class: 'petit' }, [p.dateDebut && jourFr(p.dateDebut), p.auteur && [p.auteur.prenom, p.auteur.nom].filter((x) => x && x !== '-').join(' ')].filter(Boolean).join(' · ')),
    texte64(p.contenu))) : [vide('Aucune annonce de l’établissement.')])];
};

// Sélecteur d'année, comme l'original : '' désigne l'année en cours.
function choixAnnee(valeur, changer) {
  const debut = Number((compte.annee || '').slice(0, 4)) || new Date().getFullYear();
  const s = el('select', { 'aria-label': 'Année', onchange: () => changer(s.value) },
    el('option', { value: '' }, `${debut}-${debut + 1} (en cours)`), [1, 2].map((i) => el('option', { value: `${debut - i}-${debut - i + 1}` }, `${debut - i}-${debut - i + 1}`)));
  s.value = valeur;
  return s;
}

const CATEGORIES = [['administratifs', 'Administratif'], ['viescolaire', 'Vie scolaire'], ['notes', 'Notes'], ['factures', 'Factures'], ['inscriptions', 'Inscription / Réinscription'], ['entreprises', 'Entreprises']];
VUES.documents = async (annee = '') => {
  const data = await lire('documents', { ...boiteCourante(), annee });
  const prenom = (id) => compte.eleves.find((e) => e.id === Number(id))?.prenom;
  const ligne = (d) => rangee(
    [el('button', { class: 'lien', onclick: () => telecharger(d.id, d.type || '', d.libelle || 'document', annee) }, d.libelle || 'Document'),
      d.signatureDemandee && !d.signature?.dateValidation ? el('b', { class: 'controle' }, ' à signer sur le site officiel') : null],
    el('span', { class: 'petit' }, d.signature?.dateValidation ? 'Signé le ' + jourFr(d.signature.dateValidation) : jourFr(d.date)));
  const blocs = CATEGORIES.flatMap(([cle, nom]) => {
    const liste = data?.[cle] || [];
    if (cle === 'entreprises' && !liste.length) return [];
    const groupes = new Map();
    for (const d of liste) {
      const pour = prenom(d.idEleve) ? 'Pour ' + prenom(d.idEleve) : 'Pour la famille';
      groupes.set(pour, [...(groupes.get(pour) || []), d]);
    }
    return [el('h2', {}, nom), ...(liste.length ? [...groupes].flatMap(([pour, l]) => [el('h3', {}, pour), tableau(l.map(ligne))]) : [vide('Aucun document')])];
  });
  return [entete('Documents', choixAnnee(annee, (a) => ouvrir('documents', qui, a))), ...blocs];
};

VUES.coordonnees = async () => {
  const data = await lire('coordonnees', boiteCourante());
  return [entete('Vos informations'), vide('Consultation seulement : pour les modifier, passez par le site officiel.'), fiche(data) || vide('Rien à afficher.')];
};

VUES.inscription = async () => {
  const data = await lire('inscription', boiteCourante());
  return [entete('Dossier d’inscription'), vide('Consultation seulement.'), fiche(data) || vide('Aucun dossier en cours.')];
};

VUES.formulaires = async () => {
  const data = await lire('formulaires', parents() ? boiteCourante() : {});
  const liste = Array.isArray(data) ? data : data?.forms || data?.sondages || data?.formulaires || [];
  return [entete('Formulaires & sondages'), vide('Les réponses se font sur le site officiel.'),
    ...(liste.length ? liste.map((f) => carte(el('h3', {}, f.titre || f.title || f.libelle || 'Sans titre'),
      el('p', { class: 'petit' }, [f.dateDebut && 'du ' + jourFr(f.dateDebut), f.dateFin && 'au ' + jourFr(f.dateFin),
        f.dateReponse || f.reponse?.date ? 'Répondu le ' + jourFr(f.dateReponse || f.reponse.date) : f.statut || f.status].filter(Boolean).join(' ')),
      f.description ? riche(f.description) : null)) : [vide('Aucun formulaire ni sondage.')])];
};

const poids = (o) => (!o ? '' : o < 1e6 ? Math.ceil(o / 1000) + ' Ko' : (o / 1e6).toFixed(1).replace('.', ',') + ' Mo');

// Explorateur commun au cloud et aux espaces de travail.
function explorateur(genre, numero) {
  const zone = el('div', {});
  const pile = [];
  async function aller(noeud, chemin) {
    zone.replaceChildren(vide('Chargement…'));
    try {
      let n = noeud;
      if (!n || !n.children?.length) {
        const data = await lire('cloud', { genre, numero: String(numero), chemin });
        n = (Array.isArray(data) ? data[0] : data) || { children: [] };
      }
      pile.push({ n, chemin });
      dessiner();
    } catch (e) { zone.replaceChildren(vide(e.message)); }
  }
  function dessiner() {
    const { n } = pile[pile.length - 1];
    const lignes = (n.children || []).map((c) => {
      const nom = c.libelle || c.titre || 'Sans nom';
      const marque = `\\${genre}\\${numero}`;
      const dossier = Array.isArray(c.children) || c.type === 'folder';
      const qui_ = c.proprietaire ? [c.proprietaire.prenom, c.proprietaire.nom].filter(Boolean).join(' ') : '';
      return [dossier
        ? el('button', { class: 'lien', onclick: () => aller(c, String(c.id).slice(String(c.id).indexOf(marque) + marque.length)) }, '📁 ' + nom)
        : fichier(c.id, 'CLOUD', nom), jourFr(c.date), qui_, dossier ? '' : poids(c.taille)];
    });
    zone.replaceChildren(...[pile.length > 1 ? el('button', { class: 'simple', onclick: () => { pile.pop(); dessiner(); } }, 'Dossier précédent') : null,
      lignes.length ? grille(['Nom', 'Date', 'Propriétaire', 'Taille'], lignes) : vide('Le dossier est vide.')].filter(Boolean));
  }
  aller(null, '');
  return zone;
}

VUES.cloud = async () => [entete('Mon cloud'), vide('Consultation et téléchargement seulement.'), explorateur('E', qui)];

VUES.espaces = async () => {
  const data = await lire('espaces', boiteCourante());
  const liste = Array.isArray(data) ? data : data?.espaces || [];
  const contenu = el('div', {});
  return [entete('Espaces de travail'),
    ...(liste.length ? liste.map((e) => carte(el('button', { class: 'lien', onclick: () => contenu.replaceChildren(el('h2', {}, e.titre || e.libelle || 'Espace'), explorateur('W', e.id)) }, e.titre || e.libelle || 'Espace'),
      e.resume ? texte64(e.resume) : null)) : [vide('Aucun espace de travail.')]), contenu];
};

VUES.finances = async (onglet = 'Votre compte') => {
  const tete = [entete('Situation financière'), onglets(['Votre compte', 'Vos factures'], onglet, (n) => ouvrir('finances', qui, n))];
  if (onglet === 'Vos factures') {
    const docs = await lire('documents', { ...boiteCourante(), annee: '' });
    return [...tete, tableau((docs?.factures || []).map((d) => rangee(fichier(d.id, d.type || 'Facture', d.libelle || 'Facture'),
      el('span', { class: 'petit' }, jourFr(d.date))))) || vide('Aucune facture.')];
  }
  const data = await lire('finances', boiteCourante());
  const comptes = data?.comptes || [];
  const jour = (d) => (/^\d{4}-\d\d-\d\d/.test(d || '') ? new Date(d.slice(0, 10) + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : d || '');
  const nombre = (n) => Math.abs(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ligne = (avant) => (e) => [jour(e.date),
    [avant, e.libelle || '', e.idPieceJointe ? [' ', fichier(e.idPieceJointe, 'Facture', 'Consulter')] : null],
    typeof e.montant === 'number' && e.montant < 0 ? el('span', { class: 'montant' }, nombre(e.montant)) : '',
    typeof e.montant === 'number' && e.montant >= 0 ? el('span', { class: 'montant' }, nombre(e.montant)) : ''];
  return [...tete, vide('Les paiements et le mode de règlement se gèrent sur le site officiel.'),
    ...(comptes.length ? comptes.flatMap((c) => {
      const lignes = [...(c.ecritures || []).map(ligne('')), ...(c.avenir || []).map(ligne('À venir : '))];
      const acomptes = c.accomptesEtCautions || c.acomptesEtCautions || [];
      return [el('h2', {}, c.libelle || c.libelleCompte || c.codeCompte || 'Compte'),
        typeof c.solde === 'number' ? el('p', {}, c.solde < 0 ? 'Solde débiteur : ' : 'Solde créditeur : ', el('b', {}, euros(c.solde))) : null,
        lignes.length ? grille(['Date', 'Libellé', 'Débit', 'Crédit'], lignes) : vide('Aucune écriture.'),
        acomptes.length ? [el('h3', {}, 'Acomptes et cautions versés'), acomptes.map((x) => (typeof x === 'string' ? el('p', {}, x) : fiche(x)))] : null];
    }) : [vide('Aucun compte.')])];
};

VUES.carnet = async () => {
  const data = await lire('carnet');
  const liste = [...(data?.correspondances || [])].sort((a, b) => String(b.dateCreation).localeCompare(a.dateCreation));
  const heure = (d) => (String(d || '').length >= 16 ? ' à ' + String(d).slice(11, 16) : '');
  return [entete('Carnet de correspondance'), vide('Pour ajouter une correspondance, passez par le site officiel.'), ...(liste.length ? liste.map((c) => carte(
    el('p', {}, 'Auteur : ', el('b', {}, [c.auteur?.prenom, c.auteur?.nom].filter(Boolean).join(' ') || '—'),
      el('span', { class: 'petit' }, '  ' + jourFr(c.dateCreation) + heure(c.dateCreation))),
    el('h3', {}, 'Objet : ' + (c.type || 'Communication')),
    c.contenu ? texte64(c.contenu) : null,
    c.urlFichier ? fichier(c.urlFichier, 'CORRESPONDANCE', 'Voir le document') : null,
    c.isSignatureDemandee && !c.signature ? el('p', { class: 'controle' }, 'Signature demandée, à faire sur le site officiel.') : null)) : [vide('Aucune correspondance.')])];
};

VUES.viescolaire = async (onglet = 'Évènements') => {
  const tete = [entete('Vie scolaire'), onglets(['Évènements', 'Autorisations annuelles'], onglet, (n) => ouvrir('viescolaire', qui, n))];
  if (onglet !== 'Évènements') {
    const data = await lire('autorisations');
    return [...tete, fiche(data?.autorisations || data) || vide('Aucune autorisation.')];
  }
  const data = await lire('viescolaire');
  const propre = (t) => String(t || '').replace(/\n/g, ' ').trim();
  const quand = (a) => propre(a.displayDate || jourFr(a.date));
  const absences = data?.absencesRetards || [];
  const autres = data?.sanctionsEncouragements || [];
  const bravo = (a) => /mention|f[ée]licit|encourag|compliment|r[ée]compense/i.test(`${a.typeElement} ${a.libelle}`);
  const felicitations = autres.filter(bravo), sanctions = autres.filter((a) => !bravo(a));
  const compteur = (n, mot) => el('span', {}, el('b', {}, String(n)), ` ${mot}${n > 1 ? 's' : ''}`);
  const section = (nom, entetes, lignes) => [el('h2', {}, nom), lignes.length ? grille(entetes, lignes) : vide('Rien à signaler.')];
  return [...tete,
    el('p', { class: 'compteurs' },
      compteur(absences.filter((a) => /retard/i.test(a.typeElement)).length, 'retard'),
      compteur(absences.filter((a) => !/retard/i.test(a.typeElement)).length, 'absence'),
      compteur(sanctions.length, 'incident'), compteur(felicitations.length, 'mention')),
    ...section('Absences et retards', ['Absence / Retard', 'Durée', 'Justifiée ?', 'Motif'], absences.map((a) => [quand(a), propre(a.libelle),
      el('span', { class: a.justifie ? '' : 'controle' }, a.justifie ? 'Oui' : 'Non'), [propre(a.motif), propre(a.commentaire)].filter(Boolean).join(' · ')])),
    ...section('Sanctions, punitions et incidents', ['Type', 'Date', 'Motif', 'Par', 'Date de déroulement'],
      sanctions.map((a) => [propre(a.typeElement), quand(a), [a.libelle, a.motif, a.commentaire].map(propre).filter(Boolean).join(' · '), propre(a.par), propre(a.dateDeroulement)])),
    ...section('Félicitations', ['Mention', 'Date', 'Motif', 'Par'],
      felicitations.map((a) => [propre(a.typeElement), quand(a), [a.libelle, a.motif, a.commentaire].map(propre).filter(Boolean).join(' · '), propre(a.par)])),
    data?.permisPoint && fiche(data.permisPoint) ? [el('h2', {}, 'Permis à points'), fiche(data.permisPoint)] : null,
    data?.dispenses?.length ? [el('h2', {}, 'Dispenses'), fiche(data.dispenses)] : null].flat(Infinity);
};

VUES.viedeclasse = async () => {
  const classe = eleveCourant()?.classe;
  if (!classe) return [entete('Vie de classe'), vide('Classe inconnue.')];
  const data = await lire('viedeclasse', { classe: String(classe) });
  return [entete('Vie de classe'), fiche(data) || vide('Aucun contenu n’est disponible.')];
};

VUES.manuels = async () => {
  const data = await lire('manuels');
  const liste = Array.isArray(data) ? data : data?.manuels || [];
  return [entete('Manuels & ressources'), tableau(liste.map((m) => {
    const url = m.url || m.lienEleve || '';
    const nom = m.libelle || m.titre || m.nom || 'Manuel';
    return rangee(/^https?:\/\//i.test(url) ? el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, nom) : nom, el('span', { class: 'petit' }, m.editeur || ''));
  })) || vide('Aucun manuel numérique.')];
};
