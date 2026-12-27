import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture } from './helpers/v690-wardrobe.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('v6140-1 · 全载体双挂件解析、同图共存、6款盲盒渲染、0常驻3D层与0输入框耦合', async t => {
  const { atlas, ctx, env } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const P = atlas.Chatu8SnsProtocol;
  const PB = atlas.Chatu8PolaroidBackRuntime;
  const D = atlas.DirectorDualCore;

  // 1. 静态红线：chatu8-polaroid-back.css & .js 零 backdrop-filter / 零 font-weight:650 / 零 preserve-3d / 零 #send_textarea / 零 rgba
  const pbCss = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'chatu8-polaroid-back.css'), 'utf8');
  const pbJs = fs.readFileSync(path.join(ROOT, 'src', 'integrations', 'chatu8-polaroid-back.js'), 'utf8');
  assert.ok(!/backdrop-filter/i.test(pbCss));
  assert.ok(!/font-weight\s*:\s*650/i.test(pbCss));
  assert.ok(!/preserve-3d/i.test(pbCss));
  assert.ok(!/rgba\s*\(/i.test(pbCss));
  assert.ok(!/send_textarea/i.test(pbJs));

  // 2. 协议解析：纯插图同图双挂 <polaroid_back> + <sns_replies>、拍立得自动黑芯皮肤、手札图自动让路
  const rawReply = [
    '<images>',
    '<image><size>832x1216</size><prompts><scene_composition>pure_art_rainy_tower</scene_composition><character_1>1girl</character_1></prompts>',
    '<polaroid_back>',
    '@mode|duet|双人抢笔互怼|莉娅 & 欧内酱',
    '@line1|莉娅：我都说了怀表还走得准，**明明是你跑太慢**！',
    '@line2|欧内酱：表针都卡在三点了还嘴硬——~~不过手这么冰，抓紧我披风~~。',
    '@foot|旧钟楼阁楼 · 雨夜留影',
    '</polaroid_back>',
    '<sns_replies>',
    '@poster|下城区夜雨速报|@rain_watch|v|刚刚|🔁 12 · ♡ 88',
    '@reply|路过吟游诗人|@bard_01|-|1分钟前|@rain_watch|纯插图直接盖楼还不拆小头像槽，好评！|♡ 66',
    '</sns_replies>',
    '</image>',
    '<image><size>832x1216</size><prompts><scene_composition>polaroid photo, night alley</scene_composition><character_1>1girl</character_1></prompts>',
    '<polaroid_back>',
    '@mode|tcg|SSR·金闪|霜骸巨龙鉴定',
    '@line1|奇葩习性：每逢雷雨必在屋檐下数冰锥，**最怕热姜茶**',
    '@line2|黑市掉宝：霜骨鳞片×3 / 冻硬的龙角糖×1',
    '@foot|冒险者公会估值：8,400 金币',
    '</polaroid_back>',
    '</image>',
    '<image><size>832x1216</size><prompts><scene_composition>scrapbook, folio_page</scene_composition></prompts>',
    '<folio_note>@cover|wax|NO.01|雨夜|手札优先|莉娅\n@upper|表面|正常纪事\n@lower|私语|~~真心话~~\n@seal|-|私藏</folio_note>',
    '<polaroid_back>@mode|story|应被让路|莉娅\n@line1|不应挂在手札上</polaroid_back>',
    '</image>',
    '</images>',
  ].join('\n');

  const blocks = P.extractChatu8ImageBlocks(rawReply);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].polaroidBack?.mode, 'duet');
  assert.equal(blocks[0].polaroidBack?.skin, 'warm', '纯插图默认暖白亚麻背签纸');
  assert.equal(blocks[0].sns?.replies?.length, 1, '纯插图允许同图双挂 <polaroid_back> + <sns_replies>');
  assert.equal(blocks[1].polaroidBack?.mode, 'tcg');
  assert.equal(blocks[1].polaroidBack?.skin, 'instax', '拍立得默认黑芯相纸背');
  assert.equal(blocks[1].polaroidBack?.tier, 'SSR');
  assert.ok(blocks[2].folio && !blocks[2].polaroidBack, '存在 <folio_note> 时 <polaroid_back> 自动让路');

  // 3. 验证全部 6 款盲盒渲染（含 XSS 防护、涂黑透光、银粉刮刮乐与静止态 transform: none）
  for (const mode of ['story', 'duet', 'ng', 'tcg', 'market', 'scratch']) {
    const container = env.makeEl('div');
    container.classList.add('st-chatu8-image-container');
    const img = env.makeEl('img');
    img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    container.appendChild(img);
    env.doc.body.appendChild(container);

    const card = {
      id: 'b_' + mode,
      size: '832x1216',
      polaroidBack: {
        mode,
        skin: mode === 'tcg' ? 'instax' : 'warm',
        tier: 'UR',
        badge: `测试_${mode}`,
        author: '<script>alert(1)</script>',
        line1: '第一段 **加粗高亮** 测试',
        line2: mode === 'scratch' ? '隐藏暴击：~~SSR双倍掉宝~~' : '第二段 ~~涂黑真心话~~',
        foot: '落款',
      },
    };
    assert.equal(PB.mountPolaroidBackOnContainer(img, container, card), true);
    const inner = container.querySelector('.fg-flip-inner');
    assert.equal(inner.style.transform, 'none', `${mode} 静止态必须 0 常驻 3D 合成层`);
    const back = container.querySelector('.fg-face-back');
    assert.equal(back.getAttribute('data-mode'), mode);
    assert.ok(!back.innerHTML.includes('<script>'), '必须严格转义防 XSS');
    if (mode === 'scratch') {
      assert.ok(back.innerHTML.includes('fg-scratch-strip'), 'scratch 模式应渲染银粉刮刮乐条');
    } else {
      assert.ok(back.innerHTML.includes('redacted-ink'), '涂黑句应渲染点击透光节点');
    }
  }

  // 4. 验证三档随机轮流与跨载体评论楼宏指令（0 chibi inset 拆槽）
  const proto = D.buildUniversalAttachmentProtocol({
    polaroidBackScope: 'all',
    polaroidBackFlavor: 'random',
    snsAttachmentScope: 'selected',
  }, '开', '单格_轮换', 31);
  assert.match(proto, /三档随机轮流/);
  assert.match(proto, /严禁同轮连刷同一种款式/);
  assert.match(proto, /严禁复述本楼已写正文/);
  assert.match(proto, /严禁拆左上 Q 版小头像槽/);
  assert.match(proto, /chibi inset/);

  // 5. 验证 sns-store 编码/解码无损保留 polaroidBack
  ctx.chat = [{ mes: 'test', extra: {} }];
  const savedCard = {
    id: 'c_dual', tagDigest: 'td1', normDigest: 'nd1', looseDigest: 'ld1', size: '832x1216',
    folio: null, polaroidBack: blocks[0].polaroidBack, sns: blocks[0].sns,
  };
  atlas.Chatu8SnsStore.writeMessageCard(ctx, 0, savedCard, { chatKey: 'k1', persist: false });
  const reloaded = atlas.Chatu8SnsStore.readMessageCards(ctx.chat[0]);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].polaroidBack?.mode, 'duet');
  assert.equal(reloaded[0].sns?.replies?.length, 1);
});
