import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { LithaLoader, BEVERAGES } from '../src/index.js';

const overlay = () => document.querySelector('.litha-overlay');
const bar = () => document.querySelector('[role="progressbar"]');
const flush = () => vi.advanceTimersByTime(1000);

let loader;
beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<button id="trigger">Ouvrir</button>';
});
afterEach(() => {
  loader?.destroy();
  loader = undefined;
  vi.useRealTimers();
});

describe('initialisation', () => {
  it("ne touche pas au DOM tant que start() n'est pas appelé", () => {
    loader = new LithaLoader();
    expect(overlay()).toBeNull();
    expect(document.getElementById('litha-loader-styles')).toBeNull();
    expect(loader.state).toBe('idle');
    expect(loader.progress).toBeNull();
  });

  it('accepte les options du brief', () => {
    loader = new LithaLoader({
      beverage: 'espresso', theme: 'dark', message: 'Votre café se prépare...', duration: 5000, showPercentage: true,
    });
    expect(loader.start()).toBe(loader);
    expect(document.querySelector('.litha-title').textContent).toBe('Votre café se prépare...');
  });

  it.each([
    [{ beverage: 'tea' }, RangeError],
    [{ theme: 'neon' }, RangeError],
    [{ duration: -1 }, RangeError],
    [{ primaryColor: 'red;}body{display:none' }, TypeError],
    [{ onComplete: 'nope' }, TypeError],
    [{ messages: [''] }, TypeError],
  ])('refuse des options invalides %j', (opts, ErrorType) => {
    expect(() => new LithaLoader(opts)).toThrow(ErrorType);
  });

  it('expose ARIA : dialog modal, titre et progressbar', () => {
    loader = new LithaLoader().start();
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dialog.getAttribute('aria-labelledby'))).not.toBeNull();
    expect(bar().getAttribute('aria-valuemin')).toBe('0');
    expect(bar().getAttribute('aria-valuemax')).toBe('100');
  });
});

describe('start / stop', () => {
  it('start() ouvre la modale et start() est idempotent', () => {
    loader = new LithaLoader();
    loader.start().start();
    expect(loader.isOpen).toBe(true);
    expect(document.querySelectorAll('.litha-overlay')).toHaveLength(1);
  });

  it('stop() ferme, démonte la modale et remet à zéro', () => {
    loader = new LithaLoader().start();
    loader.setProgress(40);
    loader.stop();
    expect(loader.isOpen).toBe(false);
    expect(loader.state).toBe('idle');
    expect(loader.progress).toBeNull();
    flush();
    expect(overlay()).toBeNull();
  });

  it('peut redémarrer après stop() avec une nouvelle session', () => {
    loader = new LithaLoader().start();
    loader.setProgress(100);
    loader.stop();
    loader.start();
    expect(loader.completed).toBe(false);
    expect(loader.mode).toBe('indeterminate');
    expect(document.querySelectorAll('.litha-overlay')).toHaveLength(1);
  });
});

describe('progression', () => {
  it.each([0, 1, 50, 99.5, 100])('accepte %s', (v) => {
    loader = new LithaLoader().start();
    expect(() => loader.setProgress(v)).not.toThrow();
    expect(loader.progress).toBe(v);
  });

  it.each([[-1, RangeError], [100.01, RangeError], [Infinity, RangeError], [NaN, TypeError], ['50', TypeError], [null, TypeError], [undefined, TypeError], [{}, TypeError]])(
    'refuse %s sans modifier la progression',
    (v, ErrorType) => {
      loader = new LithaLoader().start();
      loader.setProgress(30);
      expect(() => loader.setProgress(v)).toThrow(ErrorType);
      expect(loader.progress).toBe(30);
    },
  );

  it("synchronise aria-valuenow, le niveau de la tasse et l'écran", () => {
    loader = new LithaLoader({ beverage: 'long' }).start();
    loader.setProgress(50);
    expect(bar().getAttribute('aria-valuenow')).toBe('50');
    const machine = document.querySelector('.litha-machine');
    expect(parseFloat(machine.style.getPropertyValue('--litha-level'))).toBeCloseTo(0.5 * BEVERAGES.long.maxLevel, 5);
    vi.advanceTimersByTime(600);
    expect(document.querySelector('.litha-pct').textContent).toMatch(/^50\s%$/);
  });

  it('le niveau final dépend de la boisson', () => {
    loader = new LithaLoader({ beverage: 'espresso' }).start();
    loader.setProgress(100);
    const level = parseFloat(document.querySelector('.litha-machine').style.getPropertyValue('--litha-level'));
    expect(level).toBeCloseTo(BEVERAGES.espresso.maxLevel, 5);
  });

  it('showPercentage: false masque le pourcentage', () => {
    loader = new LithaLoader({ showPercentage: false }).start();
    loader.setProgress(60);
    vi.advanceTimersByTime(600);
    expect(document.querySelector('.litha-pct').hidden).toBe(true);
  });

  it("démarre la modale si setProgress() est appelé avant start()", () => {
    loader = new LithaLoader();
    loader.setProgress(10);
    expect(loader.isOpen).toBe(true);
    expect(loader.mode).toBe('determinate');
  });
});

describe('mode indéterminé', () => {
  it("n'invente aucune progression", () => {
    loader = new LithaLoader().start();
    vi.advanceTimersByTime(60_000);
    expect(loader.mode).toBe('indeterminate');
    expect(loader.progress).toBeNull();
    expect(bar().hasAttribute('aria-valuenow')).toBe(false);
    expect(overlay().dataset.mode).toBe('indeterminate');
    expect(document.querySelector('.litha-pct').hidden).toBe(true);
    expect(loader.completed).toBe(false);
  });

  it('passe en déterminé dès le premier setProgress()', () => {
    loader = new LithaLoader().start();
    loader.setProgress(5);
    expect(overlay().dataset.mode).toBe('determinate');
  });

  it('fait défiler les messages par défaut', () => {
    loader = new LithaLoader({ duration: 5000 }).start();
    const first = document.querySelector('.litha-title').textContent;
    vi.advanceTimersByTime(2600);
    expect(document.querySelector('.litha-title').textContent).not.toBe(first);
  });

  it('un message fixe ne défile pas', () => {
    loader = new LithaLoader({ message: 'Fixe' }).start();
    vi.advanceTimersByTime(20_000);
    expect(document.querySelector('.litha-title').textContent).toBe('Fixe');
  });
});

describe('fin du chargement', () => {
  it('à 100 %, affiche « Votre café est prêt ! » et un bouton de fermeture', () => {
    loader = new LithaLoader().start();
    loader.setProgress(100);
    expect(loader.state).toBe('done');
    expect(document.querySelector('.litha-title').textContent).toBe('Votre café est prêt !');
    const btn = document.querySelector('.litha-done .litha-btn');
    expect(document.querySelector('.litha-done').hidden).toBe(false);
    expect(document.activeElement).toBe(btn);
    btn.click();
    expect(loader.isOpen).toBe(false);
  });

  it('appelle onComplete une seule fois', () => {
    const onComplete = vi.fn();
    loader = new LithaLoader({ onComplete, beverage: 'cappuccino' }).start();
    loader.setProgress(99).setProgress(100).setProgress(100);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith({ beverage: 'cappuccino', progress: 100 });
  });

  it("n'appelle pas onComplete avant 100", () => {
    const onComplete = vi.fn();
    loader = new LithaLoader({ onComplete }).start();
    loader.setProgress(99.9);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("appelle onComplete même si l'utilisateur a fermé la modale, sans la rouvrir", () => {
    const onComplete = vi.fn();
    loader = new LithaLoader({ onComplete }).start();
    loader.close('button');
    flush();
    loader.setProgress(100);
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(overlay()).toBeNull();
  });

  it("une erreur dans onComplete ne casse pas setProgress()", () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    loader = new LithaLoader({ onComplete: () => { throw new Error('boom'); } }).start();
    expect(() => loader.setProgress(100)).not.toThrow();
    spy.mockRestore();
  });
});

describe('fermeture de la modale', () => {
  it('le bouton ✕ ferme et appelle onClose', () => {
    const onClose = vi.fn();
    loader = new LithaLoader({ onClose }).start();
    document.querySelector('.litha-close').click();
    expect(loader.isOpen).toBe(false);
    expect(onClose).toHaveBeenCalledWith({ reason: 'button', progress: null, completed: false });
    expect(overlay().dataset.open).toBe('false');
    flush();
    expect(overlay()).toBeNull();
  });

  it('Échap ferme la modale', () => {
    const onClose = vi.fn();
    loader = new LithaLoader({ onClose }).start();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(loader.isOpen).toBe(false);
    expect(onClose.mock.calls[0][0].reason).toBe('escape');
  });

  it('closable: false ignore Échap', () => {
    loader = new LithaLoader({ closable: false }).start();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(loader.isOpen).toBe(true);
  });

  it("le clic sur l'overlay ne ferme que si closeOnOverlayClick est activé", () => {
    loader = new LithaLoader().start();
    overlay().dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(loader.isOpen).toBe(true);
    loader.update({ closeOnOverlayClick: true });
    overlay().dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(loader.isOpen).toBe(false);
  });

  it('rend le focus à l\'élément précédent et restaure le scroll', () => {
    const trigger = document.getElementById('trigger');
    trigger.focus();
    loader = new LithaLoader().start();
    expect(document.body.style.overflow).toBe('hidden');
    expect(overlay().contains(document.activeElement)).toBe(true);
    loader.close();
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('');
  });

  it('piège le focus dans la boîte de dialogue (Tab)', () => {
    loader = new LithaLoader().start();
    loader.setProgress(100);
    const btn = document.querySelector('.litha-btn');
    const close = document.querySelector('.litha-close');
    btn.focus();
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(close);
  });
});

describe('modale dans un conteneur', () => {
  it('se monte dans le conteneur, sans verrouiller le scroll ni piéger le focus', () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="stage"></div>');
    const stage = document.getElementById('stage');
    loader = new LithaLoader({ container: stage }).start();
    expect(stage.querySelector('.litha-overlay').dataset.scope).toBe('container');
    expect(stage.style.position).toBe('relative');
    expect(document.body.style.overflow).toBe('');
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    loader.destroy();
    expect(stage.querySelector('.litha-overlay')).toBeNull();
    expect(stage.style.position).toBe('');
  });
});

describe('destroy et nettoyage', () => {
  it('retire modale, styles, verrou de scroll et écouteurs', () => {
    const onClose = vi.fn();
    loader = new LithaLoader({ onClose }).start();
    loader.destroy();
    expect(overlay()).toBeNull();
    expect(document.getElementById('litha-loader-styles')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('arrête ses minuteurs (rotation des messages, ouverture, fermeture)', () => {
    const setSpy = vi.spyOn(globalThis, 'setInterval');
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    loader = new LithaLoader().start();
    // L'intervalle des messages est le seul à dépasser 1 s ; celui de jsdom (rAF) est ~16 ms.
    const ours = setSpy.mock.results.filter((_, i) => setSpy.mock.calls[i][1] >= 2500).map((r) => r.value);
    expect(ours).toHaveLength(1);
    loader.destroy();
    expect(clearSpy.mock.calls.map((c) => c[0])).toContain(ours[0]);
    const errors = vi.spyOn(console, 'error');
    vi.advanceTimersByTime(60_000);
    expect(errors).not.toHaveBeenCalled();
    setSpy.mockRestore(); clearSpy.mockRestore(); errors.mockRestore();
  });

  it('est idempotent et rend l\'instance inutilisable', () => {
    loader = new LithaLoader().start();
    loader.destroy();
    expect(() => loader.destroy()).not.toThrow();
    expect(loader.state).toBe('destroyed');
    expect(() => loader.start()).toThrow(/détruite/);
    expect(() => loader.setProgress(10)).toThrow(/détruite/);
  });

  it('plusieurs instances partagent la même feuille de style, retirée avec la dernière', () => {
    const a = new LithaLoader().start();
    const b = new LithaLoader().start();
    expect(document.querySelectorAll('#litha-loader-styles')).toHaveLength(1);
    a.destroy();
    expect(document.getElementById('litha-loader-styles')).not.toBeNull();
    b.destroy();
    expect(document.getElementById('litha-loader-styles')).toBeNull();
  });

  it('les identifiants SVG sont uniques entre instances', () => {
    const a = new LithaLoader().start();
    const b = new LithaLoader().start();
    const ids = [...document.querySelectorAll('svg [id]')].map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    a.destroy(); b.destroy();
  });
});

describe('personnalisation', () => {
  it('thème et couleurs', () => {
    loader = new LithaLoader({ theme: 'light', accentColor: '#ffffff', primaryColor: '#334455' }).start();
    expect(overlay().dataset.theme).toBe('light');
    expect(overlay().style.getPropertyValue('--litha-accent')).toBe('#ffffff');
    expect(overlay().style.getPropertyValue('--litha-primary')).toBe('#334455');
    expect(overlay().style.getPropertyValue('--litha-on-accent')).toBe('#1a0f05'); // texte sombre sur accent clair
  });

  it('update() change la boisson et le thème à chaud', () => {
    loader = new LithaLoader().start();
    loader.update({ beverage: 'cappuccino', theme: 'light' });
    expect(document.querySelector('.litha-machine').dataset.beverage).toBe('cappuccino');
    expect(overlay().dataset.theme).toBe('light');
  });

  it('les textes sont insérés comme texte, jamais comme HTML', () => {
    loader = new LithaLoader({ message: '<img src=x onerror=alert(1)>' }).start();
    expect(document.querySelector('.litha-title img')).toBeNull();
  });
});
