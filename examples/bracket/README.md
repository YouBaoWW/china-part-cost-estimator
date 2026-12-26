# 支架 / Bracket set

两种铣削件，只给尺寸，没有 3D 文件，有交货日期。虚构的例子，不是真实订单。
Two machined parts given by dimensions, with a delivery date. An invented example, not a real order.

在这个文件夹里运行下面的命令，结果就是旁边的 .result.json。
Run the calls in this folder. The results stand beside them as .result.json.

## 01-estimate_cost

`node ../../ruan.mjs estimate_cost 01-estimate_cost.request.json`

**线上平台每套 $139（区间 $66.65 到 $338，整单 $6,971）；工厂每套 $121（区间 $59.61 到 $369，整单 $6,061）。** 50 套，送到美国，走快递。这是按公开价估算的，不是报价；只作参考，不比 AI 自己估得准。

**Online platform $139 per product (range $66.65 to $338, whole order $6,971); factory $121 per product (range $59.61 to $369, whole order $6,061).** 50 products, delivered to the United States by courier. An estimate from published prices, not a quotation; only a reference, no better than the estimate of an AI model.

## 02-plan_schedule

`node ../../ruan.mjs plan_schedule 02-plan_schedule.request.json`

**2027 年 7 月 15 日能赶上。** 2027 年 3 月 1 日开始，通常 2027 年 5 月 16 日到；留 50 天余量是 2027 年 7 月 5 日到。最晚 2027 年 3 月 11 日要开始（带余量）。

**July 15, 2027 can be met.** Starting March 1, 2027, the goods arrive May 16, 2027, or July 5, 2027 with a reserve of 50 days. The latest start is March 11, 2027 with the reserve.
