// Unified English Knowledge Vocabulary Registry for ALL 100 Fish Species.
// Data-driven single entry point: expanding vocabulary only requires adding entries here.
// Format per species: [word, meaningZh, category] -> expanded into { id, word, meaningZh, category }.

import {
  DICTIONARY_BY_ID,
  FISH_TO_KNOWLEDGE_INDEX,
  KNOWLEDGE_TYPES,
} from "./creationDictionary.js";

const SINGLE_WORD_CREATION_TYPES = new Set([
  KNOWLEDGE_TYPES.NOUN,
  KNOWLEDGE_TYPES.ADJECTIVE,
  KNOWLEDGE_TYPES.RELATION,
]);

const RAW_SPECIES_VOCAB = {
  // === 1. 阳光浅滩湾 (lake) — 常见浅海鱼：基础生活词汇 & 新手 F 词组 ===
  hyrule_bass: [
    ["fish", "鱼", "animal"], ["food", "食物", "food"], ["fruit", "水果", "food"],
    ["leaf", "叶子", "plant"], ["wolf", "狼", "animal"], ["apple", "苹果", "food"],
    ["banana", "香蕉", "food"], ["table", "桌子", "home"],
  ],
  sunshine_perch: [
    ["fish", "鱼", "animal"], ["food", "食物", "food"], ["fruit", "水果", "food"],
    ["leaf", "叶子", "plant"], ["wolf", "狼", "animal"], ["water", "水", "life"],
    ["bread", "面包", "food"], ["chair", "椅子", "home"],
  ],
  sanke_carp: [
    ["fish", "鱼", "animal"], ["food", "食物", "food"], ["fruit", "水果", "food"],
    ["leaf", "叶子", "plant"], ["wolf", "狼", "animal"], ["baby", "婴儿", "people"],
    ["milk", "牛奶", "food"], ["house", "房子", "home"],
  ],
  hearty_bass: [
    ["heart", "心", "body"], ["hand", "手", "body"], ["head", "头", "body"],
    ["smile", "微笑", "life"], ["sleep", "睡觉", "life"], ["warm", "温暖的", "life"],
    ["happy", "开心的", "life"],
  ],
  staminoka_bass: [
    ["run", "跑步", "action"], ["jump", "跳跃", "action"], ["walk", "走路", "action"],
    ["drink", "喝水", "action"], ["rest", "休息", "action"], ["fresh", "新鲜的", "life"],
    ["strong", "强壮的", "life"],
  ],
  mighty_carp: [
    ["sword", "剑", "item"], ["brave", "勇敢的", "trait"], ["power", "力量", "trait"],
    ["stone", "石头", "nature"], ["river", "河流", "nature"], ["bridge", "桥梁", "place"],
    ["climb", "攀爬", "action"],
  ],
  armored_carp: [
    ["shell", "外壳", "nature"], ["rock", "岩石", "nature"], ["shield", "盾牌", "item"],
    ["metal", "金属", "material"], ["heavy", "沉重的", "trait"], ["guard", "守卫", "action"],
    ["solid", "坚固的", "trait"],
  ],
  stealthfin_trout: [
    ["quiet", "安静的", "trait"], ["shadow", "影子", "nature"], ["night", "夜晚", "time"],
    ["mist", "薄雾", "nature"], ["glide", "滑行", "action"], ["hidden", "隐藏的", "trait"],
    ["silent", "寂静的", "trait"],
  ],
  ancient_golden_koi: [
    ["gold", "黄金", "material"], ["golden", "金色的", "color"], ["crown", "王冠", "item"],
    ["king", "国王", "people"], ["kingdom", "王国", "place"], ["ancient", "古老的", "time"],
    ["legend", "传说", "culture"],
  ],

  // === 2. 翡翠珊瑚海 (river) — 动物、植物、颜色、食物与自然拼读 ===
  zora_trout: [
    ["cat", "猫", "animal"], ["bat", "蝙蝠", "animal"], ["hat", "帽子", "clothes"],
    ["mat", "垫子", "home"], ["blue", "蓝色", "color"], ["stream", "溪流", "nature"],
    ["silver", "银色", "color"],
  ],
  chillfin_trout: [
    ["snow", "雪", "weather"], ["ice", "冰", "weather"], ["cold", "寒冷的", "weather"],
    ["white", "白色", "color"], ["winter", "冬天", "season"], ["frost", "霜", "weather"],
    ["chill", "微寒", "weather"],
  ],
  sizzlefin_trout: [
    ["fire", "火", "nature"], ["flame", "火焰", "nature"], ["red", "红色", "color"],
    ["orange", "橙色", "color"], ["pepper", "辣椒", "food"], ["summer", "夏天", "season"],
    ["spicy", "辛辣的", "food"],
  ],
  voltfin_trout: [
    ["spark", "火花", "nature"], ["flash", "闪光", "nature"], ["yellow", "黄色", "color"],
    ["lemon", "柠檬", "food"], ["storm", "暴风雨", "weather"], ["bright", "明亮的", "trait"],
    ["energy", "能量", "science"],
  ],
  shock_eel: [
    ["snake", "蛇", "animal"], ["eel", "鳗鱼", "animal"], ["thunder", "雷声", "weather"],
    ["bolt", "闪电", "weather"], ["quick", "迅速的", "trait"], ["charge", "充电", "science"],
    ["danger", "危险", "life"],
  ],
  fleet_grayling: [
    ["purple", "紫色", "color"], ["violet", "紫罗兰", "plant"], ["petal", "花瓣", "plant"],
    ["breeze", "微风", "weather"], ["swift", "敏捷的", "trait"], ["dance", "跳舞", "action"],
    ["grace", "优雅", "trait"],
  ],
  luminous_catfish: [
    ["glow", "发光", "nature"], ["lamp", "台灯", "home"], ["star", "星星", "nature"],
    ["moon", "月亮", "nature"], ["cave", "洞穴", "place"], ["whisker", "胡须", "animal"],
    ["shine", "闪耀", "action"],
  ],
  hearty_salmon: [
    ["salmon", "三文鱼", "animal"], ["berry", "浆果", "food"], ["honey", "蜂蜜", "food"],
    ["forest", "森林", "nature"], ["spring", "春天", "season"], ["feast", "盛宴", "food"],
    ["royal", "皇家的", "trait"],
  ],
  zora_crown_sturgeon: [
    ["ring", "圆环", "word_family"], ["sing", "唱歌", "word_family"], ["wing", "翅膀", "word_family"],
    ["bring", "带来", "word_family"], ["spring", "泉水", "word_family"], ["string", "细绳", "word_family"],
    ["giant", "巨大的", "trait"],
  ],

  // === 3. 狂风怒涛洋 (pier) — 交通、职业、地理、日常行为与构词 ===
  sunlit_sardine: [
    ["boat", "小船", "transport"], ["ship", "轮船", "transport"], ["harbor", "港口", "place"],
    ["dock", "码头", "place"], ["sail", "航行", "action"], ["sailor", "水手", "job"],
    ["coast", "海岸", "geography"],
  ],
  lurelin_porgy: [
    ["beach", "沙滩", "geography"], ["palm", "棕榈树", "plant"], ["shell", "贝壳", "nature"],
    ["village", "村庄", "place"], ["market", "集市", "place"], ["basket", "篮子", "item"],
    ["trade", "交易", "action"],
  ],
  sand_flounder: [
    ["sand", "沙子", "geography"], ["shore", "岸边", "geography"], ["tide", "潮汐", "geography"],
    ["flat", "平坦的", "trait"], ["hide", "躲藏", "action"], ["crab", "螃蟹", "animal"],
    ["island", "岛屿", "geography"],
  ],
  mighty_porgy: [
    ["captain", "船长", "job"], ["pilot", "飞行员", "job"], ["driver", "司机", "job"],
    ["baker", "面包师", "job"], ["doctor", "医生", "job"], ["teacher", "老师", "job"],
    ["worker", "工人", "job"],
  ],
  armored_porgy: [
    ["train", "火车", "transport"], ["plane", "飞机", "transport"], ["truck", "卡车", "transport"],
    ["ferry", "渡轮", "transport"], ["anchor", "船锚", "transport"], ["helm", "船舵", "transport"],
    ["cargo", "货物", "transport"],
  ],
  coral_butterfly: [
    ["coral", "珊瑚", "nature"], ["reef", "暗礁", "geography"], ["garden", "花园", "place"],
    ["paint", "绘画", "action"], ["painter", "画家", "job"], ["ribbon", "丝带", "item"],
    ["rainbow", "彩虹", "nature"],
  ],
  puff_blowfish: [
    ["round", "圆形的", "shape"], ["bubble", "泡泡", "nature"], ["float", "漂浮", "action"],
    ["blow", "吹气", "action"], ["puff", "鼓起", "action"], ["balloon", "气球", "item"],
    ["bounce", "弹跳", "action"],
  ],
  thunder_manta: [
    ["play", "玩耍", "word_family"], ["player", "玩家", "word_family"], ["replay", "重玩", "word_family"],
    ["playful", "爱玩的", "word_family"], ["stormy", "暴风的", "weather"], ["soar", "翱翔", "action"],
    ["current", "洋流", "geography"],
  ],
  wind_waker_marlin: [
    ["wind", "风", "weather"], ["windy", "多风的", "weather"], ["compass", "指南针", "item"],
    ["voyage", "航行", "action"], ["horizon", "地平线", "geography"], ["tempest", "狂风暴雨", "weather"],
    ["navigate", "导航", "action"],
  ],

  // === 4. 月影无尽渊 (ocean) — 较复杂英语词汇与词根关联 ===
  starlight_mackerel: [
    ["planet", "行星", "space"], ["comet", "彗星", "space"], ["orbit", "轨道", "space"],
    ["galaxy", "星系", "space"], ["signal", "信号", "science"], ["mirror", "镜子", "item"],
    ["midnight", "午夜", "time"],
  ],
  hyrule_tuna: [
    ["ocean", "海洋", "geography"], ["deep", "深邃的", "trait"], ["speed", "速度", "science"],
    ["migrate", "迁徙", "action"], ["distance", "距离", "science"], ["endure", "坚持", "action"],
    ["captain", "领航者", "job"],
  ],
  crimson_snapper: [
    ["crimson", "深红色", "color"], ["volcano", "火山", "geography"], ["canyon", "峡谷", "geography"],
    ["mineral", "矿物", "science"], ["crystal", "水晶", "material"], ["treasure", "宝藏", "item"],
    ["explore", "探索", "action"],
  ],
  emerald_mahi: [
    ["emerald", "翡翠绿", "color"], ["tropical", "热带的", "geography"], ["lagoon", "泻湖", "geography"],
    ["horizon", "天际线", "geography"], ["freedom", "自由", "concept"], ["journey", "旅程", "life"],
    ["venture", "冒险", "action"],
  ],
  abyss_lantern: [
    ["lantern", "灯笼", "item"], ["beacon", "信标", "item"], ["abyss", "深渊", "geography"],
    ["mystery", "谜团", "concept"], ["discover", "发现", "action"], ["illuminate", "照亮", "action"],
    ["secret", "秘密", "concept"],
  ],
  ghost_eel: [
    ["phantom", "幻影", "concept"], ["whisper", "低语", "action"], ["vanish", "消失", "action"],
    ["eclipse", "日食月食", "space"], ["silence", "寂静", "concept"], ["twilight", "暮色", "time"],
    ["mirage", "海市蜃楼", "nature"],
  ],
  silver_swordfish: [
    ["light", "光", "word_family"], ["bright", "明亮的", "word_family"], ["flight", "飞行", "word_family"],
    ["knight", "骑士", "word_family"], ["might", "威力", "word_family"], ["sight", "视野", "word_family"],
    ["blade", "利刃", "item"],
  ],
  guardian_mechafish: [
    ["engine", "引擎", "tech"], ["circuit", "电路", "tech"], ["sensor", "传感器", "tech"],
    ["radar", "雷达", "tech"], ["turbine", "涡轮", "tech"], ["battery", "电池", "tech"],
    ["machine", "机器", "tech"],
  ],
  levias_dragonfish: [
    ["act", "行动", "word_family"], ["actor", "演员", "word_family"], ["action", "动作", "word_family"],
    ["active", "活跃的", "word_family"], ["aurora", "极光", "nature"], ["celestial", "天穹的", "space"],
    ["eternal", "永恒的", "concept"],
  ],

  // === 5. 阳光浅滩湾扩展鱼种 (lagoon_1..16) ===
  lagoon_1: [
    ["fish", "鱼", "animal"], ["food", "食物", "food"], ["fruit", "水果", "food"],
    ["leaf", "叶子", "plant"], ["wolf", "狼", "animal"], ["apple", "苹果", "food"],
    ["banana", "香蕉", "food"], ["baby", "婴儿", "people"],
  ],
  lagoon_2: [
    ["fish", "鱼", "animal"], ["food", "食物", "food"], ["fruit", "水果", "food"],
    ["leaf", "叶子", "plant"], ["frog", "青蛙", "animal"], ["book", "书", "school"],
    ["desk", "书桌", "school"], ["pencil", "铅笔", "school"],
  ],
  lagoon_3: [
    ["fish", "鱼", "animal"], ["food", "食物", "food"], ["flag", "旗帜", "item"],
    ["fork", "叉子", "home"], ["farm", "农场", "place"], ["cake", "蛋糕", "food"],
    ["egg", "鸡蛋", "food"], ["spoon", "勺子", "home"],
  ],
  lagoon_4: [
    ["fish", "鱼", "animal"], ["fruit", "水果", "food"], ["face", "脸", "body"],
    ["foot", "脚", "body"], ["fire", "火", "nature"], ["cup", "杯子", "home"],
    ["plate", "盘子", "home"], ["bowl", "碗", "home"],
  ],
  lagoon_5: [
    ["fish", "鱼", "animal"], ["leaf", "叶子", "plant"], ["wolf", "狼", "animal"],
    ["family", "家庭", "people"], ["friend", "朋友", "people"], ["bed", "床", "home"],
    ["door", "门", "home"], ["window", "窗户", "home"],
  ],
  lagoon_6: [
    ["mother", "妈妈", "people"], ["father", "爸爸", "people"], ["sister", "姐妹", "people"],
    ["brother", "兄弟", "people"], ["home", "家", "home"], ["clock", "时钟", "home"],
  ],
  lagoon_7: [
    ["morning", "早晨", "time"], ["noon", "中午", "time"], ["evening", "傍晚", "time"],
    ["today", "今天", "time"], ["week", "星期", "time"], ["month", "月份", "time"],
  ],
  lagoon_8: [
    ["rice", "米饭", "food"], ["soup", "汤", "food"], ["noodle", "面条", "food"],
    ["juice", "果汁", "food"], ["sugar", "糖", "food"], ["salt", "盐", "food"],
  ],
  lagoon_9: [
    ["shirt", "衬衫", "clothes"], ["coat", "外套", "clothes"], ["shoe", "鞋子", "clothes"],
    ["sock", "袜子", "clothes"], ["dress", "连衣裙", "clothes"], ["scarf", "围巾", "clothes"],
  ],
  lagoon_10: [
    ["pen", "钢笔", "school"], ["paper", "纸张", "school"], ["ruler", "尺子", "school"],
    ["eraser", "橡皮", "school"], ["class", "班级", "school"], ["lesson", "课程", "school"],
  ],
  lagoon_11: [
    ["park", "公园", "place"], ["shop", "商店", "place"], ["school", "学校", "place"],
    ["street", "街道", "place"], ["room", "房间", "home"], ["kitchen", "厨房", "home"],
  ],
  lagoon_12: [
    ["sunny", "晴朗的", "weather"], ["rainy", "下雨的", "weather"], ["cloudy", "多云的", "weather"],
    ["foggy", "有雾的", "weather"], ["warm", "暖和的", "weather"], ["cool", "凉爽的", "weather"],
  ],
  lagoon_13: [
    ["cloud", "云朵", "nature"], ["grass", "青草", "plant"], ["pond", "池塘", "nature"],
    ["willow", "柳树", "plant"], ["breeze", "微风", "weather"], ["meadow", "草地", "nature"],
  ],
  lagoon_14: [
    ["read", "阅读", "action"], ["reader", "读者", "word_family"], ["write", "写作", "action"],
    ["writer", "作家", "word_family"], ["story", "故事", "culture"], ["notebook", "笔记本", "school"],
  ],
  lagoon_15: [
    ["lotus", "莲花", "plant"], ["turtle", "乌龟", "animal"], ["mirror", "镜面", "item"],
    ["calm", "平静的", "trait"], ["ripple", "涟漪", "nature"], ["dawn", "黎明", "time"],
  ],
  lagoon_16: [
    ["care", "关心", "word_family"], ["careful", "细心的", "word_family"], ["careless", "粗心的", "word_family"],
    ["caring", "体贴的", "word_family"], ["sunrise", "日出", "time"], ["harvest", "丰收", "life"],
  ],

  // === 6. 翡翠珊瑚海扩展鱼种 (coral_1..16) ===
  coral_1: [
    ["bird", "小鸟", "animal"], ["duck", "鸭子", "animal"], ["rabbit", "兔子", "animal"],
    ["panda", "熊猫", "animal"], ["tiger", "老虎", "animal"], ["monkey", "猴子", "animal"],
  ],
  coral_2: [
    ["mint", "薄荷", "plant"], ["tree", "大树", "plant"], ["flower", "花朵", "plant"],
    ["seed", "种子", "plant"], ["root", "树根", "plant"], ["branch", "树枝", "plant"],
  ],
  coral_3: [
    ["dog", "狗", "animal"], ["fox", "狐狸", "animal"], ["bear", "熊", "animal"],
    ["deer", "鹿", "animal"], ["sheep", "绵羊", "animal"], ["horse", "马", "animal"],
  ],
  coral_4: [
    ["parrot", "鹦鹉", "animal"], ["eagle", "老鹰", "animal"], ["swan", "天鹅", "animal"],
    ["owl", "猫头鹰", "animal"], ["feather", "羽毛", "animal"], ["nest", "鸟巢", "animal"],
  ],
  coral_5: [
    ["green", "绿色", "color"], ["pink", "粉色", "color"], ["brown", "棕色", "color"],
    ["black", "黑色", "color"], ["gray", "灰色", "color"], ["gold", "金色", "color"],
  ],
  coral_6: [
    ["pear", "梨", "food"], ["peach", "桃子", "food"], ["grape", "葡萄", "food"],
    ["mango", "芒果", "food"], ["melon", "甜瓜", "food"], ["cherry", "樱桃", "food"],
  ],
  coral_7: [
    ["jewel", "宝石", "item"], ["pearl", "珍珠", "item"], ["amber", "琥珀", "material"],
    ["ruby", "红宝石", "item"], ["jade", "玉石", "material"], ["sparkle", "闪耀", "action"],
  ],
  coral_8: [
    ["tomato", "番茄", "food"], ["carrot", "胡萝卜", "food"], ["potato", "土豆", "food"],
    ["onion", "洋葱", "food"], ["corn", "玉米", "food"], ["bean", "豆子", "food"],
  ],
  coral_9: [
    ["whale", "鲸鱼", "animal"], ["dolphin", "海豚", "animal"], ["seal", "海豹", "animal"],
    ["otter", "水獭", "animal"], ["squid", "鱿鱼", "animal"], ["shrimp", "小虾", "animal"],
  ],
  coral_10: [
    ["rose", "玫瑰", "plant"], ["lily", "百合", "plant"], ["tulip", "郁金香", "plant"],
    ["daisy", "雏菊", "plant"], ["bamboo", "竹子", "plant"], ["cactus", "仙人掌", "plant"],
  ],
  coral_11: [
    ["cheese", "奶酪", "food"], ["butter", "黄油", "food"], ["salad", "沙拉", "food"],
    ["pizza", "披萨", "food"], ["cookie", "饼干", "food"], ["candy", "糖果", "food"],
  ],
  coral_12: [
    ["square", "正方形", "shape"], ["circle", "圆形", "shape"], ["triangle", "三角形", "shape"],
    ["stripe", "条纹", "shape"], ["spot", "斑点", "shape"], ["pattern", "图案", "shape"],
  ],
  coral_13: [
    ["bake", "烘烤", "word_family"], ["cake", "蛋糕", "word_family"], ["lake", "湖泊", "word_family"],
    ["make", "制作", "word_family"], ["wake", "醒来", "word_family"], ["shake", "摇晃", "word_family"],
  ],
  coral_14: [
    ["starfish", "海星", "animal"], ["seahorse", "海马", "animal"], ["jellyfish", "水母", "animal"],
    ["octopus", "章鱼", "animal"], ["lobster", "龙虾", "animal"], ["oyster", "牡蛎", "animal"],
  ],
  coral_15: [
    ["mask", "面具", "item"], ["paint", "颜料", "item"], ["brush", "画笔", "item"],
    ["color", "颜色", "color"], ["colorful", "多彩的", "word_family"], ["artist", "艺术家", "job"],
  ],
  coral_16: [
    ["sun", "太阳", "word_family"], ["sunlight", "阳光", "word_family"], ["sunset", "日落", "word_family"],
    ["sunflower", "向日葵", "word_family"], ["kingdom", "王国", "place"], ["treasure", "珍宝", "item"],
  ],

  // === 7. 狂风怒涛洋扩展鱼种 (storm_1..16) ===
  storm_1: [
    ["bus", "公交车", "transport"], ["car", "汽车", "transport"], ["bike", "自行车", "transport"],
    ["taxi", "出租车", "transport"], ["subway", "地铁", "transport"], ["road", "道路", "geography"],
  ],
  storm_2: [
    ["wave", "海浪", "geography"], ["bay", "海湾", "geography"], ["cliff", "悬崖", "geography"],
    ["valley", "山谷", "geography"], ["hill", "小山", "geography"], ["mountain", "高山", "geography"],
  ],
  storm_3: [
    ["nurse", "护士", "job"], ["chef", "厨师", "job"], ["farmer", "农民", "job"],
    ["singer", "歌手", "job"], ["dancer", "舞者", "job"], ["builder", "建筑师", "job"],
  ],
  storm_4: [
    ["swim", "游泳", "action"], ["dive", "潜水", "action"], ["row", "划船", "action"],
    ["steer", "掌舵", "action"], ["catch", "捕获", "action"], ["throw", "投掷", "action"],
  ],
  storm_5: [
    ["fly", "飞翔", "action"], ["glider", "滑翔机", "transport"], ["airport", "机场", "place"],
    ["ticket", "船票机票", "item"], ["luggage", "行李", "item"], ["passport", "护照", "item"],
  ],
  storm_6: [
    ["north", "北方", "geography"], ["south", "南方", "geography"], ["east", "东方", "geography"],
    ["west", "西方", "geography"], ["map", "地图", "item"], ["route", "航线", "geography"],
  ],
  storm_7: [
    ["build", "建造", "action"], ["repair", "修理", "action"], ["hammer", "锤子", "item"],
    ["plank", "木板", "material"], ["rope", "绳索", "material"], ["nail", "钉子", "item"],
  ],
  storm_8: [
    ["desert", "沙漠", "geography"], ["jungle", "丛林", "geography"], ["glacier", "冰川", "geography"],
    ["riverbank", "河岸", "geography"], ["waterfall", "瀑布", "geography"], ["peninsula", "半岛", "geography"],
  ],
  storm_9: [
    ["cook", "烹饪", "action"], ["clean", "打扫", "action"], ["wash", "清洗", "action"],
    ["pack", "打包", "action"], ["carry", "搬运", "action"], ["share", "分享", "action"],
  ],
  storm_10: [
    ["station", "车站", "place"], ["harbor", "海港", "place"], ["tunnel", "隧道", "geography"],
    ["highway", "公路", "geography"], ["railway", "铁路", "geography"], ["traffic", "交通", "transport"],
  ],
  storm_11: [
    ["police", "警察", "job"], ["fireman", "消防员", "job"], ["postman", "邮递员", "job"],
    ["dentist", "牙医", "job"], ["lawyer", "律师", "job"], ["engineer", "工程师", "job"],
  ],
  storm_12: [
    ["help", "帮助", "word_family"], ["helper", "帮手", "word_family"], ["helpful", "乐于助人的", "word_family"],
    ["helpless", "无助的", "word_family"], ["rescue", "救援", "action"], ["shelter", "避风港", "place"],
  ],
  storm_13: [
    ["move", "移动", "word_family"], ["remove", "移除", "word_family"], ["movement", "运动", "word_family"],
    ["movie", "电影", "word_family"], ["lightning", "闪电", "weather"], ["cyclone", "气旋", "weather"],
  ],
  storm_14: [
    ["weather", "天气", "weather"], ["forecast", "预报", "weather"], ["pressure", "气压", "science"],
    ["monsoon", "季风", "weather"], ["typhoon", "台风", "weather"], ["climate", "气候", "geography"],
  ],
  storm_15: [
    ["teach", "教授", "word_family"], ["teacher", "教师", "word_family"], ["learn", "学习", "word_family"],
    ["learner", "学习者", "word_family"], ["practice", "练习", "action"], ["progress", "进步", "concept"],
  ],
  storm_16: [
    ["sail", "帆", "word_family"], ["sailing", "航海", "word_family"], ["sailboat", "帆船", "word_family"],
    ["seaport", "海港", "place"], ["navigator", "航海家", "job"], ["expedition", "远征", "action"],
  ],

  // === 8. 月影无尽渊扩展鱼种 (abyss_1..16) ===
  abyss_1: [
    ["copper", "铜", "material"], ["bronze", "青铜", "material"], ["iron", "铁", "material"],
    ["steel", "钢铁", "material"], ["magnet", "磁铁", "science"], ["gravity", "重力", "science"],
  ],
  abyss_2: [
    ["shadow", "暗影", "nature"], ["midnight", "午夜", "time"], ["crescent", "新月", "space"],
    ["crater", "环形山", "space"], ["nebula", "星云", "space"], ["cosmos", "宇宙", "space"],
  ],
  abyss_3: [
    ["voyager", "航行者", "people"], ["pioneer", "开拓者", "people"], ["captain", "舰长", "job"],
    ["horizon", "远方", "geography"], ["frontier", "边疆", "geography"], ["odyssey", "漫长冒险", "culture"],
  ],
  abyss_4: [
    ["rhythm", "节奏", "culture"], ["melody", "旋律", "culture"], ["harmony", "和谐", "culture"],
    ["echo", "回声", "science"], ["whisper", "耳语", "action"], ["lullaby", "摇篮曲", "culture"],
  ],
  abyss_5: [
    ["prism", "棱镜", "science"], ["spectrum", "光谱", "science"], ["radiant", "光芒四射的", "trait"],
    ["glowing", "发光的", "trait"], ["sparkling", "闪烁的", "trait"], ["luminous", "明亮的", "trait"],
  ],
  abyss_6: [
    ["curious", "好奇的", "trait"], ["observe", "观察", "action"], ["measure", "测量", "action"],
    ["analyze", "分析", "action"], ["compare", "比较", "action"], ["confirm", "确认", "action"],
  ],
  abyss_7: [
    ["memory", "记忆", "concept"], ["imagine", "想象", "action"], ["wonder", "惊奇", "concept"],
    ["wisdom", "智慧", "concept"], ["courage", "勇气", "concept"], ["patience", "耐心", "concept"],
  ],
  abyss_8: [
    ["oxygen", "氧气", "science"], ["carbon", "碳", "science"], ["crystal", "晶体", "science"],
    ["element", "元素", "science"], ["density", "密度", "science"], ["surface", "表面", "science"],
  ],
  abyss_9: [
    ["canyon", "海沟", "geography"], ["trench", "深海沟", "geography"], ["current", "暗流", "geography"],
    ["vortex", "漩涡", "geography"], ["thermal", "地热的", "science"], ["pressure", "深海压力", "science"],
  ],
  abyss_10: [
    ["solar", "太阳的", "space"], ["lunar", "月球的", "space"], ["stellar", "恒星的", "space"],
    ["equator", "赤道", "geography"], ["latitude", "纬度", "geography"], ["meridian", "子午线", "geography"],
  ],
  abyss_11: [
    ["sign", "标志", "word_family"], ["signal", "信号", "word_family"], ["design", "设计", "word_family"],
    ["assign", "分配", "word_family"], ["signature", "签名", "word_family"], ["symbol", "象征", "concept"],
  ],
  abyss_12: [
    ["create", "创造", "word_family"], ["creator", "创造者", "word_family"], ["creation", "作品", "word_family"],
    ["creative", "有创意的", "word_family"], ["creature", "生物", "word_family"], ["inspire", "启发", "action"],
  ],
  abyss_13: [
    ["connect", "连接", "word_family"], ["network", "网络", "tech"], ["channel", "海峡频道", "geography"],
    ["message", "讯息", "life"], ["archive", "档案馆", "place"], ["chronicle", "编年史", "culture"],
  ],
  abyss_14: [
    ["protect", "保护", "word_family"], ["protector", "守护者", "word_family"], ["shelter", "庇护所", "place"],
    ["fortress", "堡垒", "place"], ["bedrock", "基岩", "material"], ["bastion", "壁垒", "place"],
  ],
  abyss_15: [
    ["fossil", "化石", "science"], ["ancient", "远古的", "time"], ["history", "历史", "culture"],
    ["relic", "遗迹", "culture"], ["artifact", "古物", "culture"], ["heritage", "遗产", "culture"],
  ],
  abyss_16: [
    ["form", "形状", "word_family"], ["format", "格式", "word_family"], ["inform", "通知", "word_family"],
    ["perform", "表演", "word_family"], ["transform", "转变", "word_family"], ["platform", "平台", "word_family"],
    ["horizon", "新视界", "geography"],
  ],
};

/** Expanded dictionary: speciesId -> { speciesId, vocabulary: [{ id, word, meaningZh, category, creationKnowledgeId? }] } */
const ALL_VOCAB_SPECIES_IDS = new Set([
  ...Object.keys(RAW_SPECIES_VOCAB),
  ...Object.keys(FISH_TO_KNOWLEDGE_INDEX),
]);

export const FISH_KNOWLEDGE_VOCAB = Object.freeze(
  Object.fromEntries(
    [...ALL_VOCAB_SPECIES_IDS].map((speciesId) => {
      const rows = RAW_SPECIES_VOCAB[speciesId] || [];
      const seen = new Map();
      const vocabulary = rows.map(([word, meaningZh, category]) => {
        const clean = String(word).trim().toLowerCase();
        const count = (seen.get(clean) || 0) + 1;
        seen.set(clean, count);
        const upper = clean.toUpperCase();
        const dictEntry = DICTIONARY_BY_ID[upper];
        const creationKnowledgeId =
          dictEntry && SINGLE_WORD_CREATION_TYPES.has(dictEntry.type) ? dictEntry.id : null;
        return Object.freeze({
          id: count > 1 ? `${clean}_${count}` : clean,
          word: clean,
          meaningZh: String(meaningZh).trim(),
          category: String(category || "general"),
          ...(creationKnowledgeId ? { creationKnowledgeId } : {}),
        });
      });

      // Single-source unification (GP-GAP-002): ensure every single-word fishing creation entry
      // mapped to this species in KNOWLEDGE_SOURCE_MAP is present in its letter puzzle.
      const mappedIds = FISH_TO_KNOWLEDGE_INDEX[speciesId] || [];
      for (const kid of mappedIds) {
        const entry = DICTIONARY_BY_ID[kid];
        if (!entry || !SINGLE_WORD_CREATION_TYPES.has(entry.type)) continue;
        const clean = entry.id.toLowerCase();
        if (seen.has(clean)) continue;
        seen.set(clean, 1);
        vocabulary.push(
          Object.freeze({
            id: clean,
            word: clean,
            meaningZh: entry.meaningZh,
            category: entry.type === KNOWLEDGE_TYPES.RELATION
              ? "relation"
              : entry.type === KNOWLEDGE_TYPES.ADJECTIVE
                ? "adjective"
                : "creation",
            creationKnowledgeId: entry.id,
          })
        );
      }

      return [speciesId, Object.freeze({ speciesId, vocabulary: Object.freeze(vocabulary) })];
    })
  )
);

export function getSpeciesVocabulary(speciesId) {
  return FISH_KNOWLEDGE_VOCAB[speciesId]?.vocabulary || [];
}

export function getAllVocabSpeciesIds() {
  return Object.keys(FISH_KNOWLEDGE_VOCAB);
}
