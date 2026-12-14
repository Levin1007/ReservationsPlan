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

  if (end === start) {
    return { valid: false, error: 'Start- und Endzeit dürfen nicht identisch sein.' };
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
  const candidateInterval = getReservationInterval(candidate);
  return reservations.find((reservation) => {
    if (reservation.resource !== candidate.resource) return false;
    const interval = getReservationInterval(reservation);
    return candidateInterval.start < interval.end && candidateInterval.end > interval.start;
  }) ?? null;
}

export function canManageReservation(reservation, user, objects = []) {
  if (!reservation || !user) return false;
  if (user.role === 'admin') return true;
  if (reservation.ownerId === user.id) return true;
  return Boolean(user.isOwner && objects.some((object) => object.name === reservation.resource && object.ownerId === user.id));
}

export function selectReservationsForCancellation(reservations, reservationId, cancelSeries = false) {
  const reservation = reservations.find((item) => item.id === reservationId);
  if (!reservation) return [];
  if (!cancelSeries || !reservation.seriesId) return [reservation];
  return reservations.filter((item) => item.seriesId === reservation.seriesId);
}

export function getReservationInterval(reservation) {
  const day = Date.parse(`${reservation.date}T00:00:00Z`) / 60000;
  const [startHour, startMinute] = reservation.start.split(':').map(Number);
  const [endHour, endMinute] = reservation.end.split(':').map(Number);
  const start = day + startHour * 60 + startMinute;
  let end = day + endHour * 60 + endMinute;
  if (end <= start) end += 24 * 60;
  return { start, end };
}

export function getReservationSegment(reservation, date) {
  const dayStart = Date.parse(`${date}T00:00:00Z`) / 60000;
  const dayEnd = dayStart + 24 * 60;
  const interval = getReservationInterval(reservation);
  const start = Math.max(interval.start, dayStart);
  const end = Math.min(interval.end, dayEnd);
  if (start >= end) return null;
  return {
    start: formatMinuteOfDay(start - dayStart),
    end: formatMinuteOfDay(end - dayStart),
    continuesFromPrevious: interval.start < dayStart,
    continuesToNext: interval.end > dayEnd,
    durationMinutes: end - start,
  };
}

function formatMinuteOfDay(minutes) {
  if (minutes === 24 * 60) return '24:00';
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
