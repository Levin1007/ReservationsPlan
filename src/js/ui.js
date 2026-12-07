import { RESOURCES } from './conflict.js';

function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function reservationLine(reservation, includeName = true) {
  const line = element('li', 'flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 last:border-0 dark:border-slate-800');
  const details = element('span', 'text-sm tabular-nums text-slate-700 dark:text-slate-200', `${reservation.start}–${reservation.end}${includeName ? ` · ${reservation.name}` : ''}`);
  line.append(details);
  return line;
}

export function renderOverview(container, reservations, today) {
  container.replaceChildren();
  for (const resource of RESOURCES) {
    const bookings = reservations
      .filter((reservation) => reservation.resource === resource && reservation.date === today)
      .sort((a, b) => a.start.localeCompare(b.start));
    const section = element('section', 'border-b border-slate-100 py-3 last:border-0 dark:border-slate-800');
    const heading = element('div', 'flex flex-wrap items-center justify-between gap-2');
    heading.append(element('h3', 'text-sm font-semibold text-slate-900 dark:text-slate-100', resource));
    heading.append(element(
      'span',
      `rounded px-2 py-1 text-xs font-medium ${bookings.length ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'}`,
      bookings.length ? 'teilweise belegt' : 'frei',
    ));
    section.append(heading);
    if (bookings.length) {
      const list = element('ul', 'mt-2');
      for (const booking of bookings) list.append(reservationLine(booking, false));
      section.append(list);
    } else {
      section.append(element('p', 'mt-2 text-sm text-slate-500 dark:text-slate-400', 'Heute keine Reservationen'));
    }
    container.append(section);
  }
}

export function renderReservations(container, reservations, onCancel, currentUser) {
  container.replaceChildren();
  const sorted = [...reservations].sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  if (!sorted.length) {
    container.append(element('p', 'py-6 text-sm text-slate-500 dark:text-slate-400', 'Noch keine Reservationen vorhanden.'));
    return;
  }

  for (const reservation of sorted) {
    const row = element('article', 'flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0 dark:border-slate-800');
    const details = element('div');
    details.append(element('h3', 'text-sm font-semibold text-slate-900 dark:text-slate-100', reservation.resource));
    const isOwner = currentUser && reservation.ownerId === currentUser.id;
    const canCancel = currentUser?.role === 'admin' || isOwner;
    let privacyText = `${reservation.date} · ${reservation.start}–${reservation.end}`;
    if (currentUser?.role === 'admin' && reservation.name) privacyText += ` · ${reservation.name}`;
    if (isOwner && currentUser?.role === 'user') privacyText += ` · Deine Reservation`;
    details.append(element('p', 'mt-1 text-sm tabular-nums text-slate-600 dark:text-slate-300', privacyText));
    if (canCancel) {
      const cancel = element('button', 'secondary-button min-h-9 border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950', 'Stornieren');
      cancel.type = 'button';
      cancel.setAttribute('aria-label', `Reservation ${reservation.resource}, ${reservation.date}, ${reservation.start} stornieren`);
      cancel.addEventListener('click', () => onCancel(reservation.id));
      row.append(details, cancel);
    } else {
      row.append(details);
    }
    container.append(row);
  }
}

export function renderAdmin(container, reservations) {
  container.replaceChildren();
  const stats = RESOURCES.map((resource) => {
    const bookings = reservations.filter((reservation) => reservation.resource === resource);
    const hours = bookings.reduce((total, reservation) => {
      const [startHour, startMinute] = reservation.start.split(':').map(Number);
      const [endHour, endMinute] = reservation.end.split(':').map(Number);
      return total + (endHour * 60 + endMinute - startHour * 60 - startMinute) / 60;
    }, 0);
    return { resource, count: bookings.length, hours };
  });
  const maxHours = Math.max(1, ...stats.map((item) => item.hours));

  for (const stat of stats) {
    const row = element('div', 'border-b border-slate-100 py-4 last:border-0 dark:border-slate-800');
    const label = element('div', 'mb-2 flex flex-wrap items-baseline justify-between gap-2');
    label.append(element('h3', 'text-sm font-semibold text-slate-900 dark:text-slate-100', stat.resource));
    const reservationLabel = stat.count === 1 ? 'Reservation' : 'Reservationen';
    label.append(element('p', 'text-sm tabular-nums text-slate-600 dark:text-slate-300', `${stat.count} ${reservationLabel} · ${stat.hours.toFixed(1)} Stunden`));
    const track = element('div', 'h-2 w-full overflow-hidden rounded-sm bg-slate-100 dark:bg-slate-800');
    const bar = element('div', 'h-full bg-teal-700 dark:bg-teal-400');
    bar.style.width = `${Math.min(100, (stat.hours / maxHours) * 100)}%`;
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', `Gebuchte Stunden für ${stat.resource}`);
    bar.setAttribute('aria-valuenow', stat.hours.toFixed(1));
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', maxHours.toFixed(1));
    track.append(bar);
    row.append(label, track);
    container.append(row);
  }
  container.prepend(element('p', 'mb-2 text-sm font-medium text-slate-600 dark:text-slate-300', `Insgesamt ${reservations.length} Reservationen`));
}

export function showMessage(target, message, isError = false) {
  target.textContent = message;
  target.className = `min-h-6 text-sm ${isError ? 'text-red-700 dark:text-red-300' : 'text-emerald-700 dark:text-emerald-300'}`;
}