
/* SYNTHES ONE · CONTRACT ENGINE 3.0 · PHASE 1 RECONSTRUCTED
   Source of truth: accepted Phase 1 delivery contract supplied by project owner.
   Storage/schema only. No network and no runtime execution. */
(function(){
'use strict';
if(window.SXCONTRACT) return;
var V='3.0-phase1-reconstructed', KEY='sx_contracts_v3';
function cp(v){return v===undefined?undefined:JSON.parse(JSON.stringify(v));}
function uid(){try{if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();}catch(e){}return 'ctr-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);}
function now(){return new Date().toISOString();}
function read(){try{var x=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(x)?x:[];}catch(e){return [];}}
function write(a){try{localStorage.setItem(KEY,JSON.stringify(a));return true;}catch(e){return false;}}
function arr(v){return Array.isArray(v)?cp(v):[];}
function obj(v){return v&&typeof v==='object'&&!Array.isArray(v)?cp(v):{};}
function migrate(input){var o=cp(input||{}),ch=[];
 if(Array.isArray(o.skills)){o.skills={default:o.skills};ch.push('skills[] -> skills.default');}
 if(typeof o.role==='string'){o.role={id:o.role};ch.push('role:string -> role.id');}
 if(o.modelSlot&&!o.modelSlots){o.modelSlots={A:o.modelSlot};delete o.modelSlot;ch.push('modelSlot -> modelSlots.A');}
 if((o.provider||o.model)&&!o.modelSlots){o.modelSlots={A:{provider:o.provider||'',model:o.model||''}};delete o.provider;delete o.model;ch.push('provider/model -> modelSlots.A');}
 if(o.maxTokens!=null){o.resourcePolicy=obj(o.resourcePolicy);if(o.resourcePolicy.maxTokens==null)o.resourcePolicy.maxTokens=o.maxTokens;delete o.maxTokens;ch.push('maxTokens -> resourcePolicy.maxTokens');}
 return {contract:normalize(o),changes:ch,migrated:ch.length>0};}
function normalize(input){var o=cp(input||{}),ts=now();
 var c={
  schema:'ContractV3',version:3,id:o.id||uid(),enabled:o.enabled!==false,
  name:o.name||'',domain:o.domain||'',tags:arr(o.tags),strategy:o.strategy||'',complexity:o.complexity||'',
  role:obj(o.role),modelSlots:obj(o.modelSlots),skills:obj(o.skills),tools:obj(o.tools),instruction:o.instruction||'',
  resourcePolicy:obj(o.resourcePolicy),validationPolicy:obj(o.validationPolicy),memoryPolicy:obj(o.memoryPolicy),meta:obj(o.meta)
 };
 if(!c.role.id)c.role.id=''; if(!Array.isArray(c.skills.default))c.skills.default=[];
 if(!c.meta.createdAt)c.meta.createdAt=ts;c.meta.updatedAt=ts;
 return c;
}
function validate(input){var e=[],w=[];if(!input||typeof input!=='object'||Array.isArray(input))return {valid:false,errors:['contract must be an object'],warnings:[]};
 var c=input;if(c.schema&&c.schema!=='ContractV3')e.push('schema must be ContractV3');if(!c.id||typeof c.id!=='string')e.push('id is required');
 if(!c.role||typeof c.role!=='object')e.push('role must be object');if(!c.modelSlots||typeof c.modelSlots!=='object')e.push('modelSlots must be object');
 if(!c.skills||typeof c.skills!=='object')e.push('skills must be object');if(!c.tools||typeof c.tools!=='object')e.push('tools must be object');
 ['resourcePolicy','validationPolicy','memoryPolicy','meta'].forEach(function(k){if(!c[k]||typeof c[k]!=='object'||Array.isArray(c[k]))e.push(k+' must be object');});
 if(!c.role||!c.role.id)w.push('role.id is empty');if(!Object.keys(c.modelSlots||{}).length)w.push('modelSlots is empty');
 return {valid:e.length===0,errors:e,warnings:w};}
function save(input){var m=migrate(input),c=m.contract,v=validate(c);if(!v.valid)return {ok:false,errors:v.errors,warnings:v.warnings};var a=read(),i=a.findIndex(function(x){return x.id===c.id;});if(i>=0){c.meta.createdAt=(a[i].meta&&a[i].meta.createdAt)||c.meta.createdAt;a[i]=c;}else a.push(c);if(!write(a))return {ok:false,errors:['storage-write-failed'],warnings:v.warnings};return {ok:true,id:c.id,contract:cp(c),warnings:v.warnings};}
function create(input){var o=cp(input||{});delete o.id;return save(o);}
function load(id){var x=read().find(function(c){return c.id===id;});return x?cp(x):null;}
function del(id){var a=read(),n=a.filter(function(c){return c.id!==id;});if(n.length===a.length)return false;return write(n);}
function list(f){var a=read();f=f||{};return cp(a.filter(function(c){if(f.enabled!=null&&c.enabled!==f.enabled)return false;if(f.roleId&&(!c.role||c.role.id!==f.roleId))return false;if(f.domain&&c.domain!==f.domain)return false;if(f.tag&&(!c.tags||c.tags.indexOf(f.tag)<0))return false;if(f.strategy&&c.strategy!==f.strategy)return false;if(f.complexity&&c.complexity!==f.complexity)return false;return true;}));}
function cloneContract(id,over){var c=load(id);if(!c)return {ok:false,error:'not-found'};var from=c.id;c=Object.assign(c,cp(over||{}));delete c.id;c.meta=obj(c.meta);c.meta.clonedFrom=from;return create(c);}
function exportOne(id){var c=load(id);if(!c)return {ok:false,error:'not-found'};var p={format:'SXCONTRACT_EXPORT',version:3,contracts:[c]};return {ok:true,json:JSON.stringify(p,null,2),payload:p};}
function exportAll(){var p={format:'SXCONTRACT_EXPORT',version:3,contracts:list()};return {ok:true,json:JSON.stringify(p,null,2),payload:p};}
function importContracts(json,opts){opts=opts||{};var p;try{p=typeof json==='string'?JSON.parse(json):cp(json);}catch(e){return {ok:false,errors:['invalid-json'],imported:0};}var xs=Array.isArray(p)?p:(p&&Array.isArray(p.contracts)?p.contracts:[p]),count=0,errors=[];xs.forEach(function(x){var c=opts.migrateOld===false?normalize(x):migrate(x).contract;if(!opts.overwrite&&load(c.id)){errors.push(c.id+':exists');return;}var r=save(c);if(r.ok)count++;else errors.push(c.id+':'+r.errors.join(','));});return {ok:errors.length===0,imported:count,errors:errors};}
function diagnostics(){var a=read(),rows=a.map(function(c){var v=validate(c);return {id:c.id,valid:v.valid,errors:v.errors,warnings:v.warnings};});return {key:KEY,count:a.length,valid:rows.filter(function(x){return x.valid;}).length,invalid:rows.filter(function(x){return !x.valid;}).length,contracts:rows};}
function assertIntegrity(){var d=diagnostics();if(d.invalid)console.warn('[SXCONTRACT] invalid contracts',d);return d.invalid===0;}
async function selftest(){var old=localStorage.getItem(KEY),rows=[],ok=true;function t(n,c){rows.push({test:n,ok:!!c});if(!c)ok=false;}try{localStorage.removeItem(KEY);var r=create({name:'T',role:'research',skills:['web'],provider:'mock',model:'m',maxTokens:100,resourcePolicy:{mcp:{enabled:true,providers:{apify:{enabled:true,capabilities:{read:'allow',execute:'approval',write:'deny',autonomous:'deny'},tools:{allow:['search-actors','call-actor']}}}}}});t('01 create',r.ok);t('02 load',!!load(r.id));t('03 migration role',load(r.id).role.id==='research');t('04 migration skills',load(r.id).skills.default[0]==='web');t('05 migration model',!!load(r.id).modelSlots.A);t('06 migration maxTokens',load(r.id).resourcePolicy.maxTokens===100);t('07 validate',validate(load(r.id)).valid);t('08 list filter',list({roleId:'research'}).length===1);var cl=cloneContract(r.id,{name:'C'});t('09 clone',cl.ok&&cl.contract.meta.clonedFrom===r.id);t('10 export',exportOne(r.id).ok);var ex=exportAll();localStorage.removeItem(KEY);var im=importContracts(ex.json,{overwrite:true,migrateOld:true});t('11 import/export',im.imported===2);t('12 integrity',assertIntegrity());return {ok:ok,rows:rows,version:V};}finally{if(old===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,old);}}
window.SXCONTRACT={V:V,KEY:KEY,create:create,load:load,save:save,delete:del,list:list,clone:cloneContract,export:exportOne,exportAll:exportAll,import:importContracts,normalize:normalize,validate:validate,migrate:migrate,diagnostics:diagnostics,assertIntegrity:assertIntegrity,selftest:selftest};
console.log('[SXCONTRACT] Contract Engine 3.0 Phase 1 reconstructed');
console.log('[SXRUNTIME] Core/config separation', window.SX_RUNTIME ? window.SX_RUNTIME.diagnostics() : 'not initialized');
})();
