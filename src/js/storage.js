import { findConflict, validateReservation } from './conflict.js';

const STORAGE_KEY = 'reservationsplan.v1';
const USERS_KEY = 'reservationsplan.users.v1';
const SESSION_KEY = 'reservationsplan.session.v1';

export function hashPassword(password) {
  let hash = 2166136261;
  for (let index = 0; index < password.length; index += 1) {
    hash ^= password.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fvn1-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function requireStorage(storage) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    throw new Error('localStorage ist in dieser Umgebung nicht verfügbar.');
  }
  return storage;
}

export function loadReservations(storage = globalThis.localStorage) {
  const store = requireStorage(storage);
  const raw = store.getItem(STORAGE_KEY);
  if (raw === null) {
    saveReservations([], store);
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return validateImportData(parsed);
  } catch {
    saveReservations([], store);
    return [];
  }
}

export function saveReservations(reservations, storage = globalThis.localStorage) {
  requireStorage(storage).setItem(STORAGE_KEY, JSON.stringify({ version: 1, reservations }));
}

export function ensureAdminUser(storage = globalThis.localStorage) {
  const store = requireStorage(storage);
  const users = loadUsers(store);
  if (!users.some((user) => user.username === 'admin')) {
    users.push({
      id: 'admin',
      username: 'admin',
      displayName: 'Administrator',
      role: 'admin',
      passwordHash: hashPassword('Admin123!'),
    });
    store.setItem(USERS_KEY, JSON.stringify({ version: 1, users }));
  }
  return users;
}

export function loadUsers(storage = globalThis.localStorage) {
  const store = requireStorage(storage);
  const raw = store.getItem(USERS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return parsed?.version === 1 && Array.isArray(parsed.users) ? parsed.users : [];
  } catch {
    return [];
  }
}

export function registerUser(username, displayName, password, storage = globalThis.localStorage) {
  const cleanUsername = username.trim().toLowerCase();
  const cleanDisplayName = displayName.trim();
  if (!cleanUsername || !cleanDisplayName || password.length < 6) {
    throw new Error('Benutzername, Name und ein Passwort mit mindestens 6 Zeichen sind erforderlich.');
  }
  const users = ensureAdminUser(storage);
  if (users.some((user) => user.username === cleanUsername)) {
    throw new Error('Dieser Benutzername ist bereits vergeben.');
  }
  const user = {
    id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `user-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    username: cleanUsername,
    displayName: cleanDisplayName,
    role: 'user',
    passwordHash: hashPassword(password),
  };
  users.push(user);
  requireStorage(storage).setItem(USERS_KEY, JSON.stringify({ version: 1, users }));
  return user;
}

export function loginUser(username, password, storage = globalThis.localStorage) {
  const users = ensureAdminUser(storage);
  const user = users.find((item) => item.username === username.trim().toLowerCase());
  if (!user || user.passwordHash !== hashPassword(password)) {
    throw new Error('Benutzername oder Passwort ist falsch.');
  }
  requireStorage(storage).setItem(SESSION_KEY, JSON.stringify({ userId: user.id }));
  return user;
}

export function getCurrentUser(storage = globalThis.localStorage) {
  const store = requireStorage(storage);
  let session;
  try {
    session = JSON.parse(store.getItem(SESSION_KEY));
  } catch {
    return null;
  }
  if (!session?.userId) return null;
  return ensureAdminUser(store).find((user) => user.id === session.userId) ?? null;
}

export function logoutUser(storage = globalThis.localStorage) {
  requireStorage(storage).removeItem(SESSION_KEY);
}

export function exportReservations(reservations) {
  return JSON.stringify({ version: 1, reservations }, null, 2);
}

export function importReservations(jsonText, storage = globalThis.localStorage) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Die Datei enthält kein gültiges JSON.');
  }

  const reservations = validateImportData(parsed);
  saveReservations(reservations, storage);
  return reservations;
}

function validateImportData(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.reservations)) {
    throw new Error('Das Dateiformat wird nicht unterstützt.');
  }

  const ids = new Set();
  for (const reservation of data.reservations) {
    if (!reservation || typeof reservation !== 'object' || Array.isArray(reservation)) {
      throw new Error('Die Datei enthält eine ungültige Reservation.');
    }
    const result = validateReservation(reservation);
    if (!result.valid || typeof reservation.id !== 'string' || !reservation.id.trim() || ids.has(reservation.id)) {
      throw new Error('Die Datei enthält eine ungültige oder doppelte Reservation.');
    }
    if (reservation.ownerId !== undefined && (typeof reservation.ownerId !== 'string' || !reservation.ownerId.trim())) {
      throw new Error('Die Datei enthält eine ungültige Besitzer-ID.');
    }
    if (findConflict(reservation, data.reservations.filter((item) => item.id !== reservation.id))) {
      throw new Error('Die Datei enthält sich überschneidende Reservationen.');
    }
    ids.add(reservation.id);
  }
  return data.reservations;
}