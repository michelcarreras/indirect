'use strict';
// Notes : les vues de l'original que l'on sait remplir avec ce qu'envoie École Directe.
const ELEVE = '#2a78d6', CLASSE = '#eb6834';
let vueNotes = 'Évaluations';

const nombreFr = (s) => { const n = parseFloat(String(s ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
function svg(nom, attrs = {}, ...enfants) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', nom);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...enfants.flat(Infinity).filter((x) => x != null && x !== false));
  return e;
}
const legende = (avecEtendue) => el('div', { class: 'legende' }, [[ELEVE, 'Élève'], [CLASSE, 'Classe'], avecEtendue ? ['#465160', 'Min et max de la classe (trait)'] : null]
  .filter(Boolean).map(([c, t]) => { const i = el('i', {}); i.style.setProperty('--c', c); return el('span', {}, i, t); }));

// Une ligne par matière : barre de l'élève, barre de la classe, trait du min au max.
function barres(matieres) {
  const L = 700, g = 190, l = L - g - 46, pas = 46, x = (n) => g + (n / 20) * l, H = matieres.length * pas + 24;
  const bulle = (d) => svg('title', {}, `${d.nom} : élève ${d.moi ?? '-'}, classe ${d.classe ?? '-'}, min ${d.min ?? '-'}, max ${d.max ?? '-'}`);
  return svg('svg', { viewBox: `0 0 ${L} ${H}`, role: 'img', 'aria-label': 'Les moyennes par matière' },
    [0, 5, 10, 15, 20].map((n) => [svg('line', { x1: x(n), x2: x(n), y1: 0, y2: H - 20, stroke: '#cbd8ef' }),
      svg('text', { x: x(n), y: H - 6, 'text-anchor': 'middle', class: 'petit' }, String(n))]),
    matieres.map((d, i) => {
      const y = i * pas + 6;
      return svg('g', {}, bulle(d),
        svg('rect', { x: 0, y: y - 4, width: L, height: pas - 4, fill: 'transparent' }),
        svg('text', { x: g - 8, y: y + 16, 'text-anchor': 'end' }, d.nom.length > 26 ? d.nom.slice(0, 25) + '…' : d.nom),
        d.moi != null ? [svg('rect', { x: g, y, width: x(d.moi) - g, height: 12, fill: ELEVE }), svg('text', { x: x(d.moi) + 6, y: y + 10 }, String(d.moi).replace('.', ','))] : null,
        d.classe != null ? svg('rect', { x: g, y: y + 14, width: x(d.classe) - g, height: 12, fill: CLASSE }) : null,
        d.min != null && d.max != null ? svg('path', { d: `M${x(d.min)} ${y + 28}v8M${x(d.min)} ${y + 32}H${x(d.max)}M${x(d.max)} ${y + 28}v8`, stroke: '#465160', fill: 'none' }) : null);
    }));
}

function radar(matieres) {
  const L = 700, H = 440, cx = L / 2, cy = H / 2, R = 160, n = matieres.length;
  const point = (i, v) => { const a = (2 * Math.PI * i) / n - Math.PI / 2; return [cx + Math.cos(a) * R * v / 20, cy + Math.sin(a) * R * v / 20]; };
  const contour = (cle) => matieres.map((d, i) => point(i, d[cle] ?? 0).map((v) => v.toFixed(1)).join(',')).join(' ');
  return svg('svg', { viewBox: `0 0 ${L} ${H}`, role: 'img', 'aria-label': 'Radar des moyennes' },
    [5, 10, 15, 20].map((v) => [svg('polygon', { points: matieres.map((d, i) => point(i, v).join(',')).join(' '), fill: 'none', stroke: '#cbd8ef' }),
      svg('text', { x: cx + 3, y: cy - R * v / 20 - 2, class: 'petit' }, String(v))]),
    matieres.map((d, i) => {
      const [x, y] = point(i, 23.5);
      return svg('text', { x, y: y + 4, 'text-anchor': Math.abs(x - cx) < 20 ? 'middle' : x > cx ? 'start' : 'end' }, d.nom.length > 20 ? d.nom.slice(0, 19) + '…' : d.nom);
    }),
    [['classe', CLASSE], ['moi', ELEVE]].map(([cle, c]) => [svg('polygon', { points: contour(cle), fill: 'none', stroke: c, 'stroke-width': 2 }),
      matieres.map((d, i) => (d[cle] == null ? null : svg('circle', { cx: point(i, d[cle])[0], cy: point(i, d[cle])[1], r: 4, fill: c }, svg('title', {}, `${d.nom} : ${d[cle]}`))))]));
}

VUES.notes = async () => {
  const data = await lire('notes');
  const periodes = data.periodes || [];
  const notes = data.notes || [];
  // Par défaut, la dernière période qui contient des notes.
  if (!periodes.some((p) => p.codePeriode === periode)) {
    const simples = periodes.filter((p) => !p.annuel);
    periode = ([...simples].reverse().find((p) => notes.some((n) => n.codePeriode === p.codePeriode)) || simples[0] || periodes[0])?.codePeriode;
  }
  const p = periodes.find((x) => x.codePeriode === periode);
  if (!p) return [titre('Notes', precision()), el('p', {}, 'Pas encore de notes.')];
  const choix = el('select', { 'aria-label': 'Période', onchange: () => { periode = choix.value; ouvrir('notes'); } },
    periodes.map((x) => el('option', { value: x.codePeriode }, x.periode)));
  choix.value = periode;
  const ensemble = p.ensembleMatieres || {};
  const disciplines = (ensemble.disciplines || []).filter((d) => !d.groupeMatiere);
  // La période « Année » regroupe toutes les notes.
  const desNotes = (d) => notes.filter((n) => (p.annuel || n.codePeriode === periode) && n.codeMatiere === d.codeMatiere && (n.codeSousMatiere || '') === (d.codeSousMatiere || ''));
  const tete = [titre('Notes', precision(), choix),
    onglets(['Évaluations', 'Moyennes', 'Compétences', 'Graphiques'], vueNotes, (v) => { vueNotes = v; ouvrir('notes'); }),
    ensemble.moyenneGenerale ? el('p', {}, 'Moyenne générale : ', el('b', {}, ensemble.moyenneGenerale),
      ensemble.moyenneClasse ? el('span', { class: 'petit' }, `  classe : ${ensemble.moyenneClasse}`) : null) : null];

  if (vueNotes === 'Moyennes') {
    return [...tete, grille(['Matière', 'Élève', 'Classe', 'Min', 'Max', 'Appréciations'], disciplines.map((d) => [
      d.discipline, el('b', {}, d.moyenne || ''), d.moyenneClasse || '', d.moyenneMin || '', d.moyenneMax || '',
      (d.appreciations || []).filter(Boolean).map((t) => texte64(t))]))];
  }
  if (vueNotes === 'Compétences') {
    const lignes = disciplines.flatMap((d) => desNotes(d).flatMap((n) => (n.elementsProgramme || []).map((c) =>
      [d.discipline, n.devoir, c.descriptif || c.libelleCompetence || '', Number(c.valeur) > 0 ? `${c.valeur} / 4` : 'Non évalué'])));
    return [...tete, lignes.length ? grille(['Matière', 'Devoir', 'Compétence', 'Niveau'], lignes) : vide('Aucune compétence évaluée sur cette période.')];
  }
  if (vueNotes === 'Graphiques') {
    const matieres = disciplines.filter((d) => !d.sousMatiere).map((d) => ({ nom: d.discipline, moi: nombreFr(d.moyenne), classe: nombreFr(d.moyenneClasse), min: nombreFr(d.moyenneMin), max: nombreFr(d.moyenneMax) }))
      .filter((d) => d.moi != null);
    if (!matieres.length) return [...tete, vide('Pas encore de moyennes à dessiner.')];
    return [...tete, el('h2', {}, 'Les moyennes par matière'), el('div', { class: 'graphe' }, legende(true), barres(matieres)),
      matieres.length > 2 ? [el('h2', {}, 'Radar des moyennes'), el('div', { class: 'graphe' }, legende(false), radar(matieres))] : null].flat();
  }
  const rangs = disciplines.map((d) => [d.discipline, el('b', {}, d.moyenne || ''),
    desNotes(d).map((n) => el('span', { class: 'n', title: `${n.devoir}, ${n.date}, coef. ${n.coef}` },
      n.valeur ? `${n.nonSignificatif ? '(' : ''}${n.valeur}/${n.noteSur}${n.nonSignificatif ? ')' : ''}` : 'évaluation'))]);
  return [...tete, grille(['Matière', 'Moyenne', 'Notes'], rangs)];
};
