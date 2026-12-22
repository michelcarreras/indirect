<?php
// Formulaire de contact. L'adresse de destination reste côté serveur.
declare(strict_types=1);
ini_set('display_errors', '0');
// L'adresse n'est pas dans le dépôt (public) : le déploiement écrit contact-config.php.
$config = __DIR__ . '/contact-config.php';
$destinataire = is_file($config) ? (string)(require $config) : '';

header('Cache-Control: no-store');
$nom = $mail = $texte = $erreur = '';
$envoye = false;

if ($destinataire === '') $erreur = 'Le formulaire n’est pas encore activé.';
elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $champ = fn(string $c): string => is_string($_POST[$c] ?? null) ? trim($_POST[$c]) : '';
    [$nom, $mail, $texte] = [$champ('nom'), $champ('mail'), $champ('texte')];
    $origine = parse_url($_SERVER['HTTP_ORIGIN'] ?? '', PHP_URL_HOST);
    $hote = explode(':', $_SERVER['HTTP_HOST'] ?? '')[0];

    if ($origine && $origine !== $hote) $erreur = 'Envoi refusé.';
    elseif ($champ('site') !== '') $envoye = true; // champ piège rempli par un robot : on jette
    elseif (!filter_var($mail, FILTER_VALIDATE_EMAIL) || strlen($mail) > 200) $erreur = 'Indiquez une adresse e-mail valide.';
    elseif ($texte === '' || strlen($texte) > 5000) $erreur = 'Écrivez votre remarque (5 000 caractères au plus).';
    else {
        $nom = mb_substr(preg_replace('/[\x00-\x1f]+/', ' ', $nom), 0, 80);
        $expediteur = 'ne-pas-repondre@' . preg_replace('/[^a-z0-9.-]/i', '', $hote);
        $envoye = mail(
            $destinataire,
            mb_encode_mimeheader('Indirect : remarque sur l’interface', 'UTF-8'),
            "De : $nom <$mail>\n\n$texte\n",
            ['From' => $expediteur, 'Reply-To' => $mail, 'Content-Type' => 'text/plain; charset=utf-8']
        );
        if (!$envoye) $erreur = 'L’envoi a échoué. Réessayez plus tard.';
    }
}
$h = fn(string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
?>
<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Contact - Indirect</title>
<link rel="stylesheet" href="style.css">
</head>
<body>
<header><strong>Indirect</strong> <span class="note">non officiel</span> <a href="./">Retour au site</a></header>
<main id="accueil">
  <h1>Contact</h1>
<?php if ($envoye): ?>
  <p>Merci, votre message est parti.</p>
<?php else: ?>
  <p>Des améliorations sont possibles. Vos remarques ne doivent porter que sur l’interface ou la présentation.</p>
  <p><b>Pas sur le contenu</b> (notes, devoirs, emploi du temps, messages, accès au compte) : il dépend uniquement d’École Directe et de votre établissement.</p>
  <p>N’écrivez jamais votre mot de passe ici. Votre message et votre adresse arrivent dans ma boîte mail.</p>
  <?php if ($erreur): ?><p class="controle" role="alert"><?= $h($erreur) ?></p><?php endif ?>
  <form method="post">
    <label>Nom <input name="nom" maxlength="80" value="<?= $h($nom) ?>"></label>
    <label>Votre e-mail <input name="mail" type="email" required value="<?= $h($mail) ?>"></label>
    <label>Remarque <textarea name="texte" rows="7" required maxlength="5000"><?= $h($texte) ?></textarea></label>
    <label class="piege" aria-hidden="true">Site <input name="site" tabindex="-1" autocomplete="off"></label>
    <button>Envoyer</button>
  </form>
<?php endif ?>
</main>
<footer>by MdS 2026</footer>
</body>
</html>
