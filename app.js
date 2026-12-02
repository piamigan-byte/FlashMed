'use strict';

const KEY = 'flashmed.v1';
const DAY = 86400000;
// Intervalle (en jours) selon la boîte de Leitner : index = numéro de boîte
const INTERVALS = [0, 1, 3, 7, 14, 30];

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9);
const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Données ---------- */
function seed() {
  const id = uid();
  const mk = (q, a) => ({ id: uid(), q, a, box: 1, due: Date.now() });
  return {
    current: id,
    log: {},
    decks: [{
      id,
      name: 'Endocrinologie',
      cards: [
        mk('Pourquoi la TSH est-elle élevée dans une hypothyroïdie périphérique ?',
          'T3/T4 basses → moins de rétrocontrôle négatif sur l\'hypophyse → elle sécrète plus de TSH.'),
        mk('Pourquoi un adénome hypophysaire à TSH donne-t-il une TSH élevée ET des T4 élevées ?',
          'La sécrétion est autonome : elle échappe au rétrocontrôle négatif des hormones thyroïdiennes.'),
        mk('Quel est le lien entre CRH, ACTH et cortisol ?',
          'Hypothalamus (CRH) → hypophyse (ACTH) → surrénale (cortisol). Le cortisol freine CRH et ACTH.'),
        mk('Pourquoi la maladie d\'Addison primitive donne-t-elle une mélanodermie ?',
          'Cortisol bas → ACTH très élevée. L\'ACTH et la POMC partagent un précurseur qui stimule les mélanocytes.')
      ]
    }]
  };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.decks) && s.decks.length) return s;
  } catch (e) { /* données corrompues : on repart de zéro */ }
  return seed();
}

let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));
const deck = () => state.decks.find((d) => d.id === state.current) || state.decks[0];

/* ---------- Utilitaires UI ---------- */
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

function showView(name) {
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + name));
  $$('nav button').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  if (name === 'stats') renderStats();
  if (name === 'cards') renderCards();
}

/* ---------- Paquets ---------- */
function renderDecks() {
  const sel = $('#deckSelect');
  sel.innerHTML = state.decks
    .map((d) => `<option value="${d.id}">${esc(d.name)} (${d.cards.length})</option>`).join('');
  sel.value = deck().id;
}

/* ---------- Révision ---------- */
let queue = [], current = null, flipped = false, total = 0;

function buildQueue() {
  queue = deck().cards.filter((c) => c.due <= Date.now()).sort((a, b) => a.due - b.due);
  total = queue.length;
  next();
}

function next() {
  current = queue.shift() || null;
  flipped = false;
  renderReview();
}

function renderReview() {
  const card = $('#card'), actions = $('#actions'), info = $('#reviewInfo');
  if (!current) {
    card.className = 'card done';
    card.innerHTML = '<p>🎉 Rien à réviser pour le moment.</p><small>Reviens plus tard ou ajoute des cartes.</small>';
    actions.hidden = true;
    info.textContent = total ? `Session terminée : ${total} carte(s) vue(s)` : 'Aucune carte due';
    return;
  }
  card.className = 'card' + (flipped ? ' flipped' : '');
  card.innerHTML = `<small>${flipped ? 'Réponse' : 'Question'} · boîte ${current.box}</small>
    <p>${esc(flipped ? current.a : current.q)}</p>
    ${flipped ? '' : '<small>Touche pour retourner</small>'}`;
  actions.hidden = !flipped;
  info.textContent = `${queue.length + 1} carte(s) à réviser`;
}

function flip() {
  if (!current) return;
  flipped = !flipped;
  renderReview();
}

// grade : 0 = raté, 1 = su, 2 = facile
function answer(grade) {
  if (!current) return;
  const c = current;
  if (grade === 0) {
    c.box = 1;
    c.due = Date.now();
    queue.push(c); // la carte revient en fin de session
  } else {
    c.box = Math.min(5, c.box + grade);
    c.due = Date.now() + INTERVALS[c.box] * DAY;
  }
  const k = dayKey();
  state.log[k] = (state.log[k] || 0) + 1;
  save();
  next();
}

/* ---------- Cartes ---------- */
function renderCards() {
  const q = $('#search').value.trim().toLowerCase();
  const list = deck().cards.filter((c) =>
    !q || c.q.toLowerCase().includes(q) || c.a.toLowerCase().includes(q));
  $('#cardList').innerHTML = list.length
    ? list.map((c) => `<li>
        <div class="txt">
          <div class="q">${esc(c.q)}</div>
          <div class="a">${esc(c.a)}</div>
          <div class="tag">Boîte ${c.box}</div>
        </div>
        <button data-del="${c.id}" aria-label="Supprimer">🗑️</button>
      </li>`).join('')
    : '<li class="muted">Aucune carte.</li>';
}

function addCard() {
  const q = $('#newQ').value.trim(), a = $('#newA').value.trim();
  if (!q || !a) return toast('Remplis la question et la réponse');
  deck().cards.push({ id: uid(), q, a, box: 1, due: Date.now() });
  $('#newQ').value = '';
  $('#newA').value = '';
  save(); renderDecks(); renderCards(); buildQueue();
  toast('Carte ajoutée ✅');
}

function deleteCard(id) {
  const d = deck();
  d.cards = d.cards.filter((c) => c.id !== id);
  save(); renderDecks(); renderCards(); buildQueue();
}

function newDeck() {
  const name = (prompt('Nom du nouveau paquet :') || '').trim();
  if (!name) return;
  const d = { id: uid(), name, cards: [] };
  state.decks.push(d);
  state.current = d.id;
  save(); renderDecks(); renderCards(); buildQueue();
}

function deleteDeck() {
  if (state.decks.length === 1) return toast('Garde au moins un paquet');
  if (!confirm(`Supprimer le paquet « ${deck().name} » ?`)) return;
  state.decks = state.decks.filter((d) => d.id !== state.current);
  state.current = state.decks[0].id;
  save(); renderDecks(); renderCards(); buildQueue();
}

/* ---------- Stats ---------- */
function streak() {
  let n = 0;
  const d = new Date();
  if (!state.log[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (state.log[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

function renderStats() {
  const cards = deck().cards;
  const due = cards.filter((c) => c.due <= Date.now()).length;
  const mastered = cards.filter((c) => c.box === 5).length;
  const stats = [
    [cards.length, 'cartes'], [due, 'à réviser'],
    [state.log[dayKey()] || 0, "révisées aujourd'hui"], [streak() + ' 🔥', 'jours de suite'],
    [mastered, 'maîtrisées'],
    [cards.length ? Math.round((mastered / cards.length) * 100) + '%' : '0%', 'maîtrise']
  ];
  $('#statGrid').innerHTML = stats
    .map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join('');

  const max = Math.max(1, ...[1, 2, 3, 4, 5].map((b) => cards.filter((c) => c.box === b).length));
  $('#boxes').innerHTML = [1, 2, 3, 4, 5].map((b) => {
    const n = cards.filter((c) => c.box === b).length;
    return `<div class="bar-row"><span class="lbl">Boîte ${b}</span>
      <div class="bar"><i style="width:${(n / max) * 100}%"></i></div>
      <span class="n">${n}</span></div>`;
  }).join('');
}

/* ---------- Export / Import ---------- */
function exportData() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `flashmed-${dayKey()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const s = JSON.parse(reader.result);
      if (!s || !Array.isArray(s.decks) || !s.decks.length) throw new Error('format');
      state = s;
      if (!state.log) state.log = {};
      if (!state.decks.some((d) => d.id === state.current)) state.current = state.decks[0].id;
      save(); renderDecks(); buildQueue(); renderStats();
      toast('Import réussi ✅');
    } catch (e) { toast('Fichier invalide ❌'); }
  };
  reader.readAsText(file);
}

/* ---------- Événements ---------- */
$('#card').addEventListener('click', flip);
$('#card').addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
});
$('#actions').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-grade]');
  if (b) answer(Number(b.dataset.grade));
});
$$('nav button').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
$('#deckSelect').addEventListener('change', (e) => {
  state.current = e.target.value;
  save(); renderCards(); buildQueue();
});
$('#btnNewDeck').addEventListener('click', newDeck);
$('#btnDelDeck').addEventListener('click', deleteDeck);
$('#btnAdd').addEventListener('click', addCard);
$('#search').addEventListener('input', renderCards);
$('#cardList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-del]');
  if (b && confirm('Supprimer cette carte ?')) deleteCard(b.dataset.del);
});
$('#btnExport').addEventListener('click', exportData);
$('#btnImport').addEventListener('click', () => $('#fileImport').click());
$('#fileImport').addEventListener('change', (e) => {
  if (e.target.files[0]) importData(e.target.files[0]);
  e.target.value = '';
});

/* ---------- PWA : installation + service worker ---------- */
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvt = e;
  $('#btnInstall').hidden = false;
});
$('#btnInstall').addEventListener('click', async () => {
  if (!installEvt) return;
  installEvt.prompt();
  await installEvt.userChoice;
  installEvt = null;
  $('#btnInstall').hidden = true;
});
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW :', err)));
}

/* ---------- Démarrage ---------- */
renderDecks();
buildQueue();
/* ---------- Ajouter des cartes sans rien effacer ---------- */
function mergeData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const raw = JSON.parse(reader.result);
      // Formats acceptés : état complet {decks:[...]}, un paquet {name,cards}, ou une liste [{q,a}]
      let incoming;
      if (Array.isArray(raw)) incoming = [{ name: 'Importé', cards: raw }];
      else if (raw && Array.isArray(raw.decks)) incoming = raw.decks;
      else if (raw && Array.isArray(raw.cards)) incoming = [raw];
      else throw new Error('format');

      let added = 0;
      incoming.forEach((src) => {
        const name = String((src && src.name) || 'Importé').trim();
        let d = state.decks.find((x) => x.name.toLowerCase() === name.toLowerCase());
        if (!d) { d = { id: uid(), name, cards: [] }; state.decks.push(d); }
        const known = new Set(d.cards.map((c) => c.q.trim().toLowerCase()));
        const cards = src && Array.isArray(src.cards) ? src.cards : [];
        cards.forEach((c) => {
          const q = String(c.q || '').trim(), a = String(c.a || '').trim();
          if (!q || !a || known.has(q.toLowerCase())) return; // on ignore les doublons
          known.add(q.toLowerCase());
          d.cards.push({ id: uid(), q, a, box: 1, due: Date.now() });
          added++;
        });
      });
      save(); renderDecks(); buildQueue(); renderStats();
      toast(`${added} carte(s) ajoutée(s) ✅`);
    } catch (e) { toast('Fichier invalide ❌'); }
  };
  reader.readAsText(file);
}

$('#btnMerge').addEventListener('click', () => $('#fileMerge').click());
$('#fileMerge').addEventListener('change', (e) => {
  if (e.target.files[0]) mergeData(e.target.files[0]);
  e.target.value = '';
});
/* ---------- Réglages IA (stockés à part, jamais exportés) ---------- */
const SKEY = 'flashmed.settings';
const DEFAULTS = { provider: 'groq', groq: '', gemini: '' };

function loadSettings() {
  try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(SKEY))); }
  catch (e) { return Object.assign({}, DEFAULTS); }
}

let settings = loadSettings();

function fillSettings() {
  $('#provider').value = settings.provider;
  $('#keyGroq').value = settings.groq;
  $('#keyGemini').value = settings.gemini;
}

$('#btnSaveKeys').addEventListener('click', () => {
  settings = {
    provider: $('#provider').value,
    groq: $('#keyGroq').value.trim(),
    gemini: $('#keyGemini').value.trim()
  };
  localStorage.setItem(SKEY, JSON.stringify(settings));
  toast('Réglages enregistrés ✅');
});

fillSettings();
