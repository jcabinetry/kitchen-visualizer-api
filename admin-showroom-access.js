(function(){
  function byId(id){return document.getElementById(id);}
  function key(){return (byId("companyKey")?.value||"").trim();}
  function slug(value){return String(value||"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");}
  function showroomUrl(value){var k=String(value||"").trim()||"customer-key";return "https://showroom.kpmvisuals.com/"+encodeURIComponent(k);}
  function showroomIframe(value){return '<iframe\nsrc="'+showroomUrl(value)+'"\nstyle="width:100%;height:2100px;border:none;background:white;"\nloading="lazy">\n</iframe>';}
  try{
    if(typeof embedSnippet==="function"){
      var oldEmbed=embedSnippet;
      embedSnippet=function(companyKey,type){
        if(type==="showroom"||type==="custom")return showroomIframe(companyKey);
        return oldEmbed(companyKey,type);
      };
    }
  }catch(_){}
  var helper=byId("helperSnippet")?.closest(".helper-box");
  if(!helper||byId("hostedShowroomUrl"))return;
  var panel=document.createElement("div");
  panel.innerHTML='<div class="section-title">Showroom Access</div>'+
    '<div class="tiny-note">Use this hosted link directly, put it behind a website button, or embed it on the customer\'s own website. No separate Webador page is needed.</div>'+
    '<label class="full">Hosted Showroom URL<input id="hostedShowroomUrl" type="text" readonly></label>'+
    '<div class="helper-actions">'+
      '<button class="primary" id="openHostedShowroomButton" type="button">Open Showroom</button>'+
      '<button class="link-button" id="copyHostedShowroomButton" type="button">Copy Showroom Link</button>'+
      '<button class="link-button" id="copyHostedIframeButton" type="button">Copy iframe Code</button>'+
    '</div>';
  helper.insertBefore(panel,helper.firstChild);
  function sync(){
    var url=showroomUrl(key());
    var input=byId("hostedShowroomUrl");
    if(input)input.value=url;
  }
  function copy(value,message){
    if(typeof copyText==="function"){copyText(value,message);return;}
    navigator.clipboard?.writeText(value);
  }
  byId("openHostedShowroomButton")?.addEventListener("click",function(){window.open(showroomUrl(key()),"_blank","noopener");});
  byId("copyHostedShowroomButton")?.addEventListener("click",function(){copy(showroomUrl(key()),"Showroom link copied.");});
  byId("copyHostedIframeButton")?.addEventListener("click",function(){copy(showroomIframe(key()),"Showroom iframe copied.");});
  var keyInput=byId("companyKey"),nameInput=byId("companyName"),lastAuto="";
  keyInput?.addEventListener("input",function(){sync();if(keyInput.value!==lastAuto)lastAuto="";});
  nameInput?.addEventListener("input",function(){
    if(!keyInput||keyInput.disabled)return;
    if(keyInput.value&&!lastAuto)return;
    var next=slug(nameInput.value);
    keyInput.value=next;
    lastAuto=next;
    keyInput.dispatchEvent(new Event("input",{bubbles:true}));
    sync();
  });
  var marker=byId("helperKey");
  if(marker)new MutationObserver(sync).observe(marker,{childList:true,subtree:true,characterData:true});
  sync();
})();