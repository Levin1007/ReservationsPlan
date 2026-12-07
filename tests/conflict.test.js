import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecurringCandidates, findConflict, validateReservation } from '../src/js/conflict.js';
import {
  exportReservations,
  importReservations,
  loadReservations,
  loadObjects,
  loginUser,
  registerUser,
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

test('leere Felder und Ende vor oder gleich Start werden abgelehnt', () => {
  assert.equal(validateReservation({ ...existing, name: ' ' }).valid, false);
  assert.equal(validateReservation({ ...existing, start: '12:00', end: '11:00' }).valid, false);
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

test('ohne gespeicherte Daten startet die Anwendung leer', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(loadReservations(storage), []);
});

test('neue Konten sind Benutzer und der lokale Admin kann sich anmelden', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const user = registerUser('neuer', 'Neuer Benutzer', 'geheim1', storage);
  assert.equal(user.role, 'user');
  assert.equal(loginUser('admin', 'Admin123!', storage).role, 'admin');
  assert.equal(loginUser('NEUER', 'geheim1', storage).role, 'user');
});

test('Eigentümer-Konto und Objekte werden lokal gespeichert', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const owner = registerUser('besitzer', 'Fiktiver Besitzer', 'geheim1', true, storage);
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