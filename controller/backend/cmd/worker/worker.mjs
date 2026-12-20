// Worker 的 JavaScript 外殼：取代 workers-go 產生的 build/worker.mjs（tools/build-worker.sh 建置時複製過去）。
//
// workers-go 原本每個請求都建立新的 WebAssembly 執行環境，每次都要重新啟動 Go（約 9 ms CPU）。
// 這裡改成同一個 isolate 只啟動一次 Go，之後的請求共用；Go 意外結束時下一個請求再重新啟動。
// 共用的只有程式本身，後端 Model 不在記憶體裡留任何資料（見 model/backend/service）。
import "./wasm_exec.js";
import { createRuntimeContext, loadModule } from "./runtime.mjs";

globalThis.tryCatch = (fn) => {
  try {
    return { result: fn() };
  } catch (e) {
    return { error: e };
  }
};

let current; // { go, ready: Promise<binding> }

// env 是 Worker 的綁定（D1、SETUP_TOKEN），同一個 isolate 裡不會變，所以只在啟動時交給 Go 一次。
function start(env, ctx) {
  if (current && !current.go.exited) return current.ready;
  const go = new Go();
  const binding = {};
  const ready = (async () => {
    const mod = await loadModule();
    let resolve;
    const started = new Promise((r) => (resolve = r));
    const instance = new WebAssembly.Instance(mod, { ...go.importObject, workers: { ready: () => resolve() } });
    go.run(instance, createRuntimeContext({ env, ctx, binding }));
    await started;
    return binding;
  })();
  current = { go, ready };
  ready.catch(() => {
    if (current?.go === go) current = undefined;
  });
  return ready;
}

export default {
  async fetch(req, env, ctx) {
    const binding = await start(env, ctx);
    return binding.handleRequest(req);
  },
  async scheduled(event, env, ctx) {
    const binding = await start(env, ctx);
    return binding.runScheduler(event);
  },
};
