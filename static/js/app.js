async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

// Module-level chart instances to allow proper destroy/recreate
let _radarChart = null;
let _compareChart = null;
let _streak = 0;
let _notes = {};

function _estimateFinish(calendarWeeks) {
  if (!calendarWeeks) return "—";
  const d = new Date();
  d.setDate(d.getDate() + calendarWeeks * 7);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function _confetti() {
  const colors = ["#c45c26", "#1f6f5b", "#d7a441", "#14110b", "#fffaf2"];
  for (let i = 0; i < 80; i++) {
    const el = document.createElement("div");
    el.style.cssText = `
      position:fixed; top:-10px; left:${Math.random()*100}vw;
      width:8px; height:8px; border-radius:${Math.random()>0.5?"50%":"2px"};
      background:${colors[Math.floor(Math.random()*colors.length)]};
      animation: confetti-fall ${1.5+Math.random()*2}s ease-in forwards;
      z-index:9999; pointer-events:none;
      transform: rotate(${Math.random()*360}deg);
    `;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4000);
  }
}

// Inject confetti keyframes once
(function() {
  const s = document.createElement("style");
  s.textContent = `@keyframes confetti-fall {
    0%   { transform: translateY(0) rotate(0deg); opacity:1; }
    100% { transform: translateY(100vh) rotate(720deg); opacity:0; }
  }`;
  document.head.appendChild(s);
})();

function mdLite(text) {
  return (text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br>");
}

function showError(el, err) {
  if (!el) {
    alert(err.message || String(err));
    return;
  }
  el.innerHTML = `<p class="note warn">${err.message || String(err)}</p>`;
}

async function bootHome() {
  const s = await api("/api/state");
  const stats = document.getElementById("stats");
  const weeks = s.path ? s.path.calendar_weeks + " wks" : "—";
  const skills = s.profile?.current_skills?.length || 0;
  const goal = s.profile?.goals?.[0]?.title || "—";
  stats.innerHTML = [
    ["Catalog", s.catalog_size + " items"],
    ["Engine", s.llm ? "Path Forge + Groq" : "Path Forge ML"],
    ["Skills unlocked", skills || "—"],
    ["Calendar", s.path ? weeks : "No path yet"],
    s.streak > 0 ? ["🔥 Streak", s.streak + (s.streak === 1 ? " day" : " days")] : null,
  ]
    .filter(Boolean)
    .map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`)
    .join("");

  const grid = document.getElementById("career-grid");
  grid.innerHTML = Object.entries(s.roles)
    .map(
      ([role, meta]) => `
      <article class="career">
        <h3>${role.replace(/\b\w/g, (c) => c.toUpperCase())}</h3>
        <small>${meta.domain}</small>
        <p>${meta.skills.slice(0, 4).join(" · ")}</p>
        <button class="btn primary" data-role="${role}">Use this path</button>
      </article>`
    )
    .join("");
  grid.querySelectorAll("button").forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      btn.textContent = "Building…";
      try {
        await api("/api/template", { method: "POST", body: JSON.stringify({ role: btn.dataset.role }) });
        window.location.href = "/path";
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "Use this path";
        alert(err.message);
      }
    };
  });
}

async function bootChat() {
  const s = await api("/api/state");
  const log = document.getElementById("chat-log");
  const draw = (messages) => {
    log.innerHTML = (messages || [])
      .map((m) => `<div class="bubble ${m.role}">${mdLite(m.content)}</div>`)
      .join("") || `<div class="bubble assistant">Tell me your goal, hours, and what you already know.</div>`;
    log.scrollTop = log.scrollHeight;
  };
  draw(s.messages);
  const p = s.profile || {};
  document.getElementById("p-name").value = p.name || "";
  document.getElementById("p-level").value = p.skill_level || "beginner";
  document.getElementById("p-hours").value = p.weekly_hours || 10;
  document.getElementById("p-hours-val").textContent = p.weekly_hours || 10;
  document.getElementById("p-style").value = p.preferred_style || "hands-on";
  document.getElementById("p-hours").oninput = (e) => {
    document.getElementById("p-hours-val").textContent = e.target.value;
  };
  document.getElementById("save-profile").onclick = async () => {
    try {
      await api("/api/profile", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("p-name").value,
          skill_level: document.getElementById("p-level").value,
          weekly_hours: document.getElementById("p-hours").value,
          preferred_style: document.getElementById("p-style").value,
        }),
      });
      alert("Saved. The calendar was rebuilt from your hours and style.");
    } catch (err) {
      alert(err.message);
    }
  };
  const prompts = [
    "I know Python basics and want to become a data scientist in 6 months, 10 hours per week",
    "I'm a beginner in web development and prefer hands-on projects",
    "Help me transition to cloud computing with AWS, 8 hours per week",
  ];
  document.getElementById("prompts").innerHTML = prompts
    .map((t) => `<button type="button">${t.slice(0, 48)}…</button>`)
    .join("");
  document.getElementById("prompts").querySelectorAll("button").forEach((b, i) => {
    b.onclick = () => sendChat(prompts[i], draw);
  });
  document.getElementById("chat-form").onsubmit = (e) => {
    e.preventDefault();
    const input = document.getElementById("chat-input");
    sendChat(input.value, draw);
    input.value = "";
  };
}

async function sendChat(message, draw) {
  if (!message.trim()) return;
  try {
    const data = await api("/api/chat", { method: "POST", body: JSON.stringify({ message }) });
    draw(data.messages);
  } catch (err) {
    draw([{ role: "assistant", content: err.message }]);
  }
}

function renderWeekPlan(path) {
  const box = document.getElementById("week-plan");
  if (!box) return;
  const week = path?.this_week;
  const deadline = path?.deadline;
  if (!week && !deadline) {
    box.innerHTML = "";
    return;
  }
  const items = (week?.items || [])
    .map((i) => `<li><strong>${i.title}</strong> · ${i.item_type} · ~${Math.round(i.hours)}h</li>`)
    .join("");
  const warn = deadline && !deadline.fits ? "warn" : "";
  box.innerHTML = `
    ${deadline?.message ? `<p class="note ${warn}">${deadline.message}</p>` : ""}
    <div class="panel">
      <h3>This week</h3>
      <p class="hint">${week?.guidance || ""}</p>
      <ul>${items || "<li>Nothing queued — mark progress or generate a path.</li>"}</ul>
    </div>`;
}

function renderPath(path, progress) {
  const kpis = document.getElementById("path-kpis");
  const note = document.getElementById("path-note");
  const timeline = document.getElementById("timeline");
  if (!path || !path.items?.length) {
    kpis.innerHTML = "";
    if (note) note.innerHTML = "";
    renderWeekPlan(null);
    timeline.innerHTML = `<p class="note">Pick a career on Studio, take the Quiz, or chat a goal, then generate.</p>`;
    return;
  }

  // Count done items using progress data
  const prog = progress || {};
  const doneIds = new Set(Object.entries(prog).filter(([,v]) => v.status === "completed").map(([id]) => id));
  const doneCount = path.items.filter(i => doneIds.has(i.id)).length;

  kpis.innerHTML = [
    ["Items", path.count],
    ["Calendar", path.calendar_weeks + " wks"],
    ["Study hours", Math.round(path.study_hours)],
    ["Coverage", Math.round(path.coverage * 100) + "%"],
    ["Est. finish", _estimateFinish(path.calendar_weeks)],
    doneCount > 0 ? ["Done", `${doneCount}/${path.count}`] : null,
  ]
    .filter(Boolean)
    .map(([k, v]) => `<div class="kpi"><b>${v}</b><span>${k}</span></div>`)
    .join("");

  note.innerHTML = `<p class="note">Intensity: <strong>${path.intensity}</strong>. Prerequisites are injected so advanced items never appear first.</p>`;
  renderWeekPlan(path);

  timeline.innerHTML = path.items
    .map((item) => {
      const isDone = doneIds.has(item.id);
      const week = item.calendar_week ? ` · week ${item.calendar_week}` : "";
      const doneClass = isDone ? " step-done" : "";
      const typeClass = ` ${item.item_type}-step`;
      const doneBadge = isDone
        ? `<span class="done-badge">✓ Completed</span>`
        : "";
      return `<article class="step${doneClass}${typeClass}" data-item="${item.id}">
        <div class="dot ${item.item_type}${isDone ? " dot-done" : ""}"></div>
        <div>
          <div class="meta">${item.item_type} · ${item.domain} · <span class="level-pill level-${item.level}">${item.level}</span>${week} · match ${Math.round(item.score * 100)}%${doneBadge ? " " : ""}${doneBadge}</div>
          <h3 style="${isDone ? "text-decoration:line-through;opacity:0.55" : ""}">${item.title}</h3>
          ${isDone ? "" : `<p>${item.description}</p>`}
          <div class="tags">${(item.skills_taught || []).map((s) => `<span class="tag">${s}</span>`).join("")}</div>
          ${isDone ? "" : `
          <div class="why">${mdLite(item.explanation)}</div>
          <div class="score-bars">
            ${Object.entries(item.breakdown || {})
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5)
              .map(([k, v]) => `
                <div class="bar-row">
                  <span class="bar-label">${k}</span>
                  <div class="bar-track"><div class="bar-fill" style="width:${Math.round(v*100)}%"></div></div>
                  <span class="bar-pct">${Math.round(v*100)}%</span>
                </div>`).join("")}
          </div>
          <div class="fb">
            <button data-id="${item.id}" data-s="1">👍 Helpful</button>
            <button data-id="${item.id}" data-s="-1">👎 Skip similar</button>
            <button class="swap-btn" data-id="${item.id}">⇄ Swap</button>
          </div>
          <div class="alts" id="alts-${item.id}"></div>
          <div class="note-section" style="margin-top:0.6rem">
            <textarea class="item-note" data-id="${item.id}" placeholder="Add a note or reflection…" rows="2" style="width:100%;padding:0.5rem 0.7rem;border-radius:10px;border:1px solid var(--line);font-family:inherit;font-size:0.85rem;resize:vertical;background:#fff">${_notes[item.id] || ""}</textarea>
            <button class="save-note-btn btn ghost" data-id="${item.id}" style="margin-top:0.3rem;padding:0.35rem 0.8rem;font-size:0.8rem">Save note</button>
          </div>`}
        </div>
      </article>`;
    })
    .join("");

  timeline.querySelectorAll(".fb button[data-s]").forEach((b) => {
    b.onclick = async () => {
      b.disabled = true;
      try {
        const data = await api("/api/feedback", {
          method: "POST",
          body: JSON.stringify({ item_id: b.dataset.id, score: Number(b.dataset.s) }),
        });
        renderPath(data.path, prog);
      } catch (err) {
        alert(err.message);
      } finally {
        b.disabled = false;
      }
    };
  });
  timeline.querySelectorAll(".swap-btn").forEach((b) => {
    b.onclick = () => loadAlts(b.dataset.id);
  });

  // Load existing notes
  api("/api/notes").then(data => {
    _notes = data.notes || {};
    timeline.querySelectorAll(".item-note").forEach(ta => {
      ta.value = _notes[ta.dataset.id] || "";
    });
  }).catch(() => {});

  timeline.querySelectorAll(".save-note-btn").forEach(btn => {
    btn.onclick = async () => {
      const ta = timeline.querySelector(`.item-note[data-id="${btn.dataset.id}"]`);
      btn.textContent = "Saving…";
      btn.disabled = true;
      try {
        await api("/api/notes", { method: "POST", body: JSON.stringify({ item_id: btn.dataset.id, note: ta.value }) });
        _notes[btn.dataset.id] = ta.value;
        btn.textContent = "✓ Saved";
        setTimeout(() => { btn.textContent = "Save note"; btn.disabled = false; }, 1500);
      } catch(e) {
        btn.textContent = "Save note";
        btn.disabled = false;
      }
    };
  });
}

async function loadAlts(itemId) {
  const box = document.getElementById(`alts-${itemId}`);
  if (!box) return;
  box.innerHTML = "<p class='hint'>Finding alternatives…</p>";
  try {
    const data = await api(`/api/alternatives/${itemId}`);
    if (!data.alternatives?.length) {
      box.innerHTML = "<p class='hint'>No close swaps in the catalog.</p>";
      return;
    }
    box.innerHTML = data.alternatives
      .map(
        (a) => `<button type="button" class="chip-swap" data-new="${a.id}">${a.title} · ${Math.round(a.score * 100)}%</button>`
      )
      .join("");
    box.querySelectorAll(".chip-swap").forEach((btn) => {
      btn.onclick = async () => {
        const swapped = await api("/api/swap", {
          method: "POST",
          body: JSON.stringify({ old_id: itemId, new_id: btn.dataset.new }),
        });
        renderPath(swapped.path);
      };
    });
  } catch (err) {
    box.innerHTML = `<p class="hint">${err.message}</p>`;
  }
}

async function bootPath() {
  const note = document.getElementById("path-note");
  const timeline = document.getElementById("timeline");
  try {
    timeline.innerHTML = `<p class="note" id="path-loading">Loading your roadmap…</p>`;
    const s = await api("/api/state");
    if (s.path) document.getElementById("intensity").value = s.path.intensity || "balanced";
    renderPath(s.path, s.progress || {});
  } catch (err) {
    showError(note, err);
  }
  document.getElementById("path-form").onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector("button[type=submit]");
    const intensity = document.getElementById("intensity").value;
    const timeline = document.getElementById("timeline");
    btn.disabled = true;
    btn.textContent = "Building…";
    timeline.innerHTML = `<p class="note">Ranking ${intensity} path… this takes a second.</p>`;
    try {
      const s = await api("/api/state");
      const data = await api("/api/path", { method: "POST", body: JSON.stringify({ intensity }) });
      renderPath(data.path, s.progress || {});
    } catch (err) {
      showError(note, err);
    } finally {
      btn.disabled = false;
      btn.textContent = "Generate";
    }
  };
}

async function bootDash() {
  await renderDash();

  document.getElementById("progress-form").onsubmit = async (e) => {
    e.preventDefault();
    const sel = document.getElementById("prog-item");
    const statusVal = document.getElementById("prog-status").value;
    try {
      const res = await api("/api/progress", {
        method: "POST",
        body: JSON.stringify({ item_id: sel.value, status: statusVal }),
      });
      // Re-render dashboard with fresh data from the response
      await renderDash(res.progress, res.path, res.profile);
    } catch (err) {
      alert(err.message);
    }
  };
}

async function renderDash(progressOverride, pathOverride, profileOverride) {
  // Fetch fresh state or use data already returned by /api/progress
  let progress, path, profile;
  if (progressOverride && pathOverride && profileOverride) {
    progress = progressOverride;
    path = pathOverride;
    profile = profileOverride;
  } else {
    const s = await api("/api/state");
    _streak = s.streak || 0;
    progress = s.progress;
    path = s.path;
    profile = s.profile;
  }

  const kpis = document.getElementById("dash-kpis");

  if (!path || !path.items?.length) {
    // Check if this is actually an "all completed" state
    const completedCount = Object.values(progress || {}).filter((v) => v.status === "completed").length;
    if (completedCount > 0) {
      kpis.innerHTML = [
        ["Complete", "100%"],
        ["Done", `${completedCount}/${completedCount}`],
        ["Skills", (profile.current_skills || []).length],
        ["Hours/wk", profile.weekly_hours],
      ]
        .map(([k, v]) => `<div class="kpi"><b>${v}</b><span>${k}</span></div>`)
        .join("");
      document.getElementById("next-action").innerHTML = `
        <h3>🎉 Path complete!</h3>
        <p>You finished every item on your roadmap. Your skills have been updated.</p>
        <a class="btn primary" href="/" style="margin-top:0.8rem;display:inline-flex">Start a new path</a>`;
      _confetti();
      const weekCard = document.getElementById("week-card");
      if (weekCard) weekCard.innerHTML = `<h3>All done!</h3><p>Pick a new career goal on the home page to continue growing.</p>`;
      document.getElementById("prog-item").innerHTML = `<option disabled>All items completed ✓</option>`;
      document.getElementById("prog-table").innerHTML = `
        <thead><tr><th>Status</th><th>Count</th></tr></thead>
        <tbody><tr><td><span style="color:#1f6f5b;font-weight:600">completed</span></td><td>${completedCount}</td></tr></tbody>`;
      return;
    }
    kpis.innerHTML = `<p class="note">Generate a roadmap first from the <a href="/path">Roadmap</a> page.</p>`;
    document.getElementById("next-action").innerHTML = "";
    const weekCard = document.getElementById("week-card");
    if (weekCard) weekCard.innerHTML = "";
    document.getElementById("prog-item").innerHTML = `<option disabled>No items yet</option>`;
    return;
  }

  // Build a combined item list: active path items + any completed items not in the current path
  const pathItemIds = new Set(path.items.map((i) => i.id));
  const completedIds = Object.entries(progress)
    .filter(([, v]) => v.status === "completed")
    .map(([id]) => id);

  // Count total = active path items + completed items removed from path
  const completedNotInPath = completedIds.filter((id) => !pathItemIds.has(id));
  const totalItems = path.items.length + completedNotInPath.length;
  const doneCount = completedIds.length; // all completed, wherever they are
  const pct = totalItems ? Math.round((doneCount / totalItems) * 100) : 0;

  kpis.innerHTML = [
    ["Complete", pct + "%"],
    ["Done", `${doneCount}/${totalItems}`],
    ["Skills", (profile.current_skills || []).length],
    ["Hours/wk", profile.weekly_hours],
    _streak > 0 ? ["🔥 Streak", _streak + " day" + (_streak === 1 ? "" : "s")] : null,
  ].filter(Boolean)
    .map(([k, v]) => `<div class="kpi"><b>${v}</b><span>${k}</span></div>`)
    .join("");

  const remaining = path.items.filter((i) => progress[i.id]?.status !== "completed");
  const nxt = remaining[0];
  document.getElementById("next-action").innerHTML = nxt
    ? `<h3>Next action</h3><p><strong>${nxt.title}</strong> — ${nxt.description}</p>`
    : `<h3>🎉 Path complete!</h3><p>You finished every item on this roadmap.</p>`;

  if (!nxt) _confetti();

  const week = path.this_week;
  const weekCard = document.getElementById("week-card");
  if (weekCard) {
    // Show this week plan + upcoming milestones
    const upcomingMilestones = (path.milestones || [])
      .filter(m => !progress[m.item_id] || progress[m.item_id].status !== "completed")
      .slice(0, 3);
    const msHtml = upcomingMilestones.length
      ? `<div style="margin-top:0.8rem"><strong>Upcoming milestones</strong>
          <ul style="margin:0.4rem 0 0;padding-left:1.2rem">
            ${upcomingMilestones.map(m =>
              `<li style="margin:0.3rem 0;font-size:0.9rem">
                <span style="color:var(--accent-2)">Week ${m.week}</span> — ${m.title}
              </li>`).join("")}
          </ul></div>`
      : `<p style="margin-top:0.6rem;font-size:0.85rem;color:var(--muted)">All milestones reached! 🎯</p>`;
    weekCard.innerHTML = `<h3>This week</h3><p>${week?.guidance || ""}</p>${msHtml}`;
  }

  // Rebuild the item selector (only active path items — completed ones were removed from path)
  const sel = document.getElementById("prog-item");
  sel.innerHTML = path.items.map((i) => {
    const st = progress[i.id]?.status || "not_started";
    const label = st === "completed" ? `✓ ${i.title}` : i.title;
    return `<option value="${i.id}">${label}</option>`;
  }).join("");

  // Status table with color badges — show active path items with their progress status
  const statusColor = { completed: "#1f6f5b", in_progress: "#c45c26", not_started: "#6e675c" };

  // Active path items
  const activeRows = path.items.map((i) => {
    const rawStatus = progress[i.id]?.status || "not_started";
    const label = rawStatus.replace(/_/g, " ");
    const color = statusColor[rawStatus] || "#6e675c";
    return `<tr>
      <td>${i.title}</td>
      <td>${i.item_type}</td>
      <td>${i.domain}</td>
      <td><span style="color:${color};font-weight:600">${label}</span></td>
    </tr>`;
  }).join("");

  document.getElementById("prog-table").innerHTML =
    `<thead><tr><th>Item</th><th>Type</th><th>Domain</th><th>Status</th></tr></thead>
     <tbody>${activeRows}</tbody>`;

  // Skill radar
  const labels = [...new Set([
    ...(profile.target_skills || []),
    ...path.items.flatMap((i) => i.skills_taught),
  ])].slice(0, 10);

  if (!labels.length) return;
  const have = new Set((profile.current_skills || []).map((x) => x.toLowerCase()));
  const radar = document.getElementById("radar");
  if (_radarChart) { _radarChart.destroy(); _radarChart = null; }
  _radarChart = new Chart(radar, {
    type: "radar",
    data: {
      labels,
      datasets: [
        {
          label: "Current",
          data: labels.map((l) => (have.has(l.toLowerCase()) ? 1 : 0.15)),
          backgroundColor: "rgba(196, 92, 38, 0.25)",
          borderColor: "#c45c26",
        },
        {
          label: "Target",
          data: labels.map(() => 1),
          backgroundColor: "rgba(31, 111, 91, 0.12)",
          borderColor: "#1f6f5b",
        },
      ],
    },
    options: { scales: { r: { min: 0, max: 1 } } },
  });
}

async function bootCompare() {
  const box = document.getElementById("variants");
  const draw = (variants) => {
    box.innerHTML = Object.entries(variants || {})
      .map(
        ([k, v]) => `<article class="variant">
          <h3>${k}</h3>
          <p>${v.count} items · ${v.calendar_weeks} weeks · ${Math.round(v.coverage * 100)}% coverage</p>
          <small>${Math.round(v.study_hours)} study hours · ${v.milestones} milestones</small>
          <button class="btn primary" data-k="${k}">Use ${k}</button>
        </article>`
      )
      .join("") || `<p class="note">Set a goal, then compute all three intensities.</p>`;
    box.querySelectorAll("button").forEach((b) => {
      b.onclick = async () => {
        try {
          await api("/api/use-variant", { method: "POST", body: JSON.stringify({ intensity: b.dataset.k }) });
          window.location.href = "/path";
        } catch (err) {
          alert(err.message);
        }
      };
    });
    const labels = Object.keys(variants || {});
    const ctx = document.getElementById("compare-chart");
    if (_compareChart) { _compareChart.destroy(); _compareChart = null; }
    if (!labels.length) return;
    _compareChart = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          { label: "Weeks", data: labels.map((k) => variants[k].calendar_weeks), backgroundColor: "#c45c26" },
          { label: "Coverage %", data: labels.map((k) => Math.round(variants[k].coverage * 100)), backgroundColor: "#1f6f5b" },
        ],
      },
    });
  };
  const s = await api("/api/state");
  draw(s.variants);
  document.getElementById("compute").onclick = async () => {
    try {
      const data = await api("/api/variants", { method: "POST", body: JSON.stringify({ intensity: "balanced" }) });
      draw(data.variants);
    } catch (err) {
      alert(err.message);
    }
  };
}

async function bootQuiz() {
  const form = document.getElementById("quiz-form");
  const status = document.getElementById("quiz-status");
  const data = await api("/api/quiz");
  form.innerHTML = (data.questions || [])
    .map(
      (q) => `<div class="quiz-card">
        <p class="quiz-q">${q.prompt}</p>
        ${q.options
          .map(
            (o) => `<label class="quiz-opt">
              <input type="radio" name="${q.id}" value="${o.id}" required />
              <span>${o.label}</span>
            </label>`
          )
          .join("")}
      </div>`
    )
    .join("") + `<button class="btn primary" type="submit">Build my path</button>`;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const answers = {};
    for (const q of data.questions) {
      const picked = form.querySelector(`input[name="${q.id}"]:checked`);
      if (!picked) {
        status.innerHTML = `<p class="note warn">Answer every question.</p>`;
        return;
      }
      answers[q.id] = picked.value;
    }
    try {
      const result = await api("/api/quiz", { method: "POST", body: JSON.stringify({ answers }) });
      status.innerHTML = `
        <div class="note" style="margin-top:1rem">
          <strong>✓ Profile built!</strong><br>
          Career: <strong>${result.result.role}</strong> ·
          Level: <strong>${result.result.skill_level}</strong> ·
          <strong>${result.result.weekly_hours}h/week</strong><br>
          <span style="color:var(--muted);font-size:0.85rem">Opening your roadmap in 2 seconds…</span>
        </div>`;
      setTimeout(() => { window.location.href = "/path"; }, 2000);
    } catch (err) {
      showError(status, err);
    }
  };
}
