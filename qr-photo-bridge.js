(function(){
  const API_BASE="https://kitchen-visualizer-api.vercel.app";
  if(window.__kpmQrPhotoBridgeLoaded)return;
  window.__kpmQrPhotoBridgeLoaded=true;

  const input=document.getElementById("jcr_photo")||document.getElementById("fcv-photo");
  if(!input)return;

  const app=input.id==="fcv-photo"?"floor":"cabinet";
  const params=new URLSearchParams(location.search);
  const companyKey=params.get("companyKey")||params.get("company")||window.DEMO_COMPANY_KEY||document.documentElement.dataset.companyKey||"public";
  const hostCard=input.closest(".jcr-card,.fcv-card")||input.parentElement;
  if(!hostCard)return;

  const style=document.createElement("style");
  style.textContent=`
  .kpm-phone-upload{margin-top:14px;border:1px solid #dbe3ef;border-radius:18px;background:linear-gradient(180deg,#fff,#f8fafc);padding:16px}
  .kpm-phone-row{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}
  .kpm-phone-copy strong{display:block;font-size:16px;color:#172033}.kpm-phone-copy small{display:block;margin-top:4px;color:#687386;line-height:1.35}
  .kpm-phone-btn{min-height:44px;border:0;border-radius:12px;padding:0 16px;background:#2457a6;color:#fff;font:inherit;font-weight:900;cursor:pointer}
  .kpm-phone-modal{position:fixed;inset:0;background:rgba(15,23,42,.62);z-index:2147483000;display:none;place-items:center;padding:18px}
  .kpm-phone-modal.active{display:grid}
  .kpm-phone-dialog{width:min(440px,100%);background:#fff;border-radius:24px;box-shadow:0 30px 90px rgba(0,0,0,.3);padding:22px;text-align:center;position:relative}
  .kpm-phone-close{position:absolute;right:12px;top:12px;border:0;width:38px;height:38px;border-radius:999px;background:#eef2f7;color:#172033;font-size:22px;cursor:pointer}
  .kpm-phone-dialog h3{margin:8px 34px 8px;font-size:24px;color:#172033}.kpm-phone-dialog p{color:#687386;line-height:1.45}
  .kpm-qr-wrap{width:250px;height:250px;margin:16px auto;display:grid;place-items:center;border:1px solid #e0e6ef;border-radius:18px;background:white;padding:12px}
  .kpm-qr-wrap canvas{max-width:100%;height:auto}
  .kpm-phone-url{font-size:12px;word-break:break-all;background:#f6f8fb;padding:10px;border-radius:10px;color:#5e6878}
  .kpm-phone-status{min-height:22px;margin-top:12px;font-size:14px;font-weight:800;color:#2457a6}
  .kpm-phone-actions{display:flex;gap:8px;margin-top:12px}.kpm-phone-actions button{flex:1;min-height:42px;border:0;border-radius:10px;font:inherit;font-weight:850;cursor:pointer}.kpm-copy{background:#edf3ff;color:#2457a6}.kpm-cancel{background:#eef1f6;color:#172033}
  @media(max-width:540px){.kpm-phone-row{align-items:stretch}.kpm-phone-btn{width:100%}.kpm-phone-dialog{padding:18px}.kpm-qr-wrap{width:220px;height:220px}}
  `;
  document.head.appendChild(style);

  const panel=document.createElement("div");
  panel.className="kpm-phone-upload";
  panel.innerHTML=`
    <div class="kpm-phone-row">
      <div class="kpm-phone-copy">
        <strong>Upload from a phone</strong>
        <small>Scan a QR code and send the photo straight to this showroom screen.</small>
      </div>
      <button class="kpm-phone-btn" type="button">Show QR Code</button>
    </div>`;
  const preview=input.id==="fcv-photo"?document.getElementById("fcv-preview"):null;
  if(preview)preview.insertAdjacentElement("afterend",panel); else input.insertAdjacentElement("afterend",panel);

  const modal=document.createElement("div");
  modal.className="kpm-phone-modal";
  modal.innerHTML=`
    <div class="kpm-phone-dialog" role="dialog" aria-modal="true" aria-label="Upload from phone">
      <button class="kpm-phone-close" type="button" aria-label="Close">×</button>
      <h3>Scan to upload your photo</h3>
      <p>Open your phone camera, scan the code, then take or choose a photo. It will appear here automatically.</p>
      <div class="kpm-qr-wrap"><canvas width="220" height="220"></canvas></div>
      <div class="kpm-phone-url"></div>
      <div class="kpm-phone-status">Creating secure upload session...</div>
      <div class="kpm-phone-actions">
        <button class="kpm-copy" type="button">Copy Link</button>
        <button class="kpm-cancel" type="button">Close</button>
      </div>
    </div>`;
  document.body.appendChild(modal);

  const qrCanvas=modal.querySelector("canvas");
  const urlBox=modal.querySelector(".kpm-phone-url");
  const statusBox=modal.querySelector(".kpm-phone-status");
  const showButton=panel.querySelector(".kpm-phone-btn");
  const closeButtons=[modal.querySelector(".kpm-phone-close"),modal.querySelector(".kpm-cancel")];
  const copyButton=modal.querySelector(".kpm-copy");
  let currentSession="";
  let currentUrl="";
  let pollTimer=null;
  let qrLibPromise=null;

  function loadQrLib(){
    if(window.QRCode)return Promise.resolve(window.QRCode);
    if(qrLibPromise)return qrLibPromise;
    qrLibPromise=new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="https://cdn.jsdelivr.net/npm/qrcode@1.5.4/build/qrcode.min.js";
      script.onload=()=>window.QRCode?resolve(window.QRCode):reject(new Error("QR library unavailable."));
      script.onerror=()=>reject(new Error("QR library unavailable."));
      document.head.appendChild(script);
    });
    return qrLibPromise;
  }

  function closeModal(){
    modal.classList.remove("active");
    if(pollTimer){clearInterval(pollTimer);pollTimer=null;}
  }
  closeButtons.forEach(btn=>btn&&btn.addEventListener("click",closeModal));
  modal.addEventListener("click",e=>{if(e.target===modal)closeModal();});

  async function copy(value){
    try{await navigator.clipboard.writeText(value);statusBox.textContent="Upload link copied."}
    catch(_){
      const t=document.createElement("textarea");t.value=value;document.body.appendChild(t);t.select();document.execCommand("copy");t.remove();statusBox.textContent="Upload link copied.";
    }
  }
  copyButton.addEventListener("click",()=>currentUrl&&copy(currentUrl));

  async function pushIntoVisualizer(imageUrl){
    statusBox.textContent="Photo received. Loading it into the visualizer...";
    const response=await fetch(imageUrl,{cache:"no-store"});
    if(!response.ok)throw new Error("Could not download uploaded photo.");
    const blob=await response.blob();
    const file=new File([blob],"phone-upload.jpg",{type:blob.type||"image/jpeg"});
    const dt=new DataTransfer();
    dt.items.add(file);
    input.files=dt.files;
    input.dispatchEvent(new Event("change",{bubbles:true}));
    await fetch(API_BASE+"/api/photo-session",{
      method:"DELETE",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({session:currentSession})
    }).catch(()=>{});
    statusBox.textContent="Photo added to the visualizer.";
    setTimeout(closeModal,900);
  }

  async function poll(){
    if(!currentSession)return;
    try{
      const response=await fetch(API_BASE+"/api/photo-session?session="+encodeURIComponent(currentSession),{cache:"no-store"});
      const data=await response.json().catch(()=>({}));
      if(response.status===404){
        statusBox.textContent="This QR code expired. Close and create a new one.";
        if(pollTimer){clearInterval(pollTimer);pollTimer=null;}
        return;
      }
      if(!response.ok)return;
      if(data.status==="ready"&&data.imageUrl){
        if(pollTimer){clearInterval(pollTimer);pollTimer=null;}
        await pushIntoVisualizer(data.imageUrl);
      }
    }catch(_){}
  }

  async function start(){
    modal.classList.add("active");
    statusBox.textContent="Creating secure upload session...";
    urlBox.textContent="";
    currentSession="";
    currentUrl="";
    if(pollTimer){clearInterval(pollTimer);pollTimer=null;}
    try{
      const response=await fetch(API_BASE+"/api/photo-session",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({companyKey,app})
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||"Could not create upload session.");
      currentSession=data.session;
      currentUrl=location.origin+"/qr-photo-upload.html?session="+encodeURIComponent(data.session)+"&app="+encodeURIComponent(app);
      urlBox.textContent=currentUrl;
      statusBox.textContent="Waiting for photo from phone...";
      try{
        const QR=await loadQrLib();
        await QR.toCanvas(qrCanvas,currentUrl,{width:220,margin:1,errorCorrectionLevel:"M"});
      }catch(_){
        statusBox.textContent="QR code could not load. Use Copy Link instead.";
      }
      pollTimer=setInterval(poll,1800);
      poll();
    }catch(err){
      statusBox.textContent=err.message||"Could not create upload session.";
    }
  }

  showButton.addEventListener("click",start);
})();