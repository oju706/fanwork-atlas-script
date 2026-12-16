  // ==================== 公共基础设施：LIFO 浮层关闭栈、统一防抖持久化与事件委托路由 (core/infra.js) ====================
  const OverlayStack = (() => {
    const stack = [];
    let boundSignal = null;

    function pruneInactive() {
      for (let i = stack.length - 1; i >= 0; i--) {
        const item = stack[i];
        if (item.isActive) {
          let active = false;
          try { active = Boolean(item.isActive()); } catch { active = false; }
          if (!active) stack.splice(i, 1);
        }
      }
    }

    function remove(id) {
      if (id === undefined) return stack.pop() || null;
      const key = String(id);
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].id === key) {
          return stack.splice(i, 1)[0];
        }
      }
      return null;
    }

    function push(id, onClose, isActive = null) {
      if (!id || typeof onClose !== 'function') return;
      const key = String(id);
      remove(key);
      stack.push({
        id: key,
        onClose,
        isActive: typeof isActive === 'function' ? isActive : null,
      });
    }

    function peek() {
      pruneInactive();
      return stack.length > 0 ? stack[stack.length - 1] : null;
    }

    function list() {
      pruneInactive();
      return stack.map((item) => item.id);
    }

    function clear() {
      stack.length = 0;
    }

    function handleEscape(ev) {
      if (ev && ev.key && ev.key !== 'Escape') return false;
      while (stack.length > 0) {
        const top = stack.pop();
        if (top.isActive) {
          let active = false;
          try { active = Boolean(top.isActive()); } catch { active = false; }
          if (!active) continue;
        }
        if (ev) {
          try { if (typeof ev.preventDefault === 'function') ev.preventDefault(); } catch {}
          try { if (typeof ev.stopPropagation === 'function') ev.stopPropagation(); } catch {}
          try { if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation(); } catch {}
        }
        try { top.onClose(ev); } catch {}
        if (top.isActive) {
          try { if (top.isActive()) stack.push(top); } catch {}
        }
        return true;
      }
      return false;
    }

    function bindGlobalKeydown() {
      const sig = typeof lifecycleAbort !== 'undefined' && lifecycleAbort ? lifecycleAbort.signal : null;
      if (sig && boundSignal === sig) return;
      boundSignal = sig;
      const onKey = (ev) => {
        if (!ev || ev.key !== 'Escape' || (typeof isDestroyed !== 'undefined' && isDestroyed)) return;
        handleEscape(ev);
      };
      try {
        topWin.addEventListener('keydown', onKey, typeof getLifecycleOpts === 'function' ? getLifecycleOpts(true) : true);
      } catch {}
    }

    return {
      push,
      pop: remove,
      remove,
      peek,
      list,
      clear,
      handleEscape,
      bindGlobalKeydown,
    };
  })();

  const PersistStore = (() => {
    const timers = new Map();
    const pending = new Map();

    function getStorage() {
      try { if (topWin && topWin.localStorage) return topWin.localStorage; } catch {}
      try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch {}
      return null;
    }

    function cancel(key) {
      const t = timers.get(key);
      if (t !== undefined) {
        clearTimeout(t);
        timers.delete(key);
      }
      pending.delete(key);
    }

    function readRaw(key, fallback = null) {
      try {
        const st = getStorage();
        if (!st) return fallback;
        const v = st.getItem(key);
        return v === null || v === undefined ? fallback : v;
      } catch {
        return fallback;
      }
    }

    function readJson(key, fallback = null) {
      const raw = readRaw(key, null);
      if (raw === null || raw === '') return fallback;
      try { return JSON.parse(raw); } catch { return fallback; }
    }

    function writeRaw(key, rawStr) {
      cancel(key);
      try {
        const st = getStorage();
        if (!st) return false;
        st.setItem(key, String(rawStr));
        return true;
      } catch (err) {
        if (err && err.name === 'SecurityError') return true;
        return false;
      }
    }

    function writeJson(key, value) {
      cancel(key);
      try {
        return writeRaw(key, JSON.stringify(value));
      } catch {
        return false;
      }
    }

    function flush(key) {
      if (!pending.has(key)) return false;
      const producer = pending.get(key);
      cancel(key);
      try {
        const val = typeof producer === 'function' ? producer() : producer;
        return writeJson(key, val);
      } catch {
        return false;
      }
    }

    function scheduleJson(key, producerOrValue, delayMs = 160) {
      const prev = timers.get(key);
      if (prev !== undefined) clearTimeout(prev);
      pending.set(key, producerOrValue);
      const tid = setTimeout(() => {
        timers.delete(key);
        flush(key);
      }, Math.max(0, Number(delayMs) || 0));
      timers.set(key, tid);
    }

    function flushAll() {
      for (const key of Array.from(pending.keys())) {
        flush(key);
      }
    }

    function cancelAll() {
      for (const tid of timers.values()) clearTimeout(tid);
      timers.clear();
      pending.clear();
    }

    return {
      getStorage,
      readRaw,
      readJson,
      writeRaw,
      writeJson,
      scheduleJson,
      flush,
      flushAll,
      cancel,
      cancelAll,
      pendingCount: () => pending.size,
    };
  })();

  const DelegatedRouter = (() => {
    function matchSimpleSelector(el, sel) {
      if (!el || el.nodeType !== 1 || !sel) return false;
      if (typeof el.matches === 'function') {
        try { return el.matches(sel); } catch {}
      }
      if (sel[0] === '#' && !/[\s.\[:]/.test(sel)) return el.id === sel.slice(1);
      if (sel[0] === '.' && !/[\s#\[:]/.test(sel)) return Boolean(el.classList && el.classList.contains(sel.slice(1)));
      const attrMatch = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
      if (attrMatch) {
        const attrName = attrMatch[1];
        const expected = attrMatch[2];
        if (typeof el.getAttribute === 'function') {
          const got = el.getAttribute(attrName);
          if (got !== null && got !== undefined) return expected === undefined ? true : String(got) === expected;
        }
        if (attrName.startsWith('data-') && el.dataset) {
          const camel = attrName.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          if (el.dataset[camel] !== undefined) return expected === undefined ? true : String(el.dataset[camel]) === expected;
        }
        return false;
      }
      return String(el.tagName || '').toLowerCase() === sel.toLowerCase();
    }

    function closestWithin(startNode, selector, rootEl) {
      if (!startNode) return null;
      if (typeof startNode.closest === 'function') {
        try {
          const hit = startNode.closest(selector);
          if (hit && (!rootEl || !rootEl.contains || rootEl.contains(hit))) return hit;
        } catch {}
      }
      let cur = startNode;
      while (cur && cur.nodeType === 1) {
        if (matchSimpleSelector(cur, selector)) return cur;
        if (cur === rootEl) break;
        cur = cur.parentNode;
      }
      return null;
    }

    function bind(rootEl, eventType, routes, options) {
      if (!rootEl || typeof rootEl.addEventListener !== 'function') return { stop() {} };
      const entries = Array.isArray(routes) ? routes : Object.entries(routes || {});
      const listener = (ev) => {
        const target = ev && ev.target;
        if (!target) return;
        for (let i = 0; i < entries.length; i++) {
          const [sel, handler] = entries[i];
          if (!sel || typeof handler !== 'function') continue;
          const matched = closestWithin(target, sel, rootEl);
          if (matched) {
            handler(matched, ev);
            return;
          }
        }
      };
      rootEl.addEventListener(eventType, listener, options);
      return {
        stop() {
          try { rootEl.removeEventListener(eventType, listener, options); } catch {}
        },
      };
    }

    return {
      matchSimpleSelector,
      closestWithin,
      bind,
    };
  })();
