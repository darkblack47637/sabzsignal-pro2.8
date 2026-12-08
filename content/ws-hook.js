// SabzSignal Pro v2.8.0 | WebSocket hook | sabztraders
(function () {
  "use strict";

  if (window.SABZSIGNAL_WS_HOOK_280) {
    return;
  }

  window.SABZSIGNAL_WS_HOOK_280 = true;

  const VERSION = "2.8.0";
  const NativeWebSocket = window.WebSocket;
  const decoder = new TextDecoder("utf-8");
  const MAX_TEXT_LENGTH = 5000000;

  if (!NativeWebSocket) {
    console.warn("[SabzSignal] WebSocket is not available");
    return;
  }

  function safeOrigin() {
    try {
      return window.location.origin || "*";
    } catch (error) {
      return "*";
    }
  }

  function isProbablyBinary(data) {
    return (
      data instanceof ArrayBuffer ||
      data instanceof Blob ||
      ArrayBuffer.isView(data)
    );
  }

  function decodeArrayBuffer(buffer) {
    try {
      return decoder.decode(buffer);
    } catch (error) {
      return "";
    }
  }

  function decodeTypedArray(view) {
    try {
      return decoder.decode(view.buffer);
    } catch (error) {
      return "";
    }
  }

  function normalizeSocketUrl(url) {
    try {
      return String(url || "");
    } catch (error) {
      return "";
    }
  }

  function post(payload) {
    try {
      if (!payload || !payload.data) {
        return;
      }

      if (
        typeof payload.data === "string" &&
        payload.data.length > MAX_TEXT_LENGTH
      ) {
        console.warn(
          "[SabzSignal] large WebSocket frame skipped:",
          payload.data.length,
          payload.url || ""
        );

        return;
      }

      window.postMessage(
        {
          __asp: true,
          source: "SABZSIGNAL_WS_HOOK",
          version: VERSION,
          ts: Date.now(),
          ...payload
        },
        safeOrigin()
      );
    } catch (error) {
      console.warn(
        "[SabzSignal] failed to forward WebSocket frame:",
        error
      );
    }
  }

  async function frameToText(data) {
    if (typeof data === "string") {
      return data;
    }

    if (data instanceof ArrayBuffer) {
      return decodeArrayBuffer(data);
    }

    if (ArrayBuffer.isView(data)) {
      return decodeTypedArray(data);
    }

    if (data instanceof Blob) {
      try {
        return await data.text();
      } catch (error) {
        return "";
      }
    }

    try {
      return String(data || "");
    } catch (error) {
      return "";
    }
  }

  class HookedWebSocket extends NativeWebSocket {
    constructor(url, protocols) {
      if (protocols !== undefined) {
        super(url, protocols);
      } else {
        super(url);
      }

      const socketUrl = normalizeSocketUrl(url);
      let queue = Promise.resolve();

      const enqueueFrame = (event) => {
        const rawData = event && event.data;
        const binary = isProbablyBinary(rawData);

        queue = queue
          .then(async () => {
            const text = await frameToText(rawData);

            post({
              data: text,
              url: socketUrl,
              binary,
              readyState: this.readyState
            });
          })
          .catch((error) => {
            console.warn(
              "[SabzSignal] WebSocket frame queue error:",
              error
            );
          });
      };

      try {
        this.addEventListener("message", enqueueFrame);
      } catch (error) {
        console.warn(
          "[SabzSignal] failed to attach WebSocket listener:",
          error
        );
      }
    }
  }

  try {
    Object.defineProperty(HookedWebSocket, "CONNECTING", {
      value: NativeWebSocket.CONNECTING,
      configurable: false,
      enumerable: true
    });

    Object.defineProperty(HookedWebSocket, "OPEN", {
      value: NativeWebSocket.OPEN,
      configurable: false,
      enumerable: true
    });

    Object.defineProperty(HookedWebSocket, "CLOSING", {
      value: NativeWebSocket.CLOSING,
      configurable: false,
      enumerable: true
    });

    Object.defineProperty(HookedWebSocket, "CLOSED", {
      value: NativeWebSocket.CLOSED,
      configurable: false,
      enumerable: true
    });

    HookedWebSocket.prototype = NativeWebSocket.prototype;
  } catch (error) {
    // در بعضی مرورگرها propertyهای کلاس قابل تغییر نیستند؛ مشکلی برای کار اصلی ایجاد نمی‌کند.
  }

  try {
    window.WebSocket = HookedWebSocket;

    console.log(
      "[SabzSignal] WebSocket hook v2.8.0 loaded"
    );
  } catch (error) {
    console.error(
      "[SabzSignal] failed to install WebSocket hook:",
      error
    );
  }
})();