/** Animations pilotées par JavaScript : tween numérique, rotation des messages, son. */
import { prefersReducedMotion } from './utils.js';

const raf = (cb) =>
  typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : setTimeout(() => cb(Date.now()), 16);
const caf = (id) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id));
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Interpole une valeur numérique vers une cible (compteur du pourcentage).
 * La valeur affichée ne dépasse jamais la valeur réelle fournie.
 */
export function createTween(onUpdate, { duration = 450 } = {}) {
  let current = 0;
  let id = null;

  const cancel = () => {
    if (id !== null) caf(id);
    id = null;
  };

  return {
    get value() {
      return current;
    },
    to(target, { immediate = false } = {}) {
      cancel();
      if (immediate || prefersReducedMotion() || target === current) {
        current = target;
        onUpdate(current);
        return;
      }
      const from = current;
      const start = now();
      const step = (t) => {
        const k = Math.min(1, (now() - start) / duration);
        const eased = 1 - (1 - k) ** 3;
        current = from + (target - from) * eased;
        onUpdate(current);
        if (k < 1) id = raf(step);
        else id = null;
      };
      id = raf(step);
    },
    cancel,
  };
}

/** Fait défiler des messages à intervalle régulier (inactif s'il n'y a qu'un message). */
export function createMessageRotator(messages, intervalMs, onMessage) {
  let timer = null;
  let index = 0;
  return {
    start() {
      this.stop();
      index = 0;
      onMessage(messages[0]);
      if (messages.length < 2) return;
      timer = setInterval(() => {
        index = (index + 1) % messages.length;
        onMessage(messages[index]);
      }, intervalMs);
    },
    stop() {
      if (timer !== null) clearInterval(timer);
      timer = null;
    },
  };
}

/** Petit carillon « café prêt ». Jamais joué sans `sound: true`, jamais au chargement. */
export function createSound() {
  let ctx = null;
  return {
    /** À appeler depuis start(), idéalement dans un geste utilisateur. */
    prepare() {
      if (ctx || typeof window === 'undefined') return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        ctx = new AC();
        if (ctx.state === 'suspended') ctx.resume?.().catch(() => {});
      } catch {
        ctx = null;
      }
    },
    chime() {
      if (!ctx) return;
      try {
        const t0 = ctx.currentTime;
        [[880, 0], [1318.5, 0.14]].forEach(([freq, delay]) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.0001, t0 + delay);
          gain.gain.exponentialRampToValueAtTime(0.16, t0 + delay + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + 0.7);
          osc.connect(gain).connect(ctx.destination);
          osc.start(t0 + delay);
          osc.stop(t0 + delay + 0.75);
        });
      } catch {
        /* le son est un bonus : on ignore les erreurs */
      }
    },
    destroy() {
      if (ctx) ctx.close?.().catch(() => {});
      ctx = null;
    },
  };
}
