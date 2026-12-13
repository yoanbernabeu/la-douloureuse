# La Douloureuse 🧾

> ⚠️ **Ceci est un projet de démonstration.**
> La Douloureuse n'est pas un produit maintenu. Elle sert de terrain de jeu à une
> **software factory agentique** : des agents IA, orchestrés par
> [Orca](https://www.onorca.dev) et propulsés par Claude, font évoluer cette app
> de bout en bout, de la discovery jusqu'à la release.
>
> Les issues `support`, les bugs et le backlog sont **volontairement mis en scène**
> pour les besoins de la démo. N'utilisez pas cette app pour de vrais comptes entre amis 😉

## L'app

La Douloureuse partage une addition : on saisit qui a payé quoi au resto ou en
week-end, et elle calcule qui doit combien à qui, en un minimum de remboursements.

C'est une petite app statique [Astro](https://astro.build), déployée sur GitHub Pages :
<https://yoanbernabeu.github.io/la-douloureuse/>

## La software factory

Chaque évolution de ce repo passe par une chaîne d'agents, chacun dans son rôle :

```
Issue support ou idée du PO
  → discovery → PO (Go / No-go humain) → spec → revue de spec
  → garde-barrière (faut-il un humain ?) → tests → dev → review → release
```

Quelques règles du jeu :

- **Celui qui produit ne valide jamais son propre travail.** Le relecteur est un agent distinct, qui travaille en contexte vierge.
- **L'agent qui écrit le code n'a pas le droit de toucher aux tests.** Un check CI le vérifie.
- **Un humain intervient quand c'est nécessaire**, selon des règles explicites et versionnées, pas au hasard.
- **Tout passe par GitHub** : issues, labels, pull requests, Actions.

Le détail de la mise en place (Orca headless sur un VPS, les bots, les automations)
fera l'objet d'un article de blog et d'une vidéo YouTube sur [yoandev.co](https://yoandev.co).

## Statut

🚧 En construction.

## Développement local

Prérequis : Node 24 (voir `.nvmrc`) et pnpm 9.

```sh
pnpm install
pnpm dev      # serveur de dev sur http://localhost:4321/la-douloureuse/
pnpm test     # tests Vitest
pnpm check    # vérification des types
pnpm build    # build statique dans dist/
```
