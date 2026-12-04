import css from './styles.css?inline';
import { createMachine } from './machine.js';
import { createTween, createMessageRotator, createSound } from './animations.js';
import {
  BEVERAGES, THEMES, DEFAULT_MESSAGES, DEFAULT_LABELS, FOCUSABLE,
  assertProgress, formatPercent, isSafeColor, prefersReducedMotion, readableTextOn, uid,
} from './utils.js';

const STYLE_ID = 'litha-loader-styles';
const EXIT_MS = 320;
/** Niveau montré en mode indéterminé : fixe, il ne représente PAS une progression. */
const INDETERMINATE_LEVEL = 0.28;

const DEFAULTS = Object.freeze({
  beverage: 'espresso',
  theme: 'dark',
  message: null,
  messages: null,
  primaryColor: null,
  accentColor: null,
  duration: 5000,
  showPercentage: true,
  sound: false,
  closable: true,
  closeOnOverlayClick: false,
  container: null,
  labels: {},
  onComplete: null,
  onClose: null,
});

/* ---- Feuille de style : injectée à la demande, retirée quand plus personne ne l'utilise ---- */
let styleUsers = 0;
function acquireStyles(doc) {
  styleUsers += 1;
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = css;
    doc.head.appendChild(style);
  }
}
function releaseStyles(doc) {
  styleUsers = Math.max(0, styleUsers - 1);
  if (styleUsers === 0) doc.getElementById(STYLE_ID)?.remove();
}

function normalize(input, base = DEFAULTS) {
  if (input === null || typeof input !== 'object') throw new TypeError('LithaLoader: les options doivent être un objet.');
  const o = { ...base, ...input };
  if (!Object.hasOwn(BEVERAGES, o.beverage)) {
    throw new RangeError(`LithaLoader: beverage inconnu « ${o.beverage} » (valeurs : ${Object.keys(BEVERAGES).join(', ')}).`);
  }
  if (!THEMES.includes(o.theme)) {
    throw new RangeError(`LithaLoader: theme inconnu « ${o.theme} » (valeurs : ${THEMES.join(', ')}).`);
  }
  if (typeof o.duration !== 'number' || !Number.isFinite(o.duration) || o.duration <= 0) {
    throw new RangeError('LithaLoader: duration doit être un nombre de millisecondes strictement positif.');
  }
  for (const key of ['primaryColor', 'accentColor']) {
    if (o[key] !== null && !isSafeColor(o[key])) throw new TypeError(`LithaLoader: ${key} doit être une couleur CSS valide.`);
  }
  if (o.message !== null && typeof o.message !== 'string') throw new TypeError('LithaLoader: message doit être une chaîne.');
  if (o.messages !== null && !(Array.isArray(o.messages) && o.messages.every((m) => typeof m === 'string' && m.trim()))) {
    throw new TypeError('LithaLoader: messages doit être un tableau de chaînes non vides.');
  }
  for (const key of ['onComplete', 'onClose']) {
    if (o[key] !== null && typeof o[key] !== 'function') throw new TypeError(`LithaLoader: ${key} doit être une fonction.`);
  }
  o.showPercentage = Boolean(o.showPercentage);
  o.sound = Boolean(o.sound);
  o.closable = Boolean(o.closable);
  o.closeOnOverlayClick = Boolean(o.closeOnOverlayClick);
  o.labels = { ...DEFAULT_LABELS, ...(o.labels || {}) };
  return o;
}

function el(doc, tag, className, attrs = {}) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export class LithaLoader {
  #o;
  #state = 'idle'; // idle | running | done | closed | destroyed
  #progress = null; // null = indéterminé
  #completed = false;
  #els = null;
  #machine = null;
  #doc = null;
  #id = uid();
  #previousFocus = null;
  #previousOverflow = '';
  #scoped = false;
  #container = null;
  #previousPosition = null;
  #unmountTimer = null;
  #openFrame = null;
  #tween = null;
  #rotator = null;
  #sound = createSound();

  /** @param {import('../types/index.js').LithaLoaderOptions} [options] */
  constructor(options = {}) {
    this.#o = normalize(options);
  }

  /* ------------------------------ État public ------------------------------ */
  get state() { return this.#state; }
  get isOpen() { return this.#state === 'running' || this.#state === 'done'; }
  get progress() { return this.#progress; }
  get mode() { return this.#progress === null ? 'indeterminate' : 'determinate'; }
  get completed() { return this.#completed; }

  /* --------------------------------- API ----------------------------------- */

  /** Ouvre la modale. Sans appel à setProgress(), le chargement est indéterminé. */
  start() {
    this.#assertAlive();
    if (this.isOpen) return this;
    this.#unmount(); // une fermeture encore en cours est terminée immédiatement
    this.#progress = null;
    this.#completed = false;
    this.#state = 'running';
    this.#mount();
    if (this.#o.sound) this.#sound.prepare();
    this.#paint();
    this.#startMessages();
    return this;
  }

  /**
   * Fournit la progression réelle (0 → 100) et passe en mode déterminé.
   * À 100 %, le café est prêt et onComplete est appelé une seule fois.
   */
  setProgress(value) {
    this.#assertAlive();
    assertProgress(value);
    if (this.#state === 'idle') this.start();
    if (this.#completed) return this; // la session est terminée ; start() en relance une nouvelle
    this.#progress = value;
    if (this.isOpen) this.#paint();
    if (value === 100) this.#complete();
    return this;
  }

  /** Arrête le chargement, ferme la modale et remet l'instance à zéro. */
  stop() {
    this.#assertAlive();
    if (this.isOpen) this.close('stop');
    this.#progress = null;
    this.#completed = false;
    this.#state = 'idle';
    return this;
  }

  /** Ferme la modale (sans réinitialiser la progression). */
  close(reason = 'api') {
    if (!this.isOpen) return this;
    const progress = this.#progress;
    const completed = this.#completed;
    this.#state = 'closed';
    this.#teardownRuntime();
    if (this.#els) this.#els.overlay.dataset.open = 'false';
    this.#restoreFocus();
    clearTimeout(this.#unmountTimer);
    this.#unmountTimer = setTimeout(() => this.#unmount(), prefersReducedMotion() ? 0 : EXIT_MS);
    this.#safeCall(this.#o.onClose, { reason, progress, completed });
    return this;
  }

  /** Change des options à chaud (thème, boisson, couleurs, messages…). */
  update(options = {}) {
    this.#assertAlive();
    const next = normalize(options, this.#o);
    const messagesChanged = next.message !== this.#o.message || next.messages !== this.#o.messages;
    this.#o = next;
    if (this.#els) {
      this.#applyLook();
      this.#paint();
      if (messagesChanged && this.#state === 'running') this.#startMessages();
    }
    return this;
  }

  /** Retire le DOM, les écouteurs, les minuteurs et le son. Idempotent. */
  destroy() {
    if (this.#state === 'destroyed') return;
    const wasOpen = this.isOpen;
    this.#state = 'destroyed';
    this.#teardownRuntime();
    if (wasOpen) this.#restoreFocus();
    this.#unmount();
    this.#sound.destroy();
    this.#o = { ...this.#o, onComplete: null, onClose: null };
  }

  /* ------------------------------- Internes -------------------------------- */

  #assertAlive() {
    if (this.#state === 'destroyed') throw new Error('LithaLoader: cette instance a été détruite (destroy()).');
  }

  #safeCall(fn, payload) {
    if (typeof fn !== 'function') return;
    try {
      fn(payload);
    } catch (error) {
      console.error('LithaLoader: erreur dans un callback.', error);
    }
  }

  #mount() {
    const container = this.#o.container || document.body;
    const doc = (this.#doc = container.ownerDocument);
    this.#scoped = container !== doc.body;
    this.#container = container;
    acquireStyles(doc);
    this.#previousFocus = doc.activeElement;

    const overlay = el(doc, 'div', 'litha-overlay', { 'data-open': 'false', 'data-scope': this.#scoped ? 'container' : 'page' });
    const dialog = el(doc, 'div', 'litha-dialog', {
      role: 'dialog', 'aria-modal': 'true', tabindex: '-1',
      'aria-labelledby': `${this.#id}-title`, 'aria-describedby': `${this.#id}-desc`,
    });
    const close = el(doc, 'button', 'litha-close', { type: 'button' });
    close.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 3l10 10M13 3L3 13"/></svg>';
    const stage = el(doc, 'div', 'litha-stage');
    const title = el(doc, 'h2', 'litha-title', { id: `${this.#id}-title` });
    const sub = el(doc, 'p', 'litha-sub', { id: `${this.#id}-desc` });
    const bar = el(doc, 'div', 'litha-progress', {
      role: 'progressbar', 'aria-labelledby': `${this.#id}-title`, 'aria-valuemin': '0', 'aria-valuemax': '100',
    });
    bar.appendChild(el(doc, 'span', 'litha-bar-fill'));
    const pct = el(doc, 'span', 'litha-pct', { 'aria-hidden': 'true' });
    const done = el(doc, 'div', 'litha-done');
    done.hidden = true;
    const doneBtn = el(doc, 'button', 'litha-btn', { type: 'button' });
    done.appendChild(doneBtn);
    const sr = el(doc, 'div', 'litha-sr', { role: 'status', 'aria-live': 'polite' });

    dialog.append(close, stage, title, sub, bar, pct, done, sr);
    overlay.appendChild(dialog);
    if (this.#scoped && this.#doc.defaultView?.getComputedStyle(container).position === 'static') {
      this.#previousPosition = container.style.position;
      container.style.position = 'relative'; // la modale est positionnée dans ce conteneur
    }
    container.appendChild(overlay);

    this.#els = { overlay, dialog, close, stage, title, sub, bar, pct, done, doneBtn, sr };
    this.#machine = createMachine(stage, { beverage: this.#o.beverage });
    this.#tween = createTween((v) => this.#paintReadout(v), { duration: 450 });

    close.addEventListener('click', this.#onCloseClick);
    doneBtn.addEventListener('click', this.#onDoneClick);
    overlay.addEventListener('mousedown', this.#onOverlayMouseDown);
    doc.addEventListener('keydown', this.#onKeydown, true);

    // Verrouille le défilement de la page tant que la modale est ouverte
    if (!this.#scoped) {
      this.#previousOverflow = doc.body.style.overflow;
      doc.body.style.overflow = 'hidden';
      this.#scrollLocked = true;
    }

    this.#applyLook();
    // Déclenche la transition d'apparition au frame suivant
    const frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb) => setTimeout(cb, 16);
    this.#openFrame = frame(() => {
      if (this.#els) this.#els.overlay.dataset.open = 'true';
    });
    close.focus({ preventScroll: true });
  }

  #unmount() {
    clearTimeout(this.#unmountTimer);
    this.#unmountTimer = null;
    if (!this.#els) return;
    const doc = this.#doc;
    if (this.#openFrame !== null) {
      (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout)(this.#openFrame);
      this.#openFrame = null;
    }
    this.#teardownRuntime();
    this.#els.close.removeEventListener('click', this.#onCloseClick);
    this.#els.doneBtn.removeEventListener('click', this.#onDoneClick);
    this.#els.overlay.removeEventListener('mousedown', this.#onOverlayMouseDown);
    this.#machine?.destroy();
    this.#els.overlay.remove();
    if (this.#previousPosition !== null && this.#container) this.#container.style.position = this.#previousPosition;
    this.#previousPosition = null;
    this.#container = null;
    this.#els = null;
    this.#machine = null;
    this.#tween = null;
    this.#rotator = null;
    releaseStyles(doc);
  }

  /** Arrête tout ce qui tourne : minuteurs, tween, écouteurs globaux, verrou de scroll. */
  #teardownRuntime() {
    this.#rotator?.stop();
    this.#tween?.cancel();
    if (this.#doc) {
      this.#doc.removeEventListener('keydown', this.#onKeydown, true);
      if (this.#doc.body && this.#scrollLocked) this.#doc.body.style.overflow = this.#previousOverflow;
    }
    this.#scrollLocked = false;
  }
  #scrollLocked = false;

  #restoreFocus() {
    const target = this.#previousFocus;
    this.#previousFocus = null;
    if (target && typeof target.focus === 'function' && this.#doc?.contains(target)) target.focus({ preventScroll: true });
  }

  /* ---- Rendu ---- */

  #applyLook() {
    const { overlay } = this.#els;
    const o = this.#o;
    overlay.dataset.theme = o.theme;
    for (const [prop, value] of [['--litha-primary', o.primaryColor], ['--litha-accent', o.accentColor]]) {
      if (value) overlay.style.setProperty(prop, value);
      else overlay.style.removeProperty(prop);
    }
    if (o.accentColor) overlay.style.setProperty('--litha-on-accent', readableTextOn(o.accentColor));
    else overlay.style.removeProperty('--litha-on-accent');
    this.#els.close.setAttribute('aria-label', o.labels.close);
    this.#els.doneBtn.textContent = o.labels.doneButton;
    this.#machine.setBeverage(o.beverage);
  }

  #paint() {
    const { overlay, bar, sub, done, doneBtn } = this.#els;
    const determinate = this.#progress !== null;
    const isDone = this.#state === 'done';
    const labels = this.#o.labels;

    overlay.dataset.mode = determinate ? 'determinate' : 'indeterminate';
    overlay.dataset.state = isDone ? 'done' : 'running';
    overlay.style.setProperty('--litha-fill', determinate ? String(this.#progress / 100) : '0');

    this.#machine.setMode(overlay.dataset.mode);
    this.#machine.setState(isDone ? 'done' : 'brewing');
    this.#machine.setLevel(determinate ? this.#progress / 100 : INDETERMINATE_LEVEL);

    if (determinate) {
      bar.setAttribute('aria-valuenow', String(Math.round(this.#progress)));
      bar.setAttribute('aria-valuetext', formatPercent(this.#progress));
    } else {
      bar.removeAttribute('aria-valuenow'); // barre indéterminée selon WAI-ARIA
      bar.removeAttribute('aria-valuetext');
    }
    sub.textContent = isDone ? labels.ready : determinate ? labels.progress : labels.waiting;
    done.hidden = !isDone;

    if (determinate) this.#tween.to(this.#progress);
    else this.#tween.to(0, { immediate: true });
    if (!determinate) this.#paintReadout(null);

    if (isDone) {
      this.#setTitle(labels.done);
      this.#els.sr.textContent = labels.done;
      doneBtn.focus({ preventScroll: true });
    }
  }

  #paintReadout(value) {
    if (!this.#els) return;
    const show = this.#o.showPercentage && value !== null && this.#progress !== null;
    const text = show ? formatPercent(value) : '';
    this.#els.pct.hidden = !show;
    this.#els.pct.textContent = text;
    this.#machine.setReadout(show ? text : this.#progress === null ? '···' : '');
  }

  #setTitle(text) {
    const span = this.#doc.createElement('span');
    span.textContent = text;
    this.#els.title.replaceChildren(span);
  }

  #startMessages() {
    const o = this.#o;
    const list = o.messages?.length ? o.messages : o.message ? [o.message] : DEFAULT_MESSAGES;
    const interval = Math.max(2500, o.duration / 2);
    this.#rotator?.stop();
    this.#rotator = createMessageRotator([...list], interval, (text) => {
      if (this.#state === 'running' && this.#els) this.#setTitle(text);
    });
    this.#rotator.start();
    if (this.#els) this.#els.sr.textContent = list[0];
  }

  #complete() {
    this.#completed = true;
    if (this.isOpen) {
      this.#state = 'done';
      this.#rotator?.stop();
      this.#paint();
      if (this.#o.sound) this.#sound.chime();
    }
    this.#safeCall(this.#o.onComplete, { beverage: this.#o.beverage, progress: 100 });
  }

  /* ---- Événements ---- */

  #onCloseClick = () => this.close('button');
  #onDoneClick = () => this.close('done');
  #onOverlayMouseDown = (e) => {
    if (e.target === this.#els?.overlay && this.#o.closable && this.#o.closeOnOverlayClick) this.close('overlay');
  };
  #onKeydown = (e) => {
    if (!this.isOpen || !this.#els) return;
    if (e.key === 'Escape' && this.#o.closable) {
      e.preventDefault();
      this.close('escape');
      return;
    }
    if (e.key !== 'Tab' || this.#scoped) return; // pas de piège à focus dans un conteneur : le reste de la page reste utilisable
    // Piège à focus : on boucle à l'intérieur de la boîte de dialogue
    const nodes = [...this.#els.dialog.querySelectorAll(FOCUSABLE)].filter((n) => !n.closest('[hidden]'));
    if (!nodes.length) { e.preventDefault(); return; }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = this.#doc.activeElement;
    if (!this.#els.dialog.contains(active)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };
}
