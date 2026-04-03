// popup.js (UPDATED — uses your backend instead of direct Anthropic API)
// Replace your existing popup.js with this file

const API_BASE = 'https://your-backend.railway.app'; // ← change this after deploying

async function getToken() {
  return new Promise(resolve => {
    chrome.storage.sync.get(['token'], r => resolve(r.token || ''));
  });
}

async function getUsage() {
  return new Promise(resolve => {
    chrome.storage.sync.get(['usage'], r => resolve(r.usage || 0));
  });
}

async function init() {
  const token = await getToken();
  const usage = await getUsage();
  document.getElementById('usageBadge').textContent = `${usage} emails`;

  if (!token) {
    showAuthScreen();
    return;
  }

  // Verify token is still valid
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      showAuthScreen();
      return;
    }
    const { user } = await res.json();
    document.getElementById('usageBadge').textContent =
      user.is_subscribed ? `${user.usage_count} ✓` : `${user.usage_count} / 10`;
  } catch (e) {
    // Network error — still show the main UI
  }

  // Pre-fill from context menu selection
  chrome.storage.local.get(['selectedText'], result => {
    if (result.selectedText) {
      document.getElementById('notes').value = result.selectedText;
      chrome.storage.local.remove(['selectedText']);
    }
  });
}

function showAuthScreen() {
  // You can build a simple login/signup screen in popup.html
  // For now, redirect to options page
  document.getElementById('noKeyWarning').style.display = 'block';
}

async function generateEmail() {
  const token = await getToken();
  if (!token) {
    document.getElementById('noKeyWarning').style.display = 'block';
    return;
  }

  const recipient = document.getElementById('recipient').value.trim();
  const tone = document.getElementById('tone').value;
  const goal = document.getElementById('goal').value;
  const length = document.getElementById('length').value;
  const notes = document.getElementById('notes').value.trim();

  if (!notes) {
    document.getElementById('notes').focus();
    return;
  }

  const btn = document.getElementById('generateBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span>Writing...';
  document.getElementById('output').style.display = 'none';
  document.getElementById('noKeyWarning').style.display = 'none';

  try {
    const res = await fetch(`${API_BASE}/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ recipient, tone, goal, length, notes })
    });

    const data = await res.json();

    if (res.status === 403 && data.upgrade_required) {
      // Show upgrade prompt
      document.getElementById('noKeyWarning').style.display = 'block';
      document.getElementById('noKeyWarning').innerHTML =
        `Free limit reached (10/month). <a onclick="openUpgrade()">Upgrade for $10/month →</a>`;
      btn.disabled = false;
      btn.innerHTML = 'Generate email';
      return;
    }

    if (!res.ok) {
      throw new Error(data.error || 'Request failed');
    }

    document.getElementById('subjectLine').textContent = data.subject;
    document.getElementById('emailBody').textContent = data.body;

    const tipsRow = document.getElementById('tipsRow');
    tipsRow.innerHTML = '';
    (data.tips || []).forEach(t => {
      const pill = document.createElement('span');
      pill.className = 'tip';
      pill.textContent = t;
      tipsRow.appendChild(pill);
    });

    document.getElementById('output').style.display = 'block';

    // Update usage badge
    if (data.usage) {
      const { count, limit } = data.usage;
      document.getElementById('usageBadge').textContent =
        limit ? `${count} / ${limit}` : `${count} ✓`;
      chrome.storage.sync.set({ usage: count });
    }

  } catch (e) {
    alert('Error: ' + e.message);
  }

  btn.disabled = false;
  btn.innerHTML = 'Generate email';
}

function regenerate() { generateEmail(); }

async function copyEmail() {
  const subject = 'Subject: ' + document.getElementById('subjectLine').textContent;
  const body = document.getElementById('emailBody').textContent;
  await navigator.clipboard.writeText(subject + '\n\n' + body);
  const btn = document.getElementById('copyBtn');
  btn.textContent = '✓ copied';
  btn.classList.add('success');
  setTimeout(() => { btn.textContent = 'copy'; btn.classList.remove('success'); }, 2000);
}

function openOptions() { chrome.runtime.openOptionsPage(); }

async function openUpgrade() {
  const token = await getToken();
  try {
    const res = await fetch(`${API_BASE}/billing/create-checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    const { checkout_url } = await res.json();
    if (checkout_url) chrome.tabs.create({ url: checkout_url });
  } catch (e) {
    alert('Could not open checkout. Please try again.');
  }
}

init();
