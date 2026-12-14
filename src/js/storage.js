import { findConflict, validateReservation } from './conflict.js';

const STORAGE_KEY = 'reservationsplan.v1';
const USERS_KEY = 'reservationsplan.users.v1';
const SESSION_KEY = 'reservationsplan.session.v1';
const OBJECTS_KEY = 'reservationsplan.objects.v1';
const NOTIFICATIONS_KEY = 'reservationsplan.notifications.v1';
const PASSWORD_ITERATIONS = 210000;
const DEFAULT_OBJECTS = [
  {
    id: 'object-1', name: 'Sitzungszimmer A', ownerId: null, category: 'Raum',
    description: 'Helles Sitzungszimmer für Teamsitzungen, Gespräche und kurze Workshops.',
    location: 'Dorfstrasse 1 · Erdgeschoss', capacity: 12,
    amenities: 'Beamer, Whiteboard, HDMI-Anschluss, Videokonferenz', imageUrl: './assets/sitzungszimmer-a.svg',
  },
  {
    id: 'object-2', name: 'Sitzungszimmer B', ownerId: null, category: 'Raum',
    description: 'Kompakter Besprechungsraum für Gruppenarbeiten und vertrauliche Gespräche.',
    location: 'Dorfstrasse 1 · 1. Stock', capacity: 8,
    amenities: 'Whiteboard, Flipchart, Moderationsmaterial', imageUrl: './assets/sitzungszimmer-b.svg',
  },
  {
    id: 'object-3', name: 'Beamer', ownerId: null, category: 'Gerät',
    description: 'Mobiler Projektor für Präsentationen im Unterricht oder in Sitzungen.',
    location: 'Dorfstrasse 1 · Materialausgabe', capacity: 1,
    amenities: 'HDMI, Stromkabel, Fernbedienung, Transporttasche', imageUrl: './assets/beamer.svg',
  },
  {
    id: 'object-4', name: 'Laptop 1', ownerId: null, category: 'Gerät',
    description: 'Mobiler Laptop für Unterricht, Präsentationen und Gruppenarbeiten.',
    location: 'Dorfstrasse 1 · Materialausgabe', capacity: 1,
    amenities: 'Ladegerät, WLAN, HDMI-Anschluss', imageUrl: './assets/laptop-1.svg',
  },
  {
    id: 'object-5', name: 'Laptop 2', ownerId: null, category: 'Gerät',
    description: 'Zweiter mobiler Laptop für Unterricht, Präsentationen und Gruppenarbeiten.',
    location: 'Dorfstrasse 1 · Materialausgabe', capacity: 1,
    amenities: 'Ladegerät, WLAN, HDMI-Anschluss', imageUrl: './assets/laptop-2.svg',
  },
  {
    id: 'object-test-ipa', name: 'Test IPA', ownerId: null, category: 'Raum',
    description: 'IPA Testobjekt', location: 'Dorfstrasse 1', capacity: 4,
    amenities: 'IPA', imageUrl: './assets/test-ipa.webp',
  },
];
let serverStorageEnabled = false;
let serverWriteQueue = Promise.resolve();

function localCollections(storage = globalThis.localStorage) {
  const read = (key, field) => {
    try { return JSON.parse(storage.getItem(key) ?? 'null')?.[field] ?? []; } catch { return []; }
  };
  return {
    reservations: read(STORAGE_KEY, 'reservations'),
    objects: read(OBJECTS_KEY, 'objects'),
    users: read(USERS_KEY, 'users'),
    notifications: read(NOTIFICATIONS_KEY, 'notifications'),
  };
}

function persistServerState(storage = globalThis.localStorage) {
  if (!serverStorageEnabled) return;
  const snapshot = JSON.stringify(localCollections(storage));
  serverWriteQueue = serverWriteQueue.catch(() => {}).then(async () => {
    const response = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: snapshot });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  });
}

export async function flushServerStorage() {
  await serverWriteQueue;
}

export async function initializeServerStorage(storage = globalThis.localStorage) {
  try {
    const response = await fetch('/api/state');
    if (!response.ok) return false;
    const remote = await response.json();
    const hasServerData = Object.values(remote).some((items) => Array.isArray(items) && items.length > 0);
    if (hasServerData) {
      storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, reservations: remote.reservations ?? [] }));
      storage.setItem(OBJECTS_KEY, JSON.stringify({ version: 1, objects: remote.objects ?? [] }));
      storage.setItem(USERS_KEY, JSON.stringify({ version: 1, users: remote.users ?? [] }));
      storage.setItem(NOTIFICATIONS_KEY, JSON.stringify({ version: 1, notifications: remote.notifications ?? [] }));
    } else {
      const local = localCollections(storage);
      if (Object.values(local).some((items) => items.length)) {
        const saveResponse = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(local) });
        if (!saveResponse.ok) throw new Error(`HTTP ${saveResponse.status}`);
      }
    }
    serverStorageEnabled = true;
    return true;
  } catch (error) {
    console.warn('Server-Speicher nicht verfügbar; verwende Browserspeicher.', error);
    return false;
  }
}

function readImageDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Die Bilddatei konnte nicht gelesen werden.'));
    reader.readAsDataURL(blob);
  });
}

export async function processObjectImage(file) {
  const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  const maxInputSize = 8 * 1024 * 1024;
  const maxStoredSize = 700 * 1024;
  if (!file || !imageTypes.includes(file.type)) {
    throw new Error('Bitte wähle ein JPG-, PNG-, WebP- oder GIF-Bild aus.');
  }
  if (file.size > maxInputSize) throw new Error('Die Bilddatei darf höchstens 8 MB gross sein.');
  if (file.type === 'image/gif') {
    if (file.size > 500 * 1024) throw new Error('GIF-Bilder dürfen höchstens 500 KB gross sein.');
    return readImageDataUrl(file);
  }
  if (!globalThis.createImageBitmap) {
    if (file.size > maxStoredSize) throw new Error('Dieser Browser kann das Bild nicht verkleinern. Bitte verwende ein Bild unter 700 KB.');
    return readImageDataUrl(file);
  }

  let bitmap;
  try {
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw new Error('Die Bilddatei konnte nicht gelesen werden.');
    }
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Das Bild kann in diesem Browser nicht verarbeitet werden.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const compressedImage = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.78));
    if (!compressedImage) throw new Error('Das Bild konnte nicht verkleinert werden.');
    if (compressedImage.size > maxStoredSize) throw new Error('Das verkleinerte Bild ist für den lokalen Browserspeicher noch zu gross. Bitte wähle ein kleineres Bild.');
    return await readImageDataUrl(compressedImage);
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('Das Bild konnte nicht verarbeitet werden.');
  } finally {
    bitmap?.close();
  }
}

function legacyHashPassword(password) {
  let hash = 2166136261;
  for (let index = 0; index < password.length; index += 1) {
    hash ^= password.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fvn1-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function bytesToHex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(value) {
  if (!/^(?:[0-9a-f]{2})+$/i.test(value)) return null;
  return Uint8Array.from(value.match(/.{2}/g), (pair) => Number.parseInt(pair, 16));
}

async function derivePassword(password, salt, iterations) {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
    throw new Error('Für die Kennwortverschlüsselung wird ein Browser mit Web-Crypto-Unterstützung benötigt.');
  }
  const key = await globalThis.crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const result = await globalThis.crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, 256);
  return new Uint8Array(result);
}

export async function hashPassword(password) {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('Für die Kennwortverschlüsselung wird ein Browser mit Web-Crypto-Unterstützung benötigt.');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const hash = await derivePassword(password, salt, PASSWORD_ITERATIONS);
  return `pbkdf2$${PASSWORD_ITERATIONS}$${bytesToHex(salt)}$${bytesToHex(hash)}`;
}

async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string') return { valid: false, upgradedHash: null };
  if (storedHash.startsWith('fvn1-')) {
    const valid = legacyHashPassword(password) === storedHash;
    return { valid, upgradedHash: valid ? await hashPassword(password) : null };
  }
  const [, iterationText, saltText, hashText] = storedHash.split('$');
  const iterations = Number(iterationText);
  const salt = hexToBytes(saltText ?? '');
  const expected = hexToBytes(hashText ?? '');
  if (!storedHash.startsWith('pbkdf2$') || !Number.isSafeInteger(iterations) || iterations < 1 || !salt || !expected) {
    return { valid: false, upgradedHash: null };
  }
  const actual = await derivePassword(password, salt, iterations);
  let difference = actual.length ^ expected.length;
  for (let index = 0; index < Math.max(actual.length, expected.length); index += 1) {
    difference |= (actual[index] ?? 0) ^ (expected[index] ?? 0);
  }
  return { valid: difference === 0, upgradedHash: null };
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
    return validateImportData(parsed, store);
  } catch {
    saveReservations([], store);
    return [];
  }
}

export function saveReservations(reservations, storage = globalThis.localStorage) {
  requireStorage(storage).setItem(STORAGE_KEY, JSON.stringify({ version: 1, reservations }));
  persistServerState(storage);
  if ('BroadcastChannel' in globalThis) {
    const channel = new BroadcastChannel('reservationsplan-reservations');
    channel.postMessage({ changed: true });
    channel.close();
  }
}

export async function ensureAdminUser(storage = globalThis.localStorage) {
  const store = requireStorage(storage);
  const users = loadUsers(store);
  if (!users.some((user) => user.username === 'admin')) {
    users.push({
      id: 'admin',
      username: 'admin',
      displayName: 'Administrator',
      role: 'admin',
      passwordHash: await hashPassword('Admin123!'),
    });
    store.setItem(USERS_KEY, JSON.stringify({ version: 1, users }));
    persistServerState(store);
  } else {
    const admin = users.find((user) => user.username === 'admin');
    if (admin.passwordHash === legacyHashPassword('Admin123!')) {
      admin.passwordHash = await hashPassword('Admin123!');
      store.setItem(USERS_KEY, JSON.stringify({ version: 1, users }));
      persistServerState(store);
    }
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

export async function registerUser(username, displayName, password, isOwner = false, storage = globalThis.localStorage) {
  if (typeof isOwner !== 'boolean') {
    storage = isOwner;
    isOwner = false;
  }
  const cleanUsername = username.trim().toLowerCase();
  const cleanDisplayName = displayName.trim();
  if (!cleanUsername || !cleanDisplayName || password.length < 6) {
    throw new Error('Benutzername, Name und ein Passwort mit mindestens 6 Zeichen sind erforderlich.');
  }
  const users = await ensureAdminUser(storage);
  if (users.some((user) => user.username === cleanUsername)) {
    throw new Error('Dieser Benutzername ist bereits vergeben.');
  }
  const user = {
    id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `user-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    username: cleanUsername,
    displayName: cleanDisplayName,
    role: 'user',
    isOwner: Boolean(isOwner),
    passwordHash: await hashPassword(password),
  };
  users.push(user);
  requireStorage(storage).setItem(USERS_KEY, JSON.stringify({ version: 1, users }));
  persistServerState(storage);
  return user;
}

export async function loginUser(username, password, storage = globalThis.localStorage) {
  const users = await ensureAdminUser(storage);
  const user = users.find((item) => item.username === username.trim().toLowerCase());
  const verification = user ? await verifyPassword(password, user.passwordHash) : { valid: false, upgradedHash: null };
  if (!verification.valid) {
    throw new Error('Benutzername oder Passwort ist falsch.');
  }
  if (verification.upgradedHash) {
    user.passwordHash = verification.upgradedHash;
    saveUsers(users, storage);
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
  return loadUsers(store).find((user) => user.id === session.userId) ?? null;
}

export function saveUsers(users, storage = globalThis.localStorage) {
  requireStorage(storage).setItem(USERS_KEY, JSON.stringify({ version: 1, users }));
  persistServerState(storage);
}

export function setUserOwner(userId, isOwner, storage = globalThis.localStorage) {
  const users = loadUsers(storage).map((user) => user.id === userId ? { ...user, isOwner: Boolean(isOwner) } : user);
  saveUsers(users, storage);
  return users;
}

export function logoutUser(storage = globalThis.localStorage) {
  requireStorage(storage).removeItem(SESSION_KEY);
}

export function loadObjects(storage = globalThis.localStorage) {
  const store = requireStorage(storage);
  const raw = store.getItem(OBJECTS_KEY);
  if (!raw) {
    const objects = DEFAULT_OBJECTS.map((object) => ({ ...object }));
    store.setItem(OBJECTS_KEY, JSON.stringify({ version: 1, objects }));
    return objects;
  }
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.version !== 1 || !Array.isArray(parsed.objects)) return [];
    const objects = parsed.objects.map((object) => {
      const template = DEFAULT_OBJECTS.find((item) => item.id === object.id || item.name.toLocaleLowerCase('de-CH') === String(object.name ?? '').toLocaleLowerCase('de-CH'));
      if (!template) return object;
      const enriched = { ...template, ...object };
      for (const field of ['category', 'description', 'location', 'capacity', 'amenities', 'imageUrl']) {
        if (enriched[field] === undefined || enriched[field] === null || enriched[field] === '') enriched[field] = template[field];
      }
      return enriched;
    });
    const hasBuiltInObject = objects.some((object) => DEFAULT_OBJECTS.some((item) => item.id !== 'object-test-ipa' && item.id === object.id));
    if (hasBuiltInObject && !objects.some((object) => object.name.toLocaleLowerCase('de-CH') === 'test ipa')) {
      objects.push({ ...DEFAULT_OBJECTS.find((item) => item.id === 'object-test-ipa') });
    }
    if (JSON.stringify(objects) !== JSON.stringify(parsed.objects)) saveObjects(objects, store);
    return objects;
  } catch {
    return [];
  }
}

export function saveObjects(objects, storage = globalThis.localStorage) {
  requireStorage(storage).setItem(OBJECTS_KEY, JSON.stringify({ version: 1, objects }));
  persistServerState(storage);
}

export function loadNotifications(storage = globalThis.localStorage) {
  const store = requireStorage(storage);
  const raw = store.getItem(NOTIFICATIONS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return parsed?.version === 1 && Array.isArray(parsed.notifications) ? parsed.notifications : [];
  } catch {
    return [];
  }
}

export function addNotification(userId, message, storage = globalThis.localStorage) {
  const notifications = loadNotifications(storage);
  notifications.unshift({ id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `note-${Date.now()}`, userId, message, read: false, createdAt: new Date().toISOString() });
  requireStorage(storage).setItem(NOTIFICATIONS_KEY, JSON.stringify({ version: 1, notifications }));
  persistServerState(storage);
}

export function markNotificationsRead(userId, storage = globalThis.localStorage) {
  const notifications = loadNotifications(storage).map((notification) => notification.userId === userId ? { ...notification, read: true } : notification);
  requireStorage(storage).setItem(NOTIFICATIONS_KEY, JSON.stringify({ version: 1, notifications }));
  persistServerState(storage);
}

export function exportReservations(reservations, objects = null, users = null) {
  if (!objects || !users) return JSON.stringify({ version: 1, reservations }, null, 2);
  const publicUsers = users.map(({ passwordHash, ...user }) => ({ ...user, isOwner: Boolean(user.isOwner) }));
  return JSON.stringify({ version: 2, reservations, objects, users: publicUsers }, null, 2);
}

const CSV_COLUMNS = ['id', 'seriesId', 'resource', 'date', 'start', 'end', 'ownerId', 'name'];

export function exportReservationsCsv(reservations) {
  const rows = [CSV_COLUMNS, ...reservations.map((reservation) => CSV_COLUMNS.map((column) => reservation[column] ?? ''))];
  return `\uFEFF${rows.map((row) => row.map(escapeCsvValue).join(';')).join('\r\n')}`;
}

export function importReservationsCsv(csvText, storage = globalThis.localStorage) {
  const rows = parseCsv(csvText);
  const headers = rows.shift()?.map((header) => header.trim());
  if (!headers || CSV_COLUMNS.some((column) => !headers.includes(column)) || headers.length !== CSV_COLUMNS.length) {
    throw new Error(`CSV-Spalten müssen genau diese Felder enthalten: ${CSV_COLUMNS.join(', ')}.`);
  }

  const reservations = rows.filter((row) => row.some((value) => value !== '')).map((row, index) => {
    if (row.length !== headers.length) throw new Error(`CSV-Zeile ${index + 2} hat eine falsche Spaltenanzahl.`);
    const values = Object.fromEntries(headers.map((header, column) => [header, row[column]]));
    return {
      id: values.id,
      seriesId: values.seriesId || null,
      resource: values.resource,
      date: values.date,
      start: values.start,
      end: values.end,
      ownerId: values.ownerId || null,
      name: values.name,
    };
  });

  const validReservations = validateImportData({ version: 1, reservations }, storage);
  saveReservations(validReservations, storage);
  return validReservations;
}

function escapeCsvValue(value) {
  const text = String(value);
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function parseCsv(text) {
  const input = String(text).replace(/^\uFEFF/, '');
  const firstLine = input.split(/\r?\n/, 1)[0];
  const delimiter = firstLine.includes(';') ? ';' : ',';
  const rows = [];
  let row = [];
  let value = '';
  let quoted = false;
  let quoteClosed = false;

  for (let index = 0; index < input.length; index += 1) {
    const character = input[index];
    if (quoted) {
      if (character === '"' && input[index + 1] === '"') {
        value += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
        quoteClosed = true;
      } else {
        value += character;
      }
    } else if (quoteClosed && character === delimiter) {
      row.push(value);
      value = '';
      quoteClosed = false;
    } else if (quoteClosed && (character === '\n' || character === '\r')) {
      if (character === '\r' && input[index + 1] === '\n') index += 1;
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
      quoteClosed = false;
    } else if (quoteClosed) {
      throw new Error('CSV enthält unerwartete Zeichen nach einem Anführungszeichen.');
    } else if (character === '"') {
      if (value !== '') throw new Error('CSV enthält ein falsch gesetztes Anführungszeichen.');
      quoted = true;
    } else if (character === delimiter) {
      row.push(value);
      value = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && input[index + 1] === '\n') index += 1;
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
    } else {
      value += character;
    }
  }
  if (quoted) throw new Error('CSV enthält ein nicht geschlossenes Anführungszeichen.');
  if (value !== '' || row.length || quoteClosed) {
    row.push(value);
    rows.push(row);
  }
  return rows;
}

export function importReservations(jsonText, storage = globalThis.localStorage) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Die Datei enthält kein gültiges JSON.');
  }

  if (parsed?.version === 1) {
    const reservations = validateImportData(parsed, storage);
    saveReservations(reservations, storage);
    return reservations;
  }
  if (parsed?.version !== 2 || !Array.isArray(parsed.reservations) || !Array.isArray(parsed.objects) || !Array.isArray(parsed.users)) {
    throw new Error('Das Datenformat wird nicht unterstützt.');
  }

  const existingUsers = loadUsers(storage);
  const importedUsers = [];
  const userIds = new Map();
  const seenUsernames = new Set();
  const seenUserIds = new Set();
  for (const importedUser of parsed.users) {
    if (!importedUser || typeof importedUser.id !== 'string' || !importedUser.id.trim()
      || typeof importedUser.username !== 'string' || !importedUser.username.trim()
      || typeof importedUser.displayName !== 'string' || !importedUser.displayName.trim()
      || !['admin', 'user'].includes(importedUser.role) || typeof importedUser.isOwner !== 'boolean'
      || seenUserIds.has(importedUser.id) || seenUsernames.has(importedUser.username.toLowerCase())) {
      throw new Error('Der Import enthält ein ungültiges oder doppeltes Benutzerkonto.');
    }
    const existingUser = existingUsers.find((user) => user.id === importedUser.id || user.username === importedUser.username.toLowerCase());
    if (!existingUser?.passwordHash) {
      throw new Error(`Für das Konto «${importedUser.username}» gibt es lokal kein Kennwort. Erstelle das Konto zuerst oder entferne es aus der Importdatei.`);
    }
    userIds.set(importedUser.id, existingUser.id);
    importedUsers.push({ ...importedUser, id: existingUser.id, username: importedUser.username.toLowerCase(), passwordHash: existingUser.passwordHash });
    seenUserIds.add(importedUser.id);
    seenUsernames.add(importedUser.username.toLowerCase());
  }
  if (!importedUsers.some((user) => user.role === 'admin')) {
    throw new Error('Der Import muss mindestens ein Administratorkonto enthalten.');
  }

  const objectIds = new Set();
  const objectNames = new Set();
  const importedObjects = parsed.objects.map((object) => {
    if (!object || typeof object.id !== 'string' || !object.id.trim() || typeof object.name !== 'string' || !object.name.trim()
      || objectIds.has(object.id) || objectNames.has(object.name.trim().toLowerCase())) {
      throw new Error('Der Import enthält ein ungültiges oder doppeltes Objekt.');
    }
    if (object.ownerId && !userIds.has(object.ownerId)) throw new Error(`Für das Objekt «${object.name}» fehlt das zugeordnete Benutzerkonto.`);
    objectIds.add(object.id);
    objectNames.add(object.name.trim().toLowerCase());
    return { ...object, name: object.name.trim(), ownerId: object.ownerId ? userIds.get(object.ownerId) : null };
  });
  const importedReservations = parsed.reservations.map((reservation) => {
    if (reservation?.ownerId && !userIds.has(reservation.ownerId)) {
      throw new Error('Der Import enthält eine Reservation mit einem unbekannten Benutzerkonto.');
    }
    return { ...reservation, ownerId: reservation?.ownerId ? userIds.get(reservation.ownerId) : null };
  });
  const validReservations = validateImportData({ version: 1, reservations: importedReservations }, storage, importedObjects.map((object) => object.name));

  saveObjects(importedObjects, storage);
  saveUsers(importedUsers, storage);
  saveReservations(validReservations, storage);
  return validReservations;
}

function validateImportData(data, storage = globalThis.localStorage, allowedResources = loadObjects(storage).map((object) => object.name)) {
  if (!data || data.version !== 1 || !Array.isArray(data.reservations)) {
    throw new Error('Das Dateiformat wird nicht unterstützt.');
  }

  const ids = new Set();
  for (const reservation of data.reservations) {
    if (!reservation || typeof reservation !== 'object' || Array.isArray(reservation)) {
      throw new Error('Die Datei enthält eine ungültige Reservation.');
    }
    const result = validateReservation(reservation, allowedResources);
    if (!result.valid || typeof reservation.id !== 'string' || !reservation.id.trim() || ids.has(reservation.id)) {
      throw new Error('Die Datei enthält eine ungültige oder doppelte Reservation.');
    }
    if (reservation.ownerId !== undefined && reservation.ownerId !== null && (typeof reservation.ownerId !== 'string' || !reservation.ownerId.trim())) {
      throw new Error('Die Datei enthält eine ungültige Besitzer-ID.');
    }
    if (findConflict(reservation, data.reservations.filter((item) => item.id !== reservation.id))) {
      throw new Error('Die Datei enthält sich überschneidende Reservationen.');
    }
    ids.add(reservation.id);
  }
  return data.reservations;
}
