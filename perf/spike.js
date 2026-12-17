import http from 'k6/http'
import { check, sleep } from 'k6'

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000'

export const options = {
  stages: [
    { duration: '10s', target: 10 },  // baseline
    { duration: '10s', target: 100 }, // sudden spike
    { duration: '20s', target: 100 }, // hold spike
    { duration: '10s', target: 10 },  // recovery
    { duration: '10s', target: 0 },   // cool down
  ],
  thresholds: {
    // 允許極少數限流(429)以外的失敗率 < 5%，且恢復後延遲可控
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<800'],
  },
}

export default function () {
  const res = http.get(`${BASE_URL}/api/products`)
  check(res, {
    'status is 200 or 429': (r) => r.status === 200 || r.status === 429,
  })
  sleep(0.2)
}
