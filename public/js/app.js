/* ═══════════════════════════════════════════════════════════
   HAPTO — App JavaScript
═══════════════════════════════════════════════════════════ */

// ── State ───────────────────────────────────────────────
let currentUser = null;
let currentPage = 'auth';
let currentFilter = 'all';
let selectedColor = '#22c55e';
let habits = [];

// ── Init ────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  loadTheme();
  await checkAuth();
  handleHashNav();
  window.addEventListener('hashchange', handleHashNav);
});

function handleHashNav() {
  const hash = location.hash.replace('#', '') || 'auth';
  if (currentUser && hash === 'auth') return navigate('tracker');
  if (!currentUser && hash !== 'auth' && hash !== 'about' && hash !== 'theme') return navigate('auth');
  showPage(hash || 'auth');
}

// ── Auth ────────────────────────────────────────────────
async function checkAuth() {
  try {
    const res = await fetch('/api/me');
    const data = await res.json();
    if (data.user) {
      currentUser = data.user;
      updateNavForAuth();
    }
  } catch (e) {}
}

async function handleLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('loginError');

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) return showError(errEl, data.error);
    currentUser = data.user;
    updateNavForAuth();
    showToast(`Welcome back, ${data.user.name}! 🎉`);
    navigate('tracker');
  } catch (e) {
    showError(errEl, 'Something went wrong. Try again.');
  }
}

async function handleRegister() {
  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const errEl = document.getElementById('registerError');

  try {
    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password })
    });
    const data = await res.json();
    if (!res.ok) return showError(errEl, data.error);
    currentUser = data.user;
    updateNavForAuth();
    showToast(`Welcome to Hapto, ${data.user.name}! 🌱`);
    navigate('tracker');
  } catch (e) {
    showError(errEl, 'Something went wrong. Try again.');
  }
}

async function handleLogout() {
  await fetch('/api/logout', { method: 'POST' });
  currentUser = null;
  habits = [];
  updateNavForAuth();
  navigate('auth');
  showToast('Logged out. See you soon! 👋');
}

function handleAuthNav() {
  if (currentUser) handleLogout();
  else navigate('auth');
}

function updateNavForAuth() {
  const btn = document.getElementById('authNavBtn');
  btn.textContent = currentUser ? 'Logout' : 'Login';
}

// ── Navigation ──────────────────────────────────────────
function navigate(page) {
  if (!currentUser && page !== 'auth' && page !== 'about' && page !== 'theme') {
    page = 'auth';
    showToast('Please login first');
  }
  location.hash = page;
  showPage(page);
}

function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  const el = document.getElementById(`page-${page}`);
  if (el) el.classList.remove('hidden');
  currentPage = page;

  // Update nav active state
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === page);
  });

  // Load data for pages
  if (page === 'tracker' && currentUser) loadTrackerPage();
  if (page === 'dashboard' && currentUser) loadDashboard();
  if (page === 'theme') updateThemeCards();
}

// ── Habits ──────────────────────────────────────────────
async function fetchHabits() {
  try {
    const res = await fetch('/api/habits');
    if (!res.ok) return [];
    habits = await res.json();
    return habits;
  } catch (e) { return []; }
}

async function loadTrackerPage() {
  await fetchHabits();
  await loadStats();
  renderTrackerHabits();
}

async function loadStats() {
  try {
    const res = await fetch('/api/stats');
    const s = await res.json();
    document.getElementById('statTotal').textContent = s.total;
    document.getElementById('statDone').textContent = s.completed;
    document.getElementById('statStreak').textContent = s.maxStreak;
  } catch (e) {}
}

function renderTrackerHabits() {
  const container = document.getElementById('recentHabits');
  const recent = habits.slice(0, 5); // Show 5 most recent

  if (recent.length === 0) {
    container.innerHTML = `
      <div class="empty-state text-center py-16">
        <div class="text-5xl mb-4">🌱</div>
        <p class="empty-title font-bold text-lg">No habits yet</p>
        <p class="empty-sub text-sm mt-1">Tap + to plant your first habit</p>
      </div>`;
    return;
  }

  container.innerHTML = recent.map(h => habitCardHTML(h, false)).join('');
}

async function loadDashboard() {
  await fetchHabits();
  renderDashboard();
}

function renderDashboard() {
  let filtered = [...habits];

  if (currentFilter === 'pending') filtered = filtered.filter(h => !h.completed);
  if (currentFilter === 'completed') filtered = filtered.filter(h => h.completed);
  if (currentFilter === 'daily') filtered = filtered.filter(h => h.frequency === 'daily');
  if (currentFilter === 'weekly') filtered = filtered.filter(h => h.frequency === 'weekly');

  const pending = filtered.filter(h => !h.completed);
  const done = filtered.filter(h => h.completed);

  const pendingEl = document.getElementById('pendingHabits');
  const completedEl = document.getElementById('completedHabits');
  const completedSection = document.getElementById('completedSection');

  if (pending.length === 0) {
    pendingEl.innerHTML = `
      <div class="empty-state text-center py-10">
        <div class="text-4xl mb-3">✨</div>
        <p class="empty-sub text-sm">All done! Great work today.</p>
      </div>`;
  } else {
    pendingEl.innerHTML = pending.map(h => habitCardHTML(h, true)).join('');
  }

  if (done.length === 0) {
    completedSection.style.display = 'none';
  } else {
    completedSection.style.display = 'block';
    completedEl.innerHTML = done.map(h => habitCardHTML(h, true)).join('');
  }
}

function habitCardHTML(h, showCheck) {
  const cat = categoryEmoji(h.category);
  return `
    <div class="habit-card ${h.completed ? 'completed-card' : ''}" id="habit-${h.id}">
      <div class="habit-color-bar" style="background:${h.color}"></div>
      ${showCheck ? `
        <div class="habit-check ${h.completed ? 'checked' : ''}" onclick="toggleHabit('${h.id}')">
          ${h.completed ? '✓' : ''}
        </div>` : ''}
      <div class="flex-1 min-w-0">
        <div class="habit-name ${h.completed ? 'done' : ''}">${escapeHtml(h.name)}</div>
        <div class="habit-meta">
          <span>${cat} ${h.category}</span>
          <span>·</span>
          <span>${h.frequency}</span>
          ${h.description ? `<span>·</span><span class="truncate">${escapeHtml(h.description)}</span>` : ''}
        </div>
      </div>
      ${h.streak > 0 ? `<div class="habit-streak">🔥 ${h.streak}</div>` : ''}
      <button class="habit-delete" onclick="deleteHabit('${h.id}')" title="Delete">×</button>
    </div>`;
}

async function toggleHabit(id) {
  try {
    const res = await fetch(`/api/habits/${id}/toggle`, { method: 'PATCH' });
    const updated = await res.json();
    const idx = habits.findIndex(h => h.id === id);
    if (idx !== -1) habits[idx] = updated;

    if (currentPage === 'tracker') {
      await loadStats();
      renderTrackerHabits();
    } else {
      renderDashboard();
    }

    showToast(updated.completed ? '✓ Habit completed! Keep it up!' : 'Habit unmarked');
  } catch (e) {}
}

async function deleteHabit(id) {
  try {
    await fetch(`/api/habits/${id}`, { method: 'DELETE' });
    habits = habits.filter(h => h.id !== id);
    showToast('Habit removed');
    if (currentPage === 'tracker') { await loadStats(); renderTrackerHabits(); }
    else renderDashboard();
  } catch (e) {}
}

// ── Add Habit Modal ─────────────────────────────────────
function openAddModal() {
  if (!currentUser) { navigate('auth'); return; }
  document.getElementById('addModal').classList.remove('hidden');
  document.getElementById('addModal').style.display = 'flex';
  document.getElementById('habitName').focus();
}

function closeAddModal() {
  document.getElementById('addModal').classList.add('hidden');
  document.getElementById('addModal').style.display = '';
  document.getElementById('habitName').value = '';
  document.getElementById('habitDesc').value = '';
  document.getElementById('habitCategory').value = 'general';
  document.getElementById('habitFrequency').value = 'daily';
  document.getElementById('habitError').classList.add('hidden');
}

async function submitHabit() {
  const name = document.getElementById('habitName').value.trim();
  const errEl = document.getElementById('habitError');

  if (!name) return showError(errEl, 'Please enter a habit name');

  try {
    const res = await fetch('/api/habits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        description: document.getElementById('habitDesc').value.trim(),
        category: document.getElementById('habitCategory').value,
        frequency: document.getElementById('habitFrequency').value,
        color: selectedColor
      })
    });
    const habit = await res.json();
    if (!res.ok) return showError(errEl, habit.error);

    habits.unshift(habit);
    closeAddModal();
    showToast('New habit added! 🌱');

    if (currentPage === 'tracker') { await loadStats(); renderTrackerHabits(); }
    else if (currentPage === 'dashboard') renderDashboard();
  } catch (e) {
    showError(errEl, 'Failed to add habit');
  }
}

function selectColor(btn) {
  document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  selectedColor = btn.dataset.color;
}

// ── Filter ──────────────────────────────────────────────
function setFilter(filter) {
  currentFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === filter);
  });
  renderDashboard();
}

// ── Theme ───────────────────────────────────────────────
const THEMES = ['forest', 'ocean', 'dusk', 'midnight'];

function loadTheme() {
  const saved = localStorage.getItem('hapto-theme') || 'forest';
  document.documentElement.setAttribute('data-theme', saved);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('hapto-theme', theme);
  updateThemeCards();
  showToast(`${themeEmoji(theme)} ${capitalize(theme)} theme applied!`);
}

function updateThemeCards() {
  const current = document.documentElement.getAttribute('data-theme');
  document.querySelectorAll('.theme-card').forEach(card => {
    card.classList.toggle('active', card.dataset.theme === current);
  });
}

function themeEmoji(t) {
  return { forest: '🌿', ocean: '🌊', dusk: '🌅', midnight: '🌙' }[t] || '🎨';
}

// ── Auth Tab Switch ─────────────────────────────────────
function switchAuthTab(tab) {
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');
  const loginTab = document.getElementById('loginTab');
  const registerTab = document.getElementById('registerTab');

  if (tab === 'login') {
    loginForm.classList.remove('hidden');
    registerForm.classList.add('hidden');
    loginTab.classList.add('active');
    registerTab.classList.remove('active');
  } else {
    registerForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
    registerTab.classList.add('active');
    loginTab.classList.remove('active');
  }
}

// ── Mobile Menu ─────────────────────────────────────────
function toggleMobileMenu() {
  const menu = document.getElementById('mobileMenu');
  menu.classList.toggle('hidden');
}

// ── Utilities ───────────────────────────────────────────
function showError(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 4000);
}

let toastTimer;
function showToast(msg) {
  const toast = document.getElementById('toast');
  const inner = toast.querySelector('.toast-inner');
  inner.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 2800);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(str));
  return div.innerHTML;
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function categoryEmoji(cat) {
  const map = {
    general: '⭐', health: '💊', learning: '📚',
    mindfulness: '🧘', productivity: '⚡', fitness: '💪'
  };
  return map[cat] || '⭐';
}

// ── Enter key submit ────────────────────────────────────
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const page = document.getElementById(`page-auth`);
    if (!page.classList.contains('hidden')) {
      const loginActive = !document.getElementById('loginForm').classList.contains('hidden');
      if (loginActive) handleLogin();
      else handleRegister();
    }
  }
  if (e.key === 'Escape') closeAddModal();
});
