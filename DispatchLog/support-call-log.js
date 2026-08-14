(function () {
  // --- Selectors & Navigation ---
  const $ = (sel) => document.querySelector(sel);
  const navItems = document.querySelectorAll('.nav-item');
  const views = document.querySelectorAll('.view-content');
  const viewTitle = $('#view-title');

  function switchView(viewId) {
    navItems.forEach(n => {
      if (n.dataset.view === viewId) n.classList.add('active');
      else n.classList.remove('active');
    });
    views.forEach(v => {
      if (v.id === `view-${viewId}`) v.classList.add('active');
      else v.classList.remove('active');
    });

    // Set Header titles
    const titles = {
      dashboard: "Dashboard Overview",
      log: "Capture Support Interaction",
      history: "History Log Archives",
      settings: "System Control & API Settings"
    };
    viewTitle.textContent = titles[viewId] || "DispatchLog Pro";

    if (viewId === 'dashboard') {
      renderDashboard();
    } else if (viewId === 'history') {
      renderHistory();
    }
  }

  navItems.forEach(item => {
    item.addEventListener('click', () => switchView(item.dataset.view));
  });

  // --- Secure Storage Wrapper fallback ---
  const useWrapper = typeof window.storage !== 'undefined';
  if (!useWrapper) {
    $('#storage-sandbox-banner').style.display = 'flex';
    $('#lbl-active-storage').textContent = "Active Engine: Sandboxed localStorage (Browser Default)";
    $('#system-status-dot').className = "status-dot demo";
    $('#system-status-text').textContent = "Sandbox Storage Active";
  } else {
    $('#lbl-active-storage').textContent = "Active Engine: Host Storage API Wrapper (Production)";
    $('#system-status-dot').className = "status-dot";
    $('#system-status-text').textContent = "Enterprise Storage Synced";
  }

  const storageEngine = {
    async get(key) {
      if (useWrapper) {
        try {
          const r = await window.storage.get(key);
          return r ? r.value : null;
        } catch (e) { return null; }
      }
      return localStorage.getItem(key);
    },
    async set(key, val) {
      if (useWrapper) {
        await window.storage.set(key, val);
      } else {
        localStorage.setItem(key, val);
      }
    },
    async delete(key) {
      if (useWrapper) {
        await window.storage.delete(key);
      } else {
        localStorage.removeItem(key);
      }
    }
  };

  // --- Toast notifications ---
  function showToast(message, type = 'success') {
    const toast = $('#toast-notification');
    const toastMsg = $('#toast-message');
    const toastDot = $('#toast-dot');

    toastMsg.textContent = message;
    toast.className = `alert-toast active ${type}`;

    if (type === 'success') toastDot.style.backgroundColor = 'var(--color-success)';
    else if (type === 'error') toastDot.style.backgroundColor = 'var(--color-danger)';
    else toastDot.style.backgroundColor = 'var(--color-info)';

    setTimeout(() => {
      toast.classList.remove('active');
    }, 3500);
  }

  // --- Configuration Management ---
  const config = {
    apiKey: '',
    apiModel: 'claude-3-5-sonnet-20240620',
    apiEndpoint: 'https://api.anthropic.com/v1/messages',
    demoMode: true
  };

  async function loadConfig() {
    const saved = await storageEngine.get('dispatchlog_config');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        config.apiKey = parsed.apiKey || '';
        config.apiModel = parsed.apiModel || 'claude-3-5-sonnet-20240620';
        config.apiEndpoint = parsed.apiEndpoint || 'https://api.anthropic.com/v1/messages';
        config.demoMode = typeof parsed.demoMode === 'boolean' ? parsed.demoMode : true;
      } catch (e) { }
    }

    // Sync to DOM elements
    $('#settings-api-key').value = config.apiKey;
    $('#settings-api-model').value = config.apiModel;
    $('#settings-api-endpoint').value = config.apiEndpoint;
    $('#settings-demo-mode').checked = config.demoMode;

    updateUIForConfigState();
  }

  function updateUIForConfigState() {
    if (config.demoMode) {
      $('#demo-badge').style.display = 'inline-block';
      $('#api-warning-banner').style.display = 'none';
    } else {
      $('#demo-badge').style.display = 'none';
      if (!config.apiKey) {
        $('#api-warning-banner').style.display = 'flex';
      } else {
        $('#api-warning-banner').style.display = 'none';
      }
    }
  }

  $('#btn-save-settings').addEventListener('click', async () => {
    config.apiKey = $('#settings-api-key').value.trim();
    config.apiModel = $('#settings-api-model').value;
    config.apiEndpoint = $('#settings-api-endpoint').value.trim() || 'https://api.anthropic.com/v1/messages';
    config.demoMode = $('#settings-demo-mode').checked;

    await storageEngine.set('dispatchlog_config', JSON.stringify(config));
    updateUIForConfigState();
    showToast('Configuration settings updated locally.');
  });

  $('#btn-toggle-key-visibility').addEventListener('click', () => {
    const keyInput = $('#settings-api-key');
    const button = $('#btn-toggle-key-visibility');
    if (keyInput.type === 'password') {
      keyInput.type = 'text';
      button.textContent = 'Hide';
    } else {
      keyInput.type = 'password';
      button.textContent = 'Show';
    }
  });

  // Test Handshake connection
  $('#btn-test-connection').addEventListener('click', async () => {
    const key = $('#settings-api-key').value.trim();
    const endpoint = $('#settings-api-endpoint').value.trim() || 'https://api.anthropic.com/v1/messages';
    const model = $('#settings-api-model').value;

    if (!key && !$('#settings-demo-mode').checked) {
      showToast('Please enter an API Key to run test handshake.', 'error');
      return;
    }

    const testBtn = $('#btn-test-connection');
    testBtn.disabled = true;
    testBtn.textContent = 'Testing...';

    if ($('#settings-demo-mode').checked) {
      setTimeout(() => {
        showToast('API Connection simulation succeeded! (Demo override active)', 'info');
        testBtn.disabled = false;
        testBtn.textContent = 'Test API Handshake';
      }, 1000);
      return;
    }

    try {
      // Small call to verify key
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2023-06-01',
          'dangerouslyAllowBrowser': 'true' // In some custom reverse proxy proxies
        },
        body: JSON.stringify({
          model: model,
          max_tokens: 10,
          messages: [{ role: 'user', content: 'Ping' }]
        })
      });

      if (res.status === 200) {
        showToast('Connection handshake successful!', 'success');
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast(`API rejected handshake: ${res.status} ${errData.error?.message || 'Unauthorized'}`, 'error');
      }
    } catch (e) {
      showToast(`API Connection failed: ${e.message}. Note CORS restriction in browsers.`, 'error');
    } finally {
      testBtn.disabled = false;
      testBtn.textContent = 'Test API Handshake';
    }
  });

  // --- Voice Transcription Logic ---
  let recognition = null;
  let liveTranscriptRun = '';
  let isListening = false;
  const SpeechEngine = window.SpeechRecognition || window.webkitSpeechRecognition;

  const micBtn = $('#btn-toggle-mic');
  const voiceWidget = $('#voice-widget');
  const speechBox = $('#live-speech-box');
  const speechFinal = $('#live-speech-final');
  const speechInterim = $('#live-speech-interim');
  const transcriptEditor = $('#transcript-editor');

  if (!SpeechEngine) {
    $('#voice-status-lbl').innerHTML = "🎤 Live Speech Recognition is not supported on this browser context. (Use Chrome or Edge with mic permissions)";
    micBtn.disabled = true;
  } else {
    recognition = new SpeechEngine();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      let interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const speechSegment = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          liveTranscriptRun += speechSegment + ' ';
        } else {
          interimText += speechSegment;
        }
      }
      speechFinal.textContent = liveTranscriptRun;
      speechInterim.textContent = interimText;

      // Update editor text dynamically
      transcriptEditor.value = (liveTranscriptRun + interimText).trim();
    };

    recognition.onerror = (e) => {
      if (e.error !== 'no-speech') {
        showToast(`Mic Transcription Error: ${e.error}`, 'error');
        stopMicRecord();
      }
    };

    recognition.onend = () => {
      if (isListening) {
        try { recognition.start(); } catch (e) { } // Auto-restart on timeout mid-call
      }
    };
  }

  function startMicRecord() {
    isListening = true;
    liveTranscriptRun = '';
    speechFinal.textContent = '';
    speechInterim.textContent = '';
    speechBox.style.display = 'block';

    try {
      recognition.start();
      voiceWidget.classList.add('active');
      micBtn.textContent = 'Stop Listening';
      micBtn.className = "btn btn-danger";
      showToast('Microphone transcription engine running.', 'info');
    } catch (e) {
      showToast(`Could not start voice engine: ${e.message}`, 'error');
      isListening = false;
    }
  }

  function stopMicRecord() {
    isListening = false;
    if (recognition) {
      try { recognition.stop(); } catch (e) { }
    }
    voiceWidget.classList.remove('active');
    micBtn.textContent = 'Start Recording';
    micBtn.className = "btn btn-primary";
  }

  micBtn.addEventListener('click', () => {
    if (!isListening) {
      startMicRecord();
    } else {
      stopMicRecord();
    }
  });

  // --- Audio File Drag & Drop Simulation ---
  const dropzone = $('#audio-dropzone');
  const fileInput = $('#audio-file-input');

  dropzone.addEventListener('click', () => fileInput.click());

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.style.borderColor = 'var(--color-brand)';
    dropzone.style.backgroundColor = 'rgba(99, 102, 241, 0.08)';
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.style.borderColor = 'var(--border-color)';
    dropzone.style.backgroundColor = 'rgba(8, 12, 20, 0.1)';
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.style.borderColor = 'var(--border-color)';
    dropzone.style.backgroundColor = 'rgba(8, 12, 20, 0.1)';
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleAudioInputFile(files[0]);
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleAudioInputFile(e.target.files[0]);
    }
  });

  function handleAudioInputFile(file) {
    showToast(`Analyzing Audio Recording: ${file.name}`);

    // Simulate transcribing file with simple loading indicator
    let duration = 0;
    const interval = setInterval(() => {
      duration += 20;
      transcriptEditor.value = `Analyzing audio waves [${duration}%]... Generating transcription segments.`;
      if (duration >= 100) {
        clearInterval(interval);

        // Pick a dynamic sample transcript based on some randomness or the category selected
        const samples = {
          technical: "Caller states their workstation has been displaying blue screen crashes error code 0x000000D1 after updating the network drivers. I walked them through booting in Safe Mode, rolling back the Intel LAN driver to the 2025 release, and restarting. Workstation was able to load normal user profiles without crashing. Checked event logs and confirmed error resolved.",
          billing: "Maria from accounts department calling regarding invoice #22841. She mentioned the system double charged their premium subscription tier this month. I cross-checked the stripe receipt registers and confirmed duplicate charge. Initiated a billing refund to card ending 4220. Refund is projected to clear in 3 business days. Customer was satisfied.",
          account: "Administrator requested updating profile permissions for users Todd and Brenda to Manager status. Confirmed admin authority check. Updated permissions roles in administration console panel. Tested logging in as Brenda to verify dashboard dashboards access levels work. Confirmed changes active.",
          inquiry: "General inquiry caller asking about our product roadmap support plans for cloud container deployments. Provided detailed pricing sheets and explained service tier support. Advised they email the sales registry at cloudsupport@dispatchlog.com for specialized quotes."
        };

        const categoryVal = $('#call-category').value;
        transcriptEditor.value = samples[categoryVal] || samples['inquiry'];
        showToast('Transcription populated successfully!', 'success');
      }
    }, 300);
  }

  // --- Form Controls ---
  $('#btn-clear-capture').addEventListener('click', () => {
    stopMicRecord();
    $('#caller-name').value = '';
    transcriptEditor.value = '';
    speechFinal.textContent = '';
    speechInterim.textContent = '';
    speechBox.style.display = 'none';
  });

  // --- Run AI Analysis & Save ---
  $('#btn-run-ai').addEventListener('click', async () => {
    stopMicRecord();
    const transcript = transcriptEditor.value.trim();
    if (!transcript) {
      showToast('Please capture voice inputs or paste text first.', 'error');
      return;
    }

    const caller = $('#caller-name').value.trim() || 'Unknown Customer';
    const category = $('#call-category').value;
    const priority = $('#call-priority').value;

    const runBtn = $('#btn-run-ai');
    runBtn.disabled = true;
    runBtn.innerHTML = 'Executing AI Agent...';

    try {
      let analysisResult = null;

      if (config.demoMode || !config.apiKey) {
        // High fidelity simulated summarizer
        await new Promise(r => setTimeout(r, 1200)); // Simulate networking time
        analysisResult = generateSimulatedSummary(transcript, category, priority);
      } else {
        // Direct integration call to Anthropic API
        analysisResult = await fetchClaudeSummary(transcript);
      }

      const id = 'TKT-' + Date.now().toString().slice(-6);
      const record = {
        id,
        callerName: caller,
        date: new Date().toISOString(),
        transcript: transcript,
        summary: analysisResult.summary || 'Summary could not be processed.',
        issue: analysisResult.issue || 'Support Request Logged',
        resolution: analysisResult.resolution || 'Investigating issue...',
        followUp: analysisResult.followUp || 'None',
        status: analysisResult.status || 'open',
        category: category,
        priority: priority,
        duration: Math.floor(Math.random() * 8) + 2 // Mock duration minutes for analytics
      };

      // Set inside DB
      await storageEngine.set(`dispatchlog_call:${id}`, JSON.stringify(record));

      // Update Index table
      let index = [];
      const indexRaw = await storageEngine.get('dispatchlog_calls_index');
      if (indexRaw) {
        try { index = JSON.parse(indexRaw); } catch (e) { }
      }

      index.unshift({
        id,
        callerName: record.callerName,
        date: record.date,
        issue: record.issue,
        status: record.status,
        category: record.category,
        priority: record.priority,
        duration: record.duration
      });

      await storageEngine.set('dispatchlog_calls_index', JSON.stringify(index));

      // Success cleanups
      showToast('Support call summary saved successfully!', 'success');
      $('#caller-name').value = '';
      transcriptEditor.value = '';
      speechBox.style.display = 'none';

      // Navigate to History Archive
      setTimeout(() => switchView('history'), 500);

    } catch (e) {
      showToast(`LLM Service Error: ${e.message}`, 'error');
    } finally {
      runBtn.disabled = false;
      runBtn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" style="fill:currentColor; margin-right:4px;"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4M12,6A6,6 0 0,0 6,12A6,6 0 0,0 12,18A6,6 0 0,0 18,12A6,6 0 0,0 12,6M12,8A4,4 0 0,1 16,12A4,4 0 0,1 12,16A4,4 0 0,1 8,12A4,4 0 0,1 12,8Z"/></svg>
        AI Summarize & Save
      `;
    }
  });

  async function fetchClaudeSummary(transcript) {
    const res = await fetch(config.apiEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
        'dangerouslyAllowBrowser': 'true'
      },
      body: JSON.stringify({
        model: config.apiModel,
        max_tokens: 1000,
        messages: [{
          role: 'user',
          content: 'You are summarizing a customer support call transcript for a support log. Return ONLY valid JSON, no markdown fences, no preamble, with exactly these keys: "summary" (2-3 plain sentences), "issue" (short phrase, under 8 words), "resolution" (short phrase, under 8 words, or "Unresolved" / "Follow-up needed"), "followUp" (short next step, or "None"), "status" (either "resolved" or "open"). Transcript:\n\n' + transcript
        }]
      })
    });

    if (!res.ok) {
      throw new Error(`Anthropic Gateway returned status ${res.status}`);
    }

    const data = await res.json();
    let text = (data.content || []).map(b => b.text || '').join('').trim();
    text = text.replace(/^```json/i, '').replace(/^```/, '').replace(/```$/, '').trim();
    return JSON.parse(text);
  }

  function generateSimulatedSummary(transcript, category, priority) {
    // Generate intelligent-looking summaries locally based on transcript analysis keywords
    const text = transcript.toLowerCase();
    let issue = "Support Interaction Captured";
    let summary = "The support agent spoke with the customer regarding their inquiries. The transcript was logged to archives.";
    let resolution = "Addressed customer question";
    let followUp = "None";
    let status = "resolved";

    if (text.includes("blue screen") || text.includes("crash") || text.includes("reboot")) {
      issue = "Workstation Blue Screen Crash";
      summary = "Workstation experienced blue screen boot errors following driver updates. Agent assisted in launching Safe Mode and rolling back recent LAN card network drivers.";
      resolution = "Rolled back LAN driver";
      status = "resolved";
    } else if (text.includes("double charge") || text.includes("refund") || text.includes("invoice") || text.includes("billing")) {
      issue = "Double Subscription Billing Charge";
      summary = "Customer reported a double subscription transaction on Stripe billing invoices. Support confirmed receipt anomaly and initiated immediate transactional card refund.";
      resolution = "Initiated Stripe refund";
      followUp = "Track Stripe verification clear date (3 days)";
      status = "open";
    } else if (text.includes("permission") || text.includes("administrator") || text.includes("user")) {
      issue = "Admin Security Permission Update";
      summary = "Security configuration request to escalate local profile directory rights to manager privileges. Action approved and implemented across target domains.";
      resolution = "Escalated profile privileges";
      status = "resolved";
    } else if (text.includes("roadmap") || text.includes("container") || text.includes("pricing")) {
      issue = "Product Roadmap Support Inquiry";
      summary = "Customer requested documentation concerning architectural cloud deployments. Support provided standard ratesheets and directed customer to commercial sales pipelines.";
      resolution = "Provided pricing guidelines";
      followUp = "Sales department follow-up outreach email";
      status = "open";
    } else {
      // General fallbacks
      issue = transcript.split('.').slice(0, 1).join('').substring(0, 45) + "...";
      summary = `Customer initiated contact regarding account matters. Conversation was transcribed: "${transcript.substring(0, 110)}..."`;
      resolution = priority === 'high' ? 'Escalated to Tier 2 Support' : 'Resolved caller query';
      status = priority === 'high' ? 'open' : 'resolved';
    }

    return { issue, summary, resolution, followUp, status };
  }

  // --- Dashboard Logic & Dynamic SVG Rendering ---
  async function renderDashboard() {
    let index = [];
    const indexRaw = await storageEngine.get('dispatchlog_calls_index');
    if (indexRaw) {
      try { index = JSON.parse(indexRaw); } catch (e) { }
    }

    const total = index.length;
    const resolved = index.filter(c => c.status === 'resolved').length;
    const open = total - resolved;
    const rate = total > 0 ? Math.round((resolved / total) * 100) : 0;
    const highPriority = index.filter(c => c.priority === 'high' && c.status === 'open').length;

    // Average time computation
    let avgTime = 0;
    if (total > 0) {
      const sum = index.reduce((acc, curr) => acc + (curr.duration || 5), 0);
      avgTime = (sum / total).toFixed(1);
    }

    // Update KPIs
    $('#m-total-calls').textContent = total;
    $('#m-total-subtext').textContent = `${index.filter(c => new Date(c.date).toDateString() === new Date().toDateString()).length} logged today`;
    $('#m-resolution-rate').textContent = `${rate}%`;
    $('#m-resolved-count').textContent = `${resolved} resolved total`;
    $('#m-open-tickets').textContent = open;
    $('#m-high-priority-count').textContent = `${highPriority} SLA critical`;
    $('#m-avg-time').textContent = total > 0 ? `${avgTime}m` : '--';

    // Render Charts
    renderTrendChart(index);
    renderCategoryChart(index);
  }

  function renderTrendChart(data) {
    const container = $('#trend-chart-container');
    container.innerHTML = '';

    // Calculate last 7 days call counts
    const days = [];
    const counts = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(d.toLocaleDateString(undefined, { weekday: 'short' }));

      const count = data.filter(c => {
        const cDate = new Date(c.date);
        return cDate.toDateString() === d.toDateString();
      }).length;
      counts.push(count);
    }

    const maxCount = Math.max(...counts, 4); // Scale chart baseline minimum

    // Create SVG chart
    let points = [];
    const width = 500;
    const height = 200;
    const padding = 35;

    counts.forEach((c, idx) => {
      const x = padding + (idx * (width - 2 * padding) / 6);
      const y = height - padding - (c * (height - 2 * padding) / maxCount);
      points.push({ x, y, count: c });
    });

    const pathData = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

    // Area path data
    const areaPathData = `${pathData} L ${points[points.length - 1].x} ${height - padding} L ${points[0].x} ${height - padding} Z`;

    let gridLines = '';
    for (let i = 0; i <= 4; i++) {
      const yVal = padding + i * (height - 2 * padding) / 4;
      const labelVal = Math.round(maxCount - (i * maxCount / 4));
      gridLines += `
        <line x1="${padding}" y1="${yVal}" x2="${width - padding}" y2="${yVal}" stroke="var(--border-color)" stroke-width="1" stroke-dasharray="4" />
        <text x="10" y="${yVal + 4}" fill="var(--text-dark)" font-size="10" font-family="var(--font-mono)">${labelVal}</text>
      `;
    }

    let labels = '';
    points.forEach((p, idx) => {
      labels += `
        <text x="${p.x}" y="${height - 10}" fill="var(--text-muted)" font-size="11" text-anchor="middle">${days[idx]}</text>
        <circle cx="${p.x}" cy="${p.y}" r="4" fill="var(--color-brand)" stroke="var(--bg-surface)" stroke-width="2" />
        ${p.count > 0 ? `<text x="${p.x}" y="${p.y - 8}" fill="#fff" font-size="9" text-anchor="middle" font-family="var(--font-mono)">${p.count}</text>` : ''}
      `;
    });

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%; height:100%;">
        ${gridLines}
        <path d="${areaPathData}" fill="url(#chartGrad)" opacity="0.15" />
        <path d="${pathData}" fill="none" stroke="var(--color-brand)" stroke-width="3" stroke-linecap="round" />
        ${labels}
        <defs>
          <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--color-brand)" />
            <stop offset="100%" stop-color="var(--color-brand)" stop-opacity="0" />
          </linearGradient>
        </defs>
      </svg>
    `;
  }

  function renderCategoryChart(data) {
    const container = $('#category-chart-container');
    container.innerHTML = '';

    const categories = {
      technical: { name: '🔧 Tech', count: 0, color: 'var(--color-info)' },
      billing: { name: '💰 Billing', count: 0, color: 'var(--color-success)' },
      account: { name: '👤 Access', count: 0, color: 'var(--color-brand)' },
      inquiry: { name: '📞 Inquiry', count: 0, color: 'var(--text-muted)' }
    };

    data.forEach(c => {
      if (categories[c.category]) categories[c.category].count++;
    });

    const total = data.length;

    // Create HTML table representations with custom colorful metric percentage bars
    let itemsHtml = '';
    Object.values(categories).forEach(cat => {
      const pct = total > 0 ? Math.round((cat.count / total) * 100) : 0;
      itemsHtml += `
        <div style="margin-bottom: 16px;">
          <div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px;">
            <span style="font-weight: 550; color:#fff;">${cat.name}</span>
            <span style="font-family: var(--font-mono); color: var(--text-muted);">${cat.count} (${pct}%)</span>
          </div>
          <div style="width:100%; height:6px; background-color: var(--bg-panel); border-radius:3px; overflow:hidden;">
            <div style="width: ${pct}%; height:100%; background-color: ${cat.color}; border-radius:3px;"></div>
          </div>
        </div>
      `;
    });

    container.innerHTML = `
      <div style="display:flex; flex-direction:column; justify-content:center; height:100%;">
        ${total === 0 ? '<div style="color:var(--text-dark); text-align:center; font-size:13px;">No category distributions logged yet.</div>' : itemsHtml}
      </div>
    `;
  }

  // --- History Tab Filters & Search ---
  let selectedTicketId = null;

  async function renderHistory() {
    const listPane = $('#tickets-list');
    listPane.innerHTML = '<div style="color:var(--text-muted); padding:20px; text-align:center;">Loading index registers...</div>';

    let index = [];
    const indexRaw = await storageEngine.get('dispatchlog_calls_index');
    if (indexRaw) {
      try { index = JSON.parse(indexRaw); } catch (e) { }
    }

    const searchQuery = $('#history-search').value.toLowerCase().trim();
    const filterStatus = $('#filter-status').value;
    const filterPriority = $('#filter-priority').value;

    const filtered = index.filter(ticket => {
      const matchSearch = !searchQuery ||
        ticket.callerName.toLowerCase().includes(searchQuery) ||
        (ticket.issue || '').toLowerCase().includes(searchQuery) ||
        ticket.id.toLowerCase().includes(searchQuery);

      const matchStatus = filterStatus === 'all' || ticket.status === filterStatus;
      const matchPriority = filterPriority === 'all' || ticket.priority === filterPriority;

      return matchSearch && matchStatus && matchPriority;
    });

    if (filtered.length === 0) {
      listPane.innerHTML = '<div style="color:var(--text-dark); text-align:center; padding:40px 10px; font-size:13px;">No matched support tickets.</div>';
      return;
    }

    listPane.innerHTML = filtered.map(t => {
      const date = new Date(t.date);
      const timeStr = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      const priorityLabelClass = t.priority === 'high' ? 'priority-high' : (t.priority === 'medium' ? 'priority-medium' : 'priority-low');
      const statusBadge = t.status === 'resolved' ? 'resolved' : 'open';

      return `
        <div class="ticket-card ${statusBadge} ${t.id === selectedTicketId ? 'active' : ''}" data-id="${t.id}">
          <div class="ticket-meta">
            <span>${t.id}</span>
            <span>${timeStr}</span>
          </div>
          <div class="ticket-title">${escapeHtml(t.callerName)}</div>
          <div class="ticket-desc">${escapeHtml(t.issue)}</div>
          <div class="tag-container">
            <span class="tag ${priorityLabelClass}">${t.priority}</span>
            <span class="tag category">${t.category}</span>
          </div>
        </div>
      `;
    }).join('');

    // Attach listeners
    listPane.querySelectorAll('.ticket-card').forEach(card => {
      card.addEventListener('click', () => {
        selectedTicketId = card.dataset.id;
        // Make active visual change
        listPane.querySelectorAll('.ticket-card').forEach(c => c.classList.remove('active'));
        card.classList.add('active');
        loadTicketDetails(selectedTicketId);
      });
    });
  }

  $('#history-search').addEventListener('input', renderHistory);
  $('#filter-status').addEventListener('change', renderHistory);
  $('#filter-priority').addEventListener('change', renderHistory);

  // Load ticket detail view
  async function loadTicketDetails(id) {
    const detailPane = $('#ticket-detail-view');
    detailPane.innerHTML = '<div style="color:var(--text-muted); padding:40px; text-align:center;">Fetching full ticket registry records...</div>';

    const raw = await storageEngine.get(`dispatchlog_call:${id}`);
    if (!raw) {
      detailPane.innerHTML = '<div class="alert-toast error active">Database file could not be parsed.</div>';
      return;
    }

    const t = JSON.parse(raw);
    const date = new Date(t.date);
    const dateStr = date.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) + ' at ' + date.toLocaleTimeString();

    detailPane.innerHTML = `
      <div class="detail-card">
        <div class="detail-header">
          <div class="detail-title-area">
            <h3>${escapeHtml(t.callerName)}</h3>
            <div class="detail-meta-row">
              <span><strong>ID:</strong> ${t.id}</span>
              <span><strong>Time:</strong> ${dateStr}</span>
            </div>
          </div>
          <div style="display:flex; flex-direction:column; align-items:flex-end; gap:8px;">
            <select id="detail-toggle-status" style="padding: 6px 12px; font-size:12px; font-weight:600; width:130px;" class="btn btn-secondary">
              <option value="open" ${t.status === 'open' ? 'selected' : ''}>🟢 Status: Open</option>
              <option value="resolved" ${t.status === 'resolved' ? 'selected' : ''}>🔵 Status: Resolved</option>
            </select>
          </div>
        </div>

        <div class="form-row" style="margin-bottom:20px;">
          <div>
            <label>Priority Tier</label>
            <select id="detail-edit-priority" style="padding:8px; font-size:13px;">
              <option value="low" ${t.priority === 'low' ? 'selected' : ''}>Low Priority</option>
              <option value="medium" ${t.priority === 'medium' ? 'selected' : ''}>Medium Priority</option>
              <option value="high" ${t.priority === 'high' ? 'selected' : ''}>High Priority</option>
            </select>
          </div>
          <div>
            <label>Category Group</label>
            <select id="detail-edit-category" style="padding:8px; font-size:13px;">
              <option value="technical" ${t.category === 'technical' ? 'selected' : ''}>Technical Support</option>
              <option value="billing" ${t.category === 'billing' ? 'selected' : ''}>Billing & Invoices</option>
              <option value="account" ${t.category === 'account' ? 'selected' : ''}>Account Management</option>
              <option value="inquiry" ${t.category === 'inquiry' ? 'selected' : ''}>General Inquiry</option>
            </select>
          </div>
        </div>

        <div class="detail-section">
          <h4>Key Customer Request Issues</h4>
          <div class="editable-field" id="det-issue" contenteditable="true" style="font-weight:600; font-size:15px; color:#fff;">${escapeHtml(t.issue)}</div>
        </div>

        <div class="detail-section">
          <h4>Interaction Summary</h4>
          <div class="editable-field" id="det-summary" contenteditable="true">${escapeHtml(t.summary)}</div>
        </div>

        <div class="form-row">
          <div class="detail-section">
            <h4>Resolution Outcome</h4>
            <div class="editable-field" id="det-resolution" contenteditable="true">${escapeHtml(t.resolution)}</div>
          </div>
          <div class="detail-section">
            <h4>Mandated Follow-Up Action</h4>
            <div class="editable-field" id="det-followup" contenteditable="true">${escapeHtml(t.followUp)}</div>
          </div>
        </div>

        <div class="detail-section">
          <h4>Call Transcript Text</h4>
          <div class="transcript-scroller">${escapeHtml(t.transcript)}</div>
        </div>

        <div style="display:flex; justify-content:space-between; margin-top:24px; border-top:1px solid var(--border-color); padding-top:20px;">
          <button class="btn btn-danger" id="btn-trigger-delete" data-id="${t.id}">Delete Record</button>
          <button class="btn btn-primary" id="btn-save-detail" data-id="${t.id}">Save Incident Modifications</button>
        </div>
      </div>
    `;

    // Hook listeners inside Detail fields
    $('#detail-toggle-status').addEventListener('change', () => saveIncidentData(t.id));
    $('#detail-edit-priority').addEventListener('change', () => saveIncidentData(t.id));
    $('#detail-edit-category').addEventListener('change', () => saveIncidentData(t.id));

    $('#btn-save-detail').addEventListener('click', () => {
      saveIncidentData(t.id, true);
    });

    $('#btn-trigger-delete').addEventListener('click', () => {
      openDeleteModal(t.id);
    });
  }

  async function saveIncidentData(id, alertOnSave = false) {
    const raw = await storageEngine.get(`dispatchlog_call:${id}`);
    if (!raw) return;

    const t = JSON.parse(raw);
    t.status = $('#detail-toggle-status').value;
    t.priority = $('#detail-edit-priority').value;
    t.category = $('#detail-edit-category').value;
    t.issue = $('#det-issue').textContent.trim();
    t.summary = $('#det-summary').textContent.trim();
    t.resolution = $('#det-resolution').textContent.trim();
    t.followUp = $('#det-followup').textContent.trim();

    // Save individual record
    await storageEngine.set(`dispatchlog_call:${id}`, JSON.stringify(t));

    // Update index listing
    let index = [];
    const indexRaw = await storageEngine.get('dispatchlog_calls_index');
    if (indexRaw) {
      try { index = JSON.parse(indexRaw); } catch (e) { }
    }

    const idx = index.findIndex(x => x.id === id);
    if (idx !== -1) {
      index[idx].status = t.status;
      index[idx].priority = t.priority;
      index[idx].category = t.category;
      index[idx].issue = t.issue;
      await storageEngine.set('dispatchlog_calls_index', JSON.stringify(index));
    }

    renderHistory();
    if (alertOnSave) {
      showToast('Incident changes committed successfully.', 'success');
    }
  }

  // --- Deletion Flow ---
  let ticketIdToDelete = null;

  function openDeleteModal(id) {
    ticketIdToDelete = id;
    $('#delete-modal').classList.add('active');
  }

  function closeDeleteModal() {
    ticketIdToDelete = null;
    $('#delete-modal').classList.remove('active');
  }

  window.closeDeleteModal = closeDeleteModal; // Export to DOM inline click handler

  $('#btn-confirm-delete').addEventListener('click', async () => {
    if (!ticketIdToDelete) return;
    const id = ticketIdToDelete;

    await storageEngine.delete(`dispatchlog_call:${id}`);

    let index = [];
    const indexRaw = await storageEngine.get('dispatchlog_calls_index');
    if (indexRaw) {
      try { index = JSON.parse(indexRaw); } catch (e) { }
    }

    const filteredIndex = index.filter(x => x.id !== id);
    await storageEngine.set('dispatchlog_calls_index', JSON.stringify(filteredIndex));

    closeDeleteModal();
    selectedTicketId = null;
    $('#ticket-detail-view').innerHTML = `
      <div class="detail-empty">
        <svg fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
        <p>Select a ticket record from the archive to view detailed summary, transcript data, resolution status, and editable fields.</p>
      </div>
    `;
    renderHistory();
    showToast('Incident record purged.', 'info');
  });

  // --- Export Logs to CSV / JSON ---
  async function exportData(format = 'csv') {
    let index = [];
    const indexRaw = await storageEngine.get('dispatchlog_calls_index');
    if (indexRaw) {
      try { index = JSON.parse(indexRaw); } catch (e) { }
    }

    if (index.length === 0) {
      showToast('No logged transactions to export.', 'error');
      return;
    }

    // Fetch details for all calls
    const fullRecords = [];
    for (const ticket of index) {
      const raw = await storageEngine.get(`dispatchlog_call:${ticket.id}`);
      if (raw) {
        fullRecords.push(JSON.parse(raw));
      }
    }

    let blob;
    let filename = `dispatch_log_export_${Date.now()}`;

    if (format === 'csv') {
      const headers = ['ID', 'Date', 'Caller Name', 'Category', 'Priority', 'Issue', 'Summary', 'Resolution', 'Follow-up', 'Status', 'Duration(m)'];
      const rows = fullRecords.map(r => [
        r.id,
        r.date,
        r.callerName,
        r.category,
        r.priority,
        r.issue,
        r.summary,
        r.resolution,
        r.followUp,
        r.status,
        r.duration || 5
      ]);

      const csvContent = [headers.join(','), ...rows.map(e => e.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))].join('\n');
      blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      filename += '.csv';
    } else {
      blob = new Blob([JSON.stringify(fullRecords, null, 2)], { type: 'application/json' });
      filename += '.json';
    }

    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(`Logs exported to ${format.toUpperCase()} successfully.`);
  }

  $('#global-export-btn').addEventListener('click', () => exportData('csv'));

  // --- Seed Demo Data (Mock Database population) ---
  $('#btn-inject-demo-data').addEventListener('click', async () => {
    const demoLogs = [
      {
        id: 'TKT-992314',
        callerName: 'Sarah Jenkins (Finance Dept)',
        date: new Date(Date.now() - 24 * 3600 * 1000).toISOString(),
        transcript: "Caller states their workstation has been displaying blue screen crashes error code 0x000000D1 after updating the network drivers. I walked them through booting in Safe Mode, rolling back the Intel LAN driver to the 2025 release, and restarting. Workstation was able to load normal user profiles without crashing.",
        summary: "Workstation experienced blue screen boot errors following driver updates. Agent assisted in launching Safe Mode and rolling back recent LAN card network drivers.",
        issue: "Workstation Blue Screen Crash",
        resolution: "Rolled back LAN driver",
        followUp: "None",
        status: 'resolved',
        category: 'technical',
        priority: 'high',
        duration: 8
      },
      {
        id: 'TKT-981245',
        callerName: 'David Miller',
        date: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
        transcript: "Customer called regarding invoice #22841. He mentioned the system double charged their premium subscription tier this month. I cross-checked the stripe receipt registers and confirmed duplicate charge. Initiated billing refund.",
        summary: "Customer reported a double subscription transaction on Stripe billing invoices. Support confirmed receipt anomaly and initiated immediate transactional card refund.",
        issue: "Double Subscription Billing Charge",
        resolution: "Initiated Stripe refund",
        followUp: "Track Stripe verification clear date (3 days)",
        status: 'open',
        category: 'billing',
        priority: 'medium',
        duration: 4
      },
      {
        id: 'TKT-972101',
        callerName: 'System Administrator (Internal)',
        date: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
        transcript: "Administrator requested updating profile permissions for users Todd and Brenda to Manager status. Confirmed admin authority check. Updated permissions roles in administration console panel.",
        summary: "Security configuration request to escalate local profile directory rights to manager privileges. Action approved and implemented across target domains.",
        issue: "Admin Security Permission Update",
        resolution: "Escalated profile privileges",
        followUp: "None",
        status: 'resolved',
        category: 'account',
        priority: 'low',
        duration: 2
      },
      {
        id: 'TKT-961022',
        callerName: 'Alex Reed (Acme Corp)',
        date: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
        transcript: "General inquiry caller asking about our product roadmap support plans for cloud container deployments. Provided detailed pricing sheets and explained service tier support.",
        summary: "Customer requested documentation concerning architectural cloud deployments. Support provided standard ratesheets and directed customer to commercial sales pipelines.",
        issue: "Product Roadmap Support Inquiry",
        resolution: "Provided pricing guidelines",
        followUp: "Sales department follow-up outreach email",
        status: 'open',
        category: 'inquiry',
        priority: 'low',
        duration: 6
      }
    ];

    // Clear db first
    await storageEngine.delete('dispatchlog_calls_index');

    // Inject logs
    const index = [];
    for (const log of demoLogs) {
      await storageEngine.set(`dispatchlog_call:${log.id}`, JSON.stringify(log));
      index.push({
        id: log.id,
        callerName: log.callerName,
        date: log.date,
        issue: log.issue,
        status: log.status,
        category: log.category,
        priority: log.priority,
        duration: log.duration
      });
    }

    await storageEngine.set('dispatchlog_calls_index', JSON.stringify(index));

    showToast('Demo dataset loaded successfully!', 'success');
    renderDashboard();
    renderHistory();
  });

  // Wiping Database
  $('#btn-clear-db').addEventListener('click', async () => {
    if (confirm("Confirm action: Do you want to purge all records in the local storage database?")) {
      const indexRaw = await storageEngine.get('dispatchlog_calls_index');
      if (indexRaw) {
        try {
          const index = JSON.parse(indexRaw);
          for (const t of index) {
            await storageEngine.delete(`dispatchlog_call:${t.id}`);
          }
        } catch (e) { }
      }
      await storageEngine.delete('dispatchlog_calls_index');
      selectedTicketId = null;
      showToast('Database wiped successfully.', 'info');
      renderDashboard();
      renderHistory();
    }
  });

  // HTML escaping helper
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  // --- Initial Launch Setup ---
  async function init() {
    await loadConfig();

    // Check if calls exist, if not, prepopulate or let it show empty
    const indexRaw = await storageEngine.get('dispatchlog_calls_index');
    if (!indexRaw) {
      // Auto seed some basic data first time for visual demonstration
      $('#btn-inject-demo-data').click();
    }

    renderDashboard();

    // Landing page logic
    const btnEnterApp = $('#btn-enter-app');
    if (btnEnterApp) {
      btnEnterApp.addEventListener('click', () => {
        const landingPage = $('#landing-page');
        const appContainer = $('#app-container');
        landingPage.style.opacity = '0';
        setTimeout(() => {
          landingPage.style.display = 'none';
          appContainer.style.display = 'flex';
        }, 600);
      });
    }
  }

  init();
})();