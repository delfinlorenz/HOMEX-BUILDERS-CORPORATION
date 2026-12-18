(() => {
  "use strict";
  const cfg = window.HOMEX_SUPABASE_CONFIG || {};
  const configured = Boolean(
    cfg.url && cfg.anonKey &&
    !String(cfg.url).includes("YOUR-PROJECT") &&
    !String(cfg.anonKey).includes("YOUR-SUPABASE")
  );
  const db =
    configured && window.supabase
      ? window.supabase.createClient(cfg.url, cfg.anonKey, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        })
      : null;
  const $ = (id) => document.getElementById(id);
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const money = (n) =>
    "₱" + Number(n || 0).toLocaleString("en-PH", { maximumFractionDigits: 0 });
  let user = null,
    properties = [],
    inquiries = [],
    selectedInquiry = null,
    channel = null,
    charts = {},
    toastTimer;
  const statuses = ["New", "Contacted", "Follow-up", "Closed"];
  function toast(message, type = "success") {
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    $("toastRegion").append(el);
    setTimeout(() => el.remove(), 4200);
  }
  function setAuthUI(ok) {
    $("loginScreen").classList.toggle("hidden", ok);
    $("appShell").classList.toggle("hidden", !ok);
  }
  function page(name) {
    document
      .querySelectorAll(".page")
      .forEach((p) => p.classList.toggle("active", p.id === `page-${name}`));
    document
      .querySelectorAll(".nav-link")
      .forEach((b) => b.classList.toggle("active", b.dataset.page === name));
    const labels = {
      dashboard: "Dashboard",
      messages: "Messages & Inquiries",
      properties: "Properties",
      clients: "Clients",
      reports: "Reports & Analytics",
      settings: "Settings",
    };
    $("pageHeading").textContent = labels[name] || "Dashboard";
    $("sidebar").classList.remove("open");
    if (name === "messages") renderInbox();
    if (name === "properties") renderProperties();
    if (name === "clients") renderClients();
    if (name === "reports") renderReports();
  }
  function dateLabel(v) {
    if (!v) return "—";
    return new Date(v).toLocaleString("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }
  function initials(v) {
    return String(v || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0] || "")
      .join("")
      .toUpperCase();
  }
  function statusPill(s) {
    return `<span class="status-pill ${String(s || "New")
      .toLowerCase()
      .replace(/[^a-z]+/g, "-")}">${esc(s || "New")}</span>`;
  }
  async function checkAdmin(session) {
    if (!session?.user) {
      user = null;
      setAuthUI(false);
      unsubscribe();
      return;
    }
    const { data, error } = await db
      .from("admin_users")
      .select("user_id")
      .eq("user_id", session.user.id)
      .maybeSingle();
    if (error || !data) {
      await db.auth.signOut();
      user = null;
      setAuthUI(false);
      $("loginFeedback").textContent = error
        ? `Unable to verify admin access: ${error.message}`
        : "This account is not authorized as an administrator.";
      return;
    }
    user = session.user;
    setAuthUI(true);
    $("signedInEmail").textContent = user.email || "—";
    $("adminAvatar").textContent = initials(user.email) || "H";
    $("todayLabel").textContent = new Date().toLocaleDateString("en-PH", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
    await refreshAll();
    subscribeRealtime();
  }
  async function refreshAll() {
    if (!db || !user) return;
    try {
      const [p, i] = await Promise.all([
        db
          .from("properties")
          .select("*")
          .order("created_at", { ascending: false })
          .order("id", { ascending: true }),
        db
          .from("inquiries")
          .select("*,properties(name,location)")
          .order("created_at", { ascending: false }),
      ]);
      if (p.error) throw p.error;
      if (i.error) throw i.error;
      properties = p.data || [];
      inquiries = i.data || [];
      renderDashboard();
      renderInbox();
      renderProperties();
      renderClients();
      renderReports();
      updateUnread();
    } catch (e) {
      toast(`Could not load portal data: ${e.message}`, "error");
    }
  }
  function updateUnread() {
    const n = inquiries.filter((i) => (i.status || "New") === "New").length;
    for (const id of ["unreadBadge", "topUnreadBadge"]) {
      const el = $(id);
      el.textContent = n;
      el.classList.toggle("hidden", !n);
    }
  }
  function renderDashboard() {
    const count = (s) => properties.filter((p) => p.status === s).length;
    const newCount = inquiries.filter(
      (i) => (i.status || "New") === "New",
    ).length;
    // Match Total Properties to available inventory, excluding Reserved and Sold.
    $("statTotalProperties").textContent = count("Available");
    $("statAvailable").textContent = count("Available");
    $("statReserved").textContent = count("Reserved");
    $("statSold").textContent = count("Sold");
    $("statTotalInquiries").textContent = inquiries.length;
    $("statNew").textContent = newCount;
    $("statContacted").textContent = inquiries.filter(
      (i) => i.status === "Contacted",
    ).length;
    $("statClosed").textContent = inquiries.filter(
      (i) => i.status === "Closed",
    ).length;
    const latest = inquiries.slice(0, 6);
    $("recentInquiries").innerHTML = latest.length
      ? latest
          .map(
            (i) =>
              `<tr><td><div class="client-cell"><span class="client-avatar">${esc(initials(i.full_name))}</span><span><span class="client-name">${esc(i.full_name)}</span><span class="client-sub">${esc(i.email)}</span></span></div></td><td>${esc(i.properties?.name || "General inquiry")}</td><td>${dateLabel(i.created_at)}</td><td>${statusPill(i.status)}</td><td><button class="text-action" data-open-inquiry="${esc(i.id)}">View →</button></td></tr>`,
          )
          .join("")
      : '<tr><td colspan="5" class="empty-cell">No inquiries received yet.</td></tr>';
    const vals = [
      ["Available", count("Available"), "green"],
      ["Reserved", count("Reserved"), "amber"],
      ["Sold", count("Sold"), "slate"],
    ];
    $("propertyBreakdown").innerHTML = vals
      .map(
        ([label, n, cl]) =>
          `<div class="break-row"><span>${label}</span><div class="bar-track"><div class="bar-fill ${cl}" style="width:${properties.length ? (100 * n) / properties.length : 0}%"></div></div><strong>${n}</strong></div>`,
      )
      .join("");
    drawChart("inquiryChart", 7);
  }
  function drawChart(id, days) {
    const canvas = $(id);
    if (!canvas || !window.Chart) return;
    const labels = [],
      data = [];
    for (let x = days - 1; x >= 0; x--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - x);
      labels.push(
        d.toLocaleDateString("en-PH", { month: "short", day: "numeric" }),
      );
      data.push(
        inquiries.filter((i) => {
          const t = new Date(i.created_at);
          return t.toDateString() === d.toDateString();
        }).length,
      );
    }
    if (charts[id]) charts[id].destroy();
    charts[id] = new Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            data,
            label: "Inquiries",
            borderColor: "#c5a46d",
            backgroundColor: "rgba(197,164,109,.13)",
            fill: true,
            tension: 0.35,
            pointRadius: 3,
            pointBackgroundColor: "#c5a46d",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 9 }, color: "#8793a0" },
          },
          y: {
            beginAtZero: true,
            ticks: { precision: 0, font: { size: 9 }, color: "#8793a0" },
            grid: { color: "#eef0f2" },
          },
        },
      },
    });
  }
  function filteredInquiries() {
    const q = $("inquirySearch").value.toLowerCase(),
      st = $("statusFilter").value,
      df = $("dateFilter").value;
    const now = new Date();
    return inquiries.filter((i) => {
      const prop = i.properties?.name || "";
      const hay = [
        i.full_name, i.email, i.mobile, prop, i.preferred_location,
        i.budget, i.contact_method, i.message, i.status,
      ].join(" ").toLowerCase();
      const age = (now - new Date(i.created_at)) / 86400000;
      return (
        (!q || hay.includes(q)) &&
        (!st || i.status === st) &&
        (df === "all" ||
          (df === "today"
            ? new Date(i.created_at).toDateString() === now.toDateString()
            : age <= Number(df)))
      );
    });
  }
  function renderInbox() {
    if (!$("inquiryList")) return;
    const rows = filteredInquiries();
    $("inquiryCount").textContent =
      `${rows.length} ${rows.length === 1 ? "inquiry" : "inquiries"}`;
    $("inquiryList").innerHTML = rows.length
      ? rows
          .map(
            (i) =>
              `<article class="inquiry-item ${(i.status || "New") === "New" ? "unread" : ""} ${selectedInquiry === i.id ? "selected" : ""}" data-select-inquiry="${esc(i.id)}"><div class="inquiry-item-top"><strong>${esc(i.full_name)}</strong><time>${dateLabel(i.created_at)}</time></div><p>${esc(i.properties?.name || "General property inquiry")} · ${esc(i.email)}</p><p>${esc(i.message || "No message provided")}</p><small>${statusPill(i.status)}</small></article>`,
          )
          .join("")
      : '<div class="empty-state">No inquiries match your search.</div>';
    if (selectedInquiry) {
      const found = inquiries.find((i) => i.id === selectedInquiry);
      if (found) renderMessageDetail(found);
      else selectedInquiry = null;
    }
  }
  function renderMessageDetail(i) {
    $("messageDetail").innerHTML =
      `<div class="detail-head"><div><h2>${esc(i.full_name)}</h2><p>Inquiry received ${dateLabel(i.created_at)}</p></div>${statusPill(i.status)}</div><div class="detail-actions"><a class="small-btn" href="mailto:${encodeURIComponent(i.email || "")}?subject=${encodeURIComponent("HOMEX Builders Corporation inquiry follow-up")}">✉ Reply by email</a><a class="small-btn" href="tel:${esc((i.mobile || "").replace(/[^+\d]/g, ""))}">☎ Call client</a><a class="small-btn" href="sms:${esc((i.mobile || "").replace(/[^+\d]/g, ""))}">▣ Send SMS</a><button class="small-btn" data-copy="${esc(i.email)}">Copy email</button><button class="small-btn" data-copy="${esc(i.mobile)}">Copy phone</button><button class="small-btn" data-quick-status="Contacted" data-id="${esc(i.id)}">Mark contacted</button><button class="small-btn" data-quick-status="Follow-up" data-id="${esc(i.id)}">Set follow-up</button><button class="small-btn" data-quick-status="Closed" data-id="${esc(i.id)}">Close inquiry</button></div><div class="detail-fields"><div class="detail-field"><label>EMAIL ADDRESS</label><a href="mailto:${esc(i.email)}">${esc(i.email)}</a></div><div class="detail-field"><label>MOBILE NUMBER</label><a href="tel:${esc(i.mobile)}">${esc(i.mobile)}</a></div><div class="detail-field"><label>PREFERRED PROPERTY</label><strong>${esc(i.properties?.name || "Open to suggestions")}</strong></div><div class="detail-field"><label>PREFERRED LOCATION</label><strong>${esc(i.preferred_location || i.properties?.location || "Not specified")}</strong></div><div class="detail-field"><label>ESTIMATED BUDGET</label><strong>${esc(i.budget || "Not specified")}</strong></div><div class="detail-field"><label>PREFERRED CONTACT METHOD</label><strong>${esc(i.contact_method || "Not specified")}</strong></div></div><div class="message-body"><label>CLIENT MESSAGE</label><p>${esc(i.message || "The client did not include a message.")}</p></div><div class="detail-field"><label>UPDATE INQUIRY STATUS</label><select class="status-select" id="detailStatus" data-update-status="${esc(i.id)}">${statuses.map((s) => `<option ${i.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></div>`;
  }
  async function updateStatus(id, status) {
    const { error } = await db
      .from("inquiries")
      .update({ status })
      .eq("id", id);
    if (error) {
      toast(`Status update failed: ${error.message}`, "error");
      return;
    }
    const item = inquiries.find((i) => i.id === id);
    if (item) item.status = status;
    updateUnread();
    renderDashboard();
    renderInbox();
    toast(`Inquiry marked ${status.toLowerCase()}.`);
  }
  function renderProperties() {
    if (!$("propertiesTable")) return;
    const q = $("propertySearch").value.toLowerCase(),
      st = $("propertyStatusFilter").value;
    // Filtering preserves the existing database order; status changes never sort/rearrange rows.
    const rows = properties.filter(
      (p) =>
        (!q || [p.name, p.location, p.section, p.type, p.status, p.description, p.notes]
          .join(" ").toLowerCase().includes(q)) &&
        (!st || p.status === st),
    );
    $("propertiesTable").innerHTML = rows.length
      ? rows
          .map(
            (p) =>
              `<tr><td><div class="client-cell"><span class="client-avatar">⌂</span><span><span class="product-name">${esc(p.name)}</span><span class="client-sub">${esc(p.type || "House & Lot")}</span></span></div></td><td>${esc(p.location)}</td><td>${money(p.price)}</td><td>${statusPill(p.status)}</td><td>${(p.floor_area_options || []).length} floor options</td><td class="action-cell"><button data-edit-property="${esc(p.id)}">Edit</button><button data-delete-property="${esc(p.id)}">Delete</button></td></tr>`,
          )
          .join("")
      : '<tr><td colspan="6" class="empty-cell">No properties found.</td></tr>';
  }
  const variantFields = [
    ["floor_area", "Floor area (m²)"],
    ["tcp", "TCP"],
    ["downpayment", "DP"],
    ["balance", "Balance"],
    ["monthly_5yr", "5 yrs/mo"],
    ["monthly_10yr", "10 yrs/mo"],
    ["monthly_15yr", "15 yrs/mo"],
    ["monthly_20yr", "20 yrs/mo"],
  ];
  function renderVariantRows(variants = []) {
    const body = $("variantRows");
    if (!body) return;
    if (!variants.length) {
      body.innerHTML = '<tr><td colspan="9" class="empty-cell">No floor-area options yet. Click “Add option”.</td></tr>';
      return;
    }
    body.innerHTML = variants.map((v, index) =>
      `<tr>${variantFields.map(([key, label]) => `<td><label class="sr-only">${label}</label><input type="number" min="0" step="any" data-variant-field="${key}" value="${esc(v[key] ?? "")}" placeholder="0.00" aria-label="${label}"></td>`).join("")}<td><button type="button" class="btn btn-remove-row" data-remove-variant="${index}" aria-label="Remove option">Remove</button></td></tr>`
    ).join("");
  }
  function readVariantRows() {
    return [...$("variantRows").querySelectorAll("tr")].filter(row => row.querySelector("[data-variant-field]")).map(row => {
      const item = {};
      row.querySelectorAll("[data-variant-field]").forEach(input => {
        item[input.dataset.variantField] = input.value.trim() === "" ? null : Number(input.value);
      });
      return item;
    }).filter(v => Object.values(v).some(value => value !== null));
  }
  function openProperty(p) {
    const form = $("propertyForm");
    form.reset();
    form.elements.id.value = p?.id || "";
    for (const k of [
      "name",
      "location",
      "price",
      "type",
      "beds",
      "baths",
      "floor_area",
      "lot_area",
      "status",
      "section",
      "image",
      "description",
      "notes",
      "payment",
    ])
      if (form.elements[k])
        form.elements[k].value =
          p?.[k] ??
          (k === "type" ? "House & Lot" : k === "status" ? "Available" : "");
    const variants = p?.floor_area_options || p?.variants || [];
    form.elements.floor_area_options.value = JSON.stringify(variants);
    renderVariantRows(variants);
    if (form.elements.homex_exclusive)
      form.elements.homex_exclusive.checked = Boolean(p?.homex_exclusive);
    $("propertyModalTitle").textContent = p ? "Edit property" : "Add property";
    $("propertyFeedback").textContent = "";
    $("propertyImageFile").value = "";
    $("propertyModal").classList.remove("hidden");
  }
  async function saveProperty(e) {
    e.preventDefault();
    const saveButton = $("savePropertyBtn");
    if (saveButton.disabled) return;
    saveButton.disabled = true;
    saveButton.textContent = "Saving…";
    const form = e.currentTarget;
    try {
      const fd = new FormData(form);
      const d = Object.fromEntries(fd.entries());
      const id = d.id;
      delete d.id;
      // Preserve the property's original creation timestamp on edits.
      // The public and admin lists use created_at as their stable display order.
      const existingProperty = id ? properties.find((item) => String(item.id) === String(id)) : null;
      if (existingProperty?.created_at) d.created_at = existingProperty.created_at;
      d.homex_exclusive = form.elements.homex_exclusive.checked;
      ["price", "beds", "baths", "floor_area", "lot_area"].forEach(
        (k) => (d[k] = Number(d[k] || 0)),
      );
      d.floor_area_options = readVariantRows();
      // Payment-option rows and their individual amounts are optional.
      // Only replace the property's main price/floor area when usable values exist.
      const pricedOptions = d.floor_area_options.filter(option => Number(option.tcp) > 0);
      if (pricedOptions.length) {
        d.price = Math.min(...pricedOptions.map(option => Number(option.tcp)));
      }
      const sizedOption = d.floor_area_options.find(option => Number(option.floor_area) > 0);
      if (sizedOption) d.floor_area = Number(sizedOption.floor_area);
      const file = $("propertyImageFile").files[0];
      if (file) {
        if (!file.type.startsWith("image/")) {
          toast("Please choose a valid image file.", "error");
          return;
        }
        if (file.size > 8 * 1024 * 1024) {
          toast("Image must be 8 MB or smaller.", "error");
          return;
        }
        if (!db.storage) {
          toast("Supabase Storage is unavailable.", "error");
          return;
        }
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        const path = `properties/${crypto.randomUUID()}.${ext}`;
        const up = await db.storage.from("property-photos").upload(path, file, {
          upsert: false,
          contentType: file.type,
        });
        if (up.error) {
          toast(`Image upload failed: ${up.error.message}. Check property-photos bucket and storage policies.`, "error");
          return;
        }
        const pub = db.storage.from("property-photos").getPublicUrl(path);
        d.image = pub.data.publicUrl;
        d.image_label = "Uploaded property image";
      }
      const result = id
        ? await db.from("properties").update(d).eq("id", id)
        : await db.from("properties").insert(d);
      if (result.error) {
        toast(`Could not save property: ${result.error.message}`, "error");
        return;
      }
      $("propertyModal").classList.add("hidden");
      toast("Property saved successfully.");
      await refreshAll();
    } catch (error) {
      toast(`Could not save property: ${error.message || error}`, "error");
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Save property";
    }
  }
  async function deleteProperty(id) {
    const p = properties.find((x) => x.id === id);
    if (!p || !confirm(`Delete “${p.name}”? This cannot be undone.`)) return;
    const { error } = await db.from("properties").delete().eq("id", id);
    if (error) {
      toast(`Delete failed: ${error.message}`, "error");
      return;
    }
    toast("Property deleted.");
    await refreshAll();
  }
  function renderClients() {
    const q = $("clientSearch").value.toLowerCase(),
      map = new Map();
    inquiries.forEach((i) => {
      const key = (i.email || i.mobile || i.full_name).toLowerCase();
      if (!map.has(key)) map.set(key, { ...i, count: 0, last: i.created_at });
      const c = map.get(key);
      c.count++;
      if (new Date(i.created_at) > new Date(c.last)) c.last = i.created_at;
    });
    const clients = [...map.values()]
      .filter((c) =>
        [c.full_name, c.email, c.mobile].join(" ").toLowerCase().includes(q),
      )
      .sort((a, b) => new Date(b.last) - new Date(a.last));
    $("clientsTable").innerHTML = clients.length
      ? clients
          .map(
            (c) =>
              `<tr><td><div class="client-cell"><span class="client-avatar">${esc(initials(c.full_name))}</span><span class="client-name">${esc(c.full_name)}</span></div></td><td>${esc(c.email)}</td><td>${esc(c.mobile)}</td><td>${c.count}</td><td>${dateLabel(c.last)}</td></tr>`,
          )
          .join("")
      : '<tr><td colspan="5" class="empty-cell">No clients found.</td></tr>';
  }
  function renderReports() {
    const period = $("reportPeriod").value,
      days = period === "all" ? Infinity : Number(period),
      cut = Date.now() - days * 86400000,
      items = inquiries.filter((i) => new Date(i.created_at).getTime() >= cut),
      contacted = inquiries.filter(
        (i) =>
          i.status === "Contacted" ||
          i.status === "Follow-up" ||
          i.status === "Closed",
      ).length;
    $("reportTotal").textContent = items.length;
    $("reportAverage").textContent =
      days === Infinity
        ? "—"
        : (items.length / Math.max(1, days / 7)).toFixed(1);
    $("reportResponse").textContent = inquiries.length
      ? Math.round((contacted / inquiries.length) * 100) + "%"
      : "0%";
    const stat = statuses.map((s) => [
      s,
      inquiries.filter((i) => i.status === s).length,
    ]);
    $("statusBreakdown").innerHTML = stat
      .map(
        ([s, n]) =>
          `<div class="break-row"><span>${s}</span><div class="bar-track"><div class="bar-fill ${s === "New" ? "" : s === "Contacted" ? "green" : s === "Follow-up" ? "amber" : "slate"}" style="width:${inquiries.length ? (100 * n) / inquiries.length : 0}%"></div></div><strong>${n}</strong></div>`,
      )
      .join("");
    const counts = new Map();
    inquiries.forEach((i) => {
      const name = i.properties?.name || "General inquiry";
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8);
    $("popularProperties").innerHTML = top.length
      ? top
          .map(
            ([name, n]) =>
              `<div class="popular-row"><strong>${esc(name)}</strong><span>${n} ${n === 1 ? "inquiry" : "inquiries"}</span></div>`,
          )
          .join("")
      : '<p class="empty-state">No inquiry data available yet.</p>';
    drawChart("reportChart", days === Infinity ? 30 : Math.min(days, 90));
  }
  function exportCSV() {
    const cols = [
      "Submitted At",
      "Client Name",
      "Email",
      "Mobile",
      "Property",
      "Preferred Location",
      "Budget",
      "Contact Method",
      "Message",
      "Status",
    ];
    const lines = [
      cols,
      ...inquiries.map((i) => [
        i.created_at,
        i.full_name,
        i.email,
        i.mobile,
        i.properties?.name || "",
        i.preferred_location || "",
        i.budget || "",
        i.contact_method || "",
        i.message || "",
        i.status || "New",
      ]),
    ];
    const csv = lines
      .map((r) =>
        r.map((v) => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(","),
      )
      .join("\r\n");
    const blob = new Blob(["\ufeff" + csv], {
        type: "text/csv;charset=utf-8;",
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `homex-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }
  function subscribeRealtime() {
    unsubscribe();
    channel = db
      .channel("homex-admin-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "inquiries" },
        (payload) => {
          const old = payload.old?.id;
          if (payload.eventType === "INSERT") {
            toast(
              `New inquiry received from ${payload.new.full_name || "a client"}.`,
            );
            refreshAll();
          } else if (
            payload.eventType === "UPDATE" ||
            payload.eventType === "DELETE"
          ) {
            refreshAll();
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "properties" },
        () => refreshAll(),
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT")
          toast(
            "Realtime connection interrupted. Data will refresh when reconnected.",
            "error",
          );
      });
  }
  function unsubscribe() {
    if (channel && db) db.removeChannel(channel);
    channel = null;
  }
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!db) {
      $("loginFeedback").textContent =
        "Set your real Supabase project URL and public anon key in the root supabase-config.js file.";
      return;
    }
    $("loginBtn").disabled = true;
    $("loginBtn").textContent = "Signing in…";
    const { data, error } = await db.auth.signInWithPassword({
      email: $("adminEmail").value.trim(),
      password: $("adminPassword").value,
    });
    $("loginBtn").disabled = false;
    $("loginBtn").innerHTML = "Sign in <span>→</span>";
    if (error) {
      $("loginFeedback").textContent = error.message;
      return;
    }
    await checkAdmin(data.session);
  });
  $("logoutBtn").addEventListener("click", async () => {
    unsubscribe();
    await db.auth.signOut();
    user = null;
    setAuthUI(false);
    toast("You have signed out.");
  });
  document
    .querySelectorAll(".nav-link")
    .forEach((b) => b.addEventListener("click", () => page(b.dataset.page)));
  document
    .querySelectorAll("[data-goto]")
    .forEach((b) => b.addEventListener("click", () => page(b.dataset.goto)));
  $("mobileMenu").addEventListener("click", () =>
    $("sidebar").classList.toggle("open"),
  );
  $("notificationBtn").addEventListener("click", () => page("messages"));
  ["inquirySearch", "statusFilter", "dateFilter"].forEach((id) =>
    $(id).addEventListener(
      id === "inquirySearch" ? "input" : "change",
      renderInbox,
    ),
  );
  $("refreshMessages").addEventListener("click", refreshAll);
  $("propertySearch").addEventListener("input", renderProperties);
  $("propertyStatusFilter").addEventListener("change", renderProperties);
  $("clientSearch").addEventListener("input", renderClients);
  $("reportPeriod").addEventListener("change", renderReports);
  $("exportCsv").addEventListener("click", exportCSV);
  $("addPropertyBtn").addEventListener("click", () => openProperty(null));
  $("propertyForm").addEventListener("submit", saveProperty);
  $("addVariantRow").addEventListener("click", () => {
    const rows = readVariantRows();
    rows.push({ floor_area: 0, tcp: 0, downpayment: 0, balance: 0, monthly_5yr: 0, monthly_10yr: 0, monthly_15yr: 0, monthly_20yr: 0 });
    renderVariantRows(rows);
  });
  document.addEventListener("click", async (e) => {
    const select = e.target.closest("[data-select-inquiry]"),
      open = e.target.closest("[data-open-inquiry]"),
      edit = e.target.closest("[data-edit-property]"),
      del = e.target.closest("[data-delete-property]"),
      copy = e.target.closest("[data-copy]"),
      quick = e.target.closest("[data-quick-status]"),
      removeVariant = e.target.closest("[data-remove-variant]");
    if (select || open) {
      const id =
        (select || open).dataset.selectInquiry ||
        (open && open.dataset.openInquiry);
      selectedInquiry = id;
      renderInbox();
    }
    if (edit) {
      const p = properties.find((x) => x.id === edit.dataset.editProperty);
      if (p) openProperty(p);
    }
    if (del) deleteProperty(del.dataset.deleteProperty);
    if (removeVariant) {
      const rows = readVariantRows();
      rows.splice(Number(removeVariant.dataset.removeVariant), 1);
      renderVariantRows(rows);
    }
    if (copy) {
      try {
        await navigator.clipboard.writeText(copy.dataset.copy || "");
        toast("Copied to clipboard.");
      } catch {
        toast("Clipboard access was blocked by the browser.", "error");
      }
    }
    if (quick) await updateStatus(quick.dataset.id, quick.dataset.quickStatus);
    if (
      e.target.matches("[data-close-modal]") ||
      e.target.closest("[data-close-modal]")
    )
      $("propertyModal").classList.add("hidden");
  });
  document.addEventListener("change", (e) => {
    if (e.target.matches("[data-update-status]"))
      updateStatus(e.target.dataset.updateStatus, e.target.value);
  });
  if (db) {
    db.auth.getSession().then(({ data }) => checkAdmin(data.session));
    db.auth.onAuthStateChange((_event, session) => {
      if (session?.user) checkAdmin(session);
      else {
        user = null;
        setAuthUI(false);
        unsubscribe();
      }
    });
  } else {
    setAuthUI(false);
    $("loginFeedback").textContent =
      "Admin portal is not connected yet. Add your Supabase project URL and public anon key in the root supabase-config.js file.";
  }
})();
