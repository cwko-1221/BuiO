import{I as e,M as t,c as n,d as r,g as i,h as a,l as o,m as s,n as c,o as l,p as u,s as d,t as f,u as p}from"./tool-BZM08tbb.mjs";import{g as m,w as h}from"./config-BnYh9CU7.mjs";import{a as g,n as _,o as v,s as y}from"./abort-BgBPtFT4.mjs";import"node:module";import*as b from"node:url";import{Worker as x}from"node:worker_threads";import{readFile as S}from"node:fs/promises";function C(e){if(typeof e!=`object`||!e)return!1;let t=e.type;return t===`call`||t===`output`||t===`done`||t===`crash`||t===`started`||t===`idle`}const w=/^[A-Za-z_$][A-Za-z0-9_$]*$/,ee=new Set([`tools`,`ALL_TOOLS`,`console`,`text`,`image`,`exit`,`globalThis`,`store`,`load`]);function T(e){return e instanceof Error?e.message:String(e)}function E(e){let t={};for(let[n,r]of Object.entries(e??{})){let e=JSON.stringify(r);e!==void 0&&(t[n]=e)}return t}var D=class extends Error{};function O(e,t){try{return JSON.parse(e)}catch{throw new D(`${t} is not valid JSON`)}}function k(e){let t=O(e,`store writes`);if(!Array.isArray(t))throw new D(`store writes are not an array`);let n={set:{},delete:[]};for(let e of t){if(!Array.isArray(e)||typeof e[0]!=`string`||(e.length===2?typeof e[1]!=`string`:e.length!==1))throw new D(`store writes contain a malformed entry`);let[t,r]=e;r===void 0?n.delete.push(t):n.set[t]=O(r,`store value for ${JSON.stringify(t)}`)}return n}function A(e){let t=O(e,`script error`);if(typeof t!=`object`||!t)throw new D(`script error is not an object`);let{name:n,message:r,stack:i}=t;if(typeof r!=`string`||n!==void 0&&typeof n!=`string`||i!==void 0&&typeof i!=`string`)throw new D(`script error is malformed`);return{kind:`script`,name:n,message:r,stack:i}}function j(e){let t=new Set,n=new Set;for(let r of e){let e=r.name.split(`.`);if(e.length>2||!e.every(e=>w.test(e))||ee.has(e[0]))throw Error(`Invalid global name "${r.name}"`);if(t.has(r.name))throw Error(`Global "${r.name}" is already registered`);e.length===2&&n.add(e[0]),t.add(r.name)}for(let e of n)if(t.has(e))throw Error(`Global "${e}" conflicts with the namespace "${e}"`)}var M=class{promise;resolveResult;channel;unsent=[];executors;pendingNamespaces;control;delivered=new Set;signal;timer;output=[];calls=[];pending=new Map;finished=!1;constructor(e){if(this.promise=new Promise(e=>{this.resolveResult=e}),this.executors=e.executors,this.pendingNamespaces=e.pendingNamespaces,this.control=e.control,this.signal=e.signal,Number.isFinite(e.timeoutMs)&&(this.timer=setTimeout(()=>{this.finish({kind:`timeout`,message:`Execution timed out after ${e.timeoutMs} ms`})},e.timeoutMs)),e.signal&&(e.signal.aborted?this.onAbort():e.signal.addEventListener(`abort`,this.onAbort,{once:!0})),this.finished)return;let t={code:e.code,tools:e.tools.map(e=>({name:e.name,jsName:e.jsName??i(e.name),description:e.description??``})),globals:e.globals.map(e=>({name:e.name,spread:e.spread===!0})),pendingNamespaces:[...e.pendingNamespaces],memoryLimitBytes:e.memoryLimitBytes,store:e.store,...e.deterministic?{deterministic:e.deterministic}:{}},n={message:e=>this.receive(e),failure:e=>this.finish(e)};new Promise(r=>r(e.launch(t,n))).then(e=>{if(this.finished){e.stop().catch(()=>void 0);return}this.channel=e;for(let t of this.unsent.splice(0))e.post(t)},e=>{this.finish({kind:`sandbox`,message:T(e)})})}deliver(e,t,n,r){if(this.finished)return;if(!Number.isFinite(t))throw Error(`The clock value of result ${e} is not a finite number`);if(!Number.isInteger(e)||e<1||this.delivered.has(e))throw Error(`Result number ${e} is not a positive integer used once`);let i=this.pending.get(n);if(i===void 0)throw Error(`Call ${n} is not waiting for a result`);if(!r.ok&&r.properties!==void 0){let{properties:t}=r;if(typeof t!=`object`||!t||Array.isArray(t))throw Error(`The properties of result ${e} are not an object`)}let a=r.ok?r.value===void 0?void 0:JSON.stringify(r.value):r.message,o=!r.ok&&r.properties!==void 0?JSON.stringify(r.properties):void 0;this.delivered.add(e),this.pending.delete(n),i.record&&(i.record.status=r.ok?`ok`:`error`,i.record.durationMs=performance.now()-i.startedAt),this.post({type:`result`,id:n,ok:r.ok,payload:a,seq:e,now:t,...o===void 0?{}:{properties:o}})}abort(e){return this.finish({kind:`aborted`,message:e}),this.promise}onAbort=()=>{let e=this.signal?.reason;this.finish({kind:`aborted`,message:e instanceof Error?e.message:`Execution aborted`})};post(e){this.channel?this.channel.post(e):this.unsent.push(e)}receive(e){try{this.handleMessage(e)}catch(e){this.finish({kind:`sandbox`,message:e instanceof D?`Sandbox bridge broken: ${e.message}. The script may have modified built-ins such as a prototype's toJSON.`:`Sandbox host failed: ${T(e)}`})}}handleMessage(e){if(!this.finished){if(!C(e))throw new D(`unknown message from the worker`);switch(e.type){case`output`:this.output.push(e.item);break;case`call`:if(this.pending.has(e.id))throw new D(`duplicate call id ${e.id}`);this.control?this.forwardCall(e,this.control):this.handleCall(e);break;case`started`:this.control?.onStarted?.(e.fingerprint);break;case`idle`:this.control?.onIdle?.(e.seq,e.issued);break;case`done`:this.handleDone(e);break;case`crash`:this.finish({kind:`sandbox`,message:e.message})}}}handleDone(e){if(!e.ok){this.finish(A(e.error),void 0,void 0,e.during);return}let t=e.value===void 0?void 0:O(e.value,`return value`);this.finish(void 0,t,k(e.writes),e.during)}forwardCall(e,t){let{id:n,name:r,target:i}=e,a=e.args===void 0?void 0:O(e.args,`call arguments`),o=i===`tool`?{name:r,status:`cancelled`,durationMs:0}:void 0;o&&this.calls.push(o),this.pending.set(n,{record:o,startedAt:performance.now(),controller:new AbortController}),t.onCall({id:n,target:i,name:r,args:a})}async handleCall(e){let{id:t,name:n}=e,r=e.target===`tool`,i=r?{name:n,status:`cancelled`,durationMs:0}:void 0;i&&this.calls.push(i);let o={record:i,startedAt:performance.now(),controller:new AbortController};this.pending.set(t,o);let s,c;try{let i=(r?this.executors.tools:this.executors.globals).get(n),l=r&&a(n,this.pendingNamespaces)!==void 0?this.executors.pending:void 0,u=e.args===void 0?void 0:JSON.parse(e.args),d={signal:o.controller.signal},f;if(i)f=await i.execute(u,d);else if(l)f=await l(n,u,d);else throw Error(`Unknown ${r?`tool`:`global`} "${n}"`);c={type:`result`,id:t,ok:!0,payload:f===void 0?void 0:JSON.stringify(f)},s=`ok`}catch(e){c={type:`result`,id:t,ok:!1,payload:T(e)},s=`error`}this.pending.delete(t)&&(i&&(i.status=s,i.durationMs=performance.now()-o.startedAt),this.post(c))}finish(e,t,n,r){if(this.finished)return;this.finished=!0,clearTimeout(this.timer),this.signal?.removeEventListener(`abort`,this.onAbort);let i=performance.now();for(let e of this.pending.values())e.record&&(e.record.durationMs=i-e.startedAt),e.controller.abort();this.pending.clear(),this.unsent=[];let a=r===void 0?{}:{during:{seq:r.seq,issued:r.issued}},o=e?{ok:!1,error:e,output:this.output,calls:this.calls,...a}:{ok:!0,value:t,output:this.output,calls:this.calls,storeWrites:n??{set:{},delete:[]},...a};if(!this.channel){this.resolveResult(o);return}this.channel.stop().catch(()=>void 0).then(()=>this.resolveResult(o))}},N=class{toolsByName=new Map;globalsByName=new Map;timeoutMs;memoryLimitBytes;launch;running=new Set;closed=!1;constructor(e,t){this.timeoutMs=e.timeoutMs??3e5,this.memoryLimitBytes=e.memoryLimitBytes,this.launch=t;for(let t of e.tools??[])this.registerTool(t);j(e.globals??[]);for(let t of e.globals??[])this.globalsByName.set(t.name,t)}registerTool(e){if(this.toolsByName.has(e.name))throw Error(`Tool "${e.name}" is already registered`);this.toolsByName.set(e.name,e)}unregisterTool(e){return this.toolsByName.delete(e)}get tools(){return[...this.toolsByName.values()]}get globals(){return[...this.globalsByName.values()]}execute(e,t={}){if(this.closed)return Promise.reject(Error(`Sandbox is closed`));let n=new Map(this.toolsByName),r=new M({code:e,tools:[...n.values()],globals:[...this.globalsByName.values()],pendingNamespaces:t.pendingNamespaces??[],executors:{tools:n,globals:this.globalsByName,pending:t.executePending},timeoutMs:t.timeoutMs??this.timeoutMs,signal:t.signal,memoryLimitBytes:this.memoryLimitBytes,store:E(t.store),launch:this.launch});return this.running.add(r),r.promise.finally(()=>this.running.delete(r))}start(e,t){if(this.closed)throw Error(`Sandbox is closed`);if(!Number.isFinite(t.startedAt)||t.startedAt<0)throw Error(`startedAt must be a non-negative number of milliseconds since the epoch`);if(!Number.isInteger(t.seed)||t.seed<0||t.seed>4294967295)throw Error(`seed must be a 32-bit unsigned integer`);let n=t.tools??[];if(new Set(n.map(e=>e.name)).size!==n.length)throw Error(`Tool names must be unique`);let r=n.map(e=>e.jsName??i(e.name));if(new Set(r).size!==n.length)throw Error(`Tool script names must be unique`);let a=t.globals??[];j(a);let o=new M({code:e,tools:n,globals:a,pendingNamespaces:t.pendingNamespaces??[],executors:{tools:new Map,globals:new Map},timeoutMs:t.timeoutMs??1/0,signal:t.signal,memoryLimitBytes:this.memoryLimitBytes,store:E(t.store),deterministic:{startedAt:t.startedAt,seed:t.seed},control:{onStarted:t.onStarted,onCall:t.onCall,onIdle:t.onIdle},launch:this.launch});return this.running.add(o),{result:o.promise.finally(()=>this.running.delete(o)),deliver:(e,t,n,r)=>o.deliver(e,t,n,r),get finished(){return o.finished}}}async close(){this.closed=!0,await Promise.all([...this.running].map(e=>e.abort(`Sandbox closed`)))}};const P=new Map;function F(e){let t=e??b.fileURLToPath(new URL(`./quickjs.wasm`,import.meta.url)),n=P.get(t);if(!n){let{WebAssembly:e}=globalThis;n=S(t).then(t=>e.compile(t)).catch(e=>{throw P.delete(t),e}),P.set(t,n)}return n}function I(){return new URL(import.meta.url.endsWith(`.ts`)?`./worker.ts`:`./worker.js`,import.meta.url)}function L(e){return async(t,n)=>{let r;try{r=await(e.wasm??F())}catch(e){throw Error(`Failed to load QuickJS: ${T(e)}`)}let i=new SharedArrayBuffer(4),a={...t,wasm:r,interrupt:i},o=e.acquireWorker?.(),s;try{s=new x(e.workerUrl??I(),{workerData:a})}catch(e){throw o?.(),Error(`Failed to start worker: ${T(e)}`)}o&&s.once(`exit`,o),s.on(`message`,e=>{typeof e==`object`&&e&&(`watch:import`in e||`watch:require`in e)||n.message(e)}),s.on(`error`,e=>{n.failure({kind:`sandbox`,name:e instanceof Error?e.name:void 0,message:T(e)})}),s.on(`exit`,e=>{n.failure({kind:`sandbox`,message:`Worker exited with code ${e} before the script settled`})});let c=async()=>{Atomics.store(new Int32Array(i),0,1),s.terminate().catch(()=>void 0),s.unref()};try{e.onWorkerStarted?.(new Promise(e=>s.once(`exit`,()=>e())))}catch(e){throw c(),e}return{post:e=>s.postMessage(e),stop:c}}}var te=class extends N{constructor(e={}){super(e,L(e))}};new TextDecoder,new TextDecoder,new TextEncoder;const R=262144,z=1048576,B=16777216,V=1e5,H=`image expects a non-empty image URL string, an object with image_url, or an image block { type: "image", data, mimeType }`,U=`(function (bridge, toolsJson, globalsJson, storeJson, pendingJson) {
	"use strict";

	// Freeze every object reachable from the built-in globals, plus the intrinsics that are only
	// reachable from instances (iterator and generator prototypes, %TypedArray%).
	//
	// Freezing alone breaks ordinary code through the "override mistake": a data property that is
	// read-only on a prototype cannot be assigned on an instance either, so
	// this.name = "MyError" in an Error subclass would throw. Commonly overridden properties
	// become accessors whose setter defines an own property on the instance instead.
	(function lockdown() {
		const OVERRIDABLE = new Set(["constructor", "name", "message", "toString", "toLocaleString", "valueOf", "toJSON"]);
		const seen = new Set([globalThis]);
		const queue = [];
		const add = (value) => {
			if ((typeof value === "object" && value !== null) || typeof value === "function") {
				if (!seen.has(value)) {
					seen.add(value);
					queue.push(value);
				}
			}
		};

		// Accessors from an object literal have no own prototype object, unlike function expressions,
		// whose prototype.constructor would be converted again without end.
		function allowOverride(object, key, value, enumerable) {
			const { get, set } = Object.getOwnPropertyDescriptor(
				{
					get accessor() {
						return value;
					},
					set accessor(next) {
						if (this === object) {
							throw new TypeError("Cannot assign to read only property '" + String(key) + "' of a built-in");
						}
						if ((typeof this !== "object" || this === null) && typeof this !== "function") return;
						Object.defineProperty(this, key, { value: next, writable: true, enumerable: true, configurable: true });
					},
				},
				"accessor",
			);
			Object.defineProperty(object, key, { get, set, enumerable, configurable: false });
			add(get);
			add(set);
		}

		for (const key of Reflect.ownKeys(globalThis)) {
			const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
			add(descriptor.value);
			add(descriptor.get);
			add(descriptor.set);
			if ("value" in descriptor && descriptor.configurable) {
				Object.defineProperty(globalThis, key, { writable: false, configurable: false });
			}
		}
		add(Object.getPrototypeOf(function* () {}));
		add(Object.getPrototypeOf(async function () {}));
		add(Object.getPrototypeOf(async function* () {}));
		add(Object.getPrototypeOf(Int8Array));
		add(Object.getPrototypeOf([][Symbol.iterator]()));
		add(Object.getPrototypeOf(new Map()[Symbol.iterator]()));
		add(Object.getPrototypeOf(new Set()[Symbol.iterator]()));
		add(Object.getPrototypeOf(""[Symbol.iterator]()));
		add(Object.getPrototypeOf(/a/[Symbol.matchAll]("")));
		if (typeof Iterator === "function") {
			if (typeof Iterator.prototype.map === "function") add(Object.getPrototypeOf([].values().map((x) => x)));
			if (typeof Iterator.from === "function") add(Object.getPrototypeOf(Iterator.from({ next() {} })));
		}

		while (queue.length > 0) {
			const object = queue.pop();
			add(Object.getPrototypeOf(object));
			const descriptors = Object.getOwnPropertyDescriptors(object);
			for (const key of Reflect.ownKeys(descriptors)) {
				const descriptor = descriptors[key];
				if ("value" in descriptor) {
					add(descriptor.value);
					if (
						descriptor.writable &&
						descriptor.configurable &&
						(object === Object.prototype || OVERRIDABLE.has(key))
					) {
						allowOverride(object, key, descriptor.value, descriptor.enumerable);
					}
				} else {
					add(descriptor.get);
					add(descriptor.set);
				}
			}
			Object.freeze(object);
		}
	})();
	const stringify = JSON.stringify;
	const parse = JSON.parse;
	const promiseThen = Promise.prototype.then;
	const ErrorCtor = Error;
	const TypeErrorCtor = TypeError;
	const RangeErrorCtor = RangeError;
	const pending = new Map();
	let nextId = 1;
	let finished = false;
	// Thrown by exit() to unwind the script after it already reported success.
	const EXIT = Object.freeze({});

	function done(ok, payload, writes) {
		if (finished) return;
		finished = true;
		bridge("done", ok, payload, writes);
	}

	function serialize(value) {
		return value === undefined ? undefined : stringify(value);
	}

	// QuickJS stacks list frames only. Prefix "Name: message" like V8 so the
	// text reads the same as a Node error, and drop this prelude's frames.
	// A script that declares a global's name (const api = await api(...)) hides the global from its first line, and
	// QuickJS only says "api is not initialized".
	function messageOf(error) {
		const message = String(error.message);
		const name = error.name === "ReferenceError" ? /^(\\S+) is not initialized$/.exec(message)?.[1] : undefined;
		return name !== undefined && name in globalThis
			? message + ": the script declares its own " + name + ", which hides the global " + name + "; name the variable differently"
			: message;
	}

	function errorText(error) {
		const head = error.message ? error.name + ": " + messageOf(error) : String(error.name);
		const frames =
			typeof error.stack === "string"
				? error.stack.split("\\n").filter((line) => line.trim() && !line.includes("codemode-prelude.js"))
				: [];
		return [head, ...frames].join("\\n");
	}

	function format(value) {
		if (typeof value === "string") return value;
		if (value instanceof ErrorCtor) return errorText(value);
		// JSON.stringify turns NaN and Infinity into "null".
		if (typeof value === "number") return String(value);
		try {
			const json = stringify(value);
			return json === undefined ? String(value) : json;
		} catch {
			return String(value);
		}
	}

	// The host requires string fields. A script can set an error's name or message to anything, so
	// they are coerced, and a value whose coercion throws gets a placeholder.
	function describeError(error) {
		try {
			if (error instanceof ErrorCtor) {
				return stringify({ name: String(error.name), message: messageOf(error), stack: errorText(error) });
			}
			return stringify({ message: String(format(error)) });
		} catch {
			return stringify({ message: "The script threw a value that cannot be described" });
		}
	}

	function caller(kind, name, spread) {
		return (...args) =>
			new Promise((resolve, reject) => {
				let json;
				try {
					json = serialize(spread ? args : args[0]);
				} catch (error) {
					reject(error);
					return;
				}
				const id = nextId++;
				pending.set(id, { resolve, reject });
				bridge(kind, id, name, json);
			});
	}

	const tools = Object.create(null);
	const allTools = [];
	for (const { name, jsName, description } of parse(toolsJson)) {
		const fn = caller("call", name);
		// The first tool wins when two names normalize to the same identifier.
		if (!(jsName in tools)) {
			tools[jsName] = fn;
			allTools.push(Object.freeze({ name: jsName, description }));
		}
		if (!(name in tools)) tools[name] = fn;
	}
	Object.freeze(tools);
	Object.freeze(allTools);

	// A member spelled like exactly one member but for case and punctuation is that member: models trained on other
	// harnesses write tools.Bash for tools.bash. Only then the fallback (a namespace below) is asked. Reading any other
	// member that does not exist throws an error that names the close matches, instead of a later "not a function".
	// \`in\` checks still work. \`comparable\` is pi-codemode's \`comparableName\`.
	const comparable = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
	function guard(target, label, names, hint, fallback, apply) {
		return new Proxy(target, {
			apply,
			get(object, property, receiver) {
				if (typeof property !== "string" || property in object || property in Object.prototype || property === "then" || property === "toJSON") {
					return Reflect.get(object, property, receiver);
				}
				const wanted = comparable(property);
				const exact = names.filter((name) => comparable(name) === wanted);
				if (exact.length === 1) return Reflect.get(object, exact[0], receiver);
				const found = fallback?.(property);
				if (found !== undefined) return found;
				const close = exact.length > 0 ? exact : names.filter((name) => wanted && (comparable(name).includes(wanted) || wanted.includes(comparable(name))));
				let message = label + "." + property + " does not exist.";
				if (close.length > 0) message += " Did you mean " + close.slice(0, 5).map((name) => label + "." + name).join(", ") + "?";
				else if (names.length <= 20) message += " Available: " + names.join(", ") + ".";
				if (hint) message += " " + hint(property);
				message += ' Check for a member with "' + property + '" in ' + label + ".";
				throw new TypeErrorCtor(message);
			},
		});
	}
	// A host with \`api()\` (pi-codemode's discovery) is pointed at it; it answers a namespace or a search alike.
	const hasApi = parse(globalsJson).some((global) => global.name === "api");
	const toolNames = allTools.map((tool) => tool.name);
	const toolsHint = (prefix) => (property) =>
		hasApi ? 'await api("' + prefix + property + '") shows the APIs it may mean.' : "ALL_TOOLS lists every tool.";

	// Models often write a namespace as a member: tools.a__b.c (or tools.a.b.c) calls tools.a__b__c. A namespace is a
	// frozen function holding the tools below it, never listed in tools; calling it, as models also do, says what to call.
	// Names compare by their \`__\`-separated segments, each but for case and punctuation: \`tools.MCP.Docs.search\` is
	// \`mcp__docs__search\`.
	const segmentsOf = (name) => name.split("__").map(comparable);
	const startsWith = (segments, start) => start.every((segment, index) => segments[index] === segment);
	const toolSegments = toolNames.map(segmentsOf);
	const namespaces = new Map();
	function namespaceOf(prefix) {
		if (namespaces.has(prefix)) return namespaces.get(prefix);
		const members = () => {};
		const keys = [];
		const segments = segmentsOf(prefix);
		toolNames.forEach((name, index) => {
			if (toolSegments[index].length <= segments.length || !startsWith(toolSegments[index], segments)) return;
			const key = name.split("__").slice(segments.length).join("__");
			if (keys.includes(key)) return;
			keys.push(key);
			Object.defineProperty(members, key, { value: tools[name], enumerable: true });
		});
		const label = "tools." + prefix;
		const called = () => {
			throw new TypeErrorCtor(
				label + " is a namespace, not a tool: call one of its tools, " + label + "." + keys[0] + "(args). " +
					(hasApi ? 'await api("' + prefix + '") shows them.' : "ALL_TOOLS lists every tool."),
			);
		};
		const value =
			keys.length === 0
				? pendingOf(prefix)
				: guard(
						Object.freeze(members),
						label,
						keys,
						toolsHint(prefix + "__"),
						(property) => namespaceOf(prefix + "__" + property),
						called,
					);
		namespaces.set(prefix, value);
		return value;
	}
	// A name under a pending namespace is a tool that may still arrive: a function calling it by the namespace's name and
	// the rest as written (the host matches that rest to a tool once there, as members are matched), under the longest
	// such namespace. It also holds the names below it (\`tools.mcp.a.b\` for a tool \`a__b\`). A namespace on the way to
	// one (\`mcp\` and \`mcp__docs\` for \`mcp__docs\`) holds such names below it and cannot be called.
	const pendingNamespaces = parse(pendingJson).map((name) => ({ name, segments: segmentsOf(name) }));
	function pendingOf(prefix) {
		const segments = segmentsOf(prefix);
		let under;
		for (const namespace of pendingNamespaces) {
			const below = segments.length > namespace.segments.length && startsWith(segments, namespace.segments);
			if (below && (under === undefined || namespace.segments.length > under.segments.length)) under = namespace;
		}
		if (under === undefined && !pendingNamespaces.some((namespace) => startsWith(namespace.segments, segments))) return undefined;
		const label = "tools." + prefix;
		const target =
			under === undefined
				? () => {}
				: caller("call", [under.name, ...prefix.split("__").slice(under.segments.length)].join("__"));
		return new Proxy(target, {
			get(object, property, receiver) {
				if (typeof property !== "string" || property === "then" || property === "toJSON") return undefined;
				if (under !== undefined && property in object) return Reflect.get(object, property, receiver);
				const found = namespaceOf(prefix + "__" + property);
				if (found === undefined) throw new TypeErrorCtor(label + "." + property + " does not exist.");
				return found;
			},
			apply(object, self, args) {
				if (under !== undefined) return Reflect.apply(object, self, args);
				throw new TypeErrorCtor(label + " is a namespace, not a tool: call one of its tools, " + label + ".<tool>(args).");
			},
		});
	}
	const toolsProxy = guard(tools, "tools", toolNames, toolsHint(""), namespaceOf);

	const globalNamespaces = new Map();
	for (const { name, spread } of parse(globalsJson)) {
		const fn = caller("global", name, spread);
		const dot = name.indexOf(".");
		if (dot === -1) {
			Object.defineProperty(globalThis, name, { value: fn, enumerable: true });
			continue;
		}
		const namespace = name.slice(0, dot);
		if (!globalNamespaces.has(namespace)) globalNamespaces.set(namespace, Object.create(null));
		globalNamespaces.get(namespace)[name.slice(dot + 1)] = fn;
	}
	for (const [namespace, members] of globalNamespaces) {
		Object.freeze(members);
		const value = guard(members, namespace, Object.keys(members));
		Object.defineProperty(globalThis, namespace, { value, enumerable: true });
	}

	// key -> JSON text. Sizes count key and JSON characters.
	const stored = new Map(Object.entries(parse(storeJson)));
	const writes = new Map();
	let storedChars = 0;
	for (const [key, json] of stored) storedChars += key.length + json.length;

	const STORE_HINT =
		"store() is for small state such as IDs or summaries. Show images with image(), keep large data in variables, or write it to a file with a tool.";

	function checkKey(name, key) {
		if (typeof key !== "string") throw new TypeError(name + "() key must be a string");
	}

	function store(key, value) {
		checkKey("store", key);
		const previous = stored.has(key) ? key.length + stored.get(key).length : 0;
		if (value === undefined) {
			stored.delete(key);
			storedChars -= previous;
			writes.set(key, undefined);
			return;
		}
		let json;
		try {
			json = stringify(value);
		} catch (error) {
			throw new TypeError("store(" + stringify(key) + ") value is not JSON-serializable: " + format(error));
		}
		if (json === undefined) {
			throw new TypeError("store(" + stringify(key) + ") value is not JSON-serializable");
		}
		if (json.length > ${R}) {
			throw new RangeError(
				"store(" + stringify(key) + ") value has " + json.length + " characters of JSON, more than the limit of ${R}. " +
					STORE_HINT,
			);
		}
		const next = storedChars - previous + key.length + json.length;
		if (next > ${z}) {
			throw new RangeError(
				"store is full: stored values would exceed ${z} characters of JSON. Delete keys with store(key, undefined). " +
					STORE_HINT,
			);
		}
		stored.set(key, json);
		storedChars = next;
		writes.set(key, json);
	}

	function load(key) {
		checkKey("load", key);
		const json = stored.get(key);
		return json === undefined ? undefined : parse(json);
	}

	function serializeWrites() {
		const entries = [];
		for (const [key, json] of writes) entries.push(json === undefined ? [key] : [key, json]);
		return stringify(entries);
	}

	Object.defineProperty(globalThis, "store", { value: store, enumerable: true });
	Object.defineProperty(globalThis, "load", { value: load, enumerable: true });

	let outputChars = 0;
	let outputItems = 0;

	// Past the output limits the script fails: done() reports the error, so catching it does not
	// resume output, and the host ends the script.
	function output(kind, data, mimeType) {
		if (finished) return;
		outputChars += data.length;
		outputItems++;
		if (outputChars > ${B} || outputItems > ${V}) {
			const error = new RangeErrorCtor(
				"script output exceeded the limit of ${B} characters or ${V} text(), image(), and console calls. " +
					"Print a summary instead, or write large data to a file with a tool.",
			);
			done(false, describeError(error));
			throw error;
		}
		bridge("output", kind, data, mimeType);
	}

	// Primitives become their string form, everything else JSON.
	function outputText(value) {
		if (value === undefined || value === null || typeof value !== "object" && typeof value !== "function") {
			return String(value);
		}
		const json = stringify(value);
		return json === undefined ? String(value) : json;
	}

	function text(value) {
		let rendered;
		try {
			rendered = outputText(value);
		} catch (error) {
			throw new TypeErrorCtor(error instanceof ErrorCtor ? error.message : String(error));
		}
		output("text", rendered);
	}

	function imageUrl(value) {
		if (typeof value === "string") return value;
		if (typeof value !== "object" || value === null || Array.isArray(value)) {
			throw new TypeErrorCtor(${JSON.stringify(H)});
		}
		if (value.image_url !== undefined) {
			if (typeof value.image_url !== "string") throw new TypeErrorCtor(${JSON.stringify(H)});
			return value.image_url;
		}
		if (typeof value.type !== "string") throw new TypeErrorCtor(${JSON.stringify(H)});
		if (value.type !== "image") {
			throw new TypeErrorCtor('image only accepts image blocks, got "' + value.type + '"');
		}
		if (typeof value.data !== "string" || value.data === "") throw new TypeErrorCtor("image expected image block data");
		if (value.data.toLowerCase().startsWith("data:")) return value.data;
		return "data:;base64," + value.data;
	}

	// Base64 of the signatures of the formats providers accept inline (PNG, JPEG except
	// JPEG-LS, GIF, "RIFF....WEBP"). Signatures start at byte 0, so their encodings are prefixes.
	const IMAGE_SIGNATURES = [
		["image/png", /^iVBORw0KGg/],
		["image/jpeg", /^[/]9j[/](?!9)/],
		["image/gif", /^R0lGOD[dl]h/],
		["image/webp", /^UklG.{8}RUJQ/],
	];

	function image(value) {
		const url = imageUrl(value);
		if (url === "") throw new TypeErrorCtor(${JSON.stringify(H)});
		const colon = url.indexOf(":");
		const scheme = colon === -1 ? "" : url.slice(0, colon).toLowerCase();
		if (scheme === "http" || scheme === "https") {
			throw new TypeErrorCtor("remote image URLs are not supported in tool outputs. Pass a base64 data URI instead");
		}
		const comma = url.indexOf(",");
		const header = comma === -1 ? [] : url.slice(colon + 1, comma).split(";");
		if (scheme !== "data" || comma === -1 || header.slice(1).every((part) => part.toLowerCase() !== "base64")) {
			throw new TypeErrorCtor("invalid image output. Pass a base64 data URI instead");
		}
		// Providers reject the whole request on a bad image, and a persisted image block would be
		// resent on every later turn. Line breaks from wrapped base64 are dropped. The declared type
		// is ignored in favor of the detected one, as providers also reject mismatches.
		const data = url.slice(comma + 1).replace(/\\s+/g, "");
		if (data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
			throw new TypeErrorCtor("invalid image output. The image data is not valid base64 (truncated or corrupted?)");
		}
		const head = data.slice(0, 16);
		const signature = IMAGE_SIGNATURES.find(([, pattern]) => pattern.test(head));
		if (!signature) {
			throw new TypeErrorCtor("invalid image output. The image data is not a PNG, JPEG, GIF, or WebP image");
		}
		output("image", data, signature[0]);
	}

	function exit() {
		let writesJson;
		try {
			writesJson = serializeWrites();
		} catch (error) {
			done(false, describeError(error));
			throw EXIT;
		}
		done(true, undefined, writesJson);
		throw EXIT;
	}

	const console = {};
	for (const level of ["log", "info", "warn", "error", "debug"]) {
		console[level] = (...args) => {
			output("console", args.map(format).join(" "));
		};
	}
	Object.freeze(console);

	Object.defineProperty(globalThis, "tools", { value: toolsProxy, enumerable: true });
	Object.defineProperty(globalThis, "ALL_TOOLS", { value: allTools, enumerable: true });
	Object.defineProperty(globalThis, "console", { value: console, enumerable: true });
	Object.defineProperty(globalThis, "text", { value: text, enumerable: true });
	Object.defineProperty(globalThis, "image", { value: image, enumerable: true });
	Object.defineProperty(globalThis, "exit", { value: exit, enumerable: true });

	return {
		settle(id, ok, payload, propertiesJson) {
			const entry = pending.get(id);
			if (!entry) return;
			pending.delete(id);
			if (!ok) {
				const error = new ErrorCtor(payload);
				if (propertiesJson !== undefined) {
					const properties = parse(propertiesJson);
					for (const key of Object.keys(properties)) {
						if (key === "name" || key === "message" || key === "stack") continue;
						Object.defineProperty(error, key, { value: properties[key], writable: true, enumerable: true, configurable: true });
					}
				}
				entry.reject(error);
				return;
			}
			let value;
			try {
				value = payload === undefined ? undefined : parse(payload);
			} catch (error) {
				entry.reject(error);
				return;
			}
			entry.resolve(value);
		},
		run(fn) {
			let promise;
			try {
				promise = fn();
			} catch (error) {
				done(false, describeError(error));
				return;
			}
			promiseThen.call(
				promise,
				(value) => {
					let json;
					try {
						json = serialize(value);
					} catch (error) {
						done(false, describeError(error));
						return;
					}
					done(true, json, serializeWrites());
				},
				(error) => {
					done(false, describeError(error));
				},
			);
		},
		stalled() {
			if (finished || pending.size > 0) return false;
			done(
				false,
				stringify({
					name: "Error",
					message:
						"The script is waiting on a promise that can never settle: no tool call is pending, and timers do not exist here.",
				}),
			);
			return true;
		},
	};
})`;function ne(e){let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return(t>>>0).toString(16).padStart(8,`0`)}ne(U);function W(){let e=Number(process.env.PI_CODEMODE_MAX_WORKERS);return Number.isInteger(e)&&e>0?e:2}const G=6e4;let K=0;const q=[];function re(e,t){return e?.aborted?Promise.resolve(`aborted`):new Promise(n=>{let r=t=>{clearTimeout(o),e?.removeEventListener(`abort`,a);let r=q.indexOf(i);r>=0&&q.splice(r,1),n(t)},i=()=>r(`reserved`),a=()=>r(`aborted`),o=setTimeout(()=>r(`timeout`),t);q.push(i),e?.addEventListener(`abort`,a,{once:!0}),J()})}function J(){for(;q.length>0&&K<W();)K++,q.shift()?.()}function ie(){K--,J()}const ae=new Set([`chat`,`image`,`classifier`]);function Y(e,t){return e.length>t?`${v(e,t-3)}...`:e}function oe(e){if(e===void 0)return``;try{return Y(JSON.stringify(e)??``,200)}catch{return``}}function se(e){return(e.content??[]).filter(e=>e.type===`text`).map(e=>e.text).join(`
`)}function X(e){if(typeof e==`string`&&ae.has(e))return e;throw Error(`Unknown model type ${JSON.stringify(e)}. Use "chat", "image", or "classifier".`)}function ce(e){if(e!=null){if(typeof e!=`string`)throw Error(`provider must be a string`);return e}}function Z(e){let t={...e};return delete t.headers,t}function Q(e){return`${/^[aeiou]/.test(e)?`an`:`a`} ${e}`}function $(e){if(e==null)return String(e);if(Array.isArray(e))return e.length===0?`an empty array`:`an array`;if(typeof e==`object`){let t=Object.keys(e);return t.length===0?`{}`:`{ ${t.slice(0,6).join(`, `)}${t.length>6?`, ...`:``} }`}return typeof e==`string`?`a string`:`a ${typeof e}`}function le(e){let t=e=>Error(`models.classify() ${e}. Expected context: { state: { ... }, images?: [{ type: "image", data: <base64>, mimeType }], questions: { <id>: { type: "choice", instructions, criteria: { <label>: <meaning> } } | { type: "score", instructions, criteria: [<lowest level>, ..., <highest level>] } | { type: "bool", instructions, criteria: { true: <meaning>, false: <meaning> } } } }. See "Classify" in ${f}.`);if(typeof e!=`object`||!e||Array.isArray(e))throw t(`expects a context object as its second argument, got ${$(e)}`);let{state:n,images:r,questions:i}=e;if(typeof n!=`object`||!n||Array.isArray(n))throw t(`context.state must be an object, got ${$(n)}`);if(r!==void 0){if(!Array.isArray(r))throw t(`context.images must be an array, got ${$(r)}`);r.forEach((e,n)=>{if(e?.type!==`image`||typeof e.data!=`string`||typeof e.mimeType!=`string`)throw t(`context.images[${n}] must be an image block, got ${$(e)}`)})}if(typeof i!=`object`||!i||Array.isArray(i)||Object.keys(i).length===0)throw t(`context.questions must map question IDs to questions, got ${$(i)}`);let a=e=>e.length>0&&e.every(e=>typeof e==`string`);for(let[e,n]of Object.entries(i)){let r=`context.questions.${e}`;if(typeof n!=`object`||!n||Array.isArray(n))throw t(`${r} must be a question object, got ${$(n)}`);let{type:i,instructions:o,criteria:s}=n;if(typeof o!=`string`)throw t(`${r}.instructions must be a string`);if(i===`choice`){if(typeof s!=`object`||!s||Array.isArray(s)||!a(Object.values(s)))throw t(`${r} is a "choice" question, so criteria must map each label to its meaning`)}else if(i===`score`){if(!Array.isArray(s)||!a(s))throw t(`${r} is a "score" question, so criteria must list the levels as strings, lowest first`)}else if(i===`bool`){let e=s;if(typeof e?.true!=`string`||typeof e.false!=`string`)throw t(`${r} is a "bool" question, so criteria must be { true: string, false: string }`)}else throw t(`${r}.type must be "choice", "score", or "bool", got ${JSON.stringify(i)}`)}return e}function ue(e){let t=e=>Error(`models.generateImages() ${e}. Expected context: { input: [{ type: "text", text: <prompt> }, ...optional { type: "image", data: <base64>, mimeType } references] }. See "Generate images" in ${f}.`);if(typeof e!=`object`||!e||Array.isArray(e))throw t(`expects a context object as its second argument, got ${$(e)}`);let{input:n}=e;if(!Array.isArray(n)||n.length===0)throw t(`context.input must be a non-empty array of blocks, got ${$(n)}`);return n.forEach((e,n)=>{if((e?.type!==`text`||typeof e.text!=`string`)&&(e?.type!==`image`||typeof e.data!=`string`||typeof e.mimeType!=`string`))throw t(`context.input[${n}] must be a text or image block, got ${$(e)}`)}),e}const de=new Set([`aspectRatio`,`size`]);function fe(e){if(e==null)return;let t=e=>Error(`models.generateImages() ${e}. Expected options: { aspectRatio?, size? }. See "Generate images" in ${f}.`);if(typeof e!=`object`||Array.isArray(e))throw t(`expects an options object as its third argument, got ${$(e)}`);let n=e,r=Object.keys(n).find(e=>!de.has(e));if(r!==void 0)throw t(`does not accept options.${r}`);let i={};if(n.aspectRatio!==void 0){if(typeof n.aspectRatio!=`string`||n.aspectRatio.trim().length===0)throw t(`options.aspectRatio must be a non-empty string, got ${$(n.aspectRatio)}`);i.aspectRatio=n.aspectRatio.trim()}if(n.size!==void 0){if(typeof n.size!=`string`||n.size.trim().length===0)throw t(`options.size must be a non-empty string, got ${$(n.size)}`);i.size=n.size.trim()}return Object.keys(i).length>0?i:void 0}function pe(e){let t=0,n=[];return async r=>{t>=e&&await new Promise(e=>n.push(e)),t++;try{return await r()}finally{t--,n.shift()?.()}}}function me(e){if(typeof e!=`object`||!e)return!1;let{set:t,delete:n}=e;return typeof t==`object`&&!!t&&Array.isArray(n)&&n.every(e=>typeof e==`string`)}function he(e){let t=new Map;for(let n of e)if(!(n.type!==`custom`||n.customType!==`codemode-store`||!me(n.data))){for(let e of n.data.delete)t.delete(e);for(let[e,r]of Object.entries(n.data.set))t.set(e,r)}return Object.fromEntries(t)}function ge(e){return typeof e==`string`?e:JSON.stringify(e)??String(e)}function _e(e){let t=e.filter(e=>e.type===`text`&&!e.console).length,n=[],r=[],i=0;for(let a of e)a.type===`image`?n.push(a):a.console?r.push(a.text):(i++,n.push({type:`text`,text:t>1?`==> text ${i}/${t} <==\n${a.text}`:a.text}));return r.length>0&&n.push({type:`text`,text:`<console_output>\n${r.join(`
`)}\n</console_output>`}),n}function ve(e){let t=[],n=[],r=``,i=()=>{n.length>0&&t.push({type:`text`,text:n.join(``)}),n=[],r=``};for(let a of e){if(a.type!==`text`){i(),t.push(a);continue}r!==``&&!r.endsWith(`
`)&&(n.push(`
`),r=`
`),n.push(a.text),a.text!==``&&(r=a.text)}return i(),t}function ye(e){return e.length===0?`No tool calls were made.`:`Tool calls made before the failure (they are not undone): ${e.map(e=>`${e.name} (${e.status})`).join(`, `)}`}function be(e,t){let{error:n}=e;return`${n.kind===`script`?n.stack??`${n.name??`Error`}: ${n.message}`:n.kind===`timeout`?`Script timed out: ${n.message}`:n.kind===`aborted`?`Script aborted: ${n.message}`:`Script sandbox failed: ${n.message}`}\n\n${ye(t)}`}async function xe(t){try{return{path:await e(`pi-codemode`,`.txt`,t)}}catch(e){return{error:e instanceof Error?e.message:String(e)}}}const Se={"image/png":`.png`,"image/jpeg":`.jpg`,"image/gif":`.gif`,"image/webp":`.webp`};async function Ce(t){let n=new Map,r=async({data:t,mimeType:n})=>{let r=Buffer.from(t,`base64`),i=`${n}, ${g(r.length)}`,a=Se[n];if(!a)throw Error(`No file extension for image type ${n}`);try{return`[Image saved to ${await e(`pi-codemode`,a,r)} (${i})]`}catch(e){return`[Image (${i}) could not be saved: ${e instanceof Error?e.message:String(e)}]`}};return(await Promise.all(t.map(async e=>{if(e.type!==`image`)return[e];let t=n.get(e.data);return t||(t=r(e),n.set(e.data,t)),[{type:`text`,text:await t},e]}))).flat()}async function we(e,t){let n=e.filter(e=>e.type===`text`).map(e=>e.text),r=n.join(`
`),i=t*4;if(n.length===0||r.length<=i)return{items:e};let a=Math.floor(i/2),o=i-a,s=r.length-a-o,c=v(r,a),l=y(r,o),u=`Warning: truncated output (original token count: ${Math.ceil(r.length/4)})\nTotal output lines: ${r.split(`
`).length}\n\n${c}…${Math.ceil(s/4)} tokens truncated…${l}`,d=await xe(r);return u+=`path`in d?`\n\n[Full output: ${d.path} (read with offset/limit)]`:`\n\n[Could not save the full output: ${d.error}]`,{items:[{type:`text`,text:u},...e.filter(e=>e.type===`image`)],...`path`in d?{fullOutputPath:d.path}:{}}}function Te(e,t){let{result:n}=t;if(e.outputSchema&&n.structuredContent!==void 0)return n.structuredContent;let r=se(n);if(t.isError)throw Error(r||`Tool "${e.name}" failed`);return r}async function Ee(e,r,i,a,o,s={}){let f=performance.now(),{code:p,options:g}=n(r.code),_=[],v,y=0,b=e=>{y+=e},x=e=>{v=v?t(v,e):e},S=()=>({calls:_.map(e=>({...e}))}),C=()=>a?.({content:[],details:S()});C();let w=o?l(o.tools):[],ee=s.getToolGuidelines?.(),T=new Map(w.map(e=>[e.name,u(d(e,ee?.get(e.name)))])),E={start:(t,n)=>{let r={id:`${e}/?`,name:t,args:oe(n),status:`running`};return _.push(r),C(),{record:r,startedAt:performance.now()}},run:async({record:e,startedAt:t},n,r,i)=>{if(!o)throw Error(`Tool calls need a session`);e.name=n.name;let a=await o.executeTool(n.name,r,{signal:i});return e.id=a.toolCall.id,e.durationMs=performance.now()-t,a.isError?(e.status=i.aborted?`cancelled`:`error`,e.error=Y(se(a.result)||`Tool "${n.name}" failed`,500)):e.status=`ok`,C(),Te(n,a)},fail:({record:e,startedAt:t},n,r)=>{e.durationMs=performance.now()-t,e.status=r.aborted?`cancelled`:`error`,e.error=Y(n instanceof Error?n.message:String(n),500),C()}},D=w.map(e=>({name:e.name,description:T.get(e.name),execute:(t,{signal:n})=>E.run(E.start(e.name,t),e,t,n)})),O=De(o,s,E),k=g.timeoutMs??1/0,A=performance.now(),j=await re(i,Math.min(k,G)),M=performance.now()-A;if(j!==`reserved`){let e=((performance.now()-f)/1e3).toFixed(1),t=i?.reason,n=j===`aborted`?`Script aborted: ${t instanceof Error?t.message:`Execution aborted`}`:k<=G?`Script timed out: Execution timed out after ${k} ms while waiting for a free codemode worker`:`No codemode worker became free within ${G/1e3} seconds. All ${W()} workers, shared by every session in this process, are held by other scripts. Retry after they finish.`;return{content:[{type:`text`,text:`Script failed\nWall time ${e} seconds\nOutput:\n`},{type:`text`,text:`Script error:\n${n}\n\nThe script did not start.`}],details:S(),isError:!0}}let N=!0,P,I;try{P=new te({tools:D,globals:[...ke(w,O,s),...s.models&&o?Ae(o.modelRegistry,e,o.sessionManager.getSessionId(),_,C,x,b):[]],timeoutMs:Math.max(1,Math.round(k-M)),memoryLimitBytes:268435456,wasm:F(h()),workerUrl:m(),acquireWorker:()=>{if(!N)throw Error(`The script already settled`);return N=!1,ie}});let t=o?he(o.sessionManager.getBranch()):{};I=await P.execute(p,{signal:i,store:t,pendingNamespaces:O.names,executePending:O.execute})}finally{await P?.close(),N&&(N=!1,ie())}for(let e of _)e.status===`running`&&(e.status=`cancelled`);let L=[...I.output];if(I.ok){let{set:e,delete:t}=I.storeWrites;(Object.keys(e).length>0||t.length>0)&&s.appendEntry?.(c,{set:e,delete:t}),I.value!==void 0&&L.push({type:`text`,text:ge(I.value)})}let R=_e(L);I.ok||R.push({type:`text`,text:`Script error:\n${be(I,_)}`}),y>0&&!R.some(e=>e.type===`image`)&&R.push({type:`text`,text:`Note: models.generateImages() returned ${y} image${y===1?``:`s`} that the script did not show. Show each image block of result.output with image(block).`});let z=await we(ve(R),g.maxOutputTokens??1e4),B=ve(await Ce(z.items)),V=((performance.now()-f)/1e3).toFixed(1),H=`${I.ok?`Script completed`:`Script failed`}\nWall time ${V} seconds\nOutput:\n`,U=S();return z.fullOutputPath&&(U.fullOutputPath=z.fullOutputPath),{content:[{type:`text`,text:H},...B],details:U,...v?{usage:v}:{},...I.ok?{}:{isError:!0}}}function De(e,t,n){let r=e?t.getPendingNamespaces?.()??[]:[],i=r.map(({namespace:e})=>e.name),o=new Map;for(let e of r)e.ready.then(()=>o.set(e,{ok:!0}),t=>o.set(e,{ok:!1,reason:t instanceof Error?t.message:String(t)}));let c=e=>r.filter(({namespace:t})=>e.includes(t.name)),u=t=>e?l(e.tools).filter(e=>e.name.startsWith(`${t}__`)):[],d=(e,t)=>{let n=t.namespace.name,r=o.get(t),i=r===void 0?`${n} is still connecting after a minute`:r.ok?void 0:`${n} failed to connect: ${r.reason}`;if(i!==void 0)return`Tool "${e}" is not available: ${i}`;let a=u(n).map(e=>e.name);return a.length===0?`Tool "${e}" is not available: ${n} has no tools`:`Tool "${e}" is not available: ${n} has no such tool. Its tools: ${a.slice(0,10).join(`, `)+(a.length>10?`, ...`:``)}`};return{names:i,waitFor:(e,t)=>Oe(c(e),t),stillPending:()=>r.filter(e=>!o.has(e)).map(({namespace:e})=>e),arrived:()=>i.flatMap(u),settled:()=>o.size,execute:async(e,t,{signal:r})=>{let o=c([a(e,i)])[0],l=n.start(e,t),f;try{if(await Oe([o],r),f=s(u(o.namespace.name),e),!f)throw Error(d(e,o))}catch(e){throw n.fail(l,e,r),e}return n.run(l,f,t,r)}}}async function Oe(e,t){if(e.length===0)return;let n,r=Promise.race([Promise.allSettled(e.map(e=>e.ready)),new Promise(e=>{n=setTimeout(e,6e4)})]);try{await _(r,t)}finally{clearTimeout(n)}}function ke(e,t,n){let i,a=()=>{let r=n.getToolGuidelines?.(),i=new Map,a=new Set(e.map(e=>e.name)),o=[...e,...t.arrived().filter(e=>!a.has(e.name))].map(e=>{let t=n.getToolNamespace?.(e.name);return t&&!i.has(t.name)&&i.set(t.name,t),{...d(e,r?.get(e.name)),namespace:t?.name}});for(let e of t.stillPending())i.set(e.name,{...i.get(e.name)??e,pending:!0});return{tools:o,namespaces:[...i.values()]}},s=()=>(i?.settled!==t.settled()&&(i={built:a(),settled:t.settled()}),i.built);return o.map(e=>({name:e,spread:!0,execute:async(n,{signal:i})=>{let a=r(s(),e,n).flatMap(e=>e.pending===!0?[e.name]:[]);return await t.waitFor(a,i),p(s(),e,n)}}))}function Ae(e,t,n,r,i,a,o){let s=pe(4),c=0,l=async(n,o,[l,u],d,f)=>{let p=`List the ${o} models you can use with models.getAvailableOfType("${o}").`,m=l;if(typeof m?.provider!=`string`||typeof m.id!=`string`){let e=l==null?` models.getModelOfType() returns undefined for an unknown provider or id.`:``;throw Error(`${n}() expects ${Q(o)} model as its first argument, got ${$(l)}.${e} ${p}`)}let h=m.provider,g=m.id,_=`${h}/${g}`,v=e.getModelOfType(o,h,g);if(!v){let t=[...ae].find(t=>t!==o&&e.getModelOfType(t,h,g)!==void 0);throw Error(t?`"${_}" is ${Q(t)} model, not ${Q(o)} model. ${p}`:`Unknown ${o} model "${_}". ${p}`)}let y=d(u),b={id:`${t}/${n}/${++c}`,name:n,args:`${v.provider}/${v.id}`,status:`running`};r.push(b),i();let x=performance.now(),S=await s(()=>f(v,y));return b.durationMs=performance.now()-x,b.status=S.stopReason===`stop`?`ok`:S.stopReason===`aborted`?`cancelled`:`error`,S.errorMessage&&(b.error=Y(S.errorMessage,500)),S.usage&&(b.cost=S.usage.cost.total,a(S.usage)),i(),S};return Object.entries({"models.getModelsOfType":t=>{let[n,r]=t;return e.getModelsOfType(X(n),ce(r)).map(Z)},"models.getAvailableOfType":async(t,{signal:n})=>{let[r,i]=t;return(await e.getAvailableOfType(X(r),ce(i),{signal:n})).map(Z)},"models.getModelOfType":t=>{let[n,r,i]=t;if(typeof r!=`string`||typeof i!=`string`)throw Error(`models.getModelOfType(type, provider, id) expects three strings, got (${t.map($).join(`, `)}). The provider and the id are separate arguments, for example models.getModelOfType("classifier", "typesafe", "jev-latest").`);let a=e.getModelOfType(X(n),r,i);return a===void 0?void 0:Z(a)},"models.classify":(t,{signal:r})=>l(`models.classify`,`classifier`,t,le,(t,i)=>e.classify(t,i,{signal:r,...n?{sessionId:n}:{}})),"models.generateImages":(t,{signal:r})=>{let[,,i]=t;return l(`models.generateImages`,`image`,t,e=>({context:ue(e),options:fe(i)}),async(t,{context:i,options:a})=>{let s=await e.generateImages(t,i,{...a,signal:r,...n?{sessionId:n}:{}});return o(s.output.filter(e=>e.type===`image`).length),s})}}).map(([e,t])=>({name:e,spread:!0,execute:t}))}export{Ee as executeCodemode,he as readCodemodeStore};