# Performance Tests (k6)

- **Load（基準負載）**：`k6 run perf/load.js`（預設打 `http://localhost:8000`，可用 `-e BASE_URL=https://...` 覆寫）
- **Spike（瞬間尖峰）**：`k6 run perf/spike.js`
