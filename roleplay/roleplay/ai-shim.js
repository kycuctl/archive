// claude.ai 밖에서도 롤플레이가 AI와 대화하게 해 주는 연결 파일
// ▼ 여기에 Cloudflare 워커 주소를 넣으세요
var KYCU_AI_ENDPOINT = "https://kycu-roleplay.jkw-7a5.workers.dev";

(function () {
  if (window.claude && window.claude.use) return; // claude.ai 안에서는 원래 방식 그대로

  function fail(code) { var e = new Error(code); e.code = code; return e; }

  async function call(input, opts) {
    opts = opts || {};
    var body = { tier: opts.modelTier || "quick" };
    if (typeof input === "string") body.prompt = input; else body.messages = input;

    var res;
    try {
      res = await fetch(KYCU_AI_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: opts.signal,
      });
    } catch (e) {
      if (e && e.name === "AbortError") throw e;
      throw fail("network");
    }
    if (!res.ok) {
      var j = {}; try { j = await res.json(); } catch (_) {}
      throw fail(j.error || "upstream");
    }

    var reader = res.body.getReader(), dec = new TextDecoder(), buf = "", text = "";
    for (;;) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      var lines = buf.split("\n"); buf = lines.pop();
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (line.indexOf("data:") !== 0) continue;
        var d; try { d = JSON.parse(line.slice(5)); } catch (_) { continue; }
        if (d.type === "content_block_delta" && d.delta && d.delta.type === "text_delta") {
          text += d.delta.text;
          if (opts.onText) opts.onText({ text: text });
        } else if (d.type === "error") {
          throw fail(d.error && d.error.type === "overloaded_error" ? "rate_limited" : "upstream");
        }
      }
    }
    return { text: text };
  }

  var sample = function (input, opts) { return call(input, opts); };
  sample.json = async function (input, opts) {
    var t = (await call(input, opts)).text, a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a < 0 || b < a) throw fail("format");
    return JSON.parse(t.slice(a, b + 1));
  };

  window.claude = { use: function (name) { return Promise.resolve(name === "sample" ? sample : null); } };
})();
