export const RESOURCES = [
  'Sitzungszimmer A',
  'Sitzungszimmer B',
  'Beamer',
  'Laptop 1',
  'Laptop 2',
];

export function validateReservation(reservation, allowedResources = RESOURCES) {
  const { resource, date, start, end, name } = reservation;

  if (![resource, date, start, end, name].every((value) => String(value ?? '').trim())) {
    return { valid: false, error: 'Bitte fülle alle Felder aus.' };
  }

  if (!allowedResources.includes(resource)) {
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

export function createRecurringCandidates(baseCandidate, repeatType = 'none', repeatCount = 1) {
  const count = repeatType === 'none' ? 1 : Math.max(1, Math.min(52, Number(repeatCount) || 1));
  const candidates = [];
  const base = new Date(`${baseCandidate.date}T12:00:00`);

  for (let index = 0; index < count; index += 1) {
    let occurrence = new Date(base);
    if (repeatType === 'weekly') {
      occurrence.setDate(base.getDate() + index * 7);
    } else if (repeatType === 'monthly') {
      const targetYear = base.getFullYear();
      const targetMonth = base.getMonth() + index;
      const absoluteMonth = new Date(targetYear, targetMonth, 1);
      const lastDay = new Date(absoluteMonth.getFullYear(), absoluteMonth.getMonth() + 1, 0).getDate();
      occurrence = new Date(absoluteMonth.getFullYear(), absoluteMonth.getMonth(), Math.min(base.getDate(), lastDay), 12);
    }
    candidates.push({
      ...baseCandidate,
      id: crypto?.randomUUID ? crypto.randomUUID() : `reservation-${Date.now()}-${index}`,
      date: occurrence.toLocaleDateString('sv-SE'),
      seriesId: repeatType === 'none' ? null : baseCandidate.seriesId,
    });
  }
  return candidates;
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