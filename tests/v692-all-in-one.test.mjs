import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, pack, body, saveXml } from './helpers/v690-wardrobe.mjs';
import { mounted } from './helpers/v690-director.mjs';

function humanPack(n = 12) {
  const p = pack(n);
  for (let i = 0; i < p.records.length; i++) {
    p.records[i][3] = `角色的tag是actor_${i}，作品名是work_${Math.floor(i / 3)}。\n角色的外貌tag是purple_hair, blunt_bangs, blue_eyes。\n角色的身材tag是petite。\n原作的服装tag是kimono, cardigan。\n角色性别：女。`;
  }
  return p;
}

/**
 * 1:1 仿真 st-chatu8-dna v4.2.10 官方 window.Chatu8DNA (apiVersion: 1) 接口与槽位引擎
 */
function installMockChatu8DnaV4210(t, ctx, initialEntries = {}) {
  const atlasGroups = {
    hairColor: ['发色', '发色细节'],
    eyes: ['瞳色', '眼型', '特殊瞳孔/巩膜'],
    hairStyle: ['主发型', '前发/刘海', '鬓发/侧发', '顶部/后部特征', '发质', '发饰/配饰', '当前发型'],
    face: ['脸型', '脸部轮廓细节', '眉毛', '睫毛', '鼻型', '唇型', '面部印象'],
    marks: ['永久面部标记及位置', '固定妆容/面部彩绘'],
    base: ['肤色', '年龄', '非人部位'],
  };
  const entries = structuredClone(initialEntries);
  ctx.extensionSettings['st-chatu8-dna'] = {
    enabled: true,
    sendEnabled: true,
    followMode: 'chat',
    records: { 'actor.png::A': { entries } },
  };
  let sceneState = { env: '', bgProps: '', isLocked: false, updatedFloorId: null };
  const hooks = new Map();
  const stats = { patchRoleCalls: 0, patchSceneCalls: 0 };

  const parseForm = fullKey => {
    const clean = String(fullKey || '').replace(/\[(当前|非当前|永久封印)\]$/g, '').trim();
    const dot = clean.indexOf('·');
    return {
      base: dot > 0 ? clean.slice(0, dot).trim() : clean,
      form: dot > 0 ? clean.slice(dot + 1).trim() : '',
      isCurrent: /\[当前\]$/.test(String(fullKey || '')),
      isSealed: /\[永久封印\]$/.test(String(fullKey || '')),
    };
  };
  const parseSlots = raw => {
    const out = {};
    for (const [, k, v] of String(raw || '').matchAll(/([^;；{}\n]+)\{([^{}]*)\}/g)) out[k.trim()] = v.trim();
    return out;
  };
  const cleanTags = vals => vals.map(v => String(v || '').trim()).filter(v => v && !/^(?:none|无|同初始)$/i.test(v)).join(', ');

  function applyPatchToFields(fields, patch = {}, sending = false) {
    const f = { ...fields }, { head = {}, body: bd = {}, outfit = {} } = patch;
    const changes = new Map();
    const setSlot = (k, v) => {
      if (v === undefined) return;
      if (!k || /[{};；\n]/.test(k) || /[{}]/.test(String(v ?? ''))) throw new Error('槽格式错误');
      changes.set(k.trim(), String(v ?? '').trim() || 'none');
    };
    for (const [grp, keys] of Object.entries(atlasGroups)) {
      if (head[grp] === undefined) continue;
      keys.forEach((k, idx) => setSlot(k, idx ? '' : head[grp]));
    }
    for (const [k, v] of Object.entries(head.slots || {})) setSlot(k, v);
    const touched = changes.size > 0;
    if (touched) {
      const seen = new Set();
      let text = String(f['头部DNA'] || '').replace(/([^;；{}\n]+)\{([^{}]*)\}/g, (raw, k) => {
        const ck = k.trim();
        seen.add(ck);
        return changes.has(ck) ? `${ck}{${changes.get(ck)}}` : raw;
      });
      for (const [k, v] of changes) if (!seen.has(k) && v !== 'none') text += (text ? '; ' : '') + `${k}{${v}}`;
      f['头部DNA'] = text;
    }
    for (const [k, cn] of [['fanwork', '同人标签'], ['roleProps', '角色道具'], ['outfitDetails', '衣服小细节'], ['species', '物种'], ['genderAge', '性别/年龄'], ['alias', '别称']]) {
      if (patch[k] !== undefined) f[cn] = String(patch[k] ?? '').trim();
    }
    const slots = parseSlots(f['头部DNA']);
    if (cleanTags([slots['当前发型']])) { delete slots['主发型']; delete slots['顶部/后部特征']; }
    const headTags = cleanTags(Object.values(slots));
    for (const [side, lbl] of [['upper', '上半身'], ['lower', '下半身']]) {
      const isUp = side === 'upper', dnaField = lbl + 'DNA', wearField = lbl + '服装';
      if (bd[side] !== undefined) f[dnaField] = String(bd[side] ?? '').trim();
      if (bd[side] !== undefined || (isUp && touched)) {
        const t = cleanTags([isUp ? headTags : '', f[dnaField]]);
        f[lbl + '外貌串'] = t ? `这是生图的${lbl}外貌提示词：${t}` : '';
      }
      if (outfit[side] !== undefined) f[wearField] = String(outfit[side] ?? '').trim();
      if (outfit[side] !== undefined || (isUp && (touched || outfit.stripHeadPrefix))) {
        const t = cleanTags([isUp && f[wearField] && !touched && !outfit.stripHeadPrefix ? headTags : '', f[wearField]]);
        f[wearField + '串'] = t ? `这是生图的${wearField}提示词：${t}` : '';
      }
    }
    if (sending && touched) f['头部DNA'] = String(f['头部DNA'] || '').replace(/[^;；{}\n]+\{none\}[;；]?\s*/gi, '').trim();
    return f;
  }

  function findRoleKey(name, formName = '') {
    if (entries[name]) return name;
    const keys = Object.keys(entries);
    if (formName) {
      return keys.find(k => { const p = parseForm(k); return p.base === name && p.form === formName; }) || '';
    }
    return keys.find(k => { const p = parseForm(k); return p.base === name && p.isCurrent && !p.isSealed; }) ||
      keys.find(k => { const p = parseForm(k); return p.base === name && !p.form && !p.isSealed; }) || '';
  }

  function getRole(name, formName = '') {
    const key = findRoleKey(name, formName);
    if (!key || !entries[key]) return null;
    const rec = entries[key], info = parseForm(key), slots = parseSlots(rec['头部DNA']);
    return {
      fullKey: key,
      baseName: info.base,
      formName: info.form,
      isLocked: Boolean(rec._locked),
      isForced: Boolean(rec._forceSend),
      fields: structuredClone(rec),
      headSlots: slots,
      parts: {
        fanwork: rec['同人标签'] || '',
        species: rec['物种'] || '',
        genderAge: rec['性别/年龄'] || '',
        alias: rec['别称'] || '',
        outfitDetails: rec['衣服小细节'] || '',
        roleProps: rec['角色道具'] || '',
        head: {
          slots,
          hairColor: cleanTags([slots['发色'], slots['发色细节']]),
          hairStyle: cleanTags([slots['当前发型'] || slots['主发型'], slots['前发/刘海'], slots['鬓发/侧发'], slots['顶部/后部特征'], slots['发饰/配饰']]),
          eyes: cleanTags([slots['瞳色'], slots['眼型'], slots['特殊瞳孔/巩膜']]),
          face: cleanTags(atlasGroups.face.map(k => slots[k])),
          marks: cleanTags(atlasGroups.marks.map(k => slots[k])),
        },
        body: { upper: rec['上半身DNA'] || '', lower: rec['下半身DNA'] || '' },
        outfit: { upper: rec['上半身服装'] || '', lower: rec['下半身服装'] || '' },
      },
    };
  }

  const api = {
    apiVersion: 1,
    getRole,
    listRoles: () => Object.keys(entries)
      .filter(k => !/\[非当前\]|\[永久封印\]/.test(k))
      .map(k => getRole(k))
      .filter(Boolean)
      .map(({ fullKey, baseName, formName, isLocked, isForced }) => ({ fullKey, baseName, formName, isLocked, isForced })),
    patchRoleParts(name, patch, { formName = '', createIfAbsent = false } = {}) {
      stats.patchRoleCalls++;
      let key = findRoleKey(name, formName);
      if (!key && !createIfAbsent) return { ok: false, reason: 'not_found' };
      if (!key) key = formName ? `${name}·${formName}[当前]` : name;
      const before = entries[key] || { '姓名': key, '本名': name };
      entries[key] = applyPatchToFields(before, patch, false);
      return { ok: true, fullKey: key, isLocked: false };
    },
    getScene: () => ({ ...sceneState }),
    patchScene(p = {}) {
      stats.patchSceneCalls++;
      if (sceneState.isLocked) return { ok: false, reason: 'locked' };
      if (p.env !== undefined) sceneState.env = String(p.env || '').trim();
      if (p.bgProps !== undefined) sceneState.bgProps = String(p.bgProps || '').trim();
      if (p.floorId !== undefined) sceneState.updatedFloorId = p.floorId;
      return { ok: true, ...sceneState };
    },
    registerBeforeSend(id, fn) { hooks.set(id, fn); },
    unregisterBeforeSend(id) { return hooks.delete(id); },
    switchActiveForm(baseName, targetForm) {
      for (const k of Object.keys(entries)) {
        const info = parseForm(k);
        if (info.base !== baseName || !info.form || info.isSealed) continue;
        const rec = entries[k];
        delete entries[k];
        const nextKey = `${baseName}·${info.form}[${info.form === targetForm ? '当前' : '非当前'}]`;
        rec['姓名'] = nextKey;
        entries[nextKey] = rec;
      }
    },
    simulateSend(roleNames, floorId) {
      const sendCtx = {
        kind: 'image_gen',
        floorId,
        scene: { ...sceneState },
        entries: roleNames.map(n => { const r = getRole(n); return r ? { ...r, patch: {} } : null; }).filter(Boolean),
      };
      for (const fn of hooks.values()) fn(sendCtx);
      const rendered = new Map();
      for (const ent of sendCtx.entries) {
        const baseRole = ent.overrideForm !== undefined ? getRole(ent.baseName, ent.overrideForm) : ent;
        rendered.set(ent.baseName, {
          entry: ent,
          appliedFields: applyPatchToFields(baseRole.fields, ent.patch, true),
        });
      }
      return { sendCtx, rendered };
    },
    entries,
    stats,
    hooks,
  };

  globalThis.Chatu8DNA = api;
  if (globalThis.window) globalThis.window.Chatu8DNA = api;
  t.after(() => {
    delete globalThis.Chatu8DNA;
    if (globalThis.window) delete globalThis.window.Chatu8DNA;
  });
  return api;
}

// ==================== 1. 性能与防卡死 ====================
test('1. 性能与防卡死：queryCastingCatalog 中途取消 < 15ms 退出，连续两次 renderPicker() 不重复触发 19,982 次 localeCompare', async t => {
  const { atlas, W, ctx, env } = fixture(t);
  const workCount = 19982;
  const bigPack = {
    volumes: ['大型测试包'],
    version: 'perf-v692',
    outfits: [],
    workMeta: Object.fromEntries(Array.from({ length: workCount }, (_, i) => [
      'work_' + i, ['game', '二次元手游', 10 + (i % 50), i === 0 ? '原神' : '作品' + i],
    ])),
    records: Array.from({ length: 20000 }, (_, i) => [
      '角色' + i, ['角色' + i], [], i < 32 ? body(i, '女', 'purple') : '', 0, 0, 'actor_' + i, 'work_' + (i % workCount), 'cid_' + i,
    ]),
  };
  atlas.buildIndex(bigPack);
  ctx.chat[1].mes = '{紫霞}(紫发少女)「你好」';

  // (a) queryCastingCatalog 被 cancelled() 中断时在 < 15ms 内极速退出
  let checks = 0;
  const t0 = performance.now();
  const res = await W.queryCastingCatalog({
    query: '原神',
    cancelled: () => (++checks >= 2),
  });
  const elapsed = performance.now() - t0;
  assert.equal(res.cancelled, true);
  assert.ok(elapsed < 15, `取消后的 queryCastingCatalog 必须在 15ms 内退出，实际 ${elapsed.toFixed(2)}ms`);

  // (b) 连续两次 renderPicker() 复用作品排序缓存，零重复 19,982 次 localeCompare
  await atlas.init();
  atlas.toggleModal();
  await atlas.WardrobeUI.openPickerDrawer('紫霞', 'catalog');
  const picker = env.doc.getElementById('fg_wardrobe_picker_dlg');
  assert.ok(picker);
  // 先预热一次作品分类与搜索缓存（模拟打开筛选池）
  W.listWorkCategories();
  W.searchWorksForCasting('');

  const origLocaleCompare = String.prototype.localeCompare;
  let compareCount = 0;
  String.prototype.localeCompare = function (...args) {
    compareCount++;
    return origLocaleCompare.apply(this, args);
  };
  try {
    atlas.WardrobeUI.renderPicker(true);
    atlas.WardrobeUI.renderPicker(true);
  } finally {
    String.prototype.localeCompare = origLocaleCompare;
  }
  assert.ok(compareCount < 50, `连续两次 renderPicker() 严禁重复触发 19,982 次 localeCompare，实际调用 ${compareCount} 次`);
});

// ==================== 2. 防瞎编硬闸门 ====================
test('2. 防瞎编硬闸门：角色不在 DNA、无角色卡/世界书原设命中且正文仅含「小王推门进来喊了一声。」时零建档零假角色', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  atlas.buildIndex(pack(12));
  ctx.characters[1] = {
    name: '苏晚',
    avatar: 'actor.png',
    description: '苏晚是银发金瞳的精灵少女，平日穿黑色学院西装外套与百褶裙。',
  };
  const dnaApi = installMockChatu8DnaV4210(t, ctx, {});

  const payload = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key,
    scanText: '「小王推门进来喊了一声。」',
  });
  assert.doesNotMatch(payload.entryText, /@need_look_save/);
  assert.doesNotMatch(payload.entryText, /@need_wardrobe_save/);
  assert.equal(dnaApi.getRole('小王'), null, 'DNA 库中严禁生成空白假角色');
  assert.equal(dnaApi.stats.patchRoleCalls, 0);
});

// ==================== 3. 有据角色一步直写 DNA 新版 v4.2.10 与总开关只读保护 ====================
test('3. 有据角色一步直写 DNA v4.2.10 与 wardrobeLockBaseWhenNoDna=false 时 100% 只读保护', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  atlas.buildIndex(pack(12));
  ctx.characters[1] = {
    name: '苏晚',
    avatar: 'actor.png',
    description: '苏晚是银发及腰、金瞳尖耳的精灵少女，眼角有一颗泪痣，身穿黑色学院西装外套、白衬衫与深灰百褶裙，系红领结。',
    data: {
      character_book: {
        entries: [
          { enabled: true, keys: ['林霜'], content: '林霜是黑长直蓝瞳高挑学姐，穿白色风衣与黑色长裤。' },
        ],
      },
    },
  };
  const dnaApi = installMockChatu8DnaV4210(t, ctx, {});
  atlas.WardrobeDnaBridge.getDnaApi();

  // (a) 开启总开关时：命中原设摘录 -> 一步直写 DNA 新版 v4.2.10 -> 下一楼世界书自动静默
  const p1 = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key,
    scanText: '{苏晚}「早上好。」',
    targetFloorId: 2,
  });
  assert.match(p1.entryText, /【🧬待建外貌档】苏晚 @need_look_save=1 @need_wardrobe_save=base/);
  assert.match(p1.entryText, /【📖原设摘录：.*银发及腰.*】/);

  const applyRes = await W.parseAndApplyWardrobeSave(saveXml([
    '@look|苏晚|silver hair; very long hair, pointy ears; golden eyes; sharp eyes; mole under eye; 1girl, medium breasts, slender waist; long legs',
    '@save|苏晚|base|black school blazer, white shirt; dark grey pleated skirt, black thighhighs; red ribbon tie, gold brooch',
  ].join('\n')), key, null, null, null, { floorId: 2 });
  assert.equal(applyRes.applied, true);

  const suwanDna = dnaApi.getRole('苏晚');
  assert.ok(suwanDna, '苏晚必须一步自动写入 DNA 档案库');
  assert.equal(suwanDna.parts.species, '精灵');
  assert.equal(suwanDna.parts.genderAge, '女');
  assert.equal(suwanDna.headSlots['发色'], 'silver hair');
  assert.equal(suwanDna.headSlots['主发型'], 'very long hair, pointy ears');
  assert.equal(suwanDna.headSlots['瞳色'], 'golden eyes');
  assert.equal(suwanDna.headSlots['永久面部标记及位置'], 'mole under eye');
  assert.equal(suwanDna.parts.body.upper, '1girl, medium breasts, slender waist');
  assert.equal(suwanDna.parts.body.lower, 'long legs');
  assert.equal(suwanDna.parts.outfit.upper, 'black school blazer, white shirt');
  assert.equal(suwanDna.parts.outfit.lower, 'dark grey pleated skirt, black thighhighs');
  assert.equal(suwanDna.parts.outfitDetails, 'red ribbon tie, gold brooch');

  const pNext = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key,
    scanText: '{苏晚}「我们走吧。」',
    targetFloorId: 3,
  });
  assert.equal(pNext.entryText, '', '角色已在 DNA 且日常正常穿时，世界书接力条必须完全静默零重复 Token');

  // (b) 关闭 wardrobeLockBaseWhenNoDna = false：不下发建档指令，对 DNA 保持 100% 纯只读；但二游皮肤与内衣走光衣架照常可用
  W.updateConfig({ wardrobeLockBaseWhenNoDna: false });
  const callsBeforeReadOnly = dnaApi.stats.patchRoleCalls + dnaApi.stats.patchSceneCalls;

  const pReadOnly = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key,
    scanText: '{林霜}「借过一下。」{苏晚}「学姐早。」',
    targetFloorId: 4,
  });
  assert.doesNotMatch(pReadOnly.entryText, /@need_look_save/);
  assert.doesNotMatch(pReadOnly.entryText, /@need_wardrobe_save=base/);

  await W.parseAndApplyWardrobeSave(saveXml([
    '@look|林霜|black hair; long straight hair; blue eyes; calm face; none; 1girl, tall; slender legs',
    '@save|林霜|base|white trench coat; black trousers; leather belt',
    '@scene|school hallway, morning light',
    '@prop|苏晚|textbook in hand',
  ].join('\n')), key, null, null, null, { floorId: 4 });
  assert.equal(dnaApi.getRole('林霜'), null, '关闭总开关时严禁向 DNA 新建角色');
  assert.equal(dnaApi.stats.patchRoleCalls + dnaApi.stats.patchSceneCalls, callsBeforeReadOnly, '关闭总开关时对 DNA 必须 100% 零写操作');

  // 切换到 lingerie_peek / theme:maid 照常下发待定妆并经由 registerBeforeSend 临时注入
  const pPeek = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key,
    scanText: '{苏晚}「换套造型。」',
    globalWardrobeMode: '内衣走光',
    globalWardrobeGender: '男女全员',
    targetFloorId: 4,
  });
  assert.match(pPeek.entryText, /@need_wardrobe_save=lingerie_peek/);
  await W.parseAndApplyWardrobeSave(saveXml(
    '@save|苏晚|lingerie_peek|cropped unbuttoned black blazer, silver lace bra peek; high-slit micro grey skirt, garter straps; red ribbon tie'
  ), key, null, null, null, { floorId: 4 });
  assert.equal(dnaApi.stats.patchRoleCalls + dnaApi.stats.patchSceneCalls, callsBeforeReadOnly, '收集临时走光衣架亦不得改写 DNA');

  const store = await W.loadChatStore(key);
  store.globalHangerMode = 'lingerie_peek';
  store.globalWardrobeGender = '男女全员';
  await W.saveChatStore(store);
  const sent = dnaApi.simulateSend(['苏晚'], 4);
  assert.equal(sent.rendered.get('苏晚').entry.patch.outfit.upper, 'cropped unbuttoned black blazer, silver lace bra peek');
  assert.equal(dnaApi.getRole('苏晚').parts.outfit.upper, 'black school blazer, white shirt', 'DNA 持久日常服保持原样');
});

// ==================== 4. 多衣架 3 段秒切与 20 款男女双字典精准单选 ====================
test('4. 多衣架 3 段秒切与 20 款男女双字典精准单选：男角物理零女裙黑丝词，多套皮肤秒切零重抽不覆盖 DNA 日常服', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  atlas.buildIndex(pack(12));
  const T = atlas.WardrobeThemes;

  // (a) 全部 20 款主题必须同时具备非空 female 与 male 分支
  assert.equal(T.BUILTIN_THEME_KEYS.length, 20);
  for (const hk of T.BUILTIN_THEME_KEYS) {
    const rec = T.THEME_RECIPES[hk];
    assert.ok(rec && rec.label && rec.female?.length > 15 && rec.male?.length > 15, `${hk} 必须具备完整男女双分支配方`);
  }

  const dnaApi = installMockChatu8DnaV4210(t, ctx, {
    陆沉: {
      '姓名': '陆沉', '本名': '陆沉', '性别/年龄': '男/24', '物种': '人类',
      '头部DNA': '发色{black hair}; 主发型{short hair}; 瞳色{grey eyes}',
      '上半身DNA': '1boy, broad shoulders, muscular chest', '下半身DNA': 'long legs',
      '上半身服装': 'black suit jacket, white dress shirt', '下半身服装': 'black slacks, leather shoes', '衣服小细节': 'silver tie clip',
    },
    苏晚: {
      '姓名': '苏晚', '本名': '苏晚', '性别/年龄': '女/19', '物种': '人类',
      '头部DNA': '发色{silver hair}; 主发型{long hair}; 瞳色{golden eyes}',
      '上半身DNA': '1girl, medium breasts', '下半身DNA': 'long legs',
      '上半身服装': 'navy cardigan, white blouse', '下半身服装': 'pleated skirt, loafers', '衣服小细节': 'pearl hairpin',
    },
  });

  // (b) 男角点选 theme:nun / theme:bunny / theme:qipao / theme:jk 仅下发 male 配方，零女裙/丝袜词
  for (const maleTheme of ['theme:nun', 'theme:bunny', 'theme:qipao', 'theme:jk']) {
    const store = await W.loadChatStore(key);
    (store.roles.陆沉 ||= W.createRole({ genderHint: '男' })).outfitOverride = maleTheme;
    await W.saveChatStore(store);
    const relay = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{陆沉}「到了。」', targetFloorId: 2 });
    assert.match(relay.entryText, new RegExp(`@need_wardrobe_save=${maleTheme}`));
    assert.doesNotMatch(relay.entryText, /女角：|比基尼|兔女郎连体|百褶短裙|连裤袜|黑丝|吊带袜|女裙|抹胸/);
  }

  // (c) 苏晚收集 theme:race_queen、theme:ol、lingerie_peek 三套 3 段衣架，来回秒切零重抽且不污染 DNA 日常服
  await W.parseAndApplyWardrobeSave(saveXml([
    '@save|苏晚|theme:race_queen|silver cropped racing jacket, glossy bikini top; white micro shorts, knee-high racing boots; sponsor visor, choker',
    '@save|苏晚|theme:ol|fitted charcoal blazer, satin blouse; high-waist pencil skirt, black pantyhose, stilettos; pearl hairpin, id badge',
    '@save|苏晚|lingerie_peek|unbuttoned cropped navy cardigan, silver lace bralette peek; low-rise micro skirt, thigh garter; pearl hairpin',
  ].join('\n')), key, null, null, null, { floorId: 3 });

  for (const [targetKey, expectedUpper, expectedDetails] of [
    ['theme:race_queen', 'silver cropped racing jacket, glossy bikini top', 'sponsor visor, choker'],
    ['theme:ol', 'fitted charcoal blazer, satin blouse', 'pearl hairpin, id badge'],
    ['lingerie_peek', 'unbuttoned cropped navy cardigan, silver lace bralette peek', 'pearl hairpin'],
    ['theme:race_queen', 'silver cropped racing jacket, glossy bikini top', 'sponsor visor, choker'],
  ]) {
    const st = await W.loadChatStore(key);
    st.roles.苏晚.outfitOverride = targetKey;
    await W.saveChatStore(st);
    const relay = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{苏晚}「看这套。」', targetFloorId: 4 });
    assert.doesNotMatch(relay.entryText, /@need_wardrobe_save/, `已收集衣架 ${targetKey} 秒切时不得重新触发定妆`);
    const sent = dnaApi.simulateSend(['苏晚'], 4);
    const patch = sent.rendered.get('苏晚').entry.patch;
    assert.equal(patch.outfit.upper, expectedUpper);
    assert.equal(patch.outfitDetails, expectedDetails);
  }
  assert.equal(dnaApi.getRole('苏晚').parts.outfit.upper, 'navy cardigan, white blouse', '持久 DNA 日常服绝不被皮肤覆盖');
});

// ==================== 5. 套皮留身换头 3 开关 + 禁 1.0:: :: 冗余包裹 ====================
test('5. 套皮留身换头 3 开关 + 满权重禁 1.0:: :: 包裹：仅开🎨发色留原创时精准剥五官/旧发瞳并保 1.2::原创发色::、虎牙与上下半身', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  atlas.buildIndex(humanPack(12));

  // (a) 满权重 1.0 直接输出纯净裸标签 ctag, wtag（无 1.0:: ::），手选 < 1.0 保留权重语法
  const castDefaultPlan = W.buildFacePlan({ identityMode: 'oc', faceWeight: 0 }, {}, {
    cid: 'cid_1', ctag: 'actor_1', wtag: 'work_0', tags: 'purple_hair, blue_eyes, kimono',
  });
  assert.equal(castDefaultPlan.positive, 'actor_1, work_0, alternate costume, blue eyes, purple hair');
  assert.doesNotMatch(castDefaultPlan.positive, /1\.0::/);

  const cast085Plan = W.buildFacePlan({ identityMode: 'oc', faceWeight: 0.85 }, {}, {
    cid: 'cid_1', ctag: 'actor_1', wtag: 'work_0', tags: 'purple_hair, blue_eyes, kimono',
  });
  assert.equal(cast085Plan.positive, '0.85::actor_1, work_0::, alternate costume, blue eyes, purple hair');

  const canonPlan = W.buildFacePlan({ identityMode: 'fanwork' }, {}, {
    cid: 'cid_0', ctag: 'actor_0', wtag: 'work_0', tags: 'purple_hair, blue_eyes',
  });
  assert.equal(canonPlan.positive, 'actor_0, work_0');
  assert.doesNotMatch(canonPlan.positive, /1\.0::/);

  // (b) registerBeforeSend 留身换头 3 开关实测（仅开启 keepOcHairColor: true）
  const dnaApi = installMockChatu8DnaV4210(t, ctx, {
    白璃: {
      '姓名': '白璃', '本名': '白璃', '性别/年龄': '女/18', '物种': '人类', '同人标签': '无',
      '头部DNA': '发色{silver hair}; 发色细节{gradient hair}; 主发型{twintails}; 前发/刘海{blunt bangs}; 瞳色{golden eyes}; 眼型{tareme}; 脸型{round face}; 睫毛{long eyelashes}; 唇型{plump lips}; 永久面部标记及位置{skin fang}',
      '上半身DNA': '1girl, medium breasts, narrow waist',
      '下半身DNA': 'wide hips, thick thighs',
      '上半身服装': 'white sailor shirt',
      '上半身服装串': '这是生图的上半身服装提示词：silver hair, twintails, golden eyes, round face, skin fang, white sailor shirt',
      '下半身服装': 'navy pleated skirt',
      '衣服小细节': 'red neckerchief',
    },
  });

  await W.bindRoleSkin('白璃', {
    primaryCid: 'cid_1',
    identityMode: 'oc',
    keepOcHairColor: true,
    keepOcHairStyle: false,
    keepOcEyes: false,
  }, key);

  const { rendered } = dnaApi.simulateSend(['白璃'], 2);
  const { entry, appliedFields } = rendered.get('白璃');
  assert.equal(entry.patch.fanwork, '[🎭皮套已锁定] actor_1, work_0, alternate costume');
  assert.doesNotMatch(entry.patch.fanwork, /保留原创:|silver hair|purple hair|blue eyes/i);
  assert.equal(entry.patch.outfit.stripHeadPrefix, true);
  assert.match(appliedFields['头部DNA'], /发色\{1\.2::silver hair, gradient hair::\}/);
  assert.match(appliedFields['头部DNA'], /永久面部标记及位置\{skin fang\}/);
  assert.doesNotMatch(appliedFields['头部DNA'], /round face|long eyelashes|plump lips|twintails|blunt bangs|golden eyes|tareme/);
  assert.equal(appliedFields['上半身DNA'], '1girl, medium breasts, narrow waist');
  assert.equal(appliedFields['下半身DNA'], 'wide hips, thick thighs');
  assert.equal(appliedFields['上半身服装串'], '这是生图的上半身服装提示词：white sailor shirt', '上半身服装串旧头部前缀必须被剥净');
});

// ==================== 6. 三态楼层快照与历史形态回放 ====================
test('6. 三态楼层快照与历史形态回放：推进、同楼锁色、次楼保留道具、跨旧楼 overrideForm 只读回放零污染最新 DNA', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  atlas.buildIndex(pack(12));
  const growTo = fl => { while (ctx.chat.length <= fl) ctx.chat.push({ mes: `第${ctx.chat.length}楼剧情`, is_user: false }); };
  growTo(5);

  const dnaApi = installMockChatu8DnaV4210(t, ctx, {
    '白璃·日常[当前]': {
      '姓名': '白璃·日常[当前]', '本名': '白璃', '性别/年龄': '女/18', '物种': '人类',
      '头部DNA': '发色{black hair}; 主发型{long hair}; 瞳色{brown eyes}',
      '上半身DNA': '1girl, slender', '下半身DNA': 'long legs',
      '上半身服装': 'white sailor shirt', '下半身服装': 'navy pleated skirt', '衣服小细节': 'red ribbon',
    },
    '白璃·觉醒[非当前]': {
      '姓名': '白璃·觉醒[非当前]', '本名': '白璃', '性别/年龄': '女/18', '物种': '魔族',
      '头部DNA': '发色{white hair}; 主发型{very long floating hair}; 瞳色{crimson slit eyes}; 非人部位{black demon horns}',
      '上半身DNA': '1girl, glowing markings', '下半身DNA': 'long legs',
      '上半身服装': 'obsidian battle bodice', '下半身服装': 'armored thighhighs', '衣服小细节': 'abyssal crown',
    },
  });

  // 第 5 楼：教室 + 校服 + 日常形态
  await W.parseAndApplyWardrobeSave(saveXml([
    '@scene|sunlit classroom, wooden desks, chalkboard',
    '@save|白璃|base|white sailor shirt; navy pleated skirt, white socks; red ribbon',
  ].join('\n')), key, null, null, null, { floorId: 5 });

  // 第 10 楼：切觉醒形态 + 改装车间 + 赛车女郎衣架 + 手持粉色纸条
  growTo(10);
  dnaApi.switchActiveForm('白璃', '觉醒');
  const st10 = await W.loadChatStore(key);
  (st10.roles.白璃 ||= W.createRole()).outfitOverride = 'theme:race_queen';
  await W.saveChatStore(st10);
  await W.parseAndApplyWardrobeSave(saveXml([
    '@scene|neon garage workshop, racing pit',
    '@save|白璃|theme:race_queen|cropped racing jacket, bikini top; glossy shorts, white boots; sponsor visor',
    '@prop|白璃|folded pink paper note in hand',
  ].join('\n')), key, null, null, null, { floorId: 10 });
  assert.equal(dnaApi.getRole('白璃').parts.roleProps, 'folded pink paper note in hand');

  // (a) 同楼重 Roll 第 10 楼（最新活跃快照楼层 10，chat 停在 10 楼）
  const plan10 = W.resolveFloorContinuityPlan(key, 10);
  assert.equal(plan10.modeState, 'same_floor_reroll');
  assert.equal(plan10.scenePrompt, 'neon garage workshop, racing pit');
  assert.equal(plan10.roles.白璃.hangerKey, 'theme:race_queen');
  assert.equal(plan10.roles.白璃.lockedHanger.upper, 'cropped racing jacket, bikini top');
  assert.equal(plan10.roles.白璃.propPrompt, 'folded pink paper note in hand');

  // (b) 第 11 楼是用户消息，第 12 楼是第一个后续有效 AI 楼层。未出场不误清。
  ctx.chat.push({ mes: '用户发言', is_user: true }, { mes: '第12楼新剧情', is_user: false });
  await W.parseAndApplyWardrobeSave(saveXml(
    '@scene|rooftop night breeze, city lights'
  ), key, null, null, null, { floorId: 12 });
  assert.equal((await W.loadChatStore(key)).roles.白璃.lastPropPrompt, 'folded pink paper note in hand');
  assert.equal(W.resolveFloorContinuityPlan(key, 12).roles.白璃.propPrompt, 'folded pink paper note in hand');

  // (c) 跨旧楼回溯重 Roll 第 5 楼：只读注入日常形态和教室，衣服尊重刚切换的赛车模式，0 次写入污染最新 DNA
  const writeCountBeforeHist = dnaApi.stats.patchRoleCalls + dnaApi.stats.patchSceneCalls;
  const plan5 = W.resolveFloorContinuityPlan(key, 5);
  assert.equal(plan5.modeState, 'historical_reroll');
  assert.equal(plan5.scenePrompt, 'sunlit classroom, wooden desks, chalkboard');
  assert.equal(plan5.activeDnaForms.白璃, '日常');

  const histSend = dnaApi.simulateSend(['白璃'], 5);
  assert.equal(histSend.sendCtx.scene.env, 'sunlit classroom, wooden desks, chalkboard');
  const histEntry = histSend.rendered.get('白璃').entry;
  assert.equal(histEntry.overrideForm, '日常');
  assert.equal(plan5.roles.白璃.effectiveMode, 'theme:race_queen');
  assert.equal(histEntry.patch.outfit.upper, 'cropped racing jacket, bikini top');
  assert.equal(histEntry.patch.roleProps, '');

  // 即使旧楼重画回传 <wardrobe_save>，也只改 floorSnapshots[5]，绝不调用 patchRoleParts / patchScene 污染第 12 楼最新档案
  await W.parseAndApplyWardrobeSave(saveXml([
    '@scene|sunlit classroom, afternoon orange light',
    '@save|白璃|base|white sailor shirt, cardigan; navy pleated skirt; red ribbon',
  ].join('\n')), key, null, null, null, { floorId: 5 });
  assert.equal(dnaApi.stats.patchRoleCalls + dnaApi.stats.patchSceneCalls, writeCountBeforeHist, '历史旧楼回包严禁改写最新 DNA 持久档案');
  assert.equal(dnaApi.getRole('白璃').formName, '觉醒');
  assert.equal(dnaApi.getScene().env, 'rooftop night breeze, city lights');
});

// ==================== 7. 手札与推文格式容错 + 兜底挂载 ====================
test('7. 手札与推文格式容错 + 兜底挂载：多行 @p1|、列表符、未闭合标签 100% 解析；带说明 <size> 与词汇替换后同楼按序挂载', async t => {
  const { atlas, ctx, env } = fixture(t);
  const P = atlas.Chatu8SnsProtocol;

  // (a) 多行 @p1|、- @cover|、未闭合 </folio_note> 直碰 </image> 100% 解析成功
  const rawXml = `<images>
<image>
<size>832×1216 (竖图)</size>
<prompts>
<scene_composition>quiet library, rain outside window</scene_composition>
<character_1><prompt>1girl, dark blue hair, reading book</prompt><centers>(0.5,0.5)</centers></character_1>
<folio_note>
- @cover|classic|NOTE-01|雨夜馆藏|借书卡背面的字|沈清禾
- @p1|第一行手写批注
第二行无前缀跨行续接
第三行依旧完整保留
- @sign|勿折书角|沈清禾|阅览室
</image>
<image>
<size>1216×832 (横图)</size>
<prompts>
<scene_composition>cafe table, latte art</scene_composition>
<character_1><prompt>1girl, smiling, holding cup</prompt><centers>(0.5,0.5)</centers></character_1>
</prompts>
<sns_replies>
@poster|清禾|@qinghe|v|刚刚|♡ 520
@reply|同桌|@desk|-|1分钟前|@qinghe|被我抓到摸鱼了|♡ 18
</sns_replies>
</image>
</images>`;

  const blocks = P.extractChatu8ImageBlocks(rawXml);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].folio?.title, '借书卡背面的字');
  assert.match(blocks[0].folio?.letterParas?.[0] || '', /第一行手写批注\n第二行无前缀跨行续接\n第三行依旧完整保留/);
  assert.equal(blocks[1].sns?.poster?.name, '清禾');

  // (b) 挂载实测：第 1 张含 <size>832×1216 (竖图)</size> 走 looseDigest 命中；第 2 张按钮 data-link 被词汇替换篡改后走同楼 sourceIndex 保底 100% 挂载
  const listeners = new Map();
  ctx.eventSource = {
    on(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, new Set()); listeners.get(ev).add(fn); },
    removeListener(ev, fn) { listeners.get(ev)?.delete(fn); },
    emit(ev, payload) { for (const fn of [...(listeners.get(ev) || [])]) fn(payload); },
  };
  ctx.eventTypes = { CHAT_CHANGED: 'chat_id_changed', CHARACTER_MESSAGE_RENDERED: 'character_message_rendered', MESSAGE_SWIPED: 'message_swiped' };
  ctx.chat = [{ name: 'Char', mes: '雨夜图书馆与咖啡馆。', swipe_id: 0, extra: {}, swipe_info: [{ extra: {} }] }];
  ctx.characterId = 1;
  ctx.saveChat = async () => {};

  const chatEl = env.makeEl('div');
  chatEl.id = 'chat';
  env.doc.body.appendChild(chatEl);
  const mesEl = env.makeEl('div');
  mesEl.classList.add('mes');
  mesEl.setAttribute('mesid', '0');

  const mkImgPair = (linkText) => {
    const btn = env.makeEl('button');
    btn.classList.add('image-tag-button');
    btn.dataset.link = linkText;
    btn.dataset.requestId = 'req_mount_7';
    const span = env.makeEl('span');
    span.classList.add('st-chatu8-image-span');
    span.dataset.requestId = 'req_mount_7';
    const container = env.makeEl('div');
    container.classList.add('st-chatu8-image-container');
    const img = env.makeEl('img');
    img.src = 'data:image/png;base64,AAA';
    img.complete = true;
    img.naturalWidth = 832;
    img.naturalHeight = 1216;
    container.appendChild(img);
    span.appendChild(container);
    mesEl.appendChild(btn);
    mesEl.appendChild(span);
    return { container, img };
  };

  // 图 1：智绘姬标准化为 832x1216（与原 XML 832×1216 (竖图) 通过 looseDigest 一致匹配）
  const pair1 = mkImgPair('Scene Composition:quiet library, rain outside window,832x1216;Character 1 Prompt:1girl, dark blue hair, reading book|centers:(0.5,0.5);');
  // 图 2：模拟智绘姬开启生图词汇替换后把画师串/质量词与 tag 全部改写，导致 digest 变化，靠同楼 sourceIndex 兜底精准挂载
  const pair2 = mkImgPair('Scene Composition:masterpiece, best_quality, replaced_artist_style, completely_rewritten_cafe_tags,1216x832;Character 1 Prompt:rewritten_girl_tags|centers:(0.5,0.5);');
  chatEl.appendChild(mesEl);

  atlas.Chatu8SnsRuntime.start();
  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_mount_7' });
  ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'req_mount_7', success: true, data: { reply: rawXml } });
  assert.equal(atlas.Chatu8SnsRuntime.resolveAndMountImg(pair1.img), true);
  assert.equal(atlas.Chatu8SnsRuntime.resolveAndMountImg(pair2.img), true);

  assert.equal(pair1.container.classList.contains('fg-folio-bound'), true, '带说明 <size> 的手札图片必须 100% 挂载成功');
  assert.equal(pair2.container.classList.contains('fg-sns-bound'), true, '经过词汇替换改写 data-link 的推文图片必须按同楼序号 100% 兜底挂载成功');
});

// ==================== 8. 无框原画 + 🐦动态推文帖同轮自由混排 ====================
test('8. 无框原画 + 🐦动态推文帖同轮自由混排：双核 22 第 5 档内衣走光 + 原画/拍立得/推文 7 张 4:3 配额与 tweet⊗folio 唯一互斥', async t => {
  const { click, B, D: core, pane, preset } = await mounted(t, 22);

  // 顺带验证双核 22 第 5 档服装演出 🎀 内衣走光
  click('wardrobeMode', '内衣走光');
  assert.equal(B.capture().wardrobeMode, '内衣走光');

  // 单格_轮换 + sBase:true + ['polaroid', 'tweet'] + 4:3 + 7 张
  const mixPref = { ...core.defaultMixPref(22), sBase: true, sCarriers: ['polaroid', 'tweet'], sRatio: '4:3' };
  assert.equal(core.isValidTweetMix(mixPref, 22), true);
  const mixRes = core.buildMixVariablesAndPreview(7, mixPref, 22);
  assert.match(mixRes.vars['单格轮换配比说明'], /4 张【纯净无框原画】(?:主力底盘)? \+ 3 张/);

  const protoVars = core.buildSingleProtocolVars(mixPref, '开', '单格_轮换', '双格手札', 22);
  const proto = protoVars.单格轮换前端附加协议;
  assert.equal(proto.trimStart().startsWith('<!--'), false, '激活态前端协议严禁被 HTML 注释包裹');
  assert.ok(proto.includes('<sns_replies>') && proto.includes('@poster|') && proto.includes('@reply|'));
  assert.ok(proto.includes('严禁拆左上Q版头像槽'));

  // UI 点击交互验证：点亮原画 + polaroid + tweet，再点 folio 仅替下 tweet 保留 sBase 与 polaroid
  click('mode', '单格_轮换');
  click('bubble');
  const mixBtn = val => pane.querySelectorAll('[data-dir-action]').find(b => b.dataset.dirAction === 'mix' && b.dataset.dirValue === val && b.dataset.dirScope === 's');
  click(mixBtn('plain'));
  click(mixBtn('polaroid'));
  click(mixBtn('tweet'));
  assert.equal(B.capture().mix.sBase, true);
  assert.deepEqual(B.capture().mix.sCarriers, ['polaroid', 'tweet']);
  assert.deepEqual(core.inspect(preset.entries).state.custom, [], '原画+推文+拍立得混排时 custom 必须为空（零自定义误报）');

  click(mixBtn('folio'));
  const afterFolio = B.capture();
  assert.equal(afterFolio.mix.sBase, true);
  assert.deepEqual(afterFolio.mix.sCarriers, ['polaroid', 'folio']);
  assert.ok(preset.entries.find(e => e.id === 'center').content.includes('<folio_note>'));
});

// ==================== 9. 换衣自动联动重改 & 形态外貌大变自动脱皮 ====================
test('9. 换衣自动联动重改 & 形态外貌大变自动脱皮：内衣走光下新角色双存干净 base、老角色换衣同步更新、觉醒白发长角自动脱皮切回恢复', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  atlas.buildIndex(humanPack(12));
  ctx.characters[1] = {
    name: '叶芷',
    avatar: 'actor.png',
    description: '叶芷是金发碧眼的学院剑士少女，身穿白色剑道衬衫与深蓝短裙，发间系蓝丝带。',
  };
  const dnaApi = installMockChatu8DnaV4210(t, ctx, {
    '白璃·日常[当前]': {
      '姓名': '白璃·日常[当前]', '本名': '白璃', '性别/年龄': '女/18', '物种': '人类',
      '头部DNA': '发色{purple hair}; 主发型{long hair}; 瞳色{blue eyes}',
      '上半身DNA': '1girl, slender', '下半身DNA': 'long legs',
      '上半身服装': 'school shirt', '下半身服装': 'pleated skirt',
    },
    '白璃·觉醒[非当前]': {
      '姓名': '白璃·觉醒[非当前]', '本名': '白璃', '性别/年龄': '女/18', '物种': '魔族',
      '头部DNA': '发色{white hair}; 主发型{floating hair}; 瞳色{red slit eyes}; 非人部位{demon horns}',
      '上半身DNA': '1girl, slender', '下半身DNA': 'long legs',
      '上半身服装': 'dark armor', '下半身服装': 'armored boots',
    },
  });

  // (a) 全局开「🎀 内衣走光」时新角色叶芷出场：同轮回传 @look + @save(base) + @save(lingerie_peek)
  const st = await W.loadChatStore(key);
  st.globalHangerMode = 'lingerie_peek';
  st.globalWardrobeGender = '男女全员';
  await W.saveChatStore(st);

  const relayNew = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key,
    scanText: '{叶芷}「请多指教！」',
    targetFloorId: 2,
  });
  assert.match(relayNew.entryText, /@need_look_save=1 @need_wardrobe_save=base/);
  assert.match(relayNew.entryText, /@need_wardrobe_save=lingerie_peek/);

  await W.parseAndApplyWardrobeSave(saveXml([
    '@look|叶芷|blonde hair; long ponytail; green eyes; confident face; none; 1girl, athletic, medium breasts; toned legs',
    '@save|叶芷|base|white kendo shirt; navy pleated skirt, knee socks; blue hair ribbon',
    '@save|叶芷|lingerie_peek|cropped open white kendo shirt, blue lace bra peek; high-slit micro navy skirt, thigh garter; blue hair ribbon',
  ].join('\n')), key, null, null, null, { floorId: 2 });

  assert.equal(dnaApi.getRole('叶芷').parts.outfit.upper, 'white kendo shirt', 'DNA 档案库必须落盘干净原装 base 而非走光改衣');
  assert.equal((await W.loadChatStore(key)).roles.叶芷.hangers.lingerie_peek.upper, 'cropped open white kendo shirt, blue lace bra peek');

  // (b) 老角色叶芷在剧情里换新日常服：同时更新 DNA base 与走光衣架（若仅更新 base 则自动标脏走光衣架）
  await W.parseAndApplyWardrobeSave(saveXml([
    '@save|叶芷|base|black turtleneck sweater; charcoal slacks, ankle boots; silver necklace',
    '@save|叶芷|lingerie_peek|cutout cropped black turtleneck, black lace bralette peek; low-rise black shorts, garter straps; silver necklace',
  ].join('\n')), key, null, null, null, { floorId: 3 });
  assert.equal(dnaApi.getRole('叶芷').parts.outfit.upper, 'black turtleneck sweater');
  assert.equal((await W.loadChatStore(key)).roles.叶芷.hangers.lingerie_peek.upper, 'cutout cropped black turtleneck, black lace bralette peek');

  // (c) 已绑同人皮套角色「白璃」从日常形态变身为白发长角觉醒形态 -> 自动暂停同人皮套；切回日常形态自动恢复
  await W.bindRoleSkin('白璃', { primaryCid: 'cid_1', identityMode: 'oc' }, key);
  const sendNormal = dnaApi.simulateSend(['白璃'], 3);
  assert.match(sendNormal.rendered.get('白璃').entry.patch.fanwork, /^\[🎭皮套已锁定\] actor_1, work_0, alternate costume/);

  dnaApi.switchActiveForm('白璃', '觉醒');
  const sendAwakened = dnaApi.simulateSend(['白璃'], 4);
  assert.equal(sendAwakened.rendered.get('白璃').entry.patch.fanwork, undefined, '觉醒形态发色/瞳色/物种大变时必须自动暂停旧皮套');
  assert.match(sendAwakened.rendered.get('白璃').appliedFields['头部DNA'], /white hair/);
  assert.match(sendAwakened.rendered.get('白璃').appliedFields['头部DNA'], /demon horns/);

  dnaApi.switchActiveForm('白璃', '日常');
  const sendResumed = dnaApi.simulateSend(['白璃'], 5);
  assert.match(sendResumed.rendered.get('白璃').entry.patch.fanwork, /^\[🎭皮套已锁定\] actor_1, work_0, alternate costume/, '切回原绑定日常形态后必须自动恢复皮套');
});

// ==================== 10. 无 DNA 纯独立模式全量对等 ====================
test('10. 无 DNA 纯独立模式全量对等：window.Chatu8DNA 为空时 7 部位素体、3 开关裁剪、多衣架秒切与换装标脏、道具生命周期、40 楼快照全闭环', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  delete globalThis.Chatu8DNA;
  if (globalThis.window) delete globalThis.window.Chatu8DNA;
  delete ctx.extensionSettings['st-chatu8-dna'];
  atlas.buildIndex(humanPack(12));
  const growChatTo = fl => { while (ctx.chat.length <= fl) ctx.chat.push({ mes: `独立模式第${ctx.chat.length}楼`, is_user: false }); };
  growChatTo(6);
  ctx.characters[1] = {
    name: '楚瑶',
    avatar: 'actor.png',
    description: '楚瑶是粉发金瞳、有小虎牙的元气少女，平日穿米色针织开衫与格子短裙。',
  };

  assert.equal(atlas.WardrobeDnaBridge.getDnaApi(), null);

  // (a) 首次出场本地 7 部位 @look + 3 段 @save(base) + @scene + @prop 一步闭环
  const p1 = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{楚瑶}「出发啦！」', targetFloorId: 6 });
  assert.match(p1.entryText, /【🧬待建外貌档】楚瑶 @need_look_save=1 @need_wardrobe_save=base/);

  await W.parseAndApplyWardrobeSave(saveXml([
    '@look|楚瑶|pink hair; side ponytail; golden eyes; cheerful face; skin fang; 1girl, medium breasts; shapely legs',
    '@save|楚瑶|base|cream knit cardigan, white camisole; plaid skirt, ankle socks; strawberry hairpin',
    '@save|楚瑶|lingerie_peek|unbuttoned cropped cream cardigan, pink lace bra peek; micro plaid skirt, garter belt; strawberry hairpin',
    '@save|楚瑶|theme:maid|pink frilly maid bodice, white apron; layered petticoat skirt, white thighhighs; maid headband, bell choker',
    '@prop|楚瑶|strawberry crepe in hand',
    '@scene|shopping arcade, warm afternoon light',
  ].join('\n')), key, null, null, null, { floorId: 6 });

  // (b) 绑皮套 + 开启 keepOcHairColor: true 时，世界书【🧬外貌已锁定】精准裁剪五官与旧发瞳，仅保留 1.2::pink hair::、skin fang 与上下半身
  await W.bindRoleSkin('楚瑶', { primaryCid: 'cid_1', identityMode: 'oc', keepOcHairColor: true, keepOcHairStyle: false, keepOcEyes: false }, key);
  const p2 = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{楚瑶}「好吃！」', targetFloorId: 6 });
  assert.match(p2.entryText, /\[🎭皮套已锁定\] actor_1, work_0, alternate costume/);
  assert.match(p2.entryText, /【🧬外貌已锁定】1\.2::pink hair::, skin fang, 1girl, medium breasts, shapely legs/);
  assert.doesNotMatch(p2.entryText, /side ponytail|golden eyes|cheerful face/);
  assert.match(p2.entryText, /\[👗衣柜已锁定\(base\)\] cream knit cardigan, white camisole; plaid skirt, ankle socks; strawberry hairpin/);
  assert.match(p2.entryText, /【🎒道具场记】strawberry crepe in hand/);
  assert.match(p2.entryText, /【🏞️场景场记】shopping arcade, warm afternoon light/);

  // (c) 秒切 theme:maid 零重抽；随后日常 base 换新衣自动把 lingerie_peek 标脏，且跨楼无道具时自动清空 @prop
  let st = await W.loadChatStore(key);
  st.roles.楚瑶.outfitOverride = 'theme:maid';
  await W.saveChatStore(st);
  growChatTo(7);
  const pMaid = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{楚瑶}「欢迎光临！」', targetFloorId: 7 });
  assert.match(pMaid.entryText, /\[👗衣柜已锁定\(theme:maid\)\] pink frilly maid bodice, white apron/);

  growChatTo(10);
  await W.parseAndApplyWardrobeSave(saveXml([
    '@save|楚瑶|base|navy winter coat, scarf; black pleated skirt, tights; beret',
    '@scene|snowy station platform, evening',
  ].join('\n')), key, null, null, null, { floorId: 10 });
  st = await W.loadChatStore(key);
  assert.equal(st.roles.楚瑶.hangers.lingerie_peek.dirty, true, '无 DNA 模式下 hangers.base 换新衣必须自动标脏联动走光衣架');
  assert.equal(st.roles.楚瑶.lastPropPrompt, '', '跨楼无道具回传时自动清空过期道具');

  // (d) 写入 45 个楼层快照验证 40 楼滑动上限 + 跨旧楼（第 6 楼）只读回溯不污染第 48 楼最新档案
  for (let fl = 11; fl <= 48; fl++) {
    growChatTo(fl);
    await W.parseAndApplyWardrobeSave(saveXml(`@scene|floor_${fl}_scene`), key, null, null, null, { floorId: fl });
  }
  st = await W.loadChatStore(key);
  assert.equal(Object.keys(st.floorSnapshots).length, 40, 'floorSnapshots 必须严格遵守 40 楼滑动窗口上限');

  // 补写第 15 楼快照后在最新 48 楼状态下回溯重 Roll 第 15 楼
  await W.parseAndApplyWardrobeSave(saveXml([
    '@scene|floor_15_cafe_corner',
    '@save|楚瑶|theme:maid|floor_15_maid_top; floor_15_maid_skirt; floor_15_ribbon',
  ].join('\n')), key, null, null, null, { floorId: 15 });
  assert.equal((await W.loadChatStore(key)).latestScenePrompt, 'floor_48_scene', '旧楼回溯写入严禁覆盖最新 48 楼场景');
  assert.equal((await W.loadChatStore(key)).roles.楚瑶.hangers['theme:maid'].upper, 'pink frilly maid bodice, white apron', '旧楼回溯写入严禁覆盖最新持久衣架盒');

  const pHist15 = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{楚瑶}「重画第15楼」', targetFloorId: 15 });
  assert.match(pHist15.entryText, /floor_15_maid_top; floor_15_maid_skirt; floor_15_ribbon/);
  assert.match(pHist15.entryText, /【🏞️场景场记】floor_15_cafe_corner/);
});

test('11. 红队复审回归：真实 LLM payload 正常穿误标主题强纠回 base、无 DNA 关闭总开关禁写 base、DNA 套皮保留极简 uc 排异提示', async t => {
  const { atlas, W, ctx, key } = fixture(t);
  const p = pack(6);
  p.records[1][3] = '角色的tag是actor_1，作品名是work_0。\n角色的外貌tag是purple_hair, long_hair, twintails, glasses, hat, blue_eyes。\n原作的服装tag是kimono。\n角色性别：女。';
  atlas.buildIndex(p);

  // 11A. 正常穿模式下收到带 { id, data } 的真实 LLM 响应误标 theme:swimsuit -> 拒绝跨类覆写污染 base 与 theme:swimsuit（#6）
  await W.parseAndApplyWardrobeSave(saveXml('@save|阿青|theme:swimsuit|white shirt; blue skirt; straw hat'), key, null, null, null, { id: 'req_1', data: {} });
  let st = await W.loadChatStore(key);
  assert.equal(st.roles.阿青?.hangers?.base, undefined, '正常穿模式误标 theme:swimsuit 严禁改名覆写进 base');
  assert.equal(st.roles.阿青?.hangers?.['theme:swimsuit'], undefined, '误标主题不应污染 theme:swimsuit 衣架');
  await W.parseAndApplyWardrobeSave(saveXml('@save|阿青|base|white shirt; blue skirt; straw hat'), key, null, null, null, { id: 'req_1b', data: {} });
  st = await W.loadChatStore(key);
  assert.equal(st.roles.阿青.hangers.base?.upper, 'white shirt');

  // 11B. 无 DNA 时关闭总开关 wardrobeLockBaseWhenNoDna=false -> 跳过 @save|...|base 写入
  W.updateConfig({ wardrobeLockBaseWhenNoDna: false });
  await W.parseAndApplyWardrobeSave(saveXml('@save|阿青|base|new red jacket; black pants; scarf'), key, null, null, null, { id: 'req_2', data: {} });
  st = await W.loadChatStore(key);
  assert.equal(st.roles.阿青.hangers.base?.upper, 'white shirt', '无 DNA 且总开关关闭时跳过 @save(base) 写入');

  // 11C. 有 DNA 且角色开启同人套皮含负向排异词 uc 时，即使穿日常 base 也附带极简 uc:... 提示（§17.1）
  W.updateConfig({ wardrobeLockBaseWhenNoDna: true });
  const dnaUcApi = installMockChatu8DnaV4210(t, ctx, {
    林月: {
      '姓名': '林月', '本名': '林月', '性别/年龄': '女/青年', '物种': '人类', '同人标签': '无',
      '头部DNA': '发色{purple hair}; 主发型{short hair, ponytail}; 瞳色{blue eyes}; 不戴眼镜',
      '上半身DNA': '1girl, slender',
      '下半身DNA': 'long legs',
      '上半身服装': 'white blouse',
      '下半身服装': 'navy skirt',
    },
  });
  await W.bindRoleSkin('林月', { primaryCid: p.records[1][8], identityMode: 'oc', keepOcHairStyle: true }, key);
  const relayUc = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{林月}「今天穿日常服」', globalWardrobeMode: '原装' });
  assert.doesNotMatch(relayUc.entryText, /\[🎭皮套已锁定\]/, 'DNA 开启时世界书去重不重复输出皮套句');
  const sentUc = dnaUcApi.simulateSend(['林月'], 2);
  assert.match(sentUc.rendered.get('林月').entry.patch.fanwork, /\| uc:[^\n]*glasses/, 'DNA beforeSend 覆写的同人标签完整皮套句必须携带 uc 排异提示');
});
