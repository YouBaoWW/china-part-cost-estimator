# 台灯 / Desk lamp

只有五句话的想法。大部分事实都缺：算价只说缺什么，不给价；日期可以先排。虚构的例子，不是真实订单。
A first idea in five sentences. Most facts are missing: the cost estimate names what is missing and gives no price, and the schedule can already be made. An invented example, not a real order.

在这个文件夹里运行下面的命令，结果就是旁边的 .result.json。
Run the calls in this folder. The results stand beside them as .result.json.

## 01-estimate_cost

`node ../../ruan.mjs estimate_cost 01-estimate_cost.request.json`

**没有算。输入有 2 处要改。**

**No result. 2 entries have to be corrected.**

这一步故意报错。底座没写工艺，灯罩没有尺寸。工具只说缺什么，不给价。
This call fails on purpose. The base has no process and the shade has no size. The tool names the missing facts and gives no price.

## 02-plan_schedule

`node ../../ruan.mjs plan_schedule 02-plan_schedule.request.json`

**按这份计划赶不上 2027 年 5 月 10 日。** 2027 年 1 月 4 日开始，通常要到 2027 年 6 月 14 日，晚 35 天；留 77 天余量是 2027 年 8 月 30 日。要赶上，本该最晚 2026 年 11 月 24 日开始，带余量是 2026 年 9 月 29 日。

**May 10, 2027 cannot be met with this plan.** Starting January 4, 2027, the goods arrive June 14, 2027, 35 days late, or August 30, 2027 with a reserve of 77 days. The start would have been November 24, 2026 at the latest, or September 29, 2026 with the reserve.
