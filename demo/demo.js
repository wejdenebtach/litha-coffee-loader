import '../src/styles.css'; // la machine du hero est montée hors du loader
import { LithaLoader } from '../src/index.js';
import { createMachine } from '../src/machine.js';

const $ = (sel) => document.querySelector(sel);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------ état des réglages */
const state = {
  beverage: 'espresso', theme: 'dark', primaryColor: null, accentColor: null,
  message: '', showPercentage: true, sound: false,
};
const DEFAULT_PRIMARY = '#1f1f23';
const DEFAULT_ACCENT = '#e8892b';

const options = () => ({
  beverage: state.beverage,
  theme: state.theme,
  primaryColor: state.primaryColor,
  accentColor: state.accentColor,
  message: state.message.trim() || null,
  showPercentage: state.showPercentage,
  sound: state.sound,
});

/* ----------------------------------------------------------------------- journal */
const logEl = $('#log');
function log(text) {
  const li = document.createElement('li');
  const t = new Date().toLocaleTimeString('fr-FR');
  li.innerHTML = `<b></b> `;
  li.querySelector('b').textContent = t;
  li.append(text);
  logEl.prepend(li);
  while (logEl.children.length > 6) logEl.lastChild.remove();
}
const onComplete = (info) => log(`onComplete(${JSON.stringify(info)})`);
const onClose = (info) => log(`onClose({ reason: "${info.reason}", progress: ${info.progress} })`);

/* --------------------------------------------- simulation d'un vrai chargement */
// C'est ICI, côté application, que la progression est « inventée » pour la démo.
function simulate(loader, onTick) {
  let value = 0;
  loader.setProgress(0);
  let timer = setTimeout(function step() {
    value = Math.min(100, value + 2 + Math.random() * 9);
    value = Math.round(value);
    try { loader.setProgress(value); } catch { return; }
    onTick?.(value);
    if (value < 100 && loader.isOpen) timer = setTimeout(step, 180 + Math.random() * 380);
  }, 500);
  return () => clearTimeout(timer);
}

/* ------------------------------------------------------------ playground (aperçu) */
const slider = $('#slider');
let loader = null;
let stopSim = null;

function ensureLoader() {
  if (!loader || loader.state === 'destroyed') {
    loader = new LithaLoader({ ...options(), container: $('#stage'), onComplete, onClose });
  }
  return loader;
}
function cancelSim() { stopSim?.(); stopSim = null; }

function launch(mode) {
  cancelSim();
  const l = ensureLoader();
  l.update(options()).stop().start();
  if (mode === 'determinate') l.setProgress(Number(slider.value));
  if (mode === 'simulate') stopSim = simulate(l, (v) => { slider.value = v; renderSliderOut(); });
  log(mode === 'indeterminate' ? 'start()' : mode === 'determinate' ? `start(); setProgress(${slider.value})` : 'start(); setProgress(0…100) simulé');
}

$('#b-indet').addEventListener('click', () => launch('indeterminate'));
$('#b-det').addEventListener('click', () => launch('determinate'));
$('#b-sim').addEventListener('click', () => launch('simulate'));
$('#b-stop').addEventListener('click', () => { cancelSim(); loader?.stop(); log('stop()'); });
$('#b-destroy').addEventListener('click', () => { cancelSim(); loader?.destroy(); loader = null; log('destroy()'); });

function renderSliderOut() { $('#slider-out').textContent = `${slider.value} %`; }
slider.addEventListener('input', () => {
  renderSliderOut();
  if (loader?.isOpen && !loader.completed) {
    cancelSim();
    loader.setProgress(Number(slider.value));
  }
});

/* ----------------------------------------------------------------- réglages live */
function changed() {
  loader?.state !== 'destroyed' && loader?.update(options());
  heroMachine.setBeverage(state.beverage);
  heroMachine.el.style.setProperty('--litha-primary', state.primaryColor || DEFAULT_PRIMARY);
  heroMachine.el.style.setProperty('--litha-accent', state.accentColor || DEFAULT_ACCENT);
  renderSnippet();
}
document.querySelectorAll('input[name="beverage"]').forEach((r) => r.addEventListener('change', () => { state.beverage = r.value; changed(); }));
document.querySelectorAll('input[name="theme"]').forEach((r) => r.addEventListener('change', () => { state.theme = r.value; changed(); }));
$('#primaryColor').addEventListener('input', (e) => { state.primaryColor = e.target.value; changed(); });
$('#accentColor').addEventListener('input', (e) => { state.accentColor = e.target.value; changed(); });
$('#reset-colors').addEventListener('click', () => {
  state.primaryColor = state.accentColor = null;
  $('#primaryColor').value = DEFAULT_PRIMARY; $('#accentColor').value = DEFAULT_ACCENT;
  changed();
});
$('#message').addEventListener('input', (e) => { state.message = e.target.value; changed(); });
$('#showPercentage').addEventListener('change', (e) => { state.showPercentage = e.target.checked; changed(); });
$('#sound').addEventListener('change', (e) => { state.sound = e.target.checked; changed(); });

/* ---------------------------------------------------------------- extrait de code */
function renderSnippet() {
  const o = options();
  const lines = [`  beverage: "${o.beverage}",`, `  theme: "${o.theme}",`];
  if (o.message) lines.push(`  message: ${JSON.stringify(o.message)},`);
  if (o.primaryColor) lines.push(`  primaryColor: "${o.primaryColor}",`);
  if (o.accentColor) lines.push(`  accentColor: "${o.accentColor}",`);
  lines.push(`  showPercentage: ${o.showPercentage},`);
  if (o.sound) lines.push('  sound: true,');
  lines.push('  onComplete: () => console.log("Café prêt !"),');
  $('#snippet').textContent =
`import { LithaLoader } from "litha-coffee-loader-js";

const loader = new LithaLoader({
${lines.join('\n')}
});

loader.start();                 // indéterminé : durée inconnue
// …
loader.setProgress(40);         // déterminé : progression réelle (0-100)
loader.setProgress(100);        // le café est prêt → onComplete()

loader.stop();                  // ferme et réinitialise
loader.destroy();               // nettoie DOM, écouteurs, minuteurs`;
}
$('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#snippet').textContent);
    $('#copied').textContent = 'Code copié.';
  } catch {
    $('#copied').textContent = 'Copie impossible : sélectionnez le code à la main.';
  }
  setTimeout(() => ($('#copied').textContent = ''), 2500);
});

/* ------------------------------------------------- CTA du hero : plein écran, réel */
let heroLoader = null;
$('#cta-start').addEventListener('click', () => {
  heroLoader?.destroy();
  let cancel = null;
  heroLoader = new LithaLoader({
    ...options(),
    closeOnOverlayClick: true,
    onComplete,
    onClose: (info) => { cancel?.(); onClose(info); },
  });
  heroLoader.start();
  cancel = simulate(heroLoader);
});

/* ------------------------------------------------------ machine décorative du hero */
const heroMachine = createMachine($('#hero-machine'), { beverage: 'espresso' });
heroMachine.setMode('determinate');
heroMachine.setState('brewing');
if (reduced) {
  heroMachine.setLevel(0.7); heroMachine.setReadout('70\u00a0%');
} else {
  let p = 0;
  let hold = 0;
  const tick = () => {
    if (p >= 100) {
      heroMachine.setState('done');
      if (++hold > 4) { p = 0; hold = 0; heroMachine.setState('brewing'); }
    } else {
      p = Math.min(100, p + 6 + Math.random() * 7);
    }
    heroMachine.setLevel(p / 100);
    heroMachine.setReadout(`${Math.round(p)}\u00a0%`);
  };
  tick();
  setInterval(tick, 700);
}

renderSliderOut();
renderSnippet();
