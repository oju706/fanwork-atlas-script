  // 仅原生扩展装配此模块。主界面、配置与 AtlasTabs / AtlasBus 仍由双端共用。
  const NATIVE_DRAWER_ID = SCRIPT_ID + '_settings';
  let nativeCommand = null;
  let visibleFloatMode = 'edge';

  function syncNativeFloatSwitch() {
    if (cfg.floatMode !== 'hidden') visibleFloatMode = cfg.floatMode;
    const toggle = topDoc.getElementById('fg_native_float');
    if (toggle) toggle.checked = cfg.floatMode !== 'hidden';
  }

  function mountNativeExtension() {
    if (isDestroyed) return;
    mountExtensionsMenuItem();
    const settings = topDoc.getElementById('extensions_settings2');
    if (settings && !topDoc.getElementById(NATIVE_DRAWER_ID)) {
      const drawer = topDoc.createElement('div');
      drawer.id = NATIVE_DRAWER_ID;
      drawer.className = 'inline-drawer';
      drawer.innerHTML = `
        <div class="inline-drawer-toggle inline-drawer-header">
          <b>🎨 同人图鉴</b>
          <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
        </div>
        <div class="inline-drawer-content">
          <div class="fg-native-controls">
            <button type="button" class="menu_button" id="fg_native_open">打开主面板</button>
            <label class="checkbox_label"><input type="checkbox" id="fg_native_float">显示悬浮球</label>
            <small>v${SCRIPT_VERSION}</small>
          </div>
        </div>`;
      settings.appendChild(drawer);
      drawer.querySelector('#fg_native_open').addEventListener('click', () => {
        if (!topDoc.getElementById(BACKDROP_ID)?.classList.contains('open')) toggleModal();
      }, getLifecycleOpts());
      drawer.querySelector('#fg_native_float').addEventListener('change', (e) => {
        cfg.floatMode = e.target.checked ? visibleFloatMode : 'hidden';
        saveCfg();
        updatePanelUI();
      }, getLifecycleOpts());
    }
    syncNativeFloatSwitch();

    const { SlashCommandParser: parser, SlashCommand: command } = stAdapter.getContext() || {};
    if (nativeCommand || !parser?.addCommandObject || !command?.fromProps || parser.commands?.atlas) return;
    try {
      const definition = command.fromProps({
        name: 'atlas', helpString: '打开或收起同人图鉴',
        callback: () => { if (!isDestroyed) toggleModal(); return ''; },
      });
      parser.addCommandObject(definition);
      nativeCommand = { parser, definition };
    } catch (err) { console.warn('同人图鉴 /atlas 注册失败', err); }
  }

  function unmountNativeExtension() {
    topDoc.getElementById(NATIVE_DRAWER_ID)?.remove();
    if (!nativeCommand) return;
    const { parser, definition } = nativeCommand;
    nativeCommand = null;
    if (parser.commands && parser.commands.atlas !== definition) return;
    if (typeof parser.removeCommand === 'function') parser.removeCommand('atlas');
    else if (parser.commands) delete parser.commands.atlas;
  }
