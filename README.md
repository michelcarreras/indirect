# Indirect (indirect.tarkalys.com)

**Connexion suspendue** depuis le 22/12/2026 (`SUSPENDU` dans `public/api.php`) : École Directe a signalé enregistrer et analyser les requêtes du relais.

Autre interface pour École Directe. PHP (relais), HTML, CSS et JavaScript, sans framework ni base.

Mise en ligne : chaque push sur `main` envoie `public/` par SFTP dans le dossier `indirect` de l'hébergement OVH (`.github/workflows/deployer.yml`), sans rien supprimer.
Secrets : `SFTP_HOST`, `SFTP_USER`, `SFTP_PASSWORD`, et `CONTACT_EMAIL` pour activer le formulaire de contact. PHP 8.1 au minimum, avec certificat SSL actif. Ne pas ajouter de `.ovhconfig` sans regarder : il vaut pour tout l'hébergement.
Premier contrôle : se connecter avec un faux identifiant. « Identifiant ou mot de passe incorrect » montre que le serveur atteint École Directe. Puis envoyer un message de contact et regarder aussi les indésirables.
Journaux : OVH les garde sans qu'on puisse les couper (environ 12 mois : article 5.2.3 des conditions d'hébergement web et forum OVHcloud).
Pas encore en ligne : il faut l'accord du responsable.

## Essai avec des données inventées

    php -S 127.0.0.1:8081 test/faux-ed.php
    ED_API_BASE=http://127.0.0.1:8081/v3 php -d sendmail_path="tee mail.txt" -S 127.0.0.1:8080 -t public

Comptes : `demo` (élève) ou `parent`, mot de passe `essai&+"é`. `test/essai.mjs` (playwright-core) rejoue le parcours.

## Non vérifié

- Connexion réelle : le relais s'annonce sous son nom (pas de faux navigateur). École Directe peut le refuser ; dans ce cas on s'arrête.
- Formats réels des réponses (tirés de https://github.com/EduWireApps/ecoledirecte-api-docs).
- Envoi réel du courriel de contact.

## Limites

Messagerie complète sauf le paramétrage (signature, transfert). Les formats d'écriture viennent de clients libres publics ; ils sont testés sur le faux serveur seulement.
Tous les menus sont là sauf « Mes Applis » (adresse inconnue). Pas de paiement, de signature, de réponse aux formulaires, de justification d'absence ni de modification des coordonnées. Plusieurs formats de réponse ne sont pas publiés : ces écrans restent à vérifier sur un compte réel.
La question de vérification peut revenir à chaque connexion, puisque rien n'est gardé.
Avant ouverture au public : mentions légales (nom du responsable).
