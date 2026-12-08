  // ==================== 系列作归类、外挂分类法、形态折叠与外貌特征提取 (core/taxonomy.js) ====================
  const FRANCHISE_RULES = [
    { id: 'ultraman', label: '奥特曼系列', re: /^(?:shin_)?ultraman(?:$|_)/i },
    { id: 'kamen_rider', label: '假面骑士系列', re: /^(?:shin_)?kamen_rider(?:$|_)/i },
    { id: 'super_sentai', label: '超级战队系列', re: /(?:^super_sentai$|_sentai_)/i },
    { id: 'precure', label: '光之美少女系列', re: /(?:precure|pretty_cure)/i },
    { id: 'yugioh', label: '游戏王系列', re: /^yu[-_]gi[-_]oh/i },
    { id: 'gundam', label: '机动战士高达系列', re: /(?:^gundam|mobile_suit_gundam|_gundam$|char's_counterattack|g_no_reconguista)/i },
    { id: 'fate', label: 'Fate / 型月系列', re: /^(?:fate\/|tsukihime|kara_no_kyoukai|mahoutsukai_no_yoru)/i },
    { id: 'idolmaster', label: '偶像大师系列', re: /(?:idolmaster|idolm@ster)/i },
    { id: 'lovelive', label: 'Love Live! 系列', re: /^love_live/i },
    { id: 'final_fantasy', label: '最终幻想系列', re: /^final_fantasy/i },
    { id: 'fire_emblem', label: '火焰纹章系列', re: /^fire_emblem/i },
    { id: 'digimon', label: '数码宝贝系列', re: /^digimon/i },
    { id: 'pokemon', label: '宝可梦系列', re: /^pokemon/i },
    { id: 'resident_evil', label: '生化危机系列', re: /^resident_evil/i },
    { id: 'atelier', label: '炼金工房系列', re: /^atelier_/i },
    { id: 'persona_smt', label: '女神异闻录 / 真女神转生', re: /^(?:persona|shin_megami_tensei|megami_tensei)/i },
    { id: 'trails', label: '英雄传说 / 轨迹系列', re: /^(?:eiyuu_densetsu|trails_)/i },
    { id: 'bang_dream', label: 'BanG Dream! 系列', re: /^bang_dream/i },
    { id: 'pretty_series', label: '美妙系列（美妙天堂/频道/旋律）', re: /^(?:pripara|prichan|pretty_rhythm|kiratto_pri|waccha_primagi|himitsu_no_aipri|idol_land_pripara)/i },
    { id: 'aikatsu', label: '偶像活动系列', re: /^aikatsu/i },
  ];
  function getFranchiseInfo(wtag, metaFranchise = '') {
    if (metaFranchise && typeof metaFranchise === 'string') {
      const sep = metaFranchise.indexOf('::');
      if (sep > 0) return { id: metaFranchise.slice(0, sep), label: metaFranchise.slice(sep + 2) };
      const byId = FRANCHISE_RULES.find((r) => r.id === metaFranchise);
      if (byId) return byId;
      return { id: metaFranchise, label: metaFranchise };
    }
    for (let i = 0; i < FRANCHISE_RULES.length; i++) {
      if (FRANCHISE_RULES[i].re.test(wtag)) return FRANCHISE_RULES[i];
    }
    return null;
  }
  const RE_CN_WORKS = /^(?:genshin_impact|honkai|arknights|azur_lane|azur_promilia|girls'?_frontline|wuthering_waves|zenless_zone_zero|punishing:?_gray_raven|reverse:?_?1999|path_to_nowhere|identity_v|neverness_to_everness|snowbreak|strinova|ash_echoes|tower_of_fantasy|mo_dao_zu_shi|tian_guan_ci_fu|scissor_seven|link_click|black_myth|naraka|onmyoji|aether_gazer|neural_cloud|love_and_deepspace|tears_of_themis|mr_love|shining_nikki|infinity_nikki|love_nikki|food_fantasy|morimens|gfl2|honor_of_kings)/i;
  const RE_KR_WORKS = /^(?:blue_archive|goddess_of_victory:?_nikke|nikke|limbus_company|library_of_ruina|lobotomy_corporation|project_moon|brown_dust|epic_seven|guardian_tales|counter:?_?side|ragnarok_online|elsword|maplestory|dungeon_fighter_online|closers|trickcal|destiny_child|last_origin|soulworker|lost_ark|solo_leveling|tower_of_god|stellar_blade|eternal_return|djmax|cookie_run|magna_carta|lineage|black_desert)/i;
  const RE_WEST_WORKS = /^(?:league_of_legends|arcane|overwatch|valorant|dota_2|apex_legends|world_of_warcraft|warcraft|diablo|starcraft|hearthstone|warhammer|baldur'?s_gate|cyberpunk_2077|the_witcher|undertale|deltarune|hollow_knight|team_fortress|half-life|portal|left_4_dead|minecraft|fortnite|roblox|skullgirls|shantae|rwby|hazbin_hotel|helluva_boss|my_little_pony|gravity_falls|adventure_time|steven_universe|the_owl_house|amphibia|avatar:_the_last_airbender|teen_titans|dc_comics|marvel|star_wars|disney|pixar|dreamworks|mass_effect|dragon_age|the_elder_scrolls|skyrim|fallout|doom|halo|god_of_war|the_last_of_us|uncharted|grand_theft_auto|red_dead|assassin'?s_creed|rainbow_six|borderlands|bioshock|dishonored|hades|celeste|cuphead|five_nights_at_freddy|omori|ddlc|doki_doki_literature_club|friday_night_funkin)/i;
  // -------------------- v2.6.2 外挂式作品细化分类与形态聚合引擎（懒编译 + LRU 5部缓存） --------------------
  const DEFAULT_WORK_TAXONOMY = {
    'bang_dream!': {
      facets: [{
        id: 'band',
        name: '乐队',
        groups: {
          "Poppin'Party": ['toyama_kasumi', 'hanazono_tae', 'ushigome_rimi', 'yamabuki_saya', 'yamabuki_saaya', 'ichigaya_arisa'],
          'Afterglow': ['mitake_ran', 'aoba_moca', 'uehara_himari', 'udagawa_tomoe', 'hazawa_tsugumi'],
          'Pastel*Palettes': ['maruyama_aya', 'hikawa_hina', 'shirasagi_chisato', 'yamato_maya', 'wakamiya_eve'],
          'Roselia': ['minato_yukina', 'hikawa_sayo', 'imai_lisa', 'udagawa_ako', 'shirokane_rinko'],
          'Hello, Happy World!': ['tsurumaki_kokoro', 'seta_kaoru', 'kitazawa_hagumi', 'matsubara_kanon', 'okusawa_misaki', 'michelle'],
          'Morfonica': ['kurata_mashiro', 'kirigaya_toko', 'hiromachi_nanami', 'futaba_tsukushi', 'yashio_rui'],
          'RAISE A SUILEN': ['wakana_rei', 'asahi_rokka', 'sato_masuki', 'nyubara_reona', 'tamade_chiyu', 'layer', 'lock', 'masking', 'pareo', 'chu2'],
          'MyGO!!!!!': ['takamatsu_tomori', 'chihaya_anon', 'kaname_raana', 'nagasaki_soyo', 'shiina_taki'],
          'Ave Mujica': ['togawa_sakiko', 'wakaba_mutsumi', 'misumi_uika', 'yahata_umiri', 'yuutenji_nyamu', 'oblivionis', 'mortis', 'doloris', 'timoris', 'amoris'],
        }
      }],
      personas: [
        { name: '丰川祥子', match: ['togawa_sakiko', 'oblivionis'] },
        { name: '若叶睦', match: ['wakaba_mutsumi', 'mortis'] },
        { name: '三角初华', match: ['misumi_uika', 'doloris'] },
        { name: '八幡海铃', match: ['yahata_umiri', 'timoris'] },
        { name: '祐天寺若麦', match: ['yuutenji_nyamu', 'amoris'] },
        { name: '奥泽美咲', match: ['okusawa_misaki', 'michelle'] },
      ]
    },
    'one_piece': {
      facets: [{
        id: 'faction',
        name: '势力',
        groups: {
          '草帽一伙': ['monkey_d._luffy', 'roronoa_zoro', 'nami', 'usopp', 'sanji', 'tony_tony_chopper', 'nico_robin', 'franky', 'brook', 'jinbe', 'nefertari_vivi'],
          '海军': ['sakazuki', 'akainu', 'borsalino', 'kizaru', 'kuzan', 'aokiji', 'issho', 'fujitora', 'aramaki', 'monkey_d._garp', 'sengoku', 'smoker', 'tashigi', 'koby', 'helmeppo', 'hina', 'tsuru', 'hibari', 'doll'],
          '四皇与海贼团': ['shanks', 'uta', 'marshall_d._teach', 'edward_newgate', 'marco', 'portgas_d._ace', 'kaido', 'kaidou', 'yamato', 'king', 'queen', 'ulti', 'page_one', 'black_maria', 'charlotte_linlin', 'charlotte_katakuri', 'charlotte_pudding', 'charlotte_smoothie', 'buggy', 'benn_beckman'],
          '七武海': ['dracule_mihawk', 'boa_hancock', 'donquixote_doflamingo', 'crocodile', 'bartholomew_kuma', 'gecko_moria', 'perona', 'trafalgar_law', 'edward_weevil'],
          '革命军': ['monkey_d._dragon', 'sabo', 'koala', 'emporio_ivankov', 'belo_betty', 'jewelry_bonney', 'karasu', 'morley', 'lindbergh'],
          '超新星 / 和之国': ['eustass_kid', 'killer', 'scratchmen_apoo', 'basil_hawkins', 'capone_bege', 'x_drake', 'urouge', 'kozuki_oden', 'kouzuki_oden', 'kozuki_hiyori', 'kouzuki_hiyori', 'kozuki_momonosuke', 'kouzuki_momonosuke', 'kikunojo', 'carrot', 'wanda'],
          '世界政府 / CP': ['rob_lucci', 'kaku', 'kalifa', 'stussy', 'vegapunk', 'lilith', 'york', 'atlas', 'shaka', 'imu', 'nerona_imu', 'shirley'],
        }
      }]
    },
    'genshin_impact': {
      facets: [
        {
          id: 'nation',
          name: '国度',
          groups: {
            '蒙德': ['venti', 'jean', 'diluc', 'klee', 'kaeya', 'lisa', 'amber', 'barbara', 'fischl', 'mona', 'albedo', 'eula', 'sucrose', 'noelle', 'bennett', 'razor', 'diona', 'rosaria', 'mika'],
            '璃月': ['zhongli', 'ningguang', 'keqing', 'ganyu', 'xiao', 'hu_tao', 'shenhe', 'yelan', 'baizhu', 'xianyun', 'xiangling', 'xingqiu', 'chongyun', 'beidou', 'xinyan', 'yanfei', 'yun_jin', 'yaoyao', 'gaming', 'qiqi', 'lan_yan'],
            '稻妻': ['raiden_shogun', 'yae_miko', 'kamisato_ayaka', 'kamisato_ayato', 'kaedehara_kazuha', 'yoimiya', 'sangonomiya_kokomi', 'arataki_itto', 'kuki_shinobu', 'kujou_sara', 'gorou', 'thoma', 'sayu', 'shikanoin_heizou', 'kirara', 'chiori', 'yumemizuki_mizuki'],
            '须弥': ['nahida', 'alhaitham', 'cyno', 'nilou', 'tighnari', 'dehya', 'wanderer', 'scaramouche', 'collei', 'dori', 'candace', 'layla', 'faruzan', 'kaveh', 'sethos'],
            '枫丹': ['furina', 'neuvillette', 'navia', 'clorinde', 'arlecchino', 'wriothesley', 'lyney', 'lynette', 'freminet', 'charlotte', 'chevreuse', 'chiori', 'sigewinne', 'emilie', 'escoffier'],
            '纳塔': ['mavuika', 'mualani', 'kinich', 'kachina', 'xilonen', 'chasca', 'ororon', 'citlali', 'iansan', 'varesa', 'ifa'],
            '至冬 / 旅人': ['lumine', 'aether', 'paimon', 'tartaglia', 'arlecchino', 'columbina', 'sandrone', 'signora', 'dottore', 'capitano', 'pantalone', 'dainsleif', 'skirk'],
          }
        },
        {
          id: 'element',
          name: '神之眼',
          groups: {
            '火': ['diluc', 'klee', 'hu_tao', 'yoimiya', 'amber', 'xiangling', 'bennett', 'xinyan', 'yanfei', 'thoma', 'dehya', 'lyney', 'chevreuse', 'gaming', 'arlecchino', 'mavuika'],
            '水': ['furina', 'neuvillette', 'yelan', 'sangonomiya_kokomi', 'kamisato_ayato', 'nilou', 'mona', 'tartaglia', 'barbara', 'xingqiu', 'candace', 'sigewinne', 'mualani'],
            '雷': ['raiden_shogun', 'yae_miko', 'keqing', 'cyno', 'clorinde', 'fischl', 'beidou', 'razor', 'lisa', 'kujou_sara', 'kuki_shinobu', 'dori', 'sethos', 'ororon', 'varesa', 'iansan'],
            '草': ['nahida', 'alhaitham', 'tighnari', 'baizhu', 'emilie', 'kinich', 'collei', 'yaoyao', 'kaveh', 'kirara'],
            '冰': ['ganyu', 'kamisato_ayaka', 'eula', 'shenhe', 'wriothesley', 'citlali', 'qiqi', 'kaeya', 'chongyun', 'diona', 'rosaria', 'layla', 'mika', 'freminet', 'charlotte', 'escoffier', 'skirk'],
            '风': ['venti', 'kaedehara_kazuha', 'xiao', 'jean', 'wanderer', 'xianyun', 'chasca', 'sucrose', 'sayu', 'shikanoin_heizou', 'faruzan', 'lynette', 'lan_yan', 'yumemizuki_mizuki', 'ifa'],
            '岩': ['zhongli', 'albedo', 'arataki_itto', 'navia', 'chiori', 'xilonen', 'ningguang', 'noelle', 'gorou', 'yun_jin', 'kachina'],
          }
        }
      ]
    },
    'blue_archive': {
      facets: [{
        id: 'school',
        name: '学院',
        groups: {
          '阿拜多斯': ['shiroko', 'hoshino', 'serika', 'nonomi', 'ayane'],
          '歌赫娜': ['hina', 'ako', 'iori', 'chinatsu', 'aru', 'mutsuki', 'kayoko', 'haruka', 'haruna', 'junko', 'izumi', 'akari', 'fuuka', 'juri', 'sena', 'iroha', 'makoto', 'ibuki', 'kasumi', 'megu', 'kirara', 'erica', 'erika'],
          '圣三一': ['hifumi', 'azusa', 'hanako', 'koharu', 'nagisa', 'mika', 'seia', 'tsurugi', 'hasumi', 'mashiro', 'ichika', 'mari', 'sakurako', 'hinata', 'mine', 'hanae', 'serina', 'ui', 'shimiko', 'kazusa', 'natsu', 'yoshimi', 'airi', 'reisa', 'suzumi'],
          '千年科技': ['yuuka', 'noa', 'koyuki', 'rio', 'neru', 'asuna', 'karin', 'akane', 'toki', 'aris', 'momoi', 'midori', 'yuzu', 'hibiki', 'utaha', 'kotori', 'maki', 'chihiro', 'hare', 'kotama', 'sumire', 'eimi', 'himari'],
          '百鬼夜行': ['wakamo', 'izuna', 'michiru', 'tsukuyo', 'tsubaki', 'mimori', 'kaede', 'chise', 'shizuko', 'pina', 'umika', 'niya', 'kaho', 'yukari', 'renge', 'kikyou', 'nagusa'],
          '山海经': ['shun', 'kokona', 'kisaki', 'mina', 'rumi', 'reijo', 'saya'],
          '赤冬': ['cherino', 'marina', 'tomoe', 'nodoka', 'shigure', 'meru', 'momiji', 'minori'],
          '瓦尔基里 / SRT': ['kanna', 'kirino', 'fubuki', 'miyako', 'saki', 'moe', 'miyu'],
          '阿里乌斯': ['saori', 'atsuko', 'misaki', 'hiyori'],
          '联邦学生会 / 其他': ['arona', 'plana', 'rin', 'momoka', 'ayumu', 'kaya', 'aoi', 'sora'],
        }
      }],
      personas: [
        { name: '砂狼白子', match: ['shiroko'] },
        { name: '小鸟游星野', match: ['hoshino'] },
        { name: '空崎日奈', match: ['hina'] },
      ]
    },
    'fate/grand_order': {
      facets: [{
        id: 'class',
        name: '职阶',
        groups: {
          'Saber': ['re:(?:^|_)saber(?:_|$)|剑阶|artoria_pendragon_\\(fate\\)|nero_claudius|okita_souji_\\(fate\\)|mordred|miyamoto_musashi_\\(fate\\)|senji_muramasa|barghest|ibuki_douji'],
          'Archer': ['re:(?:^|_)archer(?:_|$)|弓阶|gilgamesh|emiya|ishtar_\\(fate\\)|atalante|chloe_von_einzbern|baobhan_sith|sei_shounagon|super_orion|oda_nobunaga'],
          'Lancer': ['re:(?:^|_)lancer(?:_|$)|枪阶|scathach_\\(fate\\)|cu_chulainn|ereshkigal|melusine|karna|brynhildr|tamamo_no_mae_\\(lancer\\)|caenis|percival'],
          'Rider': ['re:(?:^|_)rider(?:_|$)|骑阶|medusa|ushiwakamaru|astolfo|iskandar|ozymandias|medb|habetrot|leonardo_da_vinci'],
          'Caster': ['re:(?:^|_)caster(?:_|$)|术阶|artoria_caster|merlin|tamamo_no_mae_\\(fate\\)|zhuge_liang|skadi|nitocris_\\(fate\\)|anastasia|illyasviel|miss_crane'],
          'Assassin': ['re:(?:^|_)assassin(?:_|$)|杀阶|jack_the_ripper|koyanskaya|(?<![a-z])kama(?:_|$)|shuten_douji|hassan|charlotte_corday|huyan_zhuo'],
          'Berserker': ['re:(?:^|_)berserker(?:_|$)|狂阶|morgan_\\(fate\\)|morgan_le_fay|minamoto_no_raikou|ibaraki_douji|heracles|kiyohime|florence_nightingale|sen_no_rikyu|louhi'],
          'Ruler / Avenger': ["re:(?:^|_)ruler(?:_|$)|(?:^|_)avenger(?:_|$)|jeanne_d'arc|sherlock_holmes|himiko|edmond_dantes|space_ishtar|taira_no_kagekiyo|nitocris_alter|count_of_monte_cristo"],
          'Extra 特殊职阶': ['re:alter_ego|foreigner|pretender|moon_cancer|shielder|beast|mash_kyrielight|bb_\\(fate\\)|bb_dubai|abigail_williams|katsushika_hokusai|oberon|meltryllis|meltlilith|passionlip|sessyoin_kiara|archetype|draco|tiamat|kukulkan'],
        }
      }],
      personas: [
        { name: '阿尔托莉雅', match: ['artoria_pendragon', 'artoria_caster', 'mysterious_heroine_x', 'altria', 'saber_alter'] },
        { name: '贞德', match: ["jeanne_d'arc", 'metatron_jeanne'] },
        { name: '尼禄', match: ['nero_claudius', 'queen_draco', "sodom's_beast/draco"] },
        { name: '玉藻前', match: ['tamamo_no_mae'] },
        { name: '高扬斯卡娅', match: ['koyanskaya'] },
        { name: '伊什塔尔', match: ['ishtar', 'space_ishtar'] },
        { name: '艾蕾什基伽尔', match: ['ereshkigal'] },
        { name: '斯卡哈', match: ['scathach_(fate)', 'scathach_(swimsuit', 'scathach_(piercing'] },
        { name: '斯卡哈·斯卡蒂', match: ['scathach_skadi', 'scathach-skadi'] },
        { name: '冲田总司', match: ['okita_souji', 'okita_j_souji'] },
        { name: 'BB', match: ['bb_(fate)', 'bb_(swimsuit', 'bb_dubai'] },
        { name: '梅尔特莉莉丝', match: ['meltryllis', 'meltlilith'] },
      ]
    }
  };

  function getWorkTaxonomyDef(wtag) {
    if (!wtag) return null;
    if (packWorkTaxonomy && packWorkTaxonomy[wtag]) return packWorkTaxonomy[wtag];
    if (DEFAULT_WORK_TAXONOMY[wtag]) return DEFAULT_WORK_TAXONOMY[wtag];
    const lw = String(wtag).toLowerCase();
    if (lw.startsWith('bang_dream!')) return (packWorkTaxonomy && packWorkTaxonomy['bang_dream!']) || DEFAULT_WORK_TAXONOMY['bang_dream!'];
    if (lw.startsWith('one_piece')) return (packWorkTaxonomy && packWorkTaxonomy['one_piece']) || DEFAULT_WORK_TAXONOMY['one_piece'];
    if (lw.startsWith('fate/')) return (packWorkTaxonomy && packWorkTaxonomy['fate/grand_order']) || DEFAULT_WORK_TAXONOMY['fate/grand_order'];
    return null;
  }

  const _taxReCache = new Map();
  function matchTaxonomyPattern(pat, ctagLower, cnLower) {
    if (!pat) return false;
    if (pat.startsWith('re:')) {
      let re = _taxReCache.get(pat);
      if (re === undefined) {
        try {
          if (_taxReCache.size > 512) _taxReCache.clear();
          re = new RegExp(pat.slice(3), 'i');
        } catch { re = null; }
        _taxReCache.set(pat, re);
      }
      return re ? (re.test(ctagLower) || re.test(cnLower)) : false;
    }
    const p = pat.toLowerCase();
    if (ctagLower === p) return true;
    if (ctagLower.startsWith(p + '_(') || ctagLower.startsWith(p + '_')) return true;
    return false;
  }

  function getCompiledWorkTaxonomy(wtag, poolIndices) {
    if (!wtag || !Array.isArray(poolIndices) || poolIndices.length === 0) return null;
    const def = getWorkTaxonomyDef(wtag);
    if (!def) return null;
    const cacheKey = `${wtag}|${poolIndices.length}|${indexVersion}`;
    if (taxonomyCompileCache.has(cacheKey)) {
      const hit = taxonomyCompileCache.get(cacheKey);
      taxonomyCompileCache.delete(cacheKey);
      taxonomyCompileCache.set(cacheKey, hit);
      return hit;
    }
    const facetsOut = [];
    if (Array.isArray(def.facets)) {
      for (let fi = 0; fi < def.facets.length; fi++) {
        const f = def.facets[fi];
        if (!f || !f.groups || typeof f.groups !== 'object') continue;
        const groupsOut = [];
        for (const [gName, pats] of Object.entries(f.groups)) {
          if (!Array.isArray(pats) || pats.length === 0) continue;
          const set = new Set();
          for (let k = 0; k < poolIndices.length; k++) {
            const idx = poolIndices[k];
            const ct = String(recordIds[idx] || '').split('::')[0];
            const cn = String((records[idx] && records[idx][0]) || '').toLowerCase();
            for (let p = 0; p < pats.length; p++) {
              if (matchTaxonomyPattern(pats[p], ct, cn)) { set.add(idx); break; }
            }
          }
          if (set.size > 0) groupsOut.push({ name: gName, set, count: set.size });
        }
        if (groupsOut.length > 0) facetsOut.push({ id: f.id || `f${fi}`, name: f.name || '分组', groups: groupsOut });
      }
    }
    const personaIdxToKey = new Map();
    const personaKeyToLabel = new Map();
    if (Array.isArray(def.personas)) {
      for (let pi = 0; pi < def.personas.length; pi++) {
        const pDef = def.personas[pi];
        if (!pDef || !pDef.name || !Array.isArray(pDef.match)) continue;
        const pKey = `p:${wtag}:${pi}`;
        for (let k = 0; k < poolIndices.length; k++) {
          const idx = poolIndices[k];
          if (personaIdxToKey.has(idx)) continue;
          const ct = String(recordIds[idx] || '').split('::')[0];
          const cn = String((records[idx] && records[idx][0]) || '').toLowerCase();
          for (let m = 0; m < pDef.match.length; m++) {
            if (matchTaxonomyPattern(pDef.match[m], ct, cn)) {
              personaIdxToKey.set(idx, pKey);
              personaKeyToLabel.set(pKey, pDef.name);
              break;
            }
          }
        }
      }
    }
    const compiled = { facets: facetsOut, personaIdxToKey, personaKeyToLabel };
    if (taxonomyCompileCache.size >= 5) {
      const oldest = taxonomyCompileCache.keys().next().value;
      if (oldest !== undefined) taxonomyCompileCache.delete(oldest);
    }
    taxonomyCompileCache.set(cacheKey, compiled);
    return compiled;
  }

  function extractBaseCharNameForFold(name) {
    const clean = cleanDisplayCharName(name);
    const m = clean.match(/^([^（(\[〔【]+?)(?:\s*[（(\[〔【].*)$/);
    return (m && m[1] && m[1].trim().length >= 1) ? m[1].trim() : clean;
  }

  const RE_DC_MARVEL_WORKS = /^(?:dc_comics|marvel|batman|superman|spider-man|x-men|avengers|justice_league|teen_titans|wonder_woman|deadpool|harley_quinn)/i;
  const MANTLE_STEMS = new Set([
    'robin', 'batgirl', 'flash', 'green_lantern', 'spider-man', 'spider-woman',
    'supergirl', 'superboy', 'captain_america', 'wolverine', 'thor', 'hawkeye',
    'ant-man', 'ghost_rider', 'blue_beetle', 'power_girl', 'catwoman', 'venom'
  ]);
  function getCtagFromIdx(idx) {
    return String(recordIds[idx] || '').split('::')[0].trim().toLowerCase();
  }
  function getCtagBaseStem(ct) {
    if (!ct) return '';
    const p = ct.indexOf('_(');
    return p > 0 ? ct.slice(0, p) : ct;
  }
  function isBaseFormScore(idx, wt) {
    const ct = getCtagFromIdx(idx);
    const stem = getCtagBaseStem(ct);
    const nameStr = String((records[idx] && records[idx][0]) || '');
    const hasParenName = /[（(]/.test(nameStr) || /·META/i.test(nameStr);
    if (ct && ct === stem) return 0;
    if (ct && wt && ct === `${stem}_(${wt})`) return 1;
    if (ct && /^[^()]+_\([^()]+\)$/.test(ct) && !hasParenName) return 2;
    if (!hasParenName) return 3;
    return 4;
  }
  function foldCharIndices(idxs, wtag, compiledTax) {
    if (!Array.isArray(idxs) || idxs.length === 0) return [];
    const groups = [];
    const keyToGroup = new Map();
    const pIdxMap = compiledTax ? compiledTax.personaIdxToKey : null;
    const pLabelMap = compiledTax ? compiledTax.personaKeyToLabel : null;
    // Pre-scan ctag stems within same work to detect multi-form stems (>=2 entries)
    const stemCounts = new Map();
    for (let i = 0; i < idxs.length; i++) {
      const idx = idxs[i];
      const wt = wtag || recordWorkTag[idx] || '';
      const stem = getCtagBaseStem(getCtagFromIdx(idx));
      if (stem && stem.length >= 2 && !(RE_DC_MARVEL_WORKS.test(wt) && MANTLE_STEMS.has(stem))) {
        const sk = `${wt}|${stem}`;
        stemCounts.set(sk, (stemCounts.get(sk) || 0) + 1);
      }
    }
    for (let i = 0; i < idxs.length; i++) {
      const idx = idxs[i];
      const rec = records[idx];
      if (!rec) continue;
      const wt = wtag || recordWorkTag[idx] || '';
      const stem = getCtagBaseStem(getCtagFromIdx(idx));
      let gKey = '';
      let gLabel = '';
      if (pIdxMap && pIdxMap.has(idx)) {
        gKey = pIdxMap.get(idx);
        gLabel = pLabelMap.get(gKey) || cleanDisplayCharName(rec[0]);
      } else if (stem && RE_DC_MARVEL_WORKS.test(wt) && MANTLE_STEMS.has(stem)) {
        gKey = `m:${wt}:${getCtagFromIdx(idx) || idx}`;
        gLabel = cleanDisplayCharName(rec[0]);
      } else if (stem && (stemCounts.get(`${wt}|${stem}`) || 0) >= 2) {
        gKey = `s:${wt}:${stem}`;
        gLabel = extractBaseCharNameForFold(rec[0]) || cleanDisplayCharName(rec[0]);
      } else {
        const base = extractBaseCharNameForFold(rec[0]);
        gKey = `b:${wt}:${base.toLowerCase()}`;
        gLabel = base;
      }
      let grp = keyToGroup.get(gKey);
      if (!grp) {
        grp = { key: gKey, label: gLabel, indices: [], wtag: wt };
        keyToGroup.set(gKey, grp);
        groups.push(grp);
      }
      grp.indices.push(idx);
    }
    // Ensure true base character is always sorted to index 0 of each folded group
    for (let gi = 0; gi < groups.length; gi++) {
      const grp = groups[gi];
      if (grp.indices.length > 1) {
        grp.indices.sort((a, b) => {
          const sa = isBaseFormScore(a, grp.wtag);
          const sb = isBaseFormScore(b, grp.wtag);
          if (sa !== sb) return sa - sb;
          return a - b;
        });
        const baseName = cleanDisplayCharName((records[grp.indices[0]] && records[grp.indices[0]][0]) || '');
        if (baseName) grp.label = extractBaseCharNameForFold(baseName) || baseName;
      }
    }
    return groups;
  }

  function inferWorkRegion(wtag, sub, explicitRegion) {
    if (explicitRegion && typeof explicitRegion === 'string') return explicitRegion;
    if (sub === '欧美动画与影视' || RE_WEST_WORKS.test(wtag)) return 'west';
    if (RE_CN_WORKS.test(wtag)) return 'cn';
    if (RE_KR_WORKS.test(wtag)) return 'kr';
    if (sub === '原创 / 画师企划 / 其他') return 'other';
    return 'jp';
  }
  function getWorkEra(year) {
    const y = Number(year) || 0;
    if (y < 1900) return 'unknown';
    if (y >= 2020) return '2020s';
    if (y >= 2010) return '2010s';
    if (y >= 2000) return '2000s';
    if (y >= 1990) return '1990s';
    return 'pre1990';
  }
  const RE_TRAIT_GENDER = /角色性别[：:]\s*([^\s。，\n]+)/;
  // 仅允许颜色与 hair/eyes 之间隔 0-1 个短修饰词（如 silver-white hair / light blue eyes），避免跨词误标 red_ribbon_in_black_hair
  const HAIR_BITS = [
    [1 << 2, /(?:^|[^a-z])black(?:[\s_-](?:white|silver|grey|gray|blue|red|brown|purple|green|pink|orange|blonde|blond|gold|golden|tinted|colored|ish))?[\s_-]+hair\b/i],
    [1 << 3, /(?:^|[^a-z])(?:brown|chestnut|brunette|auburn)(?:[\s_-](?:black|blonde|blond|red|orange|grey|gray|white|gold|golden|ish))?[\s_-]+hair\b/i],
    [1 << 4, /(?:^|[^a-z])(?:blonde|blond|golden|yellow)(?:[\s_-](?:white|silver|pink|orange|brown|green|ish))?[\s_-]+hair\b/i],
    [1 << 5, /(?:^|[^a-z])(?:white|silver|grey|gray)(?:[\s_-](?:white|silver|grey|gray|blue|purple|pink|blonde|blond|black|ish))?[\s_-]+hair\b/i],
    [1 << 6, /(?:^|[^a-z])(?:blue|aqua|cyan|teal)(?:[\s_-](?:green|white|silver|grey|gray|purple|black|ish))?[\s_-]+hair\b/i],
    [1 << 7, /(?:^|[^a-z])(?:pink|magenta)(?:[\s_-](?:white|silver|blonde|blond|purple|red|orange|ish))?[\s_-]+hair\b/i],
    [1 << 8, /(?:^|[^a-z])(?:red|crimson|scarlet)(?:[\s_-](?:brown|orange|pink|black|purple|ish))?[\s_-]+hair\b/i],
    [1 << 9, /(?:^|[^a-z])(?:purple|violet|lavender)(?:[\s_-](?:blue|pink|white|silver|black|grey|gray|ish))?[\s_-]+hair\b/i],
    [1 << 10, /(?:^|[^a-z])(?:green|emerald)(?:[\s_-](?:blue|yellow|black|white|grey|gray|ish))?[\s_-]+hair\b/i],
    [1 << 11, /(?:^|[^a-z])(?:orange|ginger)(?:[\s_-](?:red|brown|yellow|blonde|blond|pink|ish))?[\s_-]+hair\b/i],
    [1 << 12, /(?:^|[^a-z])(?:multicolored|two-tone|gradient|split-color|rainbow)[\s_-]+hair\b/i],
  ];
  const EYE_BITS = [
    [1 << 14, /(?:^|[^a-z])(?:blue|aqua|cyan)(?:[\s_-](?:green|grey|gray|purple|ish))?[\s_-]+eyes\b/i],
    [1 << 15, /(?:^|[^a-z])brown(?:[\s_-](?:red|amber|gold|golden|ish))?[\s_-]+eyes\b/i],
    [1 << 16, /(?:^|[^a-z])(?:red|crimson)(?:[\s_-](?:orange|pink|purple|brown|ish))?[\s_-]+eyes\b/i],
    [1 << 17, /(?:^|[^a-z])(?:green|emerald)(?:[\s_-](?:blue|yellow|gold|golden|ish))?[\s_-]+eyes\b/i],
    [1 << 18, /(?:^|[^a-z])(?:purple|violet)(?:[\s_-](?:blue|pink|red|ish))?[\s_-]+eyes\b/i],
    [1 << 19, /(?:^|[^a-z])(?:yellow|amber|golden|gold)(?:[\s_-](?:orange|green|brown|ish))?[\s_-]+eyes\b/i],
    [1 << 20, /(?:^|[^a-z])black[\s_-]+eyes\b/i],
    [1 << 21, /(?:^|[^a-z])pink(?:[\s_-](?:red|purple|ish))?[\s_-]+eyes\b/i],
    [1 << 22, /(?:^|[^a-z])(?:grey|gray|white|silver)(?:[\s_-](?:blue|green|purple|ish))?[\s_-]+eyes\b/i],
    [1 << 23, /(?:^|[^a-z])orange(?:[\s_-](?:red|yellow|amber|ish))?[\s_-]+eyes\b/i],
    [1 << 24, /\bheterochromia\b/i],
  ];
  function extractCharTraits(content) {
    if (!content || typeof content !== 'string') return 0;
    let mask = 0;
    const mg = RE_TRAIT_GENDER.exec(content);
    if (mg) {
      const g = mg[1];
      const baseG = g.replace(/[（(][^）)]*[）)]/g, '');
      const hasF = baseG.includes('女');
      const hasM = baseG.includes('男');
      if (hasF && hasM) mask |= 3;
      else if (hasF) mask |= 1;
      else if (hasM) mask |= 2;
      else mask |= 3;
    }
    for (let i = 0; i < HAIR_BITS.length; i++) {
      if (HAIR_BITS[i][1].test(content)) mask |= HAIR_BITS[i][0];
    }
    for (let i = 0; i < EYE_BITS.length; i++) {
      if (EYE_BITS[i][1].test(content)) mask |= EYE_BITS[i][0];
    }
    return mask;
  }
  function getFilteredSortedWorks(q = '') {
    const cacheKey = `${selectedCat}|${selectedSub}|${selectedRegion}|${selectedEra}|${workSortMode}|${q}`;
    if (cacheKey === workFilterCacheKey) return workFilterCacheList;
    let list = workCatalog;
    if (selectedCat !== 'all') list = list.filter((w) => w.cat === selectedCat);
    if (selectedSub !== 'all') list = list.filter((w) => w.sub === selectedSub);
    if (selectedRegion !== 'all') list = list.filter((w) => w.region === selectedRegion);
    if (selectedEra !== 'all') {
      if (selectedEra.startsWith('y:')) {
        const targetYear = Number(selectedEra.slice(2)) || 0;
        list = list.filter((w) => w.year === targetYear);
      } else {
        list = list.filter((w) => w.era === selectedEra);
      }
    }
    if (q) list = list.filter((w) => w.searchStr.includes(q));
    const arr = [...list];
    if (workSortMode === 'year_desc') {
      arr.sort((a, b) => {
        if (a.year && b.year) return b.year - a.year || b.count - a.count;
        if (a.year) return -1;
        if (b.year) return 1;
        return b.count - a.count || a.wtag.localeCompare(b.wtag);
      });
    } else if (workSortMode === 'year_asc') {
      arr.sort((a, b) => {
        if (a.year && b.year) return a.year - b.year || b.count - a.count;
        if (a.year) return -1;
        if (b.year) return 1;
        return b.count - a.count || a.wtag.localeCompare(b.wtag);
      });
    } else {
      arr.sort((a, b) => b.count - a.count || a.wtag.localeCompare(b.wtag));
    }
    workFilterCacheKey = cacheKey;
    workFilterCacheList = arr;
    return arr;
  }

