/*
 * Prototype : toutes les données (comptes, réservations) sont stockées dans le
 * navigateur (localStorage). C'est suffisant pour tester le parcours, mais pour
 * un vrai site en ligne il faudra un serveur + une base de données, sinon chaque
 * visiteur ne voit que ses propres données et Lucas ne reçoit rien.
 */

// Active les animations d'apparition (sans JS, tout reste visible).
document.documentElement.classList.add("js");

const CONFIG = {
  // Code d'accès à l'espace admin du prototype. À remplacer par une vraie
  // authentification côté serveur avant la mise en ligne.
  adminCode: "lucas-admin",
  daysAhead: 60,
  // Rendez-vous devis : 30 min, du lundi au samedi
  devisHours: ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00", "17:00", "18:00"],
  devisDays: [1, 2, 3, 4, 5, 6],
  // Régie : une seule prestation par jour (déplacement sur place), 7j/7
  regieHours: ["12:00", "14:00", "16:00", "18:00", "20:00", "21:00"],
};

const JOURNAL = [
  {
    date: "2026-11-28",
    title: "Pourquoi deux métiers ?",
    text: "On me demande souvent comment on passe du volant d'un poids lourd au code et à la console de mixage. Ici, je raconte ce qui m'a poussé à changer de route.",
    tag: "Exemple à personnaliser",
  },
  {
    date: "2026-11-15",
    title: "Ce que le commerce m'a appris",
    text: "Bac pro vente, BTS technico-commercial : avant d'écrire une ligne de code, j'écoute. Comprendre le besoin, c'est déjà la moitié du travail.",
    tag: "Exemple à personnaliser",
  },
  {
    date: "2026-11-02",
    title: "Les coulisses d'un live",
    text: "Installer le matériel, régler les micros, équilibrer la musique et les alertes… Ce qui se passe hors caméra pendant un stream.",
    tag: "Exemple à personnaliser",
  },
];

// Formules de création de site selon le budget. Contenus proposés par défaut :
// Lucas peut ajuster les fourchettes et ce qui est inclus ici, tout le site suit.
const WEB_PACKS = [
  {
    id: "essentiel",
    name: "Essentiel",
    budget: "Moins de 500 €",
    tagline: "Être présent en ligne, rapidement",
    features: ["Site d'une seule page", "Adapté au téléphone", "Formulaire de contact", "Liens vers vos réseaux sociaux", "Mise en ligne incluse"],
  },
  {
    id: "pro",
    name: "Pro",
    budget: "500 – 1 500 €",
    tagline: "Le site vitrine complet",
    popular: true,
    features: ["Jusqu'à 5 pages", "Design personnalisé à votre image", "Référencement Google de base", "Google Maps et réseaux sociaux intégrés", "1 mois de suivi après la mise en ligne"],
  },
  {
    id: "premium",
    name: "Premium",
    budget: "1 500 – 3 000 €",
    tagline: "Un site qui travaille pour vous",
    features: ["Jusqu'à 10 pages", "Réservation en ligne ou espace client", "Actualités que vous modifiez vous-même", "Référencement Google avancé", "3 mois de suivi"],
  },
  {
    id: "surmesure",
    name: "Sur-mesure",
    budget: "Plus de 3 000 €",
    tagline: "Boutique et fonctionnalités spécifiques",
    features: ["Boutique en ligne avec paiement", "Fonctionnalités développées pour vous", "Connexion à vos outils (Twitch, YouTube…)", "Formation à l'utilisation du site", "6 mois de maintenance"],
  },
];
const PACK_UNSURE = { id: "unsure", name: "Je ne sais pas encore", budget: "À définir ensemble" };

const WEB_OPTIONS = [
  "Nom de domaine + hébergement (1 an)",
  "Création de logo",
  "Rédaction des textes",
  "Maintenance mensuelle",
  "Overlays et visuels de stream",
  "Version anglaise du site",
];

// ---------- Stockage ----------
const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.error(`Lecture impossible de ${key}`, err);
      return fallback;
    }
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  },
};
const getUsers = () => store.get("lt_users", []);
const getBookings = () => store.get("lt_bookings", []);
const saveBookings = (b) => store.set("lt_bookings", b);
const getSession = () => store.get("lt_session", null);

async function hashPassword(password, email) {
  if (!window.crypto?.subtle) {
    throw new Error("Le chiffrement n'est pas disponible dans ce navigateur.");
  }
  const data = new TextEncoder().encode(`${email.toLowerCase()}::${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- Utilitaires ----------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
}

function escapeHtml(str = "") {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const isoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function formatDate(iso, opts = { weekday: "long", day: "numeric", month: "long" }) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", opts);
}

const STATUS = {
  pending: { label: "En attente", cls: "badge-pending" },
  confirmed: { label: "Confirmée", cls: "badge-confirmed" },
  cancelled: { label: "Annulée", cls: "badge-cancelled" },
};
const TYPE_LABEL = { devis: "Rendez-vous devis site web", regie: "Régie stream à domicile" };

// ---------- Formules et options ----------
function findPack(id) {
  return WEB_PACKS.find((p) => p.id === id) || PACK_UNSURE;
}

function renderPacks() {
  $("#packs-showcase").innerHTML = WEB_PACKS.map(
    (p) => `
    <article class="pack ${p.popular ? "pack-popular" : ""}">
      ${p.popular ? '<span class="pack-flag">Le plus demandé</span>' : ""}
      <h3>${escapeHtml(p.name)}</h3>
      <p class="pack-budget">${escapeHtml(p.budget)}</p>
      <p class="pack-tagline">${escapeHtml(p.tagline)}</p>
      <ul>${p.features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>
      <a href="#reserver" class="btn ${p.popular ? "btn-violet" : "btn-outline"}" data-preset="devis" data-pack="${p.id}">Choisir ${escapeHtml(p.name)}</a>
    </article>`
  ).join("");

  $("#options-showcase").innerHTML = WEB_OPTIONS.map((o) => `<li>${escapeHtml(o)}</li>`).join("");

  $("#pack-picker").innerHTML = [PACK_UNSURE, ...WEB_PACKS]
    .map(
      (p) => `
      <label class="pack-choice">
        <input type="radio" name="pack" value="${p.id}" ${p.id === PACK_UNSURE.id ? "checked" : ""} />
        <span><strong>${escapeHtml(p.budget)}</strong><small>${escapeHtml(p.name)}</small></span>
      </label>`
    )
    .join("");

  $("#options-picker").innerHTML = WEB_OPTIONS.map(
    (o) => `<label class="option-choice"><input type="checkbox" name="options" value="${escapeHtml(o)}" /> ${escapeHtml(o)}</label>`
  ).join("");

  renderPackPreview();
}

// Montre au client ce dont il bénéficie avec le budget choisi.
function renderPackPreview() {
  const id = $('input[name="pack"]:checked')?.value;
  const pack = findPack(id);
  $("#pack-preview").innerHTML =
    pack === PACK_UNSURE
      ? "<p>Pas de souci : on définit ensemble le budget pendant le rendez-vous.</p>"
      : `<p class="preview-title">Avec la formule <strong>${escapeHtml(pack.name)}</strong>, vous bénéficiez de :</p>
         <ul>${pack.features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>`;
}

// ---------- Journal ----------
function renderJournal() {
  $("#journal-list").innerHTML = JOURNAL.map(
    (e) => `
    <article class="card entry">
      <time datetime="${e.date}">${formatDate(e.date, { day: "numeric", month: "long", year: "numeric" })}</time>
      <h3>${escapeHtml(e.title)}</h3>
      <p>${escapeHtml(e.text)}</p>
      <span class="tag">${escapeHtml(e.tag)}</span>
    </article>`
  ).join("");
}

// ---------- Authentification ----------
function currentUser() {
  const session = getSession();
  if (!session || session.role !== "client") return null;
  return getUsers().find((u) => u.email === session.email) || null;
}
const isAdmin = () => getSession()?.role === "admin";

function setupAuth() {
  $$(".tab").forEach((tab) =>
    tab.addEventListener("click", () => {
      $$(".tab").forEach((t) => t.classList.toggle("active", t === tab));
      $("#login-form").classList.toggle("hidden", tab.dataset.tab !== "login");
      $("#signup-form").classList.toggle("hidden", tab.dataset.tab !== "signup");
    })
  );

  $("#signup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const err = $(".form-error", form);
    const data = Object.fromEntries(new FormData(form));
    data.email = data.email.trim().toLowerCase();

    if (!data.firstName.trim() || !data.lastName.trim()) return (err.textContent = "Prénom et nom sont obligatoires.");
    if (!data.country) return (err.textContent = "Sélectionnez votre pays.");
    if (!/^\S+@\S+\.\S+$/.test(data.email)) return (err.textContent = "Adresse e-mail invalide.");
    if (data.password.length < 8) return (err.textContent = "Le mot de passe doit faire au moins 8 caractères.");

    const users = getUsers();
    if (users.some((u) => u.email === data.email)) return (err.textContent = "Un compte existe déjà avec cet e-mail.");

    try {
      const passwordHash = await hashPassword(data.password, data.email);
      users.push({
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email: data.email,
        country: data.country,
        phone: data.phone.trim(),
        handle: data.handle.trim(),
        passwordHash,
        createdAt: new Date().toISOString(),
      });
      store.set("lt_users", users);
      store.set("lt_session", { role: "client", email: data.email });
      form.reset();
      err.textContent = "";
      toast(`Bienvenue ${data.firstName} ! Votre compte est créé.`);
      refreshUI();
      location.hash = "#reserver";
    } catch (ex) {
      err.textContent = ex.message;
    }
  });

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const err = $(".form-error", form);
    const { email, password } = Object.fromEntries(new FormData(form));
    const user = getUsers().find((u) => u.email === email.trim().toLowerCase());
    try {
      if (!user || user.passwordHash !== (await hashPassword(password, user.email))) {
        err.textContent = "E-mail ou mot de passe incorrect.";
        return;
      }
      store.set("lt_session", { role: "client", email: user.email });
      form.reset();
      err.textContent = "";
      toast(`Content de vous revoir, ${user.firstName} !`);
      refreshUI();
    } catch (ex) {
      err.textContent = ex.message;
    }
  });

  $("#logout").addEventListener("click", () => {
    localStorage.removeItem("lt_session");
    toast("Vous êtes déconnecté.");
    refreshUI();
  });

  $("#admin-open").addEventListener("click", () => {
    const code = prompt("Code d'accès administrateur :");
    if (code === null) return;
    if (code === CONFIG.adminCode) {
      store.set("lt_session", { role: "admin" });
      refreshUI();
      location.hash = "#espace";
    } else {
      toast("Code incorrect.");
    }
  });

  $("#admin-logout").addEventListener("click", () => {
    localStorage.removeItem("lt_session");
    refreshUI();
  });
}

// ---------- Réservation : calendrier mensuel XXL ----------
const selection = { date: null, time: null };
const today = new Date();
const firstBookable = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
const lastBookable = new Date(today.getFullYear(), today.getMonth(), today.getDate() + CONFIG.daysAhead);
const view = { year: firstBookable.getFullYear(), month: firstBookable.getMonth() };

function selectedType() {
  return $('input[name="type"]:checked').value;
}

function activeBookings() {
  return getBookings().filter((b) => b.status !== "cancelled");
}

function hoursFor(type) {
  return type === "devis" ? CONFIG.devisHours : CONFIG.regieHours;
}

function isOpenDay(date, type) {
  const days = type === "devis" ? CONFIG.devisDays : [0, 1, 2, 3, 4, 5, 6];
  return days.includes(date.getDay());
}

// Une régie bloque toute la journée ; un rendez-vous devis bloque son créneau.
function isSlotAvailable(iso, time, type) {
  const taken = activeBookings().filter((b) => b.date === iso);
  if (type === "regie") return !taken.some((b) => b.type === "regie");
  return !taken.some((b) => b.type === "devis" && b.time === time);
}

function freeSlotCount(iso, type) {
  if (type === "regie") return isSlotAvailable(iso, null, type) ? 1 : 0;
  return CONFIG.devisHours.filter((h) => isSlotAvailable(iso, h, type)).length;
}

const monthIndex = (y, m) => y * 12 + m;

function renderCalendar() {
  const type = selectedType();
  const first = new Date(view.year, view.month, 1);
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7; // semaine commençant le lundi
  const todayIso = isoDate(today);

  $("#cal-title").textContent = first.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
  const current = monthIndex(view.year, view.month);
  $("#cal-prev").disabled = current <= monthIndex(firstBookable.getFullYear(), firstBookable.getMonth());
  $("#cal-next").disabled = current >= monthIndex(lastBookable.getFullYear(), lastBookable.getMonth());

  let html = '<div class="cal-empty"></div>'.repeat(offset);
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(view.year, view.month, day);
    const iso = isoDate(date);
    let state;
    let info;
    if (date < firstBookable || date > lastBookable) {
      state = "past";
      info = "";
    } else if (!isOpenDay(date, type)) {
      state = "closed";
      info = "Fermé";
    } else {
      const free = freeSlotCount(iso, type);
      state = free > 0 ? "free" : "full";
      info = free === 0 ? "Complet" : type === "regie" ? "Disponible" : `${free} créneau${free > 1 ? "x" : ""}`;
    }
    const classes = ["cal-day", state, iso === todayIso ? "today" : "", iso === selection.date ? "selected" : ""].join(" ");
    const label = `${date.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}${info ? ` : ${info}` : ""}`;
    html += `<button type="button" class="${classes}" data-date="${iso}" ${state === "free" ? "" : "disabled"} aria-label="${label}">
      <span class="num">${day}</span><span class="info">${info}</span>
    </button>`;
  }
  $("#cal-grid").innerHTML = html;

  $$("#cal-grid .cal-day.free").forEach((btn) =>
    btn.addEventListener("click", () => {
      selection.date = btn.dataset.date;
      selection.time = null;
      renderCalendar();
      renderSlots();
    })
  );
}

function renderSlots() {
  const type = selectedType();
  if (!selection.date) {
    $("#selected-day").textContent = "Aucun jour sélectionné";
    $("#slots").innerHTML = '<p class="muted">Sélectionnez un jour dans le calendrier.</p>';
    return;
  }
  $("#selected-day").textContent = formatDate(selection.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  $("#slots").innerHTML = hoursFor(type)
    .map((h) => {
      const ok = isSlotAvailable(selection.date, h, type);
      return `<button type="button" class="slot ${selection.time === h ? "active" : ""}" data-time="${h}" ${ok ? "" : "disabled"}>${h}</button>`;
    })
    .join("");
  $$("#slots .slot").forEach((btn) =>
    btn.addEventListener("click", () => {
      selection.time = btn.dataset.time;
      renderSlots();
    })
  );
}

function refreshBooking() {
  renderCalendar();
  renderSlots();
}

function setupBooking() {
  const form = $("#booking-form");

  const applyType = () => {
    const type = selectedType();
    $$(".fields", form).forEach((f) => f.classList.toggle("hidden", f.dataset.for !== type));
    selection.date = null;
    selection.time = null;
    refreshBooking();
  };
  $$('input[name="type"]').forEach((radio) => radio.addEventListener("change", applyType));

  $("#cal-prev").addEventListener("click", () => {
    const d = new Date(view.year, view.month - 1, 1);
    view.year = d.getFullYear();
    view.month = d.getMonth();
    renderCalendar();
  });
  $("#cal-next").addEventListener("click", () => {
    const d = new Date(view.year, view.month + 1, 1);
    view.year = d.getFullYear();
    view.month = d.getMonth();
    renderCalendar();
  });

  // Les boutons des catégories de services présélectionnent le bon type.
  $$("[data-preset]").forEach((link) =>
    link.addEventListener("click", () => {
      const radio = $(`input[name="type"][value="${link.dataset.preset}"]`);
      if (radio && !radio.checked) {
        radio.checked = true;
        applyType();
      }
    })
  );

  // "Choisir cette formule" présélectionne aussi le budget dans le formulaire.
  $$("[data-pack]").forEach((link) =>
    link.addEventListener("click", () => {
      const radio = $(`input[name="pack"][value="${link.dataset.pack}"]`);
      if (radio) radio.checked = true;
      renderPackPreview();
    })
  );
  $("#pack-picker").addEventListener("change", renderPackPreview);

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const err = $("#booking-error");
    const user = currentUser();
    if (!user) return (err.textContent = "Vous devez être connecté pour réserver.");

    const type = selectedType();
    const formData = new FormData(form);
    const data = Object.fromEntries(formData);
    if (!selection.date || !selection.time) return (err.textContent = "Choisissez un jour dans le calendrier, puis une heure.");
    if (type === "regie" && !data.address.trim()) return (err.textContent = "Indiquez l'adresse où se déroulera le live.");
    if (!isSlotAvailable(selection.date, selection.time, type)) {
      refreshBooking();
      return (err.textContent = "Ce créneau vient d'être pris, choisissez-en un autre.");
    }

    const details =
      type === "devis"
        ? {
            siteType: data.siteType,
            pack: data.pack,
            options: formData.getAll("options"),
            meeting: data.meeting,
          }
        : { platform: data.platform, duration: Number(data.duration), address: data.address.trim() };

    const bookings = getBookings();
    bookings.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      userEmail: user.email,
      type,
      date: selection.date,
      time: selection.time,
      details,
      message: data.message.trim(),
      status: "pending",
      createdAt: new Date().toISOString(),
    });
    saveBookings(bookings);

    err.textContent = "";
    form.reset();
    renderPackPreview();
    toast(`Demande envoyée pour le ${formatDate(selection.date)} à ${selection.time}. Je vous confirme vite !`);
    selection.date = null;
    selection.time = null;
    refreshBooking();
    renderDashboard();
    location.hash = "#espace";
  });
}

// ---------- Espaces client et admin ----------
function bookingDetails(b) {
  const d = b.details;
  if (b.type !== "devis") return `${escapeHtml(d.platform)} · ${d.duration} h · ${escapeHtml(d.address)}`;
  const pack = findPack(d.pack);
  const options = d.options?.length ? `<br />Options : ${d.options.map(escapeHtml).join(", ")}` : "";
  return `${escapeHtml(d.siteType)} · Formule ${escapeHtml(pack.name)} (${escapeHtml(pack.budget)}) · ${escapeHtml(d.meeting)}${options}`;
}

function bookingCard(b, { admin }) {
  const status = STATUS[b.status];
  const client = admin ? getUsers().find((u) => u.email === b.userEmail) : null;
  const clientLine = client
    ? `<p class="meta">👤 ${escapeHtml(client.firstName)} ${escapeHtml(client.lastName)}${client.handle ? ` (${escapeHtml(client.handle)})` : ""}${client.country ? ` · ${flagEmoji(client.country)} ${escapeHtml(countryName(client.country))}` : ""} · ${escapeHtml(client.email)}${client.phone ? ` · ${escapeHtml(client.phone)}` : ""}</p>`
    : "";

  let actions = "";
  if (b.status !== "cancelled") {
    if (admin && b.status === "pending") actions += `<button class="btn btn-small btn-son" data-action="confirm" data-id="${b.id}">Confirmer</button>`;
    actions += `<button class="btn btn-small btn-danger" data-action="cancel" data-id="${b.id}">Annuler</button>`;
  }

  return `
    <article class="card booking-item">
      <div>
        <h4>${TYPE_LABEL[b.type]} <span class="badge ${status.cls}">${status.label}</span></h4>
        <p class="meta">📅 ${formatDate(b.date)} à ${b.time}</p>
        <p class="meta">${bookingDetails(b)}</p>
        ${clientLine}
        ${b.message ? `<p class="meta">💬 ${escapeHtml(b.message)}</p>` : ""}
      </div>
      <div class="actions">${actions}</div>
    </article>`;
}

function sortByDate(list) {
  return [...list].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

function renderDashboard() {
  const user = currentUser();
  if (user) {
    $("#dash-name").textContent = user.firstName;
    const mine = sortByDate(getBookings().filter((b) => b.userEmail === user.email));
    $("#my-bookings").innerHTML = mine.length
      ? mine.map((b) => bookingCard(b, { admin: false })).join("")
      : '<p class="muted">Aucune réservation pour le moment.</p>';
  }
  if (isAdmin()) {
    const all = sortByDate(getBookings());
    $("#admin-bookings").innerHTML = all.length
      ? all.map((b) => bookingCard(b, { admin: true })).join("")
      : '<p class="muted">Aucune demande reçue pour le moment.</p>';
  }
}

function setupBookingActions() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const bookings = getBookings();
    const booking = bookings.find((b) => b.id === btn.dataset.id);
    if (!booking) return;

    // Un client ne peut agir que sur ses propres réservations.
    const user = currentUser();
    if (!isAdmin() && (!user || booking.userEmail !== user.email)) return;

    if (btn.dataset.action === "cancel") {
      if (!confirm("Annuler cette réservation ?")) return;
      booking.status = "cancelled";
      toast("Réservation annulée.");
    } else if (btn.dataset.action === "confirm" && isAdmin()) {
      booking.status = "confirmed";
      toast("Réservation confirmée.");
    }
    saveBookings(bookings);
    renderDashboard();
    renderCalendar();
    renderSlots();
  });
}

// ---------- Interface ----------
function refreshUI() {
  const user = currentUser();
  const admin = isAdmin();
  $("#auth").classList.toggle("hidden", Boolean(user || admin));
  $("#dashboard").classList.toggle("hidden", !user);
  $("#admin").classList.toggle("hidden", !admin);
  $("#booking-form").classList.toggle("hidden", !user);
  $("#booking-locked").classList.toggle("hidden", Boolean(user));
  $("#nav-account").textContent = user ? user.firstName : admin ? "Admin" : "Mon espace";
  renderDashboard();
}

function setupNav() {
  const toggle = $(".nav-toggle");
  const links = $(".nav-links");
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  $$("a", links).forEach((a) => a.addEventListener("click", () => links.classList.remove("open")));

  // La barre de navigation devient opaque dès qu'on quitte le haut de page.
  const nav = $(".nav");
  const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 30);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

// ---------- Apparition des blocs au défilement ----------
function setupReveal() {
  const items = $$(".reveal");
  if (!("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }),
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );
  items.forEach((el) => observer.observe(el));
}

// ---------- Pays (inscription) ----------
const COUNTRY_CODES =
  "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(" ");
const FRANCOPHONE_FIRST = ["FR", "BE", "CH", "CA", "LU", "MC", "MA", "DZ", "TN", "SN", "CI"];

const regionNames = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["fr"], { type: "region" }) : null;
function countryName(code) {
  try {
    return regionNames?.of(code) || code;
  } catch {
    return code;
  }
}
function flagEmoji(code) {
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
}

function renderCountrySelect() {
  const select = $("#country-select");
  const option = (code) => `<option value="${code}">${flagEmoji(code)} ${escapeHtml(countryName(code))}</option>`;
  const others = COUNTRY_CODES.filter((c) => !FRANCOPHONE_FIRST.includes(c)).sort((a, b) =>
    countryName(a).localeCompare(countryName(b), "fr")
  );
  select.innerHTML = `
    <optgroup label="Les plus fréquents">${FRANCOPHONE_FIRST.map(option).join("")}</optgroup>
    <optgroup label="Tous les pays">${others.map(option).join("")}</optgroup>`;
  // Présélectionne le pays du navigateur du visiteur (ex. « fr-CA » → Canada).
  const region = (navigator.language || "").split("-")[1]?.toUpperCase();
  select.value = COUNTRY_CODES.includes(region) ? region : "FR";
}

// ---------- Carte du monde et fuseaux horaires ----------
const WORLD_CITIES = [
  { name: "Lille", tz: "Europe/Paris", lon: 3.06, lat: 50.63, home: true },
  { name: "Los Angeles", tz: "America/Los_Angeles", lon: -118.24, lat: 34.05 },
  { name: "Montréal", tz: "America/Toronto", lon: -73.57, lat: 45.5 },
  { name: "São Paulo", tz: "America/Sao_Paulo", lon: -46.63, lat: -23.55 },
  { name: "Dakar", tz: "Africa/Dakar", lon: -17.47, lat: 14.69 },
  { name: "Dubaï", tz: "Asia/Dubai", lon: 55.27, lat: 25.2 },
  { name: "Tokyo", tz: "Asia/Tokyo", lon: 139.69, lat: 35.69 },
  { name: "Sydney", tz: "Australia/Sydney", lon: 151.21, lat: -33.87 },
];
// Contours des continents (Natural Earth, domaine public) servis par le CDN jsDelivr.
const LAND_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json";
const MAP_TOP = 6; // latitude 84° N
const MAP_HEIGHT = 142; // jusqu'à 58° S (on coupe l'Antarctique)

// Projection équirectangulaire : 1 unité = 1 degré.
const project = (lon, lat) => [lon + 180, 90 - lat];

// Décode un fichier TopoJSON en polygones [anneaux [points [lon, lat]]].
function topoToPolygons(topo) {
  const t = topo.transform;
  const arcs = topo.arcs.map((arc) => {
    if (!t) return arc;
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * t.scale[0] + t.translate[0], y * t.scale[1] + t.translate[1]];
    });
  });
  const ring = (indexes) => {
    const points = [];
    indexes.forEach((i) => {
      const arc = i >= 0 ? arcs[i] : arcs[~i].slice().reverse();
      arc.forEach((p, k) => {
        if (k > 0 || points.length === 0) points.push(p);
      });
    });
    return points;
  };
  const land = topo.objects.land;
  const geometries = land.type === "GeometryCollection" ? land.geometries : [land];
  const polygons = [];
  geometries.forEach((g) => {
    if (g.type === "Polygon") polygons.push(g.arcs.map(ring));
    else if (g.type === "MultiPolygon") g.arcs.forEach((p) => polygons.push(p.map(ring)));
  });
  return polygons;
}

// Transforme les terres en grille de points (style « carte en pointillés »).
function landDots(polygons, step = 2) {
  const scale = 4;
  const canvas = document.createElement("canvas");
  canvas.width = 360 * scale;
  canvas.height = 180 * scale;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  polygons.forEach((rings) => {
    ctx.beginPath();
    rings.forEach((points) =>
      points.forEach(([lon, lat], k) => {
        const [x, y] = project(lon, lat);
        k === 0 ? ctx.moveTo(x * scale, y * scale) : ctx.lineTo(x * scale, y * scale);
      })
    );
    ctx.fill("evenodd");
  });
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const dots = [];
  for (let y = MAP_TOP + step / 2; y < MAP_TOP + MAP_HEIGHT; y += step) {
    for (let x = step / 2; x < 360; x += step) {
      const alpha = pixels[(Math.round(y * scale) * canvas.width + Math.round(x * scale)) * 4 + 3];
      if (alpha > 0) dots.push(`<circle class="land" cx="${x}" cy="${y}" r=".72"/>`);
    }
  }
  return dots.join("");
}

function cityLayer() {
  const home = WORLD_CITIES.find((c) => c.home);
  const [hx, hy] = project(home.lon, home.lat);
  let arcs = "";
  let points = "";
  WORLD_CITIES.forEach((city, i) => {
    const [x, y] = project(city.lon, city.lat);
    if (!city.home) {
      // Courbe qui s'élève au-dessus du trajet direct, comme une trajectoire de vol.
      const lift = Math.hypot(x - hx, y - hy) * 0.28;
      const cx = (x + hx) / 2;
      const cy = Math.min(y, hy) - lift;
      arcs += `<path class="arc" d="M${hx},${hy} Q${cx},${cy} ${x},${y}" style="animation-delay:${-i * 0.5}s"/>`;
    }
    const cls = city.home ? "home" : "city";
    const anchorEnd = city.lon > 120;
    points += `
      <circle class="city-ring ${city.home ? "home-ring" : ""}" cx="${x}" cy="${y}" r="1.6" style="animation-delay:${i * 0.3}s"/>
      <circle class="${cls}" cx="${x}" cy="${y}" r="${city.home ? 1.6 : 1.2}"/>
      <text x="${anchorEnd ? x - 2.6 : x + 2.6}" y="${y + 1.1}" text-anchor="${anchorEnd ? "end" : "start"}">${escapeHtml(city.name)}</text>`;
  });
  return `
    <defs>
      <linearGradient id="arc-gradient" x1="0" x2="1">
        <stop offset="0" stop-color="#8fdcb4"/><stop offset="1" stop-color="#a585f5"/>
      </linearGradient>
    </defs>
    <g>${arcs}</g><g>${points}</g>`;
}

async function renderWorldMap() {
  const host = $("#world-map");
  const svgOpen = `<svg viewBox="0 ${MAP_TOP} 360 ${MAP_HEIGHT}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">`;
  try {
    const res = await fetch(LAND_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const dots = landDots(topoToPolygons(await res.json()));
    host.innerHTML = `${svgOpen}<g>${dots}</g>${cityLayer()}</svg>`;
  } catch (err) {
    // Sans le fond de carte (hors connexion…), on garde au moins les villes et les liaisons.
    console.error("Impossible de charger la carte du monde :", err);
    host.innerHTML = `${svgOpen}${cityLayer()}</svg>`;
  }
}

// Décalage (en minutes) d'un fuseau horaire par rapport à UTC, à une date donnée.
function tzOffsetMinutes(timeZone, date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value])
  );
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  return Math.round((asUtc - date.getTime()) / 60000);
}

function formatDiff(minutes) {
  if (minutes === 0) return "Même heure qu'à Lille";
  const sign = minutes > 0 ? "+" : "−";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${sign}${h} h${m ? String(m).padStart(2, "0") : ""} par rapport à Lille`;
}

function renderClocks() {
  const now = new Date();
  const lilleOffset = tzOffsetMinutes("Europe/Paris", now);
  $("#world-clocks").innerHTML = WORLD_CITIES.map((city) => {
    const time = now.toLocaleTimeString("fr-FR", { timeZone: city.tz, hour: "2-digit", minute: "2-digit" });
    const diff = city.home ? "Mon fuseau horaire" : formatDiff(tzOffsetMinutes(city.tz, now) - lilleOffset);
    return `<div class="clock ${city.home ? "home-clock" : ""}">
      <div class="city-name">${escapeHtml(city.name)}</div>
      <div class="time">${time}</div>
      <div class="offset">${diff}</div>
    </div>`;
  }).join("");

  // Rappelle au visiteur étranger que les créneaux sont à l'heure de Lille.
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const localDiff = tzOffsetMinutes(localTz, now) - lilleOffset;
  $(".tz-note").textContent = localDiff === 0 ? "(heure de Lille)" : `(heure de Lille · chez vous : ${formatDiff(localDiff).replace(" par rapport à Lille", "")})`;
}

document.addEventListener("DOMContentLoaded", () => {
  $("#year").textContent = new Date().getFullYear();
  renderJournal();
  renderPacks(); // avant setupBooking : ses boutons reçoivent les écouteurs
  renderCountrySelect();
  renderClocks();
  setInterval(renderClocks, 15000);
  renderWorldMap();
  setupNav();
  setupReveal();
  setupAuth();
  setupBooking();
  setupBookingActions();
  renderCalendar();
  renderSlots();
  refreshUI();
});
