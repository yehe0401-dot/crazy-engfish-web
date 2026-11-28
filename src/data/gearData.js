// Shop gear catalog:
// - Rods (钓竿): determine Strength (抗张力强度) & Control (控鱼稳度)
// - Lines (钓线): determine Max Fishing Depth (最大可钓深度, meters)

export const GEAR = {
  rods: [
    { id: "rod_0", name: "竹节手竿", tier: 1, price: 0, level: 1, strength: 1.0, control: 1.0, blurb: "轻便耐用的基础竹竿，适合阳光浅滩湾中小型鱼。" },
    { id: "rod_1", name: "碳素海钓竿", tier: 2, price: 650, level: 3, strength: 1.38, control: 1.25, blurb: "高弹力碳素纤维海竿，显著降低大鱼暴走时的张力增长。" },
    { id: "rod_2", name: "钛合金重型竿", tier: 3, price: 3800, level: 6, strength: 1.82, control: 1.55, blurb: "远洋专用钛合金重竿，轻松硬刚狂风怒涛洋的史诗巨鱼。" },
    { id: "rod_3", name: "海洋霸王神竿", tier: 4, price: 18000, level: 9, strength: 2.4, control: 1.95, blurb: "顶级摸鱼王者神竿，巅峰强度与控鱼手感，降服一切传说鱼王！" },
  ],
  reels: [
    { id: "reel_0", name: "标准渔轮", tier: 1, price: 0, level: 1, speed: 1.25, blurb: "内置顺滑渔轮。" },
  ],
  lines: [
    { id: "line_0", name: "普通尼龙线", tier: 1, price: 0, level: 1, maxDepthM: 15, strength: 1.0, blurb: "基础短线，最深可下潜至 15 米（浅水区）。" },
    { id: "line_1", name: "编织大力马线", tier: 2, price: 500, level: 3, maxDepthM: 28, strength: 1.12, blurb: "加长编织强力丝线，最深可下潜至 28 米（中水区）。" },
    { id: "line_2", name: "深海钢丝长线", tier: 3, price: 3200, level: 6, maxDepthM: 48, strength: 1.25, blurb: "深水专用抗咬长线，最深可下潜至 48 米（深水区珍稀鱼）。" },
    { id: "line_3", name: "无尽深渊神线", tier: 4, price: 15000, level: 9, maxDepthM: 80, strength: 1.45, blurb: "探入无尽海沟的传奇长线，最深可下潜至 80 米钓取传说巨兽！" },
  ],
  baits: [
    {
      id: "bait_0", name: "万能海虾饵", tier: 1, price: 0, level: 1, biteSpeed: 0.92,
      bias: { common: 1, uncommon: 1.1, rare: 1.15, epic: 1.15, legendary: 1.2 },
      blurb: "通用天然海洋鱼饵。",
    },
  ],
};

// Shop ONLY resolves Rods (钓竿 -> 强度) and Lines (钓线 -> 深度) + Sell Fish!
export const GEAR_CATS = [
  { key: "rods", label: "钓竿（强度）", equipKey: "rods" },
  { key: "lines", label: "钓线（深度）", equipKey: "lines" },
];

export function gearStatLines(catKey, item) {
  switch (catKey) {
    case "rods":
      return [`钓竿强度 ×${item.strength.toFixed(2)}`, `控鱼稳度 ×${item.control.toFixed(2)}`];
    case "lines":
      return [`最大垂钓深度 ${item.maxDepthM} 米`, `韧性加成 ×${item.strength.toFixed(2)}`];
    default:
      return [];
  }
}
