import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './helpers/v690-wardrobe.mjs';

import { createRealChatu8DomHarness, simulateStChatu8FloorInsertion } from './helpers/chatu8-dom.mjs';

test('v6146-1 · 推文解析器全列数容错契约（3/4/5/6/7/8/9列 + 省略占位符- + 正文含竖线 + 尾随裸推文零丢失）', async t => {
  const { atlas } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const P = atlas.Chatu8SnsProtocol;

  const mixedXml = `<sns_replies>
@poster|贝莉卡|@verika|3分钟前|🔁 19 · ♡ 128
@reply|莉普|@lip_fed|1分钟前|笑死，6列省掉两个横杠也绝不能被当成点赞删掉！|♡ 42
@reply|三号机|@unit03|1分钟前|@verika|7列省掉认证横杠也必须完整保留正文|♡ 31
@reply|水手甲|@sailor|v|刚刚|@lip_fed|7列漏写末尾点赞列也能正常出评论
@reply|吃瓜路人乙|4列带赞无账号评论正文|♡ 12
@reply|极简路人丙|3列极简评论正文
@reply|损友丁|@friend_d|-|2分钟前|@verika|前半句吐槽 | 后半句带竖线|♡ 99
</sns_replies>`;

  const parsed = P.parseSnsRepliesFromXml(mixedXml);
  assert.ok(parsed && parsed.poster);
  assert.equal(parsed.poster.time, '3分钟前');
  assert.equal(parsed.replies.length, 6);
  assert.equal(parsed.replies[0].text, '笑死，6列省掉两个横杠也绝不能被当成点赞删掉！');
  assert.equal(parsed.replies[0].likesNum, 42);
  assert.equal(parsed.replies[1].text, '7列省掉认证横杠也必须完整保留正文');
  assert.equal(parsed.replies[1].replyTo, '@verika');
  assert.equal(parsed.replies[2].text, '7列漏写末尾点赞列也能正常出评论');
  assert.equal(parsed.replies[3].text, '4列带赞无账号评论正文');
  assert.equal(parsed.replies[4].text, '3列极简评论正文');
  assert.equal(parsed.replies[5].text, '前半句吐槽 | 后半句带竖线');

  const bareAfterClose = `<images>
<image>
<regex>甲板夜风</regex>
<size>832x1216</size>
<prompts><scene_composition>night deck, moonlight, ocean</scene_composition><character_1><prompt>1girl</prompt></character_1></prompts>
</image>
@poster|夜航日志|@night_deck|v|刚刚|♡ 66
@reply|副官|@adjutant|1分钟前|裸写在闭合标签外也能救回来！|♡ 15
</images>`;
  const blocks = P.extractChatu8ImageBlocks(bareAfterClose);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].sns?.replies?.[0]?.text, '裸写在闭合标签外也能救回来！');

  // 红队加固验证：前半段含 chinese text 的两张不同场景推文绝不误吞中间场景词、绝不撞 skeletonDigest
  const linkA = 'image###Scene Composition:1girl, solo focus, chibi inset, social media post, chinese text, outdoor cafe, sunset glow, text. Text: 笨蛋{{user}}！,832x1216;###';
  const linkB = 'image###Scene Composition:1girl, solo focus, chibi inset, social media post, chinese text, rainy night alley, neon sign, text. Text: 别跑{{user}}！,832x1216;###';
  const dA = P.digestChatu8ButtonLink(linkA);
  const dB = P.digestChatu8ButtonLink(linkB);
  assert.ok(dA.skeletonDigest && dB.skeletonDigest);
  assert.notEqual(dA.skeletonDigest, dB.skeletonDigest, '前半段含 chinese text 的不同场景推文绝不能因正则贪婪吞词导致 skeletonDigest 撞车');
  assert.notEqual(dA.sceneDigest, dB.sceneDigest, '不同场景推文的 sceneDigest 必须严格区分');
});

test('v6146-2 · 实机智绘姬同段头插 DOM 倒置 + <scene_composition> 内 Text 宏展开/词表替换：推文不丢评、彩蛋不串正片', async t => {
  const { atlas, ctx, env } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const sns = atlas.Chatu8SnsRuntime;
  atlas.installChatu8PreGenGate();
  sns.start();
  t.after(() => sns.stop());

  const paragraphs = [
    '第一段：海港酒馆灯火通明，众人围坐在橡木桌旁。',
    '末段：贝莉卡气鼓鼓地拍下被偷吃的草莓蛋糕发上动态。角落里一张无框剪影一闪而过。深夜露台还藏着一段番外彩蛋密语。',
  ];
  ctx.chat = [
    { mes: '开场', is_user: false, extra: {} },
    { mes: paragraphs.join('\n\n'), is_user: false, extra: {} },
  ];

  const rawXml = `<images>
<image>
<regex>海港酒馆灯火通明</regex>
<title_styled>酒馆开场</title_styled>
<size>1216x832</size>
<prompts><scene_composition>harbor tavern interior, warm lantern light, wooden tables</scene_composition><character_1><prompt>2girls, sitting</prompt><centers>0.5,0.5</centers></character_1></prompts>
</image>
<image>
<regex>贝莉卡气鼓鼓地拍下被偷吃的草莓蛋糕</regex>
<title_styled>蛋糕悬案动态</title_styled>
<size>832x1216</size>
<prompts>
<scene_composition>1girl, solo focus, chibi inset, fake phone screenshot, social media post, like and retweet, cafe table, half-eaten cake, chinese text, text. Text: 笨蛋{{user}}居然偷吃我的草莓蛋糕！</scene_composition>
<character_1><prompt>girl, chibi, circular profile picture icon, head only</prompt><centers>0.130,0.085</centers></character_1>
<character_2><prompt>girl, red twintails, pouting, pointing at plate</prompt><centers>0.500,0.575</centers></character_2>
</prompts>
<sns_replies>
@poster|贝莉卡|@verika_corsa|v|刚刚|🔁 34 · ♡ 210
@reply|莉普|@lip_fed|1分钟前|明明是你自己梦游吃掉了一半吧！|♡ 88
</sns_replies>
</image>
<image>
<regex>角落里一张无框剪影一闪而过</regex>
<title_styled>暗巷剪影</title_styled>
<size>1216x832</size>
<prompts><scene_composition>dark alley silhouette, heavy rain, dramatic shadow, single borderless full-page panel</scene_composition><character_1><prompt>1boy, dark cloak, speech bubble, chinese text, text. Text: {{char}}别追过来</prompt><centers>0.5,0.5</centers></character_1></prompts>
</image>
<image>
<regex>深夜露台还藏着一段番外彩蛋密语</regex>
<title_styled>【🎲番外彩蛋】露台夜话</title_styled>
<size>832x1216</size>
<prompts><scene_composition>polaroid photo, instant film, white border, moonlit balcony, two wine glasses, chinese text, text. Text: 只给{{user}}看的深夜特典</scene_composition><character_1><prompt>1girl, nightgown, blushing</prompt><centers>0.5,0.55</centers></character_1></prompts>
<polaroid_back>
@mode|story|🎲 深夜特典|贝莉卡
@line1|杯底还留着 **树莓甜酒的余温**
@line2|~~其实草莓蛋糕是特意留给你的~~
@foot|零点露台
</polaroid_back>
</image>
</images>`;

  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_inv', floorId: 1 });
  ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'req_inv', success: true, data: { reply: rawXml } });

  const { patchDoc } = createRealChatu8DomHarness(env);
  const dom = patchDoc(env.doc, env.doc.documentElement);
  const chatEl = dom.makeEl('div');
  chatEl.id = 'chat';
  const mesEl = dom.makeEl('div');
  mesEl.classList.add('mes');
  mesEl.setAttribute('mesid', '1');
  const mesText = dom.makeEl('div');
  mesText.classList.add('mes_text');
  env.doc.body.appendChild(chatEl);
  chatEl.appendChild(mesEl);
  mesEl.appendChild(mesText);

  const slots = simulateStChatu8FloorInsertion({
    dom,
    mesText,
    paragraphs,
    xmlItems: [
      { regex: '海港酒馆灯火通明', title: '酒馆开场', rawLink: 'image###Scene Composition:harbor tavern interior, warm lantern light, wooden tables,1216x832;Character 1 Prompt:2girls, sitting|centers:0.5,0.5;###' },
      { regex: '贝莉卡气鼓鼓地拍下被偷吃的草莓蛋糕', title: '蛋糕悬案动态', rawLink: 'image###Scene Composition:1girl, solo focus, chibi inset, fake phone screenshot, social media post, like and retweet, cafe table, half-eaten cake, chinese text, text. Text: 笨蛋{{user}}居然偷吃我的草莓蛋糕！,832x1216;Character 1 Prompt:girl, chibi, circular profile picture icon, head only|centers:0.130,0.085;Character 2 Prompt:girl, red twintails, pouting, pointing at plate|centers:0.500,0.575;###' },
      { regex: '角落里一张无框剪影一闪而过', title: '暗巷剪影', rawLink: 'image###Scene Composition:dark alley silhouette, heavy rain, dramatic shadow, single borderless full-page panel,1216x832;Character 1 Prompt:1boy, dark cloak, speech bubble, chinese text, text. Text: {{char}}别追过来|centers:0.5,0.5;###' },
      { regex: '深夜露台还藏着一段番外彩蛋密语', title: '【🎲番外彩蛋】露台夜话', rawLink: 'image###Scene Composition:polaroid photo, instant film, white border, moonlit balcony, two wine glasses, chinese text, text. Text: 只给{{user}}看的深夜特典,832x1216;Character 1 Prompt:1girl, nightgown, blushing|centers:0.5,0.55;###' },
    ],
  });

  const domBtns = mesEl.querySelectorAll('button.image-tag-button');
  assert.equal(domBtns[1], slots[3].btn);
  assert.equal(domBtns[2], slots[2].btn);
  assert.equal(domBtns[3], slots[1].btn);

  sns.sweepKnownSnsFloors();
  const rPlain = slots[2].renderImage();
  sns.sweepKnownSnsFloors();
  assert.equal(rPlain.container.classList.contains('fg-sns-bound'), false);
  assert.equal(rPlain.container.classList.contains('fg-polaroid-back-bound'), false);

  const rTweet = slots[1].renderImage();
  sns.sweepKnownSnsFloors();
  assert.equal(rTweet.container.classList.contains('fg-sns-bound'), true);
  const threadEl = rTweet.container.querySelector('.fg-sns-thread');
  const collectDeepText = (n) => !n ? '' : ((n.childNodes?.length ? n.childNodes : (n.children || [])).length ? (n.childNodes?.length ? n.childNodes : n.children).map(collectDeepText).join('') : (n.textContent || ''));
  assert.match(collectDeepText(threadEl.shadowRoot || threadEl), /明明是你自己梦游吃掉了一半吧/);

  const rEgg = slots[3].renderImage();
  sns.sweepKnownSnsFloors();
  assert.equal(rEgg.container.classList.contains('fg-polaroid-back-bound'), true);
  assert.equal(rEgg.container.classList.contains('fg-sns-bound'), false);
});

test('v6146-3 · Iframe 渲染楼层预绑后出图不丢卡 (mesId 反查宿主 .mes) + 跨 <p> 段落锚点匹配', async t => {
  const { atlas, ctx, env } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const sns = atlas.Chatu8SnsRuntime;
  atlas.installChatu8PreGenGate();
  sns.start();
  t.after(() => sns.stop());

  ctx.chat = [
    { mes: '开场', is_user: false, extra: {} },
    { mes: 'Iframe 楼层推文测试', is_user: false, extra: {} },
  ];

  const iframeXml = `<images>
<image>
<regex>星港列车驶过跨海大桥</regex>
<title_styled>跨海夜车</title_styled>
<size>832x1216</size>
<prompts><scene_composition>starport train crossing sea bridge, neon reflection, night sky</scene_composition><character_1><prompt>1girl, window seat</prompt></character_1></prompts>
<sns_replies>
@poster|星港旅人|@star_train|v|刚刚|🔁 9 · ♡ 77
@reply|列车长|@conductor|1分钟前|下一站终点站，别坐过头啦！|♡ 21
</sns_replies>
</image>
</images>`;

  ctx.eventSource.emit('ch-llm-image-gen-request', { id: 'req_iframe', floorId: 1 });
  ctx.eventSource.emit('ch-llm-image-gen-response', { id: 'req_iframe', success: true, data: { reply: iframeXml } });

  const { patchDoc } = createRealChatu8DomHarness(env);
  const outerDom = patchDoc(env.doc, env.doc.documentElement);
  const chatEl = outerDom.makeEl('div');
  chatEl.id = 'chat';
  const mesEl = outerDom.makeEl('div');
  mesEl.classList.add('mes');
  mesEl.setAttribute('mesid', '1');
  const iframeEl = outerDom.makeEl('iframe');
  env.doc.body.appendChild(chatEl);
  chatEl.appendChild(mesEl);
  mesEl.appendChild(iframeEl);

  const idocRoot = env.makeEl('html');
  const idocHead = env.makeEl('head');
  const idocBody = env.makeEl('body');
  idocRoot.appendChild(idocHead);
  idocRoot.appendChild(idocBody);
  const idoc = {
    documentElement: idocRoot,
    head: idocHead,
    body: idocBody,
    createElement: (tag) => { const el = env.makeEl(tag); el.ownerDocument = idoc; return el; },
    createElementNS: (_ns, tag) => { const el = env.makeEl(tag); el.ownerDocument = idoc; return el; },
    getElementById: (id) => idoc.querySelector(`#${id}`),
    addEventListener: () => {},
  };
  const innerDom = patchDoc(idoc, idocRoot);
  iframeEl.contentDocument = idoc;

  const pProse = innerDom.makeEl('p');
  pProse.appendChild(innerDom.makeText('星港列车驶过跨海大桥，窗外霓虹倒映在海面上。'));
  const pSlot = innerDom.makeEl('p');
  const btn = innerDom.makeEl('button');
  btn.classList.add('image-tag-button');
  const link = 'image###Scene Composition:starport train crossing sea bridge, neon reflection, night sky,832x1216;Character 1 Prompt:1girl, window seat|centers:;###';
  btn.dataset.link = link;
  btn.setAttribute('data-link', link);
  const span = innerDom.makeEl('span');
  span.classList.add('st-chatu8-image-span');
  pSlot.appendChild(btn);
  pSlot.appendChild(span);
  idocBody.appendChild(pProse);
  idocBody.appendChild(pSlot);

  sns.sweepKnownSnsFloors();
  assert.equal(atlas.Chatu8SnsStore.readMessageCards(ctx.chat[1]).length, 1);

  const container = innerDom.makeEl('div');
  container.classList.add('st-chatu8-image-container');
  const img = innerDom.makeEl('img');
  img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#iframe';
  container.appendChild(img);
  span.appendChild(container);

  const res = sns.sweepKnownSnsFloors();
  assert.equal(container.classList.contains('fg-sns-bound'), true);
  assert.equal(res.pendingFloors, 0);
});

test('v6146-4 · dual-core 全载体评论楼完整 <sns_replies> 模板、手札专场豁免与单格轮换零指令冲突契约', async t => {
  const { atlas } = fixture(t, { config: { enableSnsReplies: true, autoSelectBook: false } });
  const D = atlas.DirectorDualCore;

  const univ = D.buildUniversalAttachmentProtocol({ polaroidBackScope: 'polaroid', polaroidBackFlavor: 'random', snsAttachmentScope: 'selected' }, '开', '单格_轮换', 31);
  assert.match(univ, /<sns_replies>[\s\S]*@poster\|[\s\S]*@reply\|[\s\S]*<\/sns_replies>/);

  const vars = D.buildSingleProtocolVars(
    { sBase: true, sCarriers: ['polaroid', 'tweet'], mBase: true, mCarriers: [] },
    '开', '单格_轮换', '双格手札', 31, null,
    { polaroidBackScope: 'selected', polaroidBackFlavor: 'random', snsAttachmentScope: 'all' }
  );
  assert.doesNotMatch(vars['单格轮换前端附加协议'], /严禁输出 <sns_replies>/);

  const tweetOnlyUniv = D.buildUniversalAttachmentProtocol({ polaroidBackScope: 'polaroid', polaroidBackFlavor: 'random', snsAttachmentScope: 'tweet' }, '开', '单格_推文', 31);
  assert.doesNotMatch(tweetOnlyUniv, /<polaroid_back>/);

  // 红队加固验证：真实手札专场 mode 名为 '单格_手札' / '多格_手札'，必须豁免全载体挂件
  assert.equal(D.buildUniversalAttachmentProtocol({ polaroidBackScope: 'all', snsAttachmentScope: 'all' }, '开', '单格_手札', 31), D.UNIVERSAL_ATTACH_DEFAULT);
  assert.equal(D.buildUniversalAttachmentProtocol({ polaroidBackScope: 'all', snsAttachmentScope: 'all' }, '开', '多格_手札', 31), D.UNIVERSAL_ATTACH_DEFAULT);
});
