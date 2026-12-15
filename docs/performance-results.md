# Performance lab

Chrome 158.0.8127.108 · AMD Radeon(TM) Graphics · 31.0.12044.3

Viewport in CSS pixels · 1920×1080

The report pools positive frame intervals within each row. FPS uses the reciprocal of the mean interval in seconds. Median FPS uses the reciprocal of the median interval. The 1% low uses the reciprocal of the mean of the slowest 1% of intervals, rounding the sample count up. With 100 frames or fewer, that is a single frame. Percentiles and medians use nearest rank.

Buffer dimensions show the smallest and largest rendered sizes. CPU and environment update times are means in milliseconds. CPU includes the environment update. Calls and triangles are medians across submitted passes. A dash indicates unavailable data.

## Pad comparison

Each matrix run requests 50 frames after a 15-frame warmup. Background placement may still be active. The matrix uses the tier’s capped buffer size with adaptive reductions disabled.

| Build and tier | Runs | Frames | Buffer | FPS | Median | 1% low | Mean ms | p95 | p99 | CPU | Env | Calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p2 webgpu low | 3 | 150 | 1333×750 | 57.68 | 59.88 | 19.47 | 17.34 | 23.90 | 44.70 | 6.35 | 0.04 | 149 | 1388056 |
| p2 webgpu medium | 3 | 150 | 1788×1006 | 10.29 | 10.63 | 6.08 | 97.17 | 141.70 | 161.30 | 74.52 | 23.38 | 327 | 2422299 |
| p2 webgpu high | 3 | 150 | 1920×1080 | 7.34 | 7.82 | 4.61 | 136.22 | 194.30 | 216.60 | 133.77 | 66.68 | 441 | 3639580 |
| p2 webgl2 high | 3 | 150 | 1920×1080 | 8.13 | 8.69 | 4.75 | 122.98 | 172.10 | 202.40 | 121.65 | 50.73 | 441 | 3639580 |
| p2 webgpu ultra | 3 | 150 | 1920×1080 | 4.91 | 4.96 | 2.80 | 203.82 | 268.00 | 356.00 | 202.46 | 89.17 | 599 | 7683416 |
| p25 webgpu low | 3 | 150 | 1333×750 | 59.97 | 59.88 | 43.48 | 16.68 | 19.90 | 21.50 | 5.05 | 0.05 | 147 | 783920 |
| p25 webgpu medium | 3 | 150 | 1788×1006 | 45.60 | 52.63 | 18.73 | 21.93 | 40.20 | 49.10 | 15.46 | 5.44 | 217 | 1141551 |
| p25 webgpu high | 3 | 150 | 1920×1080 | 36.28 | 42.74 | 13.99 | 27.56 | 55.30 | 65.10 | 16.00 | 3.58 | 262 | 1245213 |
| p25 webgl2 high | 3 | 150 | 1920×1080 | 44.75 | 49.26 | 11.18 | 22.35 | 26.90 | 85.80 | 13.55 | 0.09 | 262 | 1245213 |
| p25 webgpu ultra | 3 | 150 | 1920×1080 | 20.93 | 21.88 | 9.93 | 47.77 | 85.80 | 94.60 | 31.20 | 13.76 | 307 | 1399436 |

## Pad memory and repeatability

Medians use Three.js resource estimates and browser JS heap samples. Renderer totals include textures. Peak JS covers the sampled pad frames.

| Build and tier | Renderer MiB | Texture MiB | JS MiB | Peak JS MiB | Geometries | Textures | Programs | FPS by run |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p2 webgpu low | 656.4 | 633.1 | 142.3 | 148.2 | 141 | 40 | 61 | 60.00 / 56.50 / 56.68 |
| p2 webgpu medium | 931.1 | 867.0 | 254.9 | 296.7 | 209 | 81 | 130 | 10.65 / 11.45 / 9.07 |
| p2 webgpu high | 988.7 | 898.3 | 351.5 | 387.2 | 235 | 82 | 173 | 6.49 / 8.69 / 7.17 |
| p2 webgl2 high | 988.8 | 898.3 | 334.8 | 416.4 | 235 | 82 | 173 | 8.24 / 7.67 / 8.53 |
| p2 webgpu ultra | 1150.3 | 1015.9 | 431.3 | 520.9 | 270 | 87 | 175 | 4.59 / 4.97 / 5.20 |
| p25 webgpu low | 231.4 | 210.4 | 103.0 | 124.6 | 130 | 41 | 58 | 60.02 / 59.85 / 60.03 |
| p25 webgpu medium | 436.0 | 395.0 | 227.8 | 247.6 | 193 | 74 | 111 | 38.05 / 48.74 / 52.66 |
| p25 webgpu high | 666.8 | 620.1 | 243.6 | 266.8 | 214 | 74 | 167 | 37.18 / 40.67 / 32.05 |
| p25 webgl2 high | 667.5 | 620.1 | 342.3 | 379.8 | 221 | 74 | 167 | 49.17 / 47.48 / 39.00 |
| p25 webgpu ultra | 1014.0 | 956.6 | 290.9 | 314.5 | 261 | 95 | 196 | 22.79 / 20.86 / 19.42 |

## Delivery times

Seconds from navigation. Load and early use 50 Mbps with 40 ms latency. Slow uses 8 Mbps with 120 ms latency. Failed blocks selected optional assets. Notices count recorded warnings and errors. Warm times come from a second navigation in the same page. Request interception in the failed test disables HTTP caching.

| Run | UI mark | Menu | Workshop | First frame | Pad | Ready | Warm first | Warm menu | Warm pad | Notices |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p2 webgpu high load 0 | — | 8.63 | — | 3.64 | 16.26 | 17.55 | 3.79 | 5.47 | 8.25 | 0 |
| p2 webgpu high load 1 | — | 7.33 | — | 3.42 | 15.38 | 15.73 | 3.96 | 7.55 | 15.60 | 0 |
| p2 webgpu high load 2 | — | 6.93 | — | 3.41 | 15.07 | 15.68 | 4.11 | 5.58 | 12.92 | 0 |
| p25 webgpu high load 0 | 1.13 | 5.49 | — | 3.63 | 6.90 | 13.72 | 2.68 | 6.51 | 10.09 | 0 |
| p25 webgpu high load 1 | 1.05 | 3.21 | — | 2.83 | 6.05 | 12.83 | 2.64 | 6.15 | 9.58 | 0 |
| p25 webgpu high load 2 | 1.06 | 5.40 | — | 3.02 | 6.63 | 13.36 | 2.48 | 5.83 | 9.45 | 0 |
| p25 webgpu high -scheduled load 0 | 1.20 | 5.49 | — | 3.65 | 6.77 | 18.11 | 2.67 | 4.42 | 5.36 | 0 |
| p25 webgpu high -scheduled load 1 | 1.20 | 4.74 | — | 3.01 | 5.66 | 18.12 | 2.66 | 4.41 | 5.45 | 0 |
| p25 webgpu high -scheduled load 2 | 1.01 | 4.94 | — | 2.92 | 5.86 | 17.25 | 2.99 | 4.62 | 5.88 | 0 |
| p25 webgpu high early 0 | 1.05 | 2.14 | 2.54 | 3.81 | 4.21 | — | — | — | — | 0 |
| p25 webgpu high early 1 | 1.00 | 1.33 | 1.80 | 2.97 | 3.40 | — | — | — | — | 0 |
| p25 webgpu high early 2 | 1.05 | 1.43 | 1.87 | 3.02 | 3.41 | — | — | — | — | 0 |
| p25 webgpu high -scheduled early 0 | 1.04 | 1.89 | 2.32 | 3.54 | 3.92 | — | — | — | — | 0 |
| p25 webgpu high -scheduled early 1 | 1.03 | 1.36 | 1.77 | 2.97 | 3.41 | — | — | — | — | 0 |
| p25 webgpu high -scheduled early 2 | 1.03 | 1.48 | 1.83 | 3.00 | 3.37 | — | — | — | — | 0 |
| p25 webgpu medium slow 0 | 4.27 | 7.57 | — | 6.13 | 8.49 | 49.53 | 5.32 | 8.47 | 10.68 | 0 |
| p25 webgpu high failed 0 | 1.14 | 6.31 | — | 3.43 | 8.24 | 8.58 | 2.74 | 5.47 | 6.12 | 52 |

The UI mark precedes paint. Early waits for visible menu and workshop buttons. Other delivery runs wait for a rendered frame and removal of the loading panel before entering the workshop. First frame records the start of the first rendered update. Pad is the observed interactive checkpoint. Ready follows the environment wait, network idle and a 300 ms delay.

## Resource transfer

Cumulative Resource Timing transferSize in bytes at each checkpoint, including reported headers and excluding the navigation document. Warm counts start at the second navigation.

| Run | Menu B | Pad B | Ready B | Warm menu B | Warm pad B | Ready entries |
| --- | --- | --- | --- | --- | --- | --- |
| p2 webgpu high load 0 | 42651195 | 67474037 | 67474037 | 13741362 | 29018640 | 46 |
| p2 webgpu high load 1 | 27497054 | 67474037 | 67474037 | 21087452 | 42308748 | 46 |
| p2 webgpu high load 2 | 27497054 | 67474037 | 67474037 | 7197180 | 35584424 | 46 |
| p25 webgpu high load 0 | 4224372 | 13573283 | 50808906 | 0 | 0 | 47 |
| p25 webgpu high load 1 | 4123535 | 13100752 | 50808906 | 0 | 0 | 47 |
| p25 webgpu high load 2 | 5789886 | 13100752 | 50808906 | 0 | 0 | 47 |
| p25 webgpu high -scheduled load 0 | 4246812 | 8659661 | 50809046 | 0 | 0 | 47 |
| p25 webgpu high -scheduled load 1 | 4246812 | 5007793 | 50809046 | 0 | 0 | 47 |
| p25 webgpu high -scheduled load 2 | 4246812 | 5007793 | 50809046 | 0 | 0 | 47 |
| p25 webgpu high early 0 | — | 4123535 | — | — | — | — |
| p25 webgpu high early 1 | — | 4123535 | — | — | — | — |
| p25 webgpu high early 2 | — | 4123535 | — | — | — | — |
| p25 webgpu high -scheduled early 0 | — | 4123675 | — | — | — | — |
| p25 webgpu high -scheduled early 1 | — | 4123675 | — | — | — | — |
| p25 webgpu high -scheduled early 2 | — | 4123675 | — | — | — | — |
| p25 webgpu medium slow 0 | 4224372 | 4224372 | 43933300 | 4405400 | 4405400 | 48 |
| p25 webgpu high failed 0 | 12730085 | 19245364 | 19245364 | 12730085 | 19245364 | 48 |

## Startup through the pad

Each column is the median of the available cold runs. Warmup measures elapsed time between shader markers. Pipeline and bitmap counts cover instrumented WebGPU pipeline creation and createImageBitmap. Long task durations cover the entire navigation through the pad.

| Build and test | Runs | First s | Pad s | Warmup ms | Pipelines | Bitmaps | Max bitmap ms | Long tasks | Total ms | Longest ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p2 webgpu low matrix | 3 | 2.92 | 6.52 | 1838 | 38 | 19 | 1536 | 13 | 4516 | 1523 |
| p2 webgpu medium matrix | 3 | 3.63 | 12.88 | 2721 | 97 | 66 | 2250 | 42 | 8704 | 2272 |
| p2 webgpu high matrix | 3 | 3.44 | 15.14 | 2489 | 136 | 66 | 2072 | 40 | 10508 | 1781 |
| p2 webgl2 high matrix | 3 | 3.09 | 15.98 | 1923 | — | 66 | 5092 | 40 | 14334 | 4913 |
| p2 webgpu ultra matrix | 3 | 3.93 | 21.67 | 2829 | 137 | 66 | 928 | 44 | 14368 | 2560 |
| p25 webgpu low matrix | 3 | 1.56 | 3.45 | 639 | 37 | 55 | 527 | 11 | 1587 | 450 |
| p25 webgpu medium matrix | 3 | 2.41 | 7.19 | 1537 | 86 | 67 | 810 | 22 | 2801 | 658 |
| p25 webgpu high matrix | 3 | 2.91 | 9.67 | 2021 | 147 | 67 | 571 | 22 | 3995 | 1358 |
| p25 webgl2 high matrix | 3 | 1.78 | 8.64 | 861 | — | 63 | 3437 | 27 | 6921 | 1288 |
| p25 webgpu ultra matrix | 3 | 3.23 | 12.39 | 2255 | 171 | 67 | 567 | 26 | 5590 | 1822 |
| p2 webgpu high load | 3 | 3.42 | 15.38 | 2053 | 151 | 66 | 1577 | 27 | 7136 | 1169 |
| p25 webgpu high load | 3 | 3.02 | 6.63 | 1917 | 55 | 22 | 407 | 12 | 1681 | 334 |
| p25 webgpu high -scheduled load | 3 | 3.01 | 5.86 | 1884 | 55 | 19 | 146 | 9 | 1244 | 306 |
| p25 webgpu high early | 3 | 3.02 | 3.41 | 1915 | 53 | 19 | 157 | 7 | 981 | 346 |
| p25 webgpu high -scheduled early | 3 | 3.00 | 3.41 | 1924 | 53 | 19 | 163 | 6 | 932 | 334 |
| p25 webgpu medium slow | 1 | 6.13 | 8.49 | 1830 | 45 | 19 | 39 | 8 | 1064 | 311 |
| p25 webgpu high failed | 1 | 3.43 | 8.24 | 2248 | 66 | 19 | 143 | 12 | 2947 | 927 |

## Scene tour

The menu has a frame cap. Named viewpoints use fixed poses. A retry marked “round” comes from a separate capture at the same tier, viewport and backend.

| Build and tier | Scene | Frames | Buffer | FPS | Median | 1% low | Mean ms | p95 | p99 | CPU | Env | Calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p2 webgpu high | menu | 21 | 1920×1080 | 8.83 | 8.69 | 6.63 | 113.21 | 134.00 | 150.80 | 27.21 | 2.04 | 485 | 4417340 |
| p2 webgpu high | workshop | 24 | 1920×1080 | 10.31 | 10.28 | 8.01 | 97.01 | 123.00 | 124.90 | 94.06 | 44.33 | 404 | 3220673 |
| p2 webgpu high | pad | 30 | 1920×1080 | 8.21 | 8.17 | 6.41 | 121.86 | 147.60 | 155.90 | 120.24 | 62.50 | 441 | 3639580 |
| p2 webgpu high | woodland | 20 | 1920×1080 | 6.33 | 6.91 | 4.48 | 158.04 | 197.20 | 223.40 | 31.10 | 0.09 | 766 | 13606720 |
| p2 webgpu high | village | 20 | 1920×1080 | 10.14 | 10.57 | 6.21 | 98.63 | 145.40 | 161.10 | 21.43 | 0.08 | 493 | 8626549 |
| p2 webgpu high | aerial | 20 | 1920×1080 | 13.83 | 14.95 | 7.79 | 72.32 | 109.90 | 128.40 | 12.88 | 0.09 | 195 | 1235055 |
| p2 webgpu high | return | 10 | 1920×1080 | 11.29 | 10.82 | 8.31 | 88.56 | 120.30 | 120.30 | 20.18 | 0.08 | 441 | 3640780 |
| p2 webgpu high | ignition | 8 | 1920×1080 | 6.59 | 8.80 | 3.93 | 151.74 | 254.20 | 254.20 | 42.06 | 5.24 | 448 | 3653229 |
| p2 webgpu high | flight | 32 | 1536×864–1920×1080 | 8.92 | 11.33 | 1.53 | 112.15 | 289.70 | 655.30 | 46.48 | 12.84 | 388 | 3428939 |
| p2 webgpu high | impact | 5 | 1920×1080 | 8.57 | 15.67 | 4.11 | 116.70 | 243.30 | 243.30 | 23.66 | 3.58 | 290 | 2714931 |
| p2 webgpu high | smoke | 50 | 1920×1080 | 7.21 | 7.44 | 4.36 | 138.68 | 194.20 | 229.40 | 18.95 | 0.08 | 290 | 2714921 |
| p2 webgpu high | replay | 16 | 1920×1080 | 10.33 | 11.96 | 5.59 | 96.76 | 178.80 | 178.80 | 27.97 | 3.73 | 374 | 3285962 |
| p2 webgpu high (round) | retry | 15 | 1920×1080 | 9.41 | 10.08 | 4.43 | 106.27 | 225.80 | 225.80 | 23.03 | 0.05 | 441 | 3640780 |
| p25 webgpu high | menu | 21 | 1920×1080 | 20.01 | 20.00 | 19.72 | 49.98 | 50.50 | 50.70 | 8.23 | 3.57 | 167 | 679375 |
| p25 webgpu high | workshop | 24 | 1920×1080 | 40.05 | 48.31 | 22.99 | 24.97 | 42.30 | 43.50 | 21.02 | 11.81 | 178 | 749024 |
| p25 webgpu high | pad | 30 | 1728×972–1920×1080 | 41.44 | 52.36 | 21.37 | 24.13 | 43.60 | 46.80 | 11.48 | 0.08 | 262 | 1244233 |
| p25 webgpu high | woodland | 20 | 1728×972 | 27.84 | 30.03 | 16.37 | 35.92 | 56.10 | 61.10 | 11.26 | 0.06 | 249 | 1915518 |
| p25 webgpu high | village | 20 | 1728×972 | 46.97 | 49.02 | 28.17 | 21.29 | 35.30 | 35.50 | 9.30 | 0.10 | 175 | 2127264 |
| p25 webgpu high | aerial | 20 | 1728×972 | 52.27 | 60.61 | 27.55 | 19.13 | 34.10 | 36.30 | 13.54 | 7.38 | 156 | 690851 |
| p25 webgpu high | return | 10 | 1728×972 | 50.00 | 57.14 | 28.90 | 20.00 | 34.60 | 34.60 | 9.12 | 0.06 | 262 | 1245213 |
| p25 webgpu high | ignition | 32 | 1536×864 | 45.97 | 52.08 | 25.51 | 21.75 | 37.20 | 39.20 | 16.39 | 2.57 | 361 | 1517713 |
| p25 webgpu high | flight | 95 | 1536×864 | 39.90 | 50.76 | 13.00 | 25.06 | 52.40 | 76.90 | 18.64 | 5.07 | 324 | 1337417 |
| p25 webgpu high | impact | 16 | 1536×864 | 40.44 | 46.30 | 21.55 | 24.72 | 46.40 | 46.40 | 12.57 | 1.42 | 185 | 881167 |
| p25 webgpu high | smoke | 92 | 1536×864–1920×1080 | 34.77 | 37.88 | 7.73 | 28.76 | 49.90 | 129.40 | 9.52 | 0.09 | 185 | 880605 |
| p25 webgpu high | replay | 16 | 1920×1080 | 29.93 | 38.31 | 8.58 | 33.41 | 116.60 | 116.60 | 20.36 | 3.16 | 323 | 1339024 |
| p25 webgpu high | retry | 15 | 1920×1080 | 36.73 | 44.25 | 14.22 | 27.23 | 70.30 | 70.30 | 10.05 | 0.07 | 262 | 1245213 |

## Recorded round

| Build and tier | Scene | Frames | Buffer | FPS | Median | 1% low | Mean ms | p95 | p99 | CPU | Env | Calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p2 webgpu high | pad | 30 | 1920×1080 | 7.80 | 8.06 | 3.69 | 128.19 | 171.80 | 271.10 | 126.67 | 59.09 | 441 | 3639580 |
| p2 webgpu high | ignition | 8 | 1728×972–1920×1080 | 7.05 | 7.35 | 5.54 | 141.94 | 180.60 | 180.60 | 156.49 | 65.49 | 448 | 3641346 |
| p2 webgpu high | flight | 30 | 1344×756–1728×972 | 8.12 | 8.01 | 3.24 | 123.12 | 191.90 | 308.30 | 108.84 | 53.54 | 388 | 3423333 |
| p2 webgpu high | impact | 3 | 1920×1080 | 7.20 | 14.90 | 3.53 | 138.83 | 283.00 | 283.00 | 46.73 | 10.03 | 296 | 2727977 |
| p2 webgpu high | smoke | 51 | 1920×1080 | 7.29 | 7.99 | 2.33 | 137.17 | 200.90 | 429.00 | 18.87 | 0.07 | 296 | 2728119 |
| p2 webgpu high | replay | 16 | 1920×1080 | 11.38 | 11.82 | 7.98 | 87.91 | 125.30 | 125.30 | 28.89 | 5.65 | 359 | 3274904 |
| p2 webgpu high | retry | 15 | 1920×1080 | 9.41 | 10.08 | 4.43 | 106.27 | 225.80 | 225.80 | 23.03 | 0.05 | 441 | 3640780 |

## Particle visibility test

| Build and tier | Scene | Frames | Buffer | FPS | Median | 1% low | Mean ms | p95 | p99 | CPU | Env | Calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p25 webgpu high | pad | 30 | 1728×972–1920×1080 | 40.81 | 48.78 | 17.12 | 24.51 | 49.30 | 58.40 | 18.02 | 5.92 | 262 | 1245213 |
| p25 webgpu high | ignition | 22 | 1728×972 | 4.02 | 47.62 | 0.21 | 248.83 | 91.90 | 4857.80 | 19.32 | 5.27 | 359 | 1518659 |
| p25 webgpu high | flight | 87 | 1536×864–1728×972 | 34.43 | 50.51 | 3.77 | 29.04 | 64.00 | 265.50 | 18.82 | 5.91 | 322 | 1330844 |
| p25 webgpu high | impact | 19 | 1536×864 | 44.51 | 52.63 | 20.45 | 22.47 | 48.90 | 48.90 | 10.58 | 1.23 | 181 | 880239 |
| p25 webgpu high | smoke | 101 | 1536×864–1920×1080 | 44.05 | 44.84 | 12.29 | 22.70 | 33.50 | 71.10 | 9.29 | 0.08 | 181 | 880239 |
| p25 webgpu high | retry | 15 | 1920×1080 | 37.67 | 37.17 | 22.27 | 26.55 | 44.90 | 44.90 | 10.20 | 0.09 | 262 | 1245213 |

## Repeated rounds

Timing covers the recorded run through results. Resource counts and browser heap samples come from the end of the retry window. CDP reports a separate heap measurement after retry.

| Run | Round | Frames | Buffer | FPS | p95 ms | Renderer MiB | Texture MiB | JS MiB | CDP JS MiB | Geometries | Textures | Programs | DOM nodes | Listeners |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p25 webgpu medium stability 0 | 1 | 287 | 1431×804–1788×1006 | 46.53 | 39.60 | 438.0 | 395.0 | 240.0 | 64.6 | 204 | 74 | 111 | 402 | 110 |
| p25 webgpu medium stability 0 | 2 | 273 | 1431×804–1788×1006 | 45.40 | 39.70 | 438.0 | 395.0 | 244.8 | 69.2 | 205 | 74 | 113 | 601 | 157 |
| p25 webgpu medium stability 0 | 3 | 287 | 1431×804–1788×1006 | 47.49 | 35.30 | 438.0 | 395.0 | 243.4 | 67.6 | 205 | 74 | 113 | 800 | 204 |
| p25 webgpu medium stability 0 | 4 | 284 | 1431×804–1788×1006 | 46.84 | 35.00 | 438.6 | 395.0 | 241.8 | 65.8 | 205 | 74 | 113 | 996 | 251 |
| p25 webgpu medium stability 0 | 5 | 276 | 1431×804–1788×1006 | 45.52 | 37.60 | 438.6 | 395.0 | 263.7 | 87.6 | 205 | 74 | 113 | 1192 | 298 |
| p25 webgpu medium stability 0 | 6 | 273 | 1431×804–1788×1006 | 45.42 | 38.60 | 438.6 | 395.0 | 259.9 | 83.7 | 205 | 74 | 113 | 1388 | 345 |
| p25 webgpu medium stability 0 | 7 | 274 | 1431×804–1788×1006 | 45.39 | 39.00 | 438.6 | 395.0 | 251.5 | 75.1 | 205 | 74 | 113 | 1584 | 392 |
| p25 webgpu medium stability 0 | 8 | 262 | 1431×804–1788×1006 | 43.28 | 41.80 | 438.6 | 395.0 | 270.5 | 93.8 | 205 | 74 | 113 | 1780 | 439 |
| p25 webgpu medium stability 0 | 9 | 274 | 1431×804–1788×1006 | 45.51 | 38.80 | 438.6 | 395.0 | 265.6 | 88.7 | 205 | 74 | 113 | 1976 | 486 |
| p25 webgpu medium stability 0 | 10 | 283 | 1431×804–1788×1006 | 46.68 | 36.80 | 438.6 | 395.0 | 225.3 | 48.3 | 205 | 74 | 113 | 257 | 72 |

## Repeated rounds by phase

Includes every saved round, with phases taken from individual frame records.

| Build and tier | Scene | Frames | Buffer | FPS | Median | 1% low | Mean ms | p95 | p99 | CPU | Env | Calls | Triangles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p25 webgpu medium stability 0 | ignition | 312 | 1609×905–1788×1006 | 44.72 | 52.08 | 14.45 | 22.36 | 41.40 | 59.90 | 12.55 | 1.51 | 311 | 1527251 |
| p25 webgpu medium stability 0 | flight | 1179 | 1431×804–1609×905 | 49.89 | 58.14 | 19.62 | 20.04 | 35.30 | 45.50 | 13.29 | 2.52 | 267 | 1339895 |
| p25 webgpu medium stability 0 | impact | 170 | 1431×804–1609×905 | 43.72 | 49.02 | 18.35 | 22.87 | 40.10 | 45.40 | 8.45 | 0.76 | 148 | 770462 |
| p25 webgpu medium stability 0 | smoke | 1111 | 1431×804–1788×1006 | 42.71 | 45.45 | 10.66 | 23.41 | 40.30 | 75.30 | 7.28 | 0.04 | 148 | 770188 |

## Trace events

Each event group shows count, summed duration and longest duration in milliseconds across the whole trace. Events can overlap. GC counts use top-level MinorGC and MajorGC entries. Incremental marking appears separately.

| Run | Minor GC | ms | Max | Major GC | ms | Max | Incremental | ms | Max | Image decode | ms | Max | Long tasks | Longest ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p25 webgpu medium stability 0 | 167 | 213.8 | 6.0 | 11 | 82.1 | 16.5 | 251 | 55.7 | 1.2 | 0 | 0.0 | — | 27 | 726 |

## Isolated rendering experiments

The initial pad updates normally. Subsequent windows hold the scene and vary the named feature. GPU shows the median positive timestamp reading in milliseconds. Asynchronous readings can repeat across frames. The last column counts unusually long frame intervals.

| Run | Window | Frames | Buffer | FPS | Mean ms | p95 | CPU | GPU | Unique GPU | Calls | Triangles | ≥750 ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| p2 webgpu high b 0 | pad | 30 | 1920×1080 | 10.45 | 95.74 | 130.90 | 22.78 | 83.03 | 7 | 441 | 3645209 | 0 |
| p2 webgpu high b 0 | control | 18 | 1920×1080 | 11.01 | 90.80 | 100.30 | 18.66 | 82.51 | 5 | 441 | 3645209 | 0 |
| p2 webgpu high b 0 | buildings | 18 | 1920×1080 | 9.91 | 100.93 | 170.30 | 18.97 | 88.21 | 5 | 365 | 2819685 | 0 |
| p2 webgpu high b 0 | vegetation | 18 | 1920×1080 | 9.89 | 101.11 | 127.40 | 15.48 | 71.76 | 5 | 276 | 1663148 | 0 |
| p2 webgpu high b 0 | backdrop | 18 | 1920×1080 | 11.10 | 90.11 | 141.10 | 19.24 | 80.94 | 5 | 439 | 3317517 | 0 |
| p2 webgpu high b 0 | fog | 18 | 1920×1080 | 9.90 | 101.03 | 119.40 | 22.54 | 92.14 | 4 | 441 | 3645209 | 0 |
| p2 webgpu high b 0 | post | 18 | 1920×1080 | 9.25 | 108.05 | 203.60 | 19.33 | 92.34 | 4 | 429 | 3645197 | 0 |
| p2 webgpu high b 0 | restore | 18 | 1920×1080 | 10.03 | 99.73 | 155.30 | 22.82 | 94.50 | 5 | 441 | 3645209 | 0 |
| p2 webgpu high 0 | pad | 30 | 1920×1080 | 7.76 | 128.84 | 186.00 | 124.14 | 98.89 | 10 | 441 | 3639580 | 0 |
| p2 webgpu high 0 | control | 18 | 1920×1080 | 9.77 | 102.41 | 120.30 | 19.77 | 96.34 | 5 | 441 | 3639580 | 0 |
| p2 webgpu high 0 | shadows | 18 | 1920×1080 | 9.28 | 107.75 | 188.00 | 14.67 | 96.80 | 4 | 283 | 2763262 | 0 |
| p2 webgpu high 0 | trees | 18 | 1920×1080 | 9.54 | 104.82 | 120.20 | 16.41 | 90.77 | 4 | 323 | 2765599 | 0 |
| p2 webgpu high 0 | grass | 18 | 1920×1080 | 9.79 | 102.17 | 138.80 | 17.87 | 92.47 | 4 | 398 | 2913210 | 0 |
| p2 webgpu high 0 | verge | 18 | 1920×1080 | 10.11 | 98.87 | 117.50 | 20.52 | 86.77 | 4 | 437 | 3263499 | 0 |
| p2 webgpu high 0 | terrain | 18 | 1920×1080 | 20.38 | 49.07 | 60.30 | 16.68 | 43.52 | 4 | 394 | 3626420 | 0 |
| p2 webgpu high 0 | water | 18 | 1920×1080 | 8.86 | 112.82 | 140.50 | 22.94 | 117.57 | 4 | 440 | 3639578 | 0 |
| p2 webgpu high 0 | range | 18 | 1920×1080 | 8.13 | 122.97 | 194.70 | 19.41 | 119.21 | 4 | 440 | 3311900 | 0 |
| p2 webgpu high 0 | sky | 18 | 1920×1080 | 8.12 | 123.14 | 250.10 | 23.61 | 124.13 | 4 | 440 | 3639568 | 0 |
| p2 webgpu high 0 | buildings | 18 | 1920×1080 | 1.17 | 854.38 | 1016.70 | 8.87 | 103.87 | 16 | 365 | 2814056 | 15 |
| p2 webgpu high 0 | course | 18 | 1920×1080 | 0.99 | 1008.32 | 1017.50 | 9.01 | 134.81 | 18 | 437 | 3612109 | 18 |
| p2 webgpu high 0 | particles | 18 | 1920×1080 | 0.99 | 1008.32 | 1016.90 | 10.02 | 153.22 | 18 | 441 | 3639580 | 18 |

## Capture notes

- Partial capture in p2/experiment-webgpu/high-0
- Partial capture in p2/tour-webgpu/high-0
