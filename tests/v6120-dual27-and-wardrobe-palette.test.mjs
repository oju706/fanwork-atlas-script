import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mounted, env } from './helpers/v690-director.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

test('v6120-1. 双核27 56态矩阵 + 单载体独立控字（含 card_only / 排除⑤杂志）+ 物理门控恒定46条激活', async t => {
  const { D, B, P, pane, click } = await mounted(t, 27);
  const v0 = B.capture();
  assert.equal(v0.gen, 27);
  assert.equal(v0.repairs, 0);
  assert.equal(D.capabilities(27).perCarrierText, true);
  assert.equal(D.capabilities(24).perCarrierText, false);

  // ⑤风味杂志绝不渲染独立控字胶囊，也不允许进入 carrierTextMap
  const magazinePill = pane.querySelector('[data-dir-action="v23-ctext"][data-dir-value="magazine"]');
  assert.equal(magazinePill, null, '⑤风味杂志绝不能渲染独立控字胶囊');
  assert.deepEqual(D.sanitizeCarrierTextMap({ magazine: 'off', s_base: 'off', folio: 'card_only', postcard: 'card_only' }), {
    s_base: 'off',
    folio: 'card_only',
  });

  // 切到单格_轮换，开启全局文字
  click('mode', '单格_轮换');
  click('bubble');
  assert.equal(B.capture().bubble, '开');

  // 点击 s_base 胶囊：follow -> on -> off
  click('v23-ctext', 's_base');
  click('v23-ctext', 's_base');
  // 点击 folio 胶囊：follow -> on -> card_only
  click('v23-ctext', 'folio');
  click('v23-ctext', 'folio');
  // 点击 polaroid 胶囊：follow -> on -> off
  click('v23-ctext', 'polaroid');
  click('v23-ctext', 'polaroid');

  const v1 = B.capture();
  assert.equal(v1.repairs, 0);
  assert.equal(v1.polaroidCustom, false, '拍立得单独设无字时不应误报作者自定义款式');
  assert.deepEqual(v1.carrierTextMap, { s_base: 'off', polaroid: 'off', folio: 'card_only' });

  // 验证 #00 写入内容与前端协议联动
  const centerEntry = B.capture().connected ? globalThis.SillyTavern.getContext().extensionSettings['st-chatu8'].test_context_profiles['当前'].entries.find(e => e.id === 'center') : null;
  assert.ok(centerEntry.content.includes('纯净无框原画底盘=[🔇画内无字]'));
  assert.ok(centerEntry.content.includes('①拍立得=[🔇画内无字]'));
  assert.ok(centerEntry.content.includes('⑧秘藏手札=[📖画内无字·留互动卡]'));
  assert.ok(centerEntry.content.includes('⑤风味杂志=[跟随全局:有字]'));
  assert.ok(centerEntry.content.includes('<folio_note>'), 'card_only 模式下仍保留 <folio_note> 前端协议');

  // 单载体专场模式：切到 单格_手札（当前 folio = card_only），物理门控保持 _开
  click('mode', '单格_手札');
  assert.equal(B.capture().repairs, 0);
  assert.equal(D.effectiveBubble(B.capture(), '单格_手札'), '开');

  // 切为 🔇 强制无字 -> 物理门控切入 _关
  click('v23-ctext-set', 'off');
  assert.equal(B.capture().repairs, 0);
  assert.equal(D.effectiveBubble(B.capture(), '单格_手札'), '关');

  // 彩蛋按载体独立控字：双格手札 card_only 留 <folio_note> 但画内无字，杂志封面固定随全局
  const eggCardOnly = D.describeSingleEggCarrierSpec('双格手札', true, '轻小表情', { folio: 'card_only' });
  assert.ok(eggCardOnly.includes('画内无字·留互动卡') && eggCardOnly.includes('<folio_note>'));
  const eggMag = D.describeSingleEggCarrierSpec('杂志封面', true, '轻小表情', { magazine: 'off' });
  assert.ok(eggMag.includes('Text: 4~10字封面标题'), '杂志封面彩蛋固定跟随全局文字不受单载体覆写');

  // 保存为 DirectorProfiles 方案（sourceGen = 27）并验证无报错且携带 carrierTextMap
  const savedProfile = P.saveCurrent('双核27控字方案');
  assert.equal(savedProfile.sourceGen, 27);
  assert.equal(savedProfile.payload.carrierTextMap.folio, 'off');

  // 遍历全部 14 模式 × 2 气泡 × 2 彩蛋 = 56 态（在预设条目上验证 repairs === 0）
  const rawPreset = globalThis.SillyTavern.getContext().extensionSettings['st-chatu8'].test_context_profiles['当前'];
  for (const m of D.MODES) {
    for (const bub of ['开', '关']) {
      for (const egg of ['开', '关']) {
        const snap = D.inspect(rawPreset.entries);
        assert.ok(!snap.error);
        const planned = D.planBatch(snap, { mode: m.key, bubble: bub, egg });
        for (const ch of planned.changes) ch.item[ch.key] = ch.value;
        const after = D.inspect(rawPreset.entries);
        assert.ok(!after.error, `模式 ${m.key}/${bub}/${egg} inspect 报错`);
        assert.equal(after.state.repairs, 0, `模式 ${m.key}/${bub}/${egg} repairs 不为 0`);
      }
    }
  }
});

test('v6120-2. 旧版双核24向下兼容：自动隐藏单载体控字胶囊且零报错', async t => {
  const { B, pane, byId } = await mounted(t, 24);
  const v = B.capture();
  assert.equal(v.gen, 24);
  assert.equal(v.repairs, 0);
  const pills = pane.querySelectorAll('[data-dir-cap]').filter(el => el.dataset.dirCap === 'perCarrierText');
  assert.ok(pills.length > 0);
  assert.ok(pills.every(el => el.hidden === true), 'gen=24 时所有单载体控字胶囊必须隐藏');
  assert.equal(byId('fg_sub_standalone_ctext').hidden, true);
});

test('v6120-3. 若存在真实 pri双核全体验27.json，实测 inspect gen=27、46条激活、0修复', t => {
  const candidates = [
    'C:/Users/18825/.gemini/antigravity/brain/b021d0e7-5504-48a1-999b-fb2b8180a6bb/.user_uploaded/media_1798218845447_d6a78454.json',
    'C:/Users/18825/.gemini/antigravity/brain/b021d0e7-5504-48a1-999b-fb2b8180a6bb/.user_uploaded/media_1798216688284_28ece057.json',
  ];
  const realPath = candidates.find(p => fs.existsSync(p));
  if (!realPath) return t.skip('未提供本地 pri双核全体验27.json 副本');
  const { D } = env(t, 27);
  const json = JSON.parse(fs.readFileSync(realPath, 'utf8'));
  const entries = json['pri双核全体验27'].entries;
  const inspected = D.inspect(entries);
  assert.ok(!inspected.error, '真实 27 预设 inspect 不应报错: ' + inspected.error);
  assert.equal(inspected.state.gen, 27);
  assert.equal(inspected.state.totalEntries, 113);
  assert.equal(inspected.state.activeEntries, 46);
  assert.equal(inspected.state.repairs, 0);

  // 在真实 27 预设上执行单载体控字并验证仍恒定 46 条激活
  const planned = D.planBatch(inspected, { mode: '单格_轮换', bubble: '开', carrierTextMap: { s_base: 'off', folio: 'card_only' } });
  const overlay = new Map(planned.changes.map(c => [c.item, { ...c.item, [c.key]: c.value }]));
  const after = D.inspect(entries.map(e => overlay.get(e) || e));
  assert.ok(!after.error);
  assert.equal(after.state.activeEntries, 46);
  assert.equal(after.state.repairs, 0);
  assert.deepEqual(after.state.carrierTextMap, { s_base: 'off', folio: 'card_only' });
});

test('v6120-4. 衣柜5列@save解析 + 10万库skin.outfitTags投喂 + 6人均衡A/B/C轮转 + 零服装UC + 改色强制废弃旧版重做', async t => {
  const { atlas } = env(t, 27);
  const W = atlas.WardrobeCasting;
  const T = atlas.WardrobeThemes;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();

  // 构造含原作常服 outfitTags 的图鉴记录
  atlas.buildIndex({
    version: 'v6120-test',
    workMeta: { test_work: { cnLabel: '测试作品', sub: '动画' } },
    records: [
      ['琴歌', ['琴歌'], ['测试作品'], '角色的tag是qinge_test，作品名是test_work，外貌tag是1girl, pink hair, blue eyes，服装tag是white sailor shirt, navy pleated skirt, red ribbon。', 0, 0, 'qinge_test', 'test_work', 'cid_qinge', 0],
    ],
  });

  // 6 名女角同框穿 theme:swimsuit，检验：2A+2B+2C 均衡轮转 + 零光板比基尼 + 零服装冲突UC + 第4人起带细分差异提示 + 琴歌投喂 skin.outfitTags
  const st = await W.loadChatStore(key);
  st.globalHangerMode = 'theme:swimsuit';
  const names = ['琴歌', '白璃', '铃音', '绯樱', '暮雪', '星语'];
  for (const n of names) {
    st.roles[n] = W.createRole({
      genderHint: '女', hairHint: 1 << 4, eyeHint: 1 << 2,
      ...(n === '琴歌' ? { identityMode: 'oc', castStatus: 'bound', castingPrimaryCid: 'cid_qinge', skinSource: 'manual', skinMetaSnap: { cid: 'cid_qinge', ctag: 'qinge_test', wtag: 'test_work', tags: ['1girl', 'pink hair', 'blue eyes'], outfitTags: ['white sailor shirt', 'navy pleated skirt', 'red ribbon'], trait: 1 } } : {}),
    });
  }
  await W.saveChatStore(st);

  const floors = [{ id: 1, is_user: false, mes: names.map(n => `【${n}】笑着走向海边。`).join('') }];
  const relay = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: floors[0].mes, recentFloors: floors });
  const lines = relay.entryText.split('\n').filter(l => l.startsWith('- '));
  assert.equal(lines.length, 6);

  const subCounts = { A: 0, B: 0, C: 0 };
  let dupHintCount = 0;
  for (const line of lines) {
    const m = line.match(/\[([ABC])款·/);
    assert.ok(m, '每个角色指令必须分配明确子版型: ' + line);
    subCounts[m[1]]++;
    assert.ok(!/\bbikini\b/i.test(line), '泳装配方禁止退回光板英文 bikini');
    assert.ok(!/uc:[^\n]*(?:sarong|swim skirt|cover-up)/i.test(line), '严禁向 <uc> 额外注入服装互斥词');
    if (line.includes('同款多人细分差异')) dupHintCount++;
  }
  assert.deepEqual(subCounts, { A: 2, B: 2, C: 2 }, '6人同框穿同款必须均衡分配为 2A+2B+2C');
  assert.equal(dupHintCount, 3, '第4~6人触发同版型复用时必须附带细节差异提示');

  const qingeLine = lines.find(l => l.startsWith('- 琴歌：'));
  assert.ok(qingeLine.includes('white sailor shirt, navy pleated skirt, red ribbon'), '无本地 base 时应投喂 10 万库 skin.outfitTags 原作常服参考');

  // 5列 @save 与旧4列 @save 兼容解析
  const saveReply = `<wardrobe_save>
@save|琴歌|theme:swimsuit|crimson halter swim top; yellow frilled swim skirt; white ribbon|A,红+黄
@save|白璃|theme:swimsuit|ice blue one-piece swimsuit; sheer sarong wrap; silver anklet
</wardrobe_save>`;
  const res = await W.parseAndApplyWardrobeSave(saveReply, key, null, null, null, { floorId: 1 });
  assert.equal(res.applied, true);
  const afterSave = await W.loadChatStore(key);
  assert.equal(afterSave.roles['琴歌'].hangers['theme:swimsuit'].subType, 'A');
  assert.equal(afterSave.roles['琴歌'].hangers['theme:swimsuit'].primaryColor, '红');
  assert.equal(afterSave.roles['琴歌'].hangers['theme:swimsuit'].secondaryColor, '黄');
  assert.equal(afterSave.roles['琴歌'].hangers['theme:swimsuit'].paletteVer, 1);
  assert.equal(afterSave.roles['白璃'].hangers['theme:swimsuit'].paletteVer, 1, '旧4列回传也应置 paletteVer=1 防死循环');

  // 玩家将琴歌从「红+黄」改为「紫+白」：自动标脏未加锁非 base 衣架，并在下轮指令中显式要求废弃旧版(A款·红+黄)
  const palRes = await W.setRolePaletteOrSubType('琴歌', { primary: 'purple', secondary: 'white' }, key);
  assert.equal(palRes.changed, true);
  assert.equal(palRes.dirtyCount, 1);
  const relay2 = await W.buildWardrobeRelayPayloadAsync({ chatKey: key, scanText: '【琴歌】准备换上新配色泳装。', recentFloors: [{ id: 2, is_user: false, mes: '【琴歌】准备换上新配色泳装。' }] });
  assert.ok(relay2.entryText.includes('废弃旧版(A款·红+黄)'), '改色重做指令必须显式告知 AI 废弃旧配色');
  assert.ok(relay2.entryText.includes('紫(violet-purple)') && relay2.entryText.includes('白(clean white trim and accents)'));
});

test('v6120-5. 旧档升级确认横幅机制（绝不静默标脏，确认后保护base与已锁衣架）+ CSS 0 rgba 红线', async t => {
  const { atlas } = env(t, 27);
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();

  // 模拟旧聊天存档（paletteSchemaRev = 0），含 base、已加锁 erotic、未加锁旧 swimsuit
  const st = await W.loadChatStore(key);
  st.paletteSchemaRev = 0;
  st.roles['旧角色'] = W.createRole({
    hangers: {
      base: { upper: 'white shirt', lower: 'blue skirt', details: 'ribbon', dirty: false },
      erotic: { upper: 'sheer top', lower: 'mini skirt', details: 'no bra', dirty: false },
      'theme:swimsuit': { upper: 'red bikini', lower: 'red bottom', details: 'old', dirty: false },
    },
    lockedSlots: { erotic: true },
  });
  await W.saveChatStore(st);

  // 加载时绝不静默标脏
  const loaded = await W.loadChatStore(key, { refresh: true });
  assert.equal(loaded.roles['旧角色'].hangers['theme:swimsuit'].dirty, false, '加载旧档不应静默标脏');
  assert.equal(W.countLegacyUnupgradedHangers(loaded), 1, '应精准检出 1 件未锁旧版非 base 衣架');

  // 用户点确认一键重做：仅标脏未锁的旧 swimsuit，100% 保留 base 与已加锁 erotic，且置 paletteSchemaRev = 1
  const up = await W.confirmLegacyPaletteUpgrade(key, true);
  assert.equal(up.ok, true);
  assert.equal(up.count, 1);
  assert.equal(up.store.paletteSchemaRev, 1);
  assert.equal(up.store.roles['旧角色'].hangers.base.dirty, false, 'base 日常原装必须 100% 保护');
  assert.equal(up.store.roles['旧角色'].hangers.erotic.dirty, false, '已手动🔒加锁衣架必须 100% 保护');
  assert.equal(up.store.roles['旧角色'].hangers['theme:swimsuit'].dirty, true, '未加锁旧版主题衣架应标脏待重做');
  assert.equal(W.countLegacyUnupgradedHangers(up.store), 0);

  // CSS 静态规范红线核查
  const css = fs.readFileSync(path.join(ROOT, 'src', 'director', 'director.css'), 'utf8');
  assert.ok(!/rgba\s*\(/i.test(css), 'director.css 严禁出现 rgba(...)');
  assert.ok(!/font-weight\s*:\s*650/i.test(css), 'director.css 严禁出现 font-weight: 650');
});

test('v6120-6. 🎀 内衣走光构图发力、物理视线裁剪与 sfw/sensitive 分级松绑（含三档风味与 A/B/C 零破衣词）', t => {
  const { D, atlas } = env(t, 27);
  const T = atlas.WardrobeThemes;
  for (const flavor of ['natural50', 'strappy', 'cotton']) {
    for (const total of [2, 7]) {
      const vars = D.buildWardrobeGlobalVars('内衣走光', '仅女角', total, {
        peekQuotaMode: total === 2 ? 'all' : 'default70',
        lingerieFlavor: flavor,
      });
      const rule = vars['服装演出全局专规'];
      assert.ok(rule.includes('平地自然站直、平视看过去完全得体零走光'), `${flavor} 须守平地站直平视完全得体底线`);
      assert.ok(rule.includes('物理视线'), `${flavor} 须含物理视线裁剪规则`);
      assert.ok(rule.includes('sfw, rating:sensitive'), `${flavor} 须采用 sfw, rating:sensitive`);
      assert.ok(!rule.includes('garter thigh straps'), `${flavor} 严禁残留 garter thigh straps`);
      assert.ok(!rule.includes('side-tie'), `${flavor} 严禁残留 side-tie 露胯词`);
      assert.ok(!rule.includes('高开叉裙'), `${flavor} 严禁残留高开叉裙诱导词`);
      assert.ok(!rule.includes('保底 `nsfw, rating:questionable`'), `${flavor} 严禁强绑 questionable 分级`);
      assert.ok(!rule.includes('100% 原样照抄该锁定三段串'), `${flavor} 须解开盲目全抄内衣词死锁`);
    }
  }
  const strappyTodo = T.buildHangerTodoLine('林月', 'lingerie_peek', 1, '', { lingerieFlavor: 'strappy' });
  assert.ok(strappyTodo.includes('平地站直平视完全得体零走光') && strappyTodo.includes('worn underneath outer clothes'));
  assert.ok(!strappyTodo.includes('吊带袜环'));
  for (const st of ['A', 'B', 'C']) {
    const subTodo = T.buildHangerTodoLine('林月', 'lingerie_peek', 1, '', { subType: st, lingerieFlavor: 'strappy' });
    assert.ok(subTodo.includes('平地自然站直平视完全得体零走光'), `子版型 ${st} 须守得体底线`);
    assert.ok(!subTodo.includes('袜带扣') && !subTodo.includes('单侧滑肩'), `子版型 ${st} 禁残留滑肩/袜带扣`);
  }
});
