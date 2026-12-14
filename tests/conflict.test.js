import test from 'node:test';
import assert from 'node:assert/strict';
import { canManageReservation, createRecurringCandidates, findConflict, getReservationSegment, selectReservationsForCancellation, validateReservation } from '../src/js/conflict.js';
import {
  exportReservationsCsv,
  exportReservations,
  hashPassword,
  importReservationsCsv,
  importReservations,
  loadReservations,
  loadObjects,
  loadUsers,
  loginUser,
  registerUser,
  ensureAdminUser,
  saveObjects,
  saveReservations,
} from '../src/js/storage.js';

const existing = {
  id: 'existing',
  resource: 'Beamer',
  date: '2026-12-01',
  start: '10:00',
  end: '12:00',
  name: 'Fiktive Person',
};

test('T01: eine zeitliche Überschneidung derselben Ressource wird erkannt', () => {
  const candidate = { ...existing, id: 'new', start: '11:00', end: '13:00' };
  assert.equal(findConflict(candidate, [existing]), existing);
});

test('angrenzende Zeitfenster sind erlaubt', () => {
  const candidate = { ...existing, id: 'new', start: '12:00', end: '13:00' };
  assert.equal(findConflict(candidate, [existing]), null);
});

test('Reservationen über Mitternacht werden auf beide Kalendertage verteilt', () => {
  const overnight = { ...existing, start: '23:00', end: '01:30' };
  assert.equal(validateReservation(overnight).valid, true);
  assert.deepEqual(getReservationSegment(overnight, '2026-12-01'), {
    start: '23:00', end: '24:00', continuesFromPrevious: false, continuesToNext: true, durationMinutes: 60,
  });
  assert.deepEqual(getReservationSegment(overnight, '2026-12-02'), {
    start: '00:00', end: '01:30', continuesFromPrevious: true, continuesToNext: false, durationMinutes: 90,
  });
  assert.equal(findConflict({ ...existing, date: '2026-12-02', start: '01:00', end: '02:00' }, [overnight]), overnight);
});

test('wiederkehrende Reservationen erzeugen woechentliche und monatliche Daten', () => {
  const base = { id: 'base', resource: 'Beamer', date: '2026-12-07', start: '10:00', end: '11:00', name: 'Fiktive Person', seriesId: 'serie-1' };
  const weekly = createRecurringCandidates(base, 'weekly', 3);
  assert.deepEqual(weekly.map((item) => item.date), ['2026-12-07', '2026-12-14', '2026-12-21']);
  const monthly = createRecurringCandidates({ ...base, date: '2026-01-31' }, 'monthly', 3);
  assert.deepEqual(monthly.map((item) => item.date), ['2026-01-31', '2026-02-28', '2026-03-31']);
});

test('andere Ressource oder anderes Datum verursacht keinen Konflikt', () => {
  assert.equal(findConflict({ ...existing, resource: 'Laptop 1' }, [existing]), null);
  assert.equal(findConflict({ ...existing, date: '2026-12-02' }, [existing]), null);
});

test('leere Felder und identische Start- und Endzeiten werden abgelehnt', () => {
  assert.equal(validateReservation({ ...existing, name: ' ' }).valid, false);
  assert.equal(validateReservation({ ...existing, start: '10:00', end: '10:00' }).valid, false);
  assert.equal(validateReservation({ ...existing, date: '2026-02-31' }).valid, false);
});

test('eine vollständige Reservation wird akzeptiert', () => {
  assert.deepEqual(validateReservation(existing), { valid: true, error: '' });
});

test('T06: Reservationen bleiben beim Speichern und erneuten Laden erhalten', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  saveReservations([existing], storage);
  assert.deepEqual(loadReservations(storage), [existing]);
});

test('T07: JSON-Import prüft das Format und übernimmt gültige Daten', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const imported = importReservations(exportReservations([existing]), storage);
  assert.deepEqual(imported, [existing]);
  assert.throws(() => importReservations('{"version":2,"reservations":[]}', storage), /format/i);
  assert.deepEqual(loadReservations(storage), [existing]);
});

test('CSV exportiert alle Felder und importiert korrekt maskierte Werte', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const reservation = { ...existing, id: 'csv-1', seriesId: 'series-1', ownerId: 'user-1', name: 'Nina; "N."' };
  const csv = exportReservationsCsv([reservation]);
  assert.match(csv, /id;seriesId;resource;date;start;end;ownerId;name/);
  assert.deepEqual(importReservationsCsv(csv, storage), [reservation]);
});

test('ungültiger CSV-Import lässt vorhandene Reservationen unverändert', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  saveReservations([existing], storage);
  const overlapping = { ...existing, id: 'csv-overlap', start: '11:00', end: '13:00' };
  assert.throws(() => importReservationsCsv(exportReservationsCsv([existing, overlapping]), storage), /überschneidende Reservationen/);
  assert.throws(() => importReservationsCsv('id;seriesId;resource;date;start;end;ownerId;name\n"broken"x;;;;;;;', storage), /unerwartete Zeichen/);
  assert.deepEqual(loadReservations(storage), [existing]);
});

test('alte Demoobjekte erhalten fehlende Beschreibungen und das Beispielobjekt', () => {
  const values = new Map();
  values.set('reservationsplan.objects.v1', JSON.stringify({ version: 1, objects: [
    { id: 'object-1', name: 'Sitzungszimmer A', ownerId: null },
    { id: 'object-2', name: 'Sitzungszimmer B', ownerId: null },
    { id: 'object-3', name: 'Beamer', ownerId: null },
    { id: 'object-4', name: 'Laptop 1', ownerId: null },
    { id: 'object-5', name: 'Laptop 2', ownerId: null },
  ] }));
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(loadReservations(storage), []);
  const objects = loadObjects(storage);
  assert.equal(objects.length, 6);
  assert.equal(objects.every((object) => object.category && object.description && object.location && object.capacity && object.amenities && object.imageUrl), true);
  assert.deepEqual(
    [objects[5].name, objects[5].description, objects[5].location, objects[5].capacity, objects[5].amenities],
    ['Test IPA', 'IPA Testobjekt', 'Dorfstrasse 1', 4, 'IPA'],
  );
});

test('neue Konten sind Benutzer und der lokale Admin kann sich anmelden', async () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const user = await registerUser('neuer', 'Neuer Benutzer', 'geheim1', storage);
  assert.equal(user.role, 'user');
  assert.equal((await loginUser('admin', 'Admin123!', storage)).role, 'admin');
  assert.equal((await loginUser('NEUER', 'geheim1', storage)).role, 'user');
});

test('Eigentümer-Konto und Objekte werden lokal gespeichert', async () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const owner = await registerUser('besitzer', 'Fiktiver Besitzer', 'geheim1', true, storage);
  assert.equal(owner.isOwner, true);
  const objects = loadObjects(storage);
  saveObjects([...objects, { id: 'object-neu', name: 'Projektor 2', ownerId: owner.id }], storage);
  assert.equal(loadObjects(storage).some((object) => object.name === 'Projektor 2'), true);
});

test('JSON-Import lehnt sich überschneidende Reservationen ab', () => {
  const overlapping = { ...existing, id: 'overlapping', start: '11:00', end: '13:00' };
  assert.throws(() => importReservations(exportReservations([existing, overlapping]), {
    getItem: () => null,
    setItem: () => {},
  }), /überschneidende Reservationen/);
});

test('Rollenprüfung erlaubt eigene Reservationen, Objekteigentümern und Admins den Zugriff', () => {
  const reservation = { ...existing, ownerId: 'benutzer-1' };
  const user = { id: 'benutzer-1', role: 'user', isOwner: false };
  const otherUser = { id: 'benutzer-2', role: 'user', isOwner: false };
  const objectOwner = { id: 'eigentümer-1', role: 'user', isOwner: true };
  const admin = { id: 'admin', role: 'admin', isOwner: false };
  const objects = [{ id: 'objekt-1', name: reservation.resource, ownerId: objectOwner.id }];

  assert.equal(canManageReservation(reservation, user, objects), true);
  assert.equal(canManageReservation(reservation, otherUser, objects), false);
  assert.equal(canManageReservation(reservation, objectOwner, objects), true);
  assert.equal(canManageReservation({ ...reservation, resource: 'Anderes Objekt' }, objectOwner, objects), false);
  assert.equal(canManageReservation(reservation, admin, objects), true);
  assert.equal(canManageReservation(reservation, null, objects), false);
});

test('monatliche Wiederholung vom 31. behandelt Februar und Schaltjahre korrekt', () => {
  const candidates = createRecurringCandidates({ ...existing, date: '2024-01-31', seriesId: 'serie-31' }, 'monthly', 4);
  assert.deepEqual(candidates.map((candidate) => candidate.date), ['2024-01-31', '2024-02-29', '2024-03-31', '2024-04-30']);
});

test('vollständiger JSON-Export lässt Kennwörter aus und importiert Daten mit bestehenden Konten', async () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const user = await registerUser('exportuser', 'Export Benutzer', 'geheim1', false, storage);
  const users = loadUsers(storage);
  const objects = loadObjects(storage).map((object) => object.name === 'Beamer' ? { ...object, ownerId: user.id } : object);
  const reservations = [{ ...existing, id: 'export-reservation', ownerId: user.id }];
  saveObjects(objects, storage);
  saveReservations(reservations, storage);

  const backup = exportReservations(reservations, objects, users);
  const parsed = JSON.parse(backup);
  assert.equal(parsed.version, 2);
  assert.equal(parsed.reservations.length, 1);
  assert.equal(parsed.objects.length, objects.length);
  assert.equal(parsed.users.some((item) => 'passwordHash' in item), false);

  saveObjects([], storage);
  saveReservations([], storage);
  assert.deepEqual(importReservations(backup, storage), reservations);
  assert.deepEqual(loadObjects(storage), objects);
  assert.equal(loadUsers(storage).find((item) => item.id === user.id).passwordHash, user.passwordHash);

  const overlapping = { ...reservations[0], id: 'export-overlap', start: '11:00' };
  const invalidBackup = exportReservations([reservations[0], overlapping], objects, users);
  assert.throws(() => importReservations(invalidBackup, storage), /überschneidende Reservationen/);
  assert.deepEqual(loadReservations(storage), reservations);
});

test('Serienstorno wählt genau die passende Serie oder nur den einzelnen Termin', () => {
  const reservations = [
    { ...existing, id: 'serie-a-1', seriesId: 'serie-a' },
    { ...existing, id: 'serie-a-2', seriesId: 'serie-a', date: '2026-12-08' },
    { ...existing, id: 'serie-b-1', seriesId: 'serie-b', date: '2026-12-09' },
    { ...existing, id: 'einzeltermin', seriesId: null, date: '2026-12-10' },
  ];
  assert.deepEqual(selectReservationsForCancellation(reservations, 'serie-a-1', false).map((item) => item.id), ['serie-a-1']);
  assert.deepEqual(selectReservationsForCancellation(reservations, 'serie-a-1', true).map((item) => item.id), ['serie-a-1', 'serie-a-2']);
  assert.deepEqual(selectReservationsForCancellation(reservations, 'einzeltermin', true).map((item) => item.id), ['einzeltermin']);
  assert.deepEqual(selectReservationsForCancellation(reservations, 'unbekannt', true), []);
});

test('PBKDF2 erzeugt individuelle Salts und Anmeldung prüft das Kennwort', async () => {
  const firstHash = await hashPassword('geheim1');
  const secondHash = await hashPassword('geheim1');
  assert.match(firstHash, /^pbkdf2\$210000\$/);
  assert.notEqual(firstHash, secondHash);

  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const user = await registerUser('hashuser', 'Hash Benutzer', 'geheim1', false, storage);
  assert.match(user.passwordHash, /^pbkdf2\$/);
  assert.equal((await loginUser('hashuser', 'geheim1', storage)).id, user.id);
  await assert.rejects(loginUser('hashuser', 'falsch1', storage), /Benutzername oder Passwort/);
});

test('altes Standard-Admin-Kennwort wird auf PBKDF2 migriert', async () => {
  let legacy = 2166136261;
  for (const character of 'Admin123!') {
    legacy ^= character.charCodeAt(0);
    legacy = Math.imul(legacy, 16777619);
  }
  const values = new Map([['reservationsplan.users.v1', JSON.stringify({ version: 1, users: [{ id: 'admin', username: 'admin', displayName: 'Administrator', role: 'admin', passwordHash: `fvn1-${(legacy >>> 0).toString(16).padStart(8, '0')}` }] })]]);
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };

  await ensureAdminUser(storage);
  assert.match(loadUsers(storage)[0].passwordHash, /^pbkdf2\$/);
  assert.equal((await loginUser('admin', 'Admin123!', storage)).role, 'admin');
});
