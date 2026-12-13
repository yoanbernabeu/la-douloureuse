# Spec #9 : annuler le retrait d'un participant

## Contexte

Issue : <https://github.com/yoanbernabeu/la-douloureuse/issues/9> (fiche opportunité du PO, décision humaine Go, cadrage mis à jour dans le commentaire « po — Decision relayed »).

Aujourd'hui, un seul clic sur le « × » d'un participant le retire sans confirmation ni annulation possible ([`src/scripts/app.ts` L89-L93](https://github.com/yoanbernabeu/la-douloureuse/blob/65cd0b7f03881345e30100aaf17003d991c3d5f3/src/scripts/app.ts#L89-L93)). `removeParticipant` ([`src/lib/state.ts` L30-L43](https://github.com/yoanbernabeu/la-douloureuse/blob/65cd0b7f03881345e30100aaf17003d991c3d5f3/src/lib/state.ts#L30-L43)) :

- supprime toutes les dépenses **payées** par cette personne ;
- la retire des `participantIds` des autres dépenses, qui sont donc réparties autrement ;
- supprime les dépenses dont il ne reste plus aucun bénéficiaire (celles partagées uniquement avec elle).

Le nouvel état est enregistré aussitôt dans le `localStorage` (`update` → `saveState`, [`app.ts` L74-L78](https://github.com/yoanbernabeu/la-douloureuse/blob/65cd0b7f03881345e30100aaf17003d991c3d5f3/src/scripts/app.ts#L74-L78)). Le seul avertissement est un attribut `title`, invisible au toucher. Une erreur de clic oblige à ressaisir des dépenses de mémoire, ou laisse des remboursements faux.

Décision de Yoan (relayée sur l'issue) : le garde-fou est un **bouton « Annuler » visible quelques secondes après le retrait**, et non une confirmation avant. Le comportement du retrait lui-même ne change pas.

## User story

En tant que personne qui gère une note partagée, souvent sur mobile,
je veux pouvoir annuler pendant quelques secondes le retrait d'un participant, avec un message qui dit ce qui a été supprimé,
afin qu'un clic par erreur sur « × » ne me fasse perdre ni dépenses ni soldes justes.

## Comportement retenu

1. Le retrait reste **en un seul clic** : il est appliqué avec `removeParticipant` (inchangé) et enregistré dans le `localStorage` immédiatement, comme aujourd'hui.
2. Juste avant le retrait, l'application garde **en mémoire** (pas dans le `localStorage`) une copie complète de l'état : la photo d'avant.
3. Une barre d'annulation apparaît pendant **10 secondes** (`UNDO_DELAY_MS = 10000`). Elle affiche un message qui dit ce qui a été retiré, et un bouton « Annuler ».
4. « Annuler » remet l'état exactement comme il était avant le retrait, l'enregistre aussitôt dans le `localStorage` et fait disparaître la barre.
5. Une seule annulation est possible à la fois : seul le dernier retrait peut être annulé. Toute autre modification de l'état pendant les 10 secondes (ajout de participant, ajout ou suppression de dépense, « Tout effacer », retrait d'un autre participant) supprime l'offre d'annulation en cours, pour qu'une annulation n'écrase jamais une modification faite après le retrait. Le retrait d'un autre participant ouvre une nouvelle offre qui remplace la précédente.
6. Après les 10 secondes, ou après un rechargement de la page, l'annulation n'est plus possible : le retrait reste tel qu'il a été enregistré.

### Logique pure : nouveau module `src/lib/removal.ts`

Tout ce qui peut l'être est une fonction pure, sans DOM, sans horloge (le temps courant `now`, en millisecondes, est passé en argument) et sans effet sur ses arguments :

```ts
export const UNDO_DELAY_MS = 10_000;

export interface RemovalImpact {
  deletedExpenses: number; // dépenses supprimées par le retrait
  resplitExpenses: number; // dépenses conservées dont la répartition change
}

export function getRemovalImpact(state: AppState, participantId: string): RemovalImpact;

export function formatRemovalMessage(name: string, impact: RemovalImpact): string;

export interface PendingRemoval {
  before: AppState;  // copie profonde de l'état juste avant le retrait
  after: AppState;   // état produit par le retrait (celui qui est enregistré)
  message: string;   // texte affiché dans la barre
  expiresAt: number; // now + UNDO_DELAY_MS, en millisecondes
}

export function removeParticipantWithUndo(
  state: AppState,
  participantId: string,
  now: number,
): { state: AppState; pending: PendingRemoval | null };

export function canUndo(pending: PendingRemoval | null, current: AppState, now: number): boolean;

export function undoRemoval(pending: PendingRemoval | null, current: AppState, now: number): AppState | null;
```

Définitions :

- **Dépense supprimée** : dépense présente dans `state.expenses` et absente du résultat de `removeParticipant(state, participantId)`. C'est le cas si `payerId === participantId`, ou si `participantId` est son seul bénéficiaire. Une dépense qui remplit les deux conditions compte **une seule fois**.
- **Dépense répartie autrement** : dépense conservée dont `participantIds` contient `participantId` (donc la personne n'est pas le payeur et au moins un autre bénéficiaire reste).
- **`canUndo`** vaut `true` si et seulement si `pending !== null`, `now < pending.expiresAt` (strictement) et `current` est profondément égal à `pending.after` (même contenu JSON, par exemple `serializeState(current) === serializeState(pending.after)`).
- **`undoRemoval`** renvoie une copie profonde de `pending.before` si `canUndo(pending, current, now)`, et `null` sinon.

Pas de nouvelle fonction dans `state.ts` : `removeParticipant` reste tel quel et sert de référence pour l'impact.

### Message de la barre

Le nom affiché est celui du participant tel que saisi. Pour ne pas accorder le participe passé au genre d'un prénom (inconnu de l'application), la phrase commence par « Participant retiré : ».

Format exact : `Participant retiré : {nom}.` suivi, si l'impact n'est pas nul, d'une espace et de la ligne d'impact.

- Partie « supprimées » : `1 dépense supprimée` ou `{n} dépenses supprimées` (n ≥ 2) ; absente si n = 0.
- Partie « réparties » : `1 dépense répartie autrement` ou `{n} dépenses réparties autrement` (n ≥ 2) ; absente si n = 0.
- Si les deux parties sont présentes, elles sont séparées par `, ` (virgule, espace), dans cet ordre. La ligne d'impact se termine par un point.

Exemples : « Participant retiré : Alice. 3 dépenses supprimées, 1 dépense répartie autrement. », « Participant retiré : Bob. 1 dépense répartie autrement. », « Participant retiré : David. ».

## Critères d'acceptation

Notation : montants en centimes. Sauf mention contraire, les critères utilisent l'état de référence suivant, appelé **`S`** :

- participants, dans cet ordre : `{ id: 'alice', name: 'Alice' }`, `{ id: 'bob', name: 'Bob' }`, `{ id: 'chloe', name: 'Chloé' }`, `{ id: 'david', name: 'David' }` ;
- dépenses, dans cet ordre :
  - `e1` « Courses », 3000, payée par `alice`, pour `['alice', 'bob', 'chloe']` ;
  - `e2` « Essence », 4500, payée par `bob`, pour `['alice', 'bob', 'chloe']` ;
  - `e3` « Cadeau », 1000, payée par `bob`, pour `['alice']` ;
  - `e4` « Taxi », 1200, payée par `chloe`, pour `['bob', 'chloe']` ;
  - `e5` « Café », 500, payée par `alice`, pour `['alice']`.

Soldes de `S` (`computeBalances`) : `{ alice: -500, bob: 2400, chloe: -1900, david: 0 }`. Remboursements (`computeSettlements`) : `[{ fromId: 'chloe', toId: 'bob', amountCents: 1900 }, { fromId: 'alice', toId: 'bob', amountCents: 500 }]`.

Les critères CA1 à CA16 se vérifient par des tests unitaires Vitest dans `tests/lib/removal.test.ts` (`pnpm test`). Le dépôt n'a pas d'environnement de test DOM (Vitest tourne en environnement Node, sans jsdom) ; les critères CA17 à CA25 portent sur l'interface et se vérifient à la main dans `pnpm dev` ou `pnpm preview`, et en revue de code.

### Impact du retrait (`getRemovalImpact`)

**CA1 : payeur et seul bénéficiaire, chaque dépense comptée une fois**
- Étant donné `S`,
- Quand on appelle `getRemovalImpact(S, 'alice')`,
- Alors le résultat est exactement `{ deletedExpenses: 3, resplitExpenses: 1 }` (`e1` et `e5` payées par `alice`, `e3` partagée uniquement avec elle, `e5` comptée une seule fois ; `e2` répartie autrement).

**CA2 : retrait d'un payeur qui est aussi bénéficiaire ailleurs**
- Étant donné `S`,
- Quand on appelle `getRemovalImpact(S, 'bob')`,
- Alors le résultat est exactement `{ deletedExpenses: 2, resplitExpenses: 2 }` (`e2`, `e3` supprimées ; `e1`, `e4` réparties autrement).
- Et `getRemovalImpact(S, 'chloe')` vaut exactement `{ deletedExpenses: 1, resplitExpenses: 2 }` (`e4` supprimée ; `e1`, `e2` réparties autrement).

**CA3 : participant sans dépense**
- Étant donné `S`,
- Quand on appelle `getRemovalImpact(S, 'david')`,
- Alors le résultat est exactement `{ deletedExpenses: 0, resplitExpenses: 0 }`.

**CA4 : seulement des dépenses réparties autrement**
- Étant donné l'état `{ participants: [alice, bob], expenses: [{ id: 'e1', label: 'Resto', amountCents: 3000, payerId: 'alice', participantIds: ['alice', 'bob'] }] }`,
- Quand on appelle `getRemovalImpact(état, 'bob')`,
- Alors le résultat est exactement `{ deletedExpenses: 0, resplitExpenses: 1 }`.

**CA5 : identifiant inconnu et état vide**
- Étant donné `S`, `getRemovalImpact(S, 'inconnu')` vaut `{ deletedExpenses: 0, resplitExpenses: 0 }`.
- Étant donné `emptyState()`, `getRemovalImpact(emptyState(), 'alice')` vaut `{ deletedExpenses: 0, resplitExpenses: 0 }`.

**CA6 : cohérence avec `removeParticipant`**
- Étant donné `S` et chaque identifiant `id` parmi `alice`, `bob`, `chloe`, `david`, `inconnu`,
- Quand on calcule `impact = getRemovalImpact(S, id)` et `after = removeParticipant(S, id)`,
- Alors `impact.deletedExpenses === S.expenses.length - after.expenses.length`,
- Et `impact.resplitExpenses` est égal au nombre de dépenses de `after` dont `participantIds` diffère (en longueur) de celui de la dépense de même `id` dans `S`.

**CA7 : pas d'effet sur l'entrée**
- Étant donné une copie profonde de `S` faite avant l'appel,
- Quand on appelle `getRemovalImpact(S, 'alice')`,
- Alors `S` est toujours égal (`toEqual`) à cette copie.

### Message (`formatRemovalMessage`)

**CA8 : textes exacts, singulier, pluriel et zéro**
- `formatRemovalMessage('Alice', { deletedExpenses: 3, resplitExpenses: 1 })` vaut exactement `'Participant retiré : Alice. 3 dépenses supprimées, 1 dépense répartie autrement.'`
- `formatRemovalMessage('Bob', { deletedExpenses: 2, resplitExpenses: 2 })` vaut exactement `'Participant retiré : Bob. 2 dépenses supprimées, 2 dépenses réparties autrement.'`
- `formatRemovalMessage('Chloé', { deletedExpenses: 1, resplitExpenses: 2 })` vaut exactement `'Participant retiré : Chloé. 1 dépense supprimée, 2 dépenses réparties autrement.'`
- `formatRemovalMessage('Bob', { deletedExpenses: 0, resplitExpenses: 1 })` vaut exactement `'Participant retiré : Bob. 1 dépense répartie autrement.'`
- `formatRemovalMessage('Alice', { deletedExpenses: 1, resplitExpenses: 0 })` vaut exactement `'Participant retiré : Alice. 1 dépense supprimée.'`
- `formatRemovalMessage('David', { deletedExpenses: 0, resplitExpenses: 0 })` vaut exactement `'Participant retiré : David.'`

**CA9 : le nom est repris tel quel, sans interprétation**
- Étant donné le nom `'<img src=x onerror=alert(1)>'`,
- Quand on appelle `formatRemovalMessage(nom, { deletedExpenses: 0, resplitExpenses: 0 })`,
- Alors le résultat vaut exactement `'Participant retiré : <img src=x onerror=alert(1)>.'` : la fonction renvoie du texte brut, ni échappé ni transformé. C'est à l'interface de l'insérer comme texte (CA20).

### Retrait avec offre d'annulation (`removeParticipantWithUndo`)

**CA10 : le retrait est appliqué tout de suite, sans changement de comportement**
- Étant donné `S` et `now = 1_000_000`,
- Quand on appelle `removeParticipantWithUndo(S, 'alice', now)`,
- Alors `result.state` est égal (`toEqual`) à `removeParticipant(S, 'alice')`, c'est-à-dire participants `[bob, chloe, david]` et dépenses `[e2 avec participantIds ['bob', 'chloe'], e4 inchangée]`,
- Et les soldes de `result.state` sont `{ bob: 1650, chloe: -1650, david: 0 }`, avec le remboursement `[{ fromId: 'chloe', toId: 'bob', amountCents: 1650 }]`.

**CA11 : contenu de l'offre d'annulation**
- Étant donné le même appel qu'en CA10,
- Alors `result.pending` n'est pas `null`, et :
  - `pending.before` est égal (`toEqual`) à `S`,
  - `pending.after` est égal (`toEqual`) à `result.state`,
  - `pending.message` vaut `'Participant retiré : Alice. 3 dépenses supprimées, 1 dépense répartie autrement.'`,
  - `pending.expiresAt` vaut `1_010_000` (`now + UNDO_DELAY_MS`),
- Et `UNDO_DELAY_MS` est exporté et vaut `10000`.

**CA12 : participant sans dépense, l'annulation reste proposée**
- Étant donné `S` et `now = 0`,
- Quand on appelle `removeParticipantWithUndo(S, 'david', 0)`,
- Alors `result.state.participants` vaut `[alice, bob, chloe]`, `result.state.expenses` est égal à `S.expenses`,
- Et `result.pending` n'est pas `null`, avec `pending.message === 'Participant retiré : David.'`.

**CA13 : identifiant inconnu, rien ne change et rien à annuler**
- Étant donné `S`,
- Quand on appelle `removeParticipantWithUndo(S, 'inconnu', 0)`,
- Alors `result.state` est égal à `S` et `result.pending` vaut `null`.

**CA14 : la photo d'avant est indépendante de l'état**
- Étant donné `result = removeParticipantWithUndo(S, 'alice', 0)`,
- Quand on modifie ensuite en place l'objet `S` (par exemple `S.participants[0].name = 'Modifié'` et `S.expenses[0].amountCents = 1`),
- Alors `result.pending.before` reste égal à l'état `S` d'origine (nom `'Alice'`, `e1` à 3000) : `before` est une copie profonde, pas une référence.
- Et l'appel `removeParticipantWithUndo` lui-même ne modifie pas `S` (égal à une copie profonde faite avant l'appel).

### Annulation (`canUndo`, `undoRemoval`)

Dans ces critères, `r = removeParticipantWithUndo(S, 'alice', 1_000_000)` et `p = r.pending`.

**CA15 : annuler restaure exactement l'état d'avant, au centime près**
- Étant donné `r` et `p`,
- Quand on appelle `undoRemoval(p, r.state, 1_005_000)`,
- Alors le résultat est égal (`toEqual`) à `S` : mêmes participants (mêmes `id`, mêmes noms, même ordre `alice`, `bob`, `chloe`, `david`) et mêmes dépenses (mêmes `id`, libellés, montants, payeurs, `participantIds` dans le même ordre, même ordre `e1` à `e5`),
- Et `serializeState(résultat) === serializeState(S)` (ce qui sera enregistré dans le `localStorage` est identique à avant le retrait),
- Et `computeBalances` sur le résultat donne `{ alice: -500, bob: 2400, chloe: -1900, david: 0 }`, et `computeSettlements` donne `[{ fromId: 'chloe', toId: 'bob', amountCents: 1900 }, { fromId: 'alice', toId: 'bob', amountCents: 500 }]`,
- Et le résultat n'est pas le même objet que `p.before` (copie profonde : modifier le résultat ne modifie pas `p.before`).

**CA16 : fenêtre de 10 secondes, bornes comprises**
- `canUndo(p, r.state, 1_000_000)` vaut `true` (instant du retrait).
- `canUndo(p, r.state, 1_009_999)` vaut `true`.
- `canUndo(p, r.state, 1_010_000)` vaut `false`, et `undoRemoval(p, r.state, 1_010_000)` vaut `null`.
- `canUndo(p, r.state, 1_020_000)` vaut `false`.
- `canUndo(null, r.state, 1_000_000)` vaut `false`, et `undoRemoval(null, r.state, 1_000_000)` vaut `null`.

**CA17 : toute modification après le retrait annule l'offre**
Pour chaque état `current` ci-dessous, à `now = 1_005_000`, `canUndo(p, current, now)` vaut `false` et `undoRemoval(p, current, now)` vaut `null` :
- un participant ajouté : `{ ...r.state, participants: [...r.state.participants, { id: 'emma', name: 'Emma' }] }` ;
- une dépense ajoutée : `{ ...r.state, expenses: [...r.state.expenses, { id: 'e6', label: 'Pain', amountCents: 300, payerId: 'bob', participantIds: ['bob'] }] }` ;
- une dépense supprimée : `{ ...r.state, expenses: r.state.expenses.filter((e) => e.id !== 'e4') }` ;
- « Tout effacer » : `emptyState()`.
Et pour une copie profonde de `r.state` (même contenu, autre objet), `canUndo(p, copie, now)` vaut `true` : la comparaison porte sur le contenu, pas sur l'identité de l'objet.

**CA18 : seul le dernier retrait peut être annulé**
- Étant donné `r1 = removeParticipantWithUndo(S, 'alice', 1_000_000)` puis `r2 = removeParticipantWithUndo(r1.state, 'bob', 1_003_000)`,
- Alors `canUndo(r1.pending, r2.state, 1_004_000)` vaut `false` (l'offre précédente ne peut plus restaurer `S` et écraser le second retrait),
- Et `undoRemoval(r2.pending, r2.state, 1_004_000)` est égal à `r1.state` (on revient à l'état sans `alice` mais avec `bob`), et `r2.pending.expiresAt` vaut `1_013_000`.

### Interface (vérification manuelle et en revue de code)

**CA19 : barre visible et bouton utilisable au toucher**
- Étant donné l'état `S` chargé dans l'application,
- Quand on clique une fois sur le « × » d'Alice,
- Alors Alice disparaît de la liste des participants, les dépenses `e1`, `e3`, `e5` disparaissent, `e2` affiche « pour Bob, Chloé », et les soldes et remboursements sont recalculés (soldes affichés : Bob « +16,50 € », Chloé « -16,50 € », David « 0,00 € » ; remboursement « Chloé doit 16,50 € à Bob »),
- Et une barre d'annulation est visible à l'écran (pas une infobulle), affichant le texte « Participant retiré : Alice. 3 dépenses supprimées, 1 dépense répartie autrement. » et un élément `<button type="button">` dont le texte est « Annuler »,
- Et ce bouton mesure au moins 44 × 44 px (CSS `min-width` et `min-height` d'au moins 44px), y compris sur un écran de 360 px de large,
- Et la barre reste visible sans faire défiler la page (position fixe en bas de la fenêtre, par exemple), sans masquer le bouton « Tout effacer » ni aucun champ de façon permanente.

**CA20 : accessibilité et insertion du nom comme texte**
- La barre contient une zone `aria-live="polite"` (par exemple `role="status"`) **présente dans le HTML dès le chargement de la page** (dans `src/pages/index.astro`), vide et cachée tant qu'aucune offre n'est en cours ; le message y est écrit à chaque retrait, pour être annoncé par les lecteurs d'écran.
- Le message est inséré avec `textContent` (ou `createElement(…, text)` existant), jamais avec `innerHTML`, `outerHTML` ni `insertAdjacentHTML`. Vérification : avec un participant nommé `<img src=x onerror=alert(1)>`, son retrait affiche ce texte littéralement dans la barre et n'exécute aucun script.
- Après le retrait, le focus clavier est placé sur le bouton « Annuler » (le bouton « × » cliqué n'existe plus).

**CA21 : annuler**
- Étant donné la barre affichée après le retrait d'Alice (CA19),
- Quand on clique sur « Annuler » avant 10 secondes,
- Alors la liste des participants, la liste des dépenses (avec leurs montants), les soldes et les remboursements sont exactement ceux d'avant le retrait (soldes affichés : Alice « -5,00 € », Bob « +24,00 € », Chloé « -19,00 € », David « 0,00 € » ; « Chloé doit 19,00 € à Bob », « Alice doit 5,00 € à Bob »),
- Et `localStorage.getItem('la-douloureuse:state')` est égal à sa valeur d'avant le retrait, immédiatement après le clic (avant tout rechargement),
- Et la barre disparaît, et le focus clavier est placé sur le champ « Nom du participant » (`#participant-name`).

**CA22 : expiration**
- Étant donné la barre affichée après un retrait,
- Quand 10 secondes passent sans clic sur « Annuler »,
- Alors la barre disparaît (cachée et message vidé), l'état et le `localStorage` restent ceux d'après le retrait,
- Et si le focus était sur « Annuler », il est placé sur `#participant-name`.

**CA23 : le retrait est enregistré tout de suite ; un rechargement perd l'annulation**
- Étant donné la barre affichée après le retrait d'Alice,
- Quand on lit `localStorage.getItem('la-douloureuse:state')` juste après le clic sur « × », alors il vaut `serializeState(removeParticipant(S, 'alice'))`,
- Et quand on recharge la page pendant les 10 secondes, alors Alice et ses dépenses restent retirées et aucune barre d'annulation n'est affichée.

**CA24 : une seule offre à la fois, et toute autre modification l'annule**
- Étant donné la barre affichée après le retrait d'Alice,
- Quand on retire Bob, alors la barre affiche le message du retrait de Bob, son délai repart à 10 secondes, et « Annuler » rétablit Bob (mais pas Alice).
- Quand, au lieu de cela, on ajoute un participant, ajoute une dépense, supprime une dépense ou confirme « Tout effacer », alors la barre disparaît immédiatement et l'annulation n'est plus possible. Le premier clic de « Tout effacer » (qui ne fait que demander confirmation) ne modifie rien et ne ferme pas la barre.
- Un seul minuteur d'expiration est actif à la fois (l'ancien est arrêté avec `clearTimeout` quand une nouvelle offre le remplace ou qu'une modification l'annule), pour qu'une ancienne expiration ne ferme pas la barre d'un retrait plus récent.

**CA25 : participant sans dépense**
- Étant donné `S`, quand on clique sur le « × » de David, alors David est retiré en un clic, la barre affiche « Participant retiré : David. » et « Annuler » le rétablit à sa place (4e position).

### Non-régression

**CA26 : tests existants et contrôles**
- Les tests existants de `tests/lib/` passent sans modification de leurs valeurs attendues (`removeParticipant` ne change pas).
- `pnpm check`, `pnpm test` et `pnpm build` passent.

## Hors périmètre

- Une confirmation avant le retrait (écartée par la décision de Yoan).
- Un historique ou une annulation sur plusieurs niveaux, et l'annulation d'autres actions (ajout de participant, ajout de dépense, « Tout effacer »).
- L'annulation de la suppression d'une seule dépense.
- L'archivage ou la désactivation d'un participant à la place du retrait.
- Le blocage du retrait tant que la personne a payé des dépenses (écarté par la décision de Yoan).
- La conservation de l'offre d'annulation après un rechargement ou entre onglets.
- Tout changement du format enregistré dans le `localStorage`.
- Tout changement de `removeParticipant` (les dépenses payées restent supprimées).
- Un délai d'annulation réglable par l'utilisateur, une barre de progression ou un compte à rebours affiché.

## Impact technique

**Fichiers concernés**
- `src/lib/removal.ts` (nouveau) : `UNDO_DELAY_MS`, `RemovalImpact`, `getRemovalImpact`, `formatRemovalMessage`, `PendingRemoval`, `removeParticipantWithUndo`, `canUndo`, `undoRemoval`. Pure, sans DOM. La copie profonde peut utiliser `structuredClone` (disponible dans Node 24 et les navigateurs visés) ou un aller-retour `serializeState` / `JSON.parse`.
- `tests/lib/removal.test.ts` (nouveau) : CA1 à CA18 (rôle `tests`).
- `src/scripts/app.ts` : au clic sur « × », appeler `removeParticipantWithUndo(state, id, Date.now())`, passer `result.state` à `update`, garder `pending` en mémoire dans `mountApp` et afficher la barre ; au clic sur « Annuler », appeler `undoRemoval(pending, state, Date.now())` et, si le résultat n'est pas `null`, le passer à `update` (qui enregistre dans le `localStorage`) ; toute autre modification de l'état ferme la barre et oublie `pending` ; un minuteur de `UNDO_DELAY_MS` ferme la barre (CA19 à CA25). Le texte de la barre est posé avec `textContent`.
- `src/pages/index.astro` : la barre (zone `aria-live="polite"` avec le message et le bouton « Annuler »), présente dès le chargement et cachée par défaut.
- `src/styles/global.css` : style de la barre (fixe en bas, visible sur mobile) et taille minimale de 44 × 44 px du bouton « Annuler ».
- Le `title` actuel du bouton « × » (« Retirer (supprime aussi les dépenses payées par cette personne) ») est **conservé** : il reste exact, mais il n'est plus le garde-fou ; la barre d'annulation l'est. Son `aria-label` « Retirer {nom} » est conservé aussi.
- `src/lib/state.ts`, `split.ts`, `balances.ts`, `settlements.ts`, `money.ts`, `types.ts` : aucun changement.

**Données enregistrées : format inchangé.** La clé `la-douloureuse:state` contient toujours `serializeState(state)`, soit `{ participants, expenses }` ([`src/lib/state.ts` L3-L14](https://github.com/yoanbernabeu/la-douloureuse/blob/65cd0b7f03881345e30100aaf17003d991c3d5f3/src/lib/state.ts#L3-L14)). L'offre d'annulation (`PendingRemoval`) vit seulement en mémoire, dans `mountApp` ; elle n'est jamais écrite dans le `localStorage` ni ailleurs. Aucune migration.

**Dépendances** : aucune nouvelle dépendance, ni de runtime ni de développement (pas de jsdom : les critères d'interface se vérifient à la main).

## Risques

Règles de `.factory/policy.yaml`, section `spec` :

- **`user-data`** : à juger par le gatekeeper. Le format enregistré ne change pas. La fonctionnalité **réduit** le risque de perte : un retrait par erreur devient récupérable pendant 10 secondes. Mais le retrait efface toujours des données (dépenses payées par la personne, dépenses partagées uniquement avec elle), comme aujourd'hui : après les 10 secondes, après une autre modification, ou après un rechargement de la page pendant la fenêtre, l'effacement est définitif, car la photo d'avant n'est gardée qu'en mémoire (choix assumé : pas de changement du format stocké, cf. hors périmètre). Si le stockage est indisponible (navigation privée), l'annulation fonctionne quand même en mémoire.
- **`security`** : s'applique. Le nom du participant, saisi par l'utilisateur, est réaffiché dans un nouvel endroit (la barre). Il doit être inséré comme texte (`textContent`), jamais comme HTML (CA9, CA20). Aucun lien externe, aucun secret, aucune authentification.
- **`new-dependency`** : ne s'applique pas. Aucune dépendance ajoutée.
- **`open-questions`** : ne s'applique pas. Section vide.

Autres risques, sans règle associée :

- Minuteurs concurrents : une ancienne expiration pourrait fermer la barre d'un retrait plus récent. Atténuation : un seul minuteur actif, arrêté à chaque remplacement ou annulation (CA24) ; et `canUndo` vérifie de toute façon l'heure et l'état courant.
- Deux onglets ouverts sur l'application : chacun garde son état en mémoire, et une annulation dans un onglet peut écraser dans le `localStorage` une modification faite dans l'autre. C'est déjà le cas aujourd'hui pour toute modification ; non traité ici.
- La barre fixe peut recouvrir le bas de la page sur petit écran pendant 10 secondes. Atténuation : elle est temporaire et ne doit pas masquer de façon permanente un champ ou un bouton (CA19).

## Questions ouvertes

Aucune.
