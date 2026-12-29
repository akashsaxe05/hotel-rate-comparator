# Staywise · Hotel rate comparator

[![Verify hotel search](https://github.com/akashsaxe05/hotel-rate-comparator/actions/workflows/ci.yml/badge.svg)](https://github.com/akashsaxe05/hotel-rate-comparator/actions/workflows/ci.yml)

Search a city and compare the lowest total price from two simulated suppliers. A Temporal workflow starts both requests concurrently, retries transient errors and cancels outstanding work when the user leaves. The React UI shows the winning hotel, both supplier outcomes and the workflow ID.

## Run locally

Use **Node.js 24 LTS** and npm.

```sh
git clone https://github.com/akashsaxe05/hotel-rate-comparator.git
cd hotel-rate-comparator
npm ci
npm run dev
```

Open **[http://127.0.0.1:5173](http://127.0.0.1:5173)**. The API listens on port 3000. The one-command demo starts an isolated Temporal development server, the worker, both mock suppliers, the API and Vite. No API keys or Docker are required. The first run and the integration tests require internet access to download the Temporal CLI. Stop the demo with Ctrl+C. Restart after editing server files.

### A two-minute demo

1. Click **Jaipur** to search with the prefilled dates. Compare the winner and both full-stay totals.
2. Choose **Test scenarios → A fails twice, then succeeds** and click **Compare rates**. Supplier A should win on attempt three.
3. Choose **A takes over 5 seconds**. Supplier B's offer survives while Temporal cancels A's nine-second request.
4. Choose **Slow search for cancellation**, search, then click **Cancel search** before five seconds. The worker aborts both requests.
5. Compare **Both fail** with **No rooms available**. An outage and a confirmed empty search have different messages.

### Run the components separately

For a visible workflow history, stop the one-command demo and install the [Temporal CLI](https://docs.temporal.io/cli). Run each command from the project root in a separate terminal, in order.

| Component | Command |
| --- | --- |
| Temporal service and UI | `temporal server start-dev` |
| API and mock suppliers | `npm run backend` |
| Temporal worker | `npm run worker` |
| React frontend | `npm run frontend` |

Open [Temporal Web](http://localhost:8233) and look up the workflow ID from a result. The task queue is `hotel-comparison`. The separate processes read `TEMPORAL_ADDRESS` (default `127.0.0.1:7233`), `TEMPORAL_NAMESPACE` (default `default`), `PORT` (default `3000`) and `SUPPLIER_URL` (default `http://127.0.0.1:<PORT>`). Use the same port in all terminals. The one-command demo uses its own Temporal service and local suppliers.

## How a search works

```mermaid
flowchart TD
  UI[React search form] -->|POST| API[Node HTTP API]
  API -->|start| WF[Temporal searchHotels]
  WF --> A[fetchHotels A]
  WF --> B[fetchHotels B]
  A -->|GET| SA[Supplier A]
  B -->|GET| SB[Supplier B]
  SA -->|rate or status| C[Compare best offers]
  SB -->|rate or status| C
  C -->|workflow result| API
  UI -. cancel or disconnect .-> API
  API -. cancel workflow .-> WF
```

- **Determinism** — The workflow owns timers and decisions. Only activities do supplier I/O. Each activity returns its cheapest valid offer. Equal prices use supplier A, then the lowest hotel ID within a supplier. Arrival order has no effect.
- **Bounded retries** — Each supplier has a separate five-second Temporal cancellation scope covering queue time, execution and backoff. The policy allows three attempts with 200 ms and 400 ms backoffs. Network errors, HTTP 408/429 and 5xx can retry. Other 4xx responses and invalid payloads fail without retry.
- **Cancellation** — The React request uses an AbortController. Vite propagates a disconnect to the API, which cancels the workflow, including when the start request is still pending. Activities heartbeat and pass Temporal's cancellation signal to fetch. The workflow waits for cancellation acknowledgements, so responses can arrive slightly after five seconds. Longer HTTP and Temporal timeouts bound cleanup if a worker disappears.
- **Partial results** — A usable offer wins even if the other supplier fails. Only two empty responses establish that no rooms exist. An empty response plus an error is inconclusive and returns 502. These are typed workflow outcomes. Client cancellation instead closes the workflow as cancelled.

## HTTP contract

`POST /api/search-hotels` accepts JSON. The scenario is optional and defaults to `standard`.

```json
{
  "city": "Jaipur",
  "checkIn": "2030-03-16",
  "checkOut": "2030-03-18",
  "scenario": "retry-a"
}
```

Try it from a shell with the app running.

```sh
node -e "fetch('http://127.0.0.1:3000/api/search-hotels',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({city:'Jaipur',checkIn:'2030-03-16',checkOut:'2030-03-18',scenario:'retry-a'})}).then(r=>r.json()).then(console.log)"
```

A successful response includes `best` with `hotelId`, `name`, `price` and `supplier`, plus `reports` and `workflowId`. The response header `X-Workflow-Id` also carries the ID for started searches.

| HTTP | Meaning |
| --- | --- |
| 200 | At least one offer. Check `best` and `reports`. |
| 400 | Invalid JSON, city, date range or scenario |
| 404 | Both lists empty. The message is **No hotels found**. |
| 502 | No usable rates and at least one supplier failed or timed out |
| 503 / 504 | Workflow service unavailable / API time budget exhausted |

`GET /supplierA/hotels` and `GET /supplierB/hotels` accept the same fields as query parameters and an optional `attempt` (default 1). They return arrays of `{ hotelId, name, price }`. [Try supplier A](http://127.0.0.1:3000/supplierA/hotels?city=Jaipur&checkIn=2030-03-16&checkOut=2030-03-18&scenario=standard). `GET /health` checks API liveness only.

## Tests

| Command | What it checks |
| --- | --- |
| `npm run build` | Strict TypeScript checks, server compilation, Vite production build |
| `npm run test:unit` | Comparison, data validation, supplier HTTP behavior, disconnect races and status mapping without Temporal |
| `npm run test:workflow` | Real Temporal dev server, actual worker, HTTP requests and cancellation, using isolated ports |
| `npm test` | Unit, HTTP and workflow suites |
| `npm run test:e2e` | Playwright on desktop and mobile viewports in Google Chrome. Requires Chrome and free ports 3000 and 5173. Starts the whole app automatically. |

The workflow tests use wall-clock time to verify that the slow request actually stops. They observe supplier connections closing, count attempts, check the workflow's final status and confirm both requests were in flight before cancellation.

| Scenario key | Expected outcome |
| --- | --- |
| `a-cheaper` / `b-cheaper` | A / B wins |
| `tie` | A wins even when B replies first |
| `a-fails` | B wins after A exhausts its retries |
| `both-fail` | 502 |
| `a-empty` | B wins |
| `both-empty` | 404, No hotels found |
| `slow-a` | A is cancelled at five seconds, B wins |
| `retry-a` | A wins on its third attempt, B is called once |
| `cancel` | Abort before five seconds to cancel both activities |

## Assumptions and limits

- All hotels are fictional. Each city generates repeatable offers. Prices are positive whole INR for one room for the entire stay, before fees. The comparison spans all returned hotels, which can be different properties.
- Dates use calendar days. The UI disallows past stays. The API also accepts historical dates so requests can be replayed. Check-out must be strictly later than check-in.
- The demo uses loopback HTTP, embedded supplier routes and ephemeral Temporal history. Scenario controls are intended for evaluation. Production would require authenticated endpoints, persistent Temporal infrastructure and real supplier contracts.
- A reverse proxy in front of the API must forward client disconnects. If a proxy buffers them, the workflow still has independent deadlines.
