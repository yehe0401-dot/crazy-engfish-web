// GAMEPLAY_SHOWCASE_V1 — Declarative Scene Registry (18 Scenes, Single Source of Truth)
// Excluded from sw.js and the 4 MB WeChat Mini Game main package.

export const SHOWCASE_SCENES = [
  // === 优先体验：核心三大玩法 ===
  {
    id: "fishing",
    title: "钓鱼系统",
    icon: "🎣",
    category: "核心优先体验",
    priority: true,
    status: "PLAYABLE",
    summary: "直达阳光岛前码头，配齐高阶鱼竿与鱼线，体验真实童声 ABC 歌唱捕鱼、连击变速与统一 ReelFight 张力收线。",
    controls: "按住 E 蓄力抛竿 · 咬钩后按住鼠标/空格收线 · 支持手机触控",
    selectors: ["rod"],
    unimplementedNotes: "",
  },
  {
    id: "creation",
    title: "英语造物系统",
    icon: "🪄",
    category: "核心优先体验",
    priority: true,
    status: "PLAYABLE",
    summary: "预置 15 条普通鱼 + 1 条稀有皇冠鱼与全部词条，直接测试 3 鱼正式造物经济、稀有鱼自动跳过保护、FISH+ROD 造竿与空间关系（APPLE ON TABLE）。",
    controls: "按 C 开关造物台 · 输入英文短语预览并勾选物理鱼确认",
    selectors: [],
    unimplementedNotes: "自定义花纹编辑标记为【未开发】（按负责人排期后续处理）",
  },
  {
    id: "surfing",
    title: "冲浪系统",
    icon: "🏄",
    category: "核心优先体验",
    priority: true,
    status: "PLAYABLE",
    summary: "直出阳光岛南岸冲浪区，满耐久冲浪板，立即体验物理海浪斜切爬浪、浪峰起跳、红白落水反跳环与无限空中 360° 旋转。",
    controls: "WASD 转向加速 · 浪尖按空格起跳并空中旋转 · 触水红白环反跳",
    selectors: [],
    unimplementedNotes: "",
  },

  // === 建造与经营 ===
  {
    id: "illumination",
    title: "万物点亮系统",
    icon: "✨",
    category: "建造与经营",
    status: "PLAYABLE",
    summary: "预置 2 件 APPLE + 1 件 HOUSE 造物，直接打开 G12 万物点亮弹窗体验同语义合并免费复习与混鱼一键支付。",
    controls: "弹窗内输入正确英语免费点亮，或点「混鱼一键点亮」",
    selectors: [],
    unimplementedNotes: "",
  },
  {
    id: "word_island",
    title: "单词岛建设",
    icon: "🏝️",
    category: "建造与经营",
    status: "PLAYABLE",
    summary: "预置 APPLE (A1 P2 L1 E1) 字母鱼、石料与基岩，直接体验单词岛建岛配方、围礁、基岩加固与灯塔驱雾。",
    controls: "按 M 查看可建礁石与海图 · 登岛按 I 升级基岩/围礁/灯塔",
    selectors: [],
    unimplementedNotes: "",
  },
  {
    id: "building_decor",
    title: "建筑与装饰",
    icon: "🏠",
    category: "建造与经营",
    status: "PLAYABLE",
    summary: "体验阳光岛与自建岛建筑进入、室内碰撞防穿模、多部件共享造物预制体与装饰/生产设施严格分离。",
    controls: "按 C 建造房屋/桌椅/花木 · 进出工坊与茶馆测试防穿模",
    selectors: [],
    unimplementedNotes: "玩家自定义花纹贴图标记为【未开发】",
  },
  {
    id: "fish_farming",
    title: "渔业养殖",
    icon: "🐟",
    category: "建造与经营",
    status: "PLAYABLE",
    summary: "使用隔离测试时钟预推进 2 个 6 小时周期（投苗 3 鱼 / 产 3 鱼），立即体验资源守恒鱼苗繁育与收获。",
    controls: "前往阳光岛左侧渔场按 B 打开养殖与收获面板",
    selectors: [],
    unimplementedNotes: "",
  },

  // === 航海与世界探索 ===
  {
    id: "sailing",
    title: "远洋航行系统",
    icon: "⛵",
    category: "航海与探索",
    status: "PLAYABLE",
    summary: "自由选择 0–4 阶船只与四大海域起点，体验航海驾驶、动态速度线、船员协同与灯塔驱雾。",
    controls: "WASD 驾船航行 · 按 M 打开海图 · 按 H 管理船员",
    selectors: ["vessel", "sea"],
    unimplementedNotes: "",
  },
  {
    id: "torus_world",
    title: "60公里循环世界",
    icon: "🧭",
    category: "航海与探索",
    status: "PLAYABLE",
    summary: "直达深海高速巡航，体验 12288×12288 双轴环面循环海洋拓扑、按需区块流式加载与四大海域切换。",
    controls: "高速航行观察海域氛围切换 · 按 M 缩放全海图",
    selectors: ["vessel", "sea"],
    unimplementedNotes: "",
  },
  {
    id: "sea_monsters",
    title: "海怪与和平巨兽",
    icon: "🐙",
    category: "航海与探索",
    status: "PLAYABLE",
    summary: "直传所选固定海怪领地（苹果巨蟹/碧海巨蛇/深海章鱼），使用统一 Phase.REELING + ReelFight 迎战，和平巨兽不受干扰。",
    controls: "靠近海怪领地按 B 迎战 · 按住收线并控制鱼线张力",
    selectors: ["monster", "rod"],
    unimplementedNotes: "",
  },
  {
    id: "guardian_challenge",
    title: "守岛挑战",
    icon: "🐉",
    category: "航海与探索",
    status: "PLAYABLE",
    summary: "立即激活严格 3 波恶鱼 + 3 单词权威捕鱼守岛挑战，通关颁发岛屿开发权与最终深渊恶龙线索。",
    controls: "冲浪清除 3 波恶鱼 → 真实捕鱼按序钓齐 3 单词",
    selectors: ["vessel", "rod"],
    unimplementedNotes: "",
  },
  {
    id: "random_events",
    title: "随机奇遇",
    icon: "🎁",
    category: "航海与探索",
    status: "PLAYABLE",
    summary: "在阳光岛沙滩与近海体验漂流瓶、沙滩螃蟹（B 键 bibobibo）、沙滩寻宝与伴生稀有鱼群。",
    controls: "沙滩靠近螃蟹/宝藏按 B 互动 · 出海偶遇伴生鱼群",
    selectors: [],
    unimplementedNotes: "",
  },

  // === 世界生态、知识与多人 ===
  {
    id: "resident_life",
    title: "岛民生态",
    icon: "🏘️",
    category: "生态与知识",
    status: "PLAYABLE",
    summary: "观察 5 名自治岛民散步、喝茶、礁石垂钓、自主发现/保管造物，靠近按 B 对话或免费取回保管造物。",
    controls: "靠近岛民按 B 对话或取回造物 · 广场长椅按 B 坐下",
    selectors: [],
    unimplementedNotes: "",
  },
  {
    id: "logs_teahouse",
    title: "日志与茶馆情报",
    icon: "🍵",
    category: "生态与知识",
    status: "PLAYABLE",
    summary: "直开阳光茶馆（无酒精无赌博），体验真实目击提交去重、3 鱼购情报（不自动开图）与日志栏双语来信。",
    controls: "茶馆内交易情报 · 广场日志栏按 B 查看动态与来信",
    selectors: [],
    unimplementedNotes: "",
  },
  {
    id: "dictionary_codex",
    title: "英语词典及图鉴",
    icon: "📖",
    category: "生态与知识",
    status: "PLAYABLE",
    summary: "直开 100 种鱼类知识图鉴、单词拼图追踪、8 档鱼种里程碑与 5 项权威史诗成就进度条。",
    controls: "按 J 开关图鉴 · 按 C 查看英语造物词典反向鱼种来源",
    selectors: [],
    unimplementedNotes: "",
  },
  {
    id: "multiplayer",
    title: "多人联机",
    icon: "🌐",
    category: "多人与社交",
    status: "PARTIAL_UNDEVELOPED",
    summary: "直开四人共享世界联机大厅，支持连接本地 server/sharedWorldServer.mjs 四端同游与一键退回离线。",
    controls: "输入本地服务端地址与邀请码 ENGFISH-4P 加入房间",
    selectors: [],
    unimplementedNotes: "公网生产服务器部署标记为【未开发/暂缓】（当前支持本地 4 客户端联测）",
  },
  {
    id: "friend_steal",
    title: "好友偷鱼",
    icon: "🎣",
    category: "多人与社交",
    status: "PLAYABLE",
    summary: "直开 G20 好友鱼池偷鱼弹窗，实测授权核验、英语守卫语义答题、最多偷 3 条、岛主保底留 >=1 条与防重领。",
    controls: "勾选授权 → 输入目标英文单词 → 点击答题偷鱼",
    selectors: [],
    unimplementedNotes: "",
  },

  // === 完整正式游戏 ===
  {
    id: "diving",
    title: "海水潜水系统",
    icon: "🤿",
    category: "航海与探索",
    status: "PLAYABLE",
    summary: "一键直达阳光岛南岸珊瑚浅滩并自动入水，体验水底 Snell's Window 折射穹顶、青绿水下雾效、白天丁达尔光束、摇曳海草/珊瑚/贝壳拾取、统一水下鱼群与 40 秒全年龄友好氧气柔浮。",
    controls: "Shift / C 下潜 · Space 上浮 · WASD 游动 · 手机端游泳时显示下潜/上浮键",
    selectors: [],
    unimplementedNotes: "",
  },
  {
    id: "full_game",
    title: "完整正式游戏",
    icon: "🌊",
    category: "正式版入口",
    status: "PLAYABLE",
    summary: "进入完整正式版《疯狂捉英鱼》，使用正常 3 个独立离线存档槽与真实成长进度。",
    controls: "新窗口或整页打开正式游戏（读写正常 3 槽存档）",
    selectors: [],
    unimplementedNotes: "",
  },
];

export const SELECTOR_OPTIONS = {
  rod: [
    { value: "0", label: "0 · 新手竹节手竿" },
    { value: "1", label: "1 · 英语工坊鱼竿" },
    { value: "2", label: "2 · 珊瑚海碳素竿" },
    { value: "3", label: "3 · 狂风远洋海竿" },
    { value: "4", label: "4 · 月影深渊传奇竿" },
  ],
  vessel: [
    { value: "0", label: "0 · 冲浪板" },
    { value: "1", label: "1 · 近海木筏" },
    { value: "2", label: "2 · 远洋帆船" },
    { value: "3", label: "3 · 蒸汽渔轮" },
    { value: "4", label: "4 · 深海探索舰" },
  ],
  sea: [
    { value: "sunlight", label: "阳光浅滩湾" },
    { value: "coral", label: "翡翠珊瑚海" },
    { value: "storm", label: "狂风怒涛洋" },
    { value: "abyss", label: "月影无尽渊" },
  ],
  monster: [
    { value: "boss_apple_001", label: "苹果巨蟹 (APPLE)" },
    { value: "boss_snake_002", label: "碧海巨蛇" },
    { value: "boss_octopus_003", label: "深海章鱼" },
  ],
};

// =========================================================================
// Shared Pending Updates Backlog (Studio V1 Module 11 + Showcase Sync)
// Excluded from sw.js and the 4 MB WeChat Mini Game main package.
// =========================================================================
export const PENDING_UPDATES_STORAGE_KEY = "engfish_studio_pending_updates_v1";

export const DEFAULT_PENDING_UPDATES = [
  {
    id: "UPD-P0-01",
    priority: "P0",
    systemId: "fish_farming",
    title: "渔业养殖与真实 3D 鱼池建造闭环",
    content: "当前鱼池仅为数字倒计时表格弹窗，3D 世界里没有实体鱼池与活鱼。待更新为：玩家亲自采石，在岛边用基岩/石块围出封闭鱼池（环岛围堰或封闭长方体水池），形成真实 3D 水体；捕鱼回来可直接把活鱼扔进池中，鱼在池内真实游动、繁殖、可观测且可再次捞出或垂钓。",
    status: "pending",
  },
  {
    id: "UPD-P0-02",
    priority: "P0",
    systemId: "creation",
    title: "英语造物去玩具化（世界原生化改造）",
    content: "当前造物是用鱼凭空变出带碰撞盒的静态 3D 摆件，像脱离世界的玩具。待参考《我的世界》重构造物定位：石头、基岩、木头等本就是游戏世界的一部分，造物应通过英语语义组织与改造世界原生材料，产出真正可用的方块、围墙、工具装备、功能家具与生产设施，并反哺核心玩法；另需补齐自定义花纹贴图编辑。",
    status: "pending",
  },
  {
    id: "UPD-P0-03",
    priority: "P0",
    systemId: "building_decor",
    title: "建筑与装饰实体功能化与拼接建造",
    content: "当前建筑与装饰造物大多只能观赏或挡路，缺乏与岛屿生产的耦合。待更新为支持玩家在岛上自由规划拼接功能性结构（围墙挡恶鱼、工坊/储鱼容器、码头与室内外可交互设施），区分观赏摆件与真正产生世界效果的生产/防御建筑。",
    status: "pending",
  },
  {
    id: "UPD-P0-04",
    priority: "P0",
    systemId: "word_island",
    title: "单词岛实体建造与采石实景化",
    content: "当前采石是拼词弹窗加抽象数字，建岛与升级基岩/围礁/灯塔是面板一键刷预设模型。待打通「真实采石获得实体建材 → 在自建岛亲手垒基岩围礁、围鱼池、搭设施 → 设施反哺资源产出」的沙盒建造与经济闭环。",
    status: "pending",
  },
  {
    id: "UPD-P1-01",
    priority: "P1",
    systemId: "illumination",
    title: "万物点亮正式版接线与 3D 发光生效闭环",
    content: "当前点亮仅停留在体验区弹窗改状态位，正式版未完整接线且对 3D 场景无真实光照/功能反馈。待打通：沉睡灰暗的 3D 造物在玩家输入正确英文或付费后，于世界内实时点亮发光、激活对应功能/产出，并同步清理未合并的 PR #78 变更。",
    status: "pending",
  },
  {
    id: "UPD-P1-02",
    priority: "P1",
    systemId: "deep_sea_empowerment",
    title: "深海赋灵与通用行为模组闭环",
    content: "当前仍停留在设计态，缺少体验区与正式版接入。待打通「出海深海探索获取完整英文表达与通用行为模组 → 回到岛上赋予造物真正活体行为（会帮忙捕鱼、看守鱼池、移动互动）」，让浅海死物在深海阶段真正活起来。",
    status: "pending",
  },
  {
    id: "UPD-P1-03",
    priority: "P1",
    systemId: "torus_world",
    title: "60 公里循环世界合入正式版与海域递进驱力",
    content: "当前正式版 main 尚未接入 worldTopology 循环坐标（实现仍悬在未合入的 PR #82），体验区仅传送坐标并弹提示。待合入并打通四大海域的真实资源阶梯，让玩家有明确动力升级船只与装备向更深海域探索。",
    status: "pending",
  },
  {
    id: "UPD-P1-04",
    priority: "P1",
    systemId: "guardian_challenge",
    title: "守岛挑战到最终深渊恶龙终局贯通",
    content: "当前守岛体验区靠脚本强行激活，最终深渊恶龙线索门禁仍在设计态。待打通自然游玩下的「建设护岛防御 → 3 波恶鱼 + 3 单词权威捕鱼守岛 → 获取有效线索 → 解锁深渊恶龙开战 → 击败后改变海域生态与发放终局奖励」完整主线闭环。",
    status: "pending",
  },
  {
    id: "UPD-P1-05",
    priority: "P1",
    systemId: "logs_teahouse",
    title: "茶馆情报与真实海上目标强联动",
    content: "当前茶馆买情报仅停留在阅读文字面板。待打通「3 鱼购得情报 → 海上真实生成或定位对应稀有鱼群、隐藏奇遇或海怪线索 → 玩家出海真能找到并带回稀缺产出」的因果探索闭环。",
    status: "pending",
  },
  {
    id: "UPD-P1-06",
    priority: "P1",
    systemId: "random_events",
    title: "随机奇遇与海怪生态回报闭环",
    content: "当前随机奇遇体验区无保障生成实体，仅弹提示文案。待完善沙滩漂流瓶、宝藏、海上动态奇遇与和平巨兽的真实触发机制，并明确其掉落物如何反哺造物词条、鱼池育种或建岛材料。",
    status: "pending",
  },
  {
    id: "UPD-P2-01",
    priority: "P2",
    systemId: "friend_steal",
    title: "好友偷鱼实景化（依托真实 3D 鱼池）",
    content: "当前偷鱼仅是独立网页表单答题扣数字，且正式数值（PENDING-005）待定。待在真实 3D 鱼池完成后，升级为「登好友岛 → 潜入好友围建的真实鱼池边 → 应对英语守卫把池内游动的鱼偷走」，形成真实沙盒社交乐趣。",
    status: "pending",
  },
  {
    id: "UPD-P2-02",
    priority: "P2",
    systemId: "resident_life",
    title: "岛民生态、岛主导览与角色装扮联动",
    content: "当前岛民偏静态散步与对话，导览路线与角色装扮仍在设计态。待打通岛民真实使用玩家建造的鱼池/建筑/造物、协助照看或提供有效出海情报，并补齐角色换装与岛主导览的展示体验闭环。",
    status: "pending",
  },
  {
    id: "UPD-P2-03",
    priority: "P2",
    systemId: "multiplayer",
    title: "四人共享世界联机公网部署与财产规则定稿",
    content: "当前仅支持手填本地服务端地址联测，公网生产服未部署，跨存档财产规则（PENDING-003/007）待定。待核心单人沙盒与鱼池造物闭环成型后，统一补齐公网联机接入与四人合作建岛/偷鱼规则。",
    status: "pending",
  },
];

export const PRIORITY_ORDER = { P0: 0, P1: 1, P2: 2, P3: 3 };

export function sortPendingUpdates(list) {
  return [...(Array.isArray(list) ? list : [])].sort((a, b) => {
    const doneA = a.status === "done" ? 1 : 0;
    const doneB = b.status === "done" ? 1 : 0;
    if (doneA !== doneB) return doneA - doneB;
    const pA = PRIORITY_ORDER[a.priority] ?? 9;
    const pB = PRIORITY_ORDER[b.priority] ?? 9;
    if (pA !== pB) return pA - pB;
    return String(a.id || "").localeCompare(String(b.id || ""));
  });
}

export function loadPendingUpdates() {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(PENDING_UPDATES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return sortPendingUpdates(parsed);
      }
    }
  } catch {}
  return sortPendingUpdates(DEFAULT_PENDING_UPDATES.map((item) => ({ ...item })));
}

export function savePendingUpdates(list) {
  const sorted = sortPendingUpdates(list);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(PENDING_UPDATES_STORAGE_KEY, JSON.stringify(sorted));
    }
  } catch {}
  return sorted;
}
