import { canManageReservation as userCanManageReservation, createRecurringCandidates, findConflict, selectReservationsForCancellation, validateReservation } from './conflict.js';
import {
  addNotification,
  ensureAdminUser,
  exportReservations,
  exportReservationsCsv,
  flushServerStorage,
  getCurrentUser,
  initializeServerStorage,
  importReservationsCsv,
  importReservations,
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
  processObjectImage,
} from './storage.js';
import { renderAdmin, renderCalendar, renderCalendarDay, renderReservations, renderResourceCards, renderWeek, showMessage } from './ui.js';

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
loadReservations();
loadObjects();
await initializeServerStorage();
await ensureAdminUser();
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

function shiftIsoDate(date, dayOffset) {
  const shifted = new Date(`${date}T12:00:00`);
  shifted.setDate(shifted.getDate() + dayOffset);
  return shifted.toLocaleDateString('sv-SE');
}

function requireLogin() {
  if (!currentUser) go('index.html');
  return Boolean(currentUser);
}

function setupShell() {
  if (!currentUser) return;
  const successMessage = sessionStorage.getItem('reservationsplan.success-message');
  if (successMessage) {
    sessionStorage.removeItem('reservationsplan.success-message');
    const message = element('p', 'mb-4 rounded border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300', successMessage);
    message.setAttribute('role', 'status');
    document.querySelector('main')?.prepend(message);
  }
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
    button.addEventListener('click', async () => {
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
    document.querySelector('#login-tab').classList.toggle('bg-white', !registerMode);
    document.querySelector('#login-tab').classList.toggle('shadow-sm', !registerMode);
    document.querySelector('#login-tab').classList.toggle('text-blue-800', !registerMode);
    document.querySelector('#login-tab').classList.toggle('dark:bg-slate-700', !registerMode);
    document.querySelector('#register-tab').classList.toggle('bg-white', registerMode);
    document.querySelector('#register-tab').classList.toggle('shadow-sm', registerMode);
    document.querySelector('#register-tab').classList.toggle('text-blue-800', registerMode);
    document.querySelector('#register-tab').classList.toggle('dark:bg-slate-700', registerMode);
    document.querySelector('#login-tab').classList.toggle('text-slate-600', registerMode);
    document.querySelector('#login-tab').classList.toggle('dark:text-slate-300', registerMode);
    document.querySelector('#login-tab').classList.toggle('dark:text-blue-200', !registerMode);
    document.querySelector('#register-tab').classList.toggle('text-slate-600', !registerMode);
    document.querySelector('#register-tab').classList.toggle('dark:text-slate-300', !registerMode);
    document.querySelector('#register-tab').classList.toggle('dark:text-blue-200', registerMode);
  }

  document.querySelector('#login-tab').addEventListener('click', () => setMode(false));
  document.querySelector('#register-tab').addEventListener('click', () => setMode(true));
  document.querySelector('#login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      currentUser = await loginUser(form.elements.username.value, form.elements.password.value);
      go('overview.html');
    } catch (error) {
      showMessage(document.querySelector('#login-message'), error.message, true);
    }
  });
  document.querySelector('#register-form').addEventListener('submit', async (event) => {
    event.preventEvent?.();
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const user = await registerUser(form.elements.username.value, form.elements.displayName.value, form.elements.password.value, false);
      await flushServerStorage();
      currentUser = await loginUser(user.username, form.elements.password.value);
      go('overview.html');
    } catch (error) {
      showMessage(document.querySelector('#register-message'), error.message, true);
    }
  });
}

function canManageReservation(reservation) {
  return userCanManageReservation(reservation, currentUser, objects);
}

function setupOverview() {
  if (!requireLogin()) return;
  setupShell();
  const today = new Date().toLocaleDateString('sv-SE');
  const searchForm = document.querySelector('#resource-search-form');
  const searchDate = document.querySelector('#search-date');
  searchDate.value = today;
  searchDate.min = today;
  const categorySelect = document.querySelector('#search-category');
  for (const category of [...new Set(objects.map((object) => object.category).filter(Boolean))].sort()) {
    categorySelect.append(new Option(category, category));
  }
  const renderSearchResults = () => {
    const criteria = {
      query: document.querySelector('#search-query').value,
      category: categorySelect.value,
      date: searchDate.value,
      start: document.querySelector('#search-start').value,
      end: document.querySelector('#search-end').value,
      guests: document.querySelector('#search-guests').value,
    };
    document.querySelector('#search-summary').className = 'mb-4 text-sm text-slate-600 dark:text-slate-300';
    const candidate = { resource: 'search', date: criteria.date, start: criteria.start, end: criteria.end };
    const invalidInterval = criteria.start && criteria.end && criteria.start === criteria.end;
    if (invalidInterval) {
      showMessage(document.querySelector('#search-summary'), 'Start- und Endzeit müssen unterschiedlich sein.', true);
      document.querySelector('#resource-results').replaceChildren(element('p', 'col-span-full rounded-lg bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200', 'Bitte wähle ein gültiges Zeitfenster.'));
      return;
    }
    renderResourceCards(document.querySelector('#resource-results'), objects, reservations, criteria, go);
    const dayLabel = criteria.date ? new Intl.DateTimeFormat('de-CH', { dateStyle: 'full' }).format(new Date(`${criteria.date}T12:00:00`)) : 'Datum auswählen';
    const count = objects.filter((object) => {
      const query = criteria.query.trim().toLocaleLowerCase('de-CH');
      const searchable = [object.name, object.category, object.location, object.description, object.amenities].join(' ').toLocaleLowerCase('de-CH');
      return (!query || searchable.includes(query)) && (!criteria.category || object.category === criteria.category) && (!criteria.guests || !Number(object.capacity) || Number(object.capacity) >= Number(criteria.guests));
    }).length;
    const availabilityCount = objects.filter((object) => {
      if (criteria.category && object.category !== criteria.category) return false;
      const query = criteria.query.trim().toLocaleLowerCase('de-CH');
      if (query && ![object.name, object.category, object.location, object.description, object.amenities].join(' ').toLocaleLowerCase('de-CH').includes(query)) return false;
      if (criteria.guests && Number(object.capacity) && Number(object.capacity) < Number(criteria.guests)) return false;
      return !criteria.date || !criteria.start || !criteria.end || !findConflict({ ...candidate, resource: object.name }, reservations);
    }).length;
    document.querySelector('#search-summary').textContent = `${count} Ressource(n) gefunden${criteria.date && criteria.start && criteria.end ? ` · ${availabilityCount} davon frei am ${dayLabel} von ${criteria.start} bis ${criteria.end}` : ' · Wähle Datum und Uhrzeit, um die Verfügbarkeit zu prüfen'}.`;
  };
  searchForm.addEventListener('submit', (event) => { event.preventDefault(); renderSearchResults(); });
  searchForm.addEventListener('input', renderSearchResults);
  categorySelect.addEventListener('change', renderSearchResults);
  renderSearchResults();

  const ownedNames = new Set(objects.filter((object) => object.ownerId === currentUser.id).map((object) => object.name));
  const visibleReservations = currentUser.role === 'admin'
    ? reservations
    : reservations.filter((reservation) => reservation.ownerId === currentUser.id || (currentUser.isOwner && ownedNames.has(reservation.resource)));
  document.querySelector('#my-reservations-heading').textContent = currentUser.role === 'admin' ? 'Alle Reservationen' : 'Deine Reservationen';

  const cancel = async (id, entireSeries = false) => {
    const reservation = reservations.find((item) => item.id === id);
    if (!reservation || !canManageReservation(reservation)) return;
    const targets = selectReservationsForCancellation(reservations, id, entireSeries);
    if (targets.some((item) => !canManageReservation(item))) {
      window.alert('Du hast nicht die Berechtigung, alle Reservationen dieser Serie zu stornieren.');
      return;
    }
    const message = entireSeries
      ? `Die ganze Serie mit ${targets.length} Terminen für «${reservation.resource}» stornieren?`
      : `Reservation für «${reservation.resource}» am ${reservation.date} von ${reservation.start} bis ${reservation.end} stornieren?`;
    if (!window.confirm(message)) return;
    const targetIds = new Set(targets.map((item) => item.id));
    reservations = reservations.filter((item) => !targetIds.has(item.id));
    saveReservations(reservations);
    await flushServerStorage();
    window.location.reload();
  };
  const edit = (reservation) => go(`reservation.html?id=${encodeURIComponent(reservation.id)}`);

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
  document.querySelector('#reservation-count').textContent = `${visibleReservations.length} ${currentUser.role === 'admin' ? 'Reservationen' : 'eigene Reservationen'}`;
}

function setupReservation() {
  if (!requireLogin()) return;
  setupShell();
  const bookingParams = new URLSearchParams(window.location.search);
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
  if ([...select.options].some((option) => option.value === bookingParams.get('resource'))) {
    select.value = bookingParams.get('resource');
  }

  const id = new URLSearchParams(window.location.search).get('id');
  const existing = reservations.find((reservation) => reservation.id === id);
  if (existing && !canManageReservation(existing)) go('overview.html');
  const form = document.querySelector('#reservation-form-page');
  const timeHint = element('p', '-mt-2 text-sm text-slate-500 dark:text-slate-400', 'Liegt die Endzeit vor der Startzeit, endet die Reservation am Folgetag.');
  form.querySelector('#end-page').closest('.grid').after(timeHint);
  const seriesScope = document.createElement('select');
  seriesScope.className = 'field-control';
  seriesScope.setAttribute('aria-label', 'Umfang der Serienbearbeitung');
  seriesScope.append(new Option('Nur diesen Termin', 'single'), new Option('Ganze Serie', 'series'));
  const scopeLabel = element('label', 'mb-1 block text-sm font-medium', 'Änderung anwenden auf');
  scopeLabel.append(seriesScope);
  const scopeField = element('div');
  scopeField.hidden = true;
  scopeField.append(scopeLabel);
  form.querySelector('#form-message-page').before(scopeField);
  if (existing) {
    document.querySelector('#reservation-page-label').textContent = 'Bestehende Reservation';
    document.querySelector('#reservation-page-heading').textContent = 'Reservation bearbeiten';
    select.value = existing.resource;
    document.querySelector('#date-page').value = existing.date;
    document.querySelector('#start-page').value = existing.start;
    document.querySelector('#end-page').value = existing.end;
    document.querySelector('#booking-purpose-page').value = existing.purpose ?? '';
    document.querySelector('#booking-guests-page').value = existing.guests ?? 1;
    document.querySelector('#booking-notes-page').value = existing.notes ?? '';
    document.querySelector('#repeat-fields').hidden = true;
    scopeField.hidden = !existing.seriesId;
  } else {
    document.querySelector('#date-page').value = bookingParams.get('date') || new Date().toLocaleDateString('sv-SE');
    document.querySelector('#start-page').value = bookingParams.get('start') || '';
    document.querySelector('#end-page').value = bookingParams.get('end') || '';
    document.querySelector('#booking-guests-page').value = bookingParams.get('guests') || '1';
  }

  const updateBookingSummary = () => {
    const selectedObject = objects.find((object) => object.name === select.value);
    document.querySelector('#booking-summary-resource').textContent = selectedObject?.name ?? 'Bitte auswählen';
    document.querySelector('#booking-summary-info').textContent = [selectedObject?.category, selectedObject?.location, selectedObject?.capacity ? `Kapazität: ${selectedObject.capacity}` : ''].filter(Boolean).join(' · ');
    const bookingDate = document.querySelector('#date-page').value;
    const startTime = document.querySelector('#start-page').value;
    const endTime = document.querySelector('#end-page').value;
    const timeLabel = bookingDate ? new Intl.DateTimeFormat('de-CH', { dateStyle: 'full' }).format(new Date(`${bookingDate}T12:00:00`)) : 'Datum auswählen';
    document.querySelector('#booking-summary-time').textContent = startTime && endTime ? `${timeLabel} · ${startTime}–${endTime}${endTime <= startTime ? ' (Folgetag)' : ''}` : timeLabel;
    const guestCount = Math.max(1, Number(document.querySelector('#booking-guests-page').value) || 1);
    document.querySelector('#booking-summary-guests').textContent = `${guestCount} ${guestCount === 1 ? 'Person / Stück' : 'Personen / Stück'}`;
  };
  form.addEventListener('input', updateBookingSummary);
  form.addEventListener('change', updateBookingSummary);
  updateBookingSummary();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const baseCandidate = {
      id: existing?.id ?? crypto.randomUUID(),
      resource: select.value,
      date: document.querySelector('#date-page').value,
      start: document.querySelector('#start-page').value,
      end: document.querySelector('#end-page').value,
      ownerId: existing?.ownerId ?? currentUser.id,
      name: existing?.name ?? currentUser.displayName,
      purpose: document.querySelector('#booking-purpose-page').value.trim(),
      guests: Math.max(1, Number(document.querySelector('#booking-guests-page').value) || 1),
      notes: document.querySelector('#booking-notes-page').value.trim(),
    };
    const repeatType = existing ? 'none' : document.querySelector('#repeat-type')?.value ?? 'none';
    const repeatCount = existing ? 1 : Math.max(1, Math.min(52, Number(document.querySelector('#repeat-count')?.value ?? 1)));
    const seriesId = existing?.seriesId ?? (repeatType !== 'none' ? crypto.randomUUID() : null);
    let candidates;
    if (existing) {
      const editWholeSeries = Boolean(existing.seriesId && seriesScope.value === 'series');
      const members = editWholeSeries ? reservations.filter((item) => item.seriesId === existing.seriesId) : [existing];
      const dateOffset = Math.round((Date.parse(`${baseCandidate.date}T00:00:00Z`) - Date.parse(`${existing.date}T00:00:00Z`)) / 86400000);
      candidates = members.map((member) => ({
        ...member,
        resource: baseCandidate.resource,
        date: editWholeSeries ? shiftIsoDate(member.date, dateOffset) : baseCandidate.date,
        start: baseCandidate.start,
        end: baseCandidate.end,
        ownerId: baseCandidate.ownerId,
        name: baseCandidate.name,
      }));
    } else {
      candidates = createRecurringCandidates({ ...baseCandidate, seriesId }, repeatType, repeatCount);
    }

    const combinedReservations = [...reservations];
    const candidateIds = new Set(candidates.map((item) => item.id));
    let conflict = null;
    for (const candidateItem of candidates) {
      const validationItem = validateReservation(candidateItem, objects.map((object) => object.name));
      if (!validationItem.valid) return showMessage(document.querySelector('#form-message-page'), validationItem.error, true);
      conflict = findConflict(candidateItem, combinedReservations.filter((item) => !candidateIds.has(item.id)));
      if (conflict) break;
    }
    if (conflict) return showMessage(document.querySelector('#form-message-page'), `Überschneidung am ${conflict.date} von ${conflict.start} bis ${conflict.end} auf ${conflict.resource}.`, true);

    if (existing) {
      const updates = new Map(candidates.map((item) => [item.id, item]));
      reservations = reservations.map((item) => updates.get(item.id) ?? item);
      for (const candidate of candidates) {
        if (currentUser.role === 'admin' && candidate.ownerId && candidate.ownerId !== currentUser.id) {
          addNotification(candidate.ownerId, `Deine Reservation wurde vom Admin angepasst: ${candidate.resource}, ${candidate.date}, ${candidate.start}–${candidate.end}.`);
        }
      }
    } else {
      reservations.push(...candidates);
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('Reservation gespeichert', { body: `${candidates.length} Termin(e) für ${baseCandidate.resource} wurden erstellt.` });
      }
    }
    saveReservations(reservations);
    await flushServerStorage();
    sessionStorage.setItem('reservationsplan.success-message', existing ? 'Reservation erfolgreich aktualisiert.' : `${candidates.length} Reservation(en) erfolgreich gespeichert.`);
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
    const visibleObjects = objects.filter((object) => currentUser.role === 'admin' || object.ownerId === currentUser.id);
    if (!visibleObjects.length) {
      const empty = element('div', 'col-span-full rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900');
      empty.append(element('h2', 'text-lg font-semibold', 'Noch keine Ressourcen angelegt'), element('p', 'mt-2 text-sm text-slate-600 dark:text-slate-300', 'Lege eine Ressource mit Standort, Kapazität und Ausstattung an.'));
      container.append(empty);
      return;
    }
    for (const object of visibleObjects) {
      if (currentUser.role !== 'admin' && object.ownerId !== currentUser.id) continue;
      const row = element('article', 'flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900');
      if (object.imageUrl) {
        const image = element('img', 'h-44 w-full rounded-lg bg-slate-100 object-cover dark:bg-slate-800');
        image.src = object.imageUrl;
        image.alt = `Bild: ${object.name}`;
        image.loading = 'lazy';
        image.onerror = () => image.remove();
        row.append(image);
      }
      const summary = element('div', 'min-w-0');
      summary.append(element('h3', 'text-sm font-semibold', object.name));
      const metadata = [object.category, object.location, object.capacity ? `Kapazität: ${object.capacity}` : ''].filter(Boolean).join(' · ');
      if (metadata) summary.append(element('p', 'mt-1 text-sm text-slate-600 dark:text-slate-300', metadata));
      if (object.description) summary.append(element('p', 'mt-1 text-sm text-slate-600 dark:text-slate-300', object.description));
      if (object.amenities) summary.append(element('p', 'mt-1 text-xs text-slate-500 dark:text-slate-400', `Ausstattung: ${object.amenities}`));
      row.append(summary);
      const owner = users.find((user) => user.id === object.ownerId);
      row.append(element('p', 'text-sm text-slate-600 dark:text-slate-300', owner ? `Eigentümer: ${owner.displayName}` : 'Noch kein Eigentümer'));
      const actions = element('div', 'flex gap-2');
      const edit = element('button', 'secondary-button min-h-9', 'Bearbeiten');
      edit.type = 'button';
      edit.addEventListener('click', () => go(`object.html?id=${encodeURIComponent(object.id)}`));
      const remove = element('button', 'secondary-button min-h-9 border-red-200 text-red-700', 'Löschen');
      remove.type = 'button';
      remove.addEventListener('click', async () => {
        const linkedCount = reservations.filter((item) => item.resource === object.name).length;
        if (!window.confirm(`Objekt «${object.name}» und ${linkedCount} zugehörige Reservation(en) endgültig löschen?`)) return;
        objects = objects.filter((item) => item.id !== object.id);
        reservations = reservations.filter((item) => item.resource !== object.name);
        saveObjects(objects);
        saveReservations(reservations);
        await flushServerStorage();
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

  if (currentUser.role === 'admin') {
    const ownerOptions = loadUsers().filter((item) => item.isOwner || item.id === currentUser.id || item.id === existing?.ownerId);
    const noOwner = document.createElement('option');
    noOwner.value = '';
    noOwner.textContent = 'Kein Eigentümer';
    ownerSelect.append(noOwner);
    for (const user of ownerOptions) {
      const option = document.createElement('option');
      option.value = user.id;
      option.textContent = user.id === currentUser.id ? `${user.displayName} (du)` : user.displayName;
      ownerSelect.append(option);
    }
  } else {
    const selfOption = new Option(`${currentUser.displayName} (du)`, currentUser.id);
    ownerSelect.append(selfOption);
    ownerSelect.disabled = true;
    ownerSelect.value = currentUser.id;
  }

  if (existing) {
    document.querySelector('#object-page-label').textContent = 'Bestehendes Objekt';
    document.querySelector('#object-page-heading').textContent = 'Objekt bearbeiten';
    nameInput.value = existing.name;
    document.querySelector('#object-description-page').value = existing.description ?? '';
    document.querySelector('#object-category-page').value = existing.category ?? 'Raum';
    document.querySelector('#object-location-page').value = existing.location ?? '';
    document.querySelector('#object-capacity-page').value = existing.capacity ?? '';
    document.querySelector('#object-image-page').value = existing.imageUrl ?? '';
    document.querySelector('#object-amenities-page').value = existing.amenities ?? '';
    ownerSelect.value = existing.ownerId ?? '';
  } else if (currentUser.role === 'admin') {
    ownerSelect.value = currentUser.id;
  }

  const imagePreview = document.querySelector('#object-image-preview');
  const imageFileInput = document.querySelector('#object-image-file-page');
  const imageUrlInput = document.querySelector('#object-image-page');
  let previewObjectUrl = null;
  const showImagePreview = (source) => {
    imagePreview.hidden = !source;
    imagePreview.classList.toggle('hidden', !source);
    if (source) imagePreview.src = source;
    else imagePreview.removeAttribute('src');
  };
  imagePreview.onerror = () => { imagePreview.hidden = true; imagePreview.classList.add('hidden'); };
  imageFileInput.addEventListener('change', () => {
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = imageFileInput.files[0] ? URL.createObjectURL(imageFileInput.files[0]) : null;
    showImagePreview(previewObjectUrl || imageUrlInput.value.trim());
  });
  imageUrlInput.addEventListener('input', () => {
    if (!imageFileInput.files[0]) showImagePreview(imageUrlInput.value.trim());
  });
  showImagePreview(existing?.imageUrl ?? imageUrlInput.value.trim());

  document.querySelector('#object-form-page').addEventListener('submit', async (event) => {
    event.preventEvent?.();
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) return showMessage(document.querySelector('#object-form-message'), 'Bitte gib einen Objektname ein.', true);
    if (objects.some((object) => object.id !== (existing?.id ?? '') && object.name.toLowerCase() === name.toLowerCase())) {
      return showMessage(document.querySelector('#object-form-message'), 'Dieses Objekt existiert bereits.', true);
    }

    const ownerId = currentUser.role === 'admin' ? ownerSelect.value || null : currentUser.id;
    let imageUrl = document.querySelector('#object-image-page').value.trim();
    const imageFile = document.querySelector('#object-image-file-page').files[0];
    if (imageFile) {
      try {
        imageUrl = await processObjectImage(imageFile);
      } catch (error) {
        return showMessage(document.querySelector('#object-form-message'), error.message, true);
      }
    }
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
    const details = {
      description: document.querySelector('#object-description-page').value.trim(),
      category: document.querySelector('#object-category-page').value,
      location: document.querySelector('#object-location-page').value.trim(),
      capacity: Number(document.querySelector('#object-capacity-page').value) || null,
      imageUrl,
      amenities: document.querySelector('#object-amenities-page').value.trim(),
    };
    objects = objects.map((object) => object.name === name ? { ...object, ...details } : object);
    try {
      saveObjects(objects);
    } catch {
      return showMessage(document.querySelector('#object-form-message'), 'Der lokale Browserspeicher ist voll. Bitte verwende ein kleineres Bild oder entferne ein bestehendes Bild.', true);
    }
    await flushServerStorage();
    sessionStorage.setItem('reservationsplan.success-message', existing ? 'Objekt erfolgreich aktualisiert.' : 'Objekt erfolgreich erstellt.');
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
    toggle.addEventListener('click', async () => {
      setUserOwner(user.id, !user.isOwner);
      await flushServerStorage();
      setupUsers();
    });
    row.append(toggle);
    container.append(row);
  }
}

function setupAdmin() {
  if (!requireLogin()) return;
  setupShell();
  if (currentUser.role !== 'admin') {
    go('overview.html');
    return;
  }
  renderAdmin(document.querySelector('#admin-stats'), reservations, objects);
  const csvSection = document.querySelector('#reservation-csv-section');
  csvSection.hidden = false;
  const jsonSection = document.querySelector('#reservation-json-section');
  jsonSection.hidden = false;
  const jsonMessage = document.querySelector('#data-json-message');
  document.querySelector('#data-json-export').addEventListener('click', () => {
    const backup = exportReservations(reservations, objects, loadUsers());
    const blob = new Blob([backup], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reservationsplan-daten-${new Date().toLocaleDateString('sv-SE')}.json`;
    document.body.append(link);
    link.click();
    window.setTimeout(() => { link.remove(); URL.revokeObjectURL(url); }, 1000);
    showMessage(jsonMessage, `${reservations.length} Reservation(en), ${objects.length} Objekt(e) und ${loadUsers().length} Benutzerkonto/-konten exportiert. Passwörter wurden ausgelassen.`);
  });
  document.querySelector('#data-json-import').addEventListener('click', async () => {
    const file = document.querySelector('#data-json-file').files[0];
    if (!file) return showMessage(jsonMessage, 'Bitte zuerst eine JSON-Sicherungsdatei auswählen.', true);
    if (!window.confirm('Der Import ersetzt die gespeicherten Reservationen, Objekte und Benutzerangaben. Fortfahren?')) return;
    try {
      reservations = importReservations(await file.text());
      await flushServerStorage();
      objects = loadObjects();
      currentUser = getCurrentUser();
      renderAdmin(document.querySelector('#admin-stats'), reservations, objects);
      showMessage(jsonMessage, `${reservations.length} Reservation(en), ${objects.length} Objekt(e) und ${loadUsers().length} Benutzerkonto/-konten importiert. Lokal gespeicherte Kennwörter bestehender Konten blieben erhalten.`);
    } catch (error) {
      showMessage(jsonMessage, error.message, true);
    }
  });
  const csvMessage = document.querySelector('#reservation-csv-message');
  document.querySelector('#reservation-csv-export').addEventListener('click', () => {
    const blob = new Blob([exportReservationsCsv(reservations)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reservationen-${new Date().toLocaleDateString('sv-SE')}.csv`;
    document.body.append(link);
    link.click();
    window.setTimeout(() => {
      link.remove();
      URL.revokeObjectURL(url);
    }, 1000);
    showMessage(csvMessage, `${reservations.length} Reservation(en) exportiert.`);
  });
  document.querySelector('#reservation-csv-import').addEventListener('click', async () => {
    const fileInput = document.querySelector('#reservation-csv-file');
    const file = fileInput.files[0];
    if (!file) return showMessage(csvMessage, 'Bitte zuerst eine CSV-Datei auswählen.', true);
    if (!window.confirm('Der CSV-Import ersetzt alle bestehenden Reservationen. Fortfahren?')) return;
    try {
      reservations = importReservationsCsv(await file.text());
      await flushServerStorage();
      renderAdmin(document.querySelector('#admin-stats'), reservations, objects);
      showMessage(csvMessage, `${reservations.length} Reservation(en) geprüft und importiert.`);
    } catch (error) {
      showMessage(csvMessage, error.message, true);
    }
  });
  document.querySelector('#reset-button').addEventListener('click', async () => {
    if (!window.confirm('Alle Reservationen löschen?')) return;
    reservations = [];
    saveReservations(reservations);
    await flushServerStorage();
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
