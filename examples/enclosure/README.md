# 传感器外壳 / Sensor enclosure

规格已确认，带 STEP 文件：算价和排期。虚构的例子，不是真实订单。
A confirmed specification with a STEP file: cost and delivery date. An invented example, not a real order.

在这个文件夹里运行下面的命令，结果就是旁边的 .result.json。
Run the calls in this folder. The results stand beside them as .result.json.

## 01-estimate_cost

`node ../../ruan.mjs estimate_cost 01-estimate_cost.request.json`

**线上平台每套 $17.46（区间 $10.92 到 $23.01，整单 $873）；工厂每套 $19.73（区间 $12.97 到 $26.55，整单 $987）。** 50 套，送到荷兰，走快递。这是按公开价估算的，不是报价；不是整套的价，还缺盖板螺丝。

**Online platform $17.46 per product (range $10.92 to $23.01, whole order $873); factory $19.73 per product (range $12.97 to $26.55, whole order $987).** 50 products, delivered to the Netherlands by courier. An estimate from published prices, not a quotation; not the whole product, no price for Cover screw.

## 02-plan_schedule

`node ../../ruan.mjs plan_schedule 02-plan_schedule.request.json`

**2027 年 6 月 30 日只有一切顺利才赶得上。** 通常 2027 年 6 月 8 日到，但留 72 天余量要到 2027 年 8 月 19 日，晚 50 天。

**June 30, 2027 is met only if nothing goes wrong.** The goods arrive June 8, 2027, but August 19, 2027 with a reserve of 72 days, which is 50 days late.
