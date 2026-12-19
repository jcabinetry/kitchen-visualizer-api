(function(){
  const script=document.currentScript;
  const app=script?.dataset.app;
  if(!["cabinet","floor"].includes(app))return;
  if(window.__kpmQrPhotoV2)return;
  const input=document.getElementById("fcv-photo")||document.getElementById("jcr_photo");
  if(!input)return;
  window.__kpmQrPhotoV2=true;
  const host=app==="floor"?"https://floor-coating-visualizer.vercel.app":"https://kitchen-visualizer-api.vercel.app";
  const endpoint=host+"/api/photo-session";
  const anchor=document.querySelector(".kv-studio-photo-buttons")||document.getElementById("fcv-preview")||input;
  const style=document.createElement("style");
  style.textContent=`
    .kpm-phone-upload{box-sizing:border-box;width:100%;margin:16px 0 8px;padding:14px;border:1px solid #d9dedf;border-radius:12px;background:#fff;color:#172033;text-align:left;line-height:1.4}
    .kpm-phone-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .kpm-phone-copy{flex:1;min-width:160px}.kpm-phone-copy strong{display:block;font-size:15px;font-weight:700;line-height:1.35;color:#172033}.kpm-phone-copy small{display:block;color:#667085;font-size:12px;margin-top:3px}
    .kpm-phone-upload button,.kpm-phone-upload a.kpm-phone-link{box-sizing:border-box;border-radius:8px;border:1px solid #d0d5dd;background:#fff;color:#172033;font:inherit;font-size:13px;font-weight:750;min-height:44px;padding:9px 14px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:7px}
    .kpm-phone-upload .kpm-phone-start{background:var(--kv-primary,#2457a6);color:#fff;border-color:var(--kv-primary,#2457a6)}
    .kpm-phone-upload button:disabled{opacity:.5;cursor:not-allowed}
    .kpm-phone-upload button:focus-visible,.kpm-phone-upload a:focus-visible{outline:3px solid #739ad1;outline-offset:2px}
    .kpm-phone-expanded{border-top:1px solid #e7eaec;padding-top:14px;margin-top:14px;text-align:center}
    .kpm-phone-expanded[hidden],.kpm-phone-qr[hidden],.kpm-phone-actions[hidden]{display:none!important}
    .kpm-phone-qr{display:block;width:min(268px,100%);height:auto;margin:12px auto;border:1px solid #e4e7ec;padding:4px;background:#fff}
    .kpm-phone-instructions{margin:0 auto 8px;max-width:400px;font-size:14px;color:#344054}
    .kpm-phone-status{margin:10px 0 0;font-size:13px;color:#344054;min-height:20px;overflow-wrap:anywhere}
    .kpm-phone-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:12px}
    .kpm-phone-upload.kpm-phone-received .kpm-phone-instructions,.kpm-phone-upload.kpm-phone-received .kpm-phone-cancel,.kpm-phone-upload.kpm-phone-received .kpm-phone-copy small{display:none!important}
    .kpm-phone-upload.kpm-phone-received .kpm-phone-expanded{margin:8px 0 0;padding:0;border:0;text-align:left}
    .kpm-phone-upload.kpm-phone-received .kpm-phone-status{margin:0;min-height:0;color:#286245}
    @media(max-width:540px){.kpm-phone-start{width:100%}.kpm-phone-row{align-items:stretch}.kpm-phone-expanded{padding:10px 0}.kpm-phone-actions>*{flex:1}}
  `;
  document.head.appendChild(style);
  const panel=document.createElement("section");
  panel.className="kpm-phone-upload";
  panel.innerHTML=`<div class="kpm-phone-row"><div class="kpm-phone-copy"><strong>Upload from your phone</strong><small>Scan a QR code to send your photo directly here.</small></div><button class="kpm-phone-start" type="button" aria-expanded="false">Show QR code</button></div>
  <div class="kpm-phone-expanded" hidden>
   <p class="kpm-phone-instructions">Scan with your phone camera, then take or choose a photo. It will appear here automatically. The link expires in 10 minutes.</p>
   <img class="kpm-phone-qr" alt="Scan this QR code with your phone camera" hidden>
   <p class="kpm-phone-status" role="status" aria-live="polite"></p>
   <div class="kpm-phone-actions" hidden><button class="kpm-phone-copy-btn" type="button">Copy link</button><a class="kpm-phone-link" target="_blank" rel="noopener noreferrer">Open upload link</a></div>
   <button class="kpm-phone-cancel" type="button" style="margin-top:10px">Cancel</button>
  </div>`;
  anchor.insertAdjacentElement("afterend",panel);
  const startBtn=panel.querySelector(".kpm-phone-start"),expanded=panel.querySelector(".kpm-phone-expanded"),image=panel.querySelector(".kpm-phone-qr"),status=panel.querySelector(".kpm-phone-status"),actions=panel.querySelector(".kpm-phone-actions"),link=panel.querySelector(".kpm-phone-link"),copy=panel.querySelector(".kpm-phone-copy-btn"),cancel=panel.querySelector(".kpm-phone-cancel");
  let active=null,serial=0,timer=null,injecting=false,failures=0;
  function state(){startBtn.disabled=input.disabled; }
  new MutationObserver(state).observe(input,{attributes:true,attributeFilter:["disabled"]});
  state();
  async function rpc(body){
    const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",credentials:"omit",body:JSON.stringify(body)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw Object.assign(new Error(result.error||"Phone upload is temporarily unavailable."),{status:response.status});
    return result;
  }
  function clearTimer(){if(timer!==null)clearTimeout(timer);timer=null;}
  function release(record){if(record)rpc({action:"close",session:record.session,token:record.desktopToken}).catch(()=>{});}
  function reset(show=false){
    panel.classList.remove("kpm-phone-received");
    serial++;clearTimer();
    const record=active;active=null;release(record);
    expanded.hidden=!show;image.hidden=true;image.removeAttribute("src");actions.hidden=true;link.removeAttribute("href");
    startBtn.setAttribute("aria-expanded",String(show));startBtn.textContent=show?"New QR code":"Show QR code";
  }
  cancel.addEventListener("click",()=>reset(false));
  input.addEventListener("change",()=>{if(!injecting&&(active||panel.classList.contains("kpm-phone-received"))&&input.files?.length)reset(false);});
  copy.addEventListener("click",async()=>{
    const value=active?.uploadUrl;if(!value)return;
    try{await navigator.clipboard.writeText(value);status.textContent="Upload link copied. Waiting for your photo…";}
    catch{const field=document.createElement("textarea");field.value=value;panel.appendChild(field);field.select();const ok=document.execCommand("copy");field.remove();status.textContent=ok?"Upload link copied.":"Use Open upload link, or right-click it to copy the link.";}
  });
  async function receive(record,data,version){
    if(version!==serial||record!==active)return;
    if(input.disabled)throw Error("The photo controls are not available yet. Try again.");
    if(typeof data.image!=="string"||!data.image.startsWith("data:image/jpeg;base64,"))throw Error("The uploaded photo could not be read.");
    // Reuse the existing visualizer's file upload pipeline, without rendering or submitting a lead.
    const content=await (await fetch(data.image)).blob();
    if(version!==serial||record!==active)return;
    const dt=new DataTransfer();
    dt.items.add(new File([content],"phone-photo.jpg",{type:"image/jpeg"}));
    injecting=true;
    try{input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));}
    finally{injecting=false;}
    reset(true);
    panel.classList.add("kpm-phone-received");
    status.textContent="Photo received. Ready to continue.";
    startBtn.textContent="Upload another photo";
    cancel.textContent="Done";
  }
  async function poll(record,version){
    if(version!==serial||record!==active)return;
    if(Date.now()>=record.expiresAt){reset(true);status.textContent="This QR code expired. Select New QR code to try again.";return;}
    try{
      const data=await rpc({action:"poll",session:record.session,token:record.desktopToken});
      if(version!==serial||record!==active)return;
      failures=0;
      if(data.status==="ready"){status.textContent="Photo received. Loading it…";await receive(record,data,version);return;}
      status.textContent="Waiting for a photo from your phone…";
    }catch(err){
      if(version!==serial||record!==active)return;
      if(err.status===404){reset(true);status.textContent="This QR code expired. Select New QR code to try again.";return;}
      failures++;status.textContent=failures>=3?"Connection interrupted. Retrying automatically…":"Waiting for a photo from your phone…";
    }
    if(version===serial&&record===active)timer=setTimeout(()=>poll(record,version),failures?4000:2500);
  }
  startBtn.addEventListener("click",async()=>{
    if(input.disabled)return;
    reset(true);const version=serial;cancel.textContent="Cancel";failures=0;
    status.textContent="Creating your private upload link…";
    try{
      const record=await rpc({action:"create",app});
      if(version!==serial){release(record);return;}
      if(!record.session||!record.desktopToken||!record.uploadUrl?.startsWith(host+"/qr-photo-upload.html#")||!record.qrImage?.startsWith("data:image/png;base64,"))throw Error("Could not create the upload link.");
      active=record;
      image.src=record.qrImage;image.hidden=false;
      link.href=record.uploadUrl;actions.hidden=false;
      status.textContent="Waiting for a photo from your phone…";
      poll(record,version);
    }catch(err){if(version===serial)status.textContent=err.message||"Could not create a QR code.";}
  });
})();
