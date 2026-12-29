---
name: verify
description: Easy Joy 官网（www.easyjoybuffet.com）改完后的验收：一条命令查价格对收银、按钮去向、破图、手机溢出、地址电话营业时间，再自己看手机和电脑两套截图。改了这个仓的任何页面、菜单、图片、样式，报「做完」之前必跑；毛说「验收 / verify / 检查一下网站」也用它。
---

# 验收 Easy Joy 官网

目标：毛不用自己打开网站找错。跑完命令、看过截图，才可以说「做完」。全程只在本机，**不推分支**：推 `live` 就是发布，推 `main` 或别的分支会生成预览网址。

## 1. 跑命令（约 25 秒）

```bash
[ -d node_modules ] || npm ci      # 新开的 worktree 才需要；缺浏览器再跑 npx playwright install chromium webkit
npm run -s verify; echo "退出码 $?"
```

它自己构建、挑空端口起本地服务器、查完关掉。

| 退出码 | 意思 | 你做什么 |
|---|---|---|
| 0 | 全过 | 去第 2 步 |
| 1 | 有新问题，逐条列在「新问题」下 | 先当成这次改动弄坏的，修完重跑 |
| 3 | 没有新问题，只剩登记过、等人定的 | 可以去第 2 步，汇报里写明还剩几个、等谁 |
| 2 | 没跑起来 | 按提示处理，不算查过 |

**不许为了变绿**改检查脚本、往 `known.json` 加行。带 `siteOk` 的登记 = 毛或店里确认官网对、收银待改：照样列出，不影响退出码；没有他们的原话不许标。检查真的判错了，单独说明证据再改。

它查什么：
- 价格（单跑 `node verify/check-prices.mjs`，`LIST=1` 看名单）：现读 MenuSifu。菜单和素食页逐道比线上点单价；$28 / $43 / $19.95 / 双人四人套餐 / 酒水比堂食最近 28 天实收的单价；图片菜单比 `verify/printed-menus.json` 里抄下来的价
- 走一遍（单跑 `node verify/check-walk.mjs`）：22 页 × 4 种屏幕的破图、溢出、404、脚本报错；三百多种按钮的文字和去向；手机、电脑各走一趟并录屏
- 仓里原有的 `npm run check`

改动时要一起动的：
- 菜价在 `content/menu.json`，热门菜在 Popular Items 里还有一份；素食页的价在 `content/vegetarian.json`
- 换了图片菜单、酒水单、午市海报：检查会红。看新图，把价抄进 `verify/printed-menus.json`，再更新 `sha`（`shasum -a 256 <图> | cut -c1-16`）
- 店里改地址、电话、营业时间：`content/restaurant.json` 和 `verify/check-walk.mjs` 的 `FACT` 两处都改

## 2. 自己看截图

命令最后一行印出文件夹（默认 `~/Desktop/01_餐厅客户/020_意中人/10_官网/MM-DD-官网验收/时分/`）。用 Read **逐张打开** `手机-*.png` 和 `电脑-*.png`：

| 走到哪 | 要看到 |
|---|---|
| 首页 | 午市弹窗 $19.95、周一到周五 11 AM–4 PM，能关掉；首屏有大图和订位按钮；$28 Classic / $43 Premium 两行 |
| 菜单 | 店内 $28、$43 两张图清楚；搜小笼包能出来；烧烤的图、菜名、价都在 |
| 点单 | 到了收银系统的 Easy Joy意中人 点单页；电脑下拉里有三个外卖平台 |
| 地址电话营业时间 | 145 Mulberry St、(929) 243-6130、每天 10:00 AM–10:30 PM |

这次改的页面不在里面，就另外截手机和电脑各一张：`npm run preview`（127.0.0.1:4173），看完关掉。改了设计或版式，再按全局 skill `verify` 的「网站」那行跑 `phone-check` 和 `design-critic`。

## 3. 汇报

写：退出码、新问题几个、老问题还剩几个等谁、截图文件夹、下面没查到的。截图录屏留着当证据。

## 查不到的（汇报时照实说）

- 模拟的手机，不是真 iPhone
- 打烊时跑，Uber Eats 只能认出是本店；停没停单要在 11:30–21:00 再单跑一次 `node verify/check-walk.mjs`。Yelp、TripAdvisor、Uber 都由主仓 `tools/site_truth.py` 去看，别用这台 Mac 连着开 Yelp
- 最近 28 天没卖出过的酒，对的是收银里的标价，不是实收；剩菜 $13.99/磅在收银里没有品项；整本 PDF 只认指纹，不逐价读
- 时段（$28 周一到周五 12–5 PM 等）收银里没有，对的是写死的规矩
- 收银标「卖完」、收银在卖但官网没列的菜，只提醒，不算错

## 出现「没核实」时:先去看,不许原样交出去

1. 单跑一次那条命令;多半是对方临时没应答
2. 还不行,用 Orca 浏览器(skill `orca-browser`)自己打开那一页,截图存进证据文件夹。Uber Eats 在 Orca 里也要人机验证,改看 Uber 商家后台的门店列表和当天订单(只读)
3. 两条路都看不到,才写「核实不了」,并写清试过哪两条、差哪一步

## 出毛病时

- 「营业时间 | … 和 Google 商家页对不上」:先问店里哪个对,再改

- 「403 Forbidden」或「点单按钮过去不是店里的点单页」：多半是短时间跑太多次被收银网站限流（2026-12-29 十五分钟内跑了八九次就碰到）。等几分钟再跑，别连着重试；一次改动攒在一起跑一次
- 「收银系统没能现读」：价格就是没查过，不拿旧价顶替。单跑 `python3 ~/Desktop/CC-Max-2026/restaurant/easyjoy-020-verify/read_pos.py | head -c 300` 看报错；登录用的是主仓 `restaurant/menusifu-tools/cloud_report.py`
- 「堂食单里找不到『hotpot lunch』」这类：先查是 28 天没卖、改名还是停卖，再动脚本
- 正本读取脚本和 `known.json` 在主仓 `restaurant/easyjoy-020-verify/`。本仓是公开的，别把它们抄进来
- 上线后只对线上跑一遍，别连跑：`VERIFY_BASE=https://www.easyjoybuffet.com node verify/check-walk.mjs`
