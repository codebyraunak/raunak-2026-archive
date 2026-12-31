/* Raunak Kumar — 2026 Verified Archive Frontend */

const state = {
  archive: null,
  proof: null,
  immutableManifest: null,
  activeCategory: 'all',
  searchQuery: '',
  activeEra: 'foundations',
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function announce(msg) {
  const el = $('#sr-announcer');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => {
    el.textContent = msg;
  }, 40);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatKB(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

/* ==========================================================================
   1. Two-state Theme Toggle (Modern Web Guidance: system default vs opposite)
   ========================================================================== */
function initThemeToggle() {
  const meta = $('meta[name="color-scheme"]');
  const btn = $('#theme-toggle');
  if (!meta || !btn) return;

  const getSystemScheme = () =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

  const getStored = () => {
    try {
      const v = localStorage.getItem('color-scheme');
      return v === 'light' || v === 'dark' ? v : null;
    } catch {
      return null;
    }
  };

  const applyScheme = (val) => {
    meta.content = val || 'light dark';
  };

  btn.addEventListener('click', () => {
    const stored = getStored();
    const system = getSystemScheme();
    const currentlyRendered = stored || system;
    const target = currentlyRendered === 'dark' ? 'light' : 'dark';

    try {
      if (target === system) {
        localStorage.removeItem('color-scheme');
        applyScheme(null);
        announce(`Theme reset to system preference (${system}).`);
      } else {
        localStorage.setItem('color-scheme', target);
        applyScheme(target);
        announce(`Theme switched to ${target} mode.`);
      }
    } catch {
      applyScheme(target);
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') {
      applyScheme(e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null);
    }
  });
}

/* ==========================================================================
   2. Scroll Progress Fallback (Modern Web Guidance)
   ========================================================================== */
function initScrollFallback() {
  const bar = $('#scroll-progress');
  if (!bar) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (CSS.supports('animation-timeline', 'scroll()')) return;

  const update = () => {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
    bar.style.transform = `scaleX(${ratio})`;
  };
  window.addEventListener('scroll', update, { passive: true });
  update();
}

/* ==========================================================================
   3. Accessible Tablists with Arrow-Key Fallback + hidden="until-found" Sync
   ========================================================================== */
function wireTablist(tablistEl, onSelect) {
  if (!tablistEl) return;
  const tabs = $$('[role="tab"]', tablistEl);

  const selectTab = (tab, moveFocus = false) => {
    for (const t of tabs) {
      const selected = t === tab;
      t.setAttribute('aria-selected', String(selected));
      t.toggleAttribute('focusgroupstart', selected);
      t.tabIndex = selected ? 0 : -1;
    }
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (moveFocus) tab.focus();
    onSelect(tab);
  };

  tabs.forEach((tab, idx) => {
    tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
    tab.addEventListener('click', () => selectTab(tab, false));
    tab.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight') next = tabs[(idx + 1) % tabs.length];
      else if (e.key === 'ArrowLeft') next = tabs[(idx - 1 + tabs.length) % tabs.length];
      else if (e.key === 'Home') next = tabs[0];
      else if (e.key === 'End') next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        selectTab(next, true);
      }
    });
  });

  return selectTab;
}

/* ==========================================================================
   4. Native <dialog> Light-Dismiss Fallback + Reset returnValue
   ========================================================================== */
function initReceiptDialog() {
  const dialog = $('#receipt-dialog');
  if (!dialog) return;

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
  });

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) dialog.close();
    });
  }
}

function openArtifactReceipt(artifactId) {
  const art = state.archive?.artifacts.find((a) => a.id === artifactId);
  const dialog = $('#receipt-dialog');
  if (!art || !dialog) return;

  $('#receipt-dialog-meta').textContent = `${art.date} · ${art.eraLabel} · ${art.status}`;
  $('#receipt-dialog-title').textContent = art.title;

  const langEntries = Object.entries(art.languages || {})
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<code>${escapeHtml(k)}: ${formatKB(v)}</code>`)
    .join(' ');

  const commitsHtml = art.evidenceCommits
    .map(
      (c) => `<li><span class="mono muted-note">${escapeHtml(c.date)}</span><span>${escapeHtml(c.msg)}</span></li>`
    )
    .join('');

  $('#receipt-dialog-body').innerHTML = `
    <p><strong>${escapeHtml(art.summary)}</strong></p>
    <p>${escapeHtml(art.story)}</p>
    <p class="artifact-lesson">${escapeHtml(art.lesson)}</p>
    <h2 style="font-size:0.9rem;margin:1rem 0 0.35rem;">Verified Commit Receipts</h2>
    <ul class="commit-list">${commitsHtml}</ul>
    <p class="muted-note"><strong>Verified size &amp; stack:</strong> ${formatKB(art.bytes)} across ${art.commits} logged commits · ${langEntries}</p>
  `;

  const links = [
    `<a href="${escapeHtml(art.repoUrl)}" target="_blank" rel="noopener">GitHub Repository ↗</a>`,
  ];
  if (art.liveUrl) {
    links.push(`<a href="${escapeHtml(art.liveUrl)}" target="_blank" rel="noopener">Live Deployment ↗</a>`);
  }
  $('#receipt-dialog-links').innerHTML = links.join('');

  dialog.showModal();
}

/* ==========================================================================
   5. Canonical Browser SHA-256 Re-Computation (Matches Server Deterministically)
   ========================================================================== */
function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonicalStringify).join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalStringify(value[k])).join(',') + '}';
}

async function computeBrowserSha256(manifest) {
  const encoded = new TextEncoder().encode(canonicalStringify(manifest));
  const buf = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/* ==========================================================================
   6. Render Sections from Verified Archive Data
   ========================================================================== */
function renderEras() {
  const container = $('#era-panels');
  if (!container || !state.archive) return;

  container.innerHTML = state.archive.eras
    .map((era, idx) => {
      const arts = state.archive.artifacts.filter((a) => a.era === era.id);
      const artList = arts.map((a) => `<code>${escapeHtml(a.title)}</code>`).join(' · ');
      return `
        <div role="tabpanel" id="era-panel-${era.id}" aria-labelledby="era-tab-${era.id}" ${idx === 0 ? 'tabindex="0"' : 'hidden="until-found"'}>
          <div class="era-panel-card">
            <div>
              <h3>${escapeHtml(era.theme)}</h3>
              <p>${escapeHtml(era.summary)}</p>
              <p class="muted-note" style="margin-top:0.75rem;">Milestones: ${artList}</p>
            </div>
            <div class="era-stat-box">
              <span>Peak Artifact Depth</span>
              <strong>${formatKB(era.peakBytes)}</strong>
              <span style="margin-top:0.35rem;">${escapeHtml(era.months)}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const selectEraTab = wireTablist($('#era-tablist'), (tab) => {
    const id = tab.dataset.era;
    state.activeEra = id;
    $$('[role="tabpanel"]', container).forEach((panel) => {
      const active = panel.id === `era-panel-${id}`;
      if (active) {
        panel.removeAttribute('hidden');
        panel.tabIndex = 0;
      } else {
        panel.setAttribute('hidden', 'until-found');
        panel.removeAttribute('tabindex');
      }
    });
  });

  $$('[role="tabpanel"]', container).forEach((panel) => {
    panel.addEventListener('beforematch', () => {
      const eraId = panel.id.replace('era-panel-', '');
      const tab = $(`#era-tab-${eraId}`);
      if (tab && selectEraTab) selectEraTab(tab, false);
    });
  });
}

function renderActivity() {
  const { calendar, monthly, languages } = state.archive;

  // 1. 365-Day Heatmap
  const hm = $('#heatmap-grid');
  const readout = $('#heatmap-readout');
  if (hm) {
    const levelFor = (c) => {
      if (c === 0) return 0;
      if (c <= 2) return 1;
      if (c <= 6) return 2;
      if (c <= 14) return 3;
      return 4;
    };

    hm.innerHTML = calendar
      .map((d) => {
        const lvl = levelFor(d.count);
        const label = `${d.date}: ${d.count} contribution${d.count === 1 ? '' : 's'}`;
        return `<button type="button" class="hm-cell hm-lvl-${lvl}" data-date="${d.date}" data-count="${d.count}" aria-label="${label}"></button>`;
      })
      .join('');

    const showDay = (el) => {
      if (!el?.classList.contains('hm-cell')) return;
      const dt = el.dataset.date;
      const cnt = Number(el.dataset.count);
      const peakNote = dt === '2026-10-12' ? ' · Peak day of 2026!' : '';
      readout.textContent = `${dt} · ${cnt} contribution${cnt === 1 ? '' : 's'}${peakNote}`;
    };

    hm.addEventListener('mouseover', (e) => showDay(e.target));
    hm.addEventListener('focusin', (e) => showDay(e.target));
    hm.addEventListener('click', (e) => showDay(e.target));
  }

  // 2. Monthly Bar Chart
  const mc = $('#monthly-chart');
  const mCap = $('#monthly-caption');
  const maxMonth = Math.max(...monthly.map((m) => m.count), 1);
  if (mc) {
    mc.innerHTML = monthly
      .map((m) => {
        const pct = m.count === 0 ? 2 : Math.max(6, Math.round((m.count / maxMonth) * 100));
        return `
          <button type="button" class="month-col" data-month="${m.month}" aria-label="${m.label} 2026: ${m.count} contributions. ${escapeHtml(m.note)}">
            <span class="month-val">${m.count}</span>
            <span class="month-bar-track">
              <span class="month-bar ${m.count === 0 ? 'is-zero' : ''}" style="height:${pct}%"></span>
            </span>
            <span class="month-lbl">${m.label}</span>
          </button>
        `;
      })
      .join('');

    mc.addEventListener('click', (e) => {
      const col = e.target.closest('.month-col');
      if (!col) return;
      const m = monthly.find((x) => x.month === col.dataset.month);
      if (m && mCap) {
        mCap.textContent = `${m.label} 2026 (${m.count} contributions): ${m.note}`;
      }
    });
  }

  // 3. Language Breakdown
  const lb = $('#language-bars');
  const totalBytes = languages.reduce((acc, l) => acc + l.bytes, 0) || 1;
  if (lb) {
    lb.innerHTML = languages
      .slice(0, 7)
      .map((l) => {
        const pct = ((l.bytes / totalBytes) * 100).toFixed(1);
        return `
          <div>
            <div class="lang-row-head">
              <strong>${escapeHtml(l.name)}</strong>
              <span class="mono muted-note">${formatKB(l.bytes)} (${pct}%)</span>
            </div>
            <div class="lang-track" aria-hidden="true">
              <div class="lang-fill" style="width:${Math.max(2, Number(pct))}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 4. Semantic Data Table Alternative
  const tbody = $('#monthly-table-body');
  if (tbody) {
    tbody.innerHTML = monthly
      .map(
        (m) => `
          <tr>
            <th scope="row">${escapeHtml(m.label)} 2026</th>
            <td class="mono">${m.count}</td>
            <td>${escapeHtml(m.note)}</td>
          </tr>
        `
      )
      .join('');
  }

  // Wire Visual / Table switcher tabs
  const selectChartTab = wireTablist($('#chart-view-tablist'), (tab) => {
    const view = tab.dataset.view;
    const pVisual = $('#panel-visual');
    const pTable = $('#panel-table');
    if (view === 'visual') {
      pVisual.removeAttribute('hidden');
      pVisual.tabIndex = 0;
      pTable.setAttribute('hidden', 'until-found');
      pTable.removeAttribute('tabindex');
    } else {
      pTable.removeAttribute('hidden');
      pTable.tabIndex = 0;
      pVisual.setAttribute('hidden', 'until-found');
      pVisual.removeAttribute('tabindex');
    }
  });

  ['#panel-visual', '#panel-table'].forEach((sel) => {
    const p = $(sel);
    p?.addEventListener('beforematch', () => {
      const targetTab = sel === '#panel-visual' ? $('#tab-visual') : $('#tab-table');
      if (targetTab && selectChartTab) selectChartTab(targetTab, false);
    });
  });
}

function renderVault() {
  const grid = $('#vault-grid');
  const countEl = $('#vault-count');
  if (!grid || !state.archive) return;

  const q = state.searchQuery.trim().toLowerCase();
  const filtered = state.archive.artifacts.filter((a) => {
    const catOk = state.activeCategory === 'all' || a.category === state.activeCategory;
    if (!catOk) return false;
    if (!q) return true;
    const hay = `${a.title} ${a.repo} ${a.summary} ${a.story} ${a.lesson} ${a.stack.join(' ')} ${a.evidenceCommits.map((c) => c.msg).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });

  if (countEl) {
    countEl.textContent = `Showing ${filtered.length} of ${state.archive.artifacts.length} verified 2026 artifacts.`;
  }

  if (filtered.length === 0) {
    grid.innerHTML = `<li class="artifact-card"><p class="muted-note" style="margin:0;">No 2026 artifacts matched "${escapeHtml(state.searchQuery)}". Try clearing the filter.</p></li>`;
    return;
  }

  grid.innerHTML = filtered
    .map(
      (a) => `
      <li class="artifact-card">
        <div class="artifact-top mono">
          <span class="artifact-date">${escapeHtml(a.date)} · ${formatKB(a.bytes)}</span>
          <span class="status-tag">${escapeHtml(a.status)}</span>
        </div>
        <h3>${escapeHtml(a.title)}</h3>
        <p class="artifact-summary">${escapeHtml(a.summary)}</p>
        <p class="artifact-lesson">${escapeHtml(a.lesson)}</p>
        <ul class="stack-list" role="list">
          ${a.stack.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
        </ul>
        <div class="artifact-foot">
          <div class="artifact-links">
            <a href="${escapeHtml(a.repoUrl)}" target="_blank" rel="noopener">Repo ↗</a>
            ${a.liveUrl ? `<a href="${escapeHtml(a.liveUrl)}" target="_blank" rel="noopener">Live ↗</a>` : ''}
          </div>
          <button type="button" class="btn btn-ghost inspect-receipt-btn" data-artifact-id="${escapeHtml(a.id)}">
            Inspect Receipt
          </button>
        </div>
      </li>
    `
    )
    .join('');
}

function initVaultControls() {
  wireTablist($('#vault-filter-tablist'), (tab) => {
    state.activeCategory = tab.dataset.category || 'all';
    renderVault();
  });

  const search = $('#vault-search');
  search?.addEventListener('input', () => {
    state.searchQuery = search.value;
    renderVault();
  });

  $('#vault-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.inspect-receipt-btn');
    if (btn) openArtifactReceipt(btn.dataset.artifactId);
  });
}

/* ==========================================================================
   7. Ask SatyaArchive (Gemini 2.5 Flash + Zero-Silent-Hallucinations Gate)
   ========================================================================== */
async function runArchiveQuestion(question) {
  const output = $('#ask-result');
  const submit = $('#ask-submit');
  if (!output) return;

  submit.disabled = true;
  output.innerHTML = `<p class="mono muted-note">Retrieving 2026 evidence records &amp; verifying citations…</p>`;

  try {
    const headers = { 'Content-Type': 'application/json' };
    const sessionKey = $('#session-gemini-key')?.value?.trim();
    if (sessionKey) headers['x-gemini-api-key'] = sessionKey;

    const res = await fetch('/api/ask', {
      method: 'POST',
      headers,
      body: JSON.stringify({ question }),
    });
    const data = await res.json();

    const modeLabel =
      data.mode === 'gemini-2.5-flash'
        ? 'Google AI · gemini-2.5-flash'
        : data.mode === 'gemini-gated-abstain'
          ? 'Zero-Silent-Errors Pre-Gate'
          : 'Deterministic Grounded Engine';

    const citesHtml =
      data.citations?.length > 0
        ? `<ul class="citation-list" role="list">
            ${data.citations
              .map(
                (c) => `
              <li>
                <a class="citation-pill" href="${escapeHtml(c.url)}" target="_blank" rel="noopener">
                  <span class="mono">${escapeHtml(c.id)}</span>
                  <span>${escapeHtml(c.title)} ↗</span>
                </a>
              </li>`
              )
              .join('')}
          </ul>`
        : '';

    output.innerHTML = `
      <div class="verdict-row">
        <span class="verdict-badge verdict-${escapeHtml(data.verdict)}">${escapeHtml(data.verdict)}</span>
        <span class="mono muted-note">Evidence: ${escapeHtml(data.visualEvidenceStatus)}</span>
        <span class="mono muted-note">· ${escapeHtml(modeLabel)}</span>
      </div>
      <p class="ask-answer">${escapeHtml(data.answer)}</p>
      ${citesHtml}
      <p class="gate-note mono">${escapeHtml(data.gateNote)}</p>
    `;

    announce(`Verification verdict: ${data.verdict}.`);
  } catch (err) {
    output.innerHTML = `<p class="verdict-badge verdict-ABSTAIN_UNANSWERABLE">ERROR</p><p class="muted-note">Unable to reach archive verifier: ${escapeHtml(err.message)}</p>`;
  } finally {
    submit.disabled = false;
  }
}

function initAskPanel() {
  const form = $('#ask-form');
  const input = $('#ask-input');

  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (q) runArchiveQuestion(q);
  });

  $$('.chip-btn').forEach((chip) => {
    chip.addEventListener('click', () => {
      input.value = chip.dataset.prompt || '';
      runArchiveQuestion(input.value);
    });
  });
}

/* ==========================================================================
   8. Proof-of-2026 SHA-256 Parity & Solana Devnet Sealer / Verifier
   ========================================================================== */
async function renderProofAndSolana() {
  const serverSha = state.proof.sha256;
  $('#server-sha').textContent = serverSha;
  $('#memo-payload-box').textContent = state.proof.memoPayload;

  const browserSha = await computeBrowserSha256(state.immutableManifest);
  $('#browser-sha').textContent = browserSha;

  const match = browserSha === serverSha;
  $('#hash-parity-badge').innerHTML = match
    ? `<span class="verdict-badge verdict-AUTO_ACCEPT">AUTO_ACCEPT · BIT-FOR-BIT MATCH (${state.proof.canonicalByteLength} B)</span>`
    : `<span class="verdict-badge verdict-ABSTAIN_UNANSWERABLE">MISMATCH DETECTED</span>`;

  await refreshSolanaStatus();
}

async function refreshSolanaStatus() {
  const tel = $('#solana-telemetry');
  const sealOut = $('#solana-seal-output');
  if (!tel) return;
  tel.textContent = 'Querying Solana Devnet RPC…';

  try {
    const res = await fetch('/api/solana/status');
    const data = await res.json();

    if (data.reachable) {
      tel.innerHTML = `Cluster: <strong>devnet</strong> · Confirmed Slot: <strong>${data.slot.toLocaleString()}</strong> · Epoch: <strong>${data.epoch}</strong> · Memo Program: <code>${escapeHtml(data.memoProgramId.slice(0, 12))}…</code>`;
    } else {
      tel.textContent = `Solana Devnet RPC unreachable right now (${data.error || 'network timeout'}). Local SHA-256 verification remains active.`;
    }

    if (data.anchor?.signature) {
      const sig = data.anchor.signature;
      $('#solana-sig-input').value = sig;
      sealOut.innerHTML = `
        <div class="solana-notice">
          <span class="verdict-badge verdict-AUTO_ACCEPT">ANCHORED ON SOLANA DEVNET</span>
          <p class="mono" style="margin:0.5rem 0 0.35rem;word-break:break-all;font-size:0.76rem;">Tx: ${escapeHtml(sig)}</p>
          <p class="muted-note" style="margin:0;">
            Slot ${data.anchor.slot ?? 'confirmed'} ·
            <a href="${escapeHtml(data.anchor.explorerUrl || `https://explorer.solana.com/tx/${sig}?cluster=devnet`)}" target="_blank" rel="noopener">Inspect on Solana Explorer ↗</a>
          </p>
        </div>
      `;
    }
  } catch (err) {
    tel.textContent = `Unable to fetch Solana status: ${err.message}`;
  }
}

function initSolanaControls() {
  const sealBtn = $('#solana-seal-btn');
  const refreshBtn = $('#solana-refresh-btn');
  const verifyForm = $('#solana-verify-form');

  refreshBtn?.addEventListener('click', () => refreshSolanaStatus());

  sealBtn?.addEventListener('click', async () => {
    const out = $('#solana-seal-output');
    sealBtn.disabled = true;
    out.innerHTML = `<p class="mono muted-note">Requesting Devnet airdrop &amp; submitting SPL Memo transaction…</p>`;
    try {
      const res = await fetch('/api/solana/seal', { method: 'POST' });
      const data = await res.json();
      if (data.ok && data.signature) {
        $('#solana-sig-input').value = data.signature;
        out.innerHTML = `
          <div class="solana-notice">
            <span class="verdict-badge verdict-AUTO_ACCEPT">SEALED ON SOLANA DEVNET</span>
            <p class="mono" style="margin:0.5rem 0 0.35rem;word-break:break-all;font-size:0.76rem;">Signature: ${escapeHtml(data.signature)}</p>
            <p class="muted-note" style="margin:0;">
              Slot ${data.slot ?? 'confirmed'} · Signer <code>${escapeHtml(data.signer.slice(0, 12))}…</code> ·
              <a href="${escapeHtml(data.explorerUrl)}" target="_blank" rel="noopener">View on Solana Explorer ↗</a>
            </p>
          </div>
        `;
        announce('2026 Archive SHA-256 successfully anchored on Solana Devnet.');
      } else {
        out.innerHTML = `
          <div class="solana-notice">
            <span class="verdict-badge verdict-ESCALATE_REVIEW">${escapeHtml(String(data.status || 'DEVNET_NOTE').toUpperCase())}</span>
            <p style="margin:0.5rem 0 0.25rem;">${escapeHtml(data.error || 'Could not submit Devnet transaction.')}</p>
            <p class="mono muted-note" style="margin:0;word-break:break-all;">Memo ready: ${escapeHtml(data.memoPayload || state.proof.memoPayload)}</p>
          </div>
        `;
      }
    } catch (err) {
      out.innerHTML = `<p class="muted-note">Sealing request failed: ${escapeHtml(err.message)}</p>`;
    } finally {
      sealBtn.disabled = false;
    }
  });

  verifyForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const sig = $('#solana-sig-input').value.trim();
    const out = $('#solana-verify-output');
    if (!sig) return;

    out.innerHTML = `<p class="mono muted-note">Fetching transaction from Solana Devnet RPC…</p>`;
    try {
      const res = await fetch(`/api/solana/verify/${encodeURIComponent(sig)}`);
      const data = await res.json();
      out.innerHTML = `
        <div class="solana-notice">
          <span class="verdict-badge verdict-${escapeHtml(data.verdict)}">${escapeHtml(data.verdict)}</span>
          <p style="margin:0.5rem 0 0.3rem;">${escapeHtml(data.message || data.error || '')}</p>
          ${data.onChainMemo ? `<p class="mono muted-note" style="margin:0 0 0.3rem;word-break:break-all;">On-chain Memo: ${escapeHtml(data.onChainMemo)}</p>` : ''}
          ${data.explorerUrl ? `<a href="${escapeHtml(data.explorerUrl)}" target="_blank" rel="noopener">Open in Solana Explorer ↗</a>` : ''}
        </div>
      `;
    } catch (err) {
      out.innerHTML = `<p class="muted-note">Verification failed: ${escapeHtml(err.message)}</p>`;
    }
  });
}

/* ==========================================================================
   9. GitHub Live Snapshot Check & 2027 Time Capsule
   ========================================================================== */
function initGithubRefresh() {
  const btn = $('#github-refresh-btn');
  const status = $('#github-sync-status');
  btn?.addEventListener('click', async () => {
    btn.disabled = true;
    status.textContent = 'Checking live GitHub public API for @codebyraunak…';
    try {
      const res = await fetch('/api/github/refresh', { method: 'POST' });
      const data = await res.json();
      if (data.live) {
        status.textContent = `Live GitHub verified (${new Date(data.checkedAt).toLocaleTimeString()}): @${data.login} · ${data.publicRepos} public repos · ${data.followers} followers (2026 baseline snapshot: ${data.snapshotPublicRepos} public repos).`;
      } else {
        status.textContent = data.reason;
      }
    } catch (err) {
      status.textContent = `Live check skipped (${err.message}); displaying verified 2026-12-31 snapshot.`;
    } finally {
      btn.disabled = false;
    }
  });
}

function renderCapsule() {
  const { timeCapsuleLetter, goals2027Preview } = state.archive;

  $('#capsule-letter-content').innerHTML = `
    <p><strong>${escapeHtml(timeCapsuleLetter.salutation)}</strong></p>
    ${timeCapsuleLetter.body.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
    <p><em>${escapeHtml(timeCapsuleLetter.signoff)}</em></p>
  `;

  $('#goals-2027-grid').innerHTML = goals2027Preview
    .map(
      (g, i) => `
      <article class="goal-card">
        <span class="mono muted-note">2027 COMMITMENT 0${i + 1}</span>
        <h3>${escapeHtml(g.title)}</h3>
        <p class="goal-evidence"><strong>2026 Receipt:</strong> ${escapeHtml(g.evidence)}</p>
        <p class="goal-target"><strong>2027 Target:</strong> ${escapeHtml(g.target)}</p>
      </article>
    `
    )
    .join('');

  const btn = $('#break-seal-btn');
  const box = $('#capsule-letter-body');
  btn?.addEventListener('click', () => {
    const open = box.hasAttribute('hidden');
    if (open) {
      box.removeAttribute('hidden');
      btn.setAttribute('aria-expanded', 'true');
      btn.textContent = 'Reseal Letter';
    } else {
      box.setAttribute('hidden', '');
      btn.setAttribute('aria-expanded', 'false');
      btn.textContent = 'Break Seal Early';
    }
  });

  const targetMs = Date.parse(timeCapsuleLetter.unlockDate);
  const clock = $('#capsule-countdown');
  const tick = () => {
    const diff = Math.max(0, targetMs - Date.now());
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    if (clock) {
      clock.textContent = `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
    }
  };
  tick();
  setInterval(tick, 1000);
}

/* ==========================================================================
   Bootstrap
   ========================================================================== */
async function init() {
  initThemeToggle();
  initScrollFallback();
  initReceiptDialog();
  initVaultControls();
  initAskPanel();
  initSolanaControls();
  initGithubRefresh();

  const res = await fetch('/api/archive');
  const payload = await res.json();
  state.archive = payload.archive;
  state.proof = payload.proof;
  state.immutableManifest = payload.immutableManifest;

  renderEras();
  renderActivity();
  renderVault();
  renderCapsule();
  await renderProofAndSolana();
}

init().catch((err) => {
  console.error('Failed to initialize 2026 Archive:', err);
});
