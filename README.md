<div align="center">

# dsh-team

**给 DeepSeek Harness 原生 Agent Teams 装上一座能看见的体素协作海岛**

[![npm](https://img.shields.io/npm/v/dsh-team)](https://www.npmjs.com/package/dsh-team)
[![license](https://img.shields.io/npm/l/dsh-team)](./LICENSE)
![dsh](https://img.shields.io/badge/dsh-0.2.2--rc.5-blue)

![潮汐工坊岛运行截图](./screenshots/image.png)

</div>

`dsh-team` 是基于 DeepSeek Harness `0.2.2-rc.5` 原生 `@deepseek-ai/dsh-agent-team` 与 `@deepseek-ai/dsh-subagent` 构建的轻量宿主 + 体素世界插件。无需重复维护自定义团队工具，直接同步原生共享任务板、子代理层级树与运行状态，把多智能体协作带到一座可旋转、缩放的 **潮汐工坊岛（Tideline Atelier）** 上。

## 安装

当前版本 `0.3.0` 已适配 dsh `0.2.2-rc.5`（原生 `agentTeam` / `subagentCatalog` / `subagentTiming` 投影、异步 `sessionProjections.register` 与最新 Web 平台模块表）。

npm 预构建包，一行装配：

```sh
dsh plugin --profile web add dsh-team
```

或者从源码构建安装：

```sh
git clone https://github.com/huxint/dsh-team.git
cd dsh-team && pnpm install && pnpm run build
dsh plugin --profile web add link:$PWD
```

装完即生效。卸载：

```sh
dsh plugin --profile web remove dsh-team
```

## 用法

在主会话输入框中直接开启原生 Agent Teams，或输入快捷命令：

```
/agent-teams 把鉴权模块迁移到新 SDK
```

命令会自动为当前主会话开启原生 `agentTeams` 模式（若已装配 `dsh-agent-team`），并附带目标与附件引导主会话使用原生 `subagent` / `subagent_fork`、`team_task_*` 与 `send_message` 组织协作。

团队运行起来之后：

- 主聊天右上角的 **协作团队** 头像栈实时展示成员人数、忙闲与任务进度，展开可查看每位成员的当前任务并一键跳转本地子代理会话；[查看聊天内预览](./screenshots/chat.png)
- 点击「微型世界」页签登上 **潮汐工坊岛**，直观查看全队分工、工坊任务墙与往来消息；
- 在任意子代理会话中同样会向上定位到团队根会话，保持团队视角与页签连续。

## 核心能力

- **零冲突接入原生 Agent Teams**：不再注册重复的自定义 `team_*` 后端工具或覆盖原生工具卡片；宿主仅注册轻量的只读 `teamActivity` 投影（`summary: false`）汇总往来消息与派发轨迹。
- **潮汐工坊岛（3D 体素协作世界）**：
  - **开放式协作工坊 & 实时 3D 任务看板墙**：无遮挡晴空视野，主控双屏工作台坐镇工坊核心，北墙实体 3D 看板实时同步 `agentTeam.tasks` 的待办（琥珀）/ 进行中（青绿）/ 已完成（薄荷）卡片及阻塞、写入范围重叠角标；
  - **在岗动态与 3D 飞信弧线**：运行中成员的工位屏幕呈现实时代码滚动与悬浮状态晶标；成员间互发消息时会在岛上空划出带拖尾星点的 3D 信使弧线；
  - **海岸地貌与灯塔地标**：深海剖面底座、阶梯珊瑚浅滩与西北灯塔礁岩，黄昏与夜晚自动亮起柔和旋转灯塔光束、工坊串灯、海边营火与咖啡吧暖光；[查看夜景](./screenshots/night.png)
  - **十处互动设施**：任务看板墙、无边泳池、海风健身台、海风咖啡吧、海泳码头、观星露台（含黄铜望远镜）、海岸球场、玻璃温室、海边营地与树荫书角。
- **三合一协作抽屉**：
  - **消息**：成员近况与派发 / 通信 / 收工往来记录，悬停可与岛上人物双向高亮；
  - **团队编组**：支持多层嵌套子代理树、模式标签（常驻 / 单次 / 外部）及活跃 `writeScopes` 路径重叠提醒；
  - **任务板**：三列原生共享任务看板，直接展示依赖阻塞（`blockedBy`）与文件范围重叠提示。

## 交互说明

| 操作 | 效果 |
|---|---|
| 拖拽 / 单指拖动 | 旋转视角 |
| 滚轮 / 双指捏合 | 放大、缩小 |
| 右键拖拽 / 双指拖动 | 平移视角 |
| 双击 / 相机上的复位按钮 | 返回全景 |
| 画布聚焦后按左右方向键、`+`、`-`、`Home` | 旋转、缩放、复位 |
| 点击人物或左下角头像 | 查看角色、状态与当前任务，为空闲成员安排活动 |
| 点击悬停出现的成员名或详情里的会话入口 | 打开成员会话（外部执行成员自动禁用跳转） |
| 点击设施图标 | 查看占用情况、邀请空闲成员；点击「任务看板墙」可直达任务板抽屉 |
| 点击楼层图标 | 全景、一楼剖视、二楼近景 |
| 点击太阳或月亮图标 | 调整清晨 / 正午 / 日落 / 夜晚，开关昼夜轮转 |

运行中的成员固定留在工位；空闲成员会自动在十处设施与工坊任务墙之间漫游，也可手动安排；收到新任务时会安全完成楼梯、电梯或扶梯过渡后返回工位。动画默认上限 30 FPS，窗口失焦时降至 15 FPS；开启“减少动态效果”、页面隐藏或移出视口时停止绘制循环；在不支持 WebGL 2 的环境下自动降级为可点击的成员卡片视图。

## 配置

所有配置项均有默认值，开箱即用（可在 `cordis.patch.yml` 中覆写）：

| 键 | 默认 | 含义 |
|---|---|---|
| `maxRecentMessages` | `50` | `teamActivity` 投影保留的最近往来消息上限（`1`–`1000`） |

团队模式、最大任务数、子代理上限等协作规则由 dsh 原生 `@deepseek-ai/dsh-agent-team` 与 `@deepseek-ai/dsh-subagent` 统一管理。

## 开发

```sh
pnpm run check   # 类型检查 + 单元测试 + tsdown 构建
```

场景预览、端到端浏览器验证与性能基准需要本机 Chrome / Chromium（可用 `CHROME_PATH` 指定路径）：

```sh
pnpm screenshot /tmp/tideline.png --verify
pnpm screenshot /tmp/chat.png --view chat --verify
pnpm screenshot /tmp/tideline.png --benchmark --gpu
```

渲染采用单画布批量实例化体素与程序化微倒角材质，常态仅约 **12 次 Draw Call**、单帧 CPU 耗时 `< 1 ms`；支持 1024² 节流阴影、自适应降分辨率、局部实例缓冲更新与 WebGL 上下文丢失自动恢复。

修改源码后重新执行 `pnpm run check`：宿主侧需重启 `dsh`，客户端刷新页面即可加载最新产物。构建产物 `dist/` 与预览截图随仓库提交。

## License

[MIT](./LICENSE)
