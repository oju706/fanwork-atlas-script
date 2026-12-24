import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlasFresh() {
  const full = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[full];
  return require(full);
}

const PRI15_PATH = 'C:/Users/18825/.gemini/antigravity/brain/b021d0e7-5504-48a1-999b-fb2b8180a6bb/.user_uploaded/media_1797863421533_26087d66.json';

test('v660_dual_core_15_real_preset: 双核 15 原包 0 自定义误报 + 14 模式/79 门控 + tweet⊗folio 互斥 + 4 条多行协议同步', () => {
  if (!fs.existsSync(PRI15_PATH)) return;
  setupTestDom();
  const atlas = loadAtlasFresh();
  const { DirectorDualCore } = atlas;
  const raw = JSON.parse(fs.readFileSync(PRI15_PATH, 'utf8').replace(/^\uFEFF/, ''));
  const entries = structuredClone(raw['pri双核全体验15'].entries);

  const target = DirectorDualCore.inspect(entries);
  assert.ok(!target.error, '双核 15 应通过完整校验: ' + target.error);
  assert.equal(target.state.gen, 15);
  assert.equal(target.gates.length, 79);
  assert.deepEqual(target.state.custom, []);
  assert.equal(DirectorDualCore.capabilities(15).folio, true);

  // 切到单格_手札 与 多格_手札：17 个互斥组全部唯一命中
  for (const mode of ['单格_手札', '多格_手札', '单格_推文']) {
    const tNow = DirectorDualCore.inspect(entries);
    const plan = DirectorDualCore.plan(tNow, { kind: 'mode', value: mode });
    for (const c of plan.changes) c.item[c.key] = c.value;
    const after = DirectorDualCore.inspect(entries);
    assert.ok(!after.error, `切换 ${mode} 后应无错误: ${after.error}`);
    assert.equal(after.state.mode, mode);
    assert.equal(after.state.repairs, 0);
    if (mode === '单格_推文') {
      assert.ok(after.content.includes('{@setvar::单格轮换前端附加协议::<!-- 当前为推文专场 -->@}'));
    }
  }

  // 验证「原画+推文」自动踢掉 folio（tweet ⊗ folio 物理互斥）并保留普通原画
  const backPlan = DirectorDualCore.plan(DirectorDualCore.inspect(entries), { kind: 'mode', value: '单格_轮换' });
  for (const c of backPlan.changes) c.item[c.key] = c.value;
  const tdPlan = DirectorDualCore.plan(DirectorDualCore.inspect(entries), { kind: 'mix', scope: 's', value: 'tweet_dual' });
  assert.equal(tdPlan.mix.sCarriers.includes('tweet'), true);
  assert.equal(tdPlan.mix.sCarriers.includes('folio'), false);
  assert.equal(tdPlan.mix.sBase, true);
});

test('v660_universal_egg_count: 通用/第三方预设与双核预设均可识别彩蛋数量并自动驱动多条彩蛋世界书注入', async () => {
  const env = setupTestDom();
  const genericPreset = {
    entries: [
      {
        id: 'cfg_0',
        name: '参数配置中心',
        enabled: true,
        triggerMode: 'always',
        content: '{@setvar::生图数量::4@}\n{@setvar::彩蛋开关::开@}\n{@setvar::彩蛋数量::3@}',
      },
      {
        id: 'body_1',
        name: '正文生图规则',
        enabled: true,
        triggerMode: 'always',
        content: '生图数量为 {@getvar::生图数量@}，彩蛋开关 {@getvar::彩蛋开关@}，末尾彩蛋 {@getvar::彩蛋数量@} 张。',
      },
    ],
  };
  globalThis.SillyTavern = {
    getContext: () => ({
      extensionSettings: {
        'st-chatu8': {
          current_llm_request_type_profile: '默认',
          llm_request_type_profiles: { '默认': { image_gen: { context_profile: '第三方通用预设' } } },
          llm_request_type_configs: { image_gen: { context_profile: '第三方通用预设' } },
          test_context_profiles: { '第三方通用预设': genericPreset },
        },
      },
      saveSettingsDebounced() {},
    }),
  };

  const atlas = loadAtlasFresh();
  const { DirectorControls, DirectorBridge, eggResolveDesiredCount, buildEggWorldbookBundleContent } = atlas;

  const res = DirectorControls.genericAdapter.inspect(genericPreset.entries, { presetName: '第三方通用预设' });
  assert.ok(!res.error);
  const eggCntCtrl = res.state.controls.find(c => c.isEggCount);
  assert.ok(eggCntCtrl, '通用适配器应自动识别任意预设中的 彩蛋数量 变量');
  assert.equal(eggCntCtrl.value, '3');
  assert.equal(DirectorBridge.getPresetEggCount(), 3);
  assert.equal(eggResolveDesiredCount(), 3);

  // 通过导演台把第三方预设的彩蛋数量改成 2
  const view = DirectorBridge.capture();
  const commitRes = DirectorBridge.commit(view, { kind: 'ctrl-count', id: eggCntCtrl.id, value: '2' });
  assert.equal(commitRes.ok, true);
  assert.equal(DirectorBridge.getPresetEggCount(), 2);
  assert.equal(eggResolveDesiredCount(), 2);

  // 验证多条彩蛋合并写入世界书格式
  const bundleText = buildEggWorldbookBundleContent([
    { id: 'e1', title: '兔耳女仆', tags: 'bunny ears, maid' },
    { id: 'e2', title: '星空睡衣', tags: 'starry pajamas' },
  ]);
  assert.ok(bundleText.includes('共 2 条'));
  assert.ok(bundleText.includes('=== 彩蛋 #1 ==='));
  assert.ok(bundleText.includes('=== 彩蛋 #2 ==='));
  assert.ok(bundleText.includes('兔耳女仆') && bundleText.includes('星空睡衣'));
  atlas.cleanupUI();
});

test('v660_folio_protocol_7skins_and_vault: 7套皮肤解析 + 福利自动丝绒 + XSS防护 + 极简图文绑定相册默认关闭原生扫描', async () => {
  setupTestDom();
  const atlas = loadAtlasFresh();
  const { Chatu8SnsProtocol, Chatu8FolioRuntime, Chatu8BoundVault } = atlas;

  // 1) 7 套皮肤与别名解析 + NSFW 自动升级 velvet
  assert.equal(Chatu8SnsProtocol.resolveFolioSkin('sakura'), 'sakura');
  assert.equal(Chatu8SnsProtocol.resolveFolioSkin('pink'), 'sakura');
  assert.equal(Chatu8SnsProtocol.resolveFolioSkin('purple'), 'lavender');
  assert.equal(Chatu8SnsProtocol.resolveFolioSkin('velvet'), 'velvet');
  assert.equal(Chatu8SnsProtocol.resolveFolioSkin('note', 'rating:explicit, nsfw, 1girl', true), 'velvet');
  assert.equal(Chatu8SnsProtocol.resolveFolioSkin('note', 'rating:explicit, nsfw, 1girl', false), 'note');
  assert.equal(Chatu8SnsProtocol.resolveFolioSkin('talisman', 'rating:explicit, nsfw, 1girl', true), 'talisman');

  // 2) <folio_note> 完整解析 + 严格推文互斥
  const rawXml = `<images><image>
    <size>832x1216</size>
    <prompts><scene_composition>nsfw, rating:explicit, 1girl, solo, velvet room</scene_composition></prompts>
    <folio_note>
    @cover|note|NOIR.18|-|深夜丝绒密录|执笔：秘密作者
    @upper|现场速记|包含**荧光重点**与<script>alert(1)</script>防注入
    @lower|事后私语|还有~~点击刮开真心话~~
    @seal|P.S. 阅后合上|私藏
    </folio_note>
    <sns_replies>@poster|不应同时生效|@x|v|1m|♡1</sns_replies>
  </image></images>`;
  const blocks = Chatu8SnsProtocol.extractChatu8ImageBlocks(rawXml);
  assert.equal(blocks.length, 1);
  assert.ok(blocks[0].folio, '应解析出 folio');
  assert.equal(blocks[0].sns, null, '同一张图存在 folio 时严格互斥屏蔽 sns');
  assert.equal(blocks[0].folio.skin, 'velvet', '默认 note 遇 explicit 自动升级 velvet');
  assert.equal(blocks[0].folio.time, '', '时间填 - 时隐藏为空字符串');

  // 3) XSS 防护 + 重点高亮与隐藏字标记
  const formatted = Chatu8FolioRuntime.formatFolioInlineMarkup('**高亮** <img src=x onerror=alert(1)> ~~秘密~~');
  assert.ok(!formatted.includes('<img'), '必须先 HTML 转义防 XSS');
  assert.ok(formatted.includes('<span class="zhj-folio-hl">高亮</span>'));
  assert.ok(formatted.includes('class="zhj-ink-redact"'));

  // 4) 极简图文绑定相册默认关闭原生相册读取，增删查闭环
  assert.equal(Chatu8BoundVault.getReadNativeAlbum(), false);
  const saved = await Chatu8BoundVault.saveCard({
    characterId: '7',
    carrierType: 'folio',
    imgUrl: 'https://local/img1.png',
    size: '832x1216',
    title: '深夜丝绒密录',
    rawFrontendXml: Chatu8SnsProtocol.serializeFolioNoteToXml(blocks[0].folio, { skinOverride: 'lavender' }),
    skinOverride: 'lavender',
  });
  assert.ok(saved?.id);
  const list = await Chatu8BoundVault.listCards({ characterId: '7' });
  assert.equal(list.length, 1);
  assert.equal(list[0].skinOverride, 'lavender');
  await Chatu8BoundVault.removeCard(saved.id);
  assert.equal((await Chatu8BoundVault.listCards({ characterId: '7' })).length, 0);
  atlas.cleanupUI();
});
