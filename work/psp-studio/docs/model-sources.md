# 机身模型与导出

`assets/` 下的六份压缩网格足以构建离线页面。Blender 工程单独交付，只有修改硬件模型时才需要。网页单位为厘米，Blender 作者单位为毫米。屏幕向 +Z，顶部向 +Y。

| 机型 | 标称尺寸（毫米） | 机身三角面 | 另载光驱三角面 | 可见差异 |
| --- | --- | ---: | ---: | --- |
| 1000 | 170 × 74 × 23 | 383,894 | 101,866 | 圆弧厚背、顶部网孔、下置扬声器、OPEN、红外窗、金属托架 |
| 2000 | 169.4 × 71.4 × 18.6 | 395,265 | 38,119 | 薄背、上置扬声器、左上 PS、右上 SONY、HOME、宽后环 |
| 3000 | 169.4 × 71.4 × 18.6 | 484,784 | 38,119 | 左上 SONY、PS 键、麦克风、窄后环、肩键刻字和 WLAN 拨块浮雕 |
| Go | 128 × 69 × 16.5（闭合） | 233,678 | 无 | 滑动屏幕、双银圈、上下排列的 SELECT 和 START、背部导轨及胶垫 |

数量由导出文件统计，未计网页的 LCD、玻璃、阴影、辅助点击区和铰链。尺寸不含各类凸起。外形和可见机芯按公开资料还原，局部曲面、漆色、印字、58° 仓盖角度和约 35 mm 滑盖行程为视觉估计。标签编号和条码为示意。2000 和 3000 共用一套可见光驱内构。机械操作不会更改原生介质或模拟器型号。

## 重新导出

在 `work/psp-studio` 运行，以下示例使用 Blender 5.3 自带的 Python 和 NumPy。请将示例目录换成实际工程位置。导出命令会写入 `assets`，源工程保持不变。

```sh
blender -b --factory-startup --python-exit-code 1 -P tools/psp1000/export.py -- /models/PSP-1000.blend
blender -b --factory-startup --python-exit-code 1 -P tools/psp2000/export.py -- /models/PSP-2000.blend
blender -b --factory-startup --python-exit-code 1 -P tools/export-3000.py -- /models/PSP-3000.blend
blender -b --factory-startup --python-exit-code 1 -P tools/pspgo/build.py -- --from-blend /models/PSP-Go.blend
npm test
npm run build
```

- 1000 的门轴名含 `Hinge`，2000 的门轴名含 `Rotate X`。在 Blender 中沿局部 X 轴旋转到 −58° 可以查看内部。导出前请使 1000 仓盖闭合、按键复位。
- 3000 的开仓版含独立机芯、铰链和校正位置后的 LED 罩，门轴名含 `Rotate X`，行程与 2000 相同。导出器也接受原始 `PSP-3000-Piano-Black-v2.blend`，会在内存中切开仓口、修整盖体、对齐 LED 罩并补入顶部刻字。网页的共用机芯由 2000 工程导出。
- Go 根对象的 `Opening` 从 0 到 1 控制开合。导出器自动使用闭合位置。参数化生成方式见 [Go 说明](../tools/pspgo/README.md)。
- `tools/console_mesh.py` 按活动部件和材质合批。单批次坐标按包围盒量化到 16 位，法线为有符号归一化 16 位。索引按顶点数选 16 或 32 位。所有分量分别存储差值与字节平面，再用 zlib 压缩。网页只还原坐标和索引，GPU 直接读取压缩精度的法线。
- 静态 LCD 图、摄影棚与相机留在 Blender。可动组名和材质编号由 `blender-console.js` 映射。光驱组 `driveBay` 固定，`driveLiner` 随仓盖。屏幕与 PS 键随 Go 上盖移动。

## 实物依据

- 1000 的外形和按键对照 [Sony 说明书第 20–23 页](https://www.playstation.com/content/dam/global_pdc/en/corporate/support/manuals/psp-docs/JA_PSP-1000-2.7_WEB.pdf#page=20)和[正面实拍](https://commons.wikimedia.org/wiki/File:Sony-PSP-1000-Body.jpg)。光驱和衬板对照 iFixit 的[仓门](https://documents.cdn.ifixit.com/pdf/ifixit/guide_1786_en.pdf#page=10)与[机芯](https://documents.cdn.ifixit.com/pdf/ifixit/guide_1586_en.pdf#page=23)。
- 2000 对照 [Sony 发布规格](https://sonyinteractive.com/en/press-releases/2007/pspplaystationportable-becomes-slimmer-and-lighter/)、[ASCII 产品图](https://ascii.jp/elem/000/000/050/50070/)、[AV Watch 两代对比](https://av.watch.impress.co.jp/docs/20070809/psp.htm)和[PC Watch 拆机](https://pc.watch.impress.co.jp/docs/2007/0913/psp2.htm)。
- 3000 对照 [Sony 发布资料](https://sonyinteractive.com/jp/press-releases/2008/080902b/)、[PC Watch 硬件实拍](https://pc.watch.impress.co.jp/docs/2008/1016/psp.htm)、[黑色机顶细节](https://consolevariations.com/collectibles/sony-psp-3000-piano-black-console)、[3004 实拍](https://commons.wikimedia.org/wiki/File:2015_Konsola_Sony_PSP-3004.jpg)、[iFixit 拆机](https://www.ifixit.com/Teardown/PSP+300x+Teardown/1298)和[仓盖维修图](https://www.ifixit.com/Guide/PSP+300xc+UMD+Door+Replacement/4279)。
- Go 对照 [Sony 发布资料](https://www.sony.com/en/SonyInfo/IR/news/8ido18000001tb03-att/PSPgo.pdf)、[N1004 说明书第 16 页起](https://www.playstation.com/content/dam/global_pdc/en/corporate/support/manuals/psp-docs/psp-n1004-psp-go/PSP-N1004_PSP%20Go_IM%24en.pdf#page=16)、[黑色实拍](https://commons.wikimedia.org/wiki/File:PSP-Go-FL-Open.jpg)、[白色实拍](https://commons.wikimedia.org/wiki/File:White_PSP_Go.jpg)和[iFixit 拆机](https://www.ifixit.com/Teardown/PSP+Go+Teardown/1124)。
