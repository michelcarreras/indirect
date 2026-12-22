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
    if ($d['identifiant'] === 'parent') $r(['accounts' => [['id' => 3, 'typeCompte' => '1', 'prenom' => 'Claude', 'anneeScolaireCourante' => '2026-2027', 'main' => true, 'profile' => ['eleves' => [['id' => 7, 'prenom' => 'Camille'], ['id' => 8, 'prenom' => 'Sacha']]]]]]);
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
if (preg_match('#/messages/\d+\.awp$#', $chemin)) $r(['subject' => 'Sortie du 14 janvier', 'from' => ['name' => 'Vie scolaire'], 'content' => $b('<p>Bonjour,</p><p>Merci de rapporter l\'autorisation avant vendredi.</p>'), 'files' => []]);
if (str_ends_with($chemin, '/messages.awp')) $r(['messages' => ['received' => [['id' => 1, 'subject' => 'Sortie du 14 janvier', 'from' => ['name' => 'Vie scolaire'], 'date' => '2026-12-18 10:00', 'read' => false], ['id' => 2, 'subject' => 'Réunion parents-professeurs', 'from' => ['name' => 'Direction'], 'date' => '2026-12-10 09:00', 'read' => true]]]]);
http_response_code(404); $r([], 404);
