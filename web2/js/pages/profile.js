// Profilen: velkomst (opret profil, log ind eller fortsæt som gæst), listen af League-konti
// nederst i menuen (skift, fjern, flyt rundt) og profil-kortet under Indstillinger.
//
// Al logik ligger i userprofile.py; siden sender {do: ...} til /api/profile og får profilen
// tilbage. Fejl kommer som korte koder, der oversættes her.

async function profileDo(data) {
  try {
    const r = await fetch("/api/profile", { method: "POST", headers: { "X-Token": TOKEN }, body: JSON.stringify(data) });
    if (!r.ok) return { error: "offline" };
    const out = await r.json();
    if (S && out.profile) { S.profile = out.profile; lastJson = ""; }
    return out;
  } catch { return { error: "offline" }; }
}

const profileError = code => ({
  email: T("Skriv en gyldig e-mailadresse.", "Enter a valid email address."),
  password: T("Adgangskoden skal være mindst 8 tegn.", "The password must be at least 8 characters."),
  name: T("Brugernavnet skal være 3-20 tegn: bogstaver, tal eller _.", "The username must be 3-20 characters: letters, numbers or _."),
  name_taken: T("Det brugernavn er taget. Vælg et andet.", "That username is taken. Choose another."),
  taken: T("Der findes allerede en profil med den e-mail. Log ind i stedet.", "There is already a profile with that email. Sign in instead."),
  wrong: T("Forkert brugernavn, e-mail eller adgangskode.", "Wrong username, email or password."),
  limited: T("For mange forsøg. Vent lidt og prøv igen.", "Too many attempts. Wait a little and try again."),
  nomail: T("Nulstilling på mail er ikke sat op endnu.", "Reset by email is not set up yet."),
  code: T("Koden er forkert eller udløbet.", "The code is wrong or has expired."),
  live: T("Du er logget ind på den konto i League lige nu.", "You are logged into that account in League right now."),
  offline: T("Kunne ikke kontakte serveren. Tjek din forbindelse og prøv igen.", "Could not reach the server. Check your connection and try again."),
}[code] || T("Noget gik galt. Prøv igen.", "Something went wrong. Try again."));

const PICON = {
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>',
  user: '<circle cx="12" cy="8" r="3.600"/><path d="M4.500 20c.6-3.600 3.600-5.600 7.500-5.600s6.900 2 7.500 5.600"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8.500-8.500M16 7l2.500 2.500"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>',
  swap: '<path d="M4 8h14l-3.500-3.500M20 16H6l3.500 3.500"/>',
  pc: '<rect x="3" y="4.500" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.500V20"/>',
  chev: '<path d="m7 14 5-5 5 5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
  grip: '<circle cx="9" cy="6" r="1.300"/><circle cx="15" cy="6" r="1.300"/><circle cx="9" cy="12" r="1.300"/><circle cx="15" cy="12" r="1.300"/><circle cx="9" cy="18" r="1.300"/><circle cx="15" cy="18" r="1.300"/>',
};
const picon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${PICON[name]}</svg>`;
const initial = name => esc((String(name || "?").trim()[0] || "?").toUpperCase());

// ---------------------------------------------------------------- velkomst og login

const wel = { mode: "signup", busy: false, error: "", note: "", values: {} };

// Første gang (ingen profil valgt endnu) åbner velkomsten af sig selv.
function profileGate() {
  const p = S.profile;
  if (!p || p.mode || $("#welcome") || document.body.classList.contains("booting")) return;
  openWelcome(false);
  $("#welcome").classList.add("first");      // kommer frem, mens åbningsskærmen toner ud
}

function openWelcome(closable, mode = "signup") {
  if ($("#welcome")) return;
  closeAccounts();
  Object.assign(wel, { mode, busy: false, error: "", note: "", values: {}, closable });
  const el = document.createElement("div");
  el.id = "welcome";
  const point = (ic, title, text) => `<li><span>${picon(ic)}</span><div><b>${title}</b><small>${text}</small></div></li>`;
  el.innerHTML = `<div class="wel" role="dialog" aria-modal="true">
    ${closable ? `<button class="btn round wel-x" id="wel-x" aria-label="${T("Luk", "Close")}">✕</button>` : ""}
    <div class="wel-side">
      <div class="wel-crest"><img src="img/logo.png" alt=""><i></i></div>
      <h1>${T("Velkommen til", "Welcome to")}<span>ARAM Mastery</span></h1>
      <ul>
        ${point("link", T("Alle dine League-konti ét sted", "All your League accounts in one place"), T("Hver konto du logger ind på i League, kommer selv med på din profil.", "Every account you log into in League joins your profile by itself."))}
        ${point("swap", T("Skift med ét klik", "Switch with one click"), T("Se mastery, kampe og achievements for hver konto – og sortér dem, som du vil.", "See mastery, games and achievements for each account – and sort them the way you like."))}
        ${point("pc", T("Følger dig til en ny computer", "Follows you to a new computer"), T("Log ind, og din profil og dine konti er der med det samme.", "Sign in, and your profile and your accounts are there right away."))}
      </ul>
    </div>
    <div class="wel-main" id="wel-main"></div>
  </div>`;
  document.body.appendChild(el);
  drawWelcome();
  if (closable) {
    $("#wel-x").addEventListener("click", closeWelcome);
    el.addEventListener("mousedown", e => { if (e.target === el) closeWelcome(); });
  }
  document.addEventListener("keydown", welcomeKey, true);
}

function welcomeKey(e) {
  if (e.key !== "Escape" || !$("#welcome")) return;
  e.stopPropagation();
  if (wel.closable) closeWelcome();
}

function closeWelcome() {
  const el = $("#welcome");
  if (el) el.remove();
  document.removeEventListener("keydown", welcomeKey, true);
}

function drawWelcome() {
  const box = $("#wel-main");
  if (!box) return;
  $$("input", box).forEach(i => { wel.values[i.name] = i.value; });
  const v = n => esc(wel.values[n] || "");
  const field = (name, ic, label, type = "text", auto = "off") => `<label class="wel-field"><span>${label}</span>
    <div class="field">${picon(ic)}<input name="${name}" type="${type}" value="${v(name)}" autocomplete="${auto}" spellcheck="false" maxlength="${name === "name" ? 20 : 200}"></div></label>`;
  const m = wel.mode;
  const tabs = m === "signup" || m === "login";
  const submit = { signup: T("Opret profil", "Create profile"), login: T("Log ind", "Sign in"), forgot: T("Send kode", "Send code"), code: T("Gem og log ind", "Save and sign in"),
    verify: T("Bekræft og opret profil", "Confirm and create profile") }[m];
  box.innerHTML = `
    ${tabs ? seg("wel-tabs", [[T("Opret profil", "Create profile"), "signup"], [T("Log ind", "Sign in"), "login"]], m)
      : `<button class="wel-back" id="wel-back">${svg("back")}${m === "verify" ? T("Tilbage", "Back") : T("Tilbage til log ind", "Back to sign in")}</button>`}
    <form id="wel-form" novalidate>
      <h2>${{ signup: T("Opret din profil", "Create your profile"), login: T("Godt at se dig igen", "Good to see you again"),
        forgot: T("Glemt adgangskode", "Forgot password"), code: T("Vælg en ny adgangskode", "Choose a new password"), verify: T("Tjek din mail", "Check your email") }[m]}</h2>
      <p class="muted">${{ signup: T("Vælg et brugernavn. Din e-mail bruges kun til at logge ind og nulstille adgangskoden.", "Choose a username. Your email is only used to sign in and to reset your password."),
        login: T("Log ind med dit brugernavn eller din e-mail.", "Sign in with your username or your email."),
        verify: T(`Vi har sendt en kode på 6 cifre til ${v("email")}. Skriv den her, så er din profil klar.`, `We sent a 6-digit code to ${v("email")}. Type it here and your profile is ready.`),
        forgot: T("Skriv din e-mail, så sender vi en kode, du kan vælge en ny adgangskode med.", "Enter your email and we send you a code to choose a new password with."),
        code: T("Skriv koden fra mailen og din nye adgangskode.", "Enter the code from the email and your new password.") }[m]}</p>
      ${m === "signup" ? field("name", "user", T("Brugernavn", "Username"), "text", "username") + `<small class="wel-rule">${T("3-20 tegn: bogstaver, tal eller _", "3-20 characters: letters, numbers or _")}</small>` : ""}
      ${m === "code" || m === "verify" ? field("code", "key", T("Kode fra mailen", "Code from the email"), "text", "one-time-code")
        : field("email", "mail", m === "login" ? T("Brugernavn eller e-mail", "Username or email") : "E-mail", m === "login" ? "text" : "email", m === "login" ? "username" : "email")}
      ${m === "forgot" || m === "verify" ? "" : field("password", "lock", m === "code" ? T("Ny adgangskode", "New password") : T("Adgangskode", "Password"), "password", m === "login" ? "current-password" : "new-password")}
      ${m === "signup" || m === "code" ? `<small class="wel-rule">${T("Mindst 8 tegn", "At least 8 characters")}</small>` : ""}
      ${m === "signup" ? `<small class="wel-rule wel-priv">${T("Se hvad der gemmes under", "See what is saved in the")} <button type="button" class="wel-inline" id="wel-privacy">${T("Privatliv", "privacy note")}</button>.</small>` : ""}
      ${m === "code" || m === "verify" ? `<div class="wel-spam">${picon("mail")}<span>${T("<b>Ingen mail?</b> Den kan være et minut om at komme – og den lander tit i <b>spam</b> eller uønsket post. Kig efter “ARAM Mastery”.", "<b>No email?</b> It can take a minute – and it often lands in <b>spam</b> or junk. Look for “ARAM Mastery”.")}</span></div>` : ""}
      <div class="wel-msg${wel.error ? " bad" : ""}" role="alert">${esc(wel.error || wel.note)}</div>
      <button class="btn primary wel-go" type="submit" ${wel.busy ? "disabled" : ""}>${wel.busy ? `<i class="wel-spin"></i>` : ""}${submit}</button>
      ${m === "login" ? `<button type="button" class="wel-link" id="wel-forgot">${T("Glemt adgangskode?", "Forgot password?")}</button>` : ""}
      ${m === "verify" ? `<button type="button" class="wel-link" id="wel-again">${T("Ingen mail? Send en ny kode", "No email? Send a new code")}</button>` : ""}
    </form>
    ${tabs && !(S.profile && S.profile.mode === "guest") ? `<div class="wel-or"><i></i><span>${T("eller", "or")}</span><i></i></div>
      <button class="btn wel-guest" id="wel-guest">${T("Fortsæt som gæst", "Continue as guest")}</button>
      <p class="hint center">${T("Ingen e-mail. Alt bliver på denne computer, og du kan altid oprette en profil senere.", "No email. Everything stays on this computer, and you can always create a profile later.")}</p>` : ""}`;
  bindSeg("wel-tabs", mode => setWelcome(mode));
  const on = (id, fn) => { const b = $("#" + id); if (b) b.addEventListener("click", fn); };
  on("wel-back", () => setWelcome(wel.mode === "verify" ? "signup" : "login"));
  on("wel-again", async () => {
    if (wel.busy) return;
    Object.assign(wel, { busy: true, error: "", note: "" }); drawWelcome();
    const r = await profileDo({ do: "signup", name: wel.values.name, email: wel.values.email, password: wel.values.password });
    Object.assign(wel, { busy: false, error: r.error ? profileError(r.error) : "", note: r.error ? "" : T("En ny kode er sendt.", "A new code is sent.") });
    drawWelcome();
  });
  on("wel-forgot", () => setWelcome("forgot"));
  on("wel-privacy", openPrivacy);
  on("wel-guest", async () => { const r = await profileDo({ do: "guest" }); if (r.ok) { showHero("guest"); closeWelcome(); render(); } });
  $("#wel-form").addEventListener("submit", submitWelcome);
  const first = $$("input", box).find(i => !i.value) || $("input", box);
  if (first && !wel.busy) first.focus();
}

function setWelcome(mode) { Object.assign(wel, { mode, error: "", note: "" }); drawWelcome(); }

async function submitWelcome(e) {
  e.preventDefault();
  if (wel.busy) return;
  const data = Object.fromEntries($$("#wel-form input").map(i => [i.name, i.value]));
  Object.assign(wel.values, data);
  const send = { signup: "signup", login: "login", forgot: "reset-request", code: "reset", verify: "verify" }[wel.mode];
  Object.assign(wel, { busy: true, error: "", note: "" });
  drawWelcome();
  const r = await profileDo({ do: send, name: wel.values.name, email: wel.values.email, password: wel.values.password, code: wel.values.code });
  wel.busy = false;
  if (r.error) { wel.error = profileError(r.error); drawWelcome(); return; }
  if (r.verify) {                          // e-mailen skal bekræftes med koden fra mailen
    Object.assign(wel, { mode: "verify", note: T("Koden virker i 30 minutter.", "The code works for 30 minutes.") });
    wel.values.code = "";
    drawWelcome();
    return;
  }
  if (wel.mode === "forgot") {
    Object.assign(wel, { mode: "code", note: T("Findes der en profil med den e-mail, er koden på vej. Den virker i 15 minutter.", "If there is a profile with that email, the code is on its way. It works for 15 minutes.") });
    wel.values.password = "";
    drawWelcome();
    return;
  }
  showHero(wel.mode === "verify" ? "new" : "back");
  closeWelcome();
  render();
}

// ---------------------------------------------------------------- den store velkomst
// Vises lige efter man har oprettet en profil, er logget ind eller har valgt gæst: emblemet
// tegnes og slår ned, en chokbølge, og navnet kommer frem bogstav for bogstav.

function showHero(kind = "new") {
  if ($("#hero")) return;
  const p = (S && S.profile) || {}, name = p.name || "";
  const accounts = (p.accounts || []).filter(a => a.name).slice(0, 5);
  const text = {
    new: [T("Profil oprettet", "Profile created"), T("Velkommen,", "Welcome,"), name,
      T("Din profil er klar. Hver League-konto du logger ind på, kommer selv med.", "Your profile is ready. Every League account you log into joins it by itself.")],
    back: [T("Logget ind", "Signed in"), T("Velkommen tilbage,", "Welcome back,"), name,
      T("Din profil og dine konti er her igen.", "Your profile and your accounts are right here.")],
    guest: [T("Klar til kamp", "Ready for battle"), T("Velkommen til", "Welcome to"), "ARAM Mastery",
      T("Hver eneste ARAM tæller. Lad os se, hvad du kan.", "Every ARAM counts. Let's see what you've got.")],
  }[name ? kind : "guest"];
  const big = text[2];
  const letters = [...big].map((ch, i) => ch === " " ? " " : `<i style="animation-delay:${(1.25 + i * .045).toFixed(3)}s">${esc(ch)}</i>`).join("");
  const rnd = (a, b) => a + Math.random() * (b - a);
  const embers = Array.from({ length: 42 }, () =>
    `<i style="left:${rnd(0, 100).toFixed(1)}%;width:${rnd(2, 5).toFixed(1)}px;animation-duration:${rnd(5, 11).toFixed(1)}s;animation-delay:${rnd(0, 7).toFixed(1)}s;--dx:${rnd(-70, 70).toFixed(0)}px"></i>`).join("");
  const el = document.createElement("div");
  el.id = "hero";
  el.innerHTML = `<div class="hero-bg"></div><div class="hero-beams"></div><div class="hero-embers">${embers}</div>
    <div class="hero-shock"></div><div class="hero-shock s2"></div><div class="hero-flash"></div>

    <div class="hero-in">
      <div class="hero-emblem">
        <svg viewBox="-12 -12 144 144"><circle class="h0" cx="60" cy="60" r="68"/><circle class="h1" cx="60" cy="60" r="56"/><circle class="h2" cx="60" cy="60" r="48"/>
          <path class="h3" d="M60 2 76 60 60 118 44 60Z"/><path class="h3" d="M2 60 60 44 118 60 60 76Z"/><path class="h4" d="M60 -4 115.400 28v64L60 124 4.600 92V28Z"/></svg>
        <span class="hero-halo"></span><img src="img/logo.png" alt="">
      </div>
      <div class="hero-kicker">${text[0]}</div>
      <h1 class="hero-title"><small>${text[1]}</small><b style="font-size:min(${big.length > 14 ? 54 : 74}px, ${(150 / Math.max(big.length, 6)).toFixed(1)}vw)">${letters}</b></h1>
      <div class="hero-line"></div>
      <p class="hero-sub">${text[3]}</p>
      ${accounts.length ? `<div class="hero-accts">${accounts.map((a, i) => `<span style="animation-delay:${(2.2 + i * .09).toFixed(2)}s">${a.icon != null ? `<img src="/img/profile/${a.icon}" alt="">` : ""}${esc(a.name)}</span>`).join("")}</div>` : ""}
      <button class="btn primary hero-go" id="hero-go">${T("Ind i afgrunden", "Enter the Abyss")}</button>
    </div>`;
  document.body.appendChild(el);
  const still = document.body.classList.contains("still");
  setTimeout(() => {
    if (!el.isConnected) return;
    SFX.fanfare(true);
  }, still ? 0 : 880);
  const close = () => {
    if (el.classList.contains("hide")) return;
    el.classList.add("hide");
    document.removeEventListener("keydown", key, true);
    setTimeout(() => el.remove(), 650);
  };
  const key = e => { if (e.key === "Enter" || e.key === "Escape" || e.key === " ") { e.preventDefault(); e.stopPropagation(); close(); } };
  document.addEventListener("keydown", key, true);
  $("#hero-go").addEventListener("click", close);
}

// ---------------------------------------------------------------- League-konti (nederst i menuen)

const acct = { key: "", drag: null, confirm: null };
const activeAccount = () => ((S.profile || {}).accounts || []).find(a => a.active) || null;
const liveAccount = () => ((S.profile || {}).accounts || []).find(a => a.live) || null;
const acctName = a => (a && a.name) || T("Ukendt konto", "Unknown account");

// Kortet nederst i menuen: den konto, der vises lige nu.
function meCardHTML() {
  const a = activeAccount(), me = a && a.name ? a : S.me, rank = S.rank;
  const away = S.viewing || (a && S.profile.live && !a.live);
  return `<div class="me-av">${me && me.icon ? `<img src="/img/profile/${me.icon}" alt="">` : `<img src="img/logo.png" alt="" style="border:0;object-fit:contain">`}${me && me.level ? `<em>${me.level}</em>` : ""}</div>
    <div class="me-text"><b>${esc(me && me.name ? me.name : T("Ukendt spiller", "Unknown player"))}</b>
      <span class="${away ? "away" : ""}">${away ? T("Gemte data", "Saved data") : rank ? esc(T(rank.name, rank.nameEn)) : ""}</span></div>
    <span class="me-chev">${picon("chev")}</span>`;
}

function toggleAccounts() { if ($("#acct")) closeAccounts(); else openAccounts(); }

function openAccounts() {
  if ($("#acct") || !S || !S.profile) return;
  hideTooltip();
  const el = document.createElement("div");
  el.id = "acct";
  document.body.appendChild(el);
  acct.key = ""; acct.confirm = null;
  drawAccounts();
  const r = $("#me").getBoundingClientRect();
  el.style.left = `${r.left}px`;
  el.style.bottom = `${innerHeight - r.top + 10}px`;
  $("#me").classList.add("open");
  el.addEventListener("click", accountsClick);
  el.addEventListener("dragstart", e => {
    const row = e.target.closest(".acct-row");
    if (!row) return;
    acct.drag = row; row.classList.add("drag");
    e.dataTransfer.effectAllowed = "move";
    try { e.dataTransfer.setData("text/plain", row.dataset.puuid); } catch {}
    hideTooltip();
  });
  el.addEventListener("dragover", e => {
    if (!acct.drag) return;
    e.preventDefault();
    const over = e.target.closest(".acct-row");
    if (!over || over === acct.drag) return;
    const r2 = over.getBoundingClientRect();
    over.parentNode.insertBefore(acct.drag, e.clientY < r2.top + r2.height / 2 ? over : over.nextSibling);
  });
  el.addEventListener("drop", e => e.preventDefault());
  el.addEventListener("dragend", async () => {
    if (!acct.drag) return;
    acct.drag.classList.remove("drag"); acct.drag = null;
    const puuids = $$(".acct-row", el).map(r2 => r2.dataset.puuid);
    if (puuids.join() !== S.profile.accounts.map(a => a.puuid).join()) { await profileDo({ do: "order", puuids }); render(); }
  });
  setTimeout(() => document.addEventListener("mousedown", accountsOutside, true));
  document.addEventListener("keydown", accountsKey, true);
}

function closeAccounts() {
  const el = $("#acct");
  if (!el) return;
  el.remove();
  $("#me").classList.remove("open");
  document.removeEventListener("mousedown", accountsOutside, true);
  document.removeEventListener("keydown", accountsKey, true);
}
function accountsOutside(e) { if (!e.target.closest("#acct, #me")) closeAccounts(); }
function accountsKey(e) { if (e.key === "Escape" && $("#acct")) { e.stopPropagation(); closeAccounts(); } }

function drawAccounts() {
  const el = $("#acct"), p = S.profile;
  if (!el || !p || acct.drag) return;
  const key = JSON.stringify([p, acct.confirm, LANG]);
  if (key === acct.key) return;
  acct.key = key;
  const user = p.mode === "user";
  const row = a => `<div class="acct-row${a.active ? " active" : ""}" data-puuid="${a.puuid}" draggable="true">
      <span class="acct-grip" data-tip="${T("Træk for at flytte", "Drag to move")}">${picon("grip")}</span>
      <div class="me-av">${a.icon ? `<img src="/img/profile/${a.icon}" alt="" draggable="false">` : `<img src="img/logo.png" alt="" draggable="false" style="border:0;object-fit:contain">`}${a.level ? `<em>${a.level}</em>` : ""}</div>
      <div class="acct-text"><b>${esc(acctName(a))}${a.tag ? `<i>#${esc(a.tag)}</i>` : ""}</b>
        <span>${a.live ? `<u class="acct-live"></u>${T("Logget ind i League", "Logged in on League")} · ` : ""}${games(a.games)}</span></div>
      ${a.active ? `<span class="acct-on" data-tip="${T("Vises nu", "Showing now")}"><svg viewBox="0 0 24 24"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg></span>` : ""}
      ${a.live ? "" : acct.confirm === a.puuid
        ? `<button class="acct-sure" data-rm="${a.puuid}">${T("Fjern", "Remove")}</button>`
        : `<button class="acct-rm" data-ask="${a.puuid}" aria-label="${T("Fjern", "Remove")}" data-tip="${T("Fjern fra profilen\nDe gemte kampe bliver på computeren", "Remove from the profile\nThe saved games stay on the computer")}">✕</button>`}
    </div>`;
  el.innerHTML = `<div class="acct" role="dialog">
    <div class="acct-head">
      <div class="acct-badge${user ? "" : " guest"}">${user ? initial(p.name) : picon("user")}</div>
      <div class="acct-who"><b>${user ? esc(p.name) : T("Gæst", "Guest")}</b><span>${user ? esc(p.email) : T("Kun på denne computer", "Only on this computer")}</span></div>
      ${user ? `<button class="btn round" data-act="settings" aria-label="${T("Profil", "Profile")}" data-tip="${T("Profil og log ud", "Profile and sign out")}">${picon("gear")}</button>`
        : `<button class="btn primary" data-act="join">${T("Opret profil", "Create profile")}</button>`}
    </div>
    <div class="acct-label"><span class="kicker">${T("League-konti", "League accounts")}</span><small>${p.accounts.length}</small></div>
    <div class="acct-list">${p.accounts.map(row).join("") || `<p class="muted acct-none">${T("Ingen konti endnu. Åbn League og log ind, så kommer kontoen selv.", "No accounts yet. Open League and log in, and the account shows up by itself.")}</p>`}</div>
    <p class="hint acct-foot">${T("En ny konto kommer selv med, når du logger ind på den i League. Appen viser altid den konto, du spiller på.", "A new account joins by itself when you log into it in League. The app always shows the account you are playing on.")}</p>
  </div>`;
}

async function accountsClick(e) {
  const act = e.target.closest("[data-act]"), ask = e.target.closest("[data-ask]"), rm = e.target.closest("[data-rm]");
  if (act) {
    closeAccounts();
    if (act.dataset.act === "join") openWelcome(true); else setTab("settings");
    return;
  }
  if (ask) { hideTooltip(); acct.confirm = ask.dataset.ask; drawAccounts(); return; }
  if (rm) { acct.confirm = null; const r = await profileDo({ do: "remove", puuid: rm.dataset.rm }); if (r.error) flashAccounts(profileError(r.error)); render(); return; }
  const row = e.target.closest(".acct-row");
  if (!row || e.target.closest(".acct-grip")) return;
  if (acct.confirm) { acct.confirm = null; drawAccounts(); }
  if (row.classList.contains("active")) { closeAccounts(); return; }
  row.classList.add("busy");
  await profileDo({ do: "select", puuid: row.dataset.puuid });
  closeAccounts();
  render();
}

function flashAccounts(text) { const f = $(".acct-foot"); if (f) { f.textContent = text; f.classList.add("bad"); acct.key = ""; } }

// "Tilbage til den konto, League er logget ind på" - knappen i toppen, mens en anden konto vises.
function updateViewing() {
  const b = $("#view-back"), live = liveAccount(), a = activeAccount();
  const on = !!(live && a && !a.live);
  b.hidden = !on;
  if (on) $("#view-back-text").textContent = T(`Tilbage til ${acctName(live)}`, `Back to ${acctName(live)}`);
}
$("#view-back").addEventListener("click", async () => { const live = liveAccount(); if (live) { await profileDo({ do: "select", puuid: live.puuid }); render(); } });

// ---------------------------------------------------------------- profil-kortet under Indstillinger

let stProfileKey = "";
function profileCardHTML() { stProfileKey = ""; return `<section class="card rv set-card prof-card" id="st-profile"></section>`; }

function updateProfileCard() {
  const box = $("#st-profile"), p = S.profile;
  if (!box || !p) return;
  const key = JSON.stringify([p.mode, p.name, p.email, p.sync, p.accounts.length, LANG]);
  if (key === stProfileKey) return;
  stProfileKey = key;
  const row = (text, control, sub = "") => `<div class="set-row"><span>${text}${sub ? `<small>${sub}</small>` : ""}</span>${control}</div>`;
  const accounts = row(T(`${p.accounts.length} League-${p.accounts.length === 1 ? "konto" : "konti"} på profilen`, `${p.accounts.length} League ${p.accounts.length === 1 ? "account" : "accounts"} on the profile`),
    `<button class="btn" id="pf-accounts">${T("Vis konti", "Show accounts")}</button>`,
    T("Skift, fjern og flyt rundt på dem nederst i menuen", "Switch, remove and move them around at the bottom of the menu"));
  if (p.mode !== "user") {
    box.innerHTML = `<h3>${T("Profil", "Profile")}</h3>
      <div class="prof-top"><div class="acct-badge guest">${picon("user")}</div>
        <div class="acct-who"><b>${T("Du bruger appen som gæst", "You are using the app as a guest")}</b><span>${T("Opret en profil, så følger dit brugernavn og dine konti med til andre computere.", "Create a profile, and your username and your accounts follow you to other computers.")}</span></div></div>
      <div class="prof-btns"><button class="btn primary" id="pf-join">${T("Opret profil", "Create profile")}</button><button class="btn" id="pf-login">${T("Log ind", "Sign in")}</button></div>
      ${accounts}`;
    $("#pf-join").addEventListener("click", () => openWelcome(true, "signup"));
    $("#pf-login").addEventListener("click", () => openWelcome(true, "login"));
  } else {
    const sync = { ok: T("Gemt på serveren", "Saved on the server"), pending: T("Gemmer…", "Saving…"), offline: T("Ingen forbindelse – ændringer sendes senere", "No connection – changes are sent later") }[p.sync] || "";
    const input = (id, type, ph, auto) => `<div class="field"><input id="${id}" type="${type}" placeholder="${ph}" autocomplete="${auto}" spellcheck="false" maxlength="200"></div>`;
    box.innerHTML = `<h3>${T("Profil", "Profile")}</h3>
      <div class="prof-top"><div class="acct-badge">${initial(p.name)}</div>
        <div class="acct-who"><b>${esc(p.name)}</b><span>${esc(p.email)}</span></div><span class="hint prof-sync">${sync}</span></div>
      ${row(T("Brugernavn", "Username"), `<div class="prof-inline"><div class="field"><input id="pf-name" value="${esc(p.name)}" maxlength="20" spellcheck="false"></div><button class="btn" id="pf-rename">${T("Gem", "Save")}</button></div>`,
        T("3-20 tegn: bogstaver, tal eller _", "3-20 characters: letters, numbers or _"))}
      ${accounts}
      <details class="prof-more"><summary>${T("Skift adgangskode", "Change password")}</summary>
        <div class="prof-form">${input("pf-old", "password", T("Nuværende adgangskode", "Current password"), "current-password")}${input("pf-new", "password", T("Ny adgangskode (mindst 8 tegn)", "New password (at least 8 characters)"), "new-password")}
          <button class="btn" id="pf-pw">${T("Skift adgangskode", "Change password")}</button></div></details>
      <details class="prof-more"><summary>${T("Slet profilen", "Delete the profile")}</summary>
        <div class="prof-form"><p class="hint">${T("Sletter profilen på serveren. Dine gemte kampe på computeren røres ikke, og du fortsætter som gæst.", "Deletes the profile on the server. Your saved games on the computer are not touched, and you continue as a guest.")}</p>
          ${input("pf-del-pw", "password", T("Adgangskode", "Password"), "current-password")}<button class="btn danger" id="pf-del">${T("Slet profilen", "Delete the profile")}</button></div></details>
      <div class="prof-msg hint" id="pf-msg" role="status"></div>
      <div class="prof-btns"><button class="btn" id="pf-out">${T("Log ud", "Sign out")}</button></div>`;
    const say = (text, bad) => { const m = $("#pf-msg"); if (m) { m.textContent = text; m.classList.toggle("bad", !!bad); } };
    const run = async (data, done) => {
      const r = await profileDo(data);
      if (r.error) say(profileError(r.error), true); else { say(done || ""); }
      render();
      return r;
    };
    $("#pf-rename").addEventListener("click", () => run({ do: "rename", name: $("#pf-name").value }, T("Brugernavnet er gemt.", "The username is saved.")));
    $("#pf-pw").addEventListener("click", async () => {
      const r = await run({ do: "password", old: $("#pf-old").value, password: $("#pf-new").value }, T("Adgangskoden er skiftet. Du er logget ud på andre computere.", "The password is changed. You are signed out on other computers."));
      if (r.ok && $("#pf-old")) { $("#pf-old").value = ""; $("#pf-new").value = ""; }
    });
    $("#pf-del").addEventListener("click", async () => { const r = await run({ do: "delete", old: $("#pf-del-pw").value }); if (r.ok) await profileDo({ do: "guest" }); render(); });
    $("#pf-out").addEventListener("click", () => run({ do: "logout" }));
  }
  $("#pf-accounts").addEventListener("click", e => { e.stopPropagation(); openAccounts(); });
}
