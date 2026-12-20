import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setupTestDom } from './helpers/atlas-dom.mjs';

const require = createRequire(import.meta.url);

function loadAtlasFresh() {
  const modPath = require.resolve('../src/fanwork-atlas.js');
  delete require.cache[modPath];
  return require(modPath);
}

function createHarness({ chat = [], yushe = {}, promptReplace = null, fetchCapture = [] } = {}) {
  const env = setupTestDom();
  const listeners = new Map();
  const eventSource = {
    on(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    off(ev, fn) { listeners.get(ev)?.delete(fn); },
    emit(ev, ...args) {
      for (const fn of listeners.get(ev) || []) fn(...args);
    },
  };
  const chatu8Conf = {
    worldBookConfig: { worldBookSelections: {}, worldEntrySelections: {} },
    yushe,
  };
  if (promptReplace) {
    chatu8Conf.prompt_replace_id = 'default';
    chatu8Conf.prompt_replace = { default: { text: promptReplace } };
  }
  const ctx = {
    chat,
    eventSource,
    event_types: { APP_READY: 'ready', MESSAGE_RECEIVED: 'receive', CHAT_CHANGED: 'chat' },
    extensionSettings: { 'st-chatu8': chatu8Conf },
    saveSettingsDebounced() {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    fetchCapture.push({ input, init, body: init?.body });
    return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(0), text: async () => '{}' };
  };
  const atlas = loadAtlasFresh();
  const cleanup = () => {
    try { atlas.cleanupUI(); } catch {}
    globalThis.fetch = origFetch;
    delete globalThis.SillyTavern;
  };
  return { env, ctx, eventSource, atlas, fetchCapture, cleanup };
}

test('纯函数规则：.Text: 补空格、teXt: 保大小写、最后独立标记优先、非标记绝不误认、无 Text 折叠空格', () => {
  const { atlas, cleanup } = createHarness();
  try {
    // 1. 不含 Text: 时折叠换行成单空格，不粘连
    assert.equal(
      atlas.normalizeNovelAIPrompt('1girl, solo.\nblue eyes\n\nlong hair   looking at viewer'),
      '1girl, solo. blue eyes long hair looking at viewer',
    );
    // 2. 紧贴句号 .Text: 修复为 . Text: ，多段单/多换行统一为 \n\n
    assert.equal(
      atlas.normalizeNovelAIPrompt('hot-pink main headline.\nText: 高能临界实录\n兔尾骑士沦陷瞬间\n\n\n第三段'),
      'hot-pink main headline. Text: 高能临界实录\n\n兔尾骑士沦陷瞬间\n\n第三段',
    );
    assert.equal(
      atlas.normalizeNovelAIPrompt('hot-pink main headline.Text: 高能临界实录\n\n兔尾骑士沦陷瞬间'),
      'hot-pink main headline. Text: 高能临界实录\n\n兔尾骑士沦陷瞬间',
    );
    // 3. 保留 teXt: 大小写；编辑框字面量 \\n 还原为标准 \n\n
    assert.equal(
      atlas.normalizeNovelAIPrompt('comic page.teXt: 气泡一\\n\\n气泡二'),
      'comic page. teXt: 气泡一\n\n气泡二',
    );
    // 4. 多个独立 Text: 取最后一个为硬分界线
    assert.equal(
      atlas.normalizeNovelAIPrompt('scene with Text: draft\nmore scene.\nText: 真正标题\n副标题'),
      'scene with Text: draft more scene. Text: 真正标题\n\n副标题',
    );
    // 5. 小写 text: / no text / context: / subtext: / my_Text: 绝不误判
    for (const s of ['no text, best quality', 'context: dark room', 'subtext: dramatic', 'text: lowercase', 'my_Text: custom']) {
      assert.equal(atlas.splitNovelAITextBlock(s).hasText, false, `不应误判: ${s}`);
    }
  } finally {
    cleanup();
  }
});

test('实测复现端到端：XML 原文 + 智绘姬 normalizePromptTag 压扁 -> 精准恢复 . Text: 与 \\n\\n（兼容插入原文与 extra.images）', async () => {
  const xmlMes = `一段正文描写。
<images>
<image>
<regex>一段正文描写。</regex>
<size>832x1216</size>
<prompts>
<scene_composition>magazine cover featuring an icy-cyan kicker line paired with an oversized hot-pink main headline.
Text: 高能临界实录

兔尾骑士沦陷瞬间</scene_composition>
</prompts>
</image>
</images>`;
  const fetchCapture = [];
  const { atlas, eventSource, cleanup } = createHarness({
    chat: [{ mes: xmlMes }],
    fetchCapture,
  });
  try {
    await atlas.init();
    // 智绘姬 normalizePromptTag 删掉换行后的 prompt
    eventSource.emit('generate-image-request', {
      id: 'req-1',
      prompt: 'Scene Composition:magazine cover featuring an icy-cyan kicker line paired with an oversized hot-pink main headline.Text: 高能临界实录兔尾骑士沦陷瞬间, 832x1216;',
    });
    const brokenCaption = 'magazine cover featuring an icy-cyan kicker line paired with an oversized hot-pink main headline.Text: 高能临界实录兔尾骑士沦陷瞬间';
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: brokenCaption,
        model: 'nai-diffusion-5-full',
        action: 'generate',
        parameters: {
          negative_prompt: 'lowres, text, bad anatomy',
          v4_prompt: { caption: { base_caption: brokenCaption, char_captions: [] }, use_coords: false, use_order: true },
          v4_negative_prompt: { caption: { base_caption: 'lowres, text, bad anatomy', char_captions: [] }, legacy_uc: false },
          characterPrompts: [],
        },
      }),
    });
    assert.equal(fetchCapture.length, 1);
    const sent = JSON.parse(fetchCapture[0].body);
    const expected = 'magazine cover featuring an icy-cyan kicker line paired with an oversized hot-pink main headline. Text: 高能临界实录\n\n兔尾骑士沦陷瞬间';
    assert.equal(sent.input, expected);
    assert.equal(sent.parameters.v4_prompt.caption.base_caption, expected);
    // 负面提示词 100% 不动
    assert.equal(sent.parameters.negative_prompt, 'lowres, text, bad anatomy');
    assert.equal(sent.parameters.v4_negative_prompt.caption.base_caption, 'lowres, text, bad anatomy');
  } finally {
    cleanup();
  }
});

test('分角色多 Text: 独立修复 + extra.images 路径 + 酒馆代理端 | 拼接 + 中文标点括号保真', async () => {
  const extraTag = `image###Scene Composition: 2koma comic, dramatic lighting.
Text: 封面主标（限定）

副标题：第一话, 832x1216;
Character 1 Prompt: 1girl, shocked expression.
Text: 什、什么？！

别过来啊！|centers:b3;
Character 1 UC: bad hands, text;###`;
  const fetchCapture = [];
  const { atlas, eventSource, cleanup } = createHarness({
    chat: [{ mes: '正文不含标签', extra: { images: { 0: [{ tag: extraTag }] } } }],
    fetchCapture,
  });
  try {
    await atlas.init();
    eventSource.emit('generate-image-request', {
      id: 'req-2',
      prompt: 'Scene Composition: 2koma comic, dramatic lighting.Text: 封面主标副标题:第一话, 832x1216;Character 1 Prompt: 1girl, shocked expression.Text: 什、什么?!别过来啊!|centers:b3;',
    });
    const brokenBase = '2koma comic, dramatic lighting.Text: 封面主标副标题:第一话';
    const brokenChar = '1girl, shocked expression.Text: 什、什么?!别过来啊!';
    // 1) 浏览器直连分角色
    await globalThis.fetch('https://proxy.example.com/ai/generate-image', {
      method: 'POST',
      body: JSON.stringify({
        input: brokenBase,
        model: 'nai-diffusion-4-5-full',
        parameters: {
          v4_prompt: {
            caption: {
              base_caption: brokenBase,
              char_captions: [{ char_caption: brokenChar, centers: [{ x: 0.3, y: 0.5 }] }],
            },
          },
          characterPrompts: [{ prompt: brokenChar, uc: 'bad hands, Text: keep_uc_untouched' }],
        },
      }),
    });
    const direct = JSON.parse(fetchCapture[0].body);
    assert.equal(direct.input, '2koma comic, dramatic lighting. Text: 封面主标（限定）\n\n副标题：第一话');
    assert.equal(direct.parameters.v4_prompt.caption.base_caption, '2koma comic, dramatic lighting. Text: 封面主标（限定）\n\n副标题：第一话');
    assert.equal(direct.parameters.v4_prompt.caption.char_captions[0].char_caption, '1girl, shocked expression. Text: 什、什么？！\n\n别过来啊！');
    assert.equal(direct.parameters.characterPrompts[0].prompt, '1girl, shocked expression. Text: 什、什么？！\n\n别过来啊！');
    assert.equal(direct.parameters.characterPrompts[0].uc, 'bad hands, Text: keep_uc_untouched');

    // 2) 酒馆代理端 | 拼接回退路径
    await globalThis.fetch('/api/novelai/generate-image', {
      method: 'POST',
      body: JSON.stringify({
        prompt: `${brokenBase} | ${brokenChar}`,
        model: 'nai-diffusion-5-full',
        negative_prompt: 'lowres, text',
      }),
    });
    const proxy = JSON.parse(fetchCapture[1].body);
    assert.equal(
      proxy.prompt,
      '2koma comic, dramatic lighting. Text: 封面主标（限定）\n\n副标题：第一话 | 1girl, shocked expression. Text: 什、什么？！\n\n别过来啊！',
    );
    assert.equal(proxy.negative_prompt, 'lowres, text');
  } finally {
    cleanup();
  }
});

test('后缀搬移（仅限已开启的后置固定词/质量词/替换后置）+ 严防短文本误搬与编辑框改字不被旧楼层覆盖', async () => {
  const fetchCapture = [];
  const { atlas, eventSource, cleanup } = createHarness({
    chat: [
      { mes: '<image><prompts><scene_composition>old scene.\nText: 啊</scene_composition></prompts></image>' },
      { mes: '<image><prompts><scene_composition>cover scene.\nText: 高能临界实录\n\n兔尾骑士沦陷瞬间</scene_composition></prompts></image>' },
    ],
    yushe: {
      '默认': { fixedPrompt: 'masterpiece', fixedPrompt_end: 'my_style_end（画风尾巴）', negativePrompt: '' },
    },
    promptReplace: 'cover=最后置|cinematic lighting',
    fetchCapture,
  });
  try {
    await atlas.init();

    // 1) 智绘姬开了 fixedPrompt_end + 替换后置 + AQT -> 安全搬回 Text: 之前，原样保留 no text
    eventSource.emit('generate-image-request', {
      id: 'req-suf',
      prompt: 'cover scene.Text: 高能临界实录兔尾骑士沦陷瞬间',
    });
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', {
      method: 'POST',
      body: JSON.stringify({
        input: 'cover scene.Text: 高能临界实录兔尾骑士沦陷瞬间, my_style_end, very aesthetic, masterpiece, no text, cinematic lighting',
        model: 'nai-diffusion-5-full',
        parameters: {
          v4_prompt: {
            caption: {
              base_caption: 'cover scene.Text: 高能临界实录兔尾骑士沦陷瞬间, my_style_end, very aesthetic, masterpiece, no text, cinematic lighting',
              char_captions: [],
            },
          },
        },
      }),
    });
    const s1 = JSON.parse(fetchCapture[0].body);
    assert.equal(
      s1.input,
      'cover scene. my_style_end, very aesthetic, masterpiece, no text, cinematic lighting Text: 高能临界实录\n\n兔尾骑士沦陷瞬间',
    );

    // 2) 防短文本误搬：历史里有 "Text: 啊"，当前新图是 "Text: 啊, 等等别走"（非已知后缀）-> 绝不把 "等等别走" 搬到 Text: 前面！
    eventSource.emit('generate-image-request', {
      id: 'req-short',
      prompt: 'new scene.Text: 啊, 等等别走',
    });
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', {
      method: 'POST',
      body: JSON.stringify({
        input: 'new scene.Text: 啊, 等等别走',
        model: 'nai-diffusion-5-full',
        parameters: { v4_prompt: { caption: { base_caption: 'new scene.Text: 啊, 等等别走', char_captions: [] } } },
      }),
    });
    const s2 = JSON.parse(fetchCapture[1].body);
    assert.equal(s2.input, 'new scene. Text: 啊, 等等别走');

    // 3) 编辑框手动改字重绘：requestData.change 含字面量 \\n\\n 和新加的第三行 -> 不被旧楼层覆盖、不误搬第三行
    eventSource.emit('generate-image-request', {
      id: 'req-edit',
      prompt: 'cover scene.Text: 高能临界实录兔尾骑士沦陷瞬间',
      change: 'cover scene.\\nText: 高能临界实录\\n\\n兔尾骑士沦陷瞬间\\n\\n特别加长版',
    });
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', {
      method: 'POST',
      body: JSON.stringify({
        input: 'cover scene.\\nText: 高能临界实录\\n\\n兔尾骑士沦陷瞬间\\n\\n特别加长版',
        model: 'nai-diffusion-5-full',
        parameters: {
          v4_prompt: {
            caption: { base_caption: 'cover scene.\\nText: 高能临界实录\\n\\n兔尾骑士沦陷瞬间\\n\\n特别加长版', char_captions: [] },
          },
        },
      }),
    });
    const s3 = JSON.parse(fetchCapture[2].body);
    assert.equal(s3.input, 'cover scene. Text: 高能临界实录\n\n兔尾骑士沦陷瞬间\n\n特别加长版');
  } finally {
    cleanup();
  }
});

test('全维度防误用：非 NAI 接口零干预、普通无 Text 提示词零改动、关闭开关与卸载即恢复原生 fetch', async () => {
  const fetchCapture = [];
  const { atlas, env, cleanup } = createHarness({ fetchCapture });
  try {
    await atlas.init();

    // 1) 非 NAI 接口（ComfyUI / 聊天 / 第三方 Flux 模型）全部字节级原样透传
    const nonNaiReqs = [
      ['http://127.0.0.1:8188/prompt', JSON.stringify({ prompt: { 1: { inputs: { text: 'a.Text: x\ny' } } } })],
      ['/api/chats/save', JSON.stringify({ input: 'a.Text: x\ny', model: 'nai-diffusion-5-full' })],
      ['https://other.example/ai/generate-image', JSON.stringify({ input: 'a.Text: x\ny', model: 'flux-1-dev' })],
    ];
    for (const [url, raw] of nonNaiReqs) {
      await globalThis.fetch(url, { method: 'POST', body: raw });
      assert.equal(fetchCapture.at(-1).body, raw, `不应修改非 NAI 请求: ${url}`);
    }

    // 2) NovelAI 普通无 Text: 提示词（含双空格、权重、no text）字节级原样不动
    const plainBody = JSON.stringify({
      input: '1girl,  1.2::blue eyes::, no text, masterpiece',
      model: 'nai-diffusion-5-full',
      parameters: {
        v4_prompt: { caption: { base_caption: '1girl,  1.2::blue eyes::, no text, masterpiece', char_captions: [] } },
      },
    });
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', { method: 'POST', body: plainBody });
    assert.equal(fetchCapture.at(-1).body, plainBody);

    // 3) 设置开关关闭 -> 即便含 .Text: 也不再拦截
    const chk = env.doc.getElementById('fg_fix_nai_text');
    assert.equal(chk.checked, true);
    chk.checked = false;
    chk.dispatchEvent({ type: 'change', target: chk });
    const rawTextBody = JSON.stringify({
      input: 'cover.Text: 第一行\n第二行',
      model: 'nai-diffusion-5-full',
      parameters: { v4_prompt: { caption: { base_caption: 'cover.Text: 第一行\n第二行', char_captions: [] } } },
    });
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', { method: 'POST', body: rawTextBody });
    assert.equal(fetchCapture.at(-1).body, rawTextBody);

    // 4) 卸载后恢复原生 fetch（无包装标志）
    assert.equal(globalThis.fetch.__fgNaiTextWrapped, true);
    atlas.cleanupUI();
    assert.equal(globalThis.fetch.__fgNaiTextWrapped, undefined);
  } finally {
    cleanup();
  }
});

test('同楼层多图不串台 + 局部重绘 infill + 畸形 JSON/空体零报错 + 原生扩展产物实测', async () => {
  const multiImgMes = `<images>
<image><regex>第一幕</regex><prompts><scene_composition>scene A.
Text: 标题甲

副标甲</scene_composition></prompts></image>
<image><regex>第二幕</regex><prompts><scene_composition>scene B.
Text: 标题乙

副标乙</scene_composition></prompts></image>
</images>`;
  const fetchCapture = [];
  const { atlas, eventSource, cleanup } = createHarness({
    chat: [{ mes: multiImgMes }],
    fetchCapture,
  });
  try {
    await atlas.init();
    // 先点第二幕，再点第一幕，互不串台
    eventSource.emit('generate-image-request', { id: 'm-2', prompt: 'scene B.Text: 标题乙副标乙' });
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', {
      method: 'POST',
      body: JSON.stringify({
        input: 'scene B.Text: 标题乙副标乙',
        model: 'nai-diffusion-5-full',
        parameters: { v4_prompt: { caption: { base_caption: 'scene B.Text: 标题乙副标乙', char_captions: [] } } },
      }),
    });
    assert.equal(JSON.parse(fetchCapture.at(-1).body).input, 'scene B. Text: 标题乙\n\n副标乙');

    eventSource.emit('generate-image-request', { id: 'm-1', prompt: 'scene A.Text: 标题甲副标甲' });
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', {
      method: 'POST',
      body: JSON.stringify({
        input: 'scene A.Text: 标题甲副标甲',
        model: 'nai-diffusion-5-full',
        parameters: { v4_prompt: { caption: { base_caption: 'scene A.Text: 标题甲副标甲', char_captions: [] } } },
      }),
    });
    assert.equal(JSON.parse(fetchCapture.at(-1).body).input, 'scene A. Text: 标题甲\n\n副标甲');

    // 局部重绘 infill（未走 generate-image-request 直接发 fetch）也能修复单换行与 .Text:
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', {
      method: 'POST',
      body: JSON.stringify({
        action: 'infill',
        input: 'inpaint sign.Text: 局部重绘行一\n局部重绘行二',
        model: 'nai-diffusion-5-full-inpainting',
        parameters: { v4_prompt: { caption: { base_caption: 'inpaint sign.Text: 局部重绘行一\n局部重绘行二', char_captions: [] } } },
      }),
    });
    const inf = JSON.parse(fetchCapture.at(-1).body);
    assert.equal(inf.input, 'inpaint sign. Text: 局部重绘行一\n\n局部重绘行二');
    assert.equal(inf.parameters.v4_prompt.caption.base_caption, 'inpaint sign. Text: 局部重绘行一\n\n局部重绘行二');

    // 畸形 JSON / 非字符串 body 零崩溃原样放行
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', { method: 'POST', body: '{bad json' });
    assert.equal(fetchCapture.at(-1).body, '{bad json');
    await globalThis.fetch('https://image.novelai.net/ai/generate-image', { method: 'POST', body: null });
    assert.equal(fetchCapture.at(-1).body, null);
  } finally {
    cleanup();
  }
});

test('原生扩展真实构建产物 (dist/st-extension.js) 端到端实测与卸载还原', async (t) => {
  const { doc, makeEl } = setupTestDom();
  for (const id of ['extensionsMenu', 'extensions_settings2']) {
    const n = makeEl();
    n.id = id;
    doc.body.appendChild(n);
  }
  const ready = [];
  const listeners = new Map();
  const captured = [];
  const ctx = {
    chat: [{
      mes: '<image><prompts><scene_composition>native test.\nText: 高能临界实录\n\n兔尾骑士沦陷瞬间</scene_composition></prompts></image>',
    }],
    event_types: { APP_READY: 'ready', MESSAGE_RECEIVED: 'receive', CHAT_CHANGED: 'chat' },
    eventSource: {
      on(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, new Set()); listeners.get(ev).add(fn); },
      off(ev, fn) { listeners.get(ev)?.delete(fn); },
      emit(ev, ...args) { for (const fn of listeners.get(ev) || []) fn(...args); },
    },
    extensionSettings: {},
    SlashCommandParser: { commands: {}, addCommandObject(c) { this.commands[c.name] = c; } },
    SlashCommand: { fromProps: (p) => p },
  };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    captured.push({ url: String(url), body: init?.body });
    return { ok: true, status: 200, text: async () => '{}', json: async () => ({}) };
  };
  Object.assign(globalThis, {
    SillyTavern: { getContext: () => ctx },
    $: (cb) => ready.push(cb),
    toastr: { warning() {}, info() {}, success() {}, error() {} },
  });
  t.after(() => {
    globalThis.__ST_FANWORK_GREENLIGHT_CTRL__?.destroy();
    for (const k of ['__ST_FANWORK_GREENLIGHT_CTRL__', '__FANWORK_ATLAS_LOCK__', 'SillyTavern', '$', 'toastr']) delete globalThis[k];
    globalThis.fetch = origFetch;
  });

  await import(new URL('../dist/st-extension.js?nai-text-e2e', import.meta.url));
  await ready.shift()();
  ctx.eventSource.emit('generate-image-request', { id: 'nat-1', prompt: 'native test.Text: 高能临界实录兔尾骑士沦陷瞬间' });
  await globalThis.fetch('https://image.novelai.net/ai/generate-image', {
    method: 'POST',
    body: JSON.stringify({
      input: 'native test.Text: 高能临界实录兔尾骑士沦陷瞬间',
      model: 'nai-diffusion-5-full',
      parameters: { v4_prompt: { caption: { base_caption: 'native test.Text: 高能临界实录兔尾骑士沦陷瞬间', char_captions: [] } } },
    }),
  });
  const naiReq = captured.find((r) => r.url.includes('/ai/generate-image'));
  assert.ok(naiReq);
  assert.equal(JSON.parse(naiReq.body).input, 'native test. Text: 高能临界实录\n\n兔尾骑士沦陷瞬间');
  assert.equal(globalThis.fetch.__fgNaiTextWrapped, true);
  globalThis.__ST_FANWORK_GREENLIGHT_CTRL__.destroy();
  assert.equal(globalThis.fetch.__fgNaiTextWrapped, undefined);
});


