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

function loadAtlasFresh() {
  const full = path.join(ROOT, 'src', 'fanwork-atlas.js');
  delete require.cache[full];
  return require(full);
}

test('v650_sns_protocol_parse_and_projection: 解析多角色/UC/centers/尺寸投影、竖线正文、拒绝占位符与思考块', () => {
  setupTestDom();
  const atlas = loadAtlasFresh();
  const P = atlas.Chatu8SnsProtocol;

  const rawReply = `
<director_thinking>
示例占位符不应被捕获：
<image><prompts><scene_composition>fake</scene_composition></prompts>
<sns_replies>
@poster|发帖角色显示名|@趣味账号ID|V|3分钟前|1.4万 查看
</sns_replies></image>
</director_thinking>
<images>
  <image>
    <regex>她笑着举起奶茶</regex>
    <title_styled>夜市打卡</title_styled>
    <size>竖图, 832x1216</size>
    <prompts>
      <scene_composition>night market, neon lights, social media post</scene_composition>
      <character_1>
        <prompt>1girl, smiling, holding bubble tea</prompt>
        <centers>{0.5, 0.5}</centers>
        <uc>lowres, bad anatomy</uc>
      </character_1>
    </prompts>
    <sns_replies>
      <!-- 注释行忽略 -->
      @poster|星野梦|hoshino_yume|V|3分钟前|1.4万 查看 · 🔁 19 · ♡ 86
      @reply|损友甲|@friend_a|无|2分钟前|@hoshino_yume|包装纸还在嘴角呢 | 笑死我了|♡ 312
      @reply|星野梦|@hoshino_yume|V|1分钟前|@friend_a|<img src=x onerror=alert(1)>快删掉！！|♡ 74
    </sns_replies>
  </image>
  <image>
    <regex>普通原画段落</regex>
    <title_styled>普通插图</title_styled>
    <size>1216x832</size>
    <prompts>
      <scene_composition>sunset beach, ocean waves</scene_composition>
    </prompts>
  </image>
</images>`;

  const blocks = P.extractChatu8ImageBlocks(rawReply);
  assert.equal(blocks.length, 2);

  // 第一张：推文图
  const b0 = blocks[0];
  assert.equal(b0.sourceIndex, 0);
  assert.equal(b0.size, '832x1216');
  assert.equal(b0.orient, 'portrait');
  assert.equal(b0.ambiguous, false);
  assert.ok(b0.sns && b0.sns.poster);
  assert.equal(b0.sns.poster.name, '星野梦');
  assert.equal(b0.sns.poster.handle, '@hoshino_yume');
  assert.equal(b0.sns.poster.verified, true);
  assert.equal(b0.sns.replies.length, 2);
  assert.equal(b0.sns.replies[0].text, '包装纸还在嘴角呢 | 笑死我了');
  assert.equal(b0.sns.replies[0].likesNum, 312);
  assert.equal(b0.sns.replies[1].text, '<img src=x onerror=alert(1)>快删掉！！');

  // 与智绘姬 button.dataset.link 投影完全一致
  const chatu8Link = 'image###Scene Composition:night market, neon lights, social media post,832x1216;Character 1 Prompt:1girl, smiling, holding bubble tea|centers:{0.5, 0.5};Character 1 UC:lowres, bad anatomy;###';
  const linkDigest = P.digestChatu8ButtonLink(chatu8Link);
  assert.equal(linkDigest.tagDigest, b0.tagDigest);
  assert.equal(linkDigest.normDigest, b0.normDigest);
  assert.equal(linkDigest.looseDigest, b0.looseDigest);

  // 第二张：普通图（无 sns_replies）
  const b1 = blocks[1];
  assert.equal(b1.orient, 'landscape');
  assert.equal(b1.sns, null);
});

test('v650_sns_protocol_ambiguity_and_guard: 相同prompts不同评论标记歧义拒绝误绑、prompts内误写不捕获', () => {
  setupTestDom();
  const atlas = loadAtlasFresh();
  const P = atlas.Chatu8SnsProtocol;

  const ambiguousXml = `<images>
    <image>
      <size>832x1216</size>
      <prompts><scene_composition>same_scene</scene_composition></prompts>
      <sns_replies>@poster|甲|@a|无|刚刚|♡ 1</sns_replies>
    </image>
    <image>
      <size>832x1216</size>
      <prompts><scene_composition>same_scene</scene_composition></prompts>
      <sns_replies>@poster|乙|@b|无|刚刚|♡ 2</sns_replies>
    </image>
  </images>`;
  const blocks = P.extractChatu8ImageBlocks(ambiguousXml);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].ambiguous, true);
  assert.equal(blocks[1].ambiguous, true);

  // <sns_replies> 误出现在 </prompts> 之前必须拒绝
  const wrongPos = `<images><image><prompts><sns_replies>@poster|错位|@w|无|刚刚|♡ 1</sns_replies><scene_composition>s</scene_composition></prompts></image></images>`;
  const wb = P.extractChatu8ImageBlocks(wrongPos);
  assert.equal(wb.length, 1);
  assert.equal(wb[0].sns, null);

  // 无 <sns_replies> 瞬间返回空数组
  assert.deepEqual(P.extractChatu8ImageBlocks('<images><image><prompts>1girl</prompts></image></images>'), []);

  // v6.5.1 回归：无 <centers> + 尾逗号 + 《》/全角标点，与 chatu8.js 实产 link 100% 对齐
  const realStyleXml = `<images><image>
    <size>竖图，832x1216</size>
    <prompts>
      <scene_composition>cafe, social media post, Text: 《今日限定》太甜啦！,</scene_composition>
      <character_1><prompt>1girl, smiling（开心）</prompt></character_1>
    </prompts>
    <sns_replies>@poster|女主|@heroine|V|刚刚|♡ 99</sns_replies>
  </image></images>`;
  const [rb] = P.extractChatu8ImageBlocks(realStyleXml);
  const realChatu8Link = 'image###Scene Composition:cafe, social media post, Text: <今日限定>太甜啦！,832x1216;Character 1 Prompt:1girl, smiling（开心）|centers:;###';
  const ld = P.digestChatu8ButtonLink(realChatu8Link);
  assert.equal(ld.tagDigest, rb.tagDigest, '无 centers + 尾逗号 + 《》 必须与 chatu8.js 实产完全一致');
  assert.equal(ld.looseDigest, rb.looseDigest);
  // 即使未来版本省去 |centers:; 或词替换改了角色词，looseDigest / sceneDigest 仍能兜底命中
  const altLink = 'image###Scene Composition:cafe, social media post, Text: 《今日限定》太甜啦!, 832x1216;Character 1 Prompt:1girl, replaced_tag;###';
  const ald = P.digestChatu8ButtonLink(altLink);
  assert.equal(ald.sceneDigest, rb.sceneDigest);
});
