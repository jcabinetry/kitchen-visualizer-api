/* Owner customer branding: file uploads and optional URLs share the existing logoUrl field. */
(function(){
  "use strict";
  const states=new WeakMap(),maxBytes=10*1024*1024,maxEncoded=180000;
  const imageData=/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/]+={0,2}$/i;
  const create=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  function validUrl(text){try{const u=new URL(text);return text.length<=2048&&u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}}
  function previewSource(value){const v=String(value||"").trim();if(v.length<=1000000&&imageData.test(v))return v;if(v.length<=2048){try{const u=new URL(v,location.origin);if(v&&(u.protocol==="https:"||u.protocol==="http:")&&!u.username&&!u.password)return u.href;}catch{}}return "";}
  async function encodeLogoFile(file){
    if(!file||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Choose a PNG, JPG or WebP logo.");
    if(!file.size||file.size>maxBytes)throw Error("Choose a logo file under 10 MB.");
    const objectUrl=URL.createObjectURL(file);
    try{
      const image=new Image();
      await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(Error("This image could not be opened. Try a different file."));image.src=objectUrl;});
      const w=image.naturalWidth,h=image.naturalHeight;
      if(!w||!h||w*h>25000000)throw Error("Choose an image smaller than 25 megapixels.");
      const canvas=document.createElement("canvas");
      for(const [size,quality] of [[640,.92],[512,.84],[384,.78],[256,.72]]){
        const scale=Math.min(1,size/Math.max(w,h));
        canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
        const ctx=canvas.getContext("2d");if(!ctx)throw Error("Logo processing is not supported by this browser.");
        ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
        const data=canvas.toDataURL("image/webp",quality);
        if(data.length<=maxEncoded&&imageData.test(data))return data;
      }
      throw Error("This logo is too large after resizing. Try a smaller image.");
    }finally{URL.revokeObjectURL(objectUrl);}
  }
  function renderPreview(s,value){
    const src=previewSource(value);
    s.image.hidden=!src;s.empty.hidden=!!src;
    if(src){s.image.src=src;}else{s.image.removeAttribute("src");}
  }
  function refresh(input){
    const s=states.get(input);if(!s)return;
    s.revision++;s.busy=false;s.file.disabled=false;s.url.disabled=false;s.file.value="";
    s.fallback=input.value||"";
    s.url.value=/^https?:\/\//i.test(input.value)?input.value:"";s.url.setCustomValidity("");
    renderPreview(s,input.value);
    s.status.textContent=input.value?"Current customer logo. Choose a file to replace it.":"Choose a logo image, or enter its URL.";
  }
  function connect(input){
    if(!input)return;
    if(states.has(input))return;
    const host=input.closest("[data-kpm-logo-host]");if(!host)return;
    host.classList.add("kpm-logo-control");
    const title=create("div","kpm-logo-title","Customer logo");
    const preview=create("div","kpm-logo-preview"),image=create("img"),empty=create("span","","No logo selected");
    image.alt="Customer logo preview";image.hidden=true;preview.append(image,empty);
    image.addEventListener("error",()=>{image.hidden=true;empty.hidden=false;empty.textContent="Logo preview unavailable";});
    image.addEventListener("load",()=>{image.hidden=false;empty.hidden=true;empty.textContent="No logo selected";});
    const fileLabel=create("label","kpm-logo-label","Upload logo file");
    const file=create("input","kpm-logo-file");file.type="file";file.accept="image/png,image/jpeg,image/webp";fileLabel.append(file);
    const hint=create("small","kpm-logo-hint","PNG, JPG or WebP · up to 10 MB. Image is resized to fit.");
    const urlLabel=create("label","kpm-logo-label","Logo URL (optional)");
    const url=create("input");url.type="url";url.placeholder="https://example.com/logo.png";urlLabel.append(url);
    const status=create("small","kpm-logo-status");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    host.append(title,preview,fileLabel,hint,urlLabel,status);
    const s={host,preview,image,empty,file,url,status,busy:false,revision:0,fallback:""};states.set(input,s);
    url.addEventListener("input",()=>{
      const val=url.value.trim();
      if(!val){url.setCustomValidity("");input.value=s.fallback;renderPreview(s,input.value);status.textContent=input.value?"Keeping the current logo.":"Choose a logo file or enter a URL.";return;}
      if(!validUrl(val)){url.setCustomValidity("Enter a valid HTTPS image URL.");status.textContent="Enter a valid HTTPS image URL, or upload a logo file.";return;}
      url.setCustomValidity("");input.value=val;renderPreview(s,val);status.textContent="URL selected. Save the customer to apply.";
    });
    file.addEventListener("change",async()=>{
      const selected=file.files?.[0];if(!selected)return;
      const revision=++s.revision;s.busy=true;file.disabled=true;url.disabled=true;status.textContent="Preparing logo…";
      try{
        const data=await encodeLogoFile(selected);
        if(revision!==s.revision)return;
        input.value=data;s.fallback=data;url.value="";url.setCustomValidity("");renderPreview(s,data);
        status.textContent="Logo ready. Save the customer to apply.";
      }catch(error){if(revision===s.revision)status.textContent=error.message||"Could not read this logo.";}
      finally{if(revision===s.revision){s.busy=false;file.disabled=false;url.disabled=false;file.value="";}}
    });
    refresh(input);
  }
  function readyToSave(input){
    const s=states.get(input);if(!s)return true;
    if(s.busy){s.status.textContent="Please wait for the logo to finish processing.";return false;}
    if(!s.url.checkValidity()){s.url.reportValidity();return false;}
    return true;
  }
  function start(){
    const style=create("style");
    style.textContent=".kpm-logo-control{grid-column:1/-1;display:grid;gap:8px;min-width:0}.kpm-logo-title{font-size:12px;font-weight:800;color:#53647a;text-transform:uppercase}.kpm-logo-preview{display:flex;align-items:center;justify-content:center;width:100%;min-height:76px;max-height:110px;padding:8px;background:#f5f7fa;border:1px solid #dfe6ef;border-radius:10px;color:#64748b;font-size:12px}.kpm-logo-preview img{display:block;max-height:90px;max-width:min(100%,260px);width:auto;height:auto;object-fit:contain}.kpm-logo-preview img[hidden],.kpm-logo-preview span[hidden]{display:none}.kpm-logo-label{display:block;min-width:0}.kpm-logo-control input{max-width:100%}.kpm-logo-hint,.kpm-logo-status{font-size:12px;color:#64748b;line-height:1.4}.kpm-logo-read img{max-width:180px;max-height:70px;object-fit:contain;display:block}";
    document.head.append(style);connect(document.getElementById("logoUrl"));
  }
  window.kpmLogoUpload={connect,refresh,readyToSave,encodeLogoFile};
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start,{once:true});else start();
})();
