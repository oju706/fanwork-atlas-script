import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function loadAtlas() {
  const full = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[full];
  return require(full);
}

function makePack() {
  return {
    version: 'v691-test',
    workMeta: {
      genshin_impact: ['game', '二游 / 手游抽卡', 2020, '原神'],
      blue_archive: ['game', '二游 / 手游抽卡', 2021, '碧蓝档案'],
      frieren: ['acg', '经典 / 综合漫改', 2023, '葬送的芙莉莲'],
      arcane: ['other', '欧美动画与影视', 2021, '双城之战'],
    },
    records: [
      ['刻晴', ['刻晴'], ['原神'], '角色的tag是keqing_(genshin_impact)，作品名是genshin_impact。\n角色的外貌tag是purple_hair, purple_eyes, long_hair, twin_braids, cat_ears, glasses, hair_ornament。\n原作的服装tag是dress, pantyhose。\n角色性别：女。', 0, 0, 'keqing_(genshin_impact)', 'genshin_impact'],
      ['希娜', ['希娜'], ['碧蓝档案'], '角色的tag是hina_(blue_archive)，作品名是blue_archive。\n角色的外貌tag是purple_hair, purple_eyes, long_hair, halo, tsurime, blunt_bangs。\n原作的服装tag是military_uniform, coat。\n角色性别：女。', 0, 0, 'hina_(blue_archive)', 'blue_archive'],
      ['菲伦', ['菲伦'], ['葬送的芙莉莲'], '角色的tag是fern_(sousou_no_frieren)，作品名是frieren。\n角色的外貌tag是purple_hair, purple_eyes, long_hair, straight_hair, mole_under_eye。\n原作的服装tag是dress, coat。\n角色性别：女。', 0, 0, 'fern_(sousou_no_frieren)', 'frieren'],
      ['凯特琳', ['凯特琳'], ['双城之战'], '角色的tag是caitlyn_(league_of_legends)，作品名是arcane。\n角色的外貌tag是purple_hair, purple_eyes, long_hair, swept_bangs。\n原作的服装tag是military_uniform。\n角色性别：女。', 0, 0, 'caitlyn_(league_of_legends)', 'arcane'],
      ['低热度路人', ['低热度路人'], ['原神'], '角色的tag是low_post_girl，作品名是genshin_impact。\n角色的外貌tag是purple_hair, purple_eyes, long_hair。\n角色性别：女。', 0, 0, 'low_post_girl', 'genshin_impact'],
    ],
  };
}

test('v6.9.1 彩蛋评论与收藏修复：ToolCall JSON 转义换行、紧跟 </image> 后的 <sns_replies>、6/8 列模板及图文绑定相册收藏持久化', async () => {
  setupTestDom();
  globalThis.SillyTavern = { getContext: () => ({ characterId: 0 }) };
  const atlas = loadAtlas();

  // 1. 番外推文前端模板必须包含完整多行 <sns_replies> XML 示范
  const vars = atlas.DirectorDualCore.buildEggFrontendVars('番外推文');
  const eggFmt = vars['彩蛋前端格式'] || Object.values(vars).join('\n');
  assert.match(eggFmt, /<sns_replies>/);
  assert.match(eggFmt, /@poster\|/);
  assert.match(eggFmt, /@reply\|/);

  // 2. ToolCall arguments 中 JSON 转义的 \\n 能被 extractChatu8FullReplyText 还原成真实换行，并完整解析出评论区
  const toolArgText = [
    '<image>',
    '<title_styled>【🎁番外推文】深夜咖啡馆自拍</title_styled>',
    '<prompts>',
    '1girl, solo, cafe, 832x1216',
    '</prompts>',
    '<sns_replies>',
    '@poster|小葵|@aoi_coffee|v|刚刚|🔁 19 · ♡ 142',
    '@reply|林岚|@linlan|-|2分钟前|@aoi_coffee|这家店的布丁也很绝|♡ 28',
    '@reply|小葵|@aoi_coffee|v|1分钟前|@linlan|明天一起去吃！|♡ 12',
    '</sns_replies>',
    '</image>',
  ].join('\n');
  const fullReply = atlas.extractChatu8FullReplyText({
    choices: [{
      message: {
        content: '',
        tool_calls: [{ function: { name: 'output_story', arguments: JSON.stringify({ buffer_content: toolArgText }) } }],
      },
    }],
  });
  assert.equal(fullReply.includes('\n@reply|林岚|@linlan'), true);
  assert.equal(fullReply.includes('\\n@reply'), false);

  const blocks = atlas.Chatu8SnsProtocol.extractChatu8ImageBlocks(fullReply);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].isBonusEgg, true);
  assert.equal(blocks[0].sns?.poster?.name, '小葵');
  assert.equal(blocks[0].sns?.replies?.length, 2);
  assert.equal(blocks[0].sns?.replies?.[1]?.replyTo, '@linlan');

  // 3. LLM 把 <sns_replies> 放在 </image> 紧后方时也能自动归属到前一张彩蛋图
  const trailingXml = [
    '<image>',
    '<title_styled>【🎁番外·推文】雨天撑伞</title_styled>',
    '<prompts>1girl, umbrella, 832x1216</prompts>',
    '</image>',
    '<sns_replies>',
    '@poster|小葵|@aoi|v|刚刚|🔁 10 · ♡ 99',
    '@reply|阿明|@aming|-|1分钟前|@aoi|我马上来接你|♡ 15',
    '</sns_replies>',
  ].join('\n');
  const trailingBlocks = atlas.Chatu8SnsProtocol.extractChatu8ImageBlocks(trailingXml);
  assert.equal(trailingBlocks.length, 1);
  assert.equal(trailingBlocks[0].sns?.poster?.name, '小葵');
  assert.equal(trailingBlocks[0].sns?.replies?.length, 1);

  // 4. 兼容字面 \\n 转义残留的 <sns_replies>
  const escaped = atlas.Chatu8SnsProtocol.parseSnsRepliesFromXml('<sns_replies>\\n@poster|测试|@t|-|刚刚|🔁 1 · ♡ 5\\n@reply|路人|@p|-|1分钟前|@t|好评|♡ 2\\n</sns_replies>');
  assert.equal(escaped?.poster?.name, '测试');
  assert.equal(escaped?.replies?.length, 1);

  // 5. 番外特典收藏保留 isBonusEgg 与 cardId，即使换新 blob URL 也能按 cardId 命中已收藏状态
  const savedBonus = await atlas.Chatu8BoundVault.saveCard({
    cardId: 'card_bonus_egg_1',
    characterId: 0,
    carrierType: 'sns',
    imgUrl: 'data:image/webp;base64,AAAA',
    title: '贝莉卡·科尔萨·韦尔',
    rawFrontendXml: atlas.Chatu8SnsProtocol.serializeSnsRepliesToXml(blocks[0].sns),
    isBonusEgg: true,
  });
  assert.equal(savedBonus.isBonusEgg, true);
  assert.equal(savedBonus.cardId, 'card_bonus_egg_1');
  const foundByCardId = await atlas.Chatu8BoundVault.findByUrl('blob:http://localhost/new-random-uuid', 'sns', 'card_bonus_egg_1');
  assert.equal(foundByCardId?.id, savedBonus.id);
  await atlas.Chatu8BoundVault.removeCard(savedBonus.id);
});

test('v6.9.1 选角筛选池（23分类 / 热度范围 / 多作品池）+ 单项取消/恢复排除词 + 0.8~1.0 权重 + 档案库只读隔离', async (t) => {
  const env = setupTestDom();
  const dnaPayload = {
    profiles: {
      default: {
        characters: {
          小紫: {
            姓名: '小紫',
            性别: '女',
            头部DNA: 'purple hair, purple eyes, long hair',
            上半身外貌串: 'petite',
            上半身服装串: 'white shirt',
          },
        },
      },
    },
  };
  const dnaBefore = JSON.stringify(dnaPayload);
  globalThis.SillyTavern = {
    getContext: () => ({
      chatId: 'chat_v691',
      characterId: 0,
      characters: [{ name: '测试卡' }],
      extensionSettings: { 'st-chatu8-dna': dnaPayload },
      chat: [{ mes: '{小紫}「今天去哪里？」', is_user: false }],
    }),
  };

  const atlas = loadAtlas();
  t.after(() => atlas.cleanupUI());
  atlas.buildIndex(makePack());
  atlas.setRecordPosts([900, 220, 1600, 60, 15]);
  const W = atlas.WardrobeCasting;
  const CM = atlas.CastingMatch;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey();

  // 1. 分类列表与作品搜索
  const cats = W.listWorkCategories();
  assert.ok(cats.some(c => c.name === '二游 / 手游抽卡' && c.workCount === 2));
  assert.ok(cats.some(c => c.name === '欧美动画与影视' && c.workCount === 1));
  const foundWorks = W.searchWorksForCasting('原神');
  assert.equal(foundWorks[0]?.wtag, 'genshin_impact');

  // 2. 分类过滤 + 热度范围 (minPosts ~ maxPosts) 同时作用于智能推荐与目录搜索
  const purpleHair = W.hairMaskOf('purple hair');
  const purpleEye = W.eyeMaskOf('purple eyes');
  await W.updateCastingFilter({ includeCats: ['二游 / 手游抽卡'], minPosts: 100, maxPosts: 500 }, key);
  const smartPool = await W.recommendFaces({
    chatKey: key, seedKey: '小紫', genderMask: 1, hairMask: purpleHair, eyeMask: purpleEye, limit: 8, approximate: false,
  });
  assert.deepEqual(smartPool.exact.map(x => x.ctag), ['hina_(blue_archive)']);

  const catPool = await W.queryCastingCatalog({ chatKey: key, useStoreFilter: true });
  assert.deepEqual(catPool.items.map(x => x.ctag), ['hina_(blue_archive)']);

  // 3. 排除欧美分类 + 指定多作品池 + 单角色暂不推荐与恢复
  await W.updateCastingFilter({ includeCats: [], excludeCats: ['欧美动画与影视'], includeWorks: ['genshin_impact', 'frieren'], minPosts: 100, maxPosts: 0 }, key);
  const workPool = await W.recommendFaces({
    chatKey: key, seedKey: '小紫', genderMask: 1, hairMask: purpleHair, eyeMask: purpleEye, limit: 8, approximate: false,
  });
  assert.deepEqual(workPool.exact.map(x => x.wtag).sort(), ['frieren', 'genshin_impact']);

  // 暂不推荐刻晴 -> 推荐结果不再出现刻晴；恢复后重新出现
  const st1 = await W.loadChatStore(key);
  const keqingCid = workPool.exact.find(x => x.ctag === 'keqing_(genshin_impact)').cid;
  st1.rejectedFaces['小紫'] = [keqingCid];
  await W.saveChatStore(st1);
  const afterReject = await W.recommendFaces({
    chatKey: key, seedKey: '小紫', genderMask: 1, hairMask: purpleHair, eyeMask: purpleEye, limit: 8, approximate: false,
  });
  assert.deepEqual(afterReject.exact.map(x => x.ctag), ['fern_(sousou_no_frieren)']);

  // 4. 权重严格限制在 0.8~1.0 + 单项取消/恢复排除词 + 联动 stripPos 清理
  const skins = await W.readSkins([0]);
  const keqingSkin = skins.get(0);
  assert.ok(CM.sketch(keqingSkin).includes('紫发'));
  assert.ok(CM.sketch(keqingSkin).includes('猫耳'));

  const baseRole = W.createRole({ identityMode: 'oc', castStatus: 'bound', castingPrimaryCid: keqingCid, faceWeight: 0.9 });
  const hints = { genderMask: 1, hairMask: purpleHair, primaryHairBit: purpleHair, eyeMask: purpleEye, hairLength: 'long', ears: false, glasses: false, sources: {} };
  const plan0 = CM.buildFacePlan(baseRole, hints, keqingSkin);
  assert.match(plan0.positive, /^0\.9::keqing_\(genshin_impact\), genshin_impact::/);
  assert.ok(plan0.removed.includes('cat ears'));
  assert.ok(plan0.removed.includes('glasses'));
  assert.ok(plan0.positive.includes('human ears'));
  assert.ok(plan0.positive.includes('no eyewear'));

  // 取消排除 cat ears -> cat ears 移入 cancelledRemoved，且联动 human ears 自动撤销；glasses 仍保持排除
  const cancelRole = W.createRole({ ...baseRole, cancelledUc: ['cat ears'], faceWeight: 1.5 });
  assert.equal(cancelRole.faceWeight, 1.0); // 超出 1.0 自动钳制到 1.0
  const plan1 = CM.buildFacePlan(cancelRole, hints, keqingSkin);
  assert.match(plan1.positive, /^keqing_\(genshin_impact\), genshin_impact, alternate costume/);
  assert.equal(plan1.removed.includes('cat ears'), false);
  assert.deepEqual(plan1.cancelledRemoved, ['cat ears']);
  assert.equal(plan1.positive.includes('human ears'), false);
  assert.equal(plan1.removed.includes('glasses'), true);
  assert.equal(plan1.positive.includes('no eyewear'), true);

  // 原作本尊不受自定义 faceWeight 影响，恒定 1.0
  const canonPlan = CM.buildFacePlan(W.createRole({ identityMode: 'fanwork', castStatus: 'canon', faceWeight: 0.8 }), hints, keqingSkin);
  assert.equal(canonPlan.positive, 'keqing_(genshin_impact), genshin_impact');

  // 5. 全程对 st-chatu8-dna 保持 100% 只读零篡改
  assert.equal(JSON.stringify(dnaPayload), dnaBefore);
});
