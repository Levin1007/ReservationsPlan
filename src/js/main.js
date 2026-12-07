import { findConflict, RESOURCES, validateReservation } from './conflict.js';
import {
  getCurrentUser,
  loadReservations,
  loginUser,
  logoutUser,
  registerUser,
  saveReservations,
} from './storage.js';
import { renderAdmin, renderOverview, renderReservations, showMessage } from './ui.js';

const reservationsView = document.querySelector('#reservations-view');
let reservations = loadReservations();
let activeView = 'overview';
let currentUser = getCurrentUser();

const today = new Date().toLocaleDateString('sv-SE');
const dateInput = document.querySelector('#date');
dateInput.value = today;
document.querySelector('#today-label').textContent = new Intl.DateTimeFormat('de-CH', { dateStyle: 'long' })
  .format(new Date(`${today}T12:00:00`));

for (const resource of RESOURCES) {
  const option = document.createElement('option');
  option.value = resource;
  option.textContent = resource;
  document.querySelector('#resource').append(option);
}

function refresh() {
  renderOverview(document.querySelector('#overview-list'), reservations, today);
  renderReservations(reservationsView, reservations, cancelReservation, currentUser);
  renderAdmin(document.querySelector('#admin-stats'), reservations);
  document.querySelector('#reservation-count').textContent = `${reservations.length} Reservationen gespeichert`;
  document.querySelector('#admin-tab').hidden = currentUser?.role !== 'admin';
  if (activeView === 'admin' && currentUser?.role !== 'admin') activeView = 'overview';
  document.querySelector('#overview-panel').hidden = activeView !== 'overview';
  document.querySelector('#admin-panel').hidden = activeView !== 'admin';
  document.querySelectorAll('[data-view]').forEach((button) => {
    const selected = button.dataset.view === activeView;
    button.setAttribute('aria-current', selected ? 'page' : 'false');
    button.classList.toggle('border-teal-700', selected);
    button.classList.toggle('text-teal-800', selected);
  });
}

function persist() {
  saveReservations(reservations);
  refresh();
}

function cancelReservation(id) {
  const reservation = reservations.find((item) => item.id === id);
  if (!reservation) return;
  if (currentUser?.role !== 'admin' && reservation.ownerId !== currentUser?.id) {
    showMessage(document.querySelector('#form-message'), 'Diese Reservation darfst du nicht stornieren.', true);
    return;
  }
  reservations = reservations.filter((item) => item.id !== id);
  persist();
  showMessage(document.querySelector('#form-message'), 'Reservation wurde storniert.');
}

document.querySelector('#reservation-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const candidate = {
    id: crypto.randomUUID(),
    resource: form.elements.resource.value,
    date: form.elements.date.value,
    start: form.elements.start.value,
    end: form.elements.end.value,
    ownerId: currentUser.id,
    name: currentUser.displayName,
  };
  const validation = validateReservation(candidate);
  if (!validation.valid) {
    showMessage(document.querySelector('#form-message'), validation.error, true);
    return;
  }

  const conflict = findConflict(candidate, reservations);
  if (conflict) {
    showMessage(
      document.querySelector('#form-message'),
      `Überschneidung mit ${conflict.start}–${conflict.end} auf ${conflict.resource}.`,
      true,
    );
    return;
  }

  reservations.push(candidate);
  persist();
  form.reset();
  dateInput.value = today;
  showMessage(document.querySelector('#form-message'), 'Reservation wurde gespeichert.');
});

document.querySelectorAll('[data-view]').forEach((button) => {
  button.addEventListener('click', () => {
    activeView = button.dataset.view;
    refresh();
  });
});


document.querySelector('#reset-button').addEventListener('click', () => {
  if (currentUser?.role !== 'admin') return;
  reservations = [];
  persist();
  showMessage(document.querySelector('#admin-message'), 'Alle Reservationen wurden gelöscht.');
});

function setAuthenticatedView() {
  const authenticated = Boolean(currentUser);
  document.querySelector('#login-view').hidden = authenticated;
  document.querySelector('#app-view').hidden = !authenticated;
  if (authenticated) {
    document.querySelector('#current-user-label').textContent = `${currentUser.displayName} · ${currentUser.role === 'admin' ? 'Admin' : 'Benutzer'}`;
    refresh();
  }
}

function setLoginTab(registerMode) {
  document.querySelector('#login-form').hidden = registerMode;
  document.querySelector('#register-form').hidden = !registerMode;
  document.querySelector('#login-tab').setAttribute('aria-pressed', String(!registerMode));
  document.querySelector('#register-tab').setAttribute('aria-pressed', String(registerMode));
  document.querySelector('#login-tab').classList.toggle('border-teal-700', !registerMode);
  document.querySelector('#register-tab').classList.toggle('border-teal-700', registerMode);
}

document.querySelector('#login-tab').addEventListener('click', () => setLoginTab(false));
document.querySelector('#register-tab').addEventListener('click', () => setLoginTab(true));

document.querySelector('#login-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    currentUser = loginUser(form.elements.username.value, form.elements.password.value);
    form.reset();
    setAuthenticatedView();
  } catch (error) {
    showMessage(document.querySelector('#login-message'), error.message, true);
  }
});

document.querySelector('#register-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    const user = registerUser(
      form.elements.username.value,
      form.elements.displayName.value,
      form.elements.password.value,
    );
    currentUser = loginUser(user.username, form.elements.password.value);
    form.reset();
    setAuthenticatedView();
  } catch (error) {
    showMessage(document.querySelector('#register-message'), error.message, true);
  }
});

document.querySelector('#logout-button').addEventListener('click', () => {
  logoutUser();
  currentUser = null;
  activeView = 'overview';
  setAuthenticatedView();
  document.querySelector('#login-view').hidden = false;
  document.querySelector('#app-view').hidden = true;
});

setAuthenticatedView();