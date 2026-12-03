(() => {
  const loginPanel = document.getElementById('login-panel');
  if (!loginPanel) return;
  const dashboard = document.getElementById('dashboard-panel');
  const loginForm = document.getElementById('login-form');
  const loginAlert = document.getElementById('login-alert');
  const alertBox = document.getElementById('admin-alert');
  const rows = document.getElementById('booking-rows');
  const statuses = ['New', 'Contacted', 'Confirmed', 'Completed', 'Cancelled'];
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  async function api(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { ...(options.headers || {}) } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || 'The request could not be completed.');
    return result;
  }
  function showDashboard(show) { loginPanel.hidden = show; dashboard.hidden = !show; }
  async function loadBookings() {
    alertBox.textContent = 'Loading booking requests...';
    try {
      const result = await api('/api/admin/bookings');
      const stats = result.stats || {};
      document.getElementById('stat-total').textContent = stats.total || 0;
      document.getElementById('stat-pending').textContent = stats.pending || 0;
      document.getElementById('stat-approved').textContent = stats.approved || 0;
      document.getElementById('stat-rejected').textContent = stats.rejected || 0;
      if (!result.bookings.length) {
        rows.innerHTML = '<tr><td colspan="7" class="text-center text-secondary py-4">No booking requests yet.</td></tr>';
      } else {
        rows.innerHTML = result.bookings.map(b => `<tr><td>#${b.id}<div class="small text-secondary">${escapeHtml(b.created_at)}</div></td><td><strong>${escapeHtml(b.institution)}</strong><div class="small">${escapeHtml(b.contact_name)} · ${escapeHtml(b.institution_type)}</div><div class="small text-secondary">${escapeHtml(b.email)} · ${escapeHtml(b.phone)}</div><div class="small text-secondary">${escapeHtml(b.address)}</div><div class="small text-secondary">${escapeHtml(b.message)}</div></td><td>${escapeHtml(b.preferred_date)}</td><td>${escapeHtml(b.students)}</td><td>${escapeHtml(b.session_type)}</td><td><select class="form-select form-select-sm status-select" data-id="${b.id}">${statuses.map(s => `<option value="${s}" ${s === b.status ? 'selected' : ''}>${s === 'Confirmed' ? 'Approved' : s === 'Cancelled' ? 'Rejected' : s}</option>`).join('')}</select></td><td><button class="btn btn-sm btn-outline-danger delete-booking" data-id="${b.id}" aria-label="Delete booking ${b.id}"><i class="bi bi-trash"></i></button></td></tr>`).join('');
        rows.querySelectorAll('.status-select').forEach(select => select.addEventListener('change', async () => {
          select.disabled = true;
          try { await api(`/api/admin/bookings/${select.dataset.id}/status`, { method: 'PATCH', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ status: select.value }) }); alertBox.textContent = `Booking #${select.dataset.id} updated.`; await loadBookings(); }
          catch (error) { alertBox.textContent = error.message; if (error.message.toLowerCase().includes('session')) showDashboard(false); }
          finally { select.disabled = false; }
        }));
        rows.querySelectorAll('.delete-booking').forEach(button => button.addEventListener('click', async () => {
          if (!confirm(`Delete booking #${button.dataset.id}? This cannot be undone.`)) return;
          button.disabled = true;
          try { await api(`/api/admin/bookings/${button.dataset.id}`, { method: 'DELETE' }); alertBox.textContent = `Booking #${button.dataset.id} deleted.`; await loadBookings(); }
          catch (error) { alertBox.textContent = error.message; button.disabled = false; }
        }));
      }
      alertBox.textContent = `${result.bookings.length} booking request(s) loaded.`;
    } catch (error) {
      alertBox.textContent = error.message;
      if (error.message.toLowerCase().includes('session')) showDashboard(false);
      rows.innerHTML = '<tr><td colspan="7" class="text-danger text-center py-4">Unable to load booking requests.</td></tr>';
    }
  }
  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = loginForm.querySelector('button[type="submit"]'); button.disabled = true; loginAlert.textContent = 'Signing in...';
    try {
      await api('/api/admin/login', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ username: document.getElementById('username').value, password: document.getElementById('password').value }) });
      document.getElementById('password').value = ''; showDashboard(true); await loadBookings();
    } catch (error) { loginAlert.textContent = error.message; }
    finally { button.disabled = false; }
  });
  document.getElementById('logout-button').addEventListener('click', async () => { try { await api('/api/admin/logout', { method: 'POST' }); } finally { showDashboard(false); loginAlert.textContent = 'You have been logged out.'; } });
  document.getElementById('refresh-bookings').addEventListener('click', loadBookings);
  api('/api/admin/session').then(() => { showDashboard(true); loadBookings(); }).catch(() => showDashboard(false));
})();