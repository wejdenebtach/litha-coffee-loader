/** Construit la machine SVG et expose un petit contrôleur (niveau, état, écran). */
import machineSvg from './machine.svg?raw';
import { BEVERAGES, uid } from './utils.js';

/**
 * @param {HTMLElement} parent
 * @param {{ beverage?: keyof typeof BEVERAGES }} [options]
 */
export function createMachine(parent, { beverage = 'espresso' } = {}) {
  const doc = parent.ownerDocument || document;
  const el = doc.createElement('div');
  el.className = 'litha-machine';
  el.innerHTML = machineSvg.replaceAll('__ID__', uid()); // identifiants uniques par instance
  parent.appendChild(el);

  const label = el.querySelector('.litha-screen-label');
  const pct = el.querySelector('.litha-screen-pct');
  let current = beverage;
  let fraction = 0;

  const applyLevel = () => {
    el.style.setProperty('--litha-level', String(fraction * BEVERAGES[current].maxLevel));
  };

  const api = {
    el,
    setBeverage(name) {
      current = name;
      el.dataset.beverage = name;
      label.textContent = BEVERAGES[name].label.toUpperCase();
      applyLevel();
    },
    /** 'idle' | 'brewing' | 'done' */
    setState(state) {
      el.dataset.state = state;
    },
    /** 'determinate' | 'indeterminate' */
    setMode(mode) {
      el.dataset.mode = mode;
    },
    /** @param {number} f fraction de progression 0 → 1 (le niveau final dépend de la boisson) */
    setLevel(f) {
      fraction = f;
      el.style.setProperty('--litha-fill', String(f));
      applyLevel();
    },
    setReadout(text) {
      pct.textContent = text;
    },
    destroy() {
      el.remove();
    },
  };

  api.setBeverage(beverage);
  api.setState('idle');
  api.setMode('indeterminate');
  return api;
}
