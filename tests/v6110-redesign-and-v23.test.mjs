import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mounted } from './helpers/v690-director.mjs';

function pack(n = 6) {
  const records = [];
  for (let i = 0; i < n; i++) {
    records.push([
      `角色${i}`, `actor_${i}`, `work_${i % 2}`, `actor_${i}`,
      '', '', '', `work_${i % 2}`, `cid_${i}`,
      '1girl, silver hair, long hair, red eyes', '', 800 - i * 50,
    ]);
  }
  return { version: '2026.12.25-test', workMeta: { work_0: { cnLabel: '测试作品A', sub: '手游' }, work_1: { cnLabel: '测试作品B', sub: '动画' } }, records };
}

test('v6110-1. 预设区 4 工作区、防误触单/多格切换与零重复复选框核验', async t => {
  const { pane, byId, click, B, saves } = await mounted(t, 23);
  assert.equal(byId('fg_ws_visual').hidden, false);
  assert.equal(byId('fg_ws_wardrobe').hidden, true);
  assert.equal(byId('fg_ws_egg').hidden, true);
  assert.equal(byId('fg_ws_tools').hidden, true);
  // 默认只显示单格 9 种，隐藏多格 5 种
  assert.equal(byId('fg_dir_modes_single').hidden, false);
  assert.equal(byId('fg_dir_modes_manga').hidden, true);
  // 点击多格只预览并弹出防误触确认条，不盲目写入预设
  click('switch-engine', '多格');
  assert.equal(saves(), 0);
  assert.equal(byId('fg_dir_modes_manga').hidden, false);
  assert.equal(byId('fg_dir_eng_preview').hidden, false);
  click('confirm-engine');
  assert.equal(saves(), 1);
  assert.equal(B.capture().engine, '多格');
  assert.equal(byId('fg_dir_eng_preview').hidden, true);
  // 全预设页零重复复选框
  const allWdCbs = pane.querySelectorAll('[data-dir-wd-cfg]');
  assert.equal(allWdCbs.filter(el => el.dataset.dirWdCfg === 'wardrobeLockBaseWhenNoDna').length, 1, '新角色自动建档与记原装只出现一次');
  assert.equal(allWdCbs.filter(el => el.dataset.dirWdCfg === 'wardrobeProtectCanonOutfit').length, 1, '原作角色服装保护只出现一次');
});

test('v6110-2. 预设区本场角色快挑一步直开挑脸画廊与单人豁免正常穿', async t => {
  const { atlas, pane, byId, click } = await mounted(t, 23);
  const p = pack(6);
  atlas.buildIndex(p);
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();
  const st = await W.loadChatStore(key);
  st.roles['白璃'] = W.createRole({ genderHint: '女', hairHint: 1 << 4, eyeHint: 1 << 2, castingPrimaryCid: p.records[1][8] });
  await W.saveChatStore(st);
  click('refresh');
  click('ws', 'wardrobe');

  const qcHtml = byId('fg_dir_quickcast_body').innerHTML;
  assert.ok(qcHtml.includes('白璃'), '本场快挑条应显示已绑脸角色');
  assert.ok(qcHtml.includes('data-dir-action="dir-qc-pick"'), '应有一步挑脸按钮');

  // 单人行内下拉切为「🛡️ 锁正常穿(免改)」立即写入 outfitOverride = original
  const sel = pane.querySelectorAll('[data-dir-qc-outfit]').find(el => el.dataset.dirQcOutfit === '白璃');
  assert.ok(sel, '应存在白璃的穿衣快捷下拉');
  sel.value = 'original';
  pane.dispatchEvent({ type: 'change', target: sel });
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).roles['白璃'].outfitOverride, 'original');

  // 点击 [🎭 换脸] 一步直开挑脸画廊，不绕道先开衣柜总弹窗
  click('dir-qc-pick', '白璃');
  await new Promise(r => setTimeout(r, 60));
  const pickerDlg = byId('fg_wardrobe_picker_dlg');
  const crewDlg = byId('fg_wardrobe_crew_dlg');
  assert.ok(pickerDlg && (pickerDlg.open || pickerDlg.getAttribute('open') !== null), '挑脸弹窗应直接打开');
  assert.ok(!crewDlg || (!crewDlg.open && crewDlg.getAttribute('open') === null), '不得绕道打开大衣柜弹窗');
});

test('v6110-3. 大白话模糊搜索切工作区与高亮卡片', async t => {
  const { byId, click } = await mounted(t, 23);
  const q = byId('fg_dir_query');
  for (const [term, expectId, expectWs] of [
    ['走光张数', 'peekQuota', 'wardrobe'],
    ['短裙', 'lingerieStyle', 'wardrobe'],
    ['挑脸', 'crew', 'wardrobe'],
    ['彩蛋拍立得', 'eggMode', 'egg'],
    ['恢复全局', 'wardrobeMode', 'wardrobe'],
  ]) {
    q.value = term;
    q.dispatchEvent({ type: 'input' });
    const hits = byId('fg_dir_hits');
    assert.ok(hits.innerHTML.includes(`data-dir-value="${expectId}"`), `搜「${term}」应命中 ${expectId}`);
    click('jump', expectId, hits);
    assert.equal(byId('fg_ws_' + expectWs).hidden, false, `点击「${term}」应切到 ${expectWs}`);
  }
});

test('v6110-4,5,6. 衣柜顶栏瘦身、双子卡默认折叠英文画图词、3选1身份不丢皮套与纯视觉挑脸名片', async t => {
  const { atlas, byId, ctx } = await mounted(t, 23);
  const p = pack(6);
  atlas.buildIndex(p);
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();
  const cid = p.records[1][8];
  ctx.chat = [
    { name: '开场白', is_user: false, mes: '序章开始' },
    { name: '林月', is_user: false, mes: '{林月}「你好」' },
  ];
  const st = await W.loadChatStore(key);
  st.roles['林月'] = W.createRole({
    genderHint: '女', hairHint: 1 << 4, eyeHint: 1 << 2,
    castingPrimaryCid: cid, identityMode: 'oc', castStatus: 'bound',
    hangers: { base: { upper: 'white shirt', lower: 'navy skirt', details: 'ribbon tie', dirty: false } },
  });
  await W.saveChatStore(st);
  await atlas.WardrobeUI.openCrewDrawer();
  const crewDlg = byId('fg_wardrobe_crew_dlg');
  const wdBtn = (act, val, root = crewDlg) => root.querySelectorAll('[data-wd-act]').find(b => b.dataset.wdAct === act && (val === undefined || b.dataset.wdVal === val));
  const clickWd = (b, dlg = crewDlg) => { assert.ok(b); dlg.dispatchEvent({ type: 'click', target: b, stopPropagation() {}, preventDefault() {} }); };

  const html = crewDlg.innerHTML;
  assert.ok(html.includes('fg-wd-topbar'), '应渲染瘦身单行顶栏');
  assert.ok(html.includes('fg-wd-global-strip'), '应渲染单行紧凑全局穿衣条');
  assert.ok(!html.includes('fg-wd-rules-box'), '配脸规则默认折叠');
  assert.ok(html.includes('data-wd-card="林月"'), '应渲染林月角色卡');
  assert.ok(html.includes('fg-wd-card-grid'), '角色卡应采用双子卡网格');
  assert.ok(!html.includes('<code>'), '角色卡默认不摊开英文画图词 <code>');

  // 3 选 1 身份胶囊切换不误删已选皮套
  assert.ok(html.includes('原创长相（不套脸）') && html.includes('借动漫脸（只借五官）') && html.includes('动漫原角色（她本人）'));
  const roleBtn = (act, val) => crewDlg.querySelectorAll('[data-wd-act]').find(b => b.dataset.wdRole === '林月' && b.dataset.wdAct === act && (val === undefined || b.dataset.wdVal === val));
  clickWd(roleBtn('identity-plain', 'native'));
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).roles['林月'].savedBorrowCid, cid, '切到按小说描写画时须暂存原选皮套');
  clickWd(roleBtn('identity-plain', 'borrow'));
  await new Promise(r => setTimeout(r, 40));
  assert.equal((await W.loadChatStore(key)).roles['林月'].castingPrimaryCid, cid, '切回借动漫角色脸须无损恢复皮套');

  // 展开衣架盒按 3 段中文标展示
  clickWd(roleBtn('slots'));
  await new Promise(r => setTimeout(r, 40));
  const cardAfterSlots = crewDlg.innerHTML;
  assert.ok(cardAfterSlots.includes('👕 上装') && cardAfterSlots.includes('🩳 下装') && cardAfterSlots.includes('✨ 细节与内搭'));

  // 打开挑脸画廊（全部角色）：候选卡默认不含 <code> 预览块，点 [词 ▾] 才展开
  await atlas.WardrobeUI.openPickerDrawer('林月', 'catalog');
  await new Promise(r => setTimeout(r, 80));
  const pickerDlg = byId('fg_wardrobe_picker_dlg');
  const resultsEl = byId('fg_wd_picker_results') || pickerDlg;
  assert.ok(resultsEl.innerHTML.includes('fg-wd-cand'), '挑脸画廊应渲染候选名片');
  assert.ok(!resultsEl.innerHTML.includes('<code>'), '候选卡默认不渲染英文 <code> 预览框');
  const toggleWordsBtn = resultsEl.querySelectorAll('[data-wp-act]').find(b => b.dataset.wpAct === 'toggle-cand-words');
  clickWd(toggleWordsBtn, pickerDlg);
  await new Promise(r => setTimeout(r, 30));
  assert.ok((byId('fg_wd_picker_results') || pickerDlg).innerHTML.includes('<code>'), '点击 [词 ▾] 后按需展开英文画图词');
});

test('v6110-7. 新功能 #15：自定义每轮走光张数与正片张数缩小时上限自动收敛', async t => {
  const { atlas, click, B, preset, cfg } = await mounted(t, 23);
  click('count', '7');
  click('ws', 'wardrobe');
  click('wardrobeMode', '色气暴改');
  // 点精确步进调到 3 张（默认7成=5，减两次到 3）
  click('v23-peek-step', '-1');
  click('v23-peek-step', '-1');
  let c0 = preset.entries[1].content;
  assert.match(c0, /本轮共 7 张正片中精准安排 3 张走光构图，其余 4 张保持自然常规叙事机位/);
  // 将正片张数缩小为 2，走光张数上限须自动收敛为 2
  B.commit(B.capture(), { kind: 'count', value: 2 });
  c0 = preset.entries[1].content;
  assert.match(c0, /本轮共 2 张正片全部 2 张采用走光窥视构图/);
  assert.equal(atlas.DirectorDualCore.resolvePeekQuotaCount(2, cfg().directorV23), 2);
});

test('v6110-8. 新功能 #16：内衣走光 70→50cm 防外穿默认与 3 档风味/自定义款式', async t => {
  const { atlas, byId, click, preset } = await mounted(t, 23);
  click('ws', 'wardrobe');
  click('wardrobeMode', '内衣走光');
  let rule = preset.entries[1].content;
  assert.doesNotMatch(rule, /1\.1::[^:]*micro-bra::/, '严禁保留 1.1:: micro-bra 强权重');
  assert.match(rule, /70cm→50cm/, '默认须明确 70cm→50cm 自然微短');
  assert.match(rule, /worn underneath outer clothes/, '必须明确穿在外衣里面防内衣外穿');

  // 输入自定义款式并点击应用
  const inp = byId('fg_dir_lingerie_custom');
  inp.value = '黑色半透蕾丝吊带袜';
  click('v23-lingerie-apply');
  rule = preset.entries[1].content;
  assert.match(rule, /黑色半透蕾丝吊带袜/);

  const todoLine = atlas.WardrobeThemes.buildHangerTodoLine('林月', 'lingerie_peek', 1);
  assert.match(todoLine, /70cm→50cm/);
  assert.match(todoLine, /worn underneath/);
  assert.match(todoLine, /黑色半透蕾丝吊带袜/);
});

test('v6110-9. 新功能 #17：彩蛋 10 种载体与按第 1~3 张逐张独立指定不同载体', async t => {
  const { atlas, pane, click, B, preset } = await mounted(t, 23);
  assert.equal(atlas.DirectorDualCore.EGG_CARRIER_CATALOG.length, 10);
  click('bubble'); // 开启画面文字，验证推文评论楼与手札翻页隔离
  click('ws', 'egg');
  click('egg'); // 开启彩蛋（初始 eggCount = 3）
  click('v23-egg-assign', 'per_egg');
  const slots = pane.querySelectorAll('[data-dir-egg-slot]');
  assert.equal(slots.length, 3);
  const picks = ['拍立得', '番外推文', '整页笔记'];
  for (let i = 0; i < 3; i++) {
    slots[i].value = picks[i];
    pane.dispatchEvent({ type: 'change', target: slots[i] });
  }
  const v = B.capture();
  assert.equal(v.eggMode, '逐张独立载体');
  const c0 = preset.entries[1].content;
  assert.match(c0, /🎲彩蛋1[\s\S]*拍立得/);
  assert.match(c0, /🎲彩蛋2[\s\S]*推文[\s\S]*<sns_replies>/);
  assert.match(c0, /🎲彩蛋3[\s\S]*150~350/);
  assert.match(c0, /仅 🎲彩蛋2 拆左上Q版头像槽并输出 <sns_replies>/);
  assert.match(c0, /仅 🎲彩蛋3 输出 <folio_note>/);
});

test('v6110-12. 相邻两张图紧挨时严禁把前一张的推文/手札前端串挂到下一张普通图', async t => {
  const { atlas, ctx, doc } = await mounted(t, 23);
  const rawXml = `<images>
<image>
  <regex>她在桌边微笑。</regex>
  <size>832x1216</size>
  <prompts>
    <scene_composition>fake phone screenshot, cafe window, morning sunlight</scene_composition>
  </prompts>
  <sns_replies>
@poster|林月|@linyue|v|刚刚|🔁 12 · ♡ 88
@reply|白璃|@baili|-|1分钟前|@linyue|这张拍得真好看|♡ 16
  </sns_replies>
</image>
<image>
  <regex>转身推开木门。</regex>
  <size>832x1216</size>
  <prompts>
    <scene_composition>quiet hallway, wooden door, warm afternoon</scene_composition>
  </prompts>
</image>
</images>`;
  ctx.chat = [{ is_user: false, mes: '序' }, { is_user: false, mes: '她在桌边微笑。转身推开木门。' }];
  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_close' });
  ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'req_close', success: true, data: { reply: rawXml } });

  const mesEl = doc.createElement('div');
  mesEl.classList.add('mes');
  mesEl.setAttribute('mesid', '1');
  const p = doc.createElement('div');
  p.classList.add('mes_text');
  const mkPair = (link) => {
    const btn = doc.createElement('button');
    btn.classList.add('image-tag-button');
    btn.dataset.link = link;
    const span = doc.createElement('span');
    span.classList.add('st-chatu8-image-span');
    const c = doc.createElement('div');
    c.classList.add('st-chatu8-image-container');
    const img = doc.createElement('img');
    img.src = 'data:image/png;base64,iVBORw0KGgo=';
    c.appendChild(img);
    span.appendChild(c);
    p.appendChild(btn);
    p.appendChild(span);
    return { btn, span, c, img };
  };
  const p1 = mkPair('Scene Composition:fake phone screenshot, cafe window, morning sunlight,832x1216;');
  p.appendChild(doc.createElement('br'));
  const p2 = mkPair('Scene Composition:quiet hallway, wooden door, warm afternoon,832x1216;');
  mesEl.appendChild(p);
  doc.body.appendChild(mesEl);

  // 故意先让第 2 张普通图先完成渲染并尝试挂载，验证绝对不会偷走第 1 张图的推文评论卡！
  const r2 = atlas.Chatu8SnsRuntime.resolveAndMountImg(p2.img);
  assert.equal(r2, false, '第 2 张普通图不得偷挂第 1 张图的推文前端');
  assert.equal(p2.c.classList.contains('fg-sns-bound'), false);

  // 第 1 张推文图正常挂载成功
  const r1 = atlas.Chatu8SnsRuntime.resolveAndMountImg(p1.img);
  assert.equal(r1, true, '第 1 张推文图应准确挂载推文前端');
  assert.equal(p1.c.classList.contains('fg-sns-bound'), true);

  // 再测一遍第 2 张图仍保持纯净无前端
  assert.equal(atlas.Chatu8SnsRuntime.resolveAndMountImg(p2.img), false);
  assert.equal(p2.c.classList.contains('fg-sns-bound'), false);
});

test('v6110-10. 新功能 #17：单条彩蛋素材绑定专属推荐载体写入绿灯', async t => {
  const { atlas } = await mounted(t, 23);
  const eggCfg = atlas.getEggCfg();
  eggCfg.entryCarrierMap = { egg_test_99: '杂志封面' };
  const sampleEgg = {
    id: 'egg_test_99', title: '偶像特刊专访', tags: 'magazine cover, spotlight',
    slot: 0, negative: '', aspect: '', charSlots: [],
  };
  const singleOut = atlas.buildEggWorldbookContent(sampleEgg);
  assert.match(singleOut, /【推荐专属载体：📰 杂志封面】/);
  const bundleOut = atlas.buildEggWorldbookBundleContent([sampleEgg, { ...sampleEgg, id: 'egg_other', title: '普通彩蛋' }]);
  assert.match(bundleOut, /=== 彩蛋 #1 ===\n【推荐专属载体：📰 杂志封面】/);
  assert.doesNotMatch(bundleOut, /=== 彩蛋 #2 ===\n【推荐专属载体：/);
});

test('v6110-11. 兼容真实 pri双核全体验23.json 预设识别与 46/113 门控零偏差', async t => {
  const realPath = 'C:/Users/18825/.gemini/antigravity/brain/b021d0e7-5504-48a1-999b-fb2b8180a6bb/.user_uploaded/media_1798171828559_1ebd1e5a.json';
  if (!fs.existsSync(realPath)) return;
  const { atlas } = await mounted(t, 23);
  const raw = JSON.parse(fs.readFileSync(realPath, 'utf8'));
  const container = raw['pri双核全体验23'] || raw;
  const entries = container.entries || Object.values(raw).find(v => v?.entries?.length > 50)?.entries;
  assert.ok(Array.isArray(entries) && entries.length === 113, 'pri双核全体验23 应含 113 条目');
  const res = atlas.DirectorDualCore.inspect(entries, null);
  assert.equal(res.error, undefined, 'inspect pri双核全体验23 不得报错: ' + res.error);
  assert.equal(res.state.gen, 23);
  assert.equal(res.state.activeEntries, 46);
  assert.equal(res.state.repairs, 0);
});
