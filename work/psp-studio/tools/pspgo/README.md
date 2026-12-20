# PSP go 外壳

网页直接读取 `assets/psp-go.bin`。下列命令仅用于修改模型，均在 `work/psp-studio` 目录运行，使用 Blender 5.3 测试。

## 从现有工程重新导出

```sh
blender -b --factory-startup --python-exit-code 1 --python tools/pspgo/build.py -- --from-blend /path/to/PSP-Go.blend
```

默认覆盖 `assets/psp-go.bin`。可追加 `--asset /path/to/check.bin` 输出副本。随后执行 `npm run build` 将正式资源嵌入页面。

独立交付的 `PSP-Go.blend` 内含网格、矢量字标、材质、相机和灯光。选中根物体 `PSP go  •  1 unit = 1 mm` 后，在自定义属性中调节 `Opening`。0 为闭合，1 为展开。导出器只在内存中将滑盖复位，保留工程文件里的开合状态。

- Blender 单位为毫米，网页单位为厘米。正面朝 +Z，滑盖沿 +Y 移动 35 mm。滑盖带动独立的 `ps` 键。
- `web_group` 标识交互部件，`web_material` 对应网页材质编号。26 为关机屏幕，导出时跳过，网页使用原有显示层。
- 黑白两版共用网格。材质 10 为控制圈，37 为操作面板，38 为后盖胶垫，39 为肩键。SONY 使用 27，黑色屏幕边框上的 PSP 固定使用银色 40。
- 机身公称尺寸为 128 × 69 × 16.5 mm，不含突起。行程、倒角、局部尺寸和印刷位置依据照片估算，背部条码为装饰。

## 从参数重建工程

```sh
blender -b --factory-startup --python-exit-code 1 --python tools/pspgo/build.py -- --marks /path/to/svg-folder --blend /path/to/PSP-Go.blend
```

将 [Sony_logo.svg](https://commons.wikimedia.org/wiki/File:Sony_logo.svg)、[PSP_Logo.svg](https://commons.wikimedia.org/wiki/File:PSP_Logo.svg) 和 [PlayStation_logo.svg](https://commons.wikimedia.org/wiki/File:PlayStation_logo.svg) 放在同一目录。构建时读取曲线并将小字转为网格。原始构建环境为 Windows，使用 Arial 和 Arial Bold，其他平台回退到 Blender 内置字体。重新导出现有工程无需这些外部文件。

字标处理依赖 SVG 路径和控点结构。本版输入的 SHA-256 如下。

```text
F6191BC69F8DF259C86A13DC9582BA9ED2E0101D4452BA3F1D33EC8E907DDDA0  Sony_logo.svg
69169DE8E634FBC7B038BF4CE8A79F3E96862999DFB2C5A973E9A3D36024AA38  PSP_Logo.svg
3830B8EB1536CDC6933A8CAA737FD0CEB23099DAD77D2DF0E5BAE4D993D93427  PlayStation_logo.svg
```

## 实物参照

- [Sony 产品规格](https://www.sony.com/en/SonyInfo/IR/news/8ido18000001tb03-att/PSPgo.pdf)和[使用说明书](https://www.playstation.com/content/dam/global_pdc/en/corporate/support/manuals/psp-docs/psp-n1004-psp-go/PSP-N1004_PSP%20Go_IM%24en.pdf)提供外形尺寸、屏幕参数与各侧按键布局。
- [黑色机型左前方](https://commons.wikimedia.org/wiki/File:PSP-Go-FL-Open.jpg)、[右前方](https://commons.wikimedia.org/wiki/File:PSP-Go-FR-Open.jpg)、[后盖](https://commons.wikimedia.org/wiki/File:Psp_go_black_back.JPG)、[侧面](https://commons.wikimedia.org/wiki/File:PSP_GO_0102_Seitenansicht.jpg)及[白色机型](https://commons.wikimedia.org/wiki/File:White_PSP_Go.jpg)用于核对轮廓、控制圈和印刷位置。
- [iFixit 拆解](https://www.ifixit.com/Teardown/PSP+Go+Teardown/1124)用于核对滑盖背板、螺丝和接口。照片不随网格打包。
