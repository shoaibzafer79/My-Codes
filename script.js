const equipment = [
  { name: "Treadmill", category: "cardio", icon: "🏃", description: "Walking, running and interval training." },
  { name: "Elliptical trainer", category: "cardio", icon: "🚴", description: "Low-impact cardio for a full-body workout." },
  { name: "Stationary bike", category: "cardio", icon: "🚲", description: "Steady rides, sprints and warm-ups." },
  { name: "Rowing machine", category: "cardio", icon: "🚣", description: "A powerful, full-body cardio movement." },
  { name: "Squat rack", category: "strength", icon: "▥", description: "A stable setup for squats and barbell lifts." },
  { name: "Smith machine", category: "strength", icon: "▤", description: "Guided bar path for controlled strength work." },
  { name: "Leg press", category: "strength", icon: "◩", description: "Build lower-body strength with a supported press." },
  { name: "Lat pulldown", category: "strength", icon: "↟", description: "Train your upper back and arms with a cable." },
  { name: "Seated cable row", category: "strength", icon: "⇠", description: "A supported pull for your back and shoulders." },
  { name: "Machine chest press", category: "strength", icon: "⇢", description: "A guided push to train your chest and triceps." },
  { name: "Dumbbells", category: "free-weights", icon: "⚒", description: "Versatile weights for single- or double-arm lifts." },
  { name: "Kettlebells", category: "free-weights", icon: "◉", description: "Free weights for swings, carries and strength work." }
];

const exerciseGuides = {
  squat: {
    name: "BARBELL BACK SQUAT",
    cues: [
      "Set your feet about shoulder-width apart and brace your core.",
      "Send your hips back and bend your knees, keeping your chest lifted.",
      "Drive through your whole foot to stand tall. Keep the movement controlled."
    ],
    description: "A line illustration repeats a controlled squat movement."
  },
  pulldown: {
    name: "LAT PULLDOWN",
    cues: [
      "Sit tall with your thighs secured and take a comfortable overhand grip.",
      "Pull the bar toward your upper chest, leading with your elbows.",
      "Return the bar slowly until your arms are extended without shrugging."
    ],
    description: "A line illustration demonstrates a controlled lat pulldown."
  },
  "chest-press": {
    name: "MACHINE CHEST PRESS",
    cues: [
      "Adjust the seat so the handles line up around mid-chest.",
      "Keep your back supported and press the handles forward smoothly.",
      "Bend your elbows to return with control; avoid locking them out."
    ],
    description: "A line illustration demonstrates a controlled machine chest press."
  },
  "leg-press": {
    name: "LEG PRESS",
    cues: [
      "Set your feet about shoulder-width apart on the platform.",
      "Lower the platform until your knees are comfortably bent.",
      "Press through your feet to extend your legs without locking your knees."
    ],
    description: "A line illustration demonstrates a controlled leg press."
  }
};

const storageKey = "form-foundry-workout-log";
const equipmentGrid = document.querySelector("#equipment-grid");
const searchInput = document.querySelector("#equipment-search");
const equipmentCount = document.querySelector("#equipment-count");
const emptyEquipment = document.querySelector("#equipment-empty");
const filterButtons = [...document.querySelectorAll(".filter-chip")];
const exerciseSelect = document.querySelector("#exercise-select");
const formCues = document.querySelector("#form-cues");
const demoStage = document.querySelector("#demo-stage");
const demoExerciseName = document.querySelector("#demo-exercise-name");
const workoutForm = document.querySelector("#workout-form");
const historyBody = document.querySelector("#history-body");
const historyEmpty = document.querySelector("#history-empty");
const historyFilter = document.querySelector("#history-filter");
const formFeedback = document.querySelector("#form-feedback");
const registrationForm = document.querySelector("#registration-form");
const registrationFeedback = document.querySelector("#registration-feedback");
const ownerLoginForm = document.querySelector("#owner-login-form");
const ownerFeedback = document.querySelector("#owner-feedback");
const ownerDashboard = document.querySelector("#owner-dashboard");
const ownerDashboardFeedback = document.querySelector("#owner-dashboard-feedback");
const registrationList = document.querySelector("#registration-list");
const ownerEmpty = document.querySelector("#owner-empty");
const ownerLoginButton = ownerLoginForm.querySelector('button[type="submit"]');
const ownerRefreshButton = document.querySelector("#owner-refresh");
const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector("#primary-nav");
let activeCategory = "all";

function renderEquipment() {
  const searchTerm = searchInput.value.trim().toLowerCase();
  const visibleEquipment = equipment.filter((item) => {
    const matchesCategory = activeCategory === "all" || item.category === activeCategory;
    const matchesSearch = `${item.name} ${item.description} ${item.category}`.toLowerCase().includes(searchTerm);
    return matchesCategory && matchesSearch;
  });

  equipmentGrid.innerHTML = visibleEquipment.map((item) => `
    <article class="equipment-card">
      <div class="equipment-card-top">
        <span class="equipment-icon" aria-hidden="true">${item.icon}</span>
        <span class="equipment-tag">${item.category.replace("-", " ")}</span>
      </div>
      <h3>${item.name}</h3>
      <p>${item.description}</p>
      <a class="guide-link" href="#movement" data-guide="${item.name}">Explore movement guide <span aria-hidden="true">↗</span></a>
    </article>
  `).join("");
  equipmentCount.textContent = `${visibleEquipment.length} ${visibleEquipment.length === 1 ? "piece" : "pieces"} of equipment`;
  emptyEquipment.hidden = visibleEquipment.length !== 0;
}

function updateExerciseGuide() {
  const guide = exerciseGuides[exerciseSelect.value];
  demoStage.dataset.movement = exerciseSelect.value;
  demoExerciseName.textContent = guide.name;
  document.querySelector("#figure-desc").textContent = guide.description;
  formCues.innerHTML = guide.cues.map((cue, index) => `
    <li><span>${String(index + 1).padStart(2, "0")}</span><p>${cue}</p></li>
  `).join("");
}

function readEntries() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error("Workout data is not a list.");
    return parsed.filter((entry) =>
      entry && typeof entry.id === "string" &&
      typeof entry.exercise === "string" &&
      Number.isFinite(entry.weight) && Number.isFinite(entry.reps) &&
      Number.isFinite(entry.sets) && typeof entry.date === "string"
    );
  } catch (error) {
    console.error("Could not read the workout log from this browser.", error);
    formFeedback.textContent = "Could not load saved workouts. Check browser storage settings.";
    return [];
  }
}

function saveEntries(entries) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(entries));
    return true;
  } catch (error) {
    console.error("Could not save the workout log in this browser.", error);
    formFeedback.textContent = "Workout not saved. Check that browser storage is available.";
    return false;
  }
}

function formatDate(dateString) {
  const date = new Date(`${dateString}T12:00:00`);
  if (Number.isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function getLocalDateString() {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 10);
}

function renderHistory() {
  const entries = readEntries().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const selectedExercise = historyFilter.value;
  const visibleEntries = selectedExercise === "all" ? entries : entries.filter((entry) => entry.exercise === selectedExercise);
  const exercises = [...new Set(entries.map((entry) => entry.exercise))].sort((a, b) => a.localeCompare(b));
  const previousFilter = historyFilter.value;
  historyFilter.innerHTML = `<option value="all">All exercises</option>${exercises.map((name) =>
    `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`
  ).join("")}`;
  if (exercises.includes(previousFilter)) historyFilter.value = previousFilter;

  document.querySelector("#session-count").textContent = entries.length;
  const topEntry = entries.reduce((best, entry) => !best || entry.weight > best.weight ? entry : best, null);
  document.querySelector("#top-weight").textContent = topEntry ? `${topEntry.weight} kg` : "—";
  document.querySelector("#top-weight-exercise").textContent = topEntry ? topEntry.exercise : "log your first set";
  const latestEntry = entries[0];
  document.querySelector("#latest-set").textContent = latestEntry ? `${latestEntry.weight} kg × ${latestEntry.reps}` : "—";
  document.querySelector("#latest-date").textContent = latestEntry ? formatDate(latestEntry.date) : "waiting on you";

  historyBody.innerHTML = visibleEntries.slice(0, 12).map((entry) => `
    <tr>
      <td>${escapeHtml(entry.exercise)}</td>
      <td>${escapeHtml(formatDate(entry.date))}</td>
      <td>${entry.weight} kg</td>
      <td>${entry.sets} × ${entry.reps}</td>
      <td><button class="delete-entry" type="button" data-delete="${escapeHtml(entry.id)}" aria-label="Delete ${escapeHtml(entry.exercise)} workout on ${escapeHtml(formatDate(entry.date))}">×</button></td>
    </tr>
  `).join("");
  historyEmpty.hidden = visibleEntries.length !== 0;
  historyBody.closest("table").hidden = visibleEntries.length === 0;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function populateHistoryFilter() {
  const entries = readEntries();
  const exercises = [...new Set(entries.map((entry) => entry.exercise))].sort((a, b) => a.localeCompare(b));
  historyFilter.innerHTML = `<option value="all">All exercises</option>${exercises.map((name) =>
    `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`
  ).join("")}`;
}

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeCategory = button.dataset.category;
    filterButtons.forEach((filter) => {
      const active = filter === button;
      filter.classList.toggle("is-active", active);
      filter.setAttribute("aria-pressed", String(active));
    });
    renderEquipment();
  });
});

searchInput.addEventListener("input", renderEquipment);
exerciseSelect.addEventListener("change", updateExerciseGuide);

equipmentGrid.addEventListener("click", (event) => {
  const link = event.target.closest("[data-guide]");
  if (!link) return;
  const guideByEquipment = {
    "Squat rack": "squat",
    "Smith machine": "squat",
    "Leg press": "leg-press",
    "Lat pulldown": "pulldown",
    "Seated cable row": "pulldown",
    "Machine chest press": "chest-press"
  };
  const guide = guideByEquipment[link.dataset.guide];
  if (guide) {
    exerciseSelect.value = guide;
    updateExerciseGuide();
  }
});

workoutForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!workoutForm.reportValidity()) return;
  const formData = new FormData(workoutForm);
  const entry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    exercise: formData.get("exercise").trim(),
    weight: Number(formData.get("weight")),
    reps: Number(formData.get("reps")),
    sets: Number(formData.get("sets")),
    date: formData.get("date")
  };
  if (![entry.weight, entry.reps, entry.sets].every(Number.isFinite) || !entry.date || !entry.exercise) {
    formFeedback.textContent = "Please enter a valid exercise, date, weight and rep count.";
    return;
  }
  const entries = readEntries();
  if (!saveEntries([...entries, entry])) return;
  formFeedback.textContent = "Workout saved. Nice work!";
  workoutForm.reset();
  document.querySelector("#log-sets").value = "3";
  document.querySelector("#log-date").value = getLocalDateString();
  populateHistoryFilter();
  renderHistory();
});

historyFilter.addEventListener("change", renderHistory);

historyBody.addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  const entries = readEntries().filter((entry) => entry.id !== button.dataset.delete);
  if (!saveEntries(entries)) return;
  populateHistoryFilter();
  renderHistory();
  formFeedback.textContent = "Workout entry removed.";
});

registrationForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!registrationForm.reportValidity()) return;
  registrationFeedback.classList.remove("is-error");
  registrationFeedback.textContent = "Submitting your registration…";
  const formData = new FormData(registrationForm);
  const submitButton = registrationForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  fetch("/api/registrations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: formData.get("name"),
      email: formData.get("email"),
      phone: formData.get("phone"),
      membership: formData.get("membership"),
      startDate: formData.get("startDate"),
      consent: formData.get("consent") === "on"
    })
  }).then(async (response) => {
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Registration could not be submitted.");
    registrationFeedback.textContent = "Thanks for registering. The gym has received your membership details.";
    registrationForm.reset();
    document.querySelector("#member-start-date").value = getLocalDateString();
  }).catch((error) => {
    console.error("Could not submit the membership registration.", error);
    registrationFeedback.classList.add("is-error");
    registrationFeedback.textContent = error instanceof TypeError
      ? "Could not reach the gym server. Check your connection and try again."
      : error.message;
  }).finally(() => {
    submitButton.disabled = false;
  });
});

async function loadOwnerRegistrations() {
  const response = await fetch("/api/owner/registrations", { credentials: "same-origin" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not load registrations.");
  const entries = result.registrations;
  registrationList.innerHTML = entries.map((entry) => `
    <tr>
      <td>${escapeHtml(entry.name)}</td>
      <td>${escapeHtml(entry.email)}</td>
      <td>${escapeHtml(entry.phone || "—")}</td>
      <td>${escapeHtml(entry.membership)}</td>
      <td>${escapeHtml(entry.startDate)}</td>
      <td>${escapeHtml(new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.createdAt)))}</td>
    </tr>
  `).join("");
  document.querySelector("#registration-count").textContent = entries.length;
  ownerEmpty.hidden = entries.length !== 0;
  registrationList.closest("table").hidden = entries.length === 0;
}

ownerLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!ownerLoginForm.reportValidity()) return;
  ownerFeedback.classList.remove("is-error");
  ownerFeedback.textContent = "Signing in…";
  ownerLoginButton.disabled = true;
  try {
    const response = await fetch("/api/owner/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ password: new FormData(ownerLoginForm).get("password") })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Sign-in failed.");
    await loadOwnerRegistrations();
    ownerLoginForm.hidden = true;
    ownerDashboard.hidden = false;
    ownerFeedback.textContent = "";
    ownerLoginForm.reset();
  } catch (error) {
    console.error("Could not sign in to the owner dashboard.", error);
    ownerFeedback.classList.add("is-error");
    ownerFeedback.textContent = error instanceof TypeError
      ? "Could not reach the gym server. Start the server and try again."
      : error.message;
  } finally {
    ownerLoginButton.disabled = false;
  }
});

ownerRefreshButton.addEventListener("click", async () => {
  ownerDashboardFeedback.classList.remove("is-error");
  ownerDashboardFeedback.textContent = "Refreshing registrations…";
  ownerRefreshButton.disabled = true;
  try {
    await loadOwnerRegistrations();
    ownerDashboardFeedback.textContent = "Registration list is up to date.";
  } catch (error) {
    console.error("Could not refresh the owner registration list.", error);
    ownerDashboardFeedback.classList.add("is-error");
    ownerDashboardFeedback.textContent = error instanceof TypeError
      ? "Could not reach the gym server. Check your connection and try again."
      : error.message;
  } finally {
    ownerRefreshButton.disabled = false;
  }
});

document.querySelector("#owner-logout").addEventListener("click", async () => {
  ownerFeedback.classList.remove("is-error");
  try {
    const response = await fetch("/api/owner/logout", { method: "POST", credentials: "same-origin" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not sign out.");
    ownerDashboard.hidden = true;
    ownerLoginForm.hidden = false;
    ownerFeedback.textContent = "You are signed out.";
  } catch (error) {
    console.error("Could not sign out of the owner dashboard.", error);
    ownerFeedback.classList.add("is-error");
    ownerFeedback.textContent = error instanceof TypeError
      ? "Could not reach the gym server. Your session has not been confirmed as closed."
      : error.message;
  }
});

menuToggle.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
  menuToggle.setAttribute("aria-label", isOpen ? "Open navigation" : "Close navigation");
  primaryNav.classList.toggle("is-open", !isOpen);
});

primaryNav.addEventListener("click", (event) => {
  if (event.target.closest("a")) {
    primaryNav.classList.remove("is-open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation");
  }
});

document.querySelector("#log-date").value = getLocalDateString();
document.querySelector("#member-start-date").value = getLocalDateString();
renderEquipment();
updateExerciseGuide();
populateHistoryFilter();
renderHistory();
