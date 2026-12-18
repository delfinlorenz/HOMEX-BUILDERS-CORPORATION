const SUPABASE_URL = window.HOMEX_SUPABASE_CONFIG?.url || "";
const SUPABASE_ANON_KEY = window.HOMEX_SUPABASE_CONFIG?.anonKey || "";
const SUPABASE_CONFIGURED = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes("YOUR-PROJECT") &&
  !SUPABASE_ANON_KEY.includes("YOUR-SUPABASE")
);
const FACEBOOK_MESSENGER_URL = "https://m.me/YOUR_PAGE_USERNAME";
const PHONE_NUMBER = "+630000000000";
const supabaseClient =
  SUPABASE_CONFIGURED && window.supabase
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;
const demoProperties = window.HLP_LISTINGS || [];
let properties = [...demoProperties];
const $ = (id) => document.getElementById(id);
const money = (n) => n === null || n === undefined || n === "" || !Number.isFinite(Number(n)) ? "—" : "₱" + Number(n).toLocaleString("en-PH");
const numberOrDash = (n, suffix = "") => n === null || n === undefined || n === "" || !Number.isFinite(Number(n)) ? "—" : Number(n).toLocaleString("en-PH") + suffix;
function escapeHTML(s = "") {
  return String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
async function loadProperties() {
  if (supabaseClient) {
    const { data, error } = await supabaseClient
      .from("properties")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data)
      properties = data
        .map((p, originalIndex) => ({
          ...p,
          variants: p.variants || p.floor_area_options || [],
          __originalIndex: originalIndex,
        }))
        // Keep listings in their original creation order. Changing Available,
        // Reserved, or Sold status must never move a property to another position.
        .sort((a, b) => {
          const dateDiff = new Date(b.created_at || 0) - new Date(a.created_at || 0);
          return dateDiff || a.__originalIndex - b.__originalIndex;
        })
        .map(({ __originalIndex, ...p }) => p);
    else if (error)
      console.error("Could not load HOMEX properties from Supabase:", error);
  }
  populateLocations();
  renderProperties();
}
function populateLocations() {
  const locs = [...new Set(properties.map((p) => p.location).filter(Boolean))];
  ["locationFilter", "quickLocation"].forEach((id) => {
    const el = $(id);
    if (!el) return;
    const first = el.options[0];
    el.innerHTML = "";
    el.append(first);
    locs.forEach((l) => {
      const o = document.createElement("option");
      o.value = l;
      o.textContent = l;
      el.append(o);
    });
  });
  const sel = $("inquiryProperty");
  if (sel) {
    [...sel.options].slice(1).forEach((option) => option.remove());
  }
  properties.forEach((p) => {
    const o = document.createElement("option");
    o.value = p.id;
    o.textContent = p.name;
    sel.append(o);
  });
}
function renderProperties() {
  const q = $("searchInput").value.toLowerCase(),
    loc = $("locationFilter").value,
    type = $("typeFilter").value,
    beds = +$("bedFilter").value || 0,
    price = +$("priceFilter").value || Infinity,
    status = $("statusFilter").value;
  const filtered = properties.filter(
    (p) =>
      (!q || (p.name + " " + p.location).toLowerCase().includes(q)) &&
      (!loc || p.location === loc) &&
      (!type || p.type === type) &&
      (+p.beds || 0) >= beds &&
      (+p.price || 0) <= price &&
      (!status || p.status === status),
  );
  $("listingCount").textContent =
    `${filtered.length} ${filtered.length === 1 ? "property" : "properties"} found`;
  $("emptyState").hidden = filtered.length > 0;
  $("propertyGrid").innerHTML = filtered
    .map(
      (p) =>
        `<article class="property-card reveal"><div class="property-image"><img loading="lazy" src="${escapeHTML(p.image || "")}" alt="${escapeHTML(p.name)}"><span class="status ${escapeHTML(p.status)}">${escapeHTML(p.status)}</span>${p.homex_exclusive ? '<span class="exclusive-tag">HOMEX EXCLUSIVE</span>' : ""}</div><div class="property-body"><h3>${escapeHTML(p.name)}</h3><p class="location">⌖ ${escapeHTML(p.location)}</p><div class="price">${money(p.price)} <small class="starting-label">starting TCP</small></div><div class="specs"><span>${p.variants?.length || 0} floor-area options</span><span>Lot area: ${p.lot_area} m²</span><span>${escapeHTML(p.section || p.location)}</span></div><p class="photo-caption">${escapeHTML(p.image_label || "")}</p><div class="card-actions"><button class="btn btn-card" data-view="${escapeHTML(p.id)}">View details</button><button class="btn btn-navy" data-inquire="${escapeHTML(p.id)}">Inquire now</button></div></div></article>`,
    )
    .join("");
}
function showDetails(id) {
  const p = properties.find((x) => x.id === id);
  if (!p) return;
  const variants = p.variants || p.floor_area_options || [];
  const variantRows = variants
    .map(
      (v) =>
        `<tr><td>${numberOrDash(v.floor_area, " m²")}</td><td>${money(v.tcp)}</td><td>${money(v.downpayment)}</td><td>${money(v.balance)}</td><td>${money(v.monthly_5yr)}</td><td>${money(v.monthly_10yr)}</td><td>${money(v.monthly_15yr)}</td><td>${money(v.monthly_20yr)}</td></tr>`,
    )
    .join("");
  $("modalContent").innerHTML =
    `<div class="detail-layout"><div><img src="${escapeHTML(p.image)}" alt="${escapeHTML(p.name)}"><p class="photo-caption">${escapeHTML(p.image_label || "")}</p></div><div><p class="eyebrow">HOMEX BUILDERS CORPORATION · HLP LISTING</p><h2>${escapeHTML(p.name)}</h2><p class="location">⌖ ${escapeHTML(p.location)}</p><p class="price">${money(p.price)} <small class="starting-label">starting TCP</small></p><p>${escapeHTML(p.description || "")}</p><p class="detail-specs">Lot area: ${p.lot_area} m²<br>Property type: Standard-finish house and lot package<br>Availability: ${escapeHTML(p.status)}<br>Homex exclusive: ${p.homex_exclusive ? "Yes" : "No"}</p>${p.notes ? `<p class="detail-note">${escapeHTML(p.notes)}</p>` : ""}<p class="detail-note">${escapeHTML(p.payment || "")}</p><button class="btn btn-gold" data-modal-inquire="${escapeHTML(p.id)}">Inquire about this property →</button></div></div><h3 class="variant-heading">Standard-finish floor area & payment options</h3><p class="muted">Amounts are shown as listed in the supplied HLP spreadsheet. Monthly figures are indicative computations using the spreadsheet's stated 8.5% annual interest assumption.</p><div class="variant-table-wrap"><table class="variant-table"><thead><tr><th>Floor area</th><th>TCP</th><th>DP</th><th>Balance</th><th>5 yrs/mo</th><th>10 yrs/mo</th><th>15 yrs/mo</th><th>20 yrs/mo</th></tr></thead><tbody>${variantRows}</tbody></table></div>`;
  $("propertyModal").classList.add("open");
  $("propertyModal").setAttribute("aria-hidden", "false");
}
function goInquire(id) {
  if (id) $("inquiryProperty").value = id;
  $("propertyModal").classList.remove("open");
  $("inquiry").scrollIntoView({ behavior: "smooth", block: "center" });
}
document.addEventListener("click", (e) => {
  const v = e.target.closest("[data-view]"),
    i = e.target.closest("[data-inquire]"),
    mi = e.target.closest("[data-modal-inquire]");
  if (v) showDetails(v.dataset.view);
  if (i) goInquire(i.dataset.inquire);
  if (mi) goInquire(mi.dataset.modalInquire);
  if (e.target.matches("[data-close]") || e.target.closest("[data-close]"))
    $("propertyModal").classList.remove("open");
});
[
  "searchInput",
  "locationFilter",
  "typeFilter",
  "bedFilter",
  "priceFilter",
  "statusFilter",
].forEach((id) =>
  $(id).addEventListener(
    id === "searchInput" ? "input" : "change",
    renderProperties,
  ),
);
$("quickSearch").addEventListener("click", () => {
  $("locationFilter").value = $("quickLocation").value;
  $("typeFilter").value = $("quickType").value;
  $("priceFilter").value = $("quickBudget").value;
  $("properties").scrollIntoView({ behavior: "smooth" });
  renderProperties();
});
$("menuToggle").addEventListener("click", () =>
  $("mainNav").classList.toggle("open"),
);
$("mainNav")
  .querySelectorAll("a")
  .forEach((a) =>
    a.addEventListener("click", () => $("mainNav").classList.remove("open")),
  );
$("messengerFloat").href = FACEBOOK_MESSENGER_URL;
$("mobileMessenger").href = FACEBOOK_MESSENGER_URL;
document
  .querySelectorAll('a[href^="tel:"]')
  .forEach((a) => (a.href = "tel:" + PHONE_NUMBER));
$("year").textContent = new Date().getFullYear();
$("inquiry").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget,
    data = Object.fromEntries(new FormData(form).entries()),
    feedback = $("formFeedback");
  feedback.textContent = "";
  if (data.website) {
    feedback.textContent = "Unable to submit this inquiry.";
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    feedback.textContent = "Please enter a valid email address.";
    return;
  }
  if (data.mobile.replace(/\D/g, "").length < 7) {
    feedback.textContent = "Please enter a valid mobile number.";
    return;
  }
  delete data.website;
  data.property_id = data.property_id || null;
  data.status = "New";
  try {
    if (supabaseClient) {
      const { error } = await supabaseClient.from("inquiries").insert(data);
      if (error) throw error;
    } else {
      const saved = JSON.parse(
        localStorage.getItem("haven_demo_inquiries") || "[]",
      );
      saved.push({ ...data, created_at: new Date().toISOString() });
      localStorage.setItem("haven_demo_inquiries", JSON.stringify(saved));
    }
    feedback.textContent = supabaseClient
      ? "Thank you! Your inquiry has been submitted. Our team will contact you soon."
      : "Demo mode: inquiry saved in this browser only. Connect Supabase to store it securely online.";
    form.reset();
  } catch (err) {
    feedback.textContent =
      "Sorry, we couldn't submit your inquiry. Please try again or contact us directly.";
    console.error(err);
  }
});
$("prevTest").addEventListener("click", () => {});
$("nextTest").addEventListener("click", () => {});
loadProperties();
