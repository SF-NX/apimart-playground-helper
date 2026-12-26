# APIMart Playground 增强助手

[![Version](https://img.shields.io/badge/version-1.5.0-blue.svg)](./apimart-playground-paste-image.user.js)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

为 [APIMart Playground](https://apimart.ai/playground)（图像 / 视频 / 对话）提供效率增强的油猴（Tampermonkey / Violentmonkey）脚本：支持 **快捷键粘贴上传图片**、**悬停精准替换槽位图片**、**跨模型一键捕获/释放提示词与参考图** 以及 **生成点数自动换算人民币显示**。

---

## 主要功能

### 1. 快捷键直接粘贴上传图片 (`Ctrl+V` / `Cmd+V`)
- 在提示词输入框、参考图输入框或页面任意位置直接按下 `Ctrl+V`（macOS 为 `Cmd+V`），即可将剪贴板中的截图或图片文件直接上传到参考图槽位。
- **悬停精准替换**：多图模型下，将鼠标移动到某个已有图片的参考图输入框上按 `Ctrl+V`，会直接**替换**该槽位的图片，而不是新增槽位；鼠标在其他区域粘贴时则自动填入空闲槽位。
- **多图连续粘贴**：支持一次复制多张图片文件依次自动填入多个参考图槽位。
- **智能过滤**：自动排除多模态模型（如 `nano-banana-3-ext`）中的视频/PDF 上传框，且不影响正常纯文本粘贴。

### 2. 跨模型暂存与一键恢复（解决切换模型清空问题）
- **📸 捕获**：一键捕获当前的提示词（含系统提示词）以及所有已上传的参考图（兼容本地上传、`blob:`/`data:` 预览及外部图片 URL）。
- **📥 释放**：切换到其他模型后点击「释放」，自动填回提示词并按顺序恢复所有参考图片（支持多图模型自动等待新槽位生成）。
- **支持多次释放**：释放后不会自动清除暂存，方便连续切换多个模型横向对比效果；点击 `×` 可手动清空。

### 3. 精致悬浮胶囊 UI
- **自动适配浅色 / 深色主题**，采用圆角毛玻璃胶囊设计与 Lucide 风格线性图标。
- **自由拖拽**：按住胶囊栏任意位置可拖动到页面任意位置，并自动记住位置。
- **贴边自动隐藏**：拖到屏幕左/右边缘即可吸附贴边半隐藏，仅露出一小截边缘指示条（已捕获内容时亮蓝灯提示），鼠标移上去即平滑滑出。

### 4. 生成点数自动换算人民币
- 自动将 Playground 页面中的生成点数（如运行按钮 `≈ 0.12 Credits`、模型列表及选择器副标题中的 `Credits`）实时换算为人民币显示（如 `≈ ¥0.08`）。
- 默认按支付宝充值汇率（`100 Credits ≈ ¥66.89`，即 `1 Credit ≈ ¥0.6689`）换算，并在访问「充值&账单」页面时自动同步最新汇率；鼠标悬停在金额上可查看原始点数。

---

## 安装方式

### 前置准备
在浏览器中安装以下任一脚本管理器扩展：
- [Tampermonkey（篡改猴）](https://www.tampermonkey.net/)
- [Violentmonkey（暴力猴）](https://violentmonkey.github.io/)

### 一键安装
点击下方链接，脚本管理器会自动弹出安装页面，点击 **安装** 即可：

👉 **[点击一键安装脚本](https://raw.githubusercontent.com/SF-NX/apimart-playground-helper/main/apimart-playground-paste-image.user.js)**

### 手动安装
1. 打开脚本管理器 → **添加新脚本**。
2. 复制本仓库中的 [`apimart-playground-paste-image.user.js`](./apimart-playground-paste-image.user.js) 全部内容并保存。
3. 刷新 [https://apimart.ai/playground](https://apimart.ai/playground) 即可使用。

---

## 使用说明

| 操作 | 效果 |
| --- | --- |
| 在页面任意空白处或提示词框按 `Ctrl+V` / `Cmd+V` | 将剪贴板图片上传到下一个空闲参考图槽位 |
| 鼠标悬停在某个已有图片的参考图框上按 `Ctrl+V` / `Cmd+V` | 直接替换该槽位的图片，不新增槽位 |
| 点击悬浮栏 **捕获** | 将当前提示词和全部已上传参考图暂存到内存 |
| 切换模型后点击悬浮栏 **释放** | 自动填回暂存的提示词与所有参考图（可重复释放） |
| 拖动悬浮栏至屏幕左/右边缘 | 自动吸附贴边隐藏，鼠标悬停时滑出 |

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
