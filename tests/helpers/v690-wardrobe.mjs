import { createRequire } from 'node:module';
import { setupTestDom } from './atlas-dom.mjs';
const require = createRequire(import.meta.url);
export const DB = 'ST_Fanwork_Wardrobe_DB';
export const CONFIG = 'st_fanwork_greenlight_cfg_v1';
function fresh() {
  delete globalThis.__FANWORK_ATLAS_LOCK__;
  delete require.cache[require.resolve('../../src/fanwork-atlas.js')];
  return require('../../src/fanwork-atlas.js');
}

function fixture(t, options = {}) {
  const env = setupTestDom();
  if (options.idb) globalThis.indexedDB = options.idb;
  env.localMap.set(CONFIG, JSON.stringify({ showToast: false, ...options.config }));
  const writes = [];
  const ctx = {
    chatId: 'A', characterId: 1, characters: [null, { avatar: 'actor.png' }],
    chat: [{ mes: '开场白' }, { mes: '日常剧情。' }], extensionSettings: {},
    saveSettingsDebounced() {}, eventSource: { emit() {} },
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  globalThis.createOrReplaceWorldbook = async (name, entries) => { writes.push(entries); };
  globalThis.getWorldbook = async () => writes.at(-1);
  const atlas = fresh();
  const W = atlas.WardrobeCasting;
  const key = atlas.Chatu8SnsStore.getCurrentChatKey(ctx);
  t.after(() => {
    atlas.cleanupUI();
    if (options.idb) delete globalThis.indexedDB;
    delete globalThis.SillyTavern;
    delete globalThis.createOrReplaceWorldbook;
    delete globalThis.getWorldbook;
  });
  return { atlas, W, key, ctx, writes, env };
}

function body(i, gender = '女', hair = 'purple') {
  return '角色的tag是actor_' + i + '，作品名是work_' + Math.floor(i / 3) + '。\n' +
    '角色的外貌tag是' + hair + '_hair, blunt_bangs, blue_eyes, cat_ears, halo, horns, tail, wings, glasses, maid_headdress。\n' +
    '角色的身材tag是petite, mole_under_eye, fang, leotard, red_eyes_cardigan, black_hair_kimono。\n' +
    '原作的服装tag是kimono, cardigan, swimsuit, armor, helmet, striped_unknown_coat。\n角色性别：' + gender + '。';
}

function pack(n = 48, cold = false) {
  return {
    volumes: ['测试作品'], version: 'wardrobe-test', outfits: [],
    records: Array.from({ length: n }, (_, i) => {
      const name = i === 0 ? '小希' : '角色' + i;
      return [name, [name], [], cold ? '' : body(i), 0, 0, 'actor_' + i, 'work_' + Math.floor(i / 3), 'cid_' + i];
    }),
  };
}

const saveXml = text => '<wardrobe_save>\n' + text + '\n</wardrobe_save>';
const hit = (idx = 0, name = '小希') => ({ idx, name, cid: 'cid_' + idx, wtag: 'work_' + Math.floor(idx / 3), matchedKeys: [name] });


function memoryDb(cold = []) {
  const tables = new Map(), reads = [];
  const contents = new Proxy(cold, { get(target, key) {
    if (/^\d+$/.test(String(key))) reads.push(Number(key));
    return target[key];
  } });
  return {
    tables, reads,
    open(name) {
      const req = {};
      queueMicrotask(() => {
        const upgrading = !tables.has(name);
        if (upgrading) tables.set(name, new Map());
        const stores = tables.get(name);
        req.result = {
          objectStoreNames: { contains: key => stores.has(key) },
          createObjectStore(key) { stores.set(key, new Map()); },
          close() {},
          transaction() {
            const tx = { objectStore(key) {
              const map = stores.get(key);
              return {
                get(k) {
                  const r = {};
                  queueMicrotask(() => {
                    r.result = key === 'content_chunks' && k === 'chunk_0' ? contents : structuredClone(map.get(k));
                    r.onsuccess?.({ target: r });
                  });
                  return r;
                },
                put(v, k) { map.set(k ?? v.chatKey, structuredClone(v)); },
                delete(k) { map.delete(k); },
              };
            } };
            queueMicrotask(() => queueMicrotask(() => tx.oncomplete?.()));
            return tx;
          },
        };
        if (upgrading) req.onupgradeneeded?.({ target: req });
        req.onsuccess?.({ target: req });
      });
      return req;
    },
  };
}


export { fixture, fresh, body, pack, memoryDb, saveXml, hit };
