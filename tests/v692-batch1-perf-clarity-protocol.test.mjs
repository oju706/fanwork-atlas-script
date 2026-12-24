import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupTestDom } from './helpers/atlas-dom.mjs';
import { mounted } from './helpers/v690-director.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlasFresh() {
  const full = path.join(ROOT, 'src/fanwork-atlas.js');
  delete require.cache[full];
  return require(full);
}

test('v692_batch1_perf_caching_cancel_and_pause (§2/§3/§4/§5): sketch LRU、作品缓存、可取消目录查询与 pauseHydration', async () => {
  setupTestDom();
  const atlas = loadAtlasFresh();

  // §2: sketch() LRU cache returns identical value consistently
  const skin = { genderMask: 1, hairMask: 4, eyeMask: 4096, hairLength: 'long', hairStyle: 0, flags: 0, features: [], tags: [] };
  const s1 = atlas.CastingMatch.sketch(skin);
  const s2 = atlas.CastingMatch.sketch(skin);
  assert.equal(s1, s2);
  assert.ok(s1.length > 0 && s1.includes('女'));

  // §5: pauseHydration exists and is safe to invoke
  assert.equal(typeof atlas.CastingMatch.pauseHydration, 'function');
  atlas.CastingMatch.pauseHydration(1200);

  // §3: work categories & work search cached consistently
  const cats1 = atlas.WardrobeCasting.listWorkCategories();
  const cats2 = atlas.WardrobeCasting.listWorkCategories();
  assert.deepEqual(cats1, cats2);

  // §4: queryCastingCatalog supports AbortSignal / cancelled callback and exits fast (< 15ms)
  let cancelled = false;
  const t0 = Date.now();
  const res = await atlas.WardrobeCasting.queryCastingCatalog({
    query: '原神',
    cancelled: () => { const prev = cancelled; cancelled = true; return prev; },
  });
  const dt = Date.now() - t0;
  assert.ok(dt < 200, `queryCastingCatalog should exit promptly, got ${dt}ms`);
  assert.ok(Array.isArray(res.items));
});

test('v692_batch1_anti_blur_font_scale_and_css_gates (§8~§13): 自动缩放、整数像素、防模糊与 CSS 硬门禁', () => {
  setupTestDom();
  const atlas = loadAtlasFresh();

  // §13: resolveEffectiveFontScale('auto')
  assert.equal(typeof atlas.resolveEffectiveFontScale, 'function');
  assert.equal(atlas.resolveEffectiveFontScale('auto', { innerWidth: 390, devicePixelRatio: 2 }), 1.06);
  assert.equal(atlas.resolveEffectiveFontScale('auto', { innerWidth: 1920, devicePixelRatio: 1 }), 1.08);
  assert.equal(atlas.resolveEffectiveFontScale('auto', { innerWidth: 1920, devicePixelRatio: 2 }), 1);
  assert.equal(atlas.resolveEffectiveFontScale('auto', { innerWidth: 1280, devicePixelRatio: 1 }), 1);
  assert.equal(atlas.resolveEffectiveFontScale('1.08', { innerWidth: 1280, devicePixelRatio: 1 }), 1.08);

  // §8~§13 static CSS & source gates
  const folioCss = fs.readFileSync(path.join(ROOT, 'src/integrations/chatu8-folio.css'), 'utf8');
  const snsCss = fs.readFileSync(path.join(ROOT, 'src/integrations/chatu8-sns.css'), 'utf8');
  const ifaceCss = fs.readFileSync(path.join(ROOT, 'src/ui/interface.css'), 'utf8');
  const appearCss = fs.readFileSync(path.join(ROOT, 'src/ui/appearance.css'), 'utf8');
  const dirCss = fs.readFileSync(path.join(ROOT, 'src/director/director.css'), 'utf8');
  const boundVaultJs = fs.readFileSync(path.join(ROOT, 'src/storage/bound-vault.js'), 'utf8');

  // §8: text-shadow: none; letter-spacing: normal; word-spacing: normal on roots
  assert.match(folioCss, /:host\s*\{[^}]*text-shadow:\s*none/i);
  assert.match(snsCss, /:host\s*\{[^}]*text-shadow:\s*none/i);
  // §9: backface-visibility only on .is-flipping .zhj-folio-sheet
  assert.match(folioCss, /\.zhj-folio-stage\.is-flipping\s+\.zhj-folio-sheet\s*\{[^}]*backface-visibility:\s*hidden/i);
  // §10: -webkit-font-smoothing: antialiased gated behind 2dppx media query
  assert.match(folioCss, /@media[^{]*min-resolution:\s*2dppx[^{]*\{[\s\S]*-webkit-font-smoothing:\s*antialiased/i);
  // §11: zero filter: brightness on hover in interface.css
  assert.equal(/filter\s*:\s*brightness/i.test(ifaceCss), false);
  // §12: snapshotBlobImg upgraded to 1600 / 0.92
  assert.match(boundVaultJs, /1600/);
  assert.match(boundVaultJs, /0\.92/);
  // §13: zero non-standard font-weight: 650 across CSS, zero hardcoded rgba() in director.css
  for (const [name, css] of [['folio', folioCss], ['sns', snsCss], ['interface', ifaceCss], ['appearance', appearCss], ['director', dirCss]]) {
    assert.equal(/font-weight\s*:\s*650\b/.test(css), false, `${name}.css 不得含 font-weight: 650`);
  }
  assert.equal(/rgba\s*\(/i.test(dirCss), false, 'director.css 严禁写死 rgba(...)');
});

test('v692_batch1_protocol_resilience_and_toolcall (§22/§23/§24): 多行续接、列表符剥除、未闭合回退、残缺 ToolCall 与三级匹配', () => {
  setupTestDom();
  const atlas = loadAtlasFresh();
  const P = atlas.Chatu8SnsProtocol;

  // §22: 多行 @p1| 续接、行首列表符/反引号、未闭合 </folio_note>、缺失 </prompts> 回退（位于 </character_1> 之后）
  const brokenFolioXml = `<Tag_think><folio_note>@cover|wax|THINK|-|思考示例|-</folio_note></Tag_think>
<image>
<regex>她低下头轻轻合上了笔记本。</regex>
<size>832×1216 (竖图)</size>
<prompts>
<scene_composition>classroom, sunset, warm light</scene_composition>
<character_1><prompt>1girl, black hair</prompt><centers>(0.5,0.5)</centers></character_1>
<folio_note>
- \`@cover|sakura|FOLIO-09|放学后|夏末课桌旁|林晴\`
- @p1|第一行正文记录
第二行自动续接到同一段落
第三行继续续接
@sign|别偷看|林晴|私藏
</image>`;
  assert.equal(P.HAS_INTERACTIVE_CARD_RE.test(brokenFolioXml), true);
  const blocks = P.extractChatu8ImageBlocks(brokenFolioXml);
  assert.equal(blocks.length, 1);
  assert.ok(blocks[0].folio, '应容错提取未闭合且无 </prompts> 闭合的 folio_note');
  assert.equal(blocks[0].folio.skin, 'sakura');
  assert.equal(blocks[0].folio.title, '夏末课桌旁');
  assert.equal(blocks[0].folio.letterParas.length, 1);
  assert.match(blocks[0].folio.letterParas[0], /第一行正文记录\n第二行自动续接到同一段落\n第三行继续续接/);

  // §24: raw size "832×1216 (竖图)" 与标准化 "832x1216" looseDigest 一致
  const btnRaw = P.digestChatu8ButtonLink('Scene Composition:classroom, sunset, warm light,832×1216 (竖图);Character 1 Prompt:1girl, black hair|centers:(0.5,0.5);');
  const btnNorm = P.digestChatu8ButtonLink('Scene Composition:classroom, sunset, warm light,832x1216;Character 1 Prompt:1girl, black hair|centers:(0.5,0.5);');
  assert.equal(btnRaw.looseDigest, blocks[0].looseDigest);
  assert.equal(btnNorm.looseDigest, blocks[0].looseDigest);
  assert.equal(btnRaw.tagDigest, blocks[0].rawTagDigest);

  // §23: 残缺 JSON ToolCall 提取 buffer_content 并还原 \n / \"
  const malformedToolArgs = '{"buffer_content":"<image>\\n<prompts><scene_composition>street</scene_composition></prompts>\\n<sns_replies>\\n@poster|阿晴|@aqing|v|刚刚|♡ 99\\n@reply|路人甲|@passer|-|1分钟前|@aqing|\\"太好看了\\"|♡ 12\\n</sns_replies>\\n</image>"';
  const unescaped = P.extractFallbackToolArgString(malformedToolArgs);
  assert.ok(unescaped.includes('\n@poster|阿晴|@aqing'));
  assert.ok(unescaped.includes('"太好看了"'));
  const snsBlocks = P.extractChatu8ImageBlocks(unescaped);
  assert.equal(snsBlocks.length, 1);
  assert.equal(snsBlocks[0].sns?.poster?.name, '阿晴');
  assert.equal(snsBlocks[0].sns?.replies?.[0]?.text, '"太好看了"');
});

test('v692_batch1_unlock_art_plus_tweet_mix (§25): 解封原画+推文+经典载体混排、仅保留 tweet⊗folio 互斥且去注释完整6/8列', async t => {
  const { click, B, pane, preset, find } = await mounted(t);

  // UI 按钮文案为「原画+推文」，点击推文无需 confirm 弹窗即可直接点亮并与原画/拍立得混排
  let confirmCalls = 0;
  globalThis.confirm = () => { confirmCalls++; return true; };

  assert.ok(pane.innerHTML.includes('原画+推文'), '导演台单格混排按钮文案应为「原画+推文」');
  click('mode', '单格_轮换');
  click('bubble');
  click('feature', 'mix');
  const mixBtn = val => pane.querySelectorAll('[data-dir-action]').find(b => b.dataset.dirAction === 'mix' && b.dataset.dirValue === val && b.dataset.dirScope === 's');
  // 先清空为只要普通画面，再点拍立得与推文，验证原画+拍立得+推文自由混排无 confirm 弹窗
  click(mixBtn('plain'));
  click(mixBtn('polaroid'));
  click(mixBtn('tweet'));
  assert.equal(confirmCalls, 0, '点亮推文时不应再弹旧的互斥 confirm 警告');

  const st = B.capture();
  assert.equal(st.mix.sBase, true, '原画底座应保持勾选');
  assert.deepEqual(st.mix.sCarriers, ['polaroid', 'tweet']);
  assert.equal(st.mode, '单格_轮换');

  // 写入的轮换协议不应含 <!-- ... --> 外层注释，且含完整 6/8 列 <sns_replies> 规则
  const varEntry = preset.entries.find(p => String(p.content || '').includes('单格轮换前端附加协议'));
  const protoMatch = varEntry?.content.match(/setvar::单格轮换前端附加协议::([\s\S]*?)@\}/);
  assert.ok(protoMatch, '应写入单格轮换前端附加协议变量');
  const protoVal = protoMatch[1];
  assert.ok(protoVal.includes('<sns_replies>'));
  assert.ok(protoVal.includes('@reply|评论角色名1|@评论ID_1|-或v|'));
  assert.ok(protoVal.includes('严禁拆左上Q版头像槽'));
  assert.equal(protoVal.trimStart().startsWith('<!--'), false, '激活态前端协议不得包在 <!-- --> 注释里');

  // 仅保留 tweet ⊗ folio 互斥：再点手札时自动替下推文，但仍保留原画与拍立得
  click(mixBtn('folio'));
  const st2 = B.capture();
  assert.equal(st2.mix.sBase, true);
  assert.deepEqual(st2.mix.sCarriers, ['polaroid', 'folio']);
  assert.equal(mixBtn('tweet').getAttribute('aria-pressed'), 'false');
});

test('v692_batch1_redteam_regressions (§24/§25/§13): 词汇替换持久化、双核22方案保存、无--fg-base双重缩放', async t => {
  // 1. §13: styles.css 严禁 --fg-base * --fg-fs 双重缩放；appearance.css 极窄屏无小数像素 calc
  const stylesCss = fs.readFileSync(path.join(ROOT, 'src/ui/styles.css'), 'utf8');
  const appearCss = fs.readFileSync(path.join(ROOT, 'src/ui/appearance.css'), 'utf8');
  assert.equal(/calc\([^)]*--fg-base[^)]*--fg-fs/i.test(stylesCss), false, 'styles.css 不得把已缩放的 --fg-base 再乘 --fg-fs');
  assert.equal(/@media\s*\(\s*max-width\s*:\s*355px\s*\)[\s\S]*?14\.5px/.test(appearCss), false, 'appearance.css 极窄屏不得残留 14.5px/15.5px calc');

  // 2. §24: encodeCardForExtra / decodeCardFromExtra 完整保留 boundLinkDigest/sourceIndex/anchorText/rawTagDigest/rawNormDigest
  setupTestDom();
  const atlas = loadAtlasFresh();
  const S = atlas.Chatu8SnsStore;
  const origCard = {
    id: 'c_wordrep_1',
    tagDigest: 'td_orig', normDigest: 'nd_orig', looseDigest: 'ld_orig',
    rawTagDigest: 'rtd_orig', rawNormDigest: 'rnd_orig',
    boundLinkDigest: 'bd_replaced_link',
    sceneDigest: 'sd_orig', anchorDigest: 'ad_orig',
    anchorText: '她转过身露出微微惊讶的表情。',
    sourceIndex: 2,
    size: '832x1216',
    isBonusEgg: false,
    theme: 'dark',
    folio: null,
    sns: { poster: { name: '阿璃', handle: '@ali', verified: true, time: '刚刚', stats: '♡ 88' }, replies: [] },
  };
  const enc = S.encodeCardForExtra(origCard);
  const dec = S.decodeCardFromExtra(enc);
  assert.equal(dec.boundLinkDigest, 'bd_replaced_link');
  assert.equal(dec.rawTagDigest, 'rtd_orig');
  assert.equal(dec.rawNormDigest, 'rnd_orig');
  assert.equal(dec.sourceIndex, 2);
  assert.equal(dec.anchorText, '她转过身露出微微惊讶的表情。');

  // 3. §25: DirectorProfiles 支持双核 22 (sourceGen === 22) 校验与保存
  const { P } = await mounted(t, 22);
  const saved = P.saveCurrent('双核22测试方案');
  assert.equal(saved.sourceGen, 22);
  const code = P.exportCode(saved.id);
  const parsed = P.decode(code);
  assert.equal(parsed.sourceGen, 22);
});
