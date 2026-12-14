
import { findConflict, getReservationInterval, getReservationSegment } from './conflict.js';

function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function renderOverview(container, reservations, today, objects) {
  container.replaceChildren();
  for (const resource of objects.map((object) => object.name)) {
    const bookings = reservations
      .filter((reservation) => reservation.resource === resource)
      .map((reservation) => ({ reservation, segment: getReservationSegment(reservation, today) }))
      .filter((item) => item.segment)
      .sort((a, b) => a.segment.start.localeCompare(b.segment.start));
    const section = element('section', 'border-b border-slate-100 py-3 last:border-0 dark:border-slate-800');
    const heading = element('div', 'flex flex-wrap items-center justify-between gap-2');
    heading.append(element('h3', 'text-sm font-semibold text-slate-700 dark:text-slate-100', resource));
    heading.append(element(
      'span',
      `rounded px-2 py-1 text-xs font-medium ${bookings.length ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'}`,
      bookings.length ? 'teilweise belegt' : 'frei',
    ));
    section.append(heading);
    if (bookings.length) {
      const list = element('ul', 'mt-2');
      for (const { reservation, segment } of bookings) {
        const label = `${segment.continuesFromPrevious ? 'Fortsetzung ' : ''}${segment.start}–${segment.end}${segment.continuesToNext ? ' · bis morgen' : ''}`;
        const item = element('li', 'flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 last:border-0 dark:border-slate-800');
        item.append(element('span', 'text-sm tabular-nums text-slate-700 dark:text-slate-200', label));
        list.append(item);
      }
      section.append(list);
    } else {
      section.append(element('p', 'mt-2 text-sm text-slate-500 dark:text-slate-400', 'Heute keine Reservationen'));
    }
    container.append(section);
  }
}

export function renderResourceCards(container, objects, reservations, criteria, onBook) {
  container.replaceChildren();
  const query = criteria.query.trim().toLocaleLowerCase('de-CH');
  const matches = objects.filter((object) => {
    if (criteria.category && object.category !== criteria.category) return false;
    if (criteria.guests && Number(object.capacity) && Number(object.capacity) < Number(criteria.guests)) return false;
    const searchable = [object.name, object.category, object.location, object.description, object.amenities].join(' ').toLocaleLowerCase('de-CH');
    return !query || searchable.includes(query);
  });
  if (!matches.length) {
    container.append(element('div', 'col-span-full rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900', 'Keine passenden Ressourcen gefunden. Ändere Suchbegriff, Kategorie oder Personenzahl.'));
    return;
  }

  for (const object of matches) {
    const hasSlot = Boolean(criteria.date && criteria.start && criteria.end);
    const candidate = { resource: object.name, date: criteria.date, start: criteria.start, end: criteria.end };
    const conflict = hasSlot
      ? findConflict(candidate, reservations)
      : null;
    const card = element('article', 'overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-700 dark:bg-slate-900');
    const cover = element('div', 'relative h-48 bg-gradient-to-br from-teal-100 via-sky-50 to-slate-100 dark:from-teal-950 dark:via-slate-800 dark:to-slate-900');
    const icon = element('span', 'absolute inset-0 grid place-items-center text-5xl text-blue-800/70 dark:text-blue-200/70', object.category === 'Gerät' ? '▣' : object.category === 'Fahrzeug' ? '◇' : '⌂');
    icon.setAttribute('aria-hidden', 'true');
    icon.hidden = Boolean(object.imageUrl);
    cover.append(icon);
    if (object.imageUrl) {
      const image = element('img', 'h-full w-full object-cover');
      image.src = object.imageUrl;
      image.alt = `Bild von ${object.name}`;
      image.loading = 'lazy';
      image.onerror = () => { image.remove(); icon.hidden = false; };
      cover.append(image);
    }
    const badge = element('span', `absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold shadow-sm ${!hasSlot ? 'bg-slate-100 text-slate-700' : conflict ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'}`, !hasSlot ? 'Zeit auswählen' : conflict ? 'Zu dieser Zeit belegt' : 'Verfügbar');
    cover.append(badge);
    const body = element('div', 'p-4');
    const titleRow = element('div', 'flex items-start justify-between gap-3');
    const titleGroup = element('div', 'min-w-0');
    titleGroup.append(element('p', 'text-xs font-semibold uppercase tracking-wide text-teal-800 dark:text-teal-300', object.category || 'Ressource'));
    titleGroup.append(element('h3', 'mt-1 text-lg font-bold text-slate-900 dark:text-white', object.name));
    titleRow.append(titleGroup);
    if (object.capacity) titleRow.append(element('span', 'shrink-0 rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200', `${object.capacity} Plätze / Stück`));
    body.append(titleRow);
    if (object.location) body.append(element('p', 'mt-2 text-sm text-slate-600 dark:text-slate-300', `⌖ ${object.location}`));
    if (object.description) body.append(element('p', 'mt-2 line-clamp-2 text-sm text-slate-600 dark:text-slate-300', object.description));
    if (object.amenities) body.append(element('p', 'mt-3 text-xs text-slate-500 dark:text-slate-400', object.amenities));
    const actions = element('div', 'mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800');
    actions.append(element('p', 'text-xs text-slate-500 dark:text-slate-400', `${criteria.date ? new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium' }).format(new Date(`${criteria.date}T12:00:00`)) : 'Datum wählen'}${criteria.start && criteria.end ? ` · ${criteria.start}–${criteria.end}` : ''}`));
    const button = element('a', 'primary-button shrink-0', conflict ? 'Andere Zeit wählen' : 'Jetzt reservieren');
    button.href = `reservation.html?resource=${encodeURIComponent(object.name)}&date=${encodeURIComponent(criteria.date)}&start=${encodeURIComponent(criteria.start)}&end=${encodeURIComponent(criteria.end)}&guests=${encodeURIComponent(criteria.guests || 1)}`;
    if (conflict) button.href = `reservation.html?resource=${encodeURIComponent(object.name)}&date=${encodeURIComponent(criteria.date)}&guests=${encodeURIComponent(criteria.guests || 1)}`;
    button.addEventListener('click', (event) => {
      event.preventDefault();
      onBook(button.href);
    });
    actions.append(button);
    body.append(actions);
    card.append(cover, body);
    container.append(card);
  }
}

export function renderReservations(container, reservations, onCancel, onEdit, currentUser, objects = []) {
  container.replaceChildren();
  const sorted = [...reservations].sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  if (!sorted.length) {
    const empty = element('div', 'flex flex-wrap items-center justify-between gap-4 py-6');
    const copy = element('div');
    copy.append(element('p', 'font-semibold text-slate-800 dark:text-slate-100', 'Noch keine Reservationen vorhanden.'), element('p', 'mt-1 text-sm text-slate-500 dark:text-slate-400', 'Suche oben nach einem freien Raum oder Gerät.'));
    const browse = element('a', 'secondary-button', 'Ressourcen entdecken');
    browse.href = '#results-heading';
    empty.append(copy, browse);
    container.append(empty);
    return;
  }

  for (const reservation of sorted) {
    const row = element('article', 'flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0 dark:border-slate-800');
    const details = element('div');
    details.append(element('h3', 'text-sm font-semibold text-slate-700 dark:text-slate-100', reservation.resource));
    const isOwner = currentUser && reservation.ownerId === currentUser.id;
    const managesObject = currentUser?.isOwner && objects.some((object) => object.name === reservation.resource && object.ownerId === currentUser.id);
    const canCancel = currentUser?.role === 'admin' || isOwner || managesObject;
    const endLabel = reservation.end <= reservation.start ? `${reservation.end} (+1 Tag)` : reservation.end;
    let privacyText = `${reservation.date} · ${reservation.start}–${endLabel}`;
    if (currentUser?.role === 'admin' && reservation.name) privacyText += ` · ${reservation.name}`;
    if (isOwner && currentUser?.role === 'user') privacyText += ` · Deine Reservation`;
    details.append(element('p', 'mt-1 text-sm tabular-nums text-slate-600 dark:text-slate-300', privacyText));
    if (reservation.purpose) details.append(element('p', 'mt-1 text-sm text-slate-600 dark:text-slate-300', `${reservation.purpose}${reservation.guests ? ` · ${reservation.guests} Person(en)` : ''}`));
    if (reservation.notes && (isOwner || currentUser?.role === 'admin' || managesObject)) details.append(element('p', 'mt-1 text-xs text-slate-500 dark:text-slate-400', reservation.notes));
    if (canCancel) {
      const actions = element('div', 'flex gap-2');
      const edit = element('button', 'secondary-button min-h-9', 'Bearbeiten');
      edit.type = 'button';
      edit.setAttribute('aria-label', `Reservation ${reservation.resource}, ${reservation.date}, ${reservation.start} bearbeiten`);
      edit.addEventListener('click', () => onEdit(reservation));
      const cancel = element('button', 'secondary-button min-h-9 border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950', 'Stornieren');
      cancel.type = 'button';
      cancel.setAttribute('aria-label', `Reservation ${reservation.resource}, ${reservation.date}, ${reservation.start} stornieren`);
      cancel.addEventListener('click', () => onCancel(reservation.id));
      actions.append(edit, cancel);
      if (reservation.seriesId) {
        const cancelSeries = element('button', 'secondary-button min-h-9 border-red-200 text-red-700 dark:border-red-900 dark:text-red-300', 'Serie stornieren');
        cancelSeries.type = 'button';
        cancelSeries.addEventListener('click', () => onCancel(reservation.id, true));
        actions.append(cancelSeries);
      }
      row.append(details, actions);
    } else {
      row.append(details);
    }
    container.append(row);
  }
}

export function renderCalendar(container, titleContainer, reservations, objects, year, month, selectedResource) {
  container.replaceChildren();
  const monthLabel = new Intl.DateTimeFormat('de-CH', { month: 'long', year: 'numeric' }).format(new Date(year, month, 1));
  titleContainer.textContent = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  const weekdays = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const header = element('div', 'grid grid-cols-7 gap-1 mb-1');
  for (const weekday of weekdays) header.append(element('div', 'py-1 text-center text-xs font-semibold text-slate-500 dark:text-slate-400', weekday));
  container.append(header);

  const grid = element('div', 'grid grid-cols-7 gap-1');
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let index = 0; index < offset; index += 1) grid.append(element('div', 'min-h-16 rounded border border-transparent'));

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayReservations = reservations
      .filter((reservation) => selectedResource === 'all' || reservation.resource === selectedResource)
      .map((reservation) => ({ reservation, segment: getReservationSegment(reservation, date) }))
      .filter((item) => item.segment);
    const hours = dayReservations.reduce((total, item) => total + item.segment.durationMinutes / 60, 0);

    const status = hours === 0 ? 'frei' : hours < 8 ? 'teilweise belegt' : 'voll belegt';
    const statusClass = hours === 0
      ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950'
      : hours < 8
        ? 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950'
        : 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950';
    const statusDot = hours === 0
      ? 'bg-emerald-500'
      : hours < 8 ? 'bg-amber-500' : 'bg-red-500';

    const cell = element('button', `min-h-16 rounded border p-1.5 text-left align-top transition hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-teal-700 ${statusClass}`);
    cell.type = 'button';
    cell.setAttribute('role', 'gridcell');
    cell.setAttribute('aria-label', `${day}. ${monthLabel}: ${status}, ${hours.toFixed(1)} Stunden`);
    cell.append(element('span', 'block text-sm font-semibold text-slate-700 dark:text-slate-100', String(day)));
    if (hours > 0) {
      const detail = element('span', 'mt-1 flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300');
      detail.append(element('span', `h-2 w-2 rounded-full ${statusDot}`));
      detail.append(document.createTextNode(`${hours.toFixed(1)} h`));
      cell.append(detail);
    }
    cell.dataset.calendarDate = date;
    grid.append(cell);
  }

  const occupied = offset + daysInMonth;
  for (let index = occupied; index % 7 !== 0; index += 1) grid.append(element('div', 'min-h-16 rounded border border-transparent'));
  container.append(grid);
}

export function renderWeek(container, titleContainer, reservations, selectedResource, startDate) {
  container.replaceChildren();
  const start = new Date(`${startDate}T12:00:00`);
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - mondayOffset);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  const format = new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'short' });
  titleContainer.textContent = `${format.format(start)} – ${format.format(end)} ${end.getFullYear()}`;

  const grid = element('div', 'grid grid-cols-1 gap-2 sm:grid-cols-7');
  for (let index = 0; index < 7; index += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const dateKey = date.toLocaleDateString('sv-SE');
    const dayReservations = reservations
      .filter((reservation) => selectedResource === 'all' || reservation.resource === selectedResource)
      .map((reservation) => getReservationSegment(reservation, dateKey))
      .filter(Boolean);
    const hours = dayReservations.reduce((total, segment) => total + segment.durationMinutes / 60, 0);
    const statusClass = hours === 0 ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950' : hours < 8 ? 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950' : 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950';
    const cell = element('button', `min-h-24 rounded border p-3 text-left ${statusClass}`);
    cell.type = 'button';
    cell.dataset.calendarDate = dateKey;
    cell.append(element('span', 'block text-xs font-semibold uppercase text-slate-500 dark:text-slate-400', new Intl.DateTimeFormat('de-CH', { weekday: 'short' }).format(date)));
    cell.append(element('span', 'mt-1 block text-lg font-bold text-slate-700 dark:text-slate-100', String(date.getDate())));
    cell.append(element('span', 'mt-2 block text-sm text-slate-600 dark:text-slate-300', hours ? `${hours.toFixed(1)} Stunden` : 'frei'));
    grid.append(cell);
  }
  container.append(grid);
}

export function renderCalendarDay(container, date, reservations, selectedResource, currentUser, objects, onCancel, onEdit) {
  container.replaceChildren();
  const dateLabel = new Intl.DateTimeFormat('de-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(`${date}T12:00:00`));

  container.append(element('h4', 'text-base font-semibold text-slate-700 dark:text-slate-100', dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1)));
  const dayReservations = reservations
    .filter((reservation) => selectedResource === 'all' || reservation.resource === selectedResource)
    .map((reservation) => ({ reservation, segment: getReservationSegment(reservation, date) }))
    .filter((item) => item.segment)
    .sort((a, b) => a.segment.start.localeCompare(b.segment.start));

  if (!dayReservations.length) {
    container.append(element('p', 'mt-2 text-sm text-slate-500 dark:text-slate-400', 'Keine Buchungen an diesem Tag.'));
    return;
  }

  for (const { reservation, segment } of dayReservations) {
    const row = element('article', 'mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3 first:border-t-0 dark:border-slate-800');
    const details = element('div');
    details.append(element('p', 'text-sm font-semibold text-slate-700 dark:text-slate-100', reservation.resource));
    let privacyText = `${segment.continuesFromPrevious ? 'Fortsetzung ab ' : ''}${segment.start}–${segment.end}`;
    if (segment.continuesToNext) privacyText += ' · Fortsetzung am Folgetag';
    if (currentUser.role === 'admin' && reservation.name) privacyText += ` · ${reservation.name}`;
    if (reservation.ownerId === currentUser.id) privacyText += ' · Deine Reservation';
    details.append(element('p', 'mt-1 text-sm text-slate-600 dark:text-slate-300', privacyText));

    const isOwner = currentUser.isOwner && objects.some((object) => object.name === reservation.resource && object.ownerId === currentUser.id);
    if (currentUser.role === 'admin' || reservation.ownerId === currentUser.id || isOwner) {
      const actions = element('div', 'flex gap-2');
      const edit = element('button', 'secondary-button min-h-9', 'Bearbeiten');
      edit.type = 'button';
      edit.addEventListener('click', () => onEdit(reservation));
      const cancel = element('button', 'secondary-button min-h-9 border-red-200 text-red-700 dark:border-red-900 dark:text-red-300', 'Stornieren');
      cancel.type = 'button';
      cancel.addEventListener('click', () => onCancel(reservation.id));
      actions.append(edit, cancel);
      if (reservation.seriesId) {
        const cancelSeries = element('button', 'secondary-button min-h-9 border-red-200 text-red-700 dark:border-red-900 dark:text-red-300', 'Serie stornieren');
        cancelSeries.type = 'button';
        cancelSeries.addEventListener('click', () => onCancel(reservation.id, true));
        actions.append(cancelSeries);
      }
      row.append(details, actions);
    } else {
      row.append(details);
    }
    container.append(row);
  }
}

export function renderAdmin(container, reservations, objects) {
  container.replaceChildren();
  const stats = objects.map((object) => object.name).map((resource) => {
    const bookings = reservations.filter((reservation) => reservation.resource === resource);
    const hours = bookings.reduce((total, reservation) => {
      const interval = getReservationInterval(reservation);
      return total + (interval.end - interval.start) / 60;
    }, 0);
    return { resource, count: bookings.length, hours };
  });
  const maxHours = Math.max(1, ...stats.map((item) => item.hours));

  for (const stat of stats) {
    const row = element('div', 'border-b border-slate-100 py-4 last:border-0 dark:border-slate-800');
    const label = element('div', 'mb-2 flex flex-wrap items-baseline justify-between gap-2');
    label.append(element('h3', 'text-sm font-semibold text-slate-700 dark:text-slate-100', stat.resource));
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
