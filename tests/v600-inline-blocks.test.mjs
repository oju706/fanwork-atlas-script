import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlasEnv(initialStorage = {}) {
  const store = new Map(Object.entries(initialStorage));
  globalThis.window = globalThis;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 820;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
  globalThis.sessionStorage = {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
  globalThis.document = {
    activeElement: null,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    head: { appendChild: () => {} },
    body: { appendChild: () => {}, addEventListener: () => {}, removeEventListener: () => {} },
    documentElement: { appendChild: () => {}, querySelector: () => null, querySelectorAll: () => [] },
    createElement: () => ({
      style: {},
      dataset: {},
      setAttribute: () => {},
      appendChild: () => {},
      addEventListener: () => {},
      querySelector: () => null,
      querySelectorAll: () => [],
      classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
    }),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const modPath = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[modPath];
  return { atlas: require(modPath), store };
}

test('pack_selection_in_place_order_invariant: 正面与角色框选区原地收块零占位符保序 + 调权/开关/乱序多块/原地拆回', () => {
  const { atlas } = loadAtlasEnv();
  const backend = { available: true, mode: 'novelai', isNaiV4Plus: true };

  const state = {
    editorMode: 'blocks',
    customExtraPrompt: 'classroom, golden sunlight, open window, gentle breeze',
    customNegative: '',
    manualPromptOverride: '',
    selectedMoods: [],
    useNaiDivideRoles: 'on',
    chars: [
      {
        idx: 0,
        name: '芙宁娜',
        gender: 'female',
        enabled: true,
        rawOverride: 'girl, furina, white dress, blue ribbon, joyful smile',
        uc: '',
      },
    ],
    blocks: [],
  };

  const beforeAssemble = atlas.moyutaiAssemblePrompt(state, backend);

  // 1) 主画面框选中段收为积木：正文绝不写任何占位符，编译顺序与收块前 100% 一致
  const targetSeg = 'golden sunlight, open window';
  const sPos = state.customExtraPrompt.indexOf(targetSeg);
  const packedPos = atlas.moyutaiPackTextToBlock(state, {
    scope: 'pos',
    selStart: sPos,
    selEnd: sPos + targetSeg.length,
    title: '窗边阳光',
  });
  assert.equal(packedPos.ok, true);
  assert.equal(state.customExtraPrompt, 'classroom, gentle breeze', '正文文本框必须保持零占位符纯净英文');
  assert.ok(!/\{\{|__FG|\[BLOCK/i.test(state.customExtraPrompt));
  assert.equal(packedPos.block.inlineAnchor.mode, 'inline');

  // 2) 角色框选中段收为积木：同样零占位符且编译顺序 100% 不变
  const charSeg = 'white dress, blue ribbon';
  const sChar = state.chars[0].rawOverride.indexOf(charSeg);
  const packedChar = atlas.moyutaiPackTextToBlock(state, {
    scope: 'char',
    curCharIdx: 0,
    selStart: sChar,
    selEnd: sChar + charSeg.length,
    title: '白裙蓝带',
  });
  assert.equal(packedChar.ok, true);
  assert.equal(state.chars[0].rawOverride, 'girl, furina, joyful smile');

  const afterPackAssemble = atlas.moyutaiAssemblePrompt(state, backend);
  assert.equal(afterPackAssemble.sceneMain, beforeAssemble.sceneMain, '主画面选区收块后默认编译顺序必须与收块前完全一致');
  assert.equal(afterPackAssemble.charLines[0].body, beforeAssemble.charLines[0].body, '角色区选区收块后默认编译顺序必须与收块前完全一致');
  assert.equal(afterPackAssemble.prompt, beforeAssemble.prompt);

  // 3) 原位调权与开关立即在原位生效
  packedPos.block.weight = 1.3;
  assert.equal(
    atlas.moyutaiAssemblePrompt(state, backend).sceneMain,
    '1girl, solo, classroom, 1.3::golden sunlight, open window::, gentle breeze',
  );
  packedPos.block.enabled = false;
  assert.equal(
    atlas.moyutaiAssemblePrompt(state, backend).sceneMain,
    '1girl, solo, classroom, gentle breeze',
  );
  packedPos.block.enabled = true;
  packedPos.block.weight = 1;

  // 4) 原位拆回正文（unpack）无损还原回锚点原位置
  assert.equal(atlas.moyutaiUnpackBlockIntoPrompt(state, packedPos.block.id), true);
  assert.equal(state.customExtraPrompt, 'classroom, golden sunlight, open window, gentle breeze');

  // 5) 连续乱序框选三段相邻词（先收 hat，再收 boots，最后收中间 dress）仍严格保持原位顺序
  const multiState = {
    editorMode: 'blocks',
    customExtraPrompt: 'solo, witch hat, velvet dress, leather boots, magic staff',
    customNegative: '',
    chars: [],
    blocks: [],
  };
  for (const seg of ['witch hat', 'leather boots', 'velvet dress']) {
    const idx = multiState.customExtraPrompt.indexOf(seg);
    const res = atlas.moyutaiPackTextToBlock(multiState, {
      scope: 'pos',
      selStart: idx,
      selEnd: idx + seg.length,
    });
    assert.equal(res.ok, true);
  }
  assert.equal(multiState.customExtraPrompt, 'solo, magic staff');
  assert.equal(
    atlas.moyutaiAssemblePrompt(multiState, backend).sceneMain,
    'solo, witch hat, velvet dress, leather boots, magic staff',
  );
});

test('live_edit_offset_shift_and_word_boundary_snap: 实时编辑偏移平移 + 单词/权重块/Text台词/centers 安全词边界吸附', () => {
  const { atlas } = loadAtlasEnv();
  const backend = { available: true, mode: 'novelai', isNaiV4Plus: true };

  // 1) 实时手动编辑正文：前插与后改均实时平移 inlineAnchor 偏移
  const st = {
    editorMode: 'blocks',
    customExtraPrompt: '1girl, classroom, sunlight, breeze',
    customNegative: '',
    chars: [],
    blocks: [],
  };
  const sIdx = st.customExtraPrompt.indexOf('sunlight');
  const { block } = atlas.moyutaiPackTextToBlock(st, {
    scope: 'pos',
    selStart: sIdx,
    selEnd: sIdx + 'sunlight'.length,
  });
  assert.equal(st.customExtraPrompt, '1girl, classroom, breeze');

  const prev1 = st.customExtraPrompt;
  const next1 = 'masterpiece, 1girl, detailed anime classroom, breeze';
  atlas.moyutaiSyncInlineAnchorsToText(st, prev1, next1, 'pos', -1);
  st.customExtraPrompt = next1;
  assert.equal(
    atlas.moyutaiAssemblePrompt(st, backend).sceneMain,
    'masterpiece, 1girl, detailed anime classroom, sunlight, breeze',
  );

  const prev2 = st.customExtraPrompt;
  const next2 = 'masterpiece, 1girl, detailed anime classroom, warm breeze, floating petals';
  atlas.moyutaiSyncInlineAnchorsToText(st, prev2, next2, 'pos', -1);
  st.customExtraPrompt = next2;
  assert.equal(
    atlas.moyutaiAssemblePrompt(st, backend).sceneMain,
    'masterpiece, 1girl, detailed anime classroom, sunlight, warm breeze, floating petals',
  );
  assert.ok(block.inlineAnchor.offset > 20);

  // 2) 安全边界吸附：落入英文单词内部、多词共享权重块内部、Text: 台词内部、| centers: 内部均自动吸附到安全逗号边界
  const sampleWord = '1girl, classroom, breeze';
  const midWordOff = sampleWord.indexOf('classroom') + 4; // 'clas|sroom'
  const snappedWord = atlas.moyutaiSnapAnchorOffsetToSafeBoundary(sampleWord, midWordOff);
  const compiledWord = atlas.moyutaiCompileScopedInlinePrompt(sampleWord, [
    atlas.moyutaiCreateBlock({ tagsText: 'sunlight', inlineAnchor: { mode: 'inline', offset: snappedWord } }),
  ]);
  assert.ok(
    compiledWord.compiledBase === '1girl, sunlight, classroom, breeze' ||
    compiledWord.compiledBase === '1girl, classroom, sunlight, breeze',
    `禁止切碎英文单词 classroom，实际输出: ${compiledWord.compiledBase}`,
  );

  const sampleWeight = '1girl, {{1.2::blue sky, white clouds::}}, smile';
  const midWeightOff = sampleWeight.indexOf('white') + 2; // 落在 {{1.2::...::}} 内部
  const snappedWeight = atlas.moyutaiSnapAnchorOffsetToSafeBoundary(sampleWeight, midWeightOff);
  const compiledWeight = atlas.moyutaiCompileScopedInlinePrompt(sampleWeight, [
    atlas.moyutaiCreateBlock({ tagsText: 'rainbow', inlineAnchor: { mode: 'inline', offset: snappedWeight } }),
  ]);
  assert.ok(compiledWeight.compiledBase.includes('{{1.2::blue sky, white clouds::}}'), '绝不可切破权重块外壳');
  assert.ok(compiledWeight.compiledBase.includes('rainbow'));

  const sampleDialogue = '1girl, comic, speech bubble, Text: 今天天气真好呀！ | centers: [0.50, 0.50]';
  const midTextOff = sampleDialogue.indexOf('天气') + 1;
  const snappedText = atlas.moyutaiSnapAnchorOffsetToSafeBoundary(sampleDialogue, midTextOff);
  const compiledText = atlas.moyutaiCompileScopedInlinePrompt(sampleDialogue, [
    atlas.moyutaiCreateBlock({ tagsText: 'sparkles', inlineAnchor: { mode: 'inline', offset: snappedText } }),
  ]);
  assert.ok(compiledText.compiledBase.indexOf('sparkles') < compiledText.compiledBase.indexOf('Text:'), '内联积木必须吸附至 Text: 台词之前');
  assert.ok(compiledText.compiledBase.endsWith('| centers: [0.50, 0.50]'));
});

test('anchor_context_reanchor_and_graceful_tail_fallback: 外部粘贴微调上下文自动重锚定 + 整段重写彻底失配零报错优雅退让 tail', () => {
  const { atlas } = loadAtlasEnv();
  const backend = { available: true, mode: 'novelai', isNaiV4Plus: true };

  const st = {
    editorMode: 'blocks',
    customExtraPrompt: '1girl, gothic cathedral, stained glass, candlelight, night',
    customNegative: '',
    chars: [],
    blocks: [],
  };
  const seg = 'stained glass';
  const idx = st.customExtraPrompt.indexOf(seg);
  const { block } = atlas.moyutaiPackTextToBlock(st, {
    scope: 'pos',
    selStart: idx,
    selEnd: idx + seg.length,
    weight: 1.2,
  });
  block.weight = 1.2;
  assert.equal(st.customExtraPrompt, '1girl, gothic cathedral, candlelight, night');

  // 1) 外部整段粘贴微调：偏移大幅漂移且右侧词小改，但 leftCtx ('gothic cathedral') 命中自动重锚定
  const pastedTweak = 'masterpiece, best quality, 2girls, gothic cathedral, warm candlelight, starry night, volumetric fog';
  const syncRes1 = atlas.moyutaiSyncInlineAnchorsToText(st, st.customExtraPrompt, pastedTweak, 'pos', -1);
  st.customExtraPrompt = pastedTweak;
  assert.equal(syncRes1.reanchored, 1);
  assert.equal(block.inlineAnchor.mode, 'inline');
  assert.equal(
    atlas.moyutaiAssemblePrompt(st, backend).sceneMain,
    'masterpiece, best quality, 2girls, gothic cathedral, 1.2::stained glass::, warm candlelight, starry night, volumetric fog',
  );

  // 2) 整段彻底重写为完全无关主题：leftCtx 与 rightCtx 均彻底失配 → 零报错优雅退让至段尾 ('tail')
  const totalRewrite = 'cyberpunk highway, neon rain, motorcycle, motion blur';
  const syncRes2 = atlas.moyutaiSyncInlineAnchorsToText(st, st.customExtraPrompt, totalRewrite, 'pos', -1);
  st.customExtraPrompt = totalRewrite;
  assert.equal(syncRes2.fallbacks, 1);
  assert.equal(block.inlineAnchor.mode, 'tail');
  assert.equal(
    atlas.moyutaiAssemblePrompt(st, backend).sceneMain,
    'cyberpunk highway, neon rain, motorcycle, motion blur, 1.2::stained glass::',
  );
});

test('block_char_group_safe_insert: 多角色积木分槽精修安全插词精准落入目标 charGroups[gi] 且编译到对应角色槽', () => {
  const { atlas } = loadAtlasEnv();
  const backend = { available: true, mode: 'novelai', isNaiV4Plus: true };

  const comboBlk = atlas.moyutaiCreateBlock({
    kind: 'scene',
    title: '双人下午茶',
    tagsText: 'teacup, table',
    origTagsText: 'teacup, table',
    charGroups: ['holding spoon', 'drinking tea'],
    origCharGroups: ['holding spoon', 'drinking tea'],
  });

  const ins1 = atlas.moyutaiInsertTokenIntoBlock(comboBlk, 'closed eyes', { cgIdx: 1, pos: 'end' });
  assert.equal(ins1.ok, true);
  assert.equal(ins1.isSlot, true);
  assert.equal(comboBlk.charGroups[1], 'drinking tea, closed eyes');
  assert.equal(comboBlk.charGroups[0], 'holding spoon');
  assert.equal(comboBlk.tagsText, 'teacup, table');

  const ins0 = atlas.moyutaiInsertTokenIntoBlock(comboBlk, 'blush', { cgIdx: 0, pos: 'start' });
  assert.equal(ins0.ok, true);
  assert.equal(comboBlk.charGroups[0], 'blush, holding spoon');

  const state = {
    editorMode: 'blocks',
    useNaiDivideRoles: 'on',
    customExtraPrompt: 'cafe',
    customNegative: '',
    chars: [
      { name: '角色1', gender: 'female', enabled: true, rawOverride: 'girl, alice', uc: '' },
      { name: '角色2', gender: 'female', enabled: true, rawOverride: 'girl, bob', uc: '' },
    ],
    blocks: [comboBlk],
  };
  const out = atlas.moyutaiAssemblePrompt(state, backend);
  assert.match(out.prompt, /Character 1 Prompt: girl, alice, blush, holding spoon;/);
  assert.match(out.prompt, /Character 2 Prompt: girl, bob, drinking tea, closed eyes;/);
});

test('混排芯片流步进切换 + A/B 试衣快照槽无损对比切换 + 旧存档缺失 inlineAnchor/abSlots 100% 向后兼容', () => {
  const { atlas } = loadAtlasEnv();
  const backend = { available: true, mode: 'novelai', isNaiV4Plus: true };

  // 1) 旧版 v5.8/v5.9 存档（无 inlineAnchor、无 abSlots）反序列化零破坏兼容
  const legacySaved = {
    editorMode: 'blocks',
    customExtraPrompt: '1girl, garden, flowers',
    customNegative: 'lowres',
    chars: [{ name: '胡桃', gender: 'female', enabled: true, rawOverride: 'girl, hu_tao', uc: '' }],
    blocks: [
      { id: 'old_1', kind: 'outfit', title: '女仆装', tagsText: 'maid_apron, headdress', weight: 1.1, targetCharIdx: 0 },
      { id: 'old_2', kind: 'comp', title: '逆光', tagsText: 'backlighting', weight: 1, targetCharIdx: -1 },
    ],
  };
  const state = atlas.moyutaiNormalizeState(legacySaved);
  assert.deepEqual(state.blocks[0].inlineAnchor, { mode: 'tail' });
  assert.deepEqual(state.blocks[1].inlineAnchor, { mode: 'tail' });
  assert.deepEqual(state.abSlots, { A: null, B: null });
  assert.equal(state.activeAbSlot, '');

  // 2) 混排流步进：把段尾积木「逆光」向左步进穿插到词间，直至段首
  assert.equal(atlas.moyutaiAssemblePrompt(state, backend).sceneMain, '1girl, solo, 1girl, garden, flowers, backlighting');
  atlas.moyutaiStepBlockInlineAnchor(state, 'old_2', 'left'); // flowers 前
  assert.equal(
    atlas.moyutaiCompileScopedInlinePrompt(state.customExtraPrompt, [state.blocks[1]]).compiledBase,
    '1girl, garden, backlighting, flowers',
  );
  atlas.moyutaiStepBlockInlineAnchor(state, 'old_2', 'left'); // garden 前
  assert.equal(
    atlas.moyutaiCompileScopedInlinePrompt(state.customExtraPrompt, [state.blocks[1]]).compiledBase,
    '1girl, backlighting, garden, flowers',
  );
  atlas.moyutaiStepBlockInlineAnchor(state, 'old_2', 'head'); // 段首
  assert.equal(
    atlas.moyutaiCompileScopedInlinePrompt(state.customExtraPrompt, [state.blocks[1]]).compiledBase,
    'backlighting, 1girl, garden, flowers',
  );
  const flowSegs = atlas.moyutaiBuildInlineFlowSegments(state.customExtraPrompt, [state.blocks[1]]).segments;
  assert.equal(flowSegs[0].kind, 'block');
  assert.equal(flowSegs[0].anchorMode, 'head');

  // 3) A/B 试衣快照槽：暂存方案 A（女仆装 + 段首逆光），改为方案 B（泳装 + 段尾黄昏），反复无损切换并支持持久化还原
  const saveA = atlas.moyutaiSaveAbSlot(state, 'A', { label: '女仆逆光' });
  assert.equal(saveA.ok, true);
  assert.equal(state.activeAbSlot, 'A');

  // 切换到新穿搭并存为方案 B
  state.blocks = [
    atlas.moyutaiCreateBlock({ id: 'b_swim', kind: 'outfit', title: '白色泳装', tagsText: 'white_bikini, sunglasses', weight: 1.25, targetCharIdx: 0 }),
    atlas.moyutaiCreateBlock({ id: 'b_dusk', kind: 'comp', title: '海滨黄昏', tagsText: 'ocean, sunset', weight: 1, targetCharIdx: -1, inlineAnchor: 'tail' }),
  ];
  state.customExtraPrompt = '1girl, summer beach';
  const saveB = atlas.moyutaiSaveAbSlot(state, 'B', { label: '海滩泳装' });
  assert.equal(saveB.ok, true);
  assert.equal(state.activeAbSlot, 'B');
  const promptB = atlas.moyutaiAssemblePrompt(state, backend).prompt;
  assert.match(promptB, /1\.25::white_bikini::, 1\.25::sunglasses::/);

  // 一键切回方案 A
  assert.equal(atlas.moyutaiApplyAbSlot(state, 'A').ok, true);
  assert.equal(state.activeAbSlot, 'A');
  const promptA = atlas.moyutaiAssemblePrompt(state, backend).prompt;
  assert.match(promptA, /1\.1::maid_apron::, 1\.1::headdress::/);
  assert.match(promptA, /backlighting, 1girl, garden, flowers/);
  assert.doesNotMatch(promptA, /white_bikini/);

  // 再次切到方案 B 并模拟存档序列化/反序列化，验证快照持久化零丢失
  const reloaded = atlas.moyutaiNormalizeState(JSON.parse(JSON.stringify(state)));
  assert.equal(atlas.moyutaiApplyAbSlot(reloaded, 'B').ok, true);
  assert.equal(atlas.moyutaiAssemblePrompt(reloaded, backend).prompt, promptB);

  assert.equal(atlas.moyutaiClearAbSlot(reloaded, 'A').ok, true);
  assert.equal(reloaded.abSlots.A, null);
  assert.equal(atlas.moyutaiApplyAbSlot(reloaded, 'A').ok, false);
});

test('UI 静态与运行时门禁：混排流交互、A/B 试衣槽选择器及双端防误触/安全区结构零破坏', async () => {
  const fs = await import('node:fs');
  const moyutaiSrc = ['moyutai.js', 'moyutai-catalog.js', 'moyutai-lightbox.js']
    .map((f) => fs.readFileSync(path.join(ROOT, 'src', 'eggs', f), 'utf8')).join('\n');
  const styleSrc = fs.readFileSync(path.join(ROOT, 'src', 'eggs', 'moyutai.css'), 'utf8');

  // 确认混排芯片流、内联位置切换与 A/B 试衣槽控件齐全
  for (const token of [
    'data-flow-toggle',
    'data-flow-step-dir',
    'data-flow-place-off',
    'data-ab-save',
    'data-ab-apply',
    'data-ab-clear',
    'data-sh-anchor-mode',
    'data-sh-anchor-step',
    'fg-moyu-overlay-host',
    'fg-mobile-dock',
  ]) {
    assert.ok(moyutaiSrc.includes(token), `moyutai.js 必须包含 ${token}`);
  }
  for (const cls of ['.fg-ab-slot-bar', '.fg-blk-flow-box', '.fg-flow-blk', '.fg-moyu-overlay-host', '--fg-safe-bottom']) {
    assert.ok(styleSrc.includes(cls), `moyutai-style.js 必须包含 ${cls}`);
  }

  // 验证 moyutaiSetPositiveText 与 moyutaiSetCharPositiveText 自动触发三重锚点自愈
  const { atlas } = loadAtlasEnv();
  const st = atlas.moyutaiGetState();
  st.editorMode = 'blocks';
  st.customExtraPrompt = '1girl, library,floating books, warm lamp';
  st.blocks = [];
  const bIdx = st.customExtraPrompt.indexOf('floating books');
  const packed = atlas.moyutaiPackTextToBlock(st, {
    scope: 'pos',
    selStart: bIdx,
    selEnd: bIdx + 'floating books'.length,
  });
  assert.equal(packed.ok, true);
  atlas.moyutaiSetPositiveText('masterpiece, 1girl, ancient library, warm lamp');
  assert.equal(
    atlas.moyutaiAssemblePrompt(st, { available: true, mode: 'novelai', isNaiV4Plus: true }).sceneMain,
    'masterpiece, 1girl, ancient library, floating books, warm lamp',
  );
});
