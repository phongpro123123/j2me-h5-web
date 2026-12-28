(function () {
  var query = new URLSearchParams(location.search);
  config.jars = query.get("jar") || "";
  if (!config.jars) {
    location.replace("index.html");
    return;
  }
  config.isEmbedded = query.get("embed") === "1";
  if (window.self === window.top && !config.isEmbedded && query.get("notabs") !== "1") {
    location.replace("play.html" + location.search);
    return;
  }
  var rawProfile = (query.get("profile") || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  config.profile = rawProfile || "default";
  config.tabLabel = (query.get("tabLabel") || "").slice(0, 32);
  config.storageDbName = config.profile !== "default" ? ("asyncStorage__p_" + config.profile) : "asyncStorage";
  config.args = [];
  if (query.get("gldebug") === "1") config.glDebug = true;
  if (query.get("proxy")) {
    config.proxy = query.get("proxy");
  } else {
    try {
      var savedH5 = JSON.parse(localStorage.getItem("j2me_h5_settings") || "{}");
      if (savedH5.jvmProxy) config.proxy = String(savedH5.jvmProxy).trim();
    } catch (e) {}
  }
  config.baseGameId = LocalJars.storageId(config.jars.replace(/^(jar\/|local:)/, ""));
  config.gameId = config.profile !== "default" ? (config.baseGameId + "__p_" + config.profile) : config.baseGameId;
  var r = Settings.resolve(config.gameId);
  var v = r.values;
  var lockParams = query.get("lock") === "1";
  config.urlLocked = {};
  Settings.keys.forEach(function (k) {
    if (query.has(k)) {
      v[k] = query.get(k);
      if (lockParams) config.urlLocked[k] = true;
    }
  });
  config.screenMode = v.screen === "auto" || v.screen === "fit" ? v.screen : Settings.parse(v.screen) ? "manual" : "auto";
  config.screen = config.screenMode === "manual" ? v.screen : config.screenMode === "fit" ? "" : "240x320";
  config.scale = parseFloat(v.scale) || 99;
  config.keypad = v.keypad | 0;
  config.keypadOpacity = parseFloat(v.keypadOpacity) || 1;
  config.rotate = v.rotate | 0;
  config.jit = v.jit !== "0";
  config.fps = v.fps | 0;
  config.renderMode = v.renderMode === "smooth" ? "smooth" : "sharp";
  config.showFps = v.showFps === "1";
  var platform = Settings.platforms[v.platform];
  config.platform = platform ? platform.ua : v.platform || Settings.platforms.nokia.ua;
  config.keys = (platform || Settings.platforms.nokia).keys;
  config.props = Settings.props(config.gameId);
})();
