import { createRecurringCandidates, findConflict, validateReservation } from './conflict.js';
import {
  addNotification,
  getCurrentUser,
  loadNotifications,
  loadObjects,
  loadReservations,
  loadUsers,
  loginUser,
  logoutUser,
  markNotificationsRead,
  registerUser,
  saveObjects,
  saveReservations,
  setUserOwner,
} from './storage.js';
import { renderAdmin, renderCalendar, renderCalendarDay, renderOverview, renderReservations, renderWeek, showMessage } from './ui.js';

const page = document.body.dataset.page;

if ('BroadcastChannel' in window) {
  const reservationChannel = new BroadcastChannel('reservationsplan-reservations');
  reservationChannel.addEventListener('message', () => {
    if (page !== 'login') window.location.reload();
  });
}
window.addEventListener('storage', (event) => {
  if (event.key === 'reservationsplan.v1' && page !== 'login') window.location.reload();
});
let currentUser = getCurrentUser();
let reservations = loadReservations();
let objects = loadObjects();

function go(url) {
  window.location.href = url;
}

function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function requireLogin() {
  if (!currentUser) go('index.html');
  return Boolean(currentUser);
}

function setupShell() {
  if (!currentUser) return;
  document.querySelectorAll('#current-user-label').forEach((label) => {
    const role = currentUser.role === 'admin'
      ? 'Admin'
      : currentUser.isOwner ? 'Benutzer / Eigentümer' : 'Benutzer';
    label.textContent = `${currentUser.displayName} · ${role}`;
  });
  document.querySelectorAll('.nav-admin').forEach((link) => { link.hidden = currentUser.role !== 'admin'; });
  document.querySelectorAll('.nav-users').forEach((link) => { link.hidden = currentUser.role !== 'admin'; });
  document.querySelectorAll('.nav-objects').forEach((link) => { link.hidden = currentUser.role !== 'admin' && !currentUser.isOwner; });
  const notificationButton = document.querySelector('#browser-notifications-button');
  if (notificationButton && 'Notification' in window) {
    notificationButton.hidden = Notification.permission !== 'default';
    notificationButton.addEventListener('click', async () => {
      const permission = await Notification.requestPermission();
      notificationButton.hidden = permission !== 'default';
      if (permission === 'granted') new Notification('Reservationsplan', { body: 'Browser-Mitteilungen sind aktiviert.' });
    }, { once: true });
  }

  document.querySelectorAll('#logout-button').forEach((button) => {
    button.addEventListener('click', () => {
      logoutUser();
      go('index.html');
    });
  });
}

function setupLogin() {
  if (currentUser) {
    go('overview.html');
    return;
  }

  function setMode(registerMode) {
    const loginForm = document.querySelector('#login-form');
    const registerForm = document.querySelector('#register-form');
    loginForm.hidden = registerMode;
    registerForm.hidden = !registerMode;
    loginForm.classList.toggle('hidden', registerMode);
    registerForm.classList.toggle('hidden', !registerMode);
    document.querySelector('#login-tab').setAttribute('aria-pressed', String(!registerMode));
    document.querySelector('#register-tab').setAttribute('aria-pressed', String(registerMode));
  }

  document.querySelector('#login-tab').addEventListener('click', () => setMode(false));
  document.querySelector('#register-tab').addEventListener('click', () => setMode(true));
  document.querySelector('#login-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      currentUser = loginUser(form.elements.username.value, form.elements.password.value);
      go('overview.html');
    } catch (error) {
      showMessage(document.querySelector('#login-message'), error.message, true);
    }
  });
  document.querySelector('#register-form').addEventListener('submit', (event) => {
    event.preventEvent?.();
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const user = registerUser(form.elements.username.value, form.elements.displayName.value, form.elements.password.value, false);
      currentUser = loginUser(user.username, form.elements.password.value);
      go('overview.html');
    } catch (error) {
      showMessage(document.querySelector('#register-message'), error.message, true);
    }
  });
}

function canManageReservation(reservation) {
  if (currentUser.role === 'admin') return true;
  if (reservation.ownerId === currentUser.id) return true;
  return Boolean(currentUser.isOwner && objects.some((object) => object.name === reservation.resource && object.ownerId === currentUser.id));
}

function setupOverview() {
  if (!requireLogin()) return;
  setupShell();
  const today = new Date().toLocaleDateString('sv-SE');
  document.querySelector('#today-label').textContent = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long' })
    .format(new Date(`${today}T12:00:00`));

  let visibleReservations = reservations;
  if (currentUser.role === 'user' && currentUser.isOwner) {
    const ownedNames = new Set(objects.filter((object) => object.ownerId === currentUser.id).map((object) => object.name));
    visibleReservations = reservations.filter((reservation) => ownedNames.has(reservation.resource));
  }

  const cancel = (id) => {
    const reservation = reservations.find((item) => item.id === id);
    if (!reservation || !canManageReservation(reservation)) return;
    reservations = reservations.filter((item) => item.id !== id);
    saveReservations(reservations);
    setupOverview();
  };
  const edit = (reservation) => go(`reservation.html?id=${encodeURIComponent(reservation.id)}`);

  renderOverview(document.querySelector('#overview-list'), reservations, today, objects);

  const calendarResource = document.querySelector('#calendar-resource');
  calendarResource.replaceChildren();
  const allOption = document.createElement('option');
  allOption.value = 'all';
  allOption.textContent = 'Alle Objekte';
  calendarResource.append(allOption);
  for (const object of objects) {
    const option = document.createElement('option');
    option.value = object.name;
    option.textContent = object.name;
    calendarResource.append(option);
  }

  const calendarDate = new Date();
  let calendarYear = calendarDate.getFullYear();
  let calendarMonth = calendarDate.getMonth();
  let selectedCalendarDate = today;
  let calendarView = 'month';
  let weekStart = today;
  const renderSelectedDay = () => renderCalendarDay(
    document.querySelector('#calendar-day-details'),
    selectedCalendarDate,
    reservations,
    calendarResource.value,
    currentUser,
    objects,
    cancel,
    edit,
  );
  const renderMonth = () => {
    if (calendarView === 'week') {
      renderWeek(document.querySelector('#calendar-grid'), document.querySelector('#calendar-title'), reservations, calendarResource.value, weekStart);
      return;
    }
    renderCalendar(
    document.querySelector('#calendar-grid'),
    document.querySelector('#calendar-title'),
    reservations,
    objects,
    calendarYear,
    calendarMonth,
    calendarResource.value,
    );
  };

  const setCalendarView = (view) => {
    calendarView = view;
    document.querySelector('#calendar-view-week').classList.toggle('bg-teal-50', view === 'week');
    document.querySelector('#calendar-view-week').classList.toggle('text-teal-800', view === 'week');
    document.querySelector('#calendar-view-month').classList.toggle('bg-teal-50', view === 'month');
    document.querySelector('#calendar-view-month').classList.toggle('text-teal-800', view === 'month');
    renderMonth();
  };
  document.querySelector('#calendar-view-week').addEventListener('click', () => setCalendarView('week'));
  document.querySelector('#calendar-view-month').addEventListener('click', () => setCalendarView('month'));

  calendarResource.addEventListener('change', () => {
    renderMonth();
    renderSelectedDay();
  });
  document.querySelector('#calendar-prev').addEventListener('click', () => {
    if (calendarView === 'week') {
      const date = new Date(`${weekStart}T12:00:00`);
      date.setDate(date.getDate() - 7);
      weekStart = date.toLocaleDateString('sv-SE');
      renderMonth();
      return;
    }
    calendarMonth -= 1;
    if (calendarMonth < 0) { calendarMonth = 11; calendarYear -= 1; }
    renderMonth();
  });
  document.querySelector('#calendar-next').addEventListener('click', () => {
    if (calendarView === 'week') {
      const date = new Date(`${weekStart}T12:00:00`);
      date.setDate(date.getDate() + 7);
      weekStart = date.toLocaleDateString('sv-SE');
      renderMonth();
      return;
    }
    calendarMonth += 1;
    if (calendarMonth > 11) { calendarMonth = 0; calendarYear += 1; }
    renderMonth();
  });
  document.querySelector('#calendar-grid').addEventListener('click', (event) => {
    const cell = event.target.closest('[data-calendar-date]');
    if (!cell) return;
    selectedCalendarDate = cell.dataset.calendarDate;
    document.querySelectorAll('#calendar-grid [data-calendar-date]').forEach((item) => {
      item.classList.remove('ring-2', 'ring-teal-700');
    });
    cell.classList.add('ring-2', 'ring-teal-700');
    renderSelectedDay();
  });
  renderMonth();
  renderSelectedDay();
  renderReservations(document.querySelector('#reservations-view'), visibleReservations, cancel, edit, currentUser, objects);
  document.querySelector('#reservation-count').textContent = `${reservations.length} Reservationen gespeichert`;
}

function setupReservation() {
  if (!requireLogin()) return;
  setupShell();
  const select = document.querySelector('#resource-page');
  select.replaceChildren();
  let ownedNames = null;
  if (currentUser.role === 'user' && currentUser.isOwner) {
    ownedNames = new Set(objects.filter((object) => object.ownerId === currentUser.id).map((object) => object.name));
  }
  for (const object of objects) {
    if (ownedNames && !ownedNames.has(object.name)) continue;
    const option = document.createElement('option');
    option.value = object.name;
    option.textContent = object.name;
    select.append(option);
  }

  const id = new URLSearchParams(window.location.search).get('id');
  const existing = reservations.find((reservation) => reservation.id === id);
  if (existing && !canManageReservation(existing)) go('overview.html');
  if (existing) {
    document.querySelector('#reservation-page-label').textContent = 'Bestehende Reservation';
    document.querySelector('#reservation-page-heading').textContent = 'Reservation bearbeiten';
    select.value = existing.resource;
    document.querySelector('#date-page').value = existing.date;
    document.querySelector('#start-page').value = existing.start;
    document.querySelector('#end-page').value = existing.end;
    document.querySelector('#repeat-fields').hidden = true;
  } else {
    document.querySelector('#date-page').value = new Date().toLocaleDateString('sv-SE');
  }

  document.querySelector('#reservation-form-page').addEventListener('submit', (event) => {
    event.preventDefault();
    const baseCandidate = {
      id: existing?.id ?? crypto.randomUUID(),
      resource: select.value,
      date: document.querySelector('#date-page').value,
      start: document.querySelector('#start-page').value,
      end: document.querySelector('#end-page').value,
      ownerId: existing?.ownerId ?? currentUser.id,
      name: existing?.name ?? currentUser.displayName,
    };
    const repeatType = existing ? 'none' : document.querySelector('#repeat-type')?.value ?? 'none';
    const repeatCount = existing ? 1 : Math.max(1, Math.min(52, Number(document.querySelector('#repeat-count')?.value ?? 1)));
    const seriesId = existing?.seriesId ?? (repeatType !== 'none' ? crypto.randomUUID() : null);
    const candidates = existing
      ? [{ ...baseCandidate, id: existing.id, date: baseCandidate.date, seriesId: existing.seriesId ?? null }]
      : createRecurringCandidates({ ...baseCandidate, seriesId }, repeatType, repeatCount);

    const candidate = candidates[0];
    const validation = validateReservation(candidate, objects.map((object) => object.name));
    if (!validation.valid) return showMessage(document.querySelector('#form-message-page'), validation.error, true);
    const combinedReservations = [...reservations];
    let conflict = null;
    for (const candidateItem of candidates) {
      const validationItem = validateReservation(candidateItem, objects.map((object) => object.name));
      if (!validationItem.valid) return showMessage(document.querySelector('#form-message-page'), validationItem.error, true);
      conflict = findConflict(candidateItem, combinedReservations.filter((item) => item.id !== existing?.id));
      if (conflict) break;
      combinedReservations.push(candidateItem);
    }
    if (conflict) return showMessage(document.querySelector('#form-message-page'), `Überschneidung mit ${conflict.start}–${conflict.end} auf ${conflict.resource}.`, true);

    if (existing) {
      reservations = reservations.map((item) => item.id === existing.id ? candidate : item);
      if (currentUser.role === 'admin' && candidate.ownerId !== currentUser.id) {
        addNotification(candidate.ownerId, `Deine Reservation wurde vom Admin angepasst: ${candidate.resource}, ${candidate.date}, ${candidate.start}–${candidate.end}.`);
      }
    } else {
      reservations.push(...candidates);
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('Reservation gespeichert', { body: `${candidates.length} Termin(e) für ${candidate.resource} wurden erstellt.` });
      }
    }
    saveReservations(reservations);
    if ('BroadcastChannel' in window) new BroadcastChannel('reservationsplan-reservations').postMessage({ changed: true });
    go('overview.html');
  });
}

function setupObjects() {
  if (!requireLogin()) return;
  setupShell();
  if (currentUser.role !== 'admin' && !currentUser.isOwner) go('overview.html');

  const container = document.querySelector('#objects-view');
  const users = loadUsers();
  function renderObjects() {
    container.replaceChildren();
    for (const object of objects) {
      if (currentUser.role !== 'admin' && object.ownerId !== currentUser.id) continue;
      const row = element('article', 'flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-4 last:border-0 dark:border-slate-800');
      row.append(element('h3', 'text-sm font-semibold', object.name));
      const owner = users.find((user) => user.id === object.ownerId);
      row.append(element('p', 'text-sm text-slate-600 dark:text-slate-300', owner ? `Eigentümer: ${owner.displayName}` : 'Noch kein Eigentümer'));
      const actions = element('div', 'flex gap-2');
      const edit = element('button', 'secondary-button min-h-9', 'Bearbeiten');
      edit.type = 'button';
      edit.addEventListener('click', () => go(`object.html?id=${encodeURIComponent(object.id)}`));
      const remove = element('button', 'secondary-button min-h-9 border-red-200 text-red-700', 'Löschen');
      remove.type = 'button';
      remove.addEventListener('click', () => {
        if (!window.confirm(`Objekt "${object.name}" löschen?`)) return;
        objects = objects.filter((item) => item.id !== object.id);
        reservations = reservations.filter((item) => item.resource !== object.name);
        saveObjects(objects);
        saveReservations(reservations);
        renderObjects();
      });
      actions.append(edit, remove);
      row.append(actions);
      container.append(row);
    }
  }

  renderObjects();
}

function setupObject() {
  if (!requireLogin()) return;
  setupShell();
  if (currentUser.role !== 'admin' && !currentUser.isOwner) go('overview.html');

  const id = new URLSearchParams(window.location.search).get('id');
  const existing = objects.find((object) => object.id === id);
  if (id && !existing) go('objects.html');
  if (existing && currentUser.role !== 'admin' && existing.ownerId !== currentUser.id) go('objects.html');

  const nameInput = document.querySelector('#object-name-page');
  const ownerSelect = document.querySelector('#object-owner-page');
  ownerSelect.replaceChildren();

  const noOwner = document.createElement('option');
  noOwner.value = '';
  noOwner.textContent = 'Kein Eigentümer';
  ownerSelect.append(noOwner);

  if (currentUser.role === 'admin') {
    for (const user of loadUsers().filter((item) => item.isOwner)) {
      const option = document.createElement('option');
      option.value = user.id;
      option.textContent = user.displayName;
      ownerSelect.append(option);
    }
  }

  if (existing) {
    document.querySelector('#object-page-label').textContent = 'Bestehendes Objekt';
    document.querySelector('#object-page-heading').textContent = 'Objekt bearbeiten';
    nameInput.value = existing.name;
    ownerSelect.value = existing.ownerId ?? '';
  }

  document.querySelector('#object-form-page').addEventListener('submit', (event) => {
    event.preventEvent?.();
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) return showMessage(document.querySelector('#object-form-message'), 'Bitte gib einen Objektname ein.', true);
    if (objects.some((object) => object.id !== (existing?.id ?? '') && object.name.toLowerCase() === name.toLowerCase())) {
      return showMessage(document.querySelector('#object-form-message'), 'Dieses Objekt existiert bereits.', true);
    }

    const ownerId = currentUser.role === 'admin' ? ownerSelect.value || null : currentUser.id;
    if (existing) {
      const oldName = existing.name;
      objects = objects.map((object) => object.id === existing.id ? { ...object, name, ownerId } : object);
      if (oldName !== name) {
        reservations = reservations.map((reservation) => reservation.resource === oldName ? { ...reservation, resource: name } : reservation);
        saveReservations(reservations);
      }
    } else {
      objects.push({ id: crypto.randomUUID(), name, ownerId });
    }
    saveObjects(objects);
    go('objects.html');
  });
}

function setupUsers() {
  if (!requireLogin()) return;
  setupShell();
  if (currentUser.role !== 'admin') go('overview.html');
  const container = document.querySelector('#users-owner-view');
  container.replaceChildren();
  container.append(element('h2', 'py-3 text-sm font-semibold', 'Benutzerrollen'));
  for (const user of loadUsers().filter((item) => item.role === 'user')) {
    const row = element('article', 'flex items-center justify-between gap-3 border-t border-slate-100 py-3 dark:border-slate-800');
    row.append(element('span', 'text-sm font-medium', user.displayName));
    const toggle = element('button', 'secondary-button min-h-9', user.isOwner ? 'Eigentümer entfernen' : 'Als Eigentümer setzen');
    toggle.type = 'button';
    toggle.addEventListener('click', () => {
      setUserOwner(user.id, !user.isOwner);
      setupUsers();
    });
    row.append(toggle);
    container.append(row);
  }
}

function setupAdmin() {
  if (!requireLogin()) return;
  setupShell();
  if (currentUser.role !== 'admin') go('overview.html');
  renderAdmin(document.querySelector('#admin-stats'), reservations, objects);
  document.querySelector('#reset-button').addEventListener('click', () => {
    if (!window.confirm('Alle Reservationen löschen?')) return;
    reservations = [];
    saveReservations(reservations);
    renderAdmin(document.querySelector('#admin-stats'), reservations, objects);
  });
}

if (page === 'login') setupLogin();
if (page === 'overview') setupOverview();
if (page === 'reservation') setupReservation();
if (page === 'objects') setupObjects();
if (page === 'object') setupObject();
if (page === 'users') setupUsers();
if (page === 'admin') setupAdmin();
