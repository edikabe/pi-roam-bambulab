# P2S Combo : notes sur le suivi local

Français · [English](p2s-lan.md)

Une Combo est une P2S avec ses accessoires. Le [profil Bambu Studio](https://github.com/bambulab/BambuStudio/blob/9d78c04efd9d0bb9354c1b7ee547a291c5d9f50e/resources/profiles/BBL/machine/Bambu%20Lab%20P2S.json#L1-L15) identifie l’imprimante par le code `N7`, sans préciser la configuration de l’AMS. Utilisez les emplacements réellement signalés par l’imprimante. Ces références techniques ne garantissent pas la compatibilité avec tous les micrologiciels.

## Transport

- [Configuration du réseau local et différences avec le cloud](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/README.md#L371-L384). Utilisez le numéro de série et non le nom réseau. La connexion MQTT locale utilise TLS sur le port 8883 avec le compte `bblp`. Le [client de référence](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/custom_components/bambu_lab/pybambu/bambu_client.py#L1216-L1221) signale un problème de négociation TLS 1.3 avec le micrologiciel 01.02.00.00 de la P2S. Ce plugin utilise TLS 1.2 pour MQTT et vérifie les certificats.
- Le plugin s’abonne à `device/<serial>/report`. Une mise à jour complète avec [`pushall`](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/custom_components/bambu_lab/pybambu/commands.py#L87) nécessiterait de publier un message sur un sujet de requête. Le plugin ne le fait jamais. Il fusionne les rapports partiels `push_status` et laisse vides les champs indisponibles. Voir le [modèle de rapport](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/custom_components/bambu_lab/pybambu/models.py#L7283-L7299).
- L’aperçu facultatif utilise RTSPS sur le port 322. Un relais accessible uniquement en boucle locale relie le décodeur local au flux TLS. Le code d’accès au réseau local n’apparaît pas dans la ligne de commande de FFmpeg. Réservez l’accès à la machine et aux comptes locaux aux personnes de confiance.

## Limites

Suivre l’état de l’imprimante et envoyer des commandes sont deux opérations distinctes. N’activez pas le [mode développeur sur le réseau local](https://wiki.bambulab.com/en/knowledge-sharing/enable-lan-mode) simplement parce que vous pensez que la réception de l’état exige des commandes signées. Certains réglages du réseau local modifient le fonctionnement des services cloud et mobiles. Vérifiez les [prérequis du micrologiciel et de la vidéo en direct](https://github.com/greghesp/ha-bambulab/blob/596555141453a94cd109e6bc1d9bbde70e462fe8/README.md#L386-L416) pour votre appareil.

Les libellés des emplacements de l’AMS correspondent aux champs `tray_sub_brands`, `tray_info_idx` et `tray_id_name`. Le plugin ne divulgue pas les identifiants des bobines ou des étiquettes, ne pilote pas le séchage et ne demande pas les miniatures des fichiers.
