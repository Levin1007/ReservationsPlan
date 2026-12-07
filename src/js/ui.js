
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

export function renderOverview(container, reservations, today, objects) {
  container.replaceChildren();
  for (const resource of objects.map((object) => object.name)) {
    const bookings = reservations
      .filter((reservation) => reservation.resource === resource && reservation.date === today)
      .sort((a, b) => a.start.localeCompare(b.start));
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
      for (const booking of bookings) list.append(reservationLine(booking, false));
      section.append(list);
    } else {
      section.append(element('p', 'mt-2 text-sm text-slate-500 dark:text-slate-400', 'Heute keine Reservationen'));
    }
    container.append(section);
  }
}

export function renderReservations(container, reservations, onCancel, onEdit, currentUser, objects = []) {
  container.replaceChildren();
  const sorted = [...reservations].sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  if (!sorted.length) {
    container.append(element('p', 'py-6 text-sm text-slate-500 dark:text-slate-400', 'Noch keine Reservationen vorhanden.'));
    return;
  }

  for (const reservation of sorted) {
    const row = element('article', 'flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0 dark:border-slate-800');
    const details = element('div');
    details.append(element('h3', 'text-sm font-semibold text-slate-700 dark:text-slate-100', reservation.resource));
    const isOwner = currentUser && reservation.ownerId === currentUser.id;
    const managesObject = currentUser?.isOwner && objects.some((object) => object.name === reservation.resource && object.ownerId === currentUser.id);
    const canCancel = currentUser?.role === 'admin' || isOwner || managesObject;
    let privacyText = `${reservation.date} · ${reservation.start}–${reservation.end}`;
    if (currentUser?.role === 'admin' && reservation.name) privacyText += ` · ${reservation.name}`;
    if (isOwner && currentUser?.role === 'user') privacyText += ` · Deine Reservation`;
    details.append(element('p', 'mt-1 text-sm tabular-nums text-slate-600 dark:text-slate-300', privacyText));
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
    const dayReservations = reservations.filter((reservation) => reservation.date === date && (selectedResource === 'all' || reservation.resource === selectedResource));
    const hours = dayReservations.reduce((total, reservation) => {
      const [startHour, startMinute] = reservation.start.split(':').map(Number);
      const [endHour, endMinute] = reservation.end.split(':').map(Number);
      return total + (endHour * 60 + endMinute - startHour * 60 - startMinute) / 60;
    }, 0);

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
    const dayReservations = reservations.filter((reservation) => reservation.date === dateKey && (selectedResource === 'all' || reservation.resource === selectedResource));
    const hours = dayReservations.reduce((total, reservation) => {
      const [startHour, startMinute] = reservation.start.split(':').map(Number);
      const [endHour, endMinute] = reservation.end.split(':').map(Number);
      return total + (endHour * 60 + endMinute - startHour * 60 - startMinute) / 60;
    }, 0);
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
    .filter((reservation) => reservation.date === date && (selectedResource === 'all' || reservation.resource === selectedResource))
    .sort((a, b) => a.start.localeCompare(b.start));

  if (!dayReservations.length) {
    container.append(element('p', 'mt-2 text-sm text-slate-500 dark:text-slate-400', 'Keine Buchungen an diesem Tag.'));
    return;
  }

  for (const reservation of dayReservations) {
    const row = element('article', 'mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3 first:border-t-0 dark:border-slate-800');
    const details = element('div');
    details.append(element('p', 'text-sm font-semibold text-slate-700 dark:text-slate-100', reservation.resource));
    let privacyText = `${reservation.start}–${reservation.end}`;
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