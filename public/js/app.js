// Semua data ditampilkan dengan textContent (tidak pernah innerHTML) untuk mencegah XSS.
const $ = (selector) => document.querySelector(selector);
const state = { user: null, page: 1, editingEvent: null, registration: null };

const el = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text ?? '', ...props });
const button = (text, onClick, disabled = false) => el('button', text, { type: 'button', onclick: () => run(onClick), disabled });
const formatDate = (value) => new Date(value).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'short' });
const formData = (form) => Object.fromEntries(new FormData(form));

function notify(message, isError = false) {
  const notice = $('#notice');
  notice.textContent = message;
  notice.className = isError ? 'error' : '';
  notice.hidden = !message;
  if (message) notice.scrollIntoView({ block: 'nearest' });
}

async function run(action) {
  try {
    notify('');
    await action();
  } catch (error) {
    notify(error.message, true);
  }
}

function show(view) {
  document.querySelectorAll('main > section').forEach((section) => { section.hidden = section.id !== `view-${view}`; });
}

function setUser(user) {
  state.user = user;
  $('#who').textContent = user ? `${user.name} (${user.role})` : '';
  $('#nav-login').hidden = Boolean(user);
  $('#logout').hidden = !user;
  document.querySelectorAll('[data-role]').forEach((node) => { node.hidden = node.dataset.role !== user?.role; });
}

function eventCard(event, actions) {
  const card = el('div', null, { className: 'item' });
  card.append(
    el('h3', event.name),
    el('p', `${event.category} | ${formatDate(event.eventDate)} | ${event.location}`),
    el('p', event.description),
    el('p', `Sisa kuota: ${event.remainingQuota} dari ${event.quota}`)
  );
  const row = el('div', null, { className: 'row' });
  row.append(...actions);
  card.append(row);
  return card;
}

async function loadCategories() {
  const { data } = await Api.request('GET', '/api/categories');
  document.querySelectorAll('select.categories').forEach((select) => {
    select.replaceChildren(select.options[0], ...data.map((c) => el('option', c.name, { value: c.id })));
  });
}

async function loadEvents() {
  const query = new URLSearchParams({ upcoming: 'true', page: state.page, limit: 10 });
  for (const [key, value] of Object.entries(formData($('#filter')))) if (value.trim()) query.set(key, value.trim());
  const { data, meta } = await Api.request('GET', `/api/events?${query}`);
  $('#event-list').replaceChildren(
    ...(data.length
      ? data.map((event) => {
          const actions = [];
          if (state.user?.role !== 'admin') {
            const full = event.remainingQuota === 0;
            actions.push(button(full ? 'Kuota penuh' : 'Daftar', () => openRegistration({ event }), full));
          }
          return eventCard(event, actions);
        })
      : [el('p', 'Belum ada event.')])
  );
  $('#page-info').textContent = `Halaman ${meta.page} dari ${Math.max(meta.totalPages, 1)}`;
  $('#prev').disabled = meta.page <= 1;
  $('#next').disabled = meta.page >= meta.totalPages;
}

function openRegistration({ event, registration }) {
  if (!state.user) {
    show('login');
    return notify('Silakan masuk atau buat akun untuk mendaftar.');
  }
  state.registration = { eventId: event?.id, id: registration?.id };
  const form = $('#registration-form');
  form.reset();
  $('#registration-title').textContent = registration ? `Ubah pendaftaran: ${registration.eventName}` : `Daftar: ${event.name}`;
  form.participantName.value = registration?.participantName ?? state.user.name;
  form.participantAddress.value = registration?.participantAddress ?? '';
  form.participantPhone.value = registration?.participantPhone ?? '';
  show('registration');
}

async function loadMine() {
  const { data } = await Api.request('GET', '/api/registrations/me');
  $('#mine-list').replaceChildren(
    ...(data.length
      ? data.map((item) => {
          const card = el('div', null, { className: 'item' });
          const row = el('div', null, { className: 'row' });
          row.append(
            button('Ubah', () => openRegistration({ registration: item })),
            button('Batalkan', async () => {
              if (!confirm(`Batalkan pendaftaran "${item.eventName}"?`)) return;
              await Api.request('DELETE', `/api/registrations/${item.id}`);
              await loadMine();
              notify('Pendaftaran dibatalkan.');
            })
          );
          card.append(
            el('h3', item.eventName),
            el('p', `${formatDate(item.eventDate)} | ${item.eventLocation}`),
            el('p', `Nama: ${item.participantName}\nAlamat: ${item.participantAddress}\nTelepon: ${item.participantPhone}`),
            row
          );
          return card;
        })
      : [el('p', 'Anda belum mendaftar pada event apa pun.')])
  );
}

function resetEventForm() {
  state.editingEvent = null;
  $('#event-form').reset();
  $('#event-form-title').textContent = 'Tambah event';
}

function editEvent(event) {
  state.editingEvent = event.id;
  const form = $('#event-form');
  const date = new Date(event.eventDate);
  // datetime-local membutuhkan waktu lokal tanpa zona.
  form.eventDate.value = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  for (const key of ['name', 'location', 'quota', 'categoryId', 'description']) form.elements.namedItem(key).value = event[key];
  $('#event-form-title').textContent = `Ubah event: ${event.name}`;
  form.scrollIntoView();
}

async function showParticipants(event) {
  const { data } = await Api.request('GET', `/api/events/${event.id}/registrations`);
  $('#participants').replaceChildren(
    el('h2', `Peserta: ${event.name} (${data.length})`),
    ...data.map((p) => el('p', `${p.participantName} | ${p.participantPhone} | ${p.participantAddress}`))
  );
  $('#participants').scrollIntoView();
}

async function loadManage() {
  const events = [];
  let page = 1;
  let meta;
  do {
    const result = await Api.request('GET', `/api/events?limit=50&page=${page}`);
    events.push(...result.data);
    meta = result.meta;
    page += 1;
  } while (page <= meta.totalPages);
  $('#participants').replaceChildren();
  $('#manage-list').replaceChildren(
    ...events.map((event) =>
      eventCard(event, [
        button('Ubah', () => editEvent(event)),
        button('Peserta', () => showParticipants(event)),
        button('Hapus', async () => {
          if (!confirm(`Hapus "${event.name}" beserta ${event.registeredCount} pendaftarannya?`)) return;
          await Api.request('DELETE', `/api/events/${event.id}`);
          resetEventForm();
          await loadManage();
          notify('Event dihapus.');
        }),
      ])
    )
  );
}

async function open(view) {
  show(view);
  if (view === 'events') await loadEvents();
  if (view === 'mine') await loadMine();
  if (view === 'manage') { await loadCategories(); await loadManage(); }
}

const onSubmit = (selector, handler) =>
  $(selector).addEventListener('submit', (event) => {
    event.preventDefault();
    run(() => handler(event.target));
  });

document.querySelectorAll('[data-view]').forEach((node) => node.addEventListener('click', () => run(() => open(node.dataset.view))));
$('#prev').addEventListener('click', () => run(() => { state.page -= 1; return loadEvents(); }));
$('#next').addEventListener('click', () => run(() => { state.page += 1; return loadEvents(); }));
$('#event-reset').addEventListener('click', resetEventForm);
$('#logout').addEventListener('click', () => run(async () => {
  await Api.logout();
  setUser(null);
  document.querySelectorAll('form').forEach((form) => form.reset());
  $('#chat-log').replaceChildren();
  $('#mine-list').replaceChildren();
  $('#participants').replaceChildren();
  await open('events');
}));

onSubmit('#filter', () => { state.page = 1; return loadEvents(); });
onSubmit('#login-form', async (form) => {
  setUser(await Api.login(formData(form)));
  form.reset();
  await open(state.user.role === 'admin' ? 'manage' : 'events');
});
onSubmit('#register-form', async (form) => {
  await Api.request('POST', '/api/auth/register', formData(form));
  form.reset();
  notify('Akun dibuat. Silakan masuk.');
});
onSubmit('#registration-form', async (form) => {
  const { id, eventId } = state.registration;
  if (id) await Api.request('PUT', `/api/registrations/${id}`, formData(form));
  else await Api.request('POST', `/api/events/${eventId}/registrations`, formData(form));
  await open('mine');
  notify('Pendaftaran disimpan.');
});
onSubmit('#event-form', async (form) => {
  const body = formData(form);
  body.eventDate = new Date(body.eventDate).toISOString();
  body.quota = Number(body.quota);
  body.categoryId = Number(body.categoryId);
  const editing = state.editingEvent;
  await Api.request(editing ? 'PUT' : 'POST', editing ? `/api/events/${editing}` : '/api/events', body);
  resetEventForm();
  await loadManage();
  notify('Event disimpan.');
});
onSubmit('#category-form', async (form) => {
  await Api.request('POST', '/api/categories', formData(form));
  form.reset();
  await loadCategories();
  notify('Kategori ditambahkan.');
});
onSubmit('#chat-form', async (form) => {
  const { message } = formData(form);
  const send = form.querySelector('button');
  const log = $('#chat-log');
  form.reset();
  send.disabled = true;
  log.append(el('p', `Anda: ${message}`));
  const waiting = el('p', 'Asisten sedang menjawab...');
  log.append(waiting);
  try {
    const { data } = await Api.request('POST', '/api/ai/chat', { message });
    const answer = el('p', `Asisten: ${data.reply}`);
    // Untuk jawaban Gemini, tampilkan juga data asli event agar bisa dicocokkan.
    if (data.source === 'gemini' && data.events.length) {
      const details = data.events.map((e) => `- ${e.name}: ${formatDate(e.eventDate)}, ${e.location}, sisa kuota ${e.remainingQuota}`);
      answer.textContent += `\n\nData event:\n${details.join('\n')}`;
    }
    answer.append(el('small', data.source === 'gemini' ? ' (Gemini)' : ' (asisten bawaan)'));
    log.append(answer);
  } finally {
    waiting.remove();
    send.disabled = false;
  }
});

run(async () => {
  setUser(await Api.refresh());
  await loadCategories();
  await loadEvents();
});
