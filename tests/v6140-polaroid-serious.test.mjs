import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from './helpers/v690-director.mjs';

test('v6140-2 · 拍立得 5 档体系（随剧情自动切 / 正剧锋芒）与纯净无字强制有字回退正剧钢笔', t => {
  const { D, B, preset } = env(t, 28);
  assert.deepEqual(
    D.POLAROID_TIERS.map(x => x.key),
    ['随剧情自动切', '正剧锋芒', '轻小表情', '浓Emo贴纸', '纯净无字']
  );

  // 1. 正剧锋芒：无贴纸 + 深炭钢笔字 + UC 压贴纸猫耳颜文字
  const serious = D.buildPolaroidFlavorVars('正剧锋芒');
  assert.match(serious['拍立得正向风味Tag'], /without any stickers or cute doodles/);
  assert.match(serious['拍立得轮换文字指令'], /Sharp dark charcoal fountain-pen handwritten script/);
  assert.match(serious['拍立得负面追加Tag'], /doodles, stickers, emoji, kaomoji, drawn heart, drawn cat ears/);

  // 2. 随剧情自动切：战斗/潜行/流血自动切正剧锋芒，日常走轻小表情
  const autoTier = D.buildPolaroidFlavorVars('随剧情自动切');
  assert.match(autoTier['拍立得导演风味说明'], /战斗交锋|流血负伤|潜行追捕/);
  assert.match(autoTier['拍立得轮换文字指令'], /Sharp dark charcoal fountain-pen handwritten script/);

  // 3. 纯净无字 + forceText=true：必须回退至无贴纸的「正剧锋芒」深色钢笔字，绝不再回退带小兔涂鸦的轻小表情
  const plainForced = D.buildPolaroidFlavorVars('纯净无字', true);
  assert.equal(plainForced['拍立得轮换文字指令'], serious['拍立得轮换文字指令']);
  assert.doesNotMatch(plainForced['拍立得轮换文字指令'], /cute corner doodle/i);

  // 4. 在真实双核预设上切换 5 档全部合法且 repairs === 0
  for (const tier of ['随剧情自动切', '正剧锋芒', '纯净无字', '浓Emo贴纸', '轻小表情']) {
    const r = B.commit(B.capture(), { kind: 'polaroid', value: tier });
    assert.equal(r.ok, true, `切换拍立得档位 ${tier} 应成功`);
    assert.equal(r.view.polaroidStyle, tier);
    assert.equal(r.view.repairs, 0);
  }
  const center = preset.entries.find(e => e.id === 'center');
  const rForce = B.applyCombo(B.capture(), { polaroidStyle: '纯净无字', mode: '单格_拍立得', carrierTextMap: { polaroid: 'on' } }, '纯白钢笔');
  assert.equal(rForce.ok, true);
  assert.ok(center.content.includes('Sharp dark charcoal fountain-pen handwritten script'));
});
