# virtual-PSP

**简体中文** | [English](README.en.md)

[开发交接](docs/HANDOFF.md) · [模型与导出](work/psp-studio/docs/model-sources.md) · [XMB 运行说明](docs/psp-runtime-quickstart.md)

可以旋转、换色和操作的网页虚拟 PSP。Three.js 展示由 Blender 制作的 PSP-1000、2000、3000 和 Go。通过本地桥接连接 PPSSPP 后可运行 Sony 6.61 原版 XMB。

![四款机型的实际网页截图](docs/screenshots/models.jpg)

## 早期版本的运行截图

原版 XMB 的画面来自本机 PPSSPP，经 WebRTC 回传到模型屏幕。

<img src="docs/screenshots/xmb.png" alt="虚拟 PSP 中运行原版 XMB" width="760">

左右侧的中框、记忆棒盖、POWER / HOLD 拨钮与电池盖卡扣：

<img src="docs/screenshots/sides.png" alt="PSP 左右侧面细节" width="580">

## 已实现

- 四款机型合计 32 种配色组合，每款机型单独记忆上次选择。
- 机身旋转和缩放、按键行程与回弹、摇杆拖动和回中。三款横版机身可以开合 UMD 仓，Go 可以滑动屏幕。
- 正面按键、L/R 肩键、电源/HOLD 等交互，鼠标与键盘组合输入。
- 原版 XMB 视频回传；当前 XMB 中 × 确认、○ 返回、△ 打开选项，□ 按当前界面定义执行。
- XMB 方向键点按单步，持续按住约 400 ms 后连移；暂停、断线和游戏切换取消残留连发。
- 本机 PPSSPP 声音，以及网页音量和静音控制。
- 按机型解压网格，首次开仓时加载光驱，复用材质纹理。会话独立于模型，输入和视频缓冲有界。

这是网页外观与本机核心结合的实现，需要本地服务和 PPSSPP 原生窗口，声音直接由原生进程输出。完整硬件启动、从 XMB 启动游戏的完整流程、UMD 介质联动、WLAN 和麦克风尚未完成；游戏兼容性尚未在本项目验收。

## 快速开始

### 查看三维外观

需要 Node.js 20.11+。

```powershell
git clone git@github.com:koyama-kagami/virtual-PSP.git
cd virtual-PSP
Push-Location work/psp-studio
npm ci
npm run build
node serve.mjs
```

打开 **http://127.0.0.1:4330/**。此时可以查看和操作模型；运行原版 XMB 还需要准备本地核心。

### 运行原版 XMB

需要 Windows 和 uv，建议 PowerShell 7。仓库不包含固件、模拟器二进制、游戏、NAND 和用户存档。

在项目根目录下载并校验固定版本的 PPSSPP 与官方 Sony 更新文件：

```powershell
./work/psp-runtime/download-runtime.ps1
./work/psp-runtime/start-native.ps1 -Mode InstallFirmware
```

在 PPSSPP 选择 **File → Load...**，打开 `work/psp-runtime/downloads/PSP-6.61-EBOOT.PBP` 并选择 **Install**。完成后正常关闭安装窗口。

首次使用时，在管理员 PowerShell 安装项目专用的 debugger 入站限制：

```powershell
./work/psp-runtime/restrict-debugger.ps1
```

随后在普通 PowerShell 启动服务：

```powershell
./work/psp-runtime/start-runtime.ps1
```

打开 **http://127.0.0.1:4330/** 并点击电源。脚本用 uv 创建 Python 环境，启动或复用网页和桥接服务；点击电源时才启动/连接本项目 PPSSPP。运行期间保持原生窗口非最小化。

完整安装、启动和停止步骤见[运行说明](docs/psp-runtime-quickstart.md)。

## 操作

| 操作 | 方法 |
| --- | --- |
| 旋转 / 缩放 | 拖动机身 / 滚轮 |
| 按键 | 点击模型对应按键，按住保持 |
| 摇杆 | 拖动摇杆；Shift + 方向键 |
| 方向键 | 方向键或 WASD |
| × / ○ / △ / □ | X / O / I / J |
| L / R | Q / E |
| START / SELECT | Enter / Backspace |
| 电源 | P 短按连接、暂停或恢复；长按断开并暂停核心 |
| UMD | 点击背面仓盖或按 U，1000 还可以拨动顶部 OPEN |
| PSP Go 滑盖 | 上下拖动屏幕、点击合上或滑开、按 U 均可。左右拖动仍然旋转机身 |

完整快捷键见页面问号。外观型号不会自动修改模拟器硬件配置；电源属于宿主会话控制，UMD 和 WLAN 当前属于机械交互。

## 技术方案

```text
Three.js 模型 → 输入与会话 → WebRTC DataChannel → Python Bridge → PPSSPP
     ↑                                                          │
 LCD VideoTexture ← WebRTC 视频 ← 窗口采集 / 最新帧槽 ←─────────────┘
```

Node.js 在 `127.0.0.1:4330` 提供页面与限定 HTTP 代理，Python 在 `127.0.0.1:4331` 管理会话、采集和媒体传输，再通过 debugger `4332` 控制原生核心。网页与桥接校验来源和会话凭据；原生 debugger 的网络入站由项目专用防火墙规则限制。

详见[架构说明](docs/architecture.md)。

## 开发与验证

```powershell
# 前端
Push-Location work/psp-studio
npm ci
npm test
npm run build
Pop-Location

# Windows 本地桥接
uv venv --python 3.12 work/psp-runtime/.venv
uv pip install --python work/psp-runtime/.venv/Scripts/python.exe -r work/psp-runtime/requirements.txt
Push-Location work/psp-runtime
uv run --python .venv/Scripts/python.exe python -m unittest discover -p 'test_*.py'
Pop-Location
```

构建会把四台机型和两套光驱嵌入 `outputs/psp-3000.html`。直接打开这个文件即可离线查看模型和操作机械部件。修改前端后重新构建并刷新即可。普通构建无需 Blender，模型来源和导出步骤见[模型说明](work/psp-studio/docs/model-sources.md)。

```text
work/psp-studio/   三维外观、输入、会话与前端测试
work/psp-runtime/  本机桥接、启动脚本、核心版本清单与测试
docs/             运行说明、架构和实际页面截图
```

## 第三方组件

独立技术实验，与 Sony / PlayStation 无隶属关系。PSP、PlayStation、Sony 标识与原版系统画面属于各自权利人。软件与资源说明见 [THIRD_PARTY.md](THIRD_PARTY.md)。
