# DESIGN.md — Easy Joy 意中人官网的样子

色值和字体都是 2026-12-21 从 `assets/style.css` 读出来的。改之前先看这页，改完同步这页。
上线流程和内容规矩在 `AGENTS.md`；历次改版记录在 `docs/`（`DESIGN_PASS_*.md`、`HOME_REDESIGN.md` 等）。

## 颜色

变量都在 `assets/style.css` 开头的 `:root`。

| 用途 | 色值 | 变量 |
|---|---|---|
| 页面底色（米白） | `#faf6ef` | `--paper` |
| 浅色面板 | `#f0e8dd` | `--soft` |
| 文字 | `#202020` | `--ink` |
| 次要文字 | `#625c56` | `--muted` |
| 细线 | `#dfd6ca` | `--line` |
| 主红（按钮、强调字、小标签） | `#a52a2f` | `--red` / `--accent` |
| 按钮悬停红 | `#802025` | 写在 `.button:hover` |
| 金（焦点框、点缀） | `#d8b879` | `--gold` |
| 招牌黄 | `#f2c230` | `--sign-gold` |

- 整体是红、米白、金。不用黑金配色，不要太亮、太土的颜色。
- Logo 原件的红是 `#AA141C`、棕是 `#391806`（量自 `assets/easy-joy-logo-transparent.png`）。网站主红比它稍柔，是故意的，别混用。
- `README.md` 里「黄色按钮 #febd2d」「Inter」是 2026-10 的旧版说法，以本页为准。

## 字体

- 全站一种字体：Kumbh Sans（`--sans`，标题 `--heading` 也是它）。文件在 `assets/fonts/`，本站自己托管。
- 中文用系统黑体（苹方 / 微软雅黑），标了 `lang="zh"` 的元素自动切换。
- 标题字重 600，字距收紧。正文 17px，手机正文不小于 14px。
- `assets/fonts/` 里还有 Inter 文件，样式里现在没用到。

## Logo 和品牌记号

- 页头 logo：`EASY JOY` + 毛笔字「意中人」，店方给的原件描成矢量，数据在 `lib/logo-wordmark.json`，由 `lib/site.mjs` 的 `logoMark()` 画出来。全站只用这一个。
- 「意中人」书法单独用时：`lib/calligraphy-path.json` 和 `assets/yizhongren-calligraphy.svg`。书法必须是正的，不倾斜、不变形。
- 位图 logo：`assets/easy-joy-logo-transparent.png`（透明底）、`assets/easy-joy-logo.jpg`（白底，只给结构化数据用）。贴在有底色的地方用透明底那张。
- 小狮子印章 `assets/lion-stamp.webp`：不放在页头（`npm run check` 会查）。
- Logo 和书法只用现成文件，不让 AI 重画。

## 图片规矩

- 菜品图在 `assets/images/dishes/`（480 和 960 宽 WebP），对应关系在 `content/media.json`。一张图只配它拍的那道菜。
- 菜单缺图的菜用点单系统自带的菜图，来源记在 `content/menu-source-assets.json`。不用 AI 凭空画菜。
- 门头照用裁好的 `assets/images/home/storefront-sign-*.webp`（保留黄招牌，不带别家广告牌）。
- 同一张环境照别在多个页面重复用。图注写照片里真有的东西。
- 不放别家品牌的招牌、水印。换图时换新文件名。
- 每张图有写清内容的英文 `alt`。

## 文字和图标

- 英文为主，英文大、中文小。
- 箭头、星号、播放键这类符号不直接写字符，用 `lib/icons.mjs` 的内联 SVG（iPhone 会把字符变成彩色 emoji，`npm run check` 会查）。
- 标题不许一个词单独占一行。

## 动效

- 首页有循环品牌字、菜品轮播、整屏图文叠层。轮播每道菜只出现一次。
- 视频的系统控制条在访客按播放前不显示。
- 系统开了「减少动态效果」时动效要停。新加的动效同样要守这条。
