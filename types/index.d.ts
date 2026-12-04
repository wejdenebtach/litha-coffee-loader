export type Beverage = 'espresso' | 'long' | 'cappuccino';
export type Theme = 'dark' | 'light';
export type CloseReason = 'button' | 'done' | 'escape' | 'overlay' | 'stop' | 'api';
export type LoaderState = 'idle' | 'running' | 'done' | 'closed' | 'destroyed';

export interface LithaLabels {
  close?: string;
  done?: string;
  doneButton?: string;
  ready?: string;
  waiting?: string;
  progress?: string;
}

export interface LithaLoaderOptions {
  /** Boisson affichée (défaut : "espresso"). */
  beverage?: Beverage;
  /** Thème de la modale (défaut : "dark"). */
  theme?: Theme;
  /** Message fixe. Sans `message` ni `messages`, des messages humoristiques défilent. */
  message?: string;
  /** Messages qui défilent pendant le chargement. */
  messages?: string[];
  /** Couleur de la carrosserie de la machine. */
  primaryColor?: string;
  /** Couleur d'accent (voyants, barre, bouton). */
  accentColor?: string;
  /** Durée en ms d'un cycle de messages (intervalle = max(2500, duration / 2)). Défaut : 5000. */
  duration?: number;
  /** Affiche le pourcentage en mode déterminé (défaut : true). */
  showPercentage?: boolean;
  /** Joue un carillon quand le café est prêt (défaut : false). */
  sound?: boolean;
  /** Autorise la fermeture par le bouton ✕ et Échap (défaut : true). */
  closable?: boolean;
  /** Ferme la modale au clic sur l'arrière-plan (défaut : false). */
  closeOnOverlayClick?: boolean;
  /** Élément dans lequel monter la modale (défaut : document.body). */
  container?: HTMLElement;
  /** Textes de l'interface, pour la traduction. */
  labels?: LithaLabels;
  /** Appelé une seule fois quand la progression atteint 100. */
  onComplete?: (info: { beverage: Beverage; progress: 100 }) => void;
  /** Appelé à chaque fermeture de la modale. */
  onClose?: (info: { reason: CloseReason; progress: number | null; completed: boolean }) => void;
}

export class LithaLoader {
  constructor(options?: LithaLoaderOptions);
  readonly state: LoaderState;
  readonly isOpen: boolean;
  /** `null` tant que setProgress() n'a pas été appelé (mode indéterminé). */
  readonly progress: number | null;
  readonly mode: 'indeterminate' | 'determinate';
  readonly completed: boolean;
  start(): this;
  /** @throws TypeError si la valeur n'est pas un nombre, RangeError hors de 0–100. */
  setProgress(value: number): this;
  stop(): this;
  close(reason?: CloseReason): this;
  update(options: LithaLoaderOptions): this;
  destroy(): void;
}

export const BEVERAGES: Readonly<Record<Beverage, { label: string; maxLevel: number }>>;
export const THEMES: readonly Theme[];
export const DEFAULT_MESSAGES: readonly string[];
export const VERSION: string;
export default LithaLoader;
