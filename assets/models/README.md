# 外部 3D 资产目录（支持 NVIDIA SimReady / OpenUSD 转 GLB）

本游戏内置了 `src/world/assetLoader.js`（基于 Three.js `GLTFLoader`），会自动将放入此目录的 `.glb` 模型**一键转换为塞尔达卡通着色（MeshToonMaterial）**并替换场景里的木桶、渔具箱等道具：

- `barrel.glb` — 栈桥木桶（会自动缩放至 0.75m 高）
- `crate.glb` — 岸边渔具箱（会自动缩放至 0.60m 高）

### 如何导入 NVIDIA SimReady 免费 3D 资产：
1. 在 [Hugging Face `nvidia/simready-assets`](https://huggingface.co/datasets/nvidia/simready-assets) 或 [Geronimo Labs Viewer (`objects.geronimo-labs.com`)](https://objects.geronimo-labs.com/) 中浏览并下载需要的 `.glb` 模型（若下载的是 `.usd`，可在 Blender 中直接导出为 `.glb`）。
2. 将文件重命名为 `barrel.glb` 或 `crate.glb` 放入本目录后刷新网页即可自动加载并应用塞尔达卡通渲染。
