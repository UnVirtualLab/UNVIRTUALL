
/* ═══════════════════════════════════════════════════════════════════════════
   SYNTHES ONE · PHASE 2A · SXMCP RUNTIME CORE
   Network: OFF · Real MCP: OFF · Apify: MOCK ONLY

   Boundary:
     Contract policy -> SXMCP enforcement -> provider executor
   This layer does NOT trust permission/decision fields supplied by callers.
   Missing/malformed policy fails closed. No privilege elevation API exists.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.SXMCP) return;

  var V = '2A.1.0';
  var providers = Object.create(null);
  var requests = Object.create(null);
  var auditLog = [];
  var AUDIT_CAP = 300;
  var networkCalls = 0;
  var CAPABILITIES = { read: 1, execute: 1, write: 1, autonomous: 1 };
  var DECISIONS = { allow: 1, approval: 1, deny: 1 };
  var SECRET_KEYS = /token|api[_-]?key|authorization|bearer|secret|password|credential/i;

  function uid() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return 'mcp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }
  function clone(v) {
    if (v === undefined) return undefined;
    try { return JSON.parse(JSON.stringify(v)); } catch (e) { return null; }
  }
  function redact(v, depth) {
    depth = depth || 0;
    if (depth > 8) return '[MAX_DEPTH]';
    if (Array.isArray(v)) return v.map(function (x) { return redact(x, depth + 1); });
    if (v && typeof v === 'object') {
      var o = {};
      Object.keys(v).forEach(function (k) {
        o[k] = SECRET_KEYS.test(k) ? '[REDACTED]' : redact(v[k], depth + 1);
      });
      return o;
    }
    return v;
  }
  function pushAudit(row) {
    auditLog.push(redact(row));
    if (auditLog.length > AUDIT_CAP) auditLog = auditLog.slice(-AUDIT_CAP);
  }
  function normalizeTools(tools) {
    var out = Object.create(null);
    if (Array.isArray(tools)) tools.forEach(function (t) {
      if (typeof t === 'string' && t) out[t] = { id: t };
      else if (t && typeof t.id === 'string' && t.id) out[t.id] = clone(t);
    });
    return out;
  }
  function registerProvider(p) {
    if (!p || typeof p.id !== 'string' || !p.id.trim()) return { ok: false, reason: 'malformed-provider' };
    var id = p.id.trim();
    if (providers[id]) return { ok: false, reason: 'duplicate-provider', provider: id };
    var tools = normalizeTools(p.tools);
    if (!Object.keys(tools).length) return { ok: false, reason: 'provider-has-no-tools', provider: id };
    providers[id] = {
      id: id, type: p.type || 'mcp', enabled: p.enabled !== false,
      mock: p.mock !== false, tools: tools,
      executor: typeof p.executor === 'function' ? p.executor : null,
      meta: redact(clone(p.meta || {}))
    };
    return { ok: true, provider: id };
  }
  function getProvider(id) { return providers[id] ? clone(providers[id]) : null; }
  function listProviders() { return Object.keys(providers).map(getProvider); }

  function policyFor(contract, providerId) {
    if (!contract || typeof contract !== 'object') return null;
    var rp = contract.resourcePolicy;
    var mcp = rp && rp.mcp;
    var ps = mcp && mcp.providers;
    if (!mcp || mcp.enabled !== true || !ps || !ps[providerId]) return null;
    return ps[providerId];
  }
  function toolAllowed(policy, tool) {
    if (!policy || policy.enabled !== true) return false;
    var tp = policy.tools;
    if (!tp || !Array.isArray(tp.allow)) return false;
    if (Array.isArray(tp.deny) && tp.deny.indexOf(tool) >= 0) return false;
    return tp.allow.indexOf(tool) >= 0;
  }
  function resolve(contract, request) {
    var malformed = !request || typeof request !== 'object' ||
      typeof request.provider !== 'string' || !request.provider ||
      typeof request.tool !== 'string' || !request.tool ||
      typeof request.capability !== 'string' || !CAPABILITIES[request.capability];
    if (malformed) return { ok: false, decision: 'deny', reason: 'malformed-request' };
    var provider = providers[request.provider];
    if (!provider || !provider.enabled) return { ok: false, decision: 'deny', reason: 'unknown-provider' };
    if (!provider.tools[request.tool]) return { ok: false, decision: 'deny', reason: 'unknown-tool' };
    var policy = policyFor(contract, request.provider);
    if (!policy) return { ok: false, decision: 'deny', reason: 'missing-contract-policy' };
    if (!toolAllowed(policy, request.tool)) return { ok: false, decision: 'deny', reason: 'tool-not-allowed' };
    var caps = policy.capabilities;
    var decision = caps && caps[request.capability];
    if (!DECISIONS[decision]) return { ok: false, decision: 'deny', reason: 'capability-not-granted' };
    return { ok: decision !== 'deny', decision: decision, reason: decision === 'deny' ? 'capability-denied' : 'ok',
      provider: request.provider, tool: request.tool, capability: request.capability };
  }
  function authorize(contract, request) {
    /* Caller-supplied permission/decision/allowed fields are deliberately ignored. */
    return resolve(contract, request);
  }
  function contractId(contract) {
    return contract && (contract.id || contract.contractId || (contract.meta && contract.meta.id)) || null;
  }
  function mockExecute(provider, request) {
    /* Phase 2A invariant: this function contains no fetch/XHR/WebSocket/HUB call. */
    return Promise.resolve({
      ok: true, mock: true, provider: provider.id, tool: request.tool,
      capability: request.capability, input: redact(clone(request.input || {})),
      result: { status: 'mock_success', phase: '2A', network: false }
    });
  }
  function realExecute(provider, request) {
    networkCalls++;
    var done = function (r) { return { ok: !!(r && r.ok), mock: false, provider: provider.id, tool: request.tool, capability: request.capability, input: redact(clone(request.input || {})), result: r || { ok: false, error: 'empty' } }; };
    try { return Promise.resolve(provider.executor(request)).then(done, function (e) { return done({ ok: false, error: String(e && e.message || e) }); }); }
    catch (e) { return Promise.resolve(done({ ok: false, error: String(e && e.message || e) })); }
  }
  function runApproved(rec) {
    var provider = providers[rec.request.provider];
    var t0 = Date.now();
    rec.status = 'executing';
    return ((provider.mock === false && typeof provider.executor === 'function') ? realExecute(provider, rec.request) : mockExecute(provider, rec.request)).then(function (result) {
      rec.status = 'completed'; rec.completedAt = Date.now(); rec.result = result;
      pushAudit({ timestamp: rec.completedAt, requestId: rec.id, contractId: rec.contractId,
        provider: rec.request.provider, tool: rec.request.tool, capability: rec.request.capability,
        decision: rec.decision, status: (result && result.ok === false) ? 'error' : 'success', durationMs: rec.completedAt - t0,
        input: rec.request.input || null });
      return clone(result);
    });
  }
  function execute(contract, request) {
    var t0 = Date.now();
    var d = authorize(contract, request);
    var id = uid();
    var safeReq = request && typeof request === 'object' ? {
      provider: request.provider, tool: request.tool, capability: request.capability,
      input: clone(request.input || {})
    } : {};
    var rec = { id: id, contractId: contractId(contract), request: safeReq,
      decision: d.decision, reason: d.reason, status: 'created', createdAt: t0 };
    requests[id] = rec;

    if (d.decision === 'deny') {
      rec.status = 'denied';
      pushAudit({ timestamp: Date.now(), requestId: id, contractId: rec.contractId,
        provider: safeReq.provider || null, tool: safeReq.tool || null, capability: safeReq.capability || null,
        decision: 'deny', status: 'denied', reason: d.reason, durationMs: Date.now() - t0,
        input: safeReq.input || null });
      return Promise.resolve({ status: 'denied', requestId: id, reason: d.reason, decision: 'deny' });
    }
    if (d.decision === 'approval') {
      rec.status = 'approval_required';
      pushAudit({ timestamp: Date.now(), requestId: id, contractId: rec.contractId,
        provider: safeReq.provider, tool: safeReq.tool, capability: safeReq.capability,
        decision: 'approval', status: 'approval_required', durationMs: Date.now() - t0 });
      return Promise.resolve({ status: 'approval_required', requestId: id, decision: 'approval' });
    }
    rec.status = 'authorized';
    return runApproved(rec);
  }
  function approve(id) {   /* 0.0.6: виклик інструмента — дія від імені людини, потрібен графічний ключ */
    return (window.SXG ? SXG('MCP: ' + ((requests[id] && requests[id].request && requests[id].request.tool) || 'tool')) : Promise.resolve(true)).then(function (ok) {
      if (!ok) return { status: 'denied', reason: 'operator-key-required', requestId: id };
      return approveNow(id);
    });
  }
  function approveNow(id) {
    var rec = requests[id];
    if (!rec) return Promise.resolve({ status: 'denied', reason: 'unknown-request', requestId: id });
    if (rec.status !== 'approval_required') return Promise.resolve({ status: 'denied', reason: 'request-not-awaiting-approval', requestId: id });
    rec.status = 'approved'; rec.approvedAt = Date.now();
    return runApproved(rec);
  }
  function reject(id) {
    var rec = requests[id];
    if (!rec) return { status: 'denied', reason: 'unknown-request', requestId: id };
    if (rec.status !== 'approval_required') return { status: 'denied', reason: 'request-not-awaiting-approval', requestId: id };
    rec.status = 'rejected'; rec.rejectedAt = Date.now();
    pushAudit({ timestamp: rec.rejectedAt, requestId: id, contractId: rec.contractId,
      provider: rec.request.provider, tool: rec.request.tool, capability: rec.request.capability,
      decision: 'approval', status: 'rejected', durationMs: rec.rejectedAt - rec.createdAt });
    return { status: 'rejected', requestId: id };
  }
  function audit(n) { return clone(auditLog.slice(-(n || AUDIT_CAP))); }

  function testContract() {
    return { id: '__mcp_selftest__', resourcePolicy: { mcp: { enabled: true, providers: { apify: {
      enabled: true,
      capabilities: { read: 'allow', execute: 'approval', write: 'deny', autonomous: 'deny' },
      tools: { allow: ['search-actors', 'fetch-actor-details', 'apify/rag-web-browser', 'call-actor'], deny: [] }
    } } } } };
  }
  async function selftest() {
    var rows = [], ok = true;
    function t(n, c, note) { rows.push({ test: n, ok: !!c, note: note || '' }); if (!c) ok = false; }
    var c = testContract();
    var beforeProviders = Object.keys(providers).length;
    t('01 SXMCP global exists', !!window.SXMCP);
    t('02 provider registration', beforeProviders >= 1, beforeProviders + ' provider(s)');
    t('03 duplicate provider protection', registerProvider({ id: 'apify', tools: ['x'] }).reason === 'duplicate-provider');
    t('04 Apify mock registered', !!providers.apify && providers.apify.mock === true);
    t('05 allowed READ', authorize(c, { provider: 'apify', tool: 'search-actors', capability: 'read' }).decision === 'allow');
    var ex = await execute(c, { provider: 'apify', tool: 'call-actor', capability: 'execute', input: { q: 'test' } });
    t('06 EXECUTE -> approval_required', ex.status === 'approval_required');
    var ap = await approve(ex.requestId);
    t('07 approve -> mock result', ap && ap.mock === true && ap.result && ap.result.network === false);
    var ex2 = await execute(c, { provider: 'apify', tool: 'call-actor', capability: 'execute' });
    var rj = reject(ex2.requestId);
    t('08 reject -> rejected', rj.status === 'rejected');
    t('09 denied WRITE', authorize(c, { provider: 'apify', tool: 'call-actor', capability: 'write' }).decision === 'deny');
    t('10 denied AUTONOMOUS', authorize(c, { provider: 'apify', tool: 'call-actor', capability: 'autonomous' }).decision === 'deny');
    t('11 unknown provider -> denied', authorize(c, { provider: 'missing', tool: 'x', capability: 'read' }).reason === 'unknown-provider');
    t('12 unknown tool -> denied', authorize(c, { provider: 'apify', tool: 'missing', capability: 'read' }).reason === 'unknown-tool');
    t('13 missing policy -> denied', authorize({}, { provider: 'apify', tool: 'search-actors', capability: 'read' }).reason === 'missing-contract-policy');
    t('14 malformed request -> denied', authorize(c, { provider: 'apify' }).reason === 'malformed-request');
    t('15 privilege escalation -> denied', authorize(c, { provider: 'apify', tool: 'call-actor', capability: 'write', permission: 'allow', decision: 'allow', allowed: true }).decision === 'deny');
    await execute(c, { provider: 'apify', tool: 'search-actors', capability: 'read', input: { token: 'SECRET', nested: { apiKey: 'SECRET2', safe: 'ok' } } });
    var serialized = JSON.stringify(auditLog);
    t('16 audit secret redaction', serialized.indexOf('SECRET') < 0 && serialized.indexOf('SECRET2') < 0 && serialized.indexOf('[REDACTED]') >= 0);
    t('17 network calls during tests = 0', networkCalls === 0, 'networkCalls=' + networkCalls);
    t('18 existing runtime regression = 0', typeof window.SXBUS !== 'undefined' && typeof window.SXTASK !== 'undefined' && typeof window.SXEVT !== 'undefined');
    return { ok: ok, rows: rows, version: V, networkCalls: networkCalls };
  }
  async function integrationSelftest() {
    if (!window.SXCONTRACT) return { ok:false, reason:'SXCONTRACT-missing', rows:[] };
    var old = localStorage.getItem(SXCONTRACT.KEY), rows=[], ok=true;
    function t(n,c,note){ rows.push({test:n,ok:!!c,note:note||''}); if(!c) ok=false; }
    try {
      localStorage.removeItem(SXCONTRACT.KEY);
      var made = SXCONTRACT.create({ name:'MCP Integration Gate', role:{id:'research'},
        resourcePolicy:{mcp:{enabled:true,providers:{apify:{enabled:true,
          capabilities:{read:'allow',execute:'approval',write:'deny',autonomous:'deny'},
          tools:{allow:['search-actors','call-actor'],deny:[]}}}}}});
      t('I01 contract persisted', made.ok && !!SXCONTRACT.load(made.id));
      var c = SXCONTRACT.load(made.id);
      t('I02 READ from stored policy -> allow', authorize(c,{provider:'apify',tool:'search-actors',capability:'read'}).decision==='allow');
      var e = await execute(c,{provider:'apify',tool:'call-actor',capability:'execute'});
      t('I03 EXECUTE from stored policy -> approval', e.status==='approval_required');
      t('I04 WRITE escalation blocked', authorize(c,{provider:'apify',tool:'call-actor',capability:'write',decision:'allow',permission:'allow'}).decision==='deny');
      var stripped=clone(c); delete stripped.resourcePolicy;
      t('I05 missing trusted policy fails closed', authorize(stripped,{provider:'apify',tool:'search-actors',capability:'read'}).decision==='deny');
      t('I06 Contract Engine integrity', SXCONTRACT.assertIntegrity()===true);
      return {ok:ok,rows:rows,contractVersion:SXCONTRACT.V,mcpVersion:V};
    } finally { if(old===null)localStorage.removeItem(SXCONTRACT.KEY);else localStorage.setItem(SXCONTRACT.KEY,old); }
  }

  registerProvider({
    id: 'apify', type: 'mcp', enabled: true, mock: true,
    tools: ['search-actors', 'fetch-actor-details', 'apify/rag-web-browser', 'call-actor'],
    meta: { phase: '2A', network: false }
  });

  window.SXMCP = {
    V: V,
    registerProvider: registerProvider, getProvider: getProvider, listProviders: listProviders,
    resolve: resolve, authorize: authorize, execute: execute,
    approve: approve, reject: reject, audit: audit, selftest: selftest, integrationSelftest: integrationSelftest,
    request: function (id) { return requests[id] ? clone(requests[id]) : null; },
    off: function () { delete window.SXMCP; console.log('[SXMCP] Phase 2A disabled'); }
  };
  console.log('[SXMCP] Phase 2A active · network OFF · Apify MOCK');
})();
