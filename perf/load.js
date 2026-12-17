import http from 'k6/http'
import { check, sleep } from 'k6'

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000'

export const options = {
  stages: [
    { duration: '15s', target: 20 }, // ramp-up
    { duration: '30s', target: 20 }, // steady load
    { duration: '10s', target: 0 },  // ramp-down
  ],
  thresholds: {
    http_req_duration: ['p(95)<300'],
    http_req_failed: ['rate<0.01'],
  },
}

export default function () {
  const health = http.get(`${BASE_URL}/health`)
  check(health, { 'health 200': (r) => r.status === 200 })

  const products = http.get(`${BASE_URL}/api/products`)
  check(products, { 'products 200': (r) => r.status === 200 })

  sleep(0.5)
}
