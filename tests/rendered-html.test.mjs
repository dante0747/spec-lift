import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";

// The built Worker imports `cloudflare:workers` (vinext's Workers tracing
// hook), which only exists in the Workers runtime. Resolve it to an empty
// stand-in so Node can load the bundle, as vinext does for prerendering.
const workersStub = `data:text/javascript,${encodeURIComponent(
  "export const tracing = undefined; export const env = {};",
)}`;
register(
  `data:text/javascript,${encodeURIComponent(`
    export async function resolve(specifier, context, nextResolve) {
      if (specifier === "cloudflare:workers") {
        return { shortCircuit: true, url: ${JSON.stringify(workersStub)} };
      }
      return nextResolve(specifier, context);
    }
  `)}`,
);

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

test("renders the SpecLift converter", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(
    html,
    /<title>SpecLift — Private Swagger 2 to OpenAPI 3 Converter<\/title>/i,
  );
  assert.match(html, /Lift your API spec to/);
  assert.match(html, /Nothing leaves this browser/);
  assert.match(html, /Convert to OpenAPI 3/);
  assert.match(html, /JSON &amp; YAML/);
  assert.match(html, /What changes/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/);
});
