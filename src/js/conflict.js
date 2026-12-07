export const RESOURCES = [
  'Sitzungszimmer A',
  'Sitzungszimmer B',
  'Beamer',
  'Laptop 1',
  'Laptop 2',
];

export function validateReservation(reservation) {
  const { resource, date, start, end, name } = reservation;

  if (![resource, date, start, end, name].every((value) => String(value ?? '').trim())) {
    return { valid: false, error: 'Bitte fülle alle Felder aus.' };
  }

  if (!RESOURCES.includes(resource)) {
    return { valid: false, error: 'Bitte wähle eine gültige Ressource.' };
  }

  const parsedDate = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    return { valid: false, error: 'Bitte gib ein gültiges Datum ein.' };
  }

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end)) {
    return { valid: false, error: 'Bitte gib gültige Uhrzeiten ein.' };
  }

  if (end <= start) {
    return { valid: false, error: 'Die Endzeit muss nach der Startzeit liegen.' };
  }

  return { valid: true, error: '' };
}

export function findConflict(candidate, reservations) {
  // Gleiche End- und Startzeiten berühren sich nur; sie gelten nicht als Überschneidung.
  return reservations.find((reservation) =>
    reservation.resource === candidate.resource
    && reservation.date === candidate.date
    && candidate.start < reservation.end
    && candidate.end > reservation.start,
  ) ?? null;
}