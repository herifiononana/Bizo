# Décisions : activation par jeton signé (option A)

Statut : **implémenté** (code écrit, non testé sur appareil). Il reste à lancer `npm run license:init` puis à construire l'APK. Dernière mise à jour : 2026-11-30.

## Contexte
Le système actuel (clé unique `VALID_KEY` + compteur de 30 jours, voir `hooks/useActivation.tsx`) est contournable :
essai qui ne démarre jamais, vidage des données, clé écrite dans le code, horloge modifiable.
On le remplace par des **jetons signés générés par l'app elle-même** (mode admin), sans serveur ni PC.

## Choix retenus
| Sujet | Décision |
|---|---|
| Approche | **Option A** : jeton signé envoyé au client (lien `bizo://activate?token=...` ou jeton collé). Pas de serveur pour le moment. |
| Signature | Ed25519 (asymétrique). L'APK contient seulement la clé publique. |
| Génération des jetons | **Dans l'app** (mode admin), sans autre PC. Clé privée jamais stockée : recalculée en mémoire à partir de la phrase secrète, puis effacée. |
| Phrase secrète | **3 mots** (choisis par le propriétaire). Jamais écrite dans le dépôt ni connue de l'assistant. |
| Premier lancement | **Verrouillage immédiat** : sans jeton valide, l'app est bloquée (pas d'essai gratuit). |
| Durée d'un abonnement | **Date de fin choisie à l'émission** (pas de durée fixe de 30 jours). |
| Renouvellement | **La nouvelle date de fin remplace l'ancienne** (les jours restants ne s'ajoutent pas). |
| Accès au mode admin | **Appui long sur le titre « Tableau de bord »** (et sur « Application non activée » quand l'app est verrouillée), puis saisie de la phrase. |
| Téléphone du propriétaire | **Verrouillé comme un client** : il s'émet un jeton comme les autres. |
| Message WhatsApp | **Jeton seul** (pas de lien ni de texte) : le client le copie puis touche « Coller et activer ». Le lien `bizo://activate?token=…` reste accepté par l'app. |

## Points de sécurité à garder en tête
- Un attaquant qui décompile l'APK obtient la clé publique et le sel de dérivation, et peut tester des phrases **hors ligne**.
  La sécurité repose donc sur la force de la phrase et sur la lenteur de la dérivation (scrypt).
- **3 mots aléatoires d'une liste de 7 776 mots (~39 bits)** : plus faible que les 5 mots recommandés. Acceptable seulement si :
  - les mots sont tirés au hasard (pas choisis par habitude, pas de citation ni de nom connu) ;
  - la dérivation scrypt est la plus coûteuse supportée par un téléphone ;
  - on accepte le risque résiduel (un attaquant motivé avec du matériel dédié).
  Option d'amélioration sans changer le principe : ajouter 2 chiffres ou un symbole à la phrase.
- Changer la phrase = republier l'app avec une nouvelle clé publique et ré-émettre tous les jetons.
- Phrase oubliée = aucune récupération possible.
- Vider les données ou réinstaller change l'identifiant de l'appareil : le client doit renvoyer son nouvel identifiant pour un nouveau jeton.
- Sans serveur, on ne peut pas détecter qu'un appareil a déjà été activé ailleurs.

## Questions ouvertes
1. Format de la phrase : 3 mots seuls, ou 3 mots + chiffres.

## Où est le code
- `constants/license.ts` : clé publique + sel (écrits par le script), paramètres scrypt, tolérance d'horloge.
- `services/license/` : `crypto.ts` (dérivation, signature, vérification), `evaluate.ts` (règle de validité), `manager.ts` (activation, rafraîchissement), `issue.ts` (émission + message), `storage.ts` (identifiant d'appareil, jeton, date de référence).
- `components/license-gate.tsx` (écran de blocage), `components/admin-license-modal.tsx` (mode admin), `app/activate.tsx` (cible du lien).
- `tools/init-license.ts` : `npm run license:init` (une seule fois, sur le PC du propriétaire).

## Limites connues
- Le jeton est envoyé seul : le client doit le copier puis toucher « Coller et activer » (ou le coller dans le champ). Le lien `bizo://` n'est plus envoyé.
- Le calcul de la clé (scrypt) est plus lent sur téléphone que sur PC (compter plusieurs secondes).

## Évolution prévue
Option C (hybride) plus tard : ajouter un serveur de licences pour activer sans aucun geste du client, en gardant le même format de jeton.
