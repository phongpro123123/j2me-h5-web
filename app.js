/**
 * J2ME H5 Web Loader - Main UI & Runner Controller
 */
(() => {
  const state = {
    tab: 'library',
    userApps: [],
    selectedApp: null,
    activeRunner: null,
    heldKeys: new Set(),
    lastFrame: 0,
    rafId: null,
    settings: {
      skin: 'slate',
      keypad: 'full',
      pixel: true,
      scanlines: false,
      sound: true,
      vibrate: true,
      jvmScreen: 'auto',
      jvmPlatform: 'nokia',
      jvmJit: true,
      jvmProxy: '',
    },
  };

  const els = {
    lcdScreen: document.getElementById('lcd-screen'),
    statusMode: document.getElementById('status-mode'),
    statusClock: document.getElementById('status-clock'),
    osNav: document.getElementById('os-nav'),
    toast: document.getElementById('lcd-toast'),
    keypadDeck: document.getElementById('keypad-deck'),
    canvas: document.getElementById('j2me-canvas'),
    runnerView: document.getElementById('view-runner'),
    builtinList: document.getElementById('builtin-list'),
    userJarSection: document.getElementById('user-jar-section'),
    userJarList: document.getElementById('user-jar-list'),
    libraryCount: document.getElementById('library-count'),
    dropzone: document.getElementById('jar-dropzone'),
    fileInput: document.getElementById('jar-file-input'),
    jarUrlInput: document.getElementById('jar-url-input'),
    btnPlayUrl: document.getElementById('btn-play-url'),
    btnSaveUrl: document.getElementById('btn-save-url'),
    importStatus: document.getElementById('import-status'),
    recentJarPreview: document.getElementById('recent-jar-preview'),
    detailContent: document.getElementById('detail-content'),
    detailBadge: document.getElementById('detail-badge'),
    btnDetailBack: document.getElementById('btn-detail-back'),
    btnToggleKeypad: document.getElementById('btn-toggle-keypad'),
    btnToggleSound: document.getElementById('btn-toggle-sound'),
    keyLsk: document.getElementById('key-lsk'),
    keyRsk: document.getElementById('key-rsk'),
    setSkin: document.getElementById('set-skin'),
    setKeypad: document.getElementById('set-keypad'),
    setPixel: document.getElementById('set-pixel'),
    setScanlines: document.getElementById('set-scanlines'),
    setSound: document.getElementById('set-sound'),
    setVibrate: document.getElementById('set-vibrate'),
    setJvmScreen: document.getElementById('set-jvm-screen'),
    setJvmPlatform: document.getElementById('set-jvm-platform'),
    setJvmJit: document.getElementById('set-jvm-jit'),
    setJvmProxy: document.getElementById('set-jvm-proxy'),
  };

  const ctx = els.canvas.getContext('2d');
  let toastTimer = null;

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2300);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem('j2me_h5_settings') || '{}');
      Object.assign(state.settings, saved);
    } catch (_) {
      // ignore
    }
    applySettings();
  }

  function saveSettings() {
    try {
      localStorage.setItem('j2me_h5_settings', JSON.stringify(state.settings));
    } catch (_) {
      // ignore
    }
  }

  function applySettings() {
    document.body.dataset.skin = state.settings.skin;
    els.keypadDeck.classList.toggle('hidden', state.settings.keypad === 'hidden');
    els.keypadDeck.classList.toggle('compact', state.settings.keypad === 'compact');
    els.canvas.classList.toggle('pixelated', state.settings.pixel);
    els.lcdScreen.classList.toggle('scanlines', state.settings.scanlines);
    RetroAudio.setEnabled(state.settings.sound);
    els.btnToggleSound.textContent = state.settings.sound ? 'Âm' : 'Tắt';

    els.setSkin.value = state.settings.skin;
    els.setKeypad.value = state.settings.keypad;
    els.setPixel.checked = state.settings.pixel;
    els.setScanlines.checked = state.settings.scanlines;
    els.setSound.checked = state.settings.sound;
    els.setVibrate.checked = state.settings.vibrate;
    if (els.setJvmScreen) els.setJvmScreen.value = state.settings.jvmScreen || 'auto';
    if (els.setJvmPlatform) els.setJvmPlatform.value = state.settings.jvmPlatform || 'nokia';
    if (els.setJvmJit) els.setJvmJit.checked = state.settings.jvmJit !== false;
    if (els.setJvmProxy) els.setJvmProxy.value = state.settings.jvmProxy || '';
  }

  function launchJvm(jarTarget) {
    const q = new URLSearchParams({
      jar: jarTarget,
      screen: state.settings.jvmScreen || 'auto',
      platform: state.settings.jvmPlatform || 'nokia',
      jit: state.settings.jvmJit === false ? '0' : '1',
    });
    const proxy = (state.settings.jvmProxy || '').trim();
    if (proxy) q.set('proxy', proxy);
    location.href = `play.html?${q.toString()}`;
  }

  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    els.statusClock.textContent = `${hh}:${mm}`;
  }

  function switchView(viewName) {
    document.querySelectorAll('.lcd-view').forEach((v) => v.classList.remove('active'));
    els.runnerView.classList.remove('active');

    if (viewName === 'runner') {
      els.runnerView.classList.add('active');
      els.osNav.style.display = 'none';
      return;
    }

    els.osNav.style.display = 'grid';
    const target = document.getElementById(`view-${viewName}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('.os-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === viewName);
    });
    if (['library', 'import', 'settings', 'keys'].includes(viewName)) {
      state.tab = viewName;
    }
    els.keyLsk.textContent = 'Chọn';
    els.keyRsk.textContent = 'Thoát';
    els.statusMode.textContent = 'MIDP-2.0';
  }

  function renderLibrary() {
    const total = J2MEGames.catalog.length + state.userApps.length;
    els.libraryCount.textContent = `${total} mục`;

    // Built-in playable games
    els.builtinList.innerHTML = '';
    J2MEGames.catalog.forEach((item) => {
      const hs = J2MEGames.getHighScore(item.gameKey);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'app-card';
      btn.id = `app-${item.id}`;
      const initials = item.name
        .split(' ')
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase();
      btn.innerHTML = `
        <div class="app-icon" style="background:${item.color};">${escapeHtml(initials)}</div>
        <div class="app-meta">
          <div class="app-name">${escapeHtml(item.name)}</div>
          <div class="app-desc">${escapeHtml(item.vendor)} • v${escapeHtml(item.version)}</div>
        </div>
        <div class="app-right">
          <span class="mini-badge">${escapeHtml(item.badge)}</span>
          ${hs > 0 ? `<span class="mini-score">★ ${hs}</span>` : ''}
        </div>
      `;
      btn.addEventListener('click', () => startRunner(item.create()));
      els.builtinList.appendChild(btn);
    });

    // User imported JARs
    if (state.userApps.length > 0) {
      els.userJarSection.style.display = 'flex';
      els.userJarList.innerHTML = '';
      state.userApps.forEach((app) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'app-card';
        const iconHtml = app.iconDataUrl
          ? `<img src="${app.iconDataUrl}" alt="${escapeHtml(app.name)}" />`
          : 'JAR';
        btn.innerHTML = `
          <div class="app-icon">${iconHtml}</div>
          <div class="app-meta">
            <div class="app-name">${escapeHtml(app.name)}</div>
            <div class="app-desc">${escapeHtml(app.vendor)} • ${escapeHtml(app.sizeFormatted)}</div>
          </div>
          <div class="app-right">
            <span class="mini-badge jar">.JAR</span>
            <span class="mini-score">${app.stats.classCount} cls</span>
          </div>
        `;
        btn.addEventListener('click', () => openJarDetail(app));
        els.userJarList.appendChild(btn);
      });
    } else {
      els.userJarSection.style.display = 'none';
    }
  }

  function openJarDetail(app) {
    state.selectedApp = app;
    els.detailBadge.textContent = app.profile || 'JAR';

    const spritesHtml = app.previewImages && app.previewImages.length > 0
      ? `<div class="sprite-strip">
          ${app.previewImages.slice(0, 8).map((im) =>
            `<div class="sprite-thumb" title="${escapeHtml(im.name)}"><img src="${im.dataUrl}" alt="${escapeHtml(im.name)}" /></div>`
          ).join('')}
        </div>`
      : `<div class="empty-state">Không tìm thấy ảnh PNG/GIF bên trong JAR này.</div>`;

    const iconHtml = app.iconDataUrl
      ? `<img src="${app.iconDataUrl}" alt="${escapeHtml(app.name)}" />`
      : 'JAR';

    let savedTabCount = 0;
    if (typeof LocalJars !== 'undefined' && app.fileName) {
      try {
        const rawTabs = localStorage.getItem(`j2me.tabs.${LocalJars.storageId(app.fileName)}`);
        if (rawTabs) {
          const parsedTabs = JSON.parse(rawTabs);
          if (parsedTabs && Array.isArray(parsedTabs.tabs)) savedTabCount = parsedTabs.tabs.length;
        }
      } catch (_) {}
    }

    els.detailContent.innerHTML = `
      <div style="display:flex; align-items:center; gap:10px;">
        <div class="app-icon" style="width:48px; height:48px;">${iconHtml}</div>
        <div style="min-width:0; flex:1;">
          <div class="app-name" style="font-size:14px;">${escapeHtml(app.name)}</div>
          <div class="app-desc">${escapeHtml(app.vendor)} • v${escapeHtml(app.version)}${savedTabCount > 1 ? ` • ${savedTabCount} tab đã lưu` : ''}</div>
        </div>
      </div>

      <div class="btn-row">
        <button type="button" class="btn-primary" id="btn-play-real-jvm">Chơi ngay (JVM thật)</button>
        <button type="button" class="btn-danger" id="btn-delete-jar" style="flex:0 0 74px;">Xóa</button>
      </div>

      <button type="button" class="btn-secondary" id="btn-launch-jar-viewer">Xem ảnh &amp; Manifest trên LCD</button>

      <div class="detail-box">
        <div class="detail-kv"><span class="detail-k">Tệp nguồn</span><span class="detail-v">${escapeHtml(app.fileName)}</span></div>
        <div class="detail-kv"><span class="detail-k">Dung lượng</span><span class="detail-v">${escapeHtml(app.sizeFormatted)}</span></div>
        <div class="detail-kv"><span class="detail-k">Main Class</span><span class="detail-v">${escapeHtml(app.mainClass)}</span></div>
        <div class="detail-kv"><span class="detail-k">Thống kê</span><span class="detail-v">${app.stats.classCount} class • ${app.stats.imageCount} ảnh • ${app.stats.audioCount} âm</span></div>
      </div>

      <div style="font-size:10.5px; font-weight:700; color:#98acb8;">Tài nguyên ảnh trích xuất</div>
      ${spritesHtml}

      <div style="font-size:10.5px; font-weight:700; color:#98acb8;">META-INF/MANIFEST.MF</div>
      <pre class="mono-pre">${escapeHtml(app.manifestText || 'Không có MANIFEST.MF trong tệp JAR này.')}</pre>
    `;

    document.getElementById('btn-play-real-jvm').addEventListener('click', () => {
      launchJvm(`local:${app.fileName}`);
    });

    document.getElementById('btn-launch-jar-viewer').addEventListener('click', () => {
      startRunner(J2MEGames.createJarViewer(app));
    });

    document.getElementById('btn-delete-jar').addEventListener('click', async () => {
      await JarStore.remove(app.id);
      if (typeof LocalJars !== 'undefined' && app.fileName) {
        try {
          await LocalJars.remove(app.fileName);
          if (LocalJars.clearAllGameData) {
            await LocalJars.clearAllGameData(`local:${app.fileName}`);
          } else {
            await LocalJars.clearData(`local:${app.fileName}`);
          }
        } catch (_) {}
      }
      state.userApps = state.userApps.filter((x) => x.id !== app.id);
      renderLibrary();
      switchView('library');
      showToast('Đã xóa tệp JAR khỏi thư viện.');
    });

    switchView('detail');
  }

  /* ----------------------------------------------------------------
   * Game / LCD Runner Loop
   * ---------------------------------------------------------------- */
  function startRunner(runner) {
    stopRunner();
    state.activeRunner = runner;
    state.heldKeys.clear();
    els.statusMode.textContent = (runner.title || 'J2ME').slice(0, 14);
    switchView('runner');
    syncSoftKeyLabels();
    RetroAudio.boot();

    state.lastFrame = performance.now();
    const tick = (now) => {
      if (!state.activeRunner) return;
      const dt = Math.min(50, now - state.lastFrame);
      state.lastFrame = now;
      state.activeRunner.update(dt, state.heldKeys);
      ctx.imageSmoothingEnabled = !state.settings.pixel;
      state.activeRunner.render(ctx);
      syncSoftKeyLabels();
      state.rafId = requestAnimationFrame(tick);
    };
    state.rafId = requestAnimationFrame(tick);
  }

  function stopRunner() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    state.activeRunner = null;
    state.heldKeys.clear();
    renderLibrary();
  }

  function syncSoftKeyLabels() {
    if (!state.activeRunner || !state.activeRunner.getSoftLabels) return;
    const lbl = state.activeRunner.getSoftLabels();
    els.keyLsk.textContent = lbl.left || 'Chọn';
    els.keyRsk.textContent = lbl.right || 'Thoát';
  }

  function handleVirtualKeyDown(key) {
    RetroAudio.click();
    if (state.settings.vibrate && navigator.vibrate) {
      try { navigator.vibrate(10); } catch (_) {}
    }

    if (key === 'END') {
      if (state.activeRunner) {
        stopRunner();
      }
      switchView('library');
      return;
    }

    if (key === 'CALL') {
      key = 'OK';
    }

    if (state.activeRunner) {
      if (key === 'RSK') {
        stopRunner();
        switchView('library');
        return;
      }
      state.heldKeys.add(key);
      state.activeRunner.onKeyDown(key);
      return;
    }

    // Basic keypad navigation while browsing menus
    if (key === 'RSK' && state.tab !== 'library') {
      switchView('library');
    } else if (key === 'RIGHT') {
      const order = ['library', 'import', 'settings', 'keys'];
      const i = order.indexOf(state.tab);
      switchView(order[(i + 1) % order.length]);
    } else if (key === 'LEFT') {
      const order = ['library', 'import', 'settings', 'keys'];
      const i = order.indexOf(state.tab);
      switchView(order[(i - 1 + order.length) % order.length]);
    }
  }

  function handleVirtualKeyUp(key) {
    if (key === 'CALL') key = 'OK';
    state.heldKeys.delete(key);
  }

  /* ----------------------------------------------------------------
   * JAR / JAD File Import
   * ---------------------------------------------------------------- */
  async function processFiles(fileList) {
    const file = fileList && fileList[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    els.importStatus.textContent = `Đang phân tích ${file.name}...`;

    try {
      if (lower.endsWith('.jad')) {
        const text = await file.text();
        const mf = JarParser.parseJadText(text);
        els.importStatus.textContent = `Đã đọc JAD: ${mf['MIDlet-Name'] || file.name}`;
        els.recentJarPreview.innerHTML = `<pre class="mono-pre">${escapeHtml(text)}</pre>`;
        showToast('Đã đọc thông tin tệp .JAD');
        return;
      }

      if (typeof LocalJars !== 'undefined') {
        await LocalJars.add(file);
      }
      const app = await JarParser.parseJarFile(file);
      const duplicates = state.userApps.filter((x) => x.fileName === app.fileName);
      for (const dup of duplicates) {
        try { await JarStore.remove(dup.id); } catch (_) {}
      }
      await JarStore.put(app);
      state.userApps = state.userApps.filter((x) => x.fileName !== app.fileName);
      state.userApps.unshift(app);
      renderLibrary();
      els.importStatus.textContent = `✓ Sẵn sàng chạy JVM thật: ${app.name}`;
      showToast(`Đã nạp "${app.name}" — bấm Chơi ngay!`);
      openJarDetail(app);
    } catch (err) {
      els.importStatus.textContent = `Lỗi: ${err.message}`;
      showToast('Không đọc được tệp JAR.');
    }
  }

  function normalizeJarUrl(raw) {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return null;
      }
      return parsed.href;
    } catch (_) {
      return null;
    }
  }

  function guessJarFileName(urlStr) {
    try {
      const pathname = new URL(urlStr).pathname;
      const base = decodeURIComponent(pathname.split('/').pop() || '');
      if (base && /\.jar$/i.test(base)) return base;
      if (base) return `${base.replace(/[^a-zA-Z0-9._-]+/g, '_')}.jar`;
    } catch (_) {}
    return `game_${Date.now()}.jar`;
  }

  function playJarUrl() {
    const url = normalizeJarUrl(els.jarUrlInput && els.jarUrlInput.value);
    if (!url) {
      els.importStatus.textContent = 'Vui lòng nhập đường dẫn http:// hoặc https:// hợp lệ.';
      showToast('Link JAR không hợp lệ');
      return;
    }
    els.importStatus.textContent = 'Đang mở máy ảo J2ME trực tuyến…';
    launchJvm(url);
  }

  async function downloadJarUrl() {
    const url = normalizeJarUrl(els.jarUrlInput && els.jarUrlInput.value);
    if (!url) {
      els.importStatus.textContent = 'Vui lòng nhập đường dẫn http:// hoặc https:// hợp lệ.';
      showToast('Link JAR không hợp lệ');
      return;
    }
    if (els.btnPlayUrl) els.btnPlayUrl.disabled = true;
    if (els.btnSaveUrl) els.btnSaveUrl.disabled = true;
    els.importStatus.textContent = 'Đang tải tệp .JAR từ link online…';
    try {
      const resp = await fetch(url);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const blob = await resp.blob();
      if (!blob.size) {
        throw new Error('Tệp tải về rỗng');
      }
      const fileName = guessJarFileName(url);
      const file = new File([blob], fileName, { type: 'application/java-archive' });
      await processFiles([file]);
      if (els.jarUrlInput) els.jarUrlInput.value = '';
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      els.importStatus.textContent = `Không tải được (${msg}). Có thể máy chủ chặn CORS — hãy thử nút "Chơi online" hoặc tải tệp về máy rồi chọn thủ công.`;
      showToast('Lỗi tải JAR từ link');
    } finally {
      if (els.btnPlayUrl) els.btnPlayUrl.disabled = false;
      if (els.btnSaveUrl) els.btnSaveUrl.disabled = false;
    }
  }

  function bindEvents() {
    // Nav tabs
    document.querySelectorAll('.os-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        RetroAudio.click();
        switchView(btn.dataset.tab);
      });
    });

    els.btnDetailBack.addEventListener('click', () => {
      RetroAudio.click();
      switchView('library');
    });

    // Top bezel quick toggles
    els.btnToggleKeypad.addEventListener('click', () => {
      RetroAudio.click();
      const order = ['full', 'compact', 'hidden'];
      const next = order[(order.indexOf(state.settings.keypad) + 1) % order.length];
      state.settings.keypad = next;
      applySettings();
      saveSettings();
      const label = { full: 'Bàn phím đầy đủ T9', compact: 'Chỉ hiển thị D-Pad', hidden: 'Đã ẩn bàn phím' }[next];
      showToast(label);
    });

    els.btnToggleSound.addEventListener('click', () => {
      state.settings.sound = !state.settings.sound;
      applySettings();
      saveSettings();
      showToast(state.settings.sound ? 'Đã bật âm thanh' : 'Đã tắt âm thanh');
    });

    // Dropzone & file input
    els.dropzone.addEventListener('click', () => els.fileInput.click());
    els.dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.fileInput.click();
      }
    });
    els.fileInput.addEventListener('change', (e) => {
      processFiles(e.target.files);
      e.target.value = '';
    });

    ['dragenter', 'dragover'].forEach((ev) => {
      els.dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        els.dropzone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      els.dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        els.dropzone.classList.remove('dragover');
      });
    });
    els.dropzone.addEventListener('drop', (e) => {
      processFiles(e.dataTransfer.files);
    });

    // Settings controls
    els.setSkin.addEventListener('change', () => {
      state.settings.skin = els.setSkin.value;
      applySettings();
      saveSettings();
    });
    els.setKeypad.addEventListener('change', () => {
      state.settings.keypad = els.setKeypad.value;
      applySettings();
      saveSettings();
    });
    els.setPixel.addEventListener('change', () => {
      state.settings.pixel = els.setPixel.checked;
      applySettings();
      saveSettings();
    });
    els.setScanlines.addEventListener('change', () => {
      state.settings.scanlines = els.setScanlines.checked;
      applySettings();
      saveSettings();
    });
    els.setSound.addEventListener('change', () => {
      state.settings.sound = els.setSound.checked;
      applySettings();
      saveSettings();
    });
    els.setVibrate.addEventListener('change', () => {
      state.settings.vibrate = els.setVibrate.checked;
      saveSettings();
    });
    if (els.setJvmScreen) {
      els.setJvmScreen.addEventListener('change', () => {
        state.settings.jvmScreen = els.setJvmScreen.value;
        saveSettings();
      });
    }
    if (els.setJvmPlatform) {
      els.setJvmPlatform.addEventListener('change', () => {
        state.settings.jvmPlatform = els.setJvmPlatform.value;
        saveSettings();
      });
    }
    if (els.btnPlayUrl) {
      els.btnPlayUrl.addEventListener('click', playJarUrl);
    }
    if (els.btnSaveUrl) {
      els.btnSaveUrl.addEventListener('click', downloadJarUrl);
    }
    if (els.jarUrlInput) {
      els.jarUrlInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          playJarUrl();
        }
      });
    }
    if (els.setJvmJit) {
      els.setJvmJit.addEventListener('change', () => {
        state.settings.jvmJit = els.setJvmJit.checked;
        saveSettings();
      });
    }
    if (els.setJvmProxy) {
      els.setJvmProxy.addEventListener('change', () => {
        state.settings.jvmProxy = els.setJvmProxy.value.trim();
        saveSettings();
      });
    }

    // Virtual Keypad Pointer Events
    document.querySelectorAll('[data-key]').forEach((btn) => {
      const key = btn.dataset.key;
      const press = (e) => {
        e.preventDefault();
        btn.classList.add('pressed');
        handleVirtualKeyDown(key);
      };
      const release = () => {
        btn.classList.remove('pressed');
        handleVirtualKeyUp(key);
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointerleave', release);
      btn.addEventListener('pointercancel', release);
    });

    // Physical Keyboard Mapping
    const keyMap = {
      ArrowUp: 'UP', w: 'UP', W: 'UP',
      ArrowDown: 'DOWN', s: 'DOWN', S: 'DOWN',
      ArrowLeft: 'LEFT', a: 'LEFT', A: 'LEFT',
      ArrowRight: 'RIGHT', d: 'RIGHT', D: 'RIGHT',
      Enter: 'OK', ' ': 'OK',
      q: 'LSK', Q: 'LSK', F1: 'LSK',
      e: 'RSK', E: 'RSK', F2: 'RSK', Escape: 'RSK',
      0: '0', 1: '1', 2: '2', 3: '3', 4: '4',
      5: '5', 6: '6', 7: '7', 8: '8', 9: '9',
      '*': '*', '#': '#',
    };

    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const mapped = keyMap[e.key];
      if (!mapped) return;
      if (state.activeRunner || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        handleVirtualKeyDown(mapped);
      }
    });

    window.addEventListener('keyup', (e) => {
      const mapped = keyMap[e.key];
      if (mapped) handleVirtualKeyUp(mapped);
    });
  }

  async function init() {
    loadSettings();
    updateClock();
    setInterval(updateClock, 20000);
    bindEvents();
    state.userApps = await JarStore.getAll();
    renderLibrary();
    const sharedJar = new URLSearchParams(location.search).get('jar');
    if (sharedJar && els.jarUrlInput) {
      els.jarUrlInput.value = sharedJar;
      switchView('import');
      els.importStatus.textContent = 'Đã điền link .JAR — bấm "Chơi online" hoặc "Tải & lưu".';
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  init();
})();
