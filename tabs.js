(function () {
  'use strict';

  var baseParams = new URLSearchParams(location.search);
  var jar = baseParams.get('jar') || '';
  if (!jar) {
    location.replace('index.html');
    return;
  }

  var baseGameId = LocalJars.storageId(jar.replace(/^(jar\/|local:)/, ''));
  var gameDisplayName = jar.replace(/^.*[\/:]/, '').replace(/\.jar$/i, '') || 'J2ME Game';
  var storeKey = 'j2me.tabs.' + baseGameId;
  var railCollapseKey = 'j2me.tabs.railCollapsed';

  var appEl = document.getElementById('mt-app');
  var tabListEl = document.getElementById('tab-list');
  var stageEl = document.getElementById('tab-stage');
  var btnHome = document.getElementById('rail-home');
  var btnAdd = document.getElementById('rail-add');
  var btnWake = document.getElementById('rail-wake');
  var btnHost = document.getElementById('rail-host');
  var btnCollapse = document.getElementById('rail-collapse');
  var btnExpand = document.getElementById('rail-expand');
  var expandLabel = document.getElementById('rail-expand-label');

  var menuEl = document.getElementById('tab-menu');
  var tmTitle = document.getElementById('tm-title');
  var tmSub = document.getElementById('tm-sub');
  var tmStats = document.getElementById('tm-stats');
  var tmRename = document.getElementById('tm-rename');
  var tmReload = document.getElementById('tm-reload');
  var tmNew = document.getElementById('tm-new');
  var tmWipe = document.getElementById('tm-wipe');
  var tmClose = document.getElementById('tm-close');

  var hostModal = document.getElementById('host-modal');
  var hmClose = document.getElementById('hm-close');
  var hmPersistStatus = document.getElementById('hm-persist-status');
  var toastEl = document.getElementById('mt-toast');

  var frames = new Map(); // tabId -> { iframe, status }
  var menuTabId = null;
  var toastTimer = null;
  var wakeLock = null;
  var wantWakeLock = false;
  var longPressTimer = null;
  var suppressClick = false;
  var persistedState = 'unknown';

  function sanitizeProfile(id) {
    return String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'default';
  }

  function genProfileId() {
    var rnd = Math.random().toString(36).slice(2, 6);
    return 't_' + Date.now().toString(36) + '_' + rnd;
  }

  function shortBadge(name, fallbackIdx) {
    var trimmed = String(name || '').trim();
    if (!trimmed) return String(fallbackIdx);
    var m = /^Tab\s*(\d+)$/i.exec(trimmed);
    if (m) return m[1];
    if (trimmed.length <= 2) return trimmed.toUpperCase();
    return trimmed.slice(0, 2).toUpperCase();
  }

  function defaultTabs() {
    return {
      activeId: 'default',
      nextNum: 2,
      tabs: [
        { id: 'default', name: 'Tab 1', createdAt: Date.now() },
      ],
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(storeKey);
      if (!raw) return defaultTabs();
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.tabs) || !parsed.tabs.length) {
        return defaultTabs();
      }
      var seen = new Set();
      var tabs = [];
      parsed.tabs.forEach(function (t, i) {
        if (!t || !t.id) return;
        var id = sanitizeProfile(t.id);
        if (seen.has(id)) return;
        seen.add(id);
        tabs.push({
          id: id,
          name: String(t.name || ('Tab ' + (i + 1))).slice(0, 32),
          createdAt: Number(t.createdAt) || Date.now(),
        });
      });
      if (!tabs.length) return defaultTabs();
      var activeId = sanitizeProfile(parsed.activeId);
      if (!seen.has(activeId)) activeId = tabs[0].id;
      var nextNum = Math.max(tabs.length + 1, Number(parsed.nextNum) || tabs.length + 1);
      return { activeId: activeId, nextNum: nextNum, tabs: tabs };
    } catch (_) {
      return defaultTabs();
    }
  }

  var state = loadState();

  function saveState() {
    try {
      localStorage.setItem(storeKey, JSON.stringify(state));
    } catch (_) {}
    updateTitle();
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, 2400);
  }

  function updateTitle() {
    var count = state.tabs.length;
    var activeTab = getTab(state.activeId);
    var prefix = count > 1 ? '[' + count + ' tab] ' : '';
    var tabPart = activeTab ? ' · ' + activeTab.name : '';
    document.title = prefix + gameDisplayName + tabPart + ' — J2ME H5';
    var idx = state.tabs.findIndex(function (t) { return t.id === state.activeId; });
    expandLabel.textContent = (idx >= 0 ? shortBadge(state.tabs[idx].name, idx + 1) : '1') + '/' + count;
  }

  function getTab(id) {
    return state.tabs.find(function (t) { return t.id === id; }) || null;
  }

  function buildFrameUrl(tab) {
    var p = new URLSearchParams();
    baseParams.forEach(function (val, key) {
      if (key === 'profile' || key === 'embed' || key === 'notabs' || key === 'tabLabel') return;
      p.set(key, val);
    });
    p.set('profile', tab.id);
    p.set('tabLabel', tab.name);
    p.set('embed', '1');
    return 'main.html?' + p.toString();
  }

  function dbLabel(tabId) {
    return tabId === 'default' ? 'asyncStorage (gốc)' : 'asyncStorage__p_' + tabId;
  }

  function setFrameStatus(tabId, status) {
    var entry = frames.get(tabId);
    if (entry) entry.status = status;
    var pill = tabListEl.querySelector('[data-tab-id="' + CSS.escape(tabId) + '"]');
    if (pill) pill.dataset.status = status;
  }

  function ensureFrame(tab, activate) {
    var entry = frames.get(tab.id);
    if (!entry) {
      var iframe = document.createElement('iframe');
      iframe.className = 'tab-frame';
      iframe.src = buildFrameUrl(tab);
      iframe.setAttribute('title', gameDisplayName + ' — ' + tab.name);
      iframe.setAttribute('allow', 'autoplay; fullscreen');
      iframe.dataset.tabId = tab.id;
      entry = { iframe: iframe, status: 'loading' };
      frames.set(tab.id, entry);
      iframe.addEventListener('load', function () {
        var cur = frames.get(tab.id);
        if (cur && cur.status === 'loading') {
          setFrameStatus(tab.id, 'running');
        }
      });
      stageEl.appendChild(iframe);
      setFrameStatus(tab.id, 'loading');
    }
    if (activate) {
      frames.forEach(function (val, key) {
        val.iframe.classList.toggle('active', key === tab.id);
      });
      setTimeout(function () {
        try { entry.iframe.focus(); } catch (_) {}
      }, 40);
    }
    return entry;
  }

  function renderTabs() {
    tabListEl.textContent = '';
    state.tabs.forEach(function (tab, i) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tab-pill' + (tab.id === state.activeId ? ' active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', tab.id === state.activeId ? 'true' : 'false');
      btn.dataset.tabId = tab.id;
      var entry = frames.get(tab.id);
      btn.dataset.status = entry ? entry.status : 'idle';
      btn.title = tab.name + ' (' + dbLabel(tab.id) + ')\nChạm tab đang mở để đổi tên / tải lại / xóa dữ liệu';

      var label = document.createElement('span');
      label.className = 'tab-badge-text';
      label.textContent = shortBadge(tab.name, i + 1);

      var dot = document.createElement('span');
      dot.className = 'tab-dot';
      dot.setAttribute('aria-hidden', 'true');

      btn.append(label, dot);

      btn.addEventListener('pointerdown', function () {
        suppressClick = false;
        clearTimeout(longPressTimer);
        longPressTimer = setTimeout(function () {
          suppressClick = true;
          openMenu(tab.id, btn);
        }, 520);
      });
      btn.addEventListener('pointerup', function () { clearTimeout(longPressTimer); });
      btn.addEventListener('pointerleave', function () { clearTimeout(longPressTimer); });
      btn.addEventListener('pointercancel', function () { clearTimeout(longPressTimer); });

      btn.addEventListener('click', function () {
        if (suppressClick) {
          suppressClick = false;
          return;
        }
        if (tab.id === state.activeId) {
          if (!menuEl.hidden && menuTabId === tab.id) {
            closeMenu();
          } else {
            openMenu(tab.id, btn);
          }
          return;
        }
        closeMenu();
        switchTab(tab.id);
      });

      btn.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        openMenu(tab.id, btn);
      });

      tabListEl.appendChild(btn);
    });
    updateTitle();
  }

  function switchTab(tabId) {
    var tab = getTab(tabId);
    if (!tab) return;
    state.activeId = tab.id;
    saveState();
    ensureFrame(tab, true);
    renderTabs();
  }

  function addTab() {
    closeMenu();
    var num = state.nextNum++;
    var tab = {
      id: genProfileId(),
      name: 'Tab ' + num,
      createdAt: Date.now(),
    };
    state.tabs.push(tab);
    state.activeId = tab.id;
    saveState();
    ensureFrame(tab, true);
    renderTabs();
    showToast('Đã mở ' + tab.name + ' (dữ liệu riêng hoàn toàn)');
  }

  function reloadTab(tabId) {
    var tab = getTab(tabId);
    if (!tab) return;
    var entry = frames.get(tabId);
    if (entry) {
      setFrameStatus(tabId, 'loading');
      entry.iframe.src = buildFrameUrl(tab);
    } else {
      ensureFrame(tab, tabId === state.activeId);
    }
    showToast('Đang tải lại ' + tab.name);
  }

  function renameTab(tabId) {
    var tab = getTab(tabId);
    if (!tab) return;
    var next = prompt('Nhập tên mới cho tab (tối đa 24 ký tự):', tab.name);
    if (next == null) return;
    next = next.trim().slice(0, 24);
    if (!next) return;
    tab.name = next;
    saveState();
    renderTabs();
    showToast('Đã đổi tên thành "' + tab.name + '"');
  }

  async function wipeTabData(tabId) {
    var tab = getTab(tabId);
    if (!tab) return;
    var ok = confirm(
      'Xóa toàn bộ dữ liệu riêng (RMS save, file, cài đặt, IMEI) của "' + tab.name + '"?\n\n' +
      'Các tab khác sẽ KHÔNG bị ảnh hưởng.'
    );
    if (!ok) return;

    // Remove iframe first so IndexedDB lock is released cleanly
    var entry = frames.get(tabId);
    if (entry) {
      entry.iframe.src = 'about:blank';
      entry.iframe.remove();
      frames.delete(tabId);
    }
    await LocalJars.clearData(jar, tabId);
    showToast('Đã xóa dữ liệu riêng của ' + tab.name);
    ensureFrame(tab, tabId === state.activeId);
    renderTabs();
  }

  function closeTab(tabId) {
    if (state.tabs.length <= 1) {
      showToast('Không thể đóng tab cuối cùng.');
      return;
    }
    var tab = getTab(tabId);
    if (!tab) return;
    var ok = confirm(
      'Đóng "' + tab.name + '"?\n\n' +
      'OK: Đóng tab và xóa dữ liệu riêng để giải phóng bộ nhớ.'
    );
    if (!ok) return;

    var idx = state.tabs.findIndex(function (t) { return t.id === tabId; });
    var entry = frames.get(tabId);
    if (entry) {
      entry.iframe.src = 'about:blank';
      entry.iframe.remove();
      frames.delete(tabId);
    }
    state.tabs.splice(idx, 1);
    if (state.activeId === tabId) {
      var nextTab = state.tabs[Math.max(0, idx - 1)] || state.tabs[0];
      state.activeId = nextTab.id;
      ensureFrame(nextTab, true);
    }
    saveState();
    renderTabs();
    LocalJars.clearData(jar, tabId).catch(function () {});
    showToast('Đã đóng ' + tab.name);
  }

  function openMenu(tabId, anchorEl) {
    var tab = getTab(tabId);
    if (!tab) return;
    menuTabId = tabId;
    var entry = frames.get(tabId);
    var statusText = !entry ? 'Sẵn sàng (chưa nạp)' : entry.status === 'loading' ? 'Đang khởi chạy…' : 'Đang chạy';
    tmTitle.textContent = tab.name + ' · ' + statusText;
    tmSub.textContent = 'Kho riêng: ' + dbLabel(tab.id);
    tmStats.textContent = 'Đang mở song song: ' + frames.size + '/' + state.tabs.length + ' tab';
    tmClose.disabled = state.tabs.length <= 1;

    var rect = anchorEl.getBoundingClientRect();
    var top = Math.max(8, Math.min(window.innerHeight - 250, rect.top));
    menuEl.style.top = top + 'px';
    menuEl.hidden = false;
  }

  function closeMenu() {
    menuEl.hidden = true;
    menuTabId = null;
  }

  function setRailCollapsed(collapsed) {
    appEl.classList.toggle('rail-collapsed', collapsed);
    btnExpand.hidden = !collapsed;
    try {
      localStorage.setItem(railCollapseKey, collapsed ? '1' : '0');
    } catch (_) {}
    if (collapsed) closeMenu();
  }

  async function acquireWakeLock(silent) {
    if (!('wakeLock' in navigator)) {
      if (!silent) showToast('Trình duyệt này không hỗ trợ Wake Lock.');
      return false;
    }
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      btnWake.classList.add('on');
      btnWake.setAttribute('aria-pressed', 'true');
      wakeLock.addEventListener('release', function () {
        wakeLock = null;
        if (!wantWakeLock) {
          btnWake.classList.remove('on');
          btnWake.setAttribute('aria-pressed', 'false');
        }
      });
      if (!silent) showToast('Đã bật giữ sáng màn hình khi treo game');
      return true;
    } catch (_) {
      if (!silent) showToast('Không bật được Wake Lock trên thiết bị này.');
      return false;
    }
  }

  async function toggleWakeLock() {
    if (wantWakeLock || wakeLock) {
      wantWakeLock = false;
      if (wakeLock) {
        try { await wakeLock.release(); } catch (_) {}
        wakeLock = null;
      }
      btnWake.classList.remove('on');
      btnWake.setAttribute('aria-pressed', 'false');
      showToast('Đã tắt giữ sáng màn hình');
      return;
    }
    wantWakeLock = true;
    var ok = await acquireWakeLock(false);
    if (!ok) wantWakeLock = false;
  }

  function requestPersistentStorage() {
    if (!navigator.storage || !navigator.storage.persist) {
      persistedState = 'unsupported';
      updatePersistLabel();
      return;
    }
    navigator.storage.persisted().then(function (already) {
      if (already) {
        persistedState = 'granted';
        updatePersistLabel();
        return;
      }
      return navigator.storage.persist().then(function (granted) {
        persistedState = granted ? 'granted' : 'prompt';
        updatePersistLabel();
      });
    }).catch(function () {
      persistedState = 'unknown';
      updatePersistLabel();
    });
  }

  function updatePersistLabel() {
    if (!hmPersistStatus) return;
    if (persistedState === 'granted') {
      hmPersistStatus.textContent = 'Trạng thái lưu bền vững: ĐÃ ĐƯỢC BẢO VỆ (persistent storage).';
    } else if (persistedState === 'prompt') {
      hmPersistStatus.textContent = 'Trạng thái lưu bền vững: Bình thường (hãy thêm web ra màn hình chính để trình duyệt ưu tiên giữ dữ liệu).';
    } else {
      hmPersistStatus.textContent = 'Trạng thái lưu bền vững: Tự động lưu qua IndexedDB.';
    }
  }

  function flushAllTabs() {
    frames.forEach(function (entry) {
      try {
        var cw = entry.iframe.contentWindow;
        if (cw && typeof cw.myflushAll === 'function') cw.myflushAll();
        if (cw && cw.fs && typeof cw.fs.syncStore === 'function') cw.fs.syncStore();
      } catch (_) {}
    });
  }

  // Receive status updates from game iframes
  window.addEventListener('message', function (e) {
    var msg = e.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'j2me-tab-ready' && msg.profile) {
      setFrameStatus(msg.profile, 'running');
      if (msg.title && (!gameDisplayName || gameDisplayName === jar.replace(/^.*[\/:]/, '').replace(/\.jar$/i, ''))) {
        gameDisplayName = String(msg.title).slice(0, 40);
        updateTitle();
      }
    } else if (msg.type === 'j2me-go-home') {
      flushAllTabs();
      location.href = 'index.html';
    }
  });

  // Wire controls
  btnHome.addEventListener('click', function () {
    flushAllTabs();
    location.href = 'index.html';
  });
  btnAdd.addEventListener('click', addTab);
  btnWake.addEventListener('click', toggleWakeLock);
  btnHost.addEventListener('click', function () {
    closeMenu();
    updatePersistLabel();
    hostModal.hidden = false;
  });
  hmClose.addEventListener('click', function () { hostModal.hidden = true; });
  hostModal.addEventListener('click', function (e) {
    if (e.target === hostModal) hostModal.hidden = true;
  });
  btnCollapse.addEventListener('click', function () { setRailCollapsed(true); });
  btnExpand.addEventListener('click', function () { setRailCollapsed(false); });

  tmRename.addEventListener('click', function () {
    var id = menuTabId;
    closeMenu();
    if (id) renameTab(id);
  });
  tmReload.addEventListener('click', function () {
    var id = menuTabId;
    closeMenu();
    if (id) reloadTab(id);
  });
  tmNew.addEventListener('click', function () {
    closeMenu();
    addTab();
  });
  tmWipe.addEventListener('click', function () {
    var id = menuTabId;
    closeMenu();
    if (id) wipeTabData(id);
  });
  tmClose.addEventListener('click', function () {
    var id = menuTabId;
    closeMenu();
    if (id) closeTab(id);
  });

  document.addEventListener('pointerdown', function (e) {
    if (!menuEl.hidden && !menuEl.contains(e.target) && !tabListEl.contains(e.target)) {
      closeMenu();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeMenu();
      hostModal.hidden = true;
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        addTab();
      } else if (/^[1-9]$/.test(e.key)) {
        var idx = parseInt(e.key, 10) - 1;
        if (state.tabs[idx]) {
          e.preventDefault();
          switchTab(state.tabs[idx].id);
        }
      }
    }
  });

  // Flush all running tab RMS stores on page hide / tab close
  window.addEventListener('pagehide', flushAllTabs);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      flushAllTabs();
    } else if (wantWakeLock && !wakeLock) {
      acquireWakeLock(true);
    }
  });

  // Restore rail collapsed preference
  try {
    if (localStorage.getItem(railCollapseKey) === '1') {
      setRailCollapsed(true);
    }
  } catch (_) {}

  // Boot active tab right away
  saveState();
  var activeTab = getTab(state.activeId) || state.tabs[0];
  ensureFrame(activeTab, true);
  renderTabs();
  requestPersistentStorage();
})();
