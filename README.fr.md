# Bambu Lab

Français · [English](README.md) · [Autres plugins Pi Roam](https://edikabe.github.io/pi-roam-plugins/)

Suivez une impression sur votre Bambu Lab P2S à côté d’une conversation Pi Roam. Le tableau de bord affiche la progression, le temps restant, les températures de la buse et du plateau, les emplacements de l’AMS et, si vous le souhaitez, les images de la caméra. Un agent peut lire le dernier relevé, mais il n’a aucun outil pour accéder à la caméra ou commander l’imprimante.

Cette intégration non officielle pour macOS fonctionne **en lecture seule** avec une imprimante locale par serveur Pi. Elle s’abonne aux rapports MQTT sans publier de commande, pas même `pushall`. Elle ne permet ni de trancher un modèle ni de lancer ou d’annuler une impression. Elle n’utilise aucun compte cloud Bambu.

## Langue

Dans les préférences de Pi Roam, ouvrez **Langue et région** ou conservez la langue du navigateur. Le tableau de bord passe immédiatement du français à l’anglais (langue de repli) ou à l’allemand. Les dates et heures des relevés, les mesures, les alertes et les commandes de la caméra suivent votre choix. Les états du micrologiciel comme `RUNNING`, les noms des produits de l’AMS et le relevé brut transmis à l’agent restent inchangés.

## Configurer l’imprimante

1. Sur un réseau local de confiance, activez l’accès local sur l’imprimante. Notez son adresse IPv4 privée, son numéro de série et son code d’accès au réseau local. Ne saisissez ce code ni dans la conversation ni dans le fichier de configuration ni dans le dépôt.
2. Sur le Mac qui héberge Pi, créez `~/Library/Application Support/pi-roam-bambulab/printer.json`. Réservez l’accès à votre compte : `0700` pour le répertoire et `0600` pour le fichier. Remplacez les deux valeurs de l’exemple. Le champ `host` doit contenir une adresse IPv4 privée (RFC 1918), pas une URL ni un nom d’hôte.

   ```json
   { "host": "192.168.1.50", "serial": "EXAMPLESERIAL01" }
   ```

3. Dans **Trousseaux d’accès**, ajoutez un mot de passe générique au trousseau de session. Saisissez `edikabe.bambulab` comme nom de l’élément, le numéro de série exact comme nom de compte et le code d’accès au réseau local comme mot de passe. Le plugin le récupère localement avec la commande macOS `security`.
4. Dans Pi Roam, ouvrez **Plugins → Ajouter un plugin** et saisissez `git:github.com/edikabe/pi-roam-bambulab`. Avec un compte administrateur, créez un élément **Bambu Lab P2S** dans un espace de travail privé et ouvrez son tableau de bord.
5. Attendez un relevé de l’imprimante. Vérifiez son horodatage : un tableau de bord vide ou des données anciennes ne signifient pas que l’imprimante est à l’arrêt. Rechargez le plugin après tout changement d’adresse ou d’identifiants.

### Caméra facultative

Activez la vidéo en direct sur le réseau local de l’imprimante et installez FFmpeg à l’emplacement `/opt/homebrew/bin/ffmpeg` (Homebrew sur Mac Apple Silicon). Avec un compte administrateur, cliquez sur **Afficher la caméra**. Le serveur décode le flux local à la demande et fournit des images JPEG. **Masquer la caméra** arrête les requêtes. Le décodeur partagé s’arrête après cinq secondes sans requête. La télémétrie fonctionne aussi sans décodeur.

## Accès des agents

Demandez par exemple : **« Que fait l’imprimante et de quand date son dernier relevé ? »** L’outil nécessite l’autorisation de lecture sur un élément `edikabe.bambulab.printer` existant. Exemple en mode code :

```js
const printers = await tools.pi__things__workspace__things({ kind: 'edikabe__bambulab__printer' });
const printer = printers.find(p => p.may.includes('read') && !p.hidden);
if (!printer) throw Error('Aucune imprimante accessible en lecture dans cette session');
return await tools.edikabe__bambulab__printer__status({ printer: printer.thing });
```

Vérifiez `state`, `error` et `updated` (horodatage Unix en millisecondes) avant d’utiliser `progress` (%), `remaining` (minutes), `nozzle` ou `bed` (°C). Les champs facultatifs `product`, `filamentId` et `reference` de chaque emplacement proviennent de l’imprimante. Le plugin ne les déduit pas de la couleur. Une référence n’est pas nécessairement un code article commercial.

## Dépannage

| Symptôme | Vérification |
| --- | --- |
| En attente de télémétrie | Vérifiez les réglages réseau de l’imprimante, le pare-feu, le numéro de série et l’entrée du trousseau. Un client passif doit parfois attendre un rapport complet. |
| Données AMS manquantes | Un rapport partiel peut omettre des emplacements. Une liste AMS vide efface les emplacements précédents. |
| Télémétrie expirée ou imprimante hors ligne | Les valeurs disparaissent à la déconnexion ou après 90 secondes sans relevé. Vérifiez l’imprimante avant d’intervenir. |
| Bouton de caméra absent | Vérifiez l’autorisation Caméra (administrateurs par défaut). En cas d’erreur de flux, vérifiez la vidéo en direct sur le réseau local, FFmpeg et le port TCP 322. |

## Sécurité et mises à niveau

Toutes les personnes ayant accès en lecture voient la même télémétrie, y compris les matériaux et les couleurs. L’accès à la caméra est distinct. Limitez les membres de l’espace de travail et l’accès à la machine qui héberge Pi : le plugin exécute du code de confiance sur le serveur et lit le code d’accès au réseau local. Ne publiez pas de relevés réels, d’images, de numéros de série ni d’informations sur votre réseau dans les tickets.

La connexion MQTT utilise TLS 1.2 sur le port 8883, vérifie le numéro de série comme nom du serveur et s’appuie sur le certificat racine public BBL de `src/ca.ts` ([source](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/custom_components/bambu_lab/pybambu/certs/bambu.cert), SHA-256 `030BCA81CECE18B7EFF3CFD2B75D09D3EFCA893BC069609E37FA04257FE4D840`). Ne désactivez jamais la vérification des certificats pour résoudre un problème de connexion.

Vous migrez depuis un autre identifiant de plugin ? Recréez l’élément et ses autorisations, puis actualisez les références aux outils. Utilisez `edikabe.bambulab` comme nom de service dans le trousseau. Pi Roam ne transfère pas les panneaux entre identifiants de plugins. Le chemin du fichier JSON de l’imprimante ne change pas.

Consultez les [notes sur le réseau local](docs/p2s-lan-fr.md), le [guide de développement](CONTRIBUTING.fr.md) et le [journal des modifications](CHANGELOG.md).
