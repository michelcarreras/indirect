<?php
// Faux École Directe, données inventées. Identifiant : demo / motdepasse : essai&+"é
header('Content-Type: application/json');
$chemin = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$d = json_decode($_POST['data'] ?? '{}', true) ?: [];
$r = function ($data, $code = 200) { echo json_encode(['code' => $code, 'token' => '', 'message' => '', 'data' => $data]); exit; };
$b = 'base64_encode';
$j = fn($n) => date('Y-m-d', strtotime("+$n day"));
$lundi = date('Y-m-d', strtotime('monday this week'));
if (str_ends_with($chemin, '/login.awp')) {
    if (isset($_GET['gtk'])) { setcookie('GTK', 'gtk-essai'); exit; }
    if (($_SERVER['HTTP_X_GTK'] ?? '') !== 'gtk-essai' || ($_COOKIE['GTK'] ?? '') !== 'gtk-essai') $r([], 505);
    if (!in_array($d['identifiant'] ?? '', ['demo', 'parent'], true) || ($d['motdepasse'] ?? '') !== 'essai&+"é') $r([], 505);
    header('X-Token: jeton-essai');
    if (!isset($d['fa'])) $r([], 250);
    if ($d['identifiant'] === 'parent') $r(['accounts' => [['id' => 3, 'typeCompte' => '1', 'prenom' => 'Claude', 'anneeScolaireCourante' => '2026-2027', 'main' => true, 'profile' => ['eleves' => [['id' => 7, 'prenom' => 'Camille', 'nom' => 'Essai', 'classe' => ['id' => 44, 'libelle' => 'SIXIEME A']], ['id' => 8, 'prenom' => 'Sacha', 'nom' => 'Essai']]]]]]);
    $r(['accounts' => [['id' => 7, 'typeCompte' => 'E', 'prenom' => 'Camille', 'anneeScolaireCourante' => '2026-2027', 'main' => true]]]);
}
if (($_SERVER['HTTP_X_TOKEN'] ?? '') !== 'jeton-essai') $r([], 520);
if (str_ends_with($chemin, '/doubleauth.awp')) {
    if ($_GET['verbe'] === 'get') $r(['question' => $b('Quelle est votre année de naissance ?'), 'propositions' => [$b('2010'), $b('2011')]]);
    $r(['cn' => $b('cn'), 'cv' => $b('cv')]);
}
if (preg_match('#/cahierdetexte/\d{4}-\d\d-\d\d\.awp$#', $chemin)) $r(['matieres' => [['matiere' => 'FRANÇAIS', 'nomProf' => 'Mme Exemple', 'aFaire' => ['contenu' => $b('<p>Lire les pages <b>12 à 18</b>.<img src=x onerror=alert(1)><a href="javascript:alert(1)">lien</a><script>alert(1)</script></p>'), 'documents' => [['libelle' => 'fiche.pdf']]]]]]);
if (str_ends_with($chemin, '/cahierdetexte.awp')) $r([$j(1) => [['matiere' => 'FRANÇAIS', 'effectue' => false, 'interrogation' => false], ['matiere' => 'MATHÉMATIQUES', 'effectue' => false, 'interrogation' => true]], $j(3) => [['matiere' => 'ANGLAIS', 'effectue' => true, 'interrogation' => false]], $j(4) => [['matiere' => 'HISTOIRE-GÉOGRAPHIE', 'effectue' => false, 'interrogation' => false]]]);
if (str_ends_with($chemin, '/emploidutemps.awp')) {
    $c = [];
    foreach (range(0, 4) as $i) foreach ([['08', 'FRANÇAIS', '#e0a060'], ['09', 'MATHÉMATIQUES', '#6090d0'], ['10', 'ANGLAIS', '#60b080']] as [$h, $m, $col]) {
        $day = date('Y-m-d', strtotime("$lundi +$i day"));
        $c[] = ['matiere' => $m, 'start_date' => "$day $h:00", 'end_date' => "$day $h:55", 'salle' => 'B12', 'prof' => 'M. Exemple', 'color' => $col, 'isAnnule' => $i === 2 && $h === '09'];
    }
    $r($c);
}
if (str_ends_with($chemin, '/notes.awp')) $r(['periodes' => [['codePeriode' => 'A001', 'periode' => '1er trimestre', 'annuel' => false, 'ensembleMatieres' => ['moyenneGenerale' => '13,4', 'disciplines' => [['codeMatiere' => 'FR', 'discipline' => 'FRANÇAIS', 'moyenne' => '12,5'], ['codeMatiere' => 'MA', 'discipline' => 'MATHÉMATIQUES', 'moyenne' => '14,3']]]]], 'notes' => [['codePeriode' => 'A001', 'codeMatiere' => 'FR', 'devoir' => 'Dictée', 'date' => '2026-11-03', 'coef' => '1', 'valeur' => '12,5', 'noteSur' => '20'], ['codePeriode' => 'A001', 'codeMatiere' => 'MA', 'devoir' => 'Calcul', 'date' => '2026-11-10', 'coef' => '1', 'valeur' => '15', 'noteSur' => '20'], ['codePeriode' => 'A001', 'codeMatiere' => 'MA', 'devoir' => 'Géométrie', 'date' => '2026-12-01', 'coef' => '2', 'valeur' => '14', 'noteSur' => '20']]]);
// Messagerie inventée. Chaque écriture est notée dans ecritures.log, que le test relit.
$noter = function () use ($chemin, $d) { file_put_contents(getenv('JOURNAL') ?: '/dev/null', ($_GET['verbe'] ?? '') . " $chemin " . json_encode($d, JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND); };
if (str_ends_with($chemin, '/televersement.awp')) { $r(['unc' => 'tmp/' . $_FILES['file']['name'], 'libelle' => $_FILES['file']['name']]); }
if (str_ends_with($chemin, '/telechargement.awp')) { header('Content-Type: application/pdf'); echo 'contenu du fichier'; exit; }
if (str_contains($chemin, '/contacts/professeurs.awp')) $r(['contacts' => [['id' => 21, 'civilite' => 'Mme', 'nom' => 'EXEMPLE', 'prenom' => 'A.', 'classes' => [['matiere' => 'FRANÇAIS']]]]]);
if (str_contains($chemin, '/contacts/personnels.awp')) $r(['contacts' => [['id' => 31, 'civilite' => 'M.', 'nom' => 'MODELE', 'prenom' => 'B.', 'fonction' => ['libelle' => 'CPE']]]]);
if (str_contains($chemin, '/classeur')) { $noter(); $r(['id' => 5]); }
if (preg_match('#/messages/(\d+)\.awp$#', $chemin)) $r(['id' => 1, 'subject' => 'Sortie du 14 janvier', 'date' => '2026-12-18 10:00', 'from' => ['id' => 31, 'role' => 'A', 'name' => 'M. MODELE B.', 'nom' => 'MODELE'], 'to' => [['id' => 3, 'role' => '1', 'name' => 'Claude Essai']], 'content' => $b('<p>Bonjour,</p><p>Merci de rapporter l\'autorisation avant vendredi.</p>'), 'files' => [['id' => 90, 'libelle' => 'autorisation.pdf', 'type' => 'PIECE_JOINTE']]]);
if (str_ends_with($chemin, '/messages.awp')) {
    if (($_GET['verbe'] ?? '') !== 'get') { $noter(); $r([]); }
    $type = $_GET['typeRecuperation'];
    $m = fn($id, $sujet, $lu, $de = 'M. MODELE B.') => ['id' => $id, 'subject' => $sujet, 'from' => ['name' => $de], 'to' => [['name' => 'Claude Essai']], 'date' => '2026-12-18 10:00', 'read' => $lu, 'files' => $id === 1 ? [['id' => 90]] : []];
    $tous = ['received' => [$m(1, 'Sortie du 14 janvier', false), $m(2, 'Réunion parents-professeurs', true, 'Direction')], 'sent' => [$m(3, 'Absence de lundi', true)], 'draft' => [$m(4, 'À finir', true)], 'archived' => [], 'classeur' => []];
    if (($_GET['query'] ?? '') !== '') $tous['received'] = [$m(2, 'Réunion parents-professeurs', true, 'Direction')];
    if ($type === 'classeur') $r(['classeurs' => [['id' => 5, 'libelle' => 'Cantine']], 'messages' => ['received' => [$m(6, 'Menu de janvier', true)]]]);
    $r(['classeurs' => [['id' => 5, 'libelle' => 'Cantine']], 'messages' => [$type => $tous[$type]]]);
}
http_response_code(404); $r([], 404);
