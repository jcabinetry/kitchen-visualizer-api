const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('public/kpm-admin.html','utf8');
const part=src.slice(src.indexOf('// Workspace owns the assignment UI.'),src.indexOf('$("signOut").addEventListener("click",signOut);'));
class E{
 constructor(tag){this.tagName=tag;this.children=[];this.value='';this.open=false;this.disabled=false;this.listeners={};this._text=''}
 append(...v){this.children.push(...v)}
 replaceChildren(...v){this.children=v;this._text=''}
 get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ')}
 set textContent(t){this._text=t;this.children=[]}
 addEventListener(k,f){this.listeners[k]=f}
 showModal(){this.open=true}
 close(){this.open=false;this.listeners.close?.()}
 reset(){for(const id of ['hubCommsName','hubCommsEmail','hubCommsPhone','hubCommsVoiceEmail'])nodes[id].value=''}
}
const nodes=Object.fromEntries([...src.matchAll(/id="(hubComms[^"]+|hubVoiceIdentity)"/g)].map(m=>[m[1],new E('div')]));
const $=id=>nodes[id],quickNode=(tag,cls,t)=>{const e=new E(tag);if(t)e.textContent=t;return e};
const accounts=[{id:'owner',name:'Owner',active:true,settings:{name:'Test Owner',email:'owner@ex.test',phone:'7205550100',voiceEmail:'voice@ex.test'}},{id:'rep1',name:'Paige Example',active:true,settings:{}},{id:'rep2',name:'Former Rep',active:false,settings:{email:'former@ex.test'}}];
const saves=[];let fail=false;
const context=vm.createContext({$,quickNode,session:{},request:async(action,b)=>{if(fail)throw Error('Unavailable');if(action==='crmCommunicationAccounts')return {ok:true,accounts:structuredClone(accounts)};if(action==='crmCommunicationSettings'){saves.push(b);accounts.find(m=>m.id===b.target).settings=b.fields;return {ok:true}}throw Error(action)},console});
vm.runInContext(part,context);
(async()=>{
 await vm.runInContext('hubLoadCommunicationAccounts()',context);
 assert.equal(nodes.hubCommsRows.children.length,3);
 assert.match(nodes.hubCommsRows.textContent,/Paige Example/);assert.match(nodes.hubCommsRows.textContent,/Disabled rep/);assert.match(nodes.hubVoiceIdentity.textContent,/7205550100 · Sign-in: voice@ex.test/);
 vm.runInContext('hubEditCommunicationAccount("rep1")',context);
 assert.equal(nodes.hubCommsTitle.textContent,'Edit Paige Example assignment');assert.equal(nodes.hubCommsName.value,'Paige Example');
 nodes.hubCommsEmail.value='paige@ex.test';await nodes.hubCommsForm.listeners.submit({preventDefault(){}});
 assert.equal(saves.length,1);assert.equal(saves[0].target,'rep1');assert.equal(saves[0].fields.email,'paige@ex.test');assert.equal(saves[0].fields.phone,'');assert.equal(accounts[0].settings.email,'owner@ex.test');assert.match(nodes.hubCommsRows.textContent,/paige@ex.test/);
 vm.runInContext('hubEditCommunicationAccount("rep1")',context);fail=true;await nodes.hubCommsForm.listeners.submit({preventDefault(){}});assert.equal(nodes.hubCommsDialog.open,true);assert.equal(nodes.hubCommsDialogStatus.textContent,'Unavailable');
 fail=false;vm.runInContext('session=null;hubResetCommunicationAccounts()',context);assert.equal(nodes.hubCommsRows.children.length,0);assert.equal(nodes.hubCommsDialog.open,false);
 assert.match(src,/\["workspace-home","Overview"\],\["communication-accounts","Communication accounts"\],\["gmail","Email"\],\["voice","Google Voice"\]/);
 assert.match(src,/\$\("hubCommunicationAccounts"\)\.hidden=view!=="communication-accounts"/);
 const server=fs.readFileSync('api/hub-session.js','utf8'),proxy=server.slice(server.indexOf('  if(["crmCommunicationAccounts"'),server.indexOf('  if(["activityFeed"'));
 let body;const invoke=new Function('ctx','return (async()=>{const {action,token,db,b,res,sessionKey,mint,serviceJson,SALES_API}=ctx;'+proxy+'})()');
 const base={action:'crmCommunicationSettings',token:'session',db:{get:async()=>({expiresAt:Date.now()+100000})},b:{target:'rep1',fields:{email:'paige@ex.test'},unexpected:true},sessionKey:()=>'',mint:()=>({access:{sales:'test'}}),serviceJson:async(url,token,options)=>{body=options.body;return {ok:true}},SALES_API:'safe'};
 const res={statusCode:200,status(c){this.statusCode=c;return this},json(j){return j}};
 await invoke({...base,res});assert.equal(body.target,'rep1');assert.equal(body.unexpected,undefined);assert.equal(body.fields.email,'paige@ex.test');
 await invoke({...base,token:'',res});assert.equal(res.statusCode,401);
 console.log('Workspace mock tests passed: account list, isolated rep edit, pending phone, voice identity, save error, sign-out, owner proxy and navigation wiring.');
})().catch(e=>{console.error(e);process.exit(1)});
