# app-download Specification

## Purpose

让访客在 curryxu.com 上找到并下载「我的秘书」：顶部导航的下载入口、说明它能做什么和怎么安装的下载页，以及安装包与网页版两个去处。

## Requirements

### Requirement: 下载入口
页眉的「下载」MUST 展开出「我的秘书」一项，点它进入 /download。展开与收起 MUST 能只用键盘完成，MUST NOT 依赖悬停。

#### Scenario: 从导航进入下载页
- **GIVEN** 视口宽 1280px，访客在 /
- **WHEN** 访客点「下载」，再点「我的秘书」
- **THEN** 地址变为 /download

#### Scenario: 收起
- **GIVEN** 「下载」已展开
- **WHEN** 访客按 Esc 或点击别处
- **THEN** 列表收起，按 Esc 时焦点回到「下载」

### Requirement: 下载页内容
/download MUST 展示「我的秘书」的图标、名称、介绍、系统要求与安装步骤。下载按钮 MUST 固定指向 https://github.com/CurryXuXiaoGang/mysecretary/releases/latest/download/mysecretary.apk，「打开网页版」MUST 指向 https://mysecretary.curryxu.com。页面 MUST NOT 要求登录。

#### Scenario: 两个去处
- **GIVEN** 界面语言为中文
- **WHEN** 访客打开 /download
- **THEN** 「下载 Android 安装包」与「打开网页版」分别指向上述两个地址，页面有 3 个安装步骤

#### Scenario: 标题字号
- **GIVEN** 浏览器根字号为 16px
- **WHEN** 访客分别以 1280px 与 375px 宽的视口打开 /download
- **THEN** 页面标题字号依次为 56px 与 36px，字重 600

#### Scenario: 非 Android 设备
- **GIVEN** 访客用 iPhone 或电脑
- **WHEN** 访客打开 /download
- **THEN** 页面显示「iPhone 和电脑可以用网页版。」，两个按钮仍在
