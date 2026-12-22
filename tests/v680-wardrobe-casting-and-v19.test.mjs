import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const require = createRequire(import.meta.url);
const DB = 'ST_Fanwork_Wardrobe_DB';
const CONFIG = 'st_fanwork_greenlight_cfg_v1';
const BASE_RULE = '【当前全局服装演出：👗 原装剧情服】未在 `<历史前文>` 单独下发【👗衣柜已锁定 / 单人暴改·泳装指令】的角色均按正文与原装设定正常着装；若 `<历史前文>` 下发了某角色的单人衣柜锁定（含无DNA存档的首套原装锁定 `base`）或单人暴改/泳装指令，则对该角色按单人指令执行。';

function fresh() {
  delete globalThis.__FANWORK_ATLAS_LOCK__;
  delete require.cache[require.resolve('../src/fanwork-atlas.js')];
  return require('../src/fanwork-atlas.js');
}

function fixture(t, options = {}) {
  const env = setupTestDom();
  if (options.idb) globalThis.indexedDB = options.idb;
  env.localMap.set(CONFIG, JSON.stringify({ showToast: false, ...options.config }));
  const writes = [];
  const ctx = {
    chatId: 'A', characterId: 1, characters: [null, { avatar: 'actor.png' }],
    chat: [{ mes: '开场白' }, { mes: '日常剧情。' }], extensionSettings: {},
    saveSettingsDebounced() {}, eventSource: { emit() {} },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.createOrReplaceWorldbook = async (name, entries) => { writes.push(entries); };
  globalThis.getWorldbook = async () => writes.at(-1);
  const atlas = fresh();
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey(ctx);
  t.after(() => {
    atlas.cleanupUI();
    delete globalThis.SillyTavern;
    delete globalThis.createOrReplaceWorldbook;
    delete globalThis.getWorldbook;
  });
  return { atlas, W, key, ctx, writes, env };
}

function makePreset(core, gen = 19) {
  const mix = core.defaultMixPref(gen);
  const vars = {
    引擎: '单格', 创作模式: '单格_轮换', 生图数量: 7, 高潮页数量: 2, 气泡开关: '开', 彩蛋开关: '开', 彩蛋数量: 1,
    ...core.buildEggFrontendVars('纯画作', '开'), ...core.buildPolaroidFlavorVars('轻小表情'),
    ...core.buildSingleProtocolVars(mix, '开', '单格_轮换', '双格手札', gen),
    ...core.buildMixVariablesAndPreview(7, mix, gen).vars,
    ...(gen >= 19 ? { 服装演出模式: '原装', 服装演出适用性别: '仅女角', 服装演出全局专规: BASE_RULE } : {}),
  };
  const content = '//* pri双核全体验' + gen + '\n' +
    Object.entries(vars).map(([k, v]) => '{@setvar::' + k + '::' + v + '@}').join('\n');
  const entries = [{ id: 'center', enabled: true, role: 'system', triggerMode: 'always', content }];
  const modes = core.MODES.flatMap(m => m.engine === '多格' || m.key === '单格_ADV'
    ? ['mode_' + m.key] : ['smode_bub_' + m.key + '_开', 'smode_bub_' + m.key + '_关']);
  const egg = ['s_egg_on', 's_egg_off', 'm_egg_on', 'm_egg_off'];
  const groups = { '06': egg, '43': egg, '42': ['egg_on', 'egg_off'], '14': modes, '17': modes,
    '16': ['eng_单格', 'm_carrier', 'mode_多格_纯漫画'] };
  for (const g of '05 06 08 09 10 12 13 14 15 16 17 19 22 30 41 42 43'.split(' ')) {
    for (const rule of groups[g] || ['eng_单格', 'eng_多格']) {
      const item = { id: 'zhjgate__' + rule + '__' + g, enabled: false, content: 'rule', triggerMode: 'always' };
      item.enabled = core.evalGateMeta(core.parseGateMeta(item), false, {
        engine: '单格', mode: '单格_轮换', bubble: '开', egg: '开', polaroidStyle: '轻小表情',
      });
      entries.push(item);
    }
  }
  return { entries };
}

function connect(ctx, preset) {
  ctx.extensionSettings['st-chatu8'] = {
    current_llm_request_type_profile: '日常',
    llm_request_type_configs: { image_gen: { context_profile: '双核' } },
    test_context_profiles: { 双核: preset },
  };
}

function body(i, gender = '女', hair = 'purple') {
  return '角色的tag是actor_' + i + '，作品名是work_' + Math.floor(i / 3) + '。\n' +
    '角色的外貌tag是' + hair + '_hair, blunt_bangs, blue_eyes, cat_ears, halo, horns, tail, wings, glasses, maid_headdress。\n' +
    '角色的身材tag是petite, mole_under_eye, fang, leotard, red_eyes_cardigan, black_hair_kimono。\n' +
    '原作的服装tag是kimono, cardigan, swimsuit, armor, helmet, striped_unknown_coat。\n角色性别：' + gender + '。';
}

function pack(n = 48, cold = false) {
  return {
    volumes: ['测试作品'], version: 'wardrobe-test', outfits: [],
    records: Array.from({ length: n }, (_, i) => {
      const name = i === 0 ? '小希' : '角色' + i;
      return [name, [name], [], cold ? '' : body(i), 0, 0, 'actor_' + i, 'work_' + Math.floor(i / 3), 'cid_' + i];
    }),
  };
}

const saveXml = text => '<wardrobe_save>\n' + text + '\n</wardrobe_save>';
const hit = (idx = 0, name = '小希') => ({ idx, name, cid: 'cid_' + idx, wtag: 'work_' + Math.floor(idx / 3), matchedKeys: [name] });

// 在真的 fetchCharContentsByIndices 路径记录分片内被读取的行。模拟 IDB 的请求、事务完成时机与结构化克隆。
function memoryDb(cold = []) {
  const tables = new Map(), reads = [];
  const contents = new Proxy(cold, { get(target, key) {
    if (/^\d+$/.test(String(key))) reads.push(Number(key));
    return target[key];
  } });
  return {
    tables, reads,
    open(name) {
      const req = {};
      queueMicrotask(() => {
        const upgrading = !tables.has(name);
        if (upgrading) tables.set(name, new Map());
        const stores = tables.get(name);
        req.result = {
          objectStoreNames: { contains: key => stores.has(key) },
          createObjectStore(key) { stores.set(key, new Map()); },
          close() {},
          transaction() {
            const tx = { objectStore(key) {
              const map = stores.get(key);
              return {
                get(k) {
                  const r = {};
                  queueMicrotask(() => {
                    r.result = key === 'content_chunks' && k === 'chunk_0' ? contents : structuredClone(map.get(k));
                    r.onsuccess?.({ target: r });
                  });
                  return r;
                },
                put(v, k) { map.set(k ?? v.chatKey, structuredClone(v)); },
                delete(k) { map.delete(k); },
              };
            } };
            queueMicrotask(() => queueMicrotask(() => tx.oncomplete?.()));
            return tx;
          },
        };
        if (upgrading) req.onupgradeneeded?.({ target: req });
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };
}

test('双核 19 配置中心、三档 × 三种性别原位往返，17/18 拒绝新指令且原门控不动', t => {
  const { atlas, ctx } = fixture(t);
  const core = atlas.DirectorDualCore, bridge = atlas.DirectorBridge;
  assert.equal(core.detectContainerGen([], '{@setvar::服装演出模式::原装@}'), 19);
  assert.equal(core.detectContainerGen([], 'pri双核全体验18\n{@setvar::服装演出模式::原装@}'), 19);
  assert.equal(core.detectContainerGen([], 'pri双核全体验 21\n{@setvar::服装演出模式::原装@}'), 21);
  assert.equal(core.buildWardrobeGlobalVars().服装演出全局专规, BASE_RULE);
  assert.deepEqual(atlas.DirectorHelp.WARDROBE_HELP.map(h => h.key), ['ctrl_wardrobe_mode', 'ctrl_wardrobe_gender']);
  const preset = makePreset(core);
  const orig = structuredClone(preset);
  connect(ctx, preset);
  const v = bridge.capture();
  assert.equal(v.gen, 19);
  assert.equal(v.repairs, 0);
  assert.deepEqual(v.custom, []);
  assert.ok(core.capabilities(v.gen).wardrobe);
  assert.deepEqual(core.WARDROBE_MODE_TIERS.map(t => t.key), ['原装', '色气暴改', '泳装']);
  for (const mode of ['原装', '色气暴改', '泳装']) {
    for (const gender of ['仅女角', '仅男角', '男女全员']) {
      assert.ok(bridge.commit(bridge.capture(), { kind: 'wardrobeMode', value: mode }).ok);
      assert.ok(bridge.applyMutation(bridge.capture(), { kind: 'wardrobeGender', value: gender }).ok);
      assert.deepEqual(bridge.getWardrobeSettings(), { wardrobeMode: mode, wardrobeGender: gender });
      const inspected = core.inspect(preset.entries);
      assert.equal(inspected.state.repairs, 0);
      assert.deepEqual(inspected.state.custom, []);
      const rule = inspected.slots.get('服装演出全局专规').value;
      if (mode === '原装') assert.equal(rule, BASE_RULE);
      else {
        for (const word of [gender, '🛡️锁原装', '</images>', '#43', '头颈耳腕', '反向添衣']) assert.ok(rule.includes(word));
        if (mode === '色气暴改') assert.match(rule, /少的更少[\s\S]*男女分流[\s\S]*<uc>[\s\S]*@save\|角色名\|erotic\|/);
        else assert.match(rule, /_\(swimsuit\)[\s\S]*@save\|角色名\|swimsuit\|/);
      }
    }
  }
  assert.equal(bridge.commit(bridge.capture(), { kind: 'wardrobeMode', value: '错误' }).ok, false);
  bridge.commit(bridge.capture(), { kind: 'wardrobeMode', value: '原装' });
  bridge.commit(bridge.capture(), { kind: 'wardrobeGender', value: '仅女角' });
  assert.deepEqual(preset, orig);
  for (const gen of [17, 18]) {
    const old = makePreset(core, gen);
    const before = structuredClone(old);
    connect(ctx, old);
    assert.equal(bridge.capture().gen, gen);
    assert.equal(core.capabilities(gen).wardrobe, false);
    assert.equal(bridge.commit(bridge.capture(), { kind: 'wardrobeGender', value: '男女全员' }).ok, false);
    assert.deepEqual(old, before);
    assert.deepEqual(bridge.getWardrobeSettings(), { wardrobeMode: '原装', wardrobeGender: '仅女角' });
  }
  orig.entries[0].content = orig.entries[0].content.replace('服装演出全局专规', '未知专规');
  assert.ok(core.inspect(orig.entries).error);
  const realPath = 'E:/同人图鉴/pri双核全体验19.json';
  if (fs.existsSync(realPath)) {
    const real = JSON.parse(fs.readFileSync(realPath, 'utf8').replace(/^\uFEFF/, ''))['pri双核全体验19'];
    const d = core.inspect(real.entries);
    assert.equal(d.state.gen, 19);
    assert.equal(d.state.repairs, 0);
    assert.deepEqual(d.state.custom, []);
    assert.equal(d.slots.get('服装演出全局专规').value, BASE_RULE);
  }
});

test('热冷分片仅异步读取入选的 10 条正文，trait 回退、全零热度降级、去衣白名单和确定性换签', async t => {
  const idb = memoryDb(Array.from({ length: 90 }, (_, i) => body(i)));
  const { atlas, W, key } = fixture(t, { idb });
  const data = pack(90, true);
  for (const row of data.records) row[6] = '';
  atlas.buildIndex(data);
  atlas.setRecordPosts(new Array(90).fill(0));
  const matchTrait = atlas.extractCharTraits('角色性别：女。purple_hair, blue_eyes');
  const otherTrait = atlas.extractCharTraits('角色性别：男。brown_hair, red_eyes');
  for (let i = 0; i < 90; i++) {
    if (i < 30) atlas.getRecordTraits()[i] = matchTrait;
    else if (i < 60) atlas.getRecords()[i][9] = matchTrait;
    else atlas.getRecordTraits()[i] = otherTrait;
  }
  assert.equal(data.records[0][3], '');
  const opts = { chatKey: key, seedKey: '试镜', genderMask: 1, hairMask: 1 << 9, eyeMask: 1 << 14 };
  const picks = await W.sampleCastingCandidates(opts);
  assert.equal(picks.length, 10);
  assert.deepEqual(idb.reads, picks.map(p => p.idx));
  assert.equal(new Set(picks.map(p => p.cid)).size, 10);
  assert.ok(picks.some(p => p.idx < 30) && picks.some(p => p.idx >= 30));
  for (const p of picks) {
    assert.ok(p.idx < 60);
    assert.match(p.line, /^#C\d\d \| 0\.8::actor_\d+, work_\d+::, alternate costume, .* \| uc:.* \| 女, purple hair, blunt bangs, blue eyes/);
    assert.doesNotMatch(p.line, /kimono|leotard|cardigan|swimsuit|armor|unknown coat|striped/i);
    assert.ok(p.stripPos.includes('human ears') && p.stripPos.includes('no headwear'));
    assert.ok(p.stripPos.includes('no wings') && p.stripPos.includes('no halo') && p.stripPos.includes('no eyewear'));
    assert.ok(p.stripUc.includes('maid') && p.stripUc.includes('tail') && p.stripUc.includes('horns'));
    assert.doesNotMatch(p.description, /ears|horns|halo|wings|tail|maid/);
  }
  assert.deepEqual(await W.sampleCastingCandidates(opts), picks);
  assert.notDeepEqual((await W.sampleCastingCandidates({ ...opts, rerollNonce: 1 })).map(p => p.cid), picks.map(p => p.cid));
  const keep = await W.sampleCastingCandidates({ ...opts, limit: 2, keepSkinTraits: true });
  assert.equal(keep.length, 8);
  assert.deepEqual(keep[0].stripPos, ['alternate costume']);
  assert.deepEqual(keep[0].stripUc, []);
  assert.match(keep[0].description, /cat ears.*horns.*tail.*wings/);
  atlas.setRecordPosts(Array.from({ length: 90 }, (_, i) => i < 7 ? 300 : 0));
  assert.equal((await W.sampleCastingCandidates({ ...opts, limit: 25 })).length, 12);
  atlas.setRecordPosts(Array.from({ length: 90 }, (_, i) => i < 9 ? 300 : 0));
  assert.ok((await W.sampleCastingCandidates(opts)).every(p => p.idx < 9));
  const chat = W.createChatStore(key);
  chat.activeCandidateMap.C01 = picks[0].cid;
  await W.saveChatStore(chat);
  await W.parseAndApplyWardrobeSave(saveXml('@cast|冷分片|' + picks[0].ctag + ', ' + picks[0].wtag), key);
  assert.equal((await W.loadChatStore(key)).roles.冷分片.castingPrimaryCid, picks[0].cid);
});

test('三重防撞、二号皮套、跨存档近期演员退让；即时替补严格同发色同性别并保留三套定妆', async t => {
  const { atlas, W, key } = fixture(t);
  const data = pack(60);
  data.records[10][3] = body(10, '男');
  data.records[11][3] = body(11, '女', 'white');
  atlas.buildIndex(data);
  const s = W.createChatStore(key);
  const prompts = { basePrompt: 'base outfit', eroticPrompt: 'custom outfit', swimsuitPrompt: 'summer outfit' };
  s.roles.本尊 = W.createRole({ castStatus: 'canon', boundCanonCid: 'cid_0' });
  s.roles.小雪 = W.createRole({ castStatus: 'bound', castingPrimaryCid: 'cid_3', castingSecondaryCid: 'cid_8', ...prompts });
  s.roles.小雨 = W.createRole({ castStatus: 'bound', castingPrimaryCid: 'cid_9', castingSecondaryCid: 'cid_3', ...prompts });
  s.mutedGreenlightNames.路人 = true;
  await W.saveChatStore(s);
  const hits = [hit(12, '本尊甲'), hit(15, '路人')];
  const sets = W.buildCastingExclusionSets(s, hits);
  assert.deepEqual(sets.usedCids, new Set(['cid_0', 'cid_3', 'cid_8', 'cid_9', 'cid_12', 'cid_15']));
  assert.deepEqual(sets.activeCanonWorkTags, new Set(['work_0', 'work_4']));
  assert.ok((await W.sampleCastingCandidates({ chatKey: key, greenlightHits: hits }))
    .every(p => !sets.usedCids.has(p.cid) && !sets.activeCanonWorkTags.has(p.wtag)));
  assert.deepEqual(await W.evictCollidingOcSkinsWhenCanonArrives(key, 'cid_3'), ['小雪', '小雨']);
  const { roles } = await W.loadChatStore(key);
  const replacement = roles.小雪.castingPrimaryCid;
  assert.ok(replacement && !sets.usedCids.has(replacement));
  assert.equal(roles.小雪.castStatus, 'bound');
  assert.equal(roles.小雪.castingSecondaryCid, 'cid_8');
  assert.equal(roles.小雨.castingSecondaryCid, '');
  assert.equal(roles.小雨.castingPrimaryCid, 'cid_9');
  for (const role of [roles.小雪, roles.小雨]) {
    for (const [k, v] of Object.entries(prompts)) assert.equal(role[k], v);
  }
  const idx = atlas.getIdToIdx().get(replacement);
  assert.ok(idx >= 6 && idx !== 10 && idx !== 11);
  assert.ok((await W.getRecentCastLru()).includes(replacement));
  const other = await W.sampleCastingCandidates({ chatKey: 'B' });
  assert.ok(other.every(p => p.cid !== replacement));
  const { total, items } = await W.queryCastingCatalog({ chatKey: key, gender: 'f', hairMask: 1 << 9, eyeMask: 1 << 14, pageSize: 100 });
  assert.equal(total, 58);
  assert.equal(items.find(i => i.cid === replacement).alreadyBoundBy, '小雪');
  assert.equal(items.find(i => i.cid === 'cid_0').canonInUse, true);
  assert.equal(items.find(i => i.cid === 'cid_8').alreadyBoundBy, '小雪');
  const page = await W.queryCastingCatalog({ chatKey: key, workTag: 'work_1', query: 'ACTOR', page: 2, pageSize: 2 });
  assert.equal(page.total, 3);
  assert.equal(page.items[0].cid, 'cid_5');
  const small = pack(4);
  small.records[3][3] = body(3, '男', 'black');
  atlas.buildIndex(small);
  const noMatch = W.createChatStore('empty');
  noMatch.roles.小雪 = W.createRole({ castStatus: 'bound', castingPrimaryCid: 'cid_1', ...prompts });
  await W.saveChatStore(noMatch);
  await W.evictCollidingOcSkinsWhenCanonArrives('empty', 'cid_1');
  const oc = (await W.loadChatStore('empty')).roles.小雪;
  assert.equal(oc.castingPrimaryCid, '');
  assert.equal(oc.castStatus, 'pending');
  assert.equal(oc.swimsuitPrompt, prompts.swimsuitPrompt);
});

test('角色身份标签含官皮变体时仅退出自动试镜；热度达标但目标外貌不足时降级，目录仍能搜官皮', async t => {
  const { atlas, W, key } = fixture(t);
  const data = pack(24);
  const variants = ['martha_(swimsuit_ruler)_(second_ascension)_(fate)', 'hero_(kimono)', 'actor_(exhibition_attire)'];
  variants.forEach((tag, i) => { data.records[i][6] = tag; });
  data.records[3][0] = '角色（泳装）';
  for (let i = 14; i < 24; i++) data.records[i][3] = body(i, '男', 'black');
  atlas.buildIndex(data);
  atlas.setRecordPosts(data.records.map((_, i) => i < 5 || i >= 14 ? 200 : 0));
  const pool = await W.sampleCastingCandidates({ chatKey: key, genderMask: 1, hairMask: 1 << 9 });
  assert.equal(pool.length, 10);
  assert.ok(pool.every(p => p.idx >= 4 && p.idx < 14));
  assert.ok(pool.every(p => !/swimsuit|kimono|leotard|cardigan|armor|attire/.test(p.line)));
  const { total, items } = await W.queryCastingCatalog({ chatKey: key, query: 'swimsuit', minPosts: 100 });
  assert.equal(total, 1);
  assert.equal(items[0].cid, 'cid_0');
  assert.equal(atlas.scanTextForMatches('小希登场。')[0].cid, 'cid_0');
});

test('无 DNA 只认结构化对话头、在场窗口两楼；无新人零样本，手动启用和永久毕业均生效', async t => {
  const { W, atlas, key } = fixture(t);
  atlas.buildIndex(pack());
  assert.equal(W.readChatu8DnaRecords({}), null);
  const daily = '天空下着小雨，小镇的居民安静地走回家。小希说「明天见」。\n【系统提示】：新任务\n【状态栏】：正常\n【天气】：小雨';
  const blank = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: daily });
  assert.equal(blank.entryText, '');
  assert.deepEqual(blank.pendingNames, []);
  assert.equal(blank.sig, '');
  const known = W.createChatStore(key);
  known.roles.小希 = W.createRole({ castStatus: 'canon', boundCanonCid: 'cid_0' });
  known.roles.隐士 = W.createRole({ castStatus: 'native_bo', basePrompt: 'old coat' });
  await W.saveChatStore(known);
  const floors = [{ id: 1, text: '隐士在此。{不在场}「好」' }, { id: 2, text: '{春华}(轻声)「早」{小希}「好」' },
    { id: 3, text: '【秋实】：好。{明月}「你好」' }];
  const payload = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: daily, recentFloors: floors });
  assert.deepEqual(payload.pendingNames, ['春华', '秋实', '明月']);
  assert.ok(!payload.presentNames.includes('隐士'));
  assert.doesNotMatch(payload.entryText, /隐士|old coat|不在场/);
  assert.match(payload.entryText, /🌟真同人本尊.*1\.0::actor_0, work_0::.*🛡️锁原装/);
  assert.match(payload.entryText, /📌待锁首套原装.*@need_wardrobe_save=base/);
  assert.equal(payload.entryText.match(/^#C\d\d /gm).length, 10);
  const active = (await W.loadChatStore(key)).activeCandidateMap;
  assert.equal(Object.keys(active).length, 10);
  assert.ok(Object.values(active).every(id => !['cid_0', 'cid_1', 'cid_2'].includes(id)));
  const result = await W.parseAndApplyWardrobeSave(saveXml('@cast|春华|C01\n@cast|秋实|none\n@cast|明月|C02'), key);
  assert.equal(result.events.length, 3);
  const accepted = await W.loadChatStore(key);
  assert.equal(accepted.roles.春华.castingPrimaryCid, active.C01);
  assert.equal(accepted.roles.秋实.castStatus, 'native_bo');
  assert.equal(accepted.roles.明月.castStatus, 'bound');
  const after = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, recentFloors: floors });
  assert.doesNotMatch(after.entryText, /试镜池|#C\d\d /);
  assert.match(after.entryText, /🎭皮套已锁定.*alternate costume.*no halo/);
  assert.deepEqual((await W.loadChatStore(key)).activeCandidateMap, {});
  const manual = await W.loadChatStore(key);
  manual.manualAuditionArmed = true;
  await W.saveChatStore(manual);
  assert.match((await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: daily })).entryText, /试镜池/);
  await W.parseAndApplyWardrobeSave(saveXml('@cast|李华|none'), key);
  assert.equal((await W.loadChatStore(key)).manualAuditionArmed, false);
  assert.doesNotMatch((await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{李华}「早」' })).entryText, /试镜池/);
});

test('多块回传、裸标签反查、换装清脏、同名静音、确认本尊后立即征用并保留衣服', async t => {
  const { atlas, W, key } = fixture(t);
  atlas.buildIndex(pack());
  const p = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '【小希】：你好', greenlightHits: [hit()] });
  assert.match(p.entryText, /🔍同名同人待验身.*女, purple hair.*@canon\|小希\|cid_0/);
  const active = (await W.loadChatStore(key)).activeCandidateMap;
  const first = await W.parseAndApplyWardrobeSave('</images>\n<WARDROBE_SAVE>@cast|小希|C01\n@save|小希|base|green coat | belt</WARDROBE_SAVE>' +
    saveXml('@save|小希|erotic|gold trim\n@save|小希|swimsuit|blue suit\n@cast|老船长|none\n@cast|无效|C99\n@save|无效|bad|wrong'), key);
  assert.equal(first.applied, true);
  assert.equal(first.events.length, 5);
  const s = await W.loadChatStore(key);
  assert.equal(s.roles.小希.castingPrimaryCid, active.C01);
  assert.equal(s.mutedGreenlightNames.小希, true);
  assert.equal(s.roles.小希.basePrompt, 'green coat | belt');
  assert.equal(s.roles.小希.eroticPrompt, 'gold trim');
  assert.equal(s.roles.小希.swimsuitPrompt, 'blue suit');
  assert.equal(s.roles.老船长.castStatus, 'native_bo');
  assert.equal(s.roles.无效, undefined);
  const bad = await W.parseAndApplyWardrobeSave(saveXml('@cast|阿甲|C01\n@cast|__proto__|none\n@save|constructor|base|x\n@save|小希|base|green coat | belt'), key);
  assert.deepEqual(bad, { applied: false, events: [] });
  assert.equal({}.castStatus, undefined);
  s.roles.小希.eroticDirty = s.roles.小希.swimsuitDirty = true;
  await W.saveChatStore(s);
  const ev = await W.parseAndApplyWardrobeSave(saveXml('@canon|本尊|' + active.C01 +
    '\n@save|小希|swimsuit|red suit\n@save|小希|erotic|new trim'), key);
  assert.deepEqual(ev.events[0].evicted, ['小希']);
  const updated = (await W.loadChatStore(key)).roles;
  assert.equal(updated.本尊.castStatus, 'canon');
  assert.notEqual(updated.小希.castingPrimaryCid, active.C01);
  assert.equal(updated.小希.basePrompt, 'green coat | belt');
  assert.equal(updated.小希.eroticDirty, false);
  assert.equal(updated.小希.swimsuitDirty, false);
  await W.parseAndApplyWardrobeSave(saveXml('@canon|小希|cid_0'), key);
  assert.equal((await W.loadChatStore(key)).mutedGreenlightNames.小希, undefined);
  await W.parseAndApplyWardrobeSave(saveXml('@cast|新角色|actor 7, work 2'), 'B');
  assert.equal((await W.loadChatStore('B')).roles.新角色.castingPrimaryCid, 'cid_7');
});

test('关闭 SNS 的实际事件总线照收纯衣柜消息，拒绝测试模式、失败回复和跨聊天迟到回复', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false } });
  atlas.buildIndex(pack());
  atlas.installChatu8PreGenGate();
  assert.equal(atlas.Chatu8SnsRuntime.isActive(), false);
  const es = ctx.eventSource;
  const response = (id, opts = {}) => es.emit('ch-llm-image-gen-response', {
    id, success: true, data: { reply: '</images>' + saveXml('@cast|新月|none\n@save|新月|base|navy cape') }, ...opts,
  });
  response('test', { testMode: true });
  response('bad', { success: false });
  assert.deepEqual((await W.loadChatStore(key)).roles, {});
  es.emit('ch-llm-image-gen-request', { id: 'ok' });
  response('ok');
  assert.equal((await W.loadChatStore(key)).roles.新月.basePrompt, 'navy cape');
  assert.equal(atlas.Chatu8SnsRuntime.hasWork(), false);
  es.emit('ch-llm-image-gen-request', { id: 'late' });
  ctx.chatId = 'B';
  atlas.Chatu8SnsRuntime._onChatChanged();
  response('late');
  assert.deepEqual((await W.loadChatStore()).roles, {});
  assert.equal(atlas.Chatu8SnsRuntime.getStats().pendingBatches, 0);
});

test('请求中的 C01 固定使用发出时的候选，忽略思考段示例，绿灯空降立即替换已选演员', async t => {
  const { atlas, W, ctx, key } = fixture(t, { config: { enableSnsReplies: false } });
  atlas.buildIndex(pack());
  atlas.installChatu8PreGenGate();
  await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{小千}「你好」' });
  const original = (await W.loadChatStore(key)).activeCandidateMap;
  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'in-flight' });
  const latest = await W.loadChatStore(key);
  latest.activeCandidateMap.C01 = original.C02;
  await W.saveChatStore(latest);
  ctx.eventSource.emit('ch-llm-image-gen-response', {
    id: 'in-flight', success: true, data: { choices: [{ message: {
      reasoning_content: saveXml('@cast|错误|none'),
      content: '<think>' + saveXml('@cast|示例|none') + '</think></images>' + saveXml('@cast|小千|C01\n@save|小千|base|navy jacket'),
    } }] },
  });
  const s = await W.loadChatStore(key);
  assert.deepEqual(Object.keys(s.roles), ['小千']);
  assert.equal(s.roles.小千.castingPrimaryCid, original.C01);
  const idx = atlas.getIdToIdx().get(original.C01);
  const payload = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '小千在场。', greenlightHits: [hit(idx, '本尊甲')] });
  const replacement = (await W.loadChatStore(key)).roles.小千;
  assert.notEqual(replacement.castingPrimaryCid, original.C01);
  assert.equal(replacement.castStatus, 'bound');
  assert.equal(replacement.basePrompt, 'navy jacket');
  assert.match(payload.entryText, /🎭皮套已锁定.*navy jacket/);
  assert.ok(!payload.entryText.includes('actor_' + idx + ', '));
  assert.doesNotMatch(payload.entryText, /试镜池/);
});

test('同步控制器按聊天静音，固定和手标同人优先，绿灯索引和全局屏蔽无变化', async t => {
  const { W, ctx, atlas, key, writes } = fixture(t);
  atlas.buildIndex(pack());
  ctx.chat[1].mes = '小希走进画室。';
  atlas.setBlockedIds(['cid_42']);
  const s = W.createChatStore(key);
  s.mutedGreenlightNames.小希 = true;
  await W.saveChatStore(s);
  const scan = async () => {
    await atlas.runSync(true);
    return atlas.getLastMatched().map(h => h.cid);
  };
  assert.deepEqual(await scan(), []);
  assert.deepEqual(atlas.getLastMutedGreenlightHits().map(h => h.name), ['小希']);
  assert.equal(atlas.atlasPublicApi.getLastMutedGreenlightHits().length, 1);
  assert.deepEqual(atlas.scanTextForMatches('小希走进画室。').map(h => h.cid), ['cid_0']);
  ctx.chatId = 'B';
  await W.onChatChanged();
  assert.deepEqual(await scan(), ['cid_0']);
  assert.equal(atlas.getLastMutedGreenlightHits().length, 0);
  ctx.chatId = 'A';
  atlas.setPinnedIds(['cid_0']);
  assert.deepEqual(await scan(), ['cid_0']);
  assert.equal(atlas.getLastMutedGreenlightHits().length, 0);
  assert.equal(writes.at(-1)[1].strategy.type, 'constant');
  atlas.setPinnedIds([]);
  s.roles.小希 = W.createRole({ identityMode: 'fanwork' });
  await W.saveChatStore(s);
  assert.deepEqual(await scan(), ['cid_0']);
  assert.deepEqual(atlas.getBlockedIds(), ['cid_42']);
  assert.equal(atlas.getIdToIdx().size, 48);
});

test('DNA 按全局、卡和聊天只读合并，性别/发色硬冲突首轮静音，交集、未知和手动同人放行', async t => {
  const { W, atlas, ctx, key } = fixture(t);
  atlas.buildIndex(pack());
  const dna = ctx.extensionSettings['st-chatu8-dna'] = {
    followMode: 'chat', records: {
      __shared__: { entries: { 跨卡人物: { _global: true }, 全局专属: { 性别: '女' } } },
      'actor.png': { entries: { 卡内人物: { 性别: '男' } } },
      'actor.png::A': { entries: { 小希: { '性别/年龄': '女/25', 核心DNA: '发色{brown hair};瞳色{blue eyes};' } } },
      'actor.png::B': { entries: { 小希: { '性别/年龄': '男/26', 核心DNA: '发色{purple hair};' } } },
    },
  };
  const before = structuredClone(dna);
  assert.deepEqual(Object.keys(W.readChatu8DnaRecords(ctx)), ['跨卡人物', '小希']);
  assert.deepEqual(Object.keys(W.readChatu8DnaRecords({ ...ctx, chatId: 'C' })), ['跨卡人物']);
  const withMode = mode => W.readChatu8DnaRecords({ ...ctx, extensionSettings: { 'st-chatu8-dna': { ...dna, followMode: mode } } });
  assert.deepEqual(Object.keys(withMode('global')), ['跨卡人物', '全局专属']);
  assert.deepEqual(Object.keys(withMode('card')), ['跨卡人物', '卡内人物']);
  ctx.chat[1].mes = '小希来到庭院。';
  await atlas.runSync(true);
  assert.equal(atlas.getLastMatched().length, 0);
  assert.equal(atlas.getLastMutedGreenlightHits().length, 1);
  assert.equal((await W.loadChatStore(key)).mutedGreenlightNames.小希, true);
  ctx.chatId = 'B';
  const p = await W.buildWardrobeRelayPayloadAsync({ scanText: '小希来到庭院。', greenlightHits: [hit()] });
  assert.deepEqual(p.mutedNames, ['小希']);
  assert.deepEqual(p.pendingNames, ['小希']);
  assert.doesNotMatch(p.entryText, /同名同人待验身|待锁首套原装/);
  assert.match(p.entryText, /试镜池/);
  for (const rec of [{ 性别: '未知' }, { gender: 'female', hairColor: 'purple hair, white hair' }]) {
    assert.equal((await W.filterGreenlightHits('C', [hit()], { 小希: rec })).hits.length, 1);
  }
  const s = await W.loadChatStore();
  s.roles.小希 = W.createRole({ identityMode: 'fanwork' });
  await W.saveChatStore(s);
  assert.equal((await W.filterGreenlightHits(s.chatKey, [hit()])).hits.length, 1);
  assert.deepEqual(dna, before);
  assert.equal(Object.hasOwn(ctx.extensionSettings, 'wardrobeByChat'), false);
});

test('四主槽仅用款式和颜色算指纹，排除佩饰、动作、材质；脏标、强锁、适用性别及单人优先', async t => {
  const { W, ctx, atlas, key } = fixture(t);
  atlas.buildIndex(pack());
  const rec = { '性别/年龄': '女/23', 服装DNA:
    '上身内层{style:shirt | color:white | material:cotton};上身外层{style:hoodie | color:black | default state:open};' +
    '下身主层{style:pants | color:blue};连体{none};手腕手部{style:bracelet | color:gold};' };
  ctx.extensionSettings['st-chatu8-dna'] = { followMode: 'chat', records: { [key]: { entries: { 小葵: rec } } } };
  const hash = W.computeCoarseGarmentHash(rec);
  assert.match(hash, /^[0-9a-f]{8}$/);
  rec.服装DNA = rec.服装DNA.replace('cotton', 'silk').replace('open', 'closed').replace('gold', 'black');
  assert.equal(W.computeCoarseGarmentHash(rec), hash);
  assert.equal(W.computeCoarseGarmentHash({ clothing: {
    下身主层: { style: 'pants', color: 'blue' }, 连体: 'none',
    上身外层: { color: 'black', style: 'hoodie' }, 上身内层: { color: 'white', style: 'shirt' },
  } }), hash);
  const xml = saveXml('@cast|小葵|none\n@save|小葵|erotic|old look\n@save|小葵|swimsuit|navy suit');
  await W.parseAndApplyWardrobeSave(xml, key);
  assert.equal((await W.loadChatStore()).roles.小葵.eroticBaseHash, hash);
  const relay = async (mode = '色气暴改', gender = '仅女角') => (await W.buildWardrobeRelayPayloadAsync({
    chatKey: key, scanText: '小葵站在门口。', globalWardrobeMode: mode, globalWardrobeGender: gender,
  })).entryText;
  assert.match(await relay(), /👗衣柜已锁定\(erotic\).*old look/);
  assert.equal(await relay('色气暴改', '仅男角'), '');
  assert.match(await relay('泳装', '男女全员'), /👗衣柜已锁定\(swimsuit\).*navy suit/);
  rec.服装DNA = rec.服装DNA.replace('hoodie', 'jacket');
  assert.notEqual(W.computeCoarseGarmentHash(rec), hash);
  assert.match(await relay(), /🔥待定妆暴改.*@need_wardrobe_save=erotic/);
  assert.equal((await W.loadChatStore()).roles.小葵.eroticDirty, true);
  await W.parseAndApplyWardrobeSave(saveXml('@save|小葵|erotic|new look'), key);
  const s = await W.loadChatStore();
  assert.equal(s.roles.小葵.eroticDirty, false);
  assert.equal(s.roles.小葵.eroticBaseHash, W.computeCoarseGarmentHash(rec));
  s.roles.小葵.hardLockOutfit = true;
  s.roles.小葵.outfitOverride = 'erotic';
  await W.saveChatStore(s);
  rec.服装DNA = rec.服装DNA.replace('white', 'red');
  assert.match(await relay('泳装', '仅男角'), /🔒焊死定妆.*new look/);
  assert.equal((await W.loadChatStore()).roles.小葵.eroticDirty, false);
});

test('世界书按衣柜签名刷新和撤销，双核 19 切泳装只改造型条，普通绿灯仍按配置扫描最近一楼', async t => {
  const { W, ctx, atlas, key, writes } = fixture(t);
  atlas.buildIndex(pack());
  const s = W.createChatStore(key);
  s.roles.小葵 = W.createRole({ castStatus: 'native_bo', genderHint: 'f', basePrompt: 'red coat' });
  await W.saveChatStore(s);
  ctx.chat = [{ mes: '开场' }, { mes: '小葵与小希在院内。' }, { mes: '风停了。' }];
  await atlas.runSync(false);
  assert.equal(atlas.getLastDiag().skippedNoChange, false);
  assert.deepEqual(atlas.getLastMatched(), []);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].length, 2);
  const entry = writes[0].at(-1);
  assert.equal(entry.name, '[造型衣柜] 剧组锁定与试镜');
  assert.equal(entry.strategy.type, 'constant');
  assert.deepEqual(entry.strategy.keys, ['__同人图鉴_剧组造型衣柜__']);
  assert.equal(entry.position.order, 350);
  assert.match(entry.content, /red coat/);
  await atlas.runSync(false);
  assert.equal(atlas.getLastDiag().skippedNoChange, true);
  assert.equal(writes.length, 1);
  await W.parseAndApplyWardrobeSave(saveXml('@save|小葵|base|blue coat'), key);
  await atlas.runSync(false);
  assert.equal(writes.length, 2);
  assert.match(writes[1].at(-1).content, /blue coat/);
  connect(ctx, makePreset(atlas.DirectorDualCore));
  const bridge = atlas.DirectorBridge;
  assert.ok(bridge.commit(bridge.capture(), { kind: 'wardrobeMode', value: '泳装' }).ok);
  await atlas.runSync(false);
  assert.equal(writes.length, 3);
  assert.match(writes[2].at(-1).content, /👙待定妆泳装.*@need_wardrobe_save=swimsuit/);
  ctx.chat.push({ mes: '院子里空无一人。' });
  await atlas.runSync(false);
  assert.equal(writes.at(-1).length, 1);
  assert.equal(atlas.getLastDiag().skippedNoChange, false);
  assert.equal(atlas.atlasPublicApi.wardrobe, W);
});

test('独立 IDB 按访问顺序保留 60 个存档，跨加载恢复 36 名近期演员；排除整部作品优先于补池', async t => {
  const idb = memoryDb();
  const { W, atlas, env } = fixture(t, { idb });
  atlas.buildIndex(pack(45));
  for (let i = 0; i < 60; i++) {
    const s = W.createChatStore('chat' + i);
    s.manualAuditionArmed = true;
    s.roles.小希 = W.createRole({ basePrompt: 'look ' + i });
    await W.saveChatStore(s);
  }
  await W.loadChatStore('chat0');
  await W.saveChatStore(W.createChatStore('chat60'));
  const rows = idb.tables.get(DB).get('chats');
  assert.equal(rows.size, 60);
  assert.ok(rows.has('chat0') && !rows.has('chat1'));
  assert.ok(![...env.localMap.keys()].some(k => k.includes(DB)));
  for (let i = 0; i < 38; i++) {
    await W.parseAndApplyWardrobeSave(saveXml('@cast|角色甲|actor_' + i + ',work_' + Math.floor(i / 3)), 'chat' + (i + 2));
  }
  const lru = await W.getRecentCastLru();
  assert.equal(lru.length, 36);
  assert.equal(lru[0], 'cid_37');
  assert.ok(!lru.includes('cid_1'));
  const reloaded = fresh();
  t.after(() => reloaded.cleanupUI());
  const next = reloaded.WardrobeCasting;
  assert.deepEqual(await next.getRecentCastLru(), lru);
  assert.equal((await next.loadChatStore('chat0')).roles.小希.basePrompt, 'look 0');
  assert.deepEqual((await next.loadChatStore('chat1')).roles, {});
  const picks = await W.sampleCastingCandidates({ chatKey: 'other', greenlightHits: [hit(42)], limit: 12 });
  assert.equal(picks.length, 12);
  assert.ok(picks.every(p => p.wtag !== 'work_14'));
  assert.ok(picks.some(p => lru.includes(p.cid)));
  assert.equal(picks.filter(p => !lru.includes(p.cid)).length, 6);
});

test('无 IDB 回退存档可跨实例恢复，禁用自动试镜后只响应手动待选，禁用首套锁定不发 base', async t => {
  const { atlas, W, key, env } = fixture(t, {
    config: { wardrobeAutoAudition: false, wardrobeLockBaseWhenNoDna: false, wardrobeMinPosts: 666 },
  });
  atlas.buildIndex(pack());
  const daily = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '{小葵}「你好」' });
  assert.deepEqual(W.getConfig(), {
    wardrobeAutoAudition: false, wardrobeLockBaseWhenNoDna: false, wardrobeProtectCanonOutfit: true, wardrobeMinPosts: 50,
  });
  assert.throws(() => W.updateConfig({ wardrobeMinPosts: 25 }), /无效/);
  assert.equal(W.updateConfig({ wardrobeMinPosts: 0, wardrobeByChat: { forbidden: true } }).wardrobeMinPosts, 0);
  assert.equal(Object.hasOwn(W.getConfig(), 'wardrobeByChat'), false);
  assert.equal(daily.entryText, '');
  const s = W.createChatStore(key);
  s.roles.小葵 = W.createRole({ genderHint: 'f', hairHint: 'purple' });
  await W.saveChatStore(s);
  const manual = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, greenlightHits: [hit(0, '小葵')] });
  assert.match(manual.entryText, /纯骨相试镜池/);
  assert.doesNotMatch(manual.entryText, /need_wardrobe_save=base/);
  assert.ok(env.localMap.has(DB + ':chats:' + key));
  const reloaded = fresh();
  t.after(() => reloaded.cleanupUI());
  const recovered = await reloaded.WardrobeCasting.loadChatStore(key);
  assert.equal(Object.keys(recovered.activeCandidateMap).length, 10);
  assert.equal(recovered.roles.小葵.genderHint, 'f');
  assert.equal(env.localMap.get(CONFIG).includes('activeCandidateMap'), false);
  await reloaded.WardrobeCasting.parseAndApplyWardrobeSave(saveXml('@cast|小葵|C01'), key);
  assert.equal((await reloaded.WardrobeCasting.loadChatStore(key)).mutedGreenlightNames.小葵, true);
});

test('通用/第三方改名预设按特征自动识别服装演出并支持撤销，pri双核全体验20 零修复契约通过', t => {
  const { atlas, ctx } = fixture(t);
  const bridge = atlas.DirectorBridge;
  const thirdParty = {
    entries: [
      {
        id: 'cfg_0', enabled: true, role: 'system', triggerMode: 'always',
        content: '//* 别人自研画师预设\n{{setvar::生图数量::4}}\n{{setvar::服装演出模式::原装}}\n{{setvar::服装演出适用性别::仅女角}}\n{{setvar::服装演出全局专规::旧规则}}',
      },
    ],
  };
  ctx.extensionSettings['st-chatu8'] = {
    current_llm_request_type_profile: '日常',
    llm_request_type_configs: { image_gen: { context_profile: '第三方自研' } },
    test_context_profiles: { 第三方自研: thirdParty },
  };
  const v0 = bridge.capture();
  assert.equal(v0.connected, true);
  assert.equal(v0.adapter, 'generic');
  assert.equal(v0.wardrobeMode, '原装');
  assert.equal(v0.wardrobeGender, '仅女角');
  assert.deepEqual(bridge.getWardrobeSettings(), { wardrobeMode: '原装', wardrobeGender: '仅女角' });

  const r1 = bridge.commit(v0, { kind: 'ctrl-wardrobe-mode', id: 'gen_wardrobe', value: '色气暴改' });
  assert.equal(r1.ok, true);
  assert.equal(r1.view.wardrobeMode, '色气暴改');
  assert.match(thirdParty.entries[0].content, /\{\{setvar::服装演出模式::色气暴改\}\}/);
  assert.match(thirdParty.entries[0].content, /少的更少/);
  assert.deepEqual(bridge.getWardrobeSettings(), { wardrobeMode: '色气暴改', wardrobeGender: '仅女角' });

  const r2 = bridge.commit(r1.view, { kind: 'ctrl-wardrobe-gender', id: 'gen_wardrobe', value: '男女全员' });
  assert.equal(r2.ok, true);
  assert.deepEqual(bridge.getWardrobeSettings(), { wardrobeMode: '色气暴改', wardrobeGender: '男女全员' });

  const rUndo = bridge.commit(r2.view, { kind: 'ctrl-undo' });
  assert.equal(rUndo.ok, true);
  assert.equal(rUndo.view.wardrobeGender, '仅女角');

  const p20Path = 'C:/Users/18825/.gemini/antigravity/brain/b021d0e7-5504-48a1-999b-fb2b8180a6bb/.user_uploaded/media_1797935750697_6ce8b1a8.json';
  if (fs.existsSync(p20Path)) {
    const p20 = JSON.parse(fs.readFileSync(p20Path, 'utf8').replace(/^\uFEFF/, ''))['pri双核全体验20'];
    const d20 = atlas.DirectorDualCore.inspect(p20.entries);
    assert.equal(d20.error, undefined);
    assert.equal(d20.state.gen, 20);
    assert.equal(d20.state.repairs, 0);
    assert.deepEqual(d20.state.custom, []);
    assert.equal(d20.state.wardrobeMode, '原装');
    assert.equal(d20.state.wardrobeGender, '仅女角');
  }
});

test('对齐真实 st-chatu8-dna v4.2.6 分库结构（__shared__/globalOffCards/ip/别称/上下半身服装）与本聊天同人本尊精准选型', async t => {
  const { atlas, W, key, ctx } = fixture(t);
  atlas.buildIndex({
    volumes: ['Fate'], version: 'canon-override', outfits: [],
    records: [
      ['阿尔托莉雅（泳装弓阶）', ['阿尔托莉雅'], ['Fate'], '角色的tag是saber_swimsuit，作品名是fate_series。', 0, 0, 'saber_swimsuit', 'fate_series', 'cid_saber_swim'],
      ['阿尔托莉雅（常规剑阶）', ['阿尔托莉雅'], ['Fate'], '角色的tag是saber_classic，作品名是fate_series。', 0, 0, 'saber_classic', 'fate_series', 'cid_saber_classic'],
      ['林小希', ['林小希'], ['某作品'], '角色的tag是lin_xiaoxi，作品名是some_work。角色性别：女。', 0, 0, 'lin_xiaoxi', 'some_work', 'cid_lin'],
    ],
  });

  // 模拟真实 st-chatu8-dna v4.2.6：按存档分库 + 全局角色 + ip + 别称 + 上下半身服装
  ctx.extensionSettings['st-chatu8-dna'] = {
    followMode: 'chat',
    globalOffCards: {},
    records: {
      __shared__: {
        entries: {
          共享女仆: { _global: true, 姓名: '共享女仆', 别称: '小梅', ip: '无', 头部DNA: '银色长发、蓝瞳', 上半身服装: '白色衬衫', 下半身服装: '黑色短裙' },
        },
      },
      'actor.png::A': {
        entries: {
          呆毛王: { 姓名: '呆毛王', 别称: '亚瑟王、骑士王', ip: 'Fate', 头部DNA: '金色盘发、绿瞳', 上半身服装: '蓝色铠甲裙', 下半身服装: '金属护胫' },
        },
      },
    },
  };
  const dna1 = W.readChatu8DnaRecords(ctx);
  assert.ok(dna1.共享女仆 && dna1.呆毛王);
  const hash1 = W.computeCoarseGarmentHash(dna1.呆毛王);
  assert.ok(hash1.length === 8);

  // globalOffCards 关闭全局栏位后，不再读取 __shared__
  ctx.extensionSettings['st-chatu8-dna'].globalOffCards = { 'actor.png': true };
  const dna2 = W.readChatu8DnaRecords(ctx);
  assert.equal(dna2.共享女仆, undefined);
  assert.ok(dna2.呆毛王);

  // 呆毛王在 DNA 里 ip='Fate'，不进入待试镜原创池，且通过别称「骑士王」可检出出场
  const det = W.detectPresentAndNewRoles(W.createChatStore(key), '骑士王举起誓约胜利之剑。', [], [], dna2);
  assert.ok(det.presentNames.includes('呆毛王'));
  assert.equal(det.pendingNames.includes('呆毛王'), false);

  // 手动把「阿尔托莉雅」在本聊天指定为准确形态 cid_saber_classic：
  // 1) 同名泳装形态 cid_saber_swim 在本聊天被静默；2) 准确形态 cid_saber_classic 由 resolveBoundCanonHits 注入绿灯；3) 换聊天记录自动清零
  const res = await W.setRoleCanonicalCid('阿尔托莉雅', 'cid_saber_classic', key);
  assert.equal(res.ok, true);
  const filtered = await W.filterGreenlightHits(key, [
    { idx: 0, name: '阿尔托莉雅（泳装弓阶）', cid: 'cid_saber_swim', wtag: 'fate_series', matchedKeys: ['阿尔托莉雅'] },
  ], dna2);
  assert.equal(filtered.hits.length, 0);
  assert.equal(filtered.mutedHits.length, 1);

  const canonHits = await W.resolveBoundCanonHits(key, '阿尔托莉雅今天穿着常规盔甲登场。', dna2);
  assert.equal(canonHits.length, 1);
  assert.equal(canonHits[0].cid, 'cid_saber_classic');
  assert.equal(canonHits[0].viaWardrobeCanon, true);

  // 切换到新聊天 B：旧聊天的本尊覆盖绝不串档
  ctx.chatId = 'B';
  const keyB = atlas.Chatu8SnsStore.getCurrentChatKey(ctx);
  const canonHitsB = await W.resolveBoundCanonHits(keyB, '阿尔托莉雅登场。', dna2);
  assert.equal(canonHitsB.length, 0);
});

test('Phase 2 UI：导演台服装演出按钮、剧组衣柜抽屉与双Tab选角抽屉联动及 OverlayStack LIFO Esc 隔离', async t => {
  const { atlas, ctx, env } = fixture(t);
  atlas.buildIndex(pack(24));
  const preset = makePreset(atlas.DirectorDualCore, 19);
  connect(ctx, preset);
  await atlas.init();
  atlas.toggleModal();

  // 导演台应显示双核 19 服装演出与生效性别按钮，并可一键切换
  env.doc.querySelector('.fg-tab[data-tab="director"]').click();
  const pane = env.doc.getElementById('fg_pane_director');
  const eroticBtn = pane.querySelectorAll('[data-dir-action]').find(b => b.dataset.dirAction === 'wardrobeMode' && b.dataset.dirValue === '色气暴改');
  assert.ok(eroticBtn, '导演台应渲染色气暴改按钮');
  const modal = env.doc.getElementById('st_fanwork_greenlight_v1_modal');
  modal.dispatchEvent({ type: 'click', target: eroticBtn, stopPropagation() {} });
  assert.equal(atlas.DirectorBridge.getWardrobeSettings().wardrobeMode, '色气暴改');

  // 状态页入口按钮应同步显示 🔥暴改，且点击后打开剧组衣柜抽屉
  atlas.WardrobeUI.syncStatusEntry();
  const crewEntryBtn = env.doc.getElementById('fg_open_wardrobe_crew');
  assert.ok(crewEntryBtn && crewEntryBtn.textContent.includes('暴改'));
  await atlas.WardrobeUI.openCrewDrawer();
  await new Promise(r => setTimeout(r, 30));
  const crewDlg = env.doc.getElementById('fg_wardrobe_crew_dlg');
  assert.ok(crewDlg && (crewDlg.open || crewDlg.getAttribute('open') !== null));

  // 在剧组抽屉中打开双 Tab 选角抽屉并验证 OverlayStack 严格 LIFO Esc
  await atlas.WardrobeUI.openPickerDrawer('林小希', 'catalog');
  await new Promise(r => setTimeout(r, 30));
  const pickerDlg = env.doc.getElementById('fg_wardrobe_picker_dlg');
  assert.ok(pickerDlg && (pickerDlg.open || pickerDlg.getAttribute('open') !== null));
  assert.deepEqual(atlas.OverlayStack.list(), ['atlas-modal', 'wardrobe-crew', 'wardrobe-picker']);

  env.pressEscape();
  assert.equal(Boolean(pickerDlg.open || pickerDlg.getAttribute('open') !== null), false);
  assert.equal(Boolean(crewDlg.open || crewDlg.getAttribute('open') !== null), true);

  env.pressEscape();
  assert.equal(Boolean(crewDlg.open || crewDlg.getAttribute('open') !== null), false);
  assert.equal(env.doc.getElementById('st_fanwork_greenlight_v1_backdrop').classList.contains('open'), true);

  env.pressEscape();
  assert.equal(env.doc.getElementById('st_fanwork_greenlight_v1_backdrop').classList.contains('open'), false);
  assert.deepEqual(atlas.OverlayStack.list(), []);
});

test('v6.8.1 导演台生图数量加减按钮防抖合并：连点 5 次即时回显且仅落盘 1 次，关窗立即冲刷不丢值', async t => {
  const { atlas, ctx, env } = fixture(t);
  let saveCalls = 0;
  ctx.saveSettingsDebounced = () => { saveCalls++; };
  const preset = makePreset(atlas.DirectorDualCore, 19);
  connect(ctx, preset);
  await atlas.init();
  atlas.toggleModal();

  const modal = env.doc.getElementById('st_fanwork_greenlight_v1_modal');
  const pane = env.doc.getElementById('fg_pane_director');
  env.doc.querySelector('.fg-tab[data-tab="director"]').click();
  const plusBtn = pane.querySelectorAll('[data-dir-action]').find(b => b.dataset.dirAction === 'step' && b.dataset.dirNumber === 'count' && b.dataset.dirValue === '1');
  const countInput = pane.querySelectorAll('[data-dir-input]').find(el => el.dataset.dirInput === 'count');
  assert.ok(plusBtn && countInput);
  assert.equal(countInput.value, '7');

  for (let i = 0; i < 5; i++) {
    modal.dispatchEvent({ type: 'click', target: plusBtn, stopPropagation() {}, preventDefault() {} });
  }
  assert.equal(countInput.value, '12', '连点 5 次应 0 延迟即时更新到 12');
  assert.equal(saveCalls, 0, '连点期间不应反复同步触发 saveSettings 导致卡顿');

  // 立即关闭弹窗应自动冲刷未提交的步进值，只落盘 1 次
  atlas.toggleModal();
  assert.equal(saveCalls, 1, '关闭弹窗时应一次性落盘');
  assert.equal(atlas.DirectorBridge.capture().count, 12, '持久化后的生图数量应精确为 12');
});

test('v6.8.2 中英文 11 色瞳色解析、DNA/正文提取与智能推荐发色+瞳色精准优先匹配', async t => {
  const { atlas, W, key } = fixture(t);
  assert.ok(W.eyeMaskOf('绿瞳') > 0);
  assert.ok(W.eyeMaskOf('亮粉色竖瞳') > 0);
  assert.equal(W.eyeMaskOf('异色瞳'), 1 << 24);
  assert.equal(W.eyeMaskOf('蓝瞳'), 1 << 14);
  assert.ok(W.eyeMaskOf('amber') > 0);
  assert.equal(W.eyeMaskOf('红发黑裙'), 0, '非瞳色词不应误判为瞳色');

  // 构造 10 名紫发女角，其中仅第 1 名为红瞳，其余为蓝瞳
  const recs = Array.from({ length: 10 }, (_, i) => {
    const eyeTag = i === 0 ? 'red_eyes' : 'blue_eyes';
    const text = `角色的tag是eye_actor_${i}，作品名是eye_work_${i}。角色的外貌tag是purple_hair, ${eyeTag}。角色性别：女。`;
    return ['瞳测试' + i, ['瞳测试' + i], [], text, 0, 0, 'eye_actor_' + i, 'eye_work_' + i, 'cid_eye_' + i];
  });
  atlas.buildIndex({ volumes: ['瞳测试'], version: 'v682-eye', outfits: [], records: recs });

  // 1) 通过 DNA 中文头部DNA「紫发、绯红竖瞳」提取性别/发色/瞳色
  const hints = W.getRoleTraitHints(
    W.createRole({ genderHint: '女' }),
    { 头部DNA: '紫发、绯红竖瞳' },
  );
  assert.ok(hints.genderMask === 1 && hints.hairMask > 0 && hints.eyeMask > 0);
  const smart = await W.sampleCastingCandidates({
    chatKey: key, seedKey: '绯瞳角色', genderMask: hints.genderMask, hairMask: hints.hairMask, eyeMask: hints.eyeMask, limit: 8,
  });
  assert.equal(smart[0].cid, 'cid_eye_0', '性别+发色+红瞳全中候选必须排在智能推荐首位');

  // 2) 无 DNA 时直接从正文「{紫月}(银紫长发、红瞳)「你好」」提取中文瞳色并精准置顶
  const payload = await W.buildWardrobeRelayPayloadAsync({
    chatKey: key, scanText: '{紫月}(紫发红瞳的少女)「你好」', dnaRecords: null,
  });
  assert.match(payload.entryText, /#C01 \| 0\.8::eye_actor_0, eye_work_0::/);
});
