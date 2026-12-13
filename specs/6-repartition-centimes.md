# Spec #6 : répartition des centimes restants d'une dépense partagée

## Contexte

Issue : <https://github.com/yoanbernabeu/la-douloureuse/issues/6> (fiche opportunité du PO, mise à jour, décision humaine Go).

Quand le montant d'une dépense ne se divise pas exactement par le nombre de participants, les parts additionnées font moins que la dépense. Le payeur perd jusqu'à (participants − 1) centimes par dépense. Quatre tickets support sur quatre portent sur ce point (#2, #3, #4, #5).

Le défaut dans le code (`main` à `15d6923`) :

- [`src/lib/split.ts` L8](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/lib/split.ts#L8) : `Math.floor(amountCents / participantIds.length)` donne la même part arrondie au centime inférieur à tout le monde, et le reste (`amountCents % n`) n'est attribué à personne.
- [`src/lib/balances.ts` L19-L27](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/lib/balances.ts#L19-L27) : le payeur est crédité du montant entier, mais on ne débite que ces parts tronquées. La somme des soldes n'est donc plus nulle (elle vaut le total des restes).
- [`src/lib/settlements.ts` L24-L38](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/lib/settlements.ts#L24-L38) : la boucle s'arrête quand il n'y a plus de débiteur ; le reliquat du créancier reste dû, sans être signalé.
- [`tests/lib/split.test.ts`](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/tests/lib/split.test.ts) ne couvre que des montants divisibles.

Exemple : 10000 c à 3 donne aujourd'hui 3333 + 3333 + 3333 = 9999 c. Le solde du payeur affiche +6667 c, mais les remboursements proposés ne totalisent que 6666 c.

Décision de Yoan (relayée sur l'issue) : les centimes restants peuvent aller à n'importe quel participant, pourvu que la règle soit stable (même dépense, même répartition).

## Récit utilisateur

En tant que personne qui avance l'argent d'une dépense partagée à parts égales,
je veux que la somme des parts soit toujours égale au montant payé, même quand il ne se divise pas exactement,
afin de récupérer, par les remboursements proposés, exactement ce que j'ai avancé pour les autres, et de pouvoir faire confiance au calcul.

## Règle de répartition retenue

Pour une dépense de `A` centimes partagée entre `n ≥ 1` participants (`participantIds`, dans l'ordre stocké dans la dépense) et payée par `payerId` :

1. `q = Math.floor(A / n)` et `r = A % n` (donc `0 ≤ r < n`).
2. Chaque participant reçoit une part de base de `q` centimes.
3. Les `r` centimes restants vont, à raison de **+1 centime chacun**, aux `r` **premiers participants de `participantIds`, dans l'ordre de la liste, en sautant le payeur**.

Comme `r ≤ n − 1` et qu'il y a au moins `n − 1` participants autres que le payeur, le payeur ne reçoit jamais de centime supplémentaire dans **sa propre** dépense : sa part y vaut toujours `q`. Il peut en revanche en recevoir dans la dépense d'un autre à laquelle il participe.

Interface attendue : `splitEqually(amountCents, participantIds, payerId?)`. Le troisième argument est optionnel. Sans lui (ou si le payeur ne fait pas partie de `participantIds`), les `r` centimes vont simplement aux `r` premiers participants de la liste. `computeBalances` passe `expense.payerId`.

Pourquoi cette règle :

- **Stable et déterministe** : elle ne dépend que de `amountCents`, de l'ordre de `participantIds` et de `payerId`, trois données stockées dans la dépense. Pas d'aléatoire, pas d'horloge, pas de dépendance à l'ordre des autres dépenses. Même dépense, même répartition, à chaque calcul.
- **Simple** : une division, un reste, un parcours de liste.
- **Conforme aux attentes des tickets** : le payeur récupère 6667 c sur 10000 c à 3 (#2), et quelqu'un d'autre paie 334 c sur 1000 c à 3 (#4).
- **Impact minimal sur les comptes existants** : la part du payeur dans **sa propre** dépense reste `q = floor(A/n)`, comme aujourd'hui ; pour une dépense isolée, son solde reste donc `A − q` (CA17). Dans un compte à plusieurs dépenses, le solde de n'importe quel participant, payeurs compris, peut baisser de 1 centime par dépense d'un autre où il reçoit un centime restant (sur CA14, `p1` passe de 7580 à 7579 et `p2` de 2130 à 2128).

Dépendance à l'ordre : oui, la répartition dépend de l'ordre de `participantIds`. Dans l'interface, cet ordre est celui des cases cochées, c'est-à-dire l'ordre d'ajout des participants dans le groupe ([`src/scripts/app.ts` L114-L125 et L217-L219](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/scripts/app.ts#L114-L125)). Cet ordre est enregistré avec la dépense, donc la répartition d'une dépense ne change pas d'un affichage à l'autre. Elle ne peut changer que si la dépense elle-même change (par exemple un participant retiré par `removeParticipant`, qui recalcule naturellement les parts sur les participants restants).

## Critères d'acceptation

Notation : les participants sont identifiés par leur `id` (`alice`, `bob`, `chloe`, `p1`…`p7`). Tous les montants sont en centimes. Une « part » est la valeur renvoyée par `splitEqually` pour un participant.

### Répartition d'une dépense (`splitEqually`)

**CA1 : la somme des parts est égale au montant**
- Étant donné un montant `A` entier `≥ 0` et une liste de `n ≥ 1` identifiants distincts, avec ou sans `payerId`,
- Quand on appelle `splitEqually(A, ids, payerId)`,
- Alors le résultat contient exactement une entrée par identifiant de `ids`, chaque part est un entier `≥ 0`, et la somme des parts vaut `A`.

**CA2 : deux parts diffèrent d'au plus 1 centime**
- Étant donné les mêmes entrées que CA1,
- Quand on calcule les parts,
- Alors la plus grande part moins la plus petite vaut 0 si `A % n === 0`, et 1 sinon ; chaque part vaut `Math.floor(A / n)` ou `Math.floor(A / n) + 1`, et exactement `A % n` participants ont la part `Math.floor(A / n) + 1`.

**CA3 : les centimes restants vont aux premiers participants hors payeur, dans l'ordre de la liste**
- Étant donné `A = 10000`, `ids = ['alice', 'bob', 'chloe']`, `payerId = 'alice'`,
- Quand on appelle `splitEqually(10000, ids, 'alice')`,
- Alors le résultat est exactement `{ alice: 3333, bob: 3334, chloe: 3333 }`.
- Et avec `A = 10000`, `ids = ['chloe', 'bob', 'alice']`, `payerId = 'alice'`, le résultat est exactement `{ chloe: 3334, bob: 3333, alice: 3333 }` (l'ordre de la liste décide).
- Et avec `A = 10001`, `ids = ['alice', 'bob', 'chloe']`, `payerId = 'alice'` (`q = 3333`, `r = 2`), le résultat est exactement `{ alice: 3333, bob: 3334, chloe: 3334 }`.

**CA4 : sans payeur dans la liste, les centimes restants vont aux premiers de la liste**
- Étant donné `A = 10000`, `ids = ['alice', 'bob', 'chloe']` et aucun `payerId`,
- Quand on appelle `splitEqually(10000, ids)`,
- Alors le résultat est exactement `{ alice: 3334, bob: 3333, chloe: 3333 }`.
- Et avec `A = 1001`, `ids = ['bob', 'chloe']`, `payerId = 'alice'` (payeur hors liste), le résultat est exactement `{ bob: 501, chloe: 500 }`.

**CA5 : le payeur ne reçoit jamais de centime supplémentaire**
- Étant donné un montant `A ≥ 0`, une liste de `n ≥ 1` identifiants distincts et un `payerId` présent dans la liste, à n'importe quelle position,
- Quand on calcule les parts,
- Alors la part du payeur vaut `Math.floor(A / n)`.

**CA6 : la répartition est déterministe et ne modifie pas l'entrée**
- Étant donné une même dépense (même `A`, même liste `ids` dans le même ordre, même `payerId`),
- Quand on appelle `splitEqually` plusieurs fois de suite (par exemple 3 fois sur `10000`, `['alice', 'bob', 'chloe']`, `'alice'`),
- Alors chaque appel renvoie un résultat strictement égal (`toEqual`) au premier, et le tableau `ids` passé en argument n'est pas modifié (même contenu, même ordre).

**CA7 : cas divisibles inchangés**
- Étant donné `splitEqually(3000, ['alice', 'bob', 'chloe'], 'alice')`, alors le résultat est `{ alice: 1000, bob: 1000, chloe: 1000 }`.
- Étant donné `splitEqually(1000, ['alice', 'bob'], 'alice')`, alors le résultat est `{ alice: 500, bob: 500 }`.
- Les mêmes appels sans `payerId` donnent les mêmes résultats.

**CA8 : ticket #4, 1000 c à 3**
- Étant donné `splitEqually(1000, ['alice', 'bob', 'chloe'], 'alice')`,
- Alors le résultat est exactement `{ alice: 333, bob: 334, chloe: 333 }`, dont la somme vaut 1000.

**CA9 : un seul participant**
- Étant donné `splitEqually(4200, ['alice'])` et `splitEqually(4201, ['alice'], 'alice')`,
- Alors les résultats sont `{ alice: 4200 }` et `{ alice: 4201 }`.

**CA10 : montant inférieur au nombre de participants**
- Étant donné `splitEqually(2, ['alice', 'bob', 'chloe'], 'alice')`,
- Alors le résultat est exactement `{ alice: 0, bob: 1, chloe: 1 }`.
- Et `splitEqually(2, ['alice', 'bob', 'chloe'])` (sans payeur) donne exactement `{ alice: 1, bob: 1, chloe: 0 }`.

**CA11 : montant nul et liste vide**
- Étant donné `splitEqually(0, ['alice', 'bob', 'chloe'], 'alice')`, alors le résultat est `{ alice: 0, bob: 0, chloe: 0 }`.
- Étant donné `splitEqually(1000, [])`, alors le résultat est `{}` (comportement actuel conservé).
- Note : l'interface refuse déjà un montant nul ([`src/lib/money.ts` L25](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/lib/money.ts#L25)) ; ce critère ne couvre que la fonction de calcul, qui l'accepte.

### Soldes et remboursements (`computeBalances`, `computeSettlements`)

**CA12 : ticket #2, 10000 c à 3, le payeur récupère 6667 c**
- Étant donné les participants `alice`, `bob`, `chloe` et une seule dépense de 10000 c payée par `alice`, partagée entre `['alice', 'bob', 'chloe']`,
- Quand on calcule `computeBalances` puis `computeSettlements`,
- Alors les soldes sont exactement `{ alice: 6667, bob: -3334, chloe: -3333 }`,
- Et les remboursements sont exactement `[{ fromId: 'bob', toId: 'alice', amountCents: 3334 }, { fromId: 'chloe', toId: 'alice', amountCents: 3333 }]`, soit 6667 c reçus par `alice`.

**CA13 : ticket #4, 1000 c à 3**
- Étant donné les participants `alice`, `bob`, `chloe` et une dépense de 1000 c payée par `alice`, partagée entre `['alice', 'bob', 'chloe']`,
- Quand on calcule les soldes,
- Alors ils sont exactement `{ alice: 667, bob: -334, chloe: -333 }`, et leur somme vaut 0.

**CA14 : ticket #3 / discovery, 3 dépenses à 7**
- Étant donné les participants `p1` à `p7` (dans cet ordre) et trois dépenses partagées chacune entre `['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']` :
  - 10000 c payée par `p1` (parts : `p1` 1428, `p2`…`p5` 1429, `p6` et `p7` 1428),
  - 4550 c payée par `p2` (parts : 650 chacun),
  - 2399 c payée par `p3` (parts : `p1`, `p2`, `p4`, `p5`, `p6` 343, `p3` et `p7` 342),
- Quand on calcule les soldes,
- Alors ils sont exactement `{ p1: 7579, p2: 2128, p3: -22, p4: -2422, p5: -2422, p6: -2421, p7: -2420 }`, et leur somme vaut 0 (aujourd'hui ils valent `{ p1: 7580, p2: 2130, p3: -21, p4: -2420, p5: -2420, p6: -2420, p7: -2420 }`, de somme 9 : les payeurs `p1`, `p2` et `p3` perdent eux aussi 1 ou 2 centimes, reçus comme centimes restants dans les dépenses des autres),
- Et le total des remboursements de `computeSettlements` vaut 9707 c, soit la somme des soldes positifs.

**CA15 : la somme des soldes est nulle pour tout jeu de dépenses**
- Étant donné une liste de participants et un jeu quelconque de dépenses dont le payeur et tous les `participantIds` font partie de ces participants (montants entiers `≥ 0`, au moins un participant par dépense),
- Quand on calcule `computeBalances`,
- Alors la somme des soldes vaut exactement 0.

**CA16 : les remboursements soldent tout, sans reliquat**
- Étant donné les soldes obtenus en CA15,
- Quand on calcule `computeSettlements` et qu'on applique chaque remboursement (`solde[fromId] += montant`, `solde[toId] -= montant`),
- Alors tous les soldes valent 0 après application,
- Et la somme des montants des remboursements est égale à la somme des soldes positifs,
- Et chaque montant de remboursement est un entier strictement positif.

**CA17 : pour une dépense isolée, le solde du payeur ne change pas par rapport au comportement actuel**
- Étant donné une seule dépense de `A` c payée par un participant qui fait partie des `n` participants de la dépense,
- Quand on calcule les soldes,
- Alors le solde du payeur vaut `A − Math.floor(A / n)` (par exemple 6667 pour 10000 c à 3, 667 pour 1000 c à 3).

**CA18 : tests existants**
- Étant donné les tests actuels de `tests/lib/` (`split`, `balances`, `settlements`, `state`, `money`),
- Quand on lance `pnpm test`,
- Alors ils passent tous sans modification de leurs valeurs attendues (ils ne portent que sur des cas divisibles ou indépendants de la répartition).

### Test basé sur des propriétés (sans nouvelle dépendance)

CA1, CA2, CA5, CA6, CA15 et CA16 se vérifient par un balayage déterministe écrit avec Vitest seul, sans bibliothèque de property-based testing :

- `splitEqually` : pour chaque `n` de 1 à 8, chaque montant `A` de 0 à 500, et chaque position du payeur (aucune, puis chaque index de 0 à `n − 1`), vérifier CA1, CA2, CA5 et que deux appels identiques renvoient le même résultat.
- `computeBalances` / `computeSettlements` : générer par exemple 200 jeux de dépenses avec un générateur pseudo-aléatoire **à graine fixe** écrit dans le test (un LCG de quelques lignes), 1 à 8 participants, 1 à 10 dépenses, montants de 1 à 100000 c, payeur et sous-ensemble non vide de participants tirés au sort ; vérifier CA15 et CA16 sur chaque jeu. La graine fixe garantit que le test est reproductible.

## Hors périmètre

- Partage inégal (pourcentages, parts pondérées, montants fixes par personne).
- Autres devises que l'euro.
- Refonte de l'algorithme de remboursement (`computeSettlements` garde son algorithme glouton ; il n'a pas besoin de changer une fois les soldes à somme nulle).
- Tout changement d'affichage ou de texte de l'interface, y compris l'affichage des parts par personne ou un message d'avertissement sur la correction.
- Une règle de répartition réglable par l'utilisateur, ou tournante d'une dépense à l'autre.
- Montants négatifs (remboursements saisis comme dépenses) : refusés par `parseEuros` ([`src/lib/money.ts` L21](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/lib/money.ts#L21)), aucun comportement n'est spécifié pour eux.
- Identifiants en double dans `participantIds` : l'interface ne peut pas en produire, aucun comportement n'est spécifié.
- Migration ou réécriture des données sauvegardées (inutile, voir ci-dessous).

## Impacts techniques

**Fichiers concernés**
- `src/lib/split.ts` : répartition du reste selon la règle ci-dessus ; ajout du paramètre optionnel `payerId`.
- `src/lib/balances.ts` : passer `expense.payerId` à `splitEqually` (L22).
- `src/lib/settlements.ts` : aucun changement de code attendu ; il est couvert par les nouveaux critères (CA12, CA14, CA16).
- `tests/lib/split.test.ts`, `tests/lib/balances.test.ts`, `tests/lib/settlements.test.ts` : nouveaux tests pour les critères ci-dessus (rôle `tests`).
- `src/scripts/app.ts`, `src/pages/index.astro`, `src/styles/global.css` : aucun changement.

**Format des données sauvegardées : inchangé.** Preuve dans le code :
- Ce qui est sauvegardé, c'est l'`AppState` sérialisé tel quel : `localStorage.setItem(STORAGE_KEY, serializeState(state))` ([`src/scripts/app.ts` L22-L28](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/scripts/app.ts#L22-L28)), avec `serializeState = JSON.stringify(state)` ([`src/lib/state.ts` L12-L14](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/lib/state.ts#L12-L14)).
- `AppState` ne contient que `participants` et `expenses` ([`src/lib/state.ts` L3-L6](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/lib/state.ts#L3-L6)), et une `Expense` ne contient que `id`, `label`, `amountCents`, `payerId`, `participantIds` ([`src/lib/types.ts` L6-L12](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/lib/types.ts#L6-L12)). Aucune part, aucun solde, aucun remboursement n'est stocké.
- Les soldes et remboursements sont recalculés à chaque affichage à partir de l'état : `computeBalances(state.participants, state.expenses)` puis `computeSettlements(balances)` ([`src/scripts/app.ts` L160-L178](https://github.com/yoanbernabeu/la-douloureuse/blob/15d6923618cad98cf2fc81ca7e235a470cfd7974/src/scripts/app.ts#L160-L178)).
- La règle de répartition n'utilise que des champs déjà stockés (`amountCents`, `participantIds` dans leur ordre, `payerId`). La clé `la-douloureuse:state` et le JSON restent identiques ; aucune migration n'est nécessaire et aucune donnée existante n'est effacée.

**Dépendances** : aucune nouvelle dépendance, ni de runtime ni de développement.

**Effet visible pour les utilisateurs** : à la première ouverture après déploiement, les soldes et remboursements des comptes en cours sont recalculés avec la nouvelle règle. La part d'un payeur dans sa propre dépense reste `q = floor(A/n)` : pour une dépense isolée, son solde ne change pas (CA17). Dans un compte à plusieurs dépenses, le solde de n'importe quel participant, payeurs compris, peut baisser de 1 centime par dépense d'un autre où il reçoit un centime restant (par exemple 9 centimes répartis sur le cas de CA14, dont 1 pour le payeur `p1`, 2 pour le payeur `p2` et 1 pour le payeur `p3`). Les remboursements proposés soldent alors exactement les comptes. Aucun texte d'interface n'est ajouté pour le signaler (hors périmètre) ; la note de version peut le mentionner.

## Risques

Règles de `policy.yaml` (définitions de la factory, section `spec`) :

- **`donnees-utilisateur`** : ne s'applique pas. Le format sauvegardé dans `localStorage` ne change pas et aucune donnée n'est effacée (preuve dans « Impacts techniques »). Seuls les soldes affichés, recalculés à la volée, bougent de quelques centimes, ce qui est l'effet voulu.
- **`nouvelle-dependance`** : ne s'applique pas. Aucune dépendance npm ajoutée ; le test basé sur des propriétés utilise un générateur à graine fixe écrit dans le test.
- **`securite`** : ne s'applique pas. La correction ne touche qu'à des calculs entiers sur des montants ; aucun contenu saisi par l'utilisateur n'est réaffiché différemment, aucun lien externe, aucun secret.
- **`questions-ouvertes`** : ne s'applique pas. La seule question (qui porte les centimes restants) a été tranchée par Yoan : n'importe quel participant, avec une règle stable. La section est vide.

Autres risques, sans règle associée :

- Un utilisateur qui compare ses anciens soldes aux nouveaux peut s'étonner d'un écart de quelques centimes. Atténuation : l'écart est d'au plus 1 centime par dépense d'un autre où le participant reçoit un centime restant (pour une dépense isolée, le solde du payeur reste identique, CA17), dans le sens qui rend les comptes justes.
- La répartition dépend de l'ordre de `participantIds`. Il est stocké avec la dépense, donc stable ; un futur changement qui réordonnerait cette liste (tri, édition d'une dépense) changerait la répartition de 1 centime. À garder en tête pour les évolutions futures.

## Questions ouvertes

Aucune.
