(function(){
  const routes={"lead":"custom-lead-visualizer-premium-test.html","showroom":"custom-showroom-atelier.html","custom":"custom-showroom-atelier.html"};
  const type=document.documentElement.dataset.demoType;
  const form=document.getElementById("pinForm"),input=document.getElementById("pinInput"),button=document.getElementById("pinButton"),error=document.getElementById("pinError");
  if(!form||!routes[type])return;
  form.addEventListener("submit",async function(event){
    event.preventDefault();error.textContent="";button.disabled=true;button.textContent="Checking...";
    try{
      const response=await fetch("/api/demo-pins/validate",{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",body:JSON.stringify({pin:input.value.trim(),demoType:type})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||!data.valid||!data.companyKey)throw new Error(data.error||"Demo key denied.");
      const params=new URLSearchParams({companyKey:data.companyKey,demo:"1"});
      window.location.replace("/"+routes[type]+"?"+params.toString());
    }catch(err){error.textContent=err.message||"Demo key denied.";button.disabled=false;button.textContent="Unlock Demo";}
  });
})();
