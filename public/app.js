// Kudos System Frontend Application
const API_BASE = '/api';

// State
let state = {
  currentUser: null,
  users: [],
  categories: [],
  feedPage: 1,
  leaderboardType: 'received',
  leaderboardPeriod: 'month'
};

// DOM Elements
const elements = {
  currentUser: document.getElementById('currentUser'),
  navBtns: document.querySelectorAll('.nav-btn'),
  views: document.querySelectorAll('.view'),
  kudosFeed: document.getElementById('kudos-feed'),
  loadMore: document.getElementById('load-more'),
  kudosForm: document.getElementById('kudos-form'),
  receiver: document.getElementById('receiver'),
  categories: document.getElementById('categories'),
  categoryInput: document.getElementById('category'),
  message: document.getElementById('message'),
  charCount: document.getElementById('char-count'),
  isPublic: document.getElementById('isPublic'),
  leaderboardList: document.getElementById('leaderboard-list'),
  toggleBtns: document.querySelectorAll('.toggle-btn'),
  leaderboardPeriod: document.getElementById('leaderboard-period'),
  toast: document.getElementById('toast')
};

// API Helpers
async function api(endpoint, options = {}) {
  const response = await fetch(`${API_BASE}${endpoint}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'API request failed');
  }

  return data;
}

// Toast notifications
function showToast(message, type = 'info') {
  elements.toast.textContent = message;
  elements.toast.className = `toast ${type} show`;

  setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 3000);
}

// Time formatting
function timeAgo(date) {
  const seconds = Math.floor((new Date() - new Date(date)) / 1000);

  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;

  return new Date(date).toLocaleDateString();
}

// Get initials for avatar
function getInitials(name) {
  return name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

// Initialize
async function init() {
  try {
    // Load users and categories
    const [usersRes, categoriesRes] = await Promise.all([
      api('/users'),
      api('/categories')
    ]);

    state.users = usersRes.users;
    state.categories = categoriesRes;

    // Populate user selector
    populateUserSelector();
    populateReceiverSelector();
    renderCategories();

    // Set initial user
    if (state.users.length > 0) {
      state.currentUser = state.users[0];
      elements.currentUser.value = state.currentUser.id;
    }

    // Load initial data
    await loadFeed();
    await loadLeaderboard();

    // Setup event listeners
    setupEventListeners();

  } catch (error) {
    console.error('Init error:', error);
    showToast('Failed to initialize app', 'error');
  }
}

function populateUserSelector() {
  elements.currentUser.innerHTML = state.users
    .map(u => `<option value="${u.id}">${u.name}</option>`)
    .join('');
}

function populateReceiverSelector() {
  const options = state.users
    .filter(u => !state.currentUser || u.id !== state.currentUser.id)
    .map(u => `<option value="${u.id}">${u.name} (${u.department || 'No Dept'})</option>`);

  elements.receiver.innerHTML = '<option value="">Select a teammate...</option>' + options.join('');
}

function renderCategories() {
  elements.categories.innerHTML = state.categories
    .map(cat => `
      <div class="category-option" data-id="${cat.id}">
        <span class="emoji">${cat.emoji}</span>
        <span>${cat.name}</span>
      </div>
    `)
    .join('');

  // Add click handlers
  document.querySelectorAll('.category-option').forEach(el => {
    el.addEventListener('click', () => {
      document.querySelectorAll('.category-option').forEach(e => e.classList.remove('selected'));
      el.classList.add('selected');
      elements.categoryInput.value = el.dataset.id;
    });
  });
}

function setupEventListeners() {
  // Navigation
  elements.navBtns.forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // User selector
  elements.currentUser.addEventListener('change', async (e) => {
    state.currentUser = state.users.find(u => u.id === e.target.value);
    populateReceiverSelector();
    await loadProfile();
  });

  // Kudos form
  elements.kudosForm.addEventListener('submit', handleKudosSubmit);

  // Character count
  elements.message.addEventListener('input', (e) => {
    elements.charCount.textContent = e.target.value.length;
  });

  // Load more
  elements.loadMore.addEventListener('click', async () => {
    state.feedPage++;
    await loadFeed(true);
  });

  // Leaderboard toggles
  elements.toggleBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      elements.toggleBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.leaderboardType = btn.dataset.type;
      loadLeaderboard();
    });
  });

  elements.leaderboardPeriod.addEventListener('change', (e) => {
    state.leaderboardPeriod = e.target.value;
    loadLeaderboard();
  });
}

function switchView(view) {
  elements.navBtns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  elements.views.forEach(v => {
    v.classList.toggle('active', v.id === `${view}-view`);
  });

  // Load data for view
  if (view === 'feed') loadFeed();
  if (view === 'leaderboard') loadLeaderboard();
  if (view === 'profile') loadProfile();
}

// Feed
async function loadFeed(append = false) {
  try {
    if (!append) {
      state.feedPage = 1;
      elements.kudosFeed.innerHTML = '';
    }

    const data = await api(`/kudos?page=${state.feedPage}&limit=10`);

    if (data.kudos.length === 0 && !append) {
      elements.kudosFeed.innerHTML = `
        <div class="empty-state">
          <div class="emoji">🎉</div>
          <p>No kudos yet. Be the first to recognize a teammate!</p>
        </div>
      `;
      elements.loadMore.style.display = 'none';
      return;
    }

    const html = data.kudos.map(renderKudosCard).join('');

    if (append) {
      elements.kudosFeed.insertAdjacentHTML('beforeend', html);
    } else {
      elements.kudosFeed.innerHTML = html;
    }

    elements.loadMore.style.display =
      state.feedPage >= data.pagination.pages ? 'none' : 'block';

  } catch (error) {
    console.error('Feed error:', error);
    showToast('Failed to load feed', 'error');
  }
}

function renderKudosCard(kudos) {
  return `
    <div class="kudos-card">
      <div class="kudos-header">
        <div class="avatar">${getInitials(kudos.giver.name)}</div>
        <div class="kudos-meta">
          <div class="kudos-names">
            <strong>${kudos.giver.name}</strong>
            <span class="arrow">→</span>
            <strong>${kudos.receiver.name}</strong>
          </div>
          <div class="kudos-time">${timeAgo(kudos.createdAt)}</div>
        </div>
        <div class="kudos-category">
          <span>${kudos.category.emoji}</span>
          <span>${kudos.category.name}</span>
        </div>
      </div>
      <p class="kudos-message">${escapeHtml(kudos.message)}</p>
    </div>
  `;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Give Kudos
async function handleKudosSubmit(e) {
  e.preventDefault();

  if (!state.currentUser) {
    showToast('Please select a user first', 'error');
    return;
  }

  if (!elements.categoryInput.value) {
    showToast('Please select a category', 'error');
    return;
  }

  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = 'Sending...';

  try {
    await api('/kudos', {
      method: 'POST',
      body: JSON.stringify({
        giverId: state.currentUser.id,
        receiverId: elements.receiver.value,
        categoryId: elements.categoryInput.value,
        message: elements.message.value,
        isPublic: elements.isPublic.checked
      })
    });

    showToast('Kudos sent successfully!', 'success');

    // Reset form
    elements.kudosForm.reset();
    elements.categoryInput.value = '';
    elements.charCount.textContent = '0';
    document.querySelectorAll('.category-option').forEach(e => e.classList.remove('selected'));

    // Update user's balance
    state.currentUser.kudosBalance--;

    // Switch to feed view
    switchView('feed');

  } catch (error) {
    showToast(error.message || 'Failed to send kudos', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send Kudos';
  }
}

// Leaderboard
async function loadLeaderboard() {
  try {
    const data = await api(
      `/leaderboard?type=${state.leaderboardType}&period=${state.leaderboardPeriod}&limit=10`
    );

    if (data.leaderboard.length === 0) {
      elements.leaderboardList.innerHTML = `
        <div class="empty-state">
          <div class="emoji">🏆</div>
          <p>No leaderboard data yet</p>
        </div>
      `;
      return;
    }

    elements.leaderboardList.innerHTML = data.leaderboard
      .map(item => `
        <div class="leaderboard-item">
          <div class="leaderboard-rank">#${item.rank}</div>
          <div class="avatar">${getInitials(item.user.name)}</div>
          <div class="leaderboard-user">
            <div class="leaderboard-name">${item.user.name}</div>
            <div class="leaderboard-dept">${item.user.department || 'No Department'}</div>
          </div>
          <div class="leaderboard-count">${item.count}</div>
        </div>
      `)
      .join('');

  } catch (error) {
    console.error('Leaderboard error:', error);
    showToast('Failed to load leaderboard', 'error');
  }
}

// Profile
async function loadProfile() {
  if (!state.currentUser) return;

  try {
    const [user, kudosData] = await Promise.all([
      api(`/users/${state.currentUser.id}`),
      api(`/users/${state.currentUser.id}/kudos?type=received&limit=5`)
    ]);

    // Update profile header
    document.getElementById('profile-avatar').textContent = getInitials(user.name);
    document.getElementById('profile-name').textContent = user.name;
    document.getElementById('profile-dept').textContent = user.department || 'No Department';

    // Update stats
    document.getElementById('profile-received').textContent = user.totalReceived;
    document.getElementById('profile-given').textContent = user.totalGiven;
    document.getElementById('profile-balance').textContent = user.kudosBalance;

    // Update badges
    const badgesEl = document.getElementById('profile-badges');
    if (user.badges && user.badges.length > 0) {
      badgesEl.innerHTML = user.badges
        .map(ub => `
          <div class="badge-item" title="${ub.badge.description}">
            <span class="emoji">${ub.badge.emoji}</span>
            <span>${ub.badge.name}</span>
          </div>
        `)
        .join('');
    } else {
      badgesEl.innerHTML = '<p class="no-badges">No badges earned yet</p>';
    }

    // Update recent kudos
    const kudosEl = document.getElementById('profile-kudos');
    if (kudosData.kudos.length > 0) {
      kudosEl.innerHTML = kudosData.kudos.map(renderKudosCard).join('');
    } else {
      kudosEl.innerHTML = '<p class="no-badges">No kudos received yet</p>';
    }

  } catch (error) {
    console.error('Profile error:', error);
    showToast('Failed to load profile', 'error');
  }
}

// Start the app
document.addEventListener('DOMContentLoaded', init);
