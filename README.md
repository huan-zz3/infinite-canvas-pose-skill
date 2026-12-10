# 姿势参考库

无限画布（Infinite Canvas）工作台插件。把 [qwen21-nsfw-pose-skill](https://github.com/Arekejoker/qwen21-nsfw-pose-skill) 的静态姿势数据与作者提示词，适配为画布内可浏览、可挑选、可插入节点的参考库。

## 内容

| 内容 | 数量 | 说明 |
| --- | ---: | --- |
| 姿势图集 | 1,439 条 | 288 组姿势，每组最多五个视角（正面/斜侧/侧面/俯视/仰视），中文名称与检索串 |
| 角色参考 | 5,127 条 | 人像、服装、动画服装、历代服饰、发型、表情、场景、光影、道具、家具 10 个目录 |
| 作者提示词 | 3 套 | taws v1.3 按摩、taws v1.3 淋浴、TheseAlpacas v2 自拍 |

姿势图集与角色参考共 6,566 条，每条都带分级（L0–L3）或分类标签；加上 3 套作者提示词，共 6,569 条内容。姿势图集按姿势分组，支持关键词、体系、分类与分级筛选；视角在组卡片与详情里切换。

## 功能

- 画布左侧「姿势库」标签（唯一可插入入口）：姿势图集按 288 个姿势组浏览，每组卡片含封面与正面/斜侧/侧面/俯视/仰视视角，详情内可直接切换同一姿势的其它视角。
- 主导航「姿势参考库」页面：完整浏览、搜索、筛选、详情、复制描述。页面是只读图鉴，加入托盘与插入都只在画布左侧「姿势库」进行。
- 配方托盘：以 Dock 常驻侧栏底部，11 个槽位（人像、服装、动画服装、历代服饰、发型、表情、姿势、场景、光影、道具、家具）每槽一件；加入的是**当前视角**，可移出、清空、复制拼装后的提示词。
- 一键插入：参考图节点按 3 列网格落位，提示词文本节点放在下方，插入后选中文本节点。画布上恰好选中一个图片/视频/音频节点时，落点在该节点右侧，并把新参考图连到该节点（下游生成可直接把它当参考图）；选中分组、文本节点或多选时只落位、不连线。插入是一次原子事务，图片预载失败不会写入半个画布。
- 画布聊天 / 外部 Agent 工具：搜索姿势与参考、按条目插入参考与提示词。

插件不调用模型、不生成图片、不缓存图片。图片按需从上游站点加载，需要联网。

## 与宿主「资产」「提示词库」的关系

插件与宿主的「资产」「提示词库」侧栏标签**相互独立**：宿主的提示词库来自你在设置里配置的提示词来源，资产来自宿主自己的素材库，插件系统没有向这两处贡献条目的接口。本插件插入的是自己的「参考图」节点与提示词文本节点；参考图节点是插件自有类型，不会出现在「我的资产」里。需要长期入库时，请先用宿主的下载/另存工具处理原图。

## 图片显示

默认直连上游图片地址（`ai-pose-gallery.anhao.app`、`pwimg.0vo.pro`、`charadb-2fi.pages.dev`）。如果浏览器无法直连这些域名，可以在插件源码目录启动随仓库附带的本地图片代理：

```bash
node scripts/image-proxy.mjs
```

然后在「设置 → 插件 → 姿势参考库 → 关于与数据 → 图片显示」填写代理地址并保存：`http://127.0.0.1:3200/proxy?url=`。

代理默认仅监听 `127.0.0.1:3200`（可用 `PORT` 环境变量调整端口），仅限本机使用。代理只转发白名单图床域名，默认 `ai-pose-gallery.anhao.app`、`pwimg.0vo.pro`、`charadb-2fi.pages.dev`，可用 `ALLOW_HOSTS=host1,host2` 扩展；非白名单域名返回 403。代理没有鉴权，仅限本机使用。不需要时点「清除」即可关闭，节点里保存的仍是原始图片地址。

## 安装

```bash
pnpm install
pnpm pack        # prepack 脚本会先自动构建
```

在无限画布「设置 → 插件 → 插件安装」上传生成的 `canvas-plugin-infinite-canvas-pose-skill-1.1.0.tgz`，启用后从主导航进入「姿势参考库」，或在画布左侧「姿势库」使用。

## 开发

顶层目录即插件仓库。两个数据源以 git submodule 引用：

```bash
git submodule update --init --recursive
pnpm install
pnpm dev        # 监听构建
pnpm typecheck
```

`pnpm-workspace.yaml` 直接引用 `infinite-canvas/packages/plugin-sdk` 与 `packages/shared` 源码，无需先打 SDK 压缩包。

数据产物由脚本生成并提交：

```bash
node scripts/build-data.mjs
node --test scripts/build-data.test.mjs
```

## 目录

```text
src/
  plugin.ts        入口与贡献登记
  types.ts         数据契约
  data/            生成的数据产物
  components/      受控 UI 组件
  pages/           主导航页面
  canvasSideTabs/  画布左侧标签
  lib/             数据加载、托盘、插入事务
  nodes/           参考图节点
  commands/        命令与 Agent 工具
  settings/        插件详情
  styles/          插件样式
scripts/
  build-data.mjs   数据生成
  build-data.test.mjs
  image-proxy.mjs  本地图片代理
```

## 数据来源与授权

- 姿势图集：[POSE & CHARACTER Atlas](https://ai-pose-gallery.anhao.app/)，原始姿势图作者 ギア（[@giaaibusi](https://x.com/giaaibusi)），中文整理 Anhao。
- 角色参考：[PoseWear](https://posewear.pages.dev/)（MIT）的目录数据；图片版权按各集合授权（人像 CC0、发型 CharaDB、表情 WaveSpeed / ICT、场景等 CC0）。
- 作者提示词：qwen21-nsfw-pose-skill（Apache-2.0）。

**图片版权归原作者，仅限个人学习与非商业创作参考。插件只分发目录元数据，不打包、不转售任何图片。** 姿势与服装图片商用/转载需联系原作者。插件代码与目录适配遵循原仓库许可。

## 不包含

- 3D 摆姿器与 55 个 VNCCS 骨骼姿势（后续版本）。
- Python CLI（`qpose.py`）与 ComfyUI 工作流；无限画布不执行 ComfyUI 图。
- 图片离线缓存：纯 Web 模式受上游 CORS 限制，插件只做远程直显。
