import{parentPort as e,workerData as t}from"node:worker_threads";function n(e){return typeof e==`object`&&!!e&&e.type===`result`}function r(e){return{clock_time_get(t,n,r){let i=e(),a=new DataView(i.buffer);if(t===0||t===1){let e=BigInt(Date.now())*1000000n;return a.setBigUint64(r,e,!0),0}return 52},fd_write(t,n,r,i){let a=e(),o=new DataView(a.buffer),s=new Uint8Array(a.buffer),c=0;if(t!==1&&t!==2)return 8;for(let e=0;e<r;e++){let r=o.getUint32(n+e*8,!0),i=o.getUint32(n+e*8+4,!0),a=s.slice(r,r+i),l=new TextDecoder().decode(a);t===1?typeof process<`u`&&process.stdout?process.stdout.write(l):console.log(l):typeof process<`u`&&process.stderr?process.stderr.write(l):console.error(l),c+=i}return o.setUint32(i,c,!0),0},fd_close(e){return 52},fd_fdstat_get(t,n){let r=e(),i=new DataView(r.buffer);return t===1||t===2?(i.setUint8(n,2),i.setUint16(n+2,0,!0),i.setBigUint64(n+8,0n,!0),i.setBigUint64(n+16,0n,!0),0):8},fd_seek(e,t,n,r){return 52},random_get(t,n){let r=e(),i=new Uint8Array(r.buffer,t,n);if(typeof crypto<`u`&&crypto.getRandomValues)crypto.getRandomValues(i);else for(let e=0;e<n;e++)i[e]=Math.floor(Math.random()*256);return 0}}}const i=new TextDecoder;function a(e,t){let n=new Uint8Array(e.buffer),r=t;for(;n[r]!==0;)r++;if(r===t)return{};let a=i.decode(n.slice(t,r)),o={};for(let e of a.split(`
`)){let t=e.indexOf(`=`);t>0&&(o[e.slice(0,t)]=e.slice(t+1))}return o}function o(e,t){let n=`qjs_ext_${e.name.replace(/-/g,`_`)}_versions`,r=e.instance.exports[n];if(typeof r!=`function`)return;let i=r();if(i!==0)return a(t,i)}function s(e,t){let n=0,r=0;for(;t.value<e.length;){let i=e[t.value++];if(n|=(i&127)<<r,!(i&128))break;r+=7}return n}function c(e){let t=WebAssembly.Module.customSections(e,`dylink.0`);if(t.length===0)return null;let n=new Uint8Array(t[0]),r={value:0},i={memorySize:0,memoryAlignment:0,tableSize:0,tableAlignment:0,needed:[]};for(;r.value<n.length;){let e=s(n,r),t=s(n,r),a=r.value+t;if(e===1)i.memorySize=s(n,r),i.memoryAlignment=s(n,r),i.tableSize=s(n,r),i.tableAlignment=s(n,r);else if(e===2){let e=s(n,r);for(let t=0;t<e;t++){let e=s(n,r),t=new TextDecoder().decode(n.slice(r.value,r.value+e));r.value+=e,i.needed.push(t)}}r.value=a}return i}async function l(e,t,n,r,i,a){let s;s=e.wasm instanceof WebAssembly.Module?e.wasm:await WebAssembly.compile(e.wasm);let l=c(s);if(!l)throw Error(`Extension "${e.name}" is not a WASM shared library (missing dylink.0 section)`);let u=t.memory,d=t.__indirect_function_table,f=t.__stack_pointer,p=t.malloc;if(!u)throw Error(`Main module does not export memory`);if(!d)throw Error(`Main module does not export __indirect_function_table`);if(!p)throw Error(`Main module does not export malloc`);let m,h;if(a)m=a.memoryBase,h=a.tableBase;else if(l.memorySize>0){if(m=p(l.memorySize),m===0)throw Error(`Failed to allocate ${l.memorySize} bytes for extension "${e.name}"`);new Uint8Array(u.buffer,m,l.memorySize).fill(0)}else m=0;a?(h=a.tableBase,h+l.tableSize>d.length&&d.grow(h+l.tableSize-d.length)):(h=d.length,l.tableSize>0&&d.grow(l.tableSize));let g=WebAssembly.Module.imports(s),_={env:{},"GOT.mem":{},"GOT.func":{}};if(g.some(e=>e.module===`wasi_snapshot_preview1`)){let t=e.wasi&&i?e.wasi(i):void 0;_.wasi_snapshot_preview1={...n,...t,...r}}let v=new Set(WebAssembly.Module.exports(s).filter(e=>e.kind===`function`).map(e=>e.name)),y=new Set;for(let n of g)if(n.module===`env`){if(n.name===`memory`&&n.kind===`memory`)_.env.memory=u;else if(n.name===`__indirect_function_table`&&n.kind===`table`)_.env.__indirect_function_table=d;else if(n.name===`__memory_base`&&n.kind===`global`)_.env.__memory_base=new WebAssembly.Global({value:`i32`,mutable:!1},m);else if(n.name===`__table_base`&&n.kind===`global`)_.env.__table_base=new WebAssembly.Global({value:`i32`,mutable:!1},h);else if(n.name===`__stack_pointer`&&n.kind===`global`)_.env.__stack_pointer=f;else if(n.kind===`function`){let r=t[n.name];r&&typeof r==`function`?_.env[n.name]=r:(y.add(n.name),_.env[n.name]=()=>{throw Error(`Extension "${e.name}" called unresolved symbol: env.${n.name}`)})}else if(n.kind===`global`){let e=t[n.name];e instanceof WebAssembly.Global?_.env[n.name]=e:_.env[n.name]=new WebAssembly.Global({value:`i32`,mutable:!0},0)}}else if(n.module===`GOT.mem`&&n.kind===`global`)_[`GOT.mem`][n.name]=new WebAssembly.Global({value:`i32`,mutable:!0},0);else if(n.module===`GOT.func`&&n.kind===`global`){let e=t[n.name];if(e&&typeof e==`function`){let t=d.length;d.grow(1),d.set(t,e),_[`GOT.func`][n.name]=new WebAssembly.Global({value:`i32`,mutable:!0},t)}else _[`GOT.func`][n.name]=new WebAssembly.Global({value:`i32`,mutable:!0},0)}let b=[...y].filter(e=>v.has(e)),x={};for(let t of b){let n={target:null};x[t]=n,_.env[t]=(...r)=>{if(!n.target)throw Error(`Extension "${e.name}" called unresolved symbol during init: env.${t}`);return n.target(...r)}}let S=await WebAssembly.instantiate(s,_),C=S.exports;for(let e of b){let t=C[e];typeof t==`function`&&(x[e].target=t)}typeof C.__wasm_apply_data_relocs==`function`&&C.__wasm_apply_data_relocs(),typeof C.__wasm_call_ctors==`function`&&C.__wasm_call_ctors();let w=e.initFn??`qjs_ext_${e.name.replace(/-/g,`_`)}_init`,T={name:e.name,module:s,instance:S,dylink:l,memoryBase:m,tableBase:h,initFn:w};return T.versions=o(T,u),T}function u(e,t){let n=e.instance.exports[e.initFn];if(typeof n!=`function`)throw Error(`Extension "${e.name}" does not export init function "${e.initFn}"`);let r=n(t.qjs_get_context_ptr(),t.qjs_get_runtime_ptr());if(r!==0)throw Error(`Extension "${e.name}" init function returned error code ${r}`)}async function d(e,t,n,r,i,a){let o=[];for(let s of t){let t=e.find(e=>e.name===s.name);if(!t)throw Error(`Extension "${s.name}" required by snapshot but not provided`);let c=await l(t,n,r,i,a,{memoryBase:s.memoryBase,tableBase:s.tableBase});c.initFn=s.initFn,o.push(c)}return o}var f=function(e,t,n){if(t!=null){if(typeof t!=`object`&&typeof t!=`function`)throw TypeError(`Object expected.`);var r,i;if(n){if(!Symbol.asyncDispose)throw TypeError(`Symbol.asyncDispose is not defined.`);r=t[Symbol.asyncDispose]}if(r===void 0){if(!Symbol.dispose)throw TypeError(`Symbol.dispose is not defined.`);r=t[Symbol.dispose],n&&(i=r)}if(typeof r!=`function`)throw TypeError(`Object not disposable.`);i&&(r=function(){try{i.call(this)}catch(e){return Promise.reject(e)}}),e.stack.push({value:t,dispose:r,async:n})}else n&&e.stack.push({async:!0});return t},p=(function(e){return function(t){function n(n){t.error=t.hasError?new e(n,t.error,`An error was suppressed during disposal.`):n,t.hasError=!0}var r,i=0;function a(){for(;r=t.stack.pop();)try{if(!r.async&&i===1)return i=0,t.stack.push(r),Promise.resolve().then(a);if(r.dispose){var e=r.dispose.call(r.value);if(r.async)return i|=2,Promise.resolve(e).then(a,function(e){return n(e),a()})}else i|=1}catch(e){n(e)}if(i===1)return t.hasError?Promise.reject(t.error):Promise.resolve();if(t.hasError)throw t.error}return a()}})(typeof SuppressedError==`function`?SuppressedError:function(e,t,n){var r=Error(n);return r.name=`SuppressedError`,r.error=e,r.suppressed=t,r});const m={DATE:1,EVAL:2,REGEXP:4,JSON:8,PROXY:16,MAP_SET:32,TYPED_ARRAYS:64,PROMISE:128,BIG_INT:256,WEAK_REF:512,PERFORMANCE:1024,DOM_EXCEPTION:2048,ATOB_BTOA:4096,ALL:4294967295},h=1363825491;var g=class e{exports;module;instance;encoder=new TextEncoder;decoder=new TextDecoder;disposed=!1;hostCallbacks=new Map;nextInternalId=1;interruptHandler=null;unhandledRejectionHandler=null;moduleNormalizeHandler=null;moduleLoadHandler=null;timezoneOffsetHandler=null;_global=null;_versions=null;_undefined=null;_null=null;_true=null;_false=null;_ownedHandles=new Set;_activeScope=null;loadedExtensions=[];constructor(e){this.module=e,this.instance=null,this.exports=null}setInstance(e){this.instance=e,this.exports=e.exports}get versions(){if(this.assertNotDisposed(),!this._versions){let e={"quickjs-wasi":`3.6.2`,quickjs:this.readCString(this.exports.qjs_get_quickjs_version())};for(let t of this.loadedExtensions)t.versions&&Object.assign(e,t.versions);this._versions=e}return this._versions}get global(){return this._global||=new w(this,this.exports.qjs_get_global(),!0),this._global}get undefined(){return this._undefined||=new w(this,this.exports.qjs_get_undefined(),!0),this._undefined}get null(){return this._null||=new w(this,this.exports.qjs_get_null(),!0),this._null}get true(){return this._true||=new w(this,this.exports.qjs_get_true(),!0),this._true}get false(){return this._false||=new w(this,this.exports.qjs_get_false(),!0),this._false}static async create(t){let n=e.normalizeOptions(t),r=await e.resolveModule(n.wasm),i=new e(r),{instance:a,wasiBuiltins:o,wasiUserOverrides:s,memoryProxy:c}=await e.instantiate(r,i,n.wasi);if(i.setInstance(a),i.exports._initialize(),(n.intrinsics===void 0?i.exports.qjs_init():i.exports.qjs_init2(n.intrinsics))!==0)throw Error(`Failed to initialize QuickJS runtime`);if(n.extensions){let e=a.exports;for(let t of n.extensions){let n=await l(t,e,o,s,c);i.loadedExtensions.push(n),u(n,e)}}return e.applyLimits(i,n),i}static async restore(t,n){let r=e.normalizeOptions(n),i=await e.resolveModule(r.wasm),a=new e(i),{instance:o,wasiBuiltins:s,wasiUserOverrides:c,memoryProxy:l}=await e.instantiate(i,a,r.wasi);a.setInstance(o);let u=o.exports,f=a.exports.memory,p=f.buffer.byteLength/65536,m=Math.ceil(t.memory.byteLength/65536);return m>p&&f.grow(m-p),t.extensions.length>0&&(a.loadedExtensions=await d(r.extensions??[],t.extensions,u,s,c,l)),new Uint8Array(f.buffer).set(t.memory),a.exports.qjs_set_runtime_and_context(t.runtimePtr,t.contextPtr),a.exports.__stack_pointer.value=t.stackPointer,e.applyLimits(a,r),a}static serializeSnapshot(e){let t=new TextEncoder,n=4,r=[],i=[];for(let a of e.extensions){let e=t.encode(a.name),o=t.encode(a.initFn);r.push(e),i.push(o),n+=4+e.length+4+4+4+o.length}let a=24+n+e.memory.byteLength,o=new ArrayBuffer(a),s=new DataView(o),c=new Uint8Array(o);s.setUint32(0,h,!1),s.setUint8(4,2),s.setUint32(8,e.memory.byteLength,!0),s.setUint32(12,e.stackPointer,!0),s.setUint32(16,e.runtimePtr,!0),s.setUint32(20,e.contextPtr,!0);let l=24;s.setUint32(l,e.extensions.length,!0),l+=4;for(let t=0;t<e.extensions.length;t++){let n=e.extensions[t],a=r[t],o=i[t];s.setUint32(l,a.length,!0),l+=4,c.set(a,l),l+=a.length,s.setUint32(l,n.memoryBase,!0),l+=4,s.setUint32(l,n.tableBase,!0),l+=4,s.setUint32(l,o.length,!0),l+=4,c.set(o,l),l+=o.length}return c.set(e.memory,l),c}static deserializeSnapshot(e){if(e.length<24)throw Error(`Invalid snapshot: too small`);let t=new DataView(e.buffer,e.byteOffset,e.byteLength),n=t.getUint32(0,!1);if(n!==h)throw Error(`Invalid snapshot: bad magic (expected 0x${h.toString(16)}, got 0x${n.toString(16)})`);let r=t.getUint8(4);if(r!==2&&r!==1)throw Error(`Unsupported snapshot version: ${r} (expected 2)`);let i=t.getUint32(8,!0),a=t.getUint32(12,!0),o=t.getUint32(16,!0),s=t.getUint32(20,!0),c=[],l=24;if(r>=2){let n=t.getUint32(24,!0),r=28,i=new TextDecoder;for(let a=0;a<n;a++){let n=t.getUint32(r,!0);r+=4;let a=i.decode(e.slice(r,r+n));r+=n;let o=t.getUint32(r,!0);r+=4;let s=t.getUint32(r,!0);r+=4;let l=t.getUint32(r,!0);r+=4;let u=i.decode(e.slice(r,r+l));r+=l,c.push({name:a,memoryBase:o,tableBase:s,initFn:u})}l=r}let u=l+i;if(e.length<u)throw Error(`Invalid snapshot: expected ${u} bytes, got ${e.length}`);return{memory:e.slice(l,l+i),stackPointer:a,runtimePtr:o,contextPtr:s,extensions:c}}static normalizeOptions(e){if(!e)return{wasm:void 0};if(e instanceof WebAssembly.Module)return{wasm:e};if(typeof e==`object`&&(`wasm`in e||`wasi`in e||`memoryLimit`in e||`maxStackSize`in e||`interruptHandler`in e||`onUnhandledRejection`in e||`moduleLoader`in e||`intrinsics`in e||`extensions`in e||`timezoneOffset`in e)){let t=e;if(t.maxStackSize!==void 0&&(!Number.isInteger(t.maxStackSize)||t.maxStackSize<0||t.maxStackSize>524288))throw RangeError(`maxStackSize must be an integer between 0 and 524288`);return t}return{wasm:e}}static applyLimits(e,t){t.memoryLimit!==void 0&&e.exports.qjs_set_memory_limit(t.memoryLimit),t.maxStackSize!==void 0&&e.exports.qjs_set_max_stack_size(t.maxStackSize),t.interruptHandler&&(e.interruptHandler=t.interruptHandler,e.exports.qjs_set_interrupt_handler(1)),t.onUnhandledRejection&&(e.unhandledRejectionHandler=t.onUnhandledRejection,e.exports.qjs_set_promise_rejection_handler(1)),t.moduleLoader&&(e.moduleLoadHandler=t.moduleLoader.load,e.moduleNormalizeHandler=t.moduleLoader.normalize??null,e.exports.qjs_set_module_loader(1));let n=t.timezoneOffset;if(typeof n==`function`)e.timezoneOffsetHandler=e=>-n(e)*60;else if(typeof n==`number`){let t=-n*60;e.timezoneOffsetHandler=()=>t}else e.timezoneOffsetHandler=e=>-new Date(e*1e3).getTimezoneOffset()*60}static async resolveModule(e){if(e instanceof WebAssembly.Module)return e;if(e)return WebAssembly.compile(e);throw TypeError("QuickJS: `wasm` option is required. Provide WASM bytes or a compiled `WebAssembly.Module`. The binary is shipped at `quickjs-wasi/quickjs.wasm` and can be loaded via your environment's preferred mechanism (e.g. `fetch()`, `node:fs/promises`, or a bundler import like Vite's `?url`).")}static async instantiate(e,t,n){let i=null,a=new Proxy({},{get(e,t){return i[t]}}),o=r(()=>i),s=n?n(a):void 0,c={...o,...s},l=(e,n,r,i,a)=>t.handleHostCall(e,n,r,i,a),u=()=>t.interruptHandler?+!!t.interruptHandler():0,d=(e,n,r)=>{if(!t.unhandledRejectionHandler){t.exports.qjs_free_value(e),t.exports.qjs_free_value(n);return}let i=new w(t,e),a=new w(t,n);try{t.unhandledRejectionHandler(i,a,r!==0)}finally{i.dispose(),a.dispose()}},f=e=>{let n=t.newError(e instanceof Error?e:String(e));t.exports.qjs_throw(n.ptr),n.dispose()},p=(e,t)=>{if(typeof e==`string`)return e;let n=typeof e==`object`&&e&&typeof e.then==`function`?`a Promise`:`type ${typeof e}`;throw TypeError(`moduleLoader.${t} must synchronously return a string (got ${n}). Async module loading is not supported. Pre-fetch module sources instead (see the "ES Modules" section of the quickjs-wasi README).`)},m=await WebAssembly.instantiate(e,{env:{host_call:l,host_interrupt:u,host_promise_rejection:d,host_module_normalize:(e,n)=>{if(!t.moduleNormalizeHandler){let e=t.readCString(n);return t.writeString(e).ptr}let r=t.readCString(e),i=t.readCString(n);try{let e=p(t.moduleNormalizeHandler(r,i),`normalize`);return t.writeString(e).ptr}catch(e){return f(e),0}},host_module_load:(e,n)=>{if(!t.moduleLoadHandler)return 0;let r=t.readCString(e);try{let e=p(t.moduleLoadHandler(r),`load`),{ptr:i,len:a}=t.writeString(e);return new Uint32Array(t.exports.memory.buffer,n,1)[0]=a,i}catch(e){return f(e),0}},host_get_timezone_offset:(e,n)=>{let r=Number(BigInt(e)<<32n|BigInt(n>>>0));return t.timezoneOffsetHandler?t.timezoneOffsetHandler(r):0}},wasi_snapshot_preview1:c});return i=m.exports.memory,{instance:m,wasiBuiltins:o,wasiUserOverrides:s,memoryProxy:a}}handleHostCall(e,t,n,r,i){let a=this.decoder.decode(new Uint8Array(this.exports.memory.buffer,e,t)),o=this.hostCallbacks.get(a);if(!o){let e=this.newError(`Host callback "${a}" is not registered: it was unregistered, its ephemeral function handle was disposed, or it was never re-registered after a snapshot restore.`);return this.exports.qjs_throw(e.ptr),e.dispose(),0}let s=new w(this,n,!1,!0),c=[];if(r>0&&i!==0){let e=new DataView(this.exports.memory.buffer);for(let t=0;t<r;t++){let n=e.getUint32(i+t*4,!0);c.push(new w(this,n,!1,!0))}}try{let e=o.call(s,...c);return this.exports.qjs_dup_value(e.ptr)}catch(e){let t=this.newError(e instanceof Error?e:String(e));return this.exports.qjs_throw(t.ptr),t.dispose(),0}}writeString(e){let t=x(e),n=this.exports.wasm_malloc(t.length+1);if(n===0)throw Error(`wasm_malloc failed`);let r=new Uint8Array(this.exports.memory.buffer);return r.set(t,n),r[n+t.length]=0,{ptr:n,len:t.length}}readCString(e){let t=new Uint8Array(this.exports.memory.buffer),n=e;for(;t[n]!==0;)n++;return this.decoder.decode(t.slice(e,n))}throwIfException(e){if(this.exports.qjs_is_exception(e.ptr)!==0){let t=this.getException();throw e.dispose(),this._ownedHandles.add(t),new C(t)}return e}evalCode(e,t=`<eval>`,n=0){this.assertNotDisposed();let r=this.writeString(e),i=this.writeString(t),a=this.exports.qjs_eval(r.ptr,r.len,i.ptr,n);return this.exports.wasm_free(r.ptr),this.exports.wasm_free(i.ptr),this.throwIfException(new w(this,a))}compile(e,t=`<compile>`,n=0,r=0){this.assertNotDisposed();let i=this.writeString(e),a=this.writeString(t),o=this.exports.wasm_malloc(4),s=this.exports.qjs_compile(i.ptr,i.len,a.ptr,n,r,o);if(this.exports.wasm_free(i.ptr),this.exports.wasm_free(a.ptr),s===0){this.exports.wasm_free(o);let e=this.getException();throw Error(`Compilation error: ${e.toString()}`)}let c=new Uint32Array(this.exports.memory.buffer,o,1)[0];this.exports.wasm_free(o);let l=new Uint8Array(this.exports.memory.buffer,s,c).slice();return this.exports.wasm_free(s),l}evalBytecode(e){this.assertNotDisposed();let t=this.exports.wasm_malloc(e.byteLength);new Uint8Array(this.exports.memory.buffer,t,e.byteLength).set(e);let n=this.exports.qjs_eval_bytecode(t,e.byteLength);return this.exports.wasm_free(t),this.throwIfException(new w(this,n))}executePendingJobs(){this.assertNotDisposed();let e=0;for(;this.exports.qjs_is_job_pending();){if(this.exports.qjs_execute_pending_job()<0){let e=this.getException();throw Error(`Job execution error: ${e.toString()}`)}e++}return e}runGC(){this.assertNotDisposed(),this.exports.qjs_run_gc()}get gcThreshold(){return this.assertNotDisposed(),this.exports.qjs_get_gc_threshold()}set gcThreshold(e){this.assertNotDisposed(),this.exports.qjs_set_gc_threshold(e)}getMemoryUsage(){this.assertNotDisposed();let e=this.exports.wasm_malloc(208);this.exports.qjs_compute_memory_usage(e);let t=new BigInt64Array(this.exports.memory.buffer,e,26),n={mallocSize:Number(t[0]),mallocLimit:Number(t[1]),memoryUsedSize:Number(t[2]),mallocCount:Number(t[3]),memoryUsedCount:Number(t[4]),atomCount:Number(t[5]),atomSize:Number(t[6]),strCount:Number(t[7]),strSize:Number(t[8]),objCount:Number(t[9]),objSize:Number(t[10]),propCount:Number(t[11]),propSize:Number(t[12]),shapeCount:Number(t[13]),shapeSize:Number(t[14]),jsFuncCount:Number(t[15]),jsFuncSize:Number(t[16]),jsFuncCodeSize:Number(t[17]),jsFuncPc2lineCount:Number(t[18]),jsFuncPc2lineSize:Number(t[19]),cFuncCount:Number(t[20]),arrayCount:Number(t[21]),fastArrayCount:Number(t[22]),fastArrayElements:Number(t[23]),binaryObjectCount:Number(t[24]),binaryObjectSize:Number(t[25])};return this.exports.wasm_free(e),n}getGlobal(){return this.assertNotDisposed(),new w(this,this.exports.qjs_get_global())}newString(e){this.assertNotDisposed();let{ptr:t,len:n}=this.writeString(e),r=this.exports.qjs_new_string(t,n);return this.exports.wasm_free(t),new w(this,r)}newNumber(e){return this.assertNotDisposed(),new w(this,this.exports.qjs_new_number(e))}newBigInt(e){this.assertNotDisposed();let t=Number(e&4294967295n),n=Number(e>>32n&4294967295n);return new w(this,this.exports.qjs_new_big_int64(t,n))}newObject(){return this.assertNotDisposed(),new w(this,this.exports.qjs_new_object())}newArray(){return this.assertNotDisposed(),new w(this,this.exports.qjs_new_array())}newSymbolFor(e){this.assertNotDisposed();let{ptr:t,len:n}=this.writeString(e),r=new w(this,this.exports.qjs_new_symbol(t,n,1));return this.exports.wasm_free(t),r}newArrayBuffer(e){this.assertNotDisposed();let t=e instanceof ArrayBuffer?new Uint8Array(e):e,n=this.exports.wasm_malloc(t.length);if(n===0)throw Error(`wasm_malloc failed`);new Uint8Array(this.exports.memory.buffer).set(t,n);let r=new w(this,this.exports.qjs_new_array_buffer(n,t.length));return this.exports.wasm_free(n),r}newUint8Array(e){this.assertNotDisposed();let t=this.exports.wasm_malloc(e.length);if(t===0)throw Error(`wasm_malloc failed`);new Uint8Array(this.exports.memory.buffer).set(e,t);let n=new w(this,this.exports.qjs_new_uint8_array(t,e.length));return this.exports.wasm_free(t),n}getUndefined(){return this.assertNotDisposed(),new w(this,this.exports.qjs_get_undefined())}getNull(){return this.assertNotDisposed(),new w(this,this.exports.qjs_get_null())}getTrue(){return this.assertNotDisposed(),new w(this,this.exports.qjs_get_true())}getFalse(){return this.assertNotDisposed(),new w(this,this.exports.qjs_get_false())}newFunction(e,t){if(this.assertNotDisposed(),this.hostCallbacks.has(e))throw Error(`Host callback with name "${e}" is already registered`);this.hostCallbacks.set(e,t);let{ptr:n,len:r}=this.writeString(e),i=this.exports.qjs_new_host_function(n,r,0);return this.exports.wasm_free(n),new w(this,i)}withScope(e){this.assertNotDisposed();let t=this._activeScope,n=new Set;this._activeScope=n;let r={escape:e=>(n.delete(e),t?.add(e),e)};try{return e(r)}finally{this._activeScope=t;for(let e of n)e.dispose()}}exportHandle(e){if(this.assertNotDisposed(),e.vm!==this)throw Error(`exportHandle: handle belongs to a different VM`);if(e.disposed)throw Error(`exportHandle: handle is disposed`);if(e._isBorrowed)throw Error(`exportHandle: cannot export a borrowed handle (host-callback this/argument); its box is freed when the callback returns. dup() it and export the duplicate.`);return e.ptr}importHandle(e){if(this.assertNotDisposed(),!Number.isInteger(e)||e<=0||e>=this.exports.memory.buffer.byteLength)throw Error(`importHandle: invalid token ${e}`);return new w(this,this.exports.qjs_dup_value(e))}newEphemeralFunction(e){this.assertNotDisposed();let t=`__ephemeral:${this.nextInternalId++}`;this.hostCallbacks.set(t,e);let{ptr:n,len:r}=this.writeString(t),i=this.exports.qjs_new_host_function(n,r,0);this.exports.wasm_free(n);let a=new w(this,i);return a._onDispose=()=>{this.hostCallbacks.delete(t)},a}unregisterHostCallback(e){return this.hostCallbacks.delete(e)}newInternalFunction(e,t){this.hostCallbacks.set(e,t);let{ptr:n,len:r}=this.writeString(e),i=this.exports.qjs_new_host_function(n,r,0);return this.exports.wasm_free(n),new w(this,i)}newPromise(){this.assertNotDisposed();let e=this.exports.wasm_malloc(4),t=this.exports.wasm_malloc(4),n=this.exports.qjs_new_promise(e,t),r=new DataView(this.exports.memory.buffer),i=r.getUint32(e,!0),a=r.getUint32(t,!0);this.exports.wasm_free(e),this.exports.wasm_free(t);let o=new w(this,n),s=new w(this,i),c=new w(this,a),l=this;l._ownedHandles.add(s),l._ownedHandles.add(c);let u=null;return{handle:o,get settled(){if(!u){let e;u=new Promise(t=>{e=t});let t=`__settle:${l.nextInternalId++}`,n=l.newInternalFunction(t,()=>(e(),l.hostCallbacks.delete(t),l.undefined));l.promiseThenRaw(o,n,n).dispose(),n.dispose()}return u},resolve(e){l.callFunctionRaw(s,l.undefined,e).dispose(),l._ownedHandles.delete(s),s.dispose()},reject(e){l.callFunctionRaw(c,l.undefined,e).dispose(),l._ownedHandles.delete(c),c.dispose()}}}resolvePromise(e){if(this.assertNotDisposed(),!this.exports.qjs_is_promise(e.ptr))return Promise.resolve({value:e.dup()});let t=this.exports.qjs_promise_state(e.ptr);return t===1?Promise.resolve({value:new w(this,this.exports.qjs_promise_result(e.ptr))}):t===2?Promise.resolve({error:new w(this,this.exports.qjs_promise_result(e.ptr))}):new Promise(t=>{let n=this.nextInternalId++,r=`__onFulfilled:${n}`,i=`__onRejected:${n}`,a=this.newInternalFunction(r,(...e)=>{let n=e[0]?.dup()??this.undefined;return this.hostCallbacks.delete(r),this.hostCallbacks.delete(i),t({value:n}),this.undefined}),o=this.newInternalFunction(i,(...e)=>{let n=e[0]?.dup()??this.undefined;return this.hostCallbacks.delete(r),this.hostCallbacks.delete(i),t({error:n}),this.undefined});this.promiseThenRaw(e,a,o).dispose(),a.dispose(),o.dispose()})}promiseThenRaw(e,t,n){return new w(this,this.exports.qjs_promise_then(e.ptr,t.ptr,n.ptr))}markPromiseHandled(e){this.assertNotDisposed(),this.exports.qjs_promise_mark_as_handled(e.ptr)}callFunction(e,t,...n){return this.throwIfException(this.callFunctionRaw(e,t,...n))}construct(e,...t){this.assertNotDisposed();let n=t.length,r=0;if(n>0){r=this.exports.wasm_malloc(n*4);let e=new DataView(this.exports.memory.buffer);for(let i=0;i<n;i++)e.setUint32(r+i*4,t[i].ptr,!0)}let i=this.exports.qjs_call_constructor(e.ptr,n,r);return r&&this.exports.wasm_free(r),this.throwIfException(new w(this,i))}callFunctionRaw(e,t,...n){this.assertNotDisposed();let r=n.length,i=0;if(r>0){i=this.exports.wasm_malloc(r*4);let e=new DataView(this.exports.memory.buffer);for(let t=0;t<r;t++)e.setUint32(i+t*4,n[t].ptr,!0)}let a=this.exports.qjs_call(e.ptr,t.ptr,r,i);return i&&this.exports.wasm_free(i),new w(this,a)}setProp(e,t,n){if(this.assertNotDisposed(),typeof t==`string`){let{ptr:r}=this.writeString(t);this.exports.qjs_set_prop_string(e.ptr,r,n.ptr),this.exports.wasm_free(r)}else this.exports.qjs_set_prop_value(e.ptr,t.ptr,n.ptr)}defineProp(e,t,n,r){this.assertNotDisposed();let i=0;if(r?.configurable&&(i|=1),r?.writable&&(i|=2),r?.enumerable&&(i|=4),typeof t==`string`){let{ptr:r}=this.writeString(t);this.exports.qjs_define_prop_string(e.ptr,r,n.ptr,i),this.exports.wasm_free(r)}else this.exports.qjs_define_prop_value(e.ptr,t.ptr,n.ptr,i)}getProp(e,t){return this.assertNotDisposed(),new w(this,this.exports.qjs_get_prop_value(e.ptr,t.ptr))}getException(){return this.assertNotDisposed(),new w(this,this.exports.qjs_get_exception())}newError(e){this.assertNotDisposed();let t=this.exports.qjs_new_error(),n=new w(this,t);if(typeof e==`string`){let t=this.newString(e);n.setProp(`message`,t),t.dispose()}else{let t=this.newString(e.message);if(n.setProp(`message`,t),t.dispose(),e.name){let t=this.newString(e.name);n.setProp(`name`,t),t.dispose()}if(e.stack){let t=this.newString(e.stack);n.setProp(`stack`,t),t.dispose()}}return n}typeof(e){this.assertNotDisposed();let t=this.exports;return t.qjs_is_undefined(e.ptr)?`undefined`:t.qjs_is_null(e.ptr)?`object`:t.qjs_is_bool(e.ptr)?`boolean`:t.qjs_is_number(e.ptr)?`number`:t.qjs_is_big_int(e.ptr)?`bigint`:t.qjs_is_string(e.ptr)?`string`:t.qjs_is_symbol(e.ptr)?`symbol`:t.qjs_is_function(e.ptr)?`function`:t.qjs_is_object(e.ptr)?`object`:`unknown`}dump(e){return this.assertNotDisposed(),this._dump(e,new Map)}_dump(e,t){let n=this.exports;if(!n.qjs_is_undefined(e.ptr)){if(n.qjs_is_null(e.ptr))return null;if(n.qjs_is_bool(e.ptr))return n.qjs_get_bool(e.ptr)!==0;if(n.qjs_is_number(e.ptr))return n.qjs_get_float64(e.ptr);if(n.qjs_is_string(e.ptr))return e.toString();if(n.qjs_is_big_int(e.ptr))return e.toBigInt();if(n.qjs_is_symbol(e.ptr)){let t=n.wasm_malloc(4),r=n.qjs_get_symbol_description(e.ptr,t),i=new DataView(n.memory.buffer).getUint32(t,!0);if(n.wasm_free(t),r===1){let e=new w(this,i),t=e.toString();return e.dispose(),Symbol.for(t)}if(r===2){new w(this,i).dispose();return}return}if(n.qjs_is_array_buffer(e.ptr))return e.toArrayBuffer();if(n.qjs_is_exception(e.ptr)){let e=this.getException(),t=e.toString();return e.dispose(),Error(t)}if(!n.qjs_is_function(e.ptr)){if(n.qjs_is_object(e.ptr)){let r=n.qjs_get_value_ptr(e.ptr);if(r){let e=t.get(r);if(e!==void 0)return e}}if(n.qjs_is_object(e.ptr)){let t=n.wasm_malloc(4),r=n.wasm_malloc(4),i=n.wasm_malloc(4),a=n.qjs_get_typed_array_buffer(e.ptr,t,r,i),o=new w(this,a);if(n.qjs_is_exception(o.ptr)===0){let e=new DataView(n.memory.buffer),a=e.getUint32(t,!0),s=e.getUint32(r,!0),c=e.getUint32(i,!0);n.wasm_free(t),n.wasm_free(r),n.wasm_free(i);let l=n.wasm_malloc(4),u=n.qjs_get_array_buffer(o.ptr,l);if(n.wasm_free(l),o.dispose(),u!==0){let e=new Uint8Array(n.memory.buffer,u+a,s).slice();switch(c){case 1:return e;case 2:return new Uint16Array(e.buffer);case 4:return new Uint32Array(e.buffer);case 8:return new Float64Array(e.buffer);default:return e}}}else o.dispose(),n.wasm_free(t),n.wasm_free(r),n.wasm_free(i)}if(n.qjs_is_array(e.ptr)){let r=e.getProp(`length`),i=n.qjs_get_float64(r.ptr);r.dispose();let a=[],o=n.qjs_get_value_ptr(e.ptr);o&&t.set(o,a);for(let r=0;r<i;r++){let i=n.qjs_get_prop_uint32(e.ptr,r),o=new w(this,i);a.push(this._dump(o,t)),o.dispose()}return a}if(n.qjs_is_error(e.ptr)){let t=e.getProp(`name`),n=e.getProp(`message`),r=e.getProp(`stack`),i=t.isUndefined?`Error`:t.toString(),a=n.isUndefined?``:n.toString(),o=r.isUndefined?void 0:r.toString();t.dispose(),n.dispose(),r.dispose();let s=Error(a);return s.name=i,o!==void 0&&(s.stack=o),s}if(n.qjs_is_object(e.ptr)){let r=n.qjs_get_own_property_names(e.ptr),i=new w(this,r);if(n.qjs_is_exception(i.ptr)!==0)return i.dispose(),{};let a=i.getProp(`length`),o=n.qjs_get_float64(a.ptr);a.dispose();let s={},c=n.qjs_get_value_ptr(e.ptr);c&&t.set(c,s);for(let r=0;r<o;r++){let a=n.qjs_get_prop_uint32(i.ptr,r),o=new w(this,a),c=o.toString();o.dispose();let l=e.getProp(c);s[c]=this._dump(l,t),l.dispose()}return i.dispose(),s}}}}hostToHandle(e){if(this.assertNotDisposed(),e===void 0)return this.undefined;if(e===null)return this.null;if(e===!0)return this.true;if(e===!1)return this.false;if(typeof e==`number`)return this.newNumber(e);if(typeof e==`string`)return this.newString(e);if(typeof e==`bigint`)return this.newBigInt(e);if(typeof e==`symbol`){let t=Symbol.keyFor(e);if(t!==void 0)return this.newSymbolFor(t);throw Error(`Cannot convert local symbol to QuickJS handle. Use Symbol.for() for cross-boundary symbols.`)}if(e instanceof Promise){let t=this.newPromise();return e.then(e=>{t.resolve(this.hostToHandle(e)),this.executePendingJobs()},e=>{t.reject(this.hostToHandle(e)),this.executePendingJobs()}),t.handle}if(e instanceof Error)return this.newError(e);if(e instanceof ArrayBuffer)return this.newArrayBuffer(e);if(e instanceof Uint8Array)return this.newUint8Array(e);if(ArrayBuffer.isView(e))return this.newArrayBuffer(new Uint8Array(e.buffer,e.byteOffset,e.byteLength));if(Array.isArray(e)){let t=this.newArray();for(let n=0;n<e.length;n++){let r=this.hostToHandle(e[n]);this.exports.qjs_set_prop_uint32(t.ptr,n,r.ptr),r.dispose()}return t}if(typeof e==`object`&&e){let t=this.newObject();for(let[n,r]of Object.entries(e)){let e=this.hostToHandle(r);t.setProp(n,e),e.dispose()}return t}return this.undefined}snapshot(){return this.assertNotDisposed(),{memory:new Uint8Array(this.exports.memory.buffer).slice(),stackPointer:this.exports.__stack_pointer.value,runtimePtr:this.exports.qjs_get_runtime_ptr(),contextPtr:this.exports.qjs_get_context_ptr(),extensions:this.loadedExtensions.map(e=>({name:e.name,memoryBase:e.memoryBase,tableBase:e.tableBase,initFn:e.initFn}))}}registerHostCallback(e,t){this.hostCallbacks.set(e,t)}dispose(){this.disposed||(this.disposed=!0,this._global=null,this._undefined=null,this._null=null,this._true=null,this._false=null,this._ownedHandles.clear(),this.hostCallbacks.clear(),this._activeScope=null,this.exports=null,this.instance=null,this.module=null)}[Symbol.dispose](){this.dispose()}assertNotDisposed(){if(this.disposed)throw Error(`QuickJS instance has been disposed`)}_getExports(){return this.exports}_getMemory(){return this.exports.memory}_writeString(e){return this.writeString(e)}_readCString(e){return this.readCString(e)}};function _(e){return e.includes(`\0`)||b.test(e)}const v=new TextDecoder,y=new TextEncoder,b=/(?:[\uD800-\uDBFF](?![\uDC00-\uDFFF]))|(?:(?<![\uD800-\uDBFF])[\uDC00-\uDFFF])/;function x(e){if(!b.test(e))return y.encode(e);let t=[];for(let n=0;n<e.length;n++){let r=e.charCodeAt(n);if(r<128)t.push(r);else if(r<2048)t.push(192|r>>6,128|r&63);else if(r>=55296&&r<=56319&&n+1<e.length){let i=e.charCodeAt(n+1);if(i>=56320&&i<=57343){let e=65536+(r-55296<<10)+(i-56320);t.push(240|e>>18,128|e>>12&63,128|e>>6&63,128|e&63),n++;continue}t.push(224|r>>12,128|r>>6&63,128|r&63)}else t.push(224|r>>12,128|r>>6&63,128|r&63)}return new Uint8Array(t)}function S(e){let t=!1;for(let n=0;n<e.length-1;n++)if(e[n]===237&&e[n+1]>=160&&e[n+1]<=191){t=!0;break}if(!t)return v.decode(e);let n=``,r=0;for(;r<e.length;){let t=e[r];if(t<128)n+=String.fromCharCode(t),r+=1;else if(t<224)n+=String.fromCharCode((t&31)<<6|e[r+1]&63),r+=2;else if(t<240)n+=String.fromCharCode((t&15)<<12|(e[r+1]&63)<<6|e[r+2]&63),r+=3;else{let i=(t&7)<<18|(e[r+1]&63)<<12|(e[r+2]&63)<<6|e[r+3]&63;n+=String.fromCodePoint(i),r+=4}}return n}var C=class extends Error{handle;#e;#t;#n;constructor(e){let t={stack:[],error:void 0,hasError:!1};try{super(),this.handle=e,delete this.stack;let n=f(t,e.getProp(`message`),!1);this.#e=e.getProp(`name`).consume(e=>e.isUndefined?`Error`:e.toString()),this.#t=n.isUndefined?e.toString():n.toString(),this.#n=e.getProp(`stack`).consume(e=>e.isUndefined?void 0:e.toString())}catch(e){t.error=e,t.hasError=!0}finally{p(t)}}get name(){return this.#e}set name(e){this.#e=e}get message(){return this.#t}set message(e){this.#t=e}get stack(){return this.#n}set stack(e){this.#n=e}dispose(){this.handle.dispose()}[Symbol.dispose](){this.handle.dispose()}},w=class e{vm;ptr;disposed_=!1;singleton;borrowed;_onDispose;constructor(e,t,n=!1,r=!1){this.vm=e,this.ptr=t,this.singleton=n,this.borrowed=r,!n&&!r&&e._activeScope?.add(this)}get _isBorrowed(){return this.borrowed}get disposed(){return this.disposed_}get isUndefined(){return this.vm._getExports().qjs_is_undefined(this.ptr)!==0}get isNull(){return this.vm._getExports().qjs_is_null(this.ptr)!==0}get isBool(){return this.vm._getExports().qjs_is_bool(this.ptr)!==0}get isNumber(){return this.vm._getExports().qjs_is_number(this.ptr)!==0}get isString(){return this.vm._getExports().qjs_is_string(this.ptr)!==0}get isSymbol(){return this.vm._getExports().qjs_is_symbol(this.ptr)!==0}get isBigInt(){return this.vm._getExports().qjs_is_big_int(this.ptr)!==0}get isObject(){return this.vm._getExports().qjs_is_object(this.ptr)!==0}get isArray(){return this.vm._getExports().qjs_is_array(this.ptr)!==0}get isFunction(){return this.vm._getExports().qjs_is_function(this.ptr)!==0}get isError(){return this.vm._getExports().qjs_is_error(this.ptr)!==0}get isPromise(){return this.vm._getExports().qjs_is_promise(this.ptr)!==0}get isArrayBuffer(){return this.vm._getExports().qjs_is_array_buffer(this.ptr)!==0}get isProxy(){return this.vm._getExports().qjs_is_proxy(this.ptr)!==0}get isMap(){return this.vm._getExports().qjs_is_map(this.ptr)!==0}get isSet(){return this.vm._getExports().qjs_is_set(this.ptr)!==0}get isDate(){return this.vm._getExports().qjs_is_date(this.ptr)!==0}get isRegExp(){return this.vm._getExports().qjs_is_regexp(this.ptr)!==0}get isWeakRef(){return this.vm._getExports().qjs_is_weak_ref(this.ptr)!==0}get isWeakMap(){return this.vm._getExports().qjs_is_weak_map(this.ptr)!==0}get isWeakSet(){return this.vm._getExports().qjs_is_weak_set(this.ptr)!==0}get isDataView(){return this.vm._getExports().qjs_is_data_view(this.ptr)!==0}get identity(){return this.vm._getExports().qjs_get_value_ptr(this.ptr)}toBoolean(){return this.vm._getExports().qjs_get_bool(this.ptr)!==0}get classId(){return this.vm._getExports().qjs_get_class_id(this.ptr)}get className(){let t=new e(this.vm,this.vm._getExports().qjs_get_class_name(this.ptr));if(this.vm._getExports().qjs_is_exception(t.ptr)!==0)throw t.dispose(),new C(this.vm.getException());try{return t.isUndefined?void 0:t.toString()}finally{t.dispose()}}get promiseState(){return this.vm._getExports().qjs_promise_state(this.ptr)}get typeof(){return this.vm.typeof(this)}get length(){let e=this.getProp(`length`),t=e.toNumber();return e.dispose(),t}get constructorName(){let e=this.getProp(`constructor`);if(e.isUndefined||e.isNull){e.dispose();return}let t=e.getProp(`name`);if(e.dispose(),t.isUndefined||t.isNull){t.dispose();return}let n=t.toString();return t.dispose(),n}keys(){let t=this.vm._getExports(),n=t.qjs_get_own_property_names(this.ptr),r=new e(this.vm,n);if(t.qjs_is_exception(r.ptr)!==0)return r.dispose(),[];let i=r.getProp(`length`),a=t.qjs_get_float64(i.ptr);i.dispose();let o=[];for(let n=0;n<a;n++){let i=t.qjs_get_prop_uint32(r.ptr,n),a=new e(this.vm,i);o.push(a.toString()),a.dispose()}return r.dispose(),o}getOwnPropertyNames(){let t=this.vm._getExports(),n=t.qjs_get_own_property_names_all(this.ptr),r=new e(this.vm,n);if(t.qjs_is_exception(r.ptr)!==0)return r.dispose(),[];let i=r.getProp(`length`),a=t.qjs_get_float64(i.ptr);i.dispose();let o=[];for(let n=0;n<a;n++){let i=t.qjs_get_prop_uint32(r.ptr,n),a=new e(this.vm,i);o.push(a.toString()),a.dispose()}return r.dispose(),o}getOwnPropertyKeys(){let t=this.vm._getExports(),n=t.qjs_get_own_property_keys(this.ptr),r=new e(this.vm,n);if(t.qjs_is_exception(r.ptr)!==0)return r.dispose(),[];let i=r.getProp(`length`),a=t.qjs_get_float64(i.ptr);i.dispose();let o=[];for(let n=0;n<a;n++){let i=t.qjs_get_prop_uint32(r.ptr,n),a=new e(this.vm,i);a.isSymbol?o.push(a):(o.push(a.toString()),a.dispose())}return r.dispose(),o}getOwnPropertyDescriptor(t){let n={stack:[],error:void 0,hasError:!1};try{let r=this.vm._getExports(),i,a;typeof t==`string`?(i=this.vm.newString(t),a=i.ptr):a=t.ptr;let o=r.qjs_get_own_property_descriptor(this.ptr,a);if(i?.dispose(),o===0)return;let s=f(n,new e(this.vm,o),!1);if(r.qjs_is_exception(s.ptr)!==0)throw new C(this.vm.getException());let c=s.getProp(`enumerable`).consume(e=>r.qjs_get_bool(e.ptr)!==0),l=s.getProp(`configurable`).consume(e=>r.qjs_get_bool(e.ptr)!==0);return s.hasOwnProperty(`value`)?{value:s.getProp(`value`),writable:s.getProp(`writable`).consume(e=>r.qjs_get_bool(e.ptr)!==0),enumerable:c,configurable:l}:{get:s.getProp(`get`),set:s.getProp(`set`),enumerable:c,configurable:l}}catch(e){n.error=e,n.hasError=!0}finally{p(n)}}hasOwnProperty(e){if(_(e)){let t={stack:[],error:void 0,hasError:!1};try{let n=f(t,this.vm.newString(e),!1);return this.vm._getExports().qjs_has_own_property_value(this.ptr,n.ptr)===1}catch(e){t.error=e,t.hasError=!0}finally{p(t)}}let{ptr:t}=this.vm._writeString(e),n=this.vm._getExports().qjs_has_own_property(this.ptr,t);return this.vm._getExports().wasm_free(t),n===1}propertyIsEnumerable(e){if(_(e)){let t={stack:[],error:void 0,hasError:!1};try{let n=f(t,this.vm.newString(e),!1);return this.vm._getExports().qjs_property_is_enumerable_value(this.ptr,n.ptr)===1}catch(e){t.error=e,t.hasError=!0}finally{p(t)}}let{ptr:t}=this.vm._writeString(e),n=this.vm._getExports().qjs_property_is_enumerable(this.ptr,t);return this.vm._getExports().wasm_free(t),n===1}getPrototypeOf(){let t=this.vm._getExports().qjs_get_prototype_of(this.ptr);return new e(this.vm,t)}getProxyTarget(){let t=this.vm._getExports().qjs_get_proxy_target(this.ptr),n=new e(this.vm,t);if(this.vm._getExports().qjs_is_exception(n.ptr)!==0)throw n.dispose(),new C(this.vm.getException());return n}getProxyHandler(){let t=this.vm._getExports().qjs_get_proxy_handler(this.ptr),n=new e(this.vm,t);if(this.vm._getExports().qjs_is_exception(n.ptr)!==0)throw n.dispose(),new C(this.vm.getException());return n}getProp(t){if(_(t)){let e={stack:[],error:void 0,hasError:!1};try{let n=f(e,this.vm.newString(t),!1);return this.vm.getProp(this,n)}catch(t){e.error=t,e.hasError=!0}finally{p(e)}}let{ptr:n}=this.vm._writeString(t),r=this.vm._getExports().qjs_get_prop_string(this.ptr,n);return this.vm._getExports().wasm_free(n),new e(this.vm,r)}setProp(e,t){if(_(e)){let n={stack:[],error:void 0,hasError:!1};try{let r=f(n,this.vm.newString(e),!1);this.vm.setProp(this,r,t);return}catch(e){n.error=e,n.hasError=!0}finally{p(n)}}let{ptr:n}=this.vm._writeString(e);this.vm._getExports().qjs_set_prop_string(this.ptr,n,t.ptr),this.vm._getExports().wasm_free(n)}defineProp(e,t,n){let r=0;if(n?.configurable&&(r|=1),n?.writable&&(r|=2),n?.enumerable&&(r|=4),typeof e==`string`){if(_(e)){let n={stack:[],error:void 0,hasError:!1};try{let i=f(n,this.vm.newString(e),!1);this.vm._getExports().qjs_define_prop_value(this.ptr,i.ptr,t.ptr,r);return}catch(e){n.error=e,n.hasError=!0}finally{p(n)}}let{ptr:n}=this.vm._writeString(e);this.vm._getExports().qjs_define_prop_string(this.ptr,n,t.ptr,r),this.vm._getExports().wasm_free(n)}else this.vm._getExports().qjs_define_prop_value(this.ptr,e.ptr,t.ptr,r)}toNumber(){return this.vm._getExports().qjs_get_float64(this.ptr)}toBigInt(){let e=this.vm._getExports(),t=e.wasm_malloc(4),n=e.wasm_malloc(4);if(e.qjs_get_big_int64(this.ptr,t,n)!==0)throw e.wasm_free(t),e.wasm_free(n),Error(`Failed to convert value to BigInt`);let r=new DataView(e.memory.buffer),i=r.getUint32(t,!0),a=r.getInt32(n,!0);return e.wasm_free(t),e.wasm_free(n),BigInt(a)<<32n|BigInt(i)}toArrayBuffer(){let t=this.vm._getExports(),n=t.wasm_malloc(4);if(t.qjs_is_array_buffer(this.ptr)){let e=t.qjs_get_array_buffer(this.ptr,n);if(e===0)throw t.wasm_free(n),Error(`Failed to get ArrayBuffer data`);let r=new DataView(t.memory.buffer).getUint32(n,!0);return t.wasm_free(n),new Uint8Array(t.memory.buffer,e,r).slice().buffer}t.wasm_free(n);let r=t.wasm_malloc(4),i=t.wasm_malloc(4),a=t.wasm_malloc(4),o=t.qjs_get_typed_array_buffer(this.ptr,r,i,a),s=new e(this.vm,o);if(this.vm._getExports().qjs_is_exception(s.ptr)!==0)throw s.dispose(),t.wasm_free(r),t.wasm_free(i),t.wasm_free(a),Error(`Value is not an ArrayBuffer or typed array`);let c=new DataView(t.memory.buffer),l=c.getUint32(r,!0),u=c.getUint32(i,!0);t.wasm_free(r),t.wasm_free(i),t.wasm_free(a);let d=t.wasm_malloc(4),f=t.qjs_get_array_buffer(s.ptr,d);if(t.wasm_free(d),s.dispose(),f===0)throw Error(`Failed to get ArrayBuffer data from typed array`);return new Uint8Array(t.memory.buffer,f+l,u).slice().buffer}toUint8Array(){return new Uint8Array(this.toArrayBuffer())}toString(){let e=this.vm._getExports(),t=e.wasm_malloc(4);if(t===0)throw Error(`wasm_malloc failed`);try{let n=e.qjs_get_string_len(this.ptr,t);if(n===0)return`<null>`;let r=new DataView(e.memory.buffer).getUint32(t,!0),i=S(new Uint8Array(e.memory.buffer,n,r));return e.qjs_free_cstring(n),i}finally{e.wasm_free(t)}}consume(e){try{return e(this)}finally{this.dispose()}}dup(){return new e(this.vm,this.vm._getExports().qjs_dup_value(this.ptr))}dispose(){if(!(this.singleton||this.borrowed)&&!this.disposed_){this.disposed_=!0,this._onDispose?.(),this._onDispose=void 0;let e=this.vm._getExports();e&&e.qjs_free_value(this.ptr)}}[Symbol.dispose](){this.dispose()}};const T=262144,E=1048576,D=16777216,O=1e5,k=`image expects a non-empty image URL string, an object with image_url, or an image block { type: "image", data, mimeType }`,A=`(function (bridge, toolsJson, globalsJson, storeJson, pendingJson) {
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
		if (json.length > ${T}) {
			throw new RangeError(
				"store(" + stringify(key) + ") value has " + json.length + " characters of JSON, more than the limit of ${T}. " +
					STORE_HINT,
			);
		}
		const next = storedChars - previous + key.length + json.length;
		if (next > ${E}) {
			throw new RangeError(
				"store is full: stored values would exceed ${E} characters of JSON. Delete keys with store(key, undefined). " +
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
		if (outputChars > ${D} || outputItems > ${O}) {
			const error = new RangeErrorCtor(
				"script output exceeded the limit of ${D} characters or ${O} text(), image(), and console calls. " +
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
			throw new TypeErrorCtor(${JSON.stringify(k)});
		}
		if (value.image_url !== undefined) {
			if (typeof value.image_url !== "string") throw new TypeErrorCtor(${JSON.stringify(k)});
			return value.image_url;
		}
		if (typeof value.type !== "string") throw new TypeErrorCtor(${JSON.stringify(k)});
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
		if (url === "") throw new TypeErrorCtor(${JSON.stringify(k)});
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
})`;function j(e){let t=2166136261;for(let n=0;n<e.length;n++)t^=e.charCodeAt(n),t=Math.imul(t,16777619);return(t>>>0).toString(16).padStart(8,`0`)}const M=j(A);function N(e){let t=e>>>0;return()=>{t=t+1831565813>>>0;let e=Math.imul(t^t>>>15,1|t);return e=e+Math.imul(e^e>>>7,61|e)^e,(e^e>>>14)>>>0}}function P(e){let t=N(e.seed^2654435769);return n=>({...F(n),clock_time_get(t,r,i){let a;return a=e.creating?t===0?BigInt(e.seed+1)*1000n:0n:t===0?BigInt(Math.round(e.now))*1000000n:BigInt(Math.round(e.now-e.startedAt))*1000000n,new DataView(n.buffer).setBigUint64(i,a,!0),0},random_get(e,r){let i=new Uint8Array(n.buffer,e,r);for(let e=0;e<r;e+=4){let n=t();for(let t=0;t<4&&e+t<r;t++)i[e+t]=n>>>t*8}return 0}})}function F(e){return{fd_write(t,n,r,i){let a=new DataView(e.buffer),o=0;for(let e=0;e<r;e++)o+=a.getUint32(n+e*8+4,!0);return a.setUint32(i,o,!0),0}}}function I(e){let t=e.message?`${e.name}: ${e.message}`:e.name,n=e.stack?.trimEnd();return JSON.stringify({name:e.name,message:e.message,stack:n?`${t}\n${n}`:t})}function L(e){return{type:`crash`,message:e instanceof Error?`${e.name}: ${e.message}`:String(e)}}async function R(e){let{data:t,post:n}=e,r=e.maxStackSize??524288,i=t.deterministic,a=i&&{creating:!0,startedAt:i.startedAt,now:i.startedAt,seed:i.seed>>>0},o=await g.create({wasm:e.wasm,memoryLimit:t.memoryLimitBytes,maxStackSize:r,interruptHandler:e.shouldInterrupt,wasi:a?P(a):F,...a?{timezoneOffset:0,intrinsics:m.ALL&~m.WEAK_REF}:{}});a&&(a.creating=!1);let s=!1,c=0,l=1,u=0,d=new Map,f=e=>{o.withScope(()=>{o.callFunction(_,h,o.newNumber(e.id),e.ok?o.true:o.false,e.payload===void 0?o.undefined:o.newString(e.payload),e.properties===void 0?o.undefined:o.newString(e.properties))}),b()},p={deliver(e){if(!s)try{if(!a){f(e);return}let{seq:t}=e;if(t===void 0||!Number.isInteger(t)||t<l||d.has(t))throw Error(`Result ${e.id} has sequence number ${t}, expected ${l} or later, once`);d.set(t,e);for(let e=d.get(l);e!==void 0;e=d.get(l))d.delete(l),e.now!==void 0&&Number.isFinite(e.now)&&(a.now=Math.max(a.now,e.now)),u=l,f(e),n({type:`idle`,seq:l,issued:c}),l++}catch(e){n(L(e))}},dispose(){s||(s=!0,o.dispose())}},h,_,v,y=o._getExports(),b=()=>{let t=0;for(;y.qjs_is_job_pending();){if(y.qjs_execute_pending_job()<0)throw Error(`Promise job failed`);if(++t%50==0&&e.shouldInterrupt())throw Error(`Execution interrupted`)}o.callFunction(v,h).dispose()};try{let i=o.newFunction(`bridge`,(e,t,r,i)=>{switch(e.toString()){case`call`:case`global`:c++,n({type:`call`,id:t.toNumber(),target:e.toString()===`call`?`tool`:`global`,name:r.toString(),args:i===void 0||i.isUndefined?void 0:i.toString()});break;case`output`:n({type:`output`,item:t.toString()===`image`?{type:`image`,data:r.toString(),mimeType:i.toString()}:t.toString()===`console`?{type:`text`,text:r.toString(),console:!0}:{type:`text`,text:r.toString()}});break;case`done`:{let e=a?{during:{seq:u,issued:c}}:{};t.toBoolean()?n({type:`done`,ok:!0,value:r===void 0||r.isUndefined?void 0:r.toString(),writes:i.toString(),...e}):n({type:`done`,ok:!1,error:r.toString(),...e});break}}return o.undefined});h=o.withScope(e=>e.escape(o.callFunction(o.evalCode(A,`codemode-prelude.js`),o.undefined,i,o.newString(JSON.stringify(t.tools)),o.newString(JSON.stringify(t.globals)),o.newString(JSON.stringify(t.store)),o.newString(JSON.stringify(t.pendingNamespaces))))),_=h.getProp(`settle`);let s=h.getProp(`run`);if(v=h.getProp(`stalled`),a){let i=o.versions,a=e.interruptBudget??`none`;n({type:`started`,fingerprint:`quickjs-wasi ${i[`quickjs-wasi`]}, quickjs ${i.quickjs}, prelude ${M}, deterministic 1, stack ${r}, heap ${t.memoryLimitBytes??`none`}, budget ${a}`})}let l;try{l=o.evalCode(`(async () => {${t.code}\n})`,`codemode.js`)}catch(e){if(!(e instanceof C))throw e;return n({type:`done`,ok:!1,error:I(e)}),p}o.callFunction(s,h,l).dispose(),l.dispose(),b(),a&&n({type:`idle`,seq:0,issued:c})}catch(e){n(L(e))}return p}function z(t){e?.postMessage(t)}async function B(t){let r=new Int32Array(t.interrupt),i=await R({data:t,wasm:t.wasm,post:z,shouldInterrupt:()=>Atomics.load(r,0)!==0});e?.on(`message`,e=>{n(e)&&i.deliver(e)})}e&&B(t).catch(e=>{z({type:`crash`,message:e instanceof Error?`${e.name}: ${e.message}`:String(e)})});export{};