# Litha Coffee Loader

> Un chargement qui a du corps.

Composant JavaScript autonome (sans framework, sans dépendance) qui transforme un chargement en modale immersive : une machine à café **Litha Espresso** dessinée en SVG verse un espresso dans une tasse en verre, au rythme de la **progression réelle** de votre application.

- Machine SVG détaillée (écran, manomètre, voyants, buse, plateau, verre, reflets), pas une image statique.
- Café qui coule, niveau synchronisé avec la progression, crema, mousse (cappuccino), vapeur de plus en plus dense.
- Deux modes : **indéterminé** (durée inconnue) et **déterminé** (0 → 100 %). Le composant n'invente jamais de progression.
- Modale accessible : ARIA, gestion du focus, `Échap`, `prefers-reduced-motion`.
- Aucune dépendance. Vite n'est utilisé que pour le développement.

> **Statut de publication :** le package est préparé pour npm mais **n'a pas été publié**. Voir [Publier sur npm](#publier-sur-npm).

## Installation

```bash
npm install litha-coffee-loader-js
```

(Disponible après publication. En attendant : `npm pack`, puis `npm install ./litha-coffee-loader-js-1.0.0.tgz`.)

## Utilisation

```js
import { LithaLoader } from 'litha-coffee-loader-js';

const loader = new LithaLoader({
  beverage: 'espresso',
  theme: 'dark',
  message: 'Votre café se prépare...',
  duration: 5000,
  showPercentage: true,
  onComplete: () => console.log('Café prêt !'),
});

loader.start();            // indéterminé : durée inconnue
loader.setProgress(50);    // déterminé : progression réelle
loader.setProgress(100);   // « Votre café est prêt ! » + onComplete()
loader.stop();             // ferme et réinitialise
loader.destroy();          // nettoie tout
```

Les styles sont injectés automatiquement à l'ouverture et retirés quand plus aucune instance n'est ouverte : aucun fichier CSS à importer.

### Avec un vrai chargement

```js
const loader = new LithaLoader({ beverage: 'long' }).start();

const xhr = new XMLHttpRequest();
xhr.open('GET', '/gros-fichier.zip');
xhr.onprogress = (e) => e.lengthComputable && loader.setProgress((e.loaded / e.total) * 100);
xhr.onloadend = () => loader.setProgress(100);
xhr.send();
```

Si la taille totale est inconnue, appelez simplement `start()` sans `setProgress()` : le loader reste en mode indéterminé, sans pourcentage.

### Sans bundler (CDN, après publication)

```html
<script src="https://unpkg.com/litha-coffee-loader-js"></script>
<script>
  const loader = new LithaCoffeeLoader.LithaLoader({ theme: 'light' });
  loader.start();
</script>
```

## Options

| Option | Défaut | Description |
| --- | --- | --- |
| `beverage` | `"espresso"` | `espresso`, `long` ou `cappuccino`. Détermine le niveau final de la tasse et le rendu (crema, mousse). |
| `theme` | `"dark"` | `dark` ou `light` (la modale ; la machine garde sa carrosserie). |
| `message` | — | Message fixe. |
| `messages` | — | Liste de messages qui défilent. Sans `message` ni `messages`, les messages humoristiques par défaut défilent. |
| `primaryColor` | `#1f1f23` | Couleur de la carrosserie de la machine. |
| `accentColor` | `#e8892b` | Voyants, écran, barre de progression, bouton. La couleur du texte du bouton s'adapte automatiquement. |
| `duration` | `5000` | Durée en ms d'un cycle de messages (intervalle = `max(2500, duration / 2)`). |
| `showPercentage` | `true` | Affiche le pourcentage en mode déterminé. |
| `sound` | `false` | Carillon quand le café est prêt. Jamais joué sans cette option, jamais au chargement. |
| `closable` | `true` | Autorise le bouton ✕ et `Échap`. |
| `closeOnOverlayClick` | `false` | Ferme au clic sur l'arrière-plan. |
| `container` | `document.body` | Monte la modale dans un élément (position relative appliquée si besoin) au lieu de la page entière. Pas de verrou de scroll ni de piège à focus dans ce cas. |
| `labels` | voir `types/` | Textes de l'interface (`close`, `done`, `doneButton`, `ready`, `waiting`, `progress`). |
| `onComplete` | — | Appelé une seule fois à 100 % avec `{ beverage, progress: 100 }`. |
| `onClose` | — | Appelé à chaque fermeture avec `{ reason, progress, completed }`. `reason` : `button`, `done`, `escape`, `overlay`, `stop` ou `api`. |

Les options invalides lèvent une erreur explicite (`RangeError` / `TypeError`) dès la construction.

## API

| Méthode | Description |
| --- | --- |
| `start()` | Ouvre la modale en mode indéterminé. Sans effet si déjà ouverte. |
| `setProgress(value)` | `value` : nombre fini entre 0 et 100. Passe en mode déterminé. Lève `TypeError` (non numérique, `NaN`) ou `RangeError` (hors de 0–100) sans rien modifier. À 100 : écran final + `onComplete`. Appelé avant `start()`, il ouvre la modale. Une fois la session terminée, les valeurs suivantes sont ignorées jusqu'au prochain `start()`. |
| `stop()` | Ferme la modale et remet l'instance à zéro (`state: "idle"`). |
| `close(reason?)` | Ferme sans réinitialiser. Si le chargement se termine après fermeture, `onComplete` est quand même appelé, sans rouvrir la modale. |
| `update(options)` | Change des options à chaud (thème, boisson, couleurs, messages…). |
| `destroy()` | Retire DOM, écouteurs, minuteurs, son et verrou de scroll. Idempotent ; l'instance devient inutilisable. |

Propriétés en lecture : `state` (`idle`, `running`, `done`, `closed`, `destroyed`), `isOpen`, `progress` (`null` si indéterminé), `mode`, `completed`.

Exports : `LithaLoader` (nommé et par défaut), `BEVERAGES`, `THEMES`, `DEFAULT_MESSAGES`, `VERSION`. Les types TypeScript sont fournis (`types/index.d.ts`).

### Modes

- **Indéterminé** : `start()` seul. Le café coule en continu, le niveau de la tasse est fixe et bas, la barre se balade, aucun pourcentage et pas de `aria-valuenow`.
- **Déterminé** : dès `setProgress(n)`. Niveau de tasse = `n %` × niveau maximal de la boisson (espresso 60 %, long 88 %, cappuccino 90 %). À 100 %, la tasse atteint son niveau final et la machine s'arrête.

## Accessibilité

- `role="dialog"`, `aria-modal`, titre et description reliés par `aria-labelledby` / `aria-describedby`.
- Barre `role="progressbar"` (`aria-valuenow` omis en mode indéterminé, conformément à WAI-ARIA) ; région `role="status"` pour annoncer le message initial et la fin.
- Le focus entre dans la modale, y reste piégé (en mode page), passe sur le bouton de fermeture à la fin, puis retourne à l'élément d'origine.
- `Échap` ferme la modale.
- `prefers-reduced-motion: reduce` coupe les animations et transitions ; le filet de café et la vapeur restent visibles en statique.
- Le son est désactivé par défaut et ne démarre jamais seul.
- Si vous changez `accentColor`, vérifiez le contraste : la couleur du texte du bouton est calculée, pas le reste.

## Développement

```bash
npm install
npm run dev          # démo sur http://localhost:5173
npm test             # Vitest (jsdom)
npm run build        # package → dist/ (ES, CJS, UMD)
npm run build:demo   # démo statique → dist-demo/
```

```
litha-coffee-loader/
├── src/
│   ├── index.js        # API publique
│   ├── loader.js       # moteur : états, modale, focus, nettoyage
│   ├── machine.js      # montage de la machine et contrôleur (niveau, état, écran)
│   ├── machine.svg     # machine à café, identifiants uniques par instance
│   ├── styles.css      # modale, thèmes, animations (préfixe .litha-)
│   ├── animations.js   # tween du pourcentage, rotation des messages, carillon
│   └── utils.js        # validation, constantes, aides
├── demo/               # page de démonstration (Vite)
├── tests/loader.test.js
├── types/index.d.ts
├── vite.config.js
└── package.json
```

## Publier sur npm

Le nom `litha-coffee-loader` est déjà pris sur le registre (vérifié le 4 décembre 2026), tout comme `litha-espresso-loader`. Le nom retenu, `litha-coffee-loader-js`, était libre à cette date : **revérifiez avant de publier**.

```bash
npm view litha-coffee-loader-js     # doit répondre E404
npm login
npm publish --dry-run               # contrôle le contenu du paquet
npm publish
```

`prepublishOnly` lance les tests et le build. Pensez à remplacer l'URL `repository` dans `package.json`. Pour un nom sous votre scope : `"name": "@votre-scope/litha-coffee-loader"`, puis `npm publish --access public`.

## Notes de conception

- **Machine SVG** : dégradés chromés, carrosserie teintée par `primaryColor` (via `color-mix`), manomètre dont l'aiguille suit le niveau, voyants (alimentation, extraction, prêt).
- **Performance** : animations en CSS (`transform`, `opacity`), aucune boucle `requestAnimationFrame` hors compteur du pourcentage (450 ms par changement), un seul filtre de flou pour la vapeur.
- **Sécurité** : les textes (`message`, `labels`) sont insérés comme texte, jamais comme HTML ; les couleurs sont filtrées.
- **Navigateurs** : modernes (ES2022, `color-mix`, `backdrop-filter`). Sans `color-mix`, la carrosserie garde une teinte anthracite par défaut.

## Licence

MIT, voir [LICENSE](./LICENSE).
