(function () {
  var id = config.gameId;
  var quickBar = el("div", "", { id: "quick-bar" });
  var btnKey = el("button", "qb-btn", { id: "qb-keypad", title: "Ẩn/hiện bàn phím ảo", textContent: "⌨" });
  var btnRot = el("button", "qb-btn", { id: "qb-rotate", title: "Xoay màn hình nhanh", textContent: "↻" });
  var gear = el("button", "", { id: "gear", title: "Cài đặt & cấu hình game" });
  quickBar.append(btnKey, btnRot, gear);

  var panel = el("div", "", { id: "panel", hidden: true });
  var box = el("div", "panel-box", { tabIndex: -1 });
  panel.appendChild(box);
  document.body.append(quickBar, panel);

  var fpsBadge = document.getElementById("fps-badge");
  var startSize = null, btKey = "", btStatus = null, page = "main";
  var state = Settings.resolve(id);

  function el(tag, cls, props) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (props) Object.keys(props).forEach(function (k) { e[k] = props[k]; });
    return e;
  }

  function txt(tag, cls, text) {
    return el(tag, cls, { textContent: text });
  }

  function pretty(s) {
    return s ? s.replace("x", " × ") : "vừa khung";
  }

  function canvasSize() {
    var c = document.getElementById("canvas");
    return c.width + "x" + c.height;
  }

  function save(key, value) {
    Settings.setGame(id, key, value);
    state = Settings.resolve(id);
  }

  function applyFpsBadge() {
    if (!fpsBadge) return;
    fpsBadge.hidden = !config.showFps;
    if (!config.showFps) return;
    if (typeof window.__j2meFps === "number") {
      fpsBadge.textContent = window.__j2meFps + " FPS";
    }
  }

  function applyKeypadOpacity() {
    var kp = document.getElementById("keypad");
    if (!kp) return;
    kp.style.opacity = String(config.keypadOpacity || 1);
  }

  function setScreen(mode, size) {
    config.screenMode = mode;
    if (mode === "manual") config.screen = size;
    save("screen", mode === "manual" ? size : mode);
    ScreenSetup.apply();
    render();
  }

  var apply = {
    scale: function (v) {
      config.scale = parseFloat(v) || 99;
      ScreenSetup.refit();
    },
    renderMode: function (v) {
      config.renderMode = v === "smooth" ? "smooth" : "sharp";
      if (typeof MIDP !== "undefined" && MIDP.updateCanvas) MIDP.updateCanvas();
    },
    keypad: function (v) {
      config.keypad = v | 0;
      document.getElementById("keypad").className = "keypad-" + config.keypad;
      btnKey.classList.toggle("on", config.keypad > 0);
      ScreenSetup.refit();
    },
    keypadOpacity: function (v) {
      config.keypadOpacity = parseFloat(v) || 1;
      applyKeypadOpacity();
    },
    rotate: function (v) {
      config.rotate = v | 0;
      ScreenSetup.refit();
    },
    fps: function (v) {
      config.fps = v | 0;
    },
    showFps: function (v) {
      config.showFps = v === "1";
      applyFpsBadge();
    },
    jit: function () {
      location.reload();
    },
    platform: function () {
      location.reload();
    }
  };

  // Initialize visual preferences immediately
  applyKeypadOpacity();
  applyFpsBadge();
  btnKey.classList.toggle("on", config.keypad > 0);

  function head(title, sub, withBack) {
    var r = ScreenSetup.result();
    var h = el("div", "pb-head");
    if (withBack) {
      var b = el("button", "pb-close", { title: "Quay lại", textContent: "‹" });
      b.addEventListener("click", back);
      h.appendChild(b);
    }
    var t = el("div", "pb-title");
    var subText = sub;
    if (!subText) {
      if (config.tabLabel) subText = config.tabLabel + " · Dữ liệu & cấu hình riêng";
      else if (config.profile && config.profile !== "default") subText = "Tab riêng (" + config.profile + ") · Dữ liệu tách biệt";
      else subText = "Cấu hình lưu riêng cho game này";
    }
    t.append(
      txt("b", "", title || (r && r.name) || config.jars.replace(/^.*[\/:]/, "").replace(/\.jar$/i, "")),
      txt("span", "", subText)
    );
    var x = el("button", "pb-close", { title: "Đóng", textContent: "✕" });
    x.addEventListener("click", function () { toggle(false); });
    h.append(t, x);
    return h;
  }

  function go(v) {
    page = v;
    box.scrollTop = 0;
    render();
  }

  function back() {
    if (page !== "main") go("main");
    else toggle(false);
  }

  function propDefault(key) {
    var v = systemProperty(key);
    return v == null ? "" : String(v);
  }

  function propsChanged() {
    return JSON.stringify(Settings.props(id)) !== JSON.stringify(config.props || {});
  }

  function propRow(key, own) {
    var row = el("label", "prop");
    var name = el("span", "opt-name");
    name.append(txt("span", "prop-key", key));
    if (key in own) {
      var reset = el("button", "own", { type: "button", textContent: "tùy chỉnh ✕", title: "Khôi phục mặc định" });
      reset.addEventListener("click", function (e) {
        e.preventDefault();
        Settings.setProp(id, key, null);
        render();
      });
      name.append(reset);
    }
    var def = propDefault(key);
    var input = el("input", "", {
      value: key in own ? own[key] : "",
      placeholder: def || "chưa đặt",
      spellcheck: false,
      autocomplete: "off",
      autocapitalize: "none"
    });
    input.addEventListener("change", function () {
      Settings.setProp(id, key, input.value === "" ? null : input.value);
      render();
    });
    row.append(name, input);
    return row;
  }

  function propsView() {
    var own = Settings.props(id);
    var keys = Settings.sysprops.slice();
    Object.keys(own).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    var sec = el("section");
    if (propsChanged()) {
      var bar = el("div", "restart");
      var rb = txt("button", "", "Tải lại tab");
      rb.addEventListener("click", function () { location.reload(); });
      bar.append(txt("span", "", "Thuộc tính hệ thống sẽ áp dụng sau khi tải lại tab."), rb);
      sec.appendChild(bar);
    }
    var list = el("div", "props");
    keys.forEach(function (k) { list.appendChild(propRow(k, own)); });
    sec.appendChild(list);
    var add = el("form", "prop-add");
    var k = el("input", "", { placeholder: "Tên thuộc tính", spellcheck: false, autocomplete: "off", autocapitalize: "none" });
    var v = el("input", "", { placeholder: "Giá trị", spellcheck: false, autocomplete: "off", autocapitalize: "none" });
    var ok = el("button", "", { type: "submit", textContent: "Thêm" });
    add.addEventListener("submit", function (e) {
      e.preventDefault();
      var key = k.value.trim();
      if (!key) return k.focus();
      Settings.setProp(id, key, v.value);
      render();
    });
    add.append(k, v, ok);
    sec.append(txt("h3", "", "Thêm thuộc tính tùy chỉnh"), add);
    box.append(head("Thuộc tính hệ thống", "System.getProperty riêng cho tab này (IMEI, IMSI…)", true), sec);
    if (Object.keys(own).length) {
      var f = el("div", "pb-foot");
      var reset = txt("button", "ghost", "Đặt lại tất cả thuộc tính");
      reset.addEventListener("click", function () {
        if (!reset.classList.contains("confirm")) {
          reset.classList.add("confirm");
          reset.textContent = "Chắc chắn đặt lại?";
          return;
        }
        Settings.resetProps(id);
        render();
      });
      f.append(reset);
      box.appendChild(f);
    }
  }

  function segment() {
    var seg = el("div", "seg");
    [["auto", "Tự động"], ["manual", "Tự chọn"], ["fit", "Vừa khung"]].forEach(function (o) {
      var b = txt("button", config.screenMode === o[0] ? "on" : "", o[1]);
      b.addEventListener("click", function () {
        if (o[0] === "manual") setScreen("manual", config.screenMode === "manual" ? config.screen : ScreenSetup.current() || canvasSize());
        else setScreen(o[0]);
      });
      seg.appendChild(b);
    });
    if (config.urlLocked.screen) seg.classList.add("locked");
    return seg;
  }

  function now() {
    var r = ScreenSetup.result();
    var size = config.screenMode === "fit" ? canvasSize() : ScreenSetup.current();
    var wrap = el("div", "scr-now");
    var big = txt("div", "scr-size", pretty(size));
    var src = "";
    if (config.urlLocked.screen) src = "Đặt từ đường dẫn URL";
    else if (config.screenMode === "manual") src = "Chọn thủ công";
    else if (config.screenMode === "fit") src = "Tự co giãn theo khung màn hình";
    else if (!r) src = "Đang tự nhận diện…";
    else src = "Tự nhận diện từ tệp JAR";
    wrap.append(big, txt("div", "scr-src", src));
    return wrap;
  }

  function candidates() {
    var r = ScreenSetup.result();
    var cbox = el("div", "cands");
    if (!r) return cbox;
    var list = r.candidates.slice();
    if (r.observed && !list.some(function (c) { return c.size === r.observed; })) {
      list.push({ size: r.observed });
    }
    var others = list.filter(function (c) { return c.size !== ScreenSetup.current(); });
    if (others.length) {
      cbox.appendChild(txt("div", "sub", "Nếu hình bị cắt hoặc lệch, hãy thử:"));
      var chips = el("div", "chips");
      others.forEach(function (c) {
        var b = txt("button", "chip", pretty(c.size));
        b.addEventListener("click", function () { setScreen("manual", c.size); });
        chips.appendChild(b);
      });
      cbox.appendChild(chips);
    }
    if (r.touch && config.keypad && !config.urlLocked.keypad) {
      var tip = el("div", "tip");
      var hide = txt("button", "ghost", "Ẩn");
      hide.addEventListener("click", function () {
        save("keypad", "0");
        apply.keypad("0");
        render();
      });
      tip.append(txt("span", "muted", "Game hỗ trợ cảm ứng — có thể ẩn bàn phím cho rộng màn hình."), hide);
      cbox.appendChild(tip);
    }
    return cbox;
  }

  function manual() {
    var wrap = el("div", "manual");
    Settings.presets.forEach(function (g) {
      wrap.appendChild(txt("div", "sub", g.title));
      var chips = el("div", "chips");
      g.items.forEach(function (s) {
        var b = txt("button", "chip" + (config.screen === s ? " on" : ""), pretty(s));
        b.addEventListener("click", function () { setScreen("manual", s); });
        chips.appendChild(b);
      });
      wrap.appendChild(chips);
    });
    var cur = Settings.parse(config.screen) || [240, 320];
    var row = el("form", "custom");
    var w = el("input", "", { type: "number", min: 64, max: 2048, value: cur[0], inputMode: "numeric", title: "Rộng" });
    var h = el("input", "", { type: "number", min: 64, max: 2048, value: cur[1], inputMode: "numeric", title: "Cao" });
    var swap = el("button", "ghost", { type: "button", textContent: "⇄", title: "Đảo chiều ngang/dọc" });
    var ok = el("button", "", { type: "submit", textContent: "Áp dụng" });
    swap.addEventListener("click", function () {
      setScreen("manual", cur[1] + "x" + cur[0]);
    });
    row.addEventListener("submit", function (e) {
      e.preventDefault();
      var a = Math.max(64, Math.min(2048, w.value | 0)), b = Math.max(64, Math.min(2048, h.value | 0));
      setScreen("manual", a + "x" + b);
    });
    row.append(txt("span", "sub", "Tùy chỉnh"), w, txt("span", "", "×"), h, swap, ok);
    wrap.appendChild(row);
    return wrap;
  }

  function restart() {
    if (!startSize || startSize === canvasSize()) return null;
    var bar = el("div", "restart");
    var b = txt("button", "", "Tải lại");
    b.addEventListener("click", function () { location.reload(); });
    bar.append(txt("span", "", "Game đang chạy ở " + pretty(startSize) + ". Tải lại để áp dụng hoàn toàn kích thước mới."), b);
    return bar;
  }

  function selectGroup(title, keys) {
    var sec = el("section");
    sec.appendChild(txt("h3", "", title));
    var wrap = el("div", "opts");
    keys.forEach(function (key) {
      var opt = Settings.options[key];
      if (!opt) return;
      var row = el("label", "opt");
      var name = el("span", "opt-name");
      name.append(txt("span", "", opt.label));
      if (state.own[key]) {
        var reset = el("button", "own", { type: "button", textContent: "riêng ✕", title: "Về mặc định" });
        reset.addEventListener("click", function (e) {
          e.preventDefault();
          save(key, null);
          apply[key](state.values[key]);
          render();
        });
        name.append(reset);
      }
      var sel = el("select");
      opt.items.forEach(function (it) {
        sel.appendChild(el("option", "", { value: it[0], textContent: it[1] }));
      });
      var locked = !!config.urlLocked[key];
      if (locked) {
        if (key === "jit") sel.value = config.jit ? "1" : "0";
        else if (key === "platform") sel.value = new URLSearchParams(location.search).get("platform") || "nokia";
        else sel.value = String(config[key]);
      } else {
        sel.value = state.values[key];
      }
      sel.disabled = locked;
      sel.addEventListener("change", function () {
        save(key, sel.value);
        apply[key](sel.value);
        render();
      });
      row.append(name, sel);
      wrap.appendChild(row);
    });
    sec.appendChild(wrap);
    return sec;
  }

  function linkText(st) {
    var link = !st.peers ? "mất kết nối máy chủ" : st.via === "P2P" ? "trực tiếp (P2P)" : st.via === "TURN" ? "qua TURN" : "qua máy chủ";
    return "Người chơi: " + st.peers + " · " + link + (st.via && st.rtt ? " · " + st.rtt + " ms" : "");
  }

  function roomKey(st) {
    return st.room ? [st.room.mode, st.room.room, st.room.pass].join("\n") : "";
  }

  function bluetooth() {
    var st = BtRoom.state();
    btKey = roomKey(st);
    btStatus = null;
    if (!st.room) return null;
    var sec = el("section");
    var info = el("div", "bt-info");
    if (st.room.mode === "near") {
      info.appendChild(txt("b", "", "Ở gần"));
    } else {
      [["Phòng", st.room.room], ["Mật khẩu", st.room.pass]].forEach(function (p) {
        var line = el("div", "bt-line");
        line.append(txt("span", "muted", p[0]), txt("b", "bt-sel", p[1]));
        info.appendChild(line);
      });
    }
    btStatus = txt("span", "muted", linkText(st));
    info.appendChild(btStatus);
    var row = el("div", "bt-actions");
    var change = txt("button", "ghost", "Đổi phòng");
    change.addEventListener("click", function () {
      toggle(false);
      BtRoom.change();
    });
    row.appendChild(change);
    if (st.room.mode !== "near") {
      var cp = txt("button", "ghost", "Sao chép");
      cp.addEventListener("click", function () { BtRoom.copy(cp); });
      row.appendChild(cp);
    }
    sec.append(txt("h3", "", "Chơi mạng (Bluetooth)"), info, row);
    return sec;
  }

  function footer() {
    var f = el("div", "pb-foot");
    var home = txt("button", "", "← Quay lại thư viện");
    home.style.background = "#3b6fd1";
    home.style.color = "#fff";
    home.style.border = "0";
    home.addEventListener("click", function () {
      flushSaves();
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "j2me-go-home" }, "*");
      } else {
        location.href = "index.html";
      }
    });

    var wipeData = txt("button", "ghost", "Xóa dữ liệu riêng của tab này");
    wipeData.addEventListener("click", function () {
      if (!wipeData.classList.contains("confirm")) {
        wipeData.classList.add("confirm");
        wipeData.textContent = "Chắc chắn xóa RMS & file tab này?";
        return;
      }
      if (typeof LocalJars !== "undefined" && LocalJars.clearData) {
        LocalJars.clearData(config.jars, config.profile || "default").then(function () {
          location.reload();
        });
      }
    });

    var reset = txt("button", "ghost", "Đặt lại cấu hình game/tab");
    reset.addEventListener("click", function () {
      if (!reset.classList.contains("confirm")) {
        reset.classList.add("confirm");
        reset.textContent = "Chắc chắn đặt lại?";
        return;
      }
      var hadReload = state.own.jit || state.own.platform || Object.keys(Settings.props(id)).length;
      Settings.resetGame(id);
      if (hadReload) {
        location.reload();
        return;
      }
      state = Settings.resolve(id);
      config.screenMode = state.values.screen === "fit" ? "fit" : Settings.parse(state.values.screen) ? "manual" : "auto";
      if (config.screenMode === "manual") config.screen = state.values.screen;
      ["scale", "renderMode", "rotate", "keypad", "keypadOpacity", "fps", "showFps"].forEach(function (k) {
        apply[k](state.values[k]);
      });
      ScreenSetup.apply();
      render();
    });
    f.append(home, wipeData, reset);
    return f;
  }

  function proxySection() {
    var sec = el("section");
    sec.appendChild(txt("h3", "", "Mạng online (Proxy TCP)"));
    var inp = el("input", "", {
      type: "url",
      placeholder: "wss://j2me-ws-tcp-proxy.onrender.com/__proxy",
      value: config.proxy || "",
      spellcheck: false,
      autocomplete: "off"
    });
    inp.style.cssText = "width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #39414f;border-radius:8px;background:#13161d;color:#e8ecf2;font-size:12px;";
    var saveBtn = txt("button", "", "Lưu Proxy");
    saveBtn.style.cssText = "padding:6px 10px;border:0;border-radius:8px;background:#3b6fd1;color:#fff;font-size:12px;";
    var hint = txt("div", "sub", config.proxy ? "Đang dùng: " + config.proxy : "Mặc định: wss://j2me-ws-tcp-proxy.onrender.com/__proxy");
    saveBtn.addEventListener("click", function () {
      var val = inp.value.trim();
      config.proxy = val;
      try {
        var saved = JSON.parse(localStorage.getItem("j2me_h5_settings") || "{}");
        saved.jvmProxy = val;
        localStorage.setItem("j2me_h5_settings", JSON.stringify(saved));
      } catch (_) {}
      hint.textContent = val ? "Đã lưu: " + val : "Đã xóa proxy riêng.";
    });
    sec.append(inp, saveBtn, hint);
    return sec;
  }

  function render() {
    if (panel.hidden) return;
    var scroll = box.scrollTop;
    box.textContent = "";
    if (page === "props") {
      propsView();
      box.scrollTop = scroll;
      if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
      return;
    }
    var scr = el("section");
    scr.append(txt("h3", "", "Màn hình"), now(), segment());
    var rs = restart();
    if (rs) scr.appendChild(rs);
    if (config.screenMode === "auto") scr.appendChild(candidates());
    if (config.screenMode === "manual") scr.appendChild(manual());

    var displaySec = selectGroup("Độ nét & FPS cao", ["scale", "renderMode", "fps", "showFps", "rotate"]);
    var controlSec = selectGroup("Bàn phím & Hệ máy", ["keypad", "keypadOpacity", "platform", "jit"]);

    var files = el("section");
    var fm = txt("button", "fm-open", "Mở tệp bộ nhớ riêng");
    fm.addEventListener("click", function () {
      toggle(false);
      Files.open();
    });
    files.append(txt("h3", "", "Tệp & Thuộc tính"), fm);
    var n = Object.keys(Settings.props(id)).length;
    var pb = txt("button", "fm-open ghost", "Thuộc tính hệ thống (IMEI, locale…)" + (n ? " · " + n : ""));
    pb.addEventListener("click", function () { go("props"); });
    files.appendChild(pb);

    box.append(head());
    var bt = bluetooth();
    if (bt) box.appendChild(bt);
    box.append(scr, displaySec, controlSec, proxySection(), files, footer());
    box.scrollTop = scroll;
    if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
  }

  function toggle(open) {
    if (!open) page = "main";
    panel.hidden = !open;
    gear.classList.toggle("on", open);
    if (open) render();
    else if (panel.contains(document.activeElement)) document.activeElement.blur();
  }

  btnKey.addEventListener("click", function () {
    var next = config.keypad > 0 ? "0" : (state.values.keypad > 0 ? state.values.keypad : "2");
    save("keypad", next);
    apply.keypad(next);
    if (!panel.hidden) render();
  });

  btnRot.addEventListener("click", function () {
    var order = [0, 90, -90];
    var next = String(order[(order.indexOf(config.rotate | 0) + 1) % order.length]);
    save("rotate", next);
    apply.rotate(next);
    if (!panel.hidden) render();
  });

  BtRoom.watch(function (st) {
    gear.dataset.bt = !st.room ? "" : !st.peers ? "off" : st.via ? "direct" : "server";
    if (panel.hidden) return;
    if (btStatus && roomKey(st) === btKey) btStatus.textContent = linkText(st);
    else render();
  });
  ScreenSetup.onChange(function () {
    render();
  });

  var origStarted = ScreenSetup.started;
  ScreenSetup.started = function () {
    startSize = canvasSize();
    origStarted();
    applyFpsBadge();
    if (window.parent && window.parent !== window) {
      var r = ScreenSetup.result();
      window.parent.postMessage({
        type: "j2me-tab-ready",
        profile: config.profile || "default",
        title: (r && r.name) || ""
      }, "*");
    }
  };

  function flushSaves() {
    try {
      if (typeof myflushAll === "function") myflushAll();
      if (typeof fs !== "undefined" && fs.syncStore) fs.syncStore();
    } catch (_) {}
  }
  window.addEventListener("pagehide", flushSaves);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") flushSaves();
  });

  gear.addEventListener("click", function () { toggle(panel.hidden); });
  var backdrop = false;
  panel.addEventListener("pointerdown", function (e) {
    backdrop = e.target === panel;
  });
  panel.addEventListener("click", function (e) {
    if (e.target === panel && backdrop) toggle(false);
  });
  panel.addEventListener("keydown", function (e) {
    e.stopPropagation();
    if (e.key === "Escape") back();
  });
  panel.addEventListener("keyup", function (e) { e.stopPropagation(); });
})();
