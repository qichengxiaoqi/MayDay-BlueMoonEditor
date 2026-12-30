<div align="center">

# BlueMoon Editor<br>五月天舞台控制台

**给下一次全场大合唱，排一场自己的灯光。**

[![最新版本](https://img.shields.io/github/v/release/qichengxiaoqi/MayDay-BlueMoonEditor?label=Release&color=2563eb&style=flat-square)](https://github.com/qichengxiaoqi/MayDay-BlueMoonEditor/releases/latest)
[![源码可见，仅限非商业使用](https://img.shields.io/badge/Source%20Available-Non--Commercial-0e8578?style=flat-square)](LICENSE.md)
[![Windows、macOS、Linux 及 Web](https://img.shields.io/badge/Platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux%20%C2%B7%20Web-52658e?style=flat-square)](GUIDE.md#选择下载版本)
![仓库近 14 天独立访客](https://raw.githubusercontent.com/qichengxiaoqi/MayDay-BlueMoonEditor/traffic/visitors.svg?v=2 "GitHub Traffic · 截至徽章所示日期的 14 天去重访客，按 UTC 统计")

[**在线试编**](https://qichengxiaoqi.github.io/MayDay-BlueMoonEditor/editor.html)　·　[**产品官网**](https://qichengxiaoqi.github.io/MayDay-BlueMoonEditor/)　·　[**下载桌面版**](https://github.com/qichengxiaoqi/MayDay-BlueMoonEditor/releases/latest)　·　[**图文指南**](GUIDE.md)

<sub>《倔强》演出片段 · 13 秒 · 在下方直接播放，可点音量图标开声 · 含快速灯光变化</sub>

</div>

https://github.com/user-attachments/assets/518a1254-2c3f-4959-a949-362d0b162815

最难忘的几秒，常常是麦克风转向台下的时候。身边的人一起接着唱，回头看，连最后一排的荧光棒也在跟着摇。

BlueMoon Editor 是歌迷为校园晚会、乐队演出和翻唱排练制作的舞台背景视频编辑器。导入自己的音乐，试着在副歌前收暗灯光，等大家唱出第一个字，再让整片蓝海亮起来。

## 把主唱留给现场

**v3.5 · 内置 AI 六轨混音**　排练时保留 15% 原唱，帮你找准进歌的第一拍。正式演出时一键去掉主唱，留下熟悉的和声。主唱、和声、鼓、吉他、贝斯和其他乐器都能独立调节、静音和独听。导出 24 位 WAV，或把伴奏直接放回排好灯光的时间轴。

首次使用点 **分轨混音 → 模型设置**。两份模型约 189.2 MB，运行库约 14.9 MB，**合计约 204.1 MB**。默认国内镜像优先，支持原站、自定义下载源和手动导入。文件缓存在应用或浏览器的 IndexedDB 中，下次自动识别。音乐只在本机处理。长曲建议预留时间，复杂和声可能有串音。

[模型下载清单与国内镜像](GUIDE.md#模型下载清单) · [分轨、试听和导出](GUIDE.md#六轨分离与伴奏制作) · [分轨算法与实现](GUIDE.md#分轨实现)

## 从第一拍到最后一束烟花

| 想做的效果 | 怎么实现 |
| --- | --- |
| 副歌第一拍全场亮灯 | 单独调整四组射灯的灯数、轨道、扫光角度和闪烁节奏。跟着音乐按 **F** 打点，用八轨时间轴剪辑和微调。 |
| 台下整齐挥动的荧光海 | 调整荧光棒的长度、摆幅和双色比例，把换色时间点排在下一句合唱。 |
| 给每首歌设计不同的舞美 | 从蓝月到粉月，自定月球位置、辉光、背景视频与图标。让冷焰火、六色纸花和烟花在不同段落登场。 |
| 一段能带去彩排的视频 | 先循环试播，再导出片段或全曲。支持 16∶9 和 4∶3，素材和工程留在本地。 |

## 同一场大合唱，你会选哪种颜色？

| [星海蓝 · 打开蓝月舞台](https://qichengxiaoqi.github.io/MayDay-BlueMoonEditor/editor.html?tone=blue&at=210) | [樱花粉 · 打开粉月舞台](https://qichengxiaoqi.github.io/MayDay-BlueMoonEditor/editor.html?tone=pink&at=210) |
| :---: | :---: |
| [![蓝月与蓝白荧光棒，四组射灯准备全开](docs/stage-blue.png)](https://qichengxiaoqi.github.io/MayDay-BlueMoonEditor/editor.html?tone=blue&at=210) | [![粉月、粉色光晕和粉白荧光棒](docs/stage-pink.png)](https://qichengxiaoqi.github.io/MayDay-BlueMoonEditor/editor.html?tone=pink&at=210) |

点开上面任一张图，接手《倔强》**4 分 32 秒、108 个灯点**的静音工程。播放头停在 **03:30**。按空格等两秒，看四组灯一起亮起，再点顶部的蓝色或粉色圆点，让月球、光晕和台下的荧光棒一起换色。

也可以直接从 [鼓点变奏](https://qichengxiaoqi.github.io/MayDay-BlueMoonEditor/editor.html?at=179.4) 或 [焰火谢幕](https://qichengxiaoqi.github.io/MayDay-BlueMoonEditor/editor.html?at=240.115) 开始。在线工程只包含舞台编排，不含音乐和歌词。建议用电脑打开。

## 从安装到第一场试灯

1. **下载并解压**　打开 [Releases](https://github.com/qichengxiaoqi/MayDay-BlueMoonEditor/releases/latest)，选对应系统的版本。Intel、AMD 选 x64，Apple 芯片选 ARM64。解压完整目录，Windows 双击 `BlueMoonEditor.exe`，macOS 打开 `BlueMoonEditor.app`，Linux 运行 `./BlueMoonEditor`。也可以[下载离线网页包](https://github.com/qichengxiaoqi/MayDay-BlueMoonEditor/releases/latest/download/BlueMoonEditor-Web.zip)，解压后用 Chrome 或 Edge 打开 `index.html`。
2. **先试一段**　下载版默认打开「星潮」24 秒静音演示。按空格播放，选「左上灯组」并开启镜像联动。拖一下灯轨，看看对面的光束如何跟着移动。
3. **排自己的歌**　点「方案 → 新建空白舞台」，导入自己的音乐。按 **F** 打灯点，双击最下方的荧光棒轨道添加变色点。按 **Ctrl+Z** 撤销。
4. **带去彩排**　用 **I / O** 设定一段范围，点「导出视频」先录 A–B 区间，满意后再导出全曲。用「方案 → 下载工程 JSON」备份编排，原始素材另存。

[图解入门](GUIDE.md#图解入门) · [时间轴与快捷键](GUIDE.md#用时间轴排一段灯光) · [荧光棒配色](GUIDE.md#荧光棒配色) · [视频导出](GUIDE.md#画幅与导出)

## 版权与使用范围

这是歌迷独立制作的**非营利、非官方项目**，与五月天及其经纪、唱片公司无隶属、授权或代言关系。

- **代码**采用[自定义非商业许可](LICENSE.md)。源码可见，允许按许可学习、修改和非商业分享，禁止商用。该许可不属于标准开源许可。
- **五月天相关素材**的词曲、歌词、录音、表演、名称及标志等权利归各自权利人所有。宣传片与封面仅作效果展示，不随代码授权。编辑器默认图案为原创数字 5，演示不含歌曲。
- 发布作品或公开演出前，请自行确认所用素材的授权。权利人如需联系，可通过 [Issues](https://github.com/qichengxiaoqi/MayDay-BlueMoonEditor/issues) 提供作品名称和相关链接，请勿公开个人信息。
