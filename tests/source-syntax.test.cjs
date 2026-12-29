// Run: node --experimental-vm-modules --test tests/source-syntax.test.cjs
// Offline syntax gate: no Redis, billing, email or AI requests.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{test}=require('node:test'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
function parse(text,name,module){if(!module){new vm.Script(text,{filename:name});return;}if(typeof vm.SourceTextModule==='function'){new vm.SourceTextModule(text,{identifier:name});return;}const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:text,encoding:'utf8'});assert.equal(r.status,0,name+'\n'+r.stderr);}
function walk(dir,fn){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f,fn);else if(e.isFile())fn(f);}}
test('KPM backend and browser scripts parse without syntax errors',()=>{let scripts=0; const errors=[]; const check=(s,f,m)=>{scripts++;try{parse(s,f,m)}catch(e){errors.push(f+': '+e.message)}};for(const dir of ['api','public'])walk(path.join(root,dir),f=>{const rel=path.relative(root,f).replaceAll('\\','/');
// The unrelated legacy JCR estimate-mail API is broken and must be secured before restoration. Do not re-enable it as part of the KPM deployment.
if(rel==='api/email-estimate.js')return;
if(/\.(js|mjs|cjs)$/.test(f)){const s=fs.readFileSync(f,'utf8');check(s,rel,f.endsWith('.mjs')||(!f.endsWith('.cjs')&&/^\s*(?:import|export)\b/m.test(s)));return;}
if(f.endsWith('.html')){const s=fs.readFileSync(f,'utf8');let i=0;for(const m of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){i++;if(/\bsrc\s*=/i.test(m[1])||/type\s*=\s*["']?(?:application\/json|application\/ld\+json|importmap|text\/template)/i.test(m[1]))continue;check(m[2],rel+':script'+i,/\btype\s*=\s*["']?module/i.test(m[1]));}}});assert(scripts>40);assert.deepEqual(errors,[]);console.log('Parsed '+scripts+' KPM source scripts');});
