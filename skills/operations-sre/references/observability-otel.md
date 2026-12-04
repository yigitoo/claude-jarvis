# Observability with OpenTelemetry

OpenTelemetry (opentelemetry.io) is the vendor-neutral standard: traces, metrics and logs are stable signals; profiles are in development. Instrument with the OTel SDK, export with OTLP to a Collector or directly to a backend (Grafana stack, Honeycomb, Datadog, cloud-native tools). Package names and APIs below are for the JS SDK; check current versions and the docs for your language before pinning.

## 1. Node.js setup

```ts
// src/telemetry.ts - load before anything else: node --import ./dist/telemetry.js dist/server.js
import { NodeSDK } from "@opentelemetry/sdk-node";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";

const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter(),                       // endpoint from OTEL_EXPORTER_OTLP_ENDPOINT
  metricReader: new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter(), exportIntervalMillis: 15000 }),
  instrumentations: [getNodeAutoInstrumentations({
    "@opentelemetry/instrumentation-fs": { enabled: false },    // noisy
  })],
});
sdk.start();
process.on("SIGTERM", () => { sdk.shutdown().catch(() => {}); });
```

Configure via standard environment variables so every environment uses the same code:

```
OTEL_SERVICE_NAME=billing-api
OTEL_RESOURCE_ATTRIBUTES=deployment.environment.name=production,service.version=1.42.0
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
OTEL_TRACES_SAMPLER=parentbased_traceidratio
OTEL_TRACES_SAMPLER_ARG=0.1
```

Python (`opentelemetry-instrument` + `opentelemetry-distro`), Go, Java (agent), .NET and others have equivalent SDKs and auto-instrumentation.

## 2. Collector (recommended between apps and backend)

```yaml
# otel-collector.yaml
receivers:
  otlp: { protocols: { http: {}, grpc: {} } }
processors:
  memory_limiter: { check_interval: 1s, limit_percentage: 80, spike_limit_percentage: 20 }
  batch: {}
  attributes/scrub:
    actions:
      - { key: http.request.header.authorization, action: delete }
      - { key: enduser.id, action: hash }
  tail_sampling:
    policies:
      - { name: errors, type: status_code, status_code: { status_codes: [ERROR] } }
      - { name: slow, type: latency, latency: { threshold_ms: 1000 } }
      - { name: rest, type: probabilistic, probabilistic: { sampling_percentage: 10 } }
exporters:
  otlphttp: { endpoint: https://otlp.example-backend.com }
service:
  pipelines:
    traces:  { receivers: [otlp], processors: [memory_limiter, attributes/scrub, tail_sampling, batch], exporters: [otlphttp] }
    metrics: { receivers: [otlp], processors: [memory_limiter, batch], exporters: [otlphttp] }
    logs:    { receivers: [otlp], processors: [memory_limiter, attributes/scrub, batch], exporters: [otlphttp] }
```

The Collector centralizes scrubbing, sampling and routing, and lets you switch backends without redeploying apps. Tail sampling keeps all errors and slow traces while sampling the rest.

## 3. Custom spans

```ts
import { trace, SpanStatusCode } from "@opentelemetry/api";
const tracer = trace.getTracer("billing");

export async function refund(actor: Actor, invoice: Invoice, input: RefundInput) {
  return tracer.startActiveSpan("billing.refund", async (span) => {
    span.setAttributes({ "app.tenant_id": actor.tenantId, "app.invoice_id": invoice.id, "app.refund.amount_minor": input.amount.amount });
    try {
      const r = await doRefund(actor, invoice, input);
      span.setAttribute("app.refund_id", r.id);
      return r;
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw err;
    } finally {
      span.end();
    }
  });
}
```

Rules: span names are low-cardinality (`billing.refund`, not `refund inv_123`); IDs go in attributes; never put PII or secrets in attributes; use semantic-convention names (`http.request.method`, `http.response.status_code`, `db.system.name`, `messaging.system`) - check the current semconv version, some names changed between releases.

## 4. Propagation through queues and the outbox

```ts
import { context, propagation } from "@opentelemetry/api";
// producer: store the carrier with the message (outbox column trace_parent or message headers)
const carrier: Record<string, string> = {};
propagation.inject(context.active(), carrier);           // -> { traceparent: "00-...", tracestate?: ... }
await enqueue("order.paid", payload, { headers: carrier });

// consumer: continue the trace
const parent = propagation.extract(context.active(), msg.headers);
await context.with(parent, () => tracer.startActiveSpan("order.paid process", async (span) => { /* ... */ span.end(); }));
```

For long-delayed jobs, consider span links instead of parent/child so traces do not span hours.

## 5. Metrics

```ts
import { metrics } from "@opentelemetry/api";
const meter = metrics.getMeter("billing");
const refunds = meter.createCounter("app.refunds", { description: "Refunds created" });
const queueAge = meter.createObservableGauge("app.queue.oldest_age", { unit: "s" });
queueAge.addCallback(async (r) => r.observe(await oldestJobAgeSeconds("pdf"), { "app.queue": "pdf" }));

refunds.add(1, { "app.currency": input.amount.currency });   // bounded label values only
```

HTTP server duration histograms come from auto-instrumentation (`http.server.request.duration`). Make sure histogram buckets cover your SLO threshold (e.g. a bucket boundary at 0.3 s for a 300 ms target).

Cardinality: every unique label combination is a time series. Never label with user ID, request ID, email, raw URL paths with IDs, or free text. Use route templates (`/invoices/{id}`).

## 6. Logs

Structured JSON with trace correlation. With pino plus the OTel pino instrumentation, `trace_id` and `span_id` are injected automatically; otherwise add them from the active span.

```json
{"time":"2026-12-04T10:15:02.123Z","level":"info","service":"billing-api","env":"production","version":"1.42.0",
 "trace_id":"4bf92f3577b34da6a3ce929d0e0e4736","span_id":"00f067aa0ba902b7","request_id":"req_8x2",
 "event":"refund.created","tenant_id":"t_19","refund_id":"rf_77","amount_minor":500,"msg":"refund created"}
```

Levels: `error` = needs a human eventually; `warn` = unexpected but handled; `info` = business events and lifecycle; `debug` off in production by default. Redaction config in `security-hardening` `references/owasp-2025-checklist.md` (A09).

## 7. SLO queries (PromQL examples)

Availability SLI for checkout (non-5xx ratio), assuming the OTel HTTP server histogram exported to Prometheus (metric names after export depend on your exporter; adjust):

```promql
# error ratio over 1h
sum(rate(http_server_request_duration_seconds_count{http_route=~"/checkout.*", http_response_status_code=~"5.."}[1h]))
/
sum(rate(http_server_request_duration_seconds_count{http_route=~"/checkout.*"}[1h]))
```

Multiwindow burn-rate page for a 99.9% SLO (budget 0.001):

```promql
(
  job:checkout_error_ratio:rate1h > (14.4 * 0.001)
  and
  job:checkout_error_ratio:rate5m > (14.4 * 0.001)
)
or
(
  job:checkout_error_ratio:rate6h > (6 * 0.001)
  and
  job:checkout_error_ratio:rate30m > (6 * 0.001)
)
```

Define the `rateXX` series as recording rules. Latency SLI: ratio of requests under the threshold using the histogram bucket at the threshold (`le="0.3"`) divided by the total count.

Tools such as Sloth or Pyrra generate these rules from a short SLO spec; most observability vendors have native SLO features using the same math.

## 8. Dashboards (per service)

1. **Golden signals:** request rate, error ratio, p50/p95/p99 latency per route; saturation (CPU, memory, DB pool usage, in-flight requests).
2. **SLO panel:** current SLI, budget remaining for the window, burn rate.
3. **Dependencies:** latency/errors per downstream, breaker state, retry rate.
4. **Async:** queue depth and oldest age per queue, DLQ size, job failure rate.
5. **Business:** the PRD's counters (signups, orders, refunds).
6. **Deploy markers** on every graph.

## 9. Frontend correlation

Send `traceparent` from the browser (OTel web SDK or the backend returning `traceresponse`/`Server-Timing`), and include the trace ID in user-visible error screens ("Reference: 4bf92f35") and in frontend error reports so support can jump to the trace.

## 10. Checklist

- [ ] SDK initialized before app code; service name, version and environment set as resource attributes
- [ ] Auto-instrumentation for HTTP, DB, cache, queue clients
- [ ] Custom spans for domain steps; no PII in attributes
- [ ] Context propagated through queues/outbox and to the frontend
- [ ] RED histograms with a bucket at the SLO threshold; queue age gauges
- [ ] JSON logs with trace_id/span_id; redaction tested
- [ ] Collector with memory limiter, scrubbing, sampling (errors and slow kept)
- [ ] SLO recording rules and burn-rate alerts; dashboards with deploy markers
