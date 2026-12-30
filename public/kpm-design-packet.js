/* Shared letter-size design packet layout for jsPDF visualizers. */
(function(root){
  "use strict";
  const text=v=>String(v??"").trim();
  function formatPhone(value){
    const raw=text(value);if(!raw)return "";
    const match=raw.match(/^(.*?)(?:\s*(?:ext\.?|extension|x|#)\s*(\d+))?$/i);
    const main=match?.[1]||raw,ext=match?.[2],digits=main.replace(/\D/g,"");
    if(!/^[+\d\s().-]+$/.test(main))return raw;
    const us=digits.length===10&&!main.startsWith("+")?digits:digits.length===11&&digits[0]==="1"?digits.slice(1):null;
    if(!us)return raw;
    return (digits.length===11?"+1 ":"")+"("+us.slice(0,3)+") "+us.slice(3,6)+"-"+us.slice(6)+(ext?" ext. "+ext:"");
  }
  function urlValue(...candidates){
    for(const value of candidates){
      let u=text(value);if(!u)continue;
      if(!/^[a-z][a-z0-9+.-]*:/i.test(u))u="https://"+u;
      try{const parsed=new URL(u);if(["http:","https:"].includes(parsed.protocol)&&parsed.hostname&& !parsed.username&&!parsed.password)return u;}catch{}
    }
    return "";
  }
  function companyContact(c={}){
    const b=c.branding||{};
    return {name:text(c.companyName||c.name||"Contractor"),phone:formatPhone(c.phone||b.phone),email:text(c.email||b.email||b.contactEmail),website:urlValue(c.websiteUrl,c.customerPageUrl,c.website,c.companyWebsite,c.url,b.websiteUrl,b.customerPageUrl,b.website),estimate:urlValue(c.estimateUrl,c.estimateURL,b.estimateUrl,b.estimateURL)};
  }
  function render(doc,options){
    const c=companyContact(options.company),isFloor=options.product==="floor",W=doc.internal.pageSize.getWidth(),H=doc.internal.pageSize.getHeight(),M=40,WIDTH=W-2*M,BOTTOM=H-M;
    const ink=[17,24,39],body=[55,65,81],muted=[71,85,105],accent=[30,58,138];let y=M,page=0;
    const set=(size,bold=false,color=body)=>{doc.setFont("helvetica",bold?"bold":"normal");doc.setFontSize(size);doc.setTextColor(...color)};
    const wrap=(v,width)=>doc.splitTextToSize(text(v)||"-",width);
    function blockImage(src,x,top,w,h,format){
      if(!src)return;
      const props=doc.getImageProperties(src),scale=Math.min(w/props.width,h/props.height),iw=props.width*scale,ih=props.height*scale;
      doc.addImage(src,format||props.fileType||"JPEG",x+(w-iw)/2,top+(h-ih)/2,iw,ih);
    }
    function pageStart(){
      if(page)doc.addPage();page++;
      doc.setFillColor(248,250,252);doc.rect(0,0,W,H,"F");y=M;
      if(page>1){set(10,true,accent);doc.text(isFloor?"Floor Coating Design Preview":"Kitchen Design Preview",M,y+8);set(9,false,muted);doc.text("Page "+page,W-M,y+8,{align:"right"});y+=20;doc.setDrawColor(229,231,235);doc.line(M,y,W-M,y);y+=14;}
    }
    function ensure(height){if(y+height>BOTTOM)pageStart();}
    function row(items,opts={}){
      const size=opts.size||10.5,line=opts.line||14,gap=opts.gap??4,columns=items.length,innerGap=columns>1?18:0,w=(WIDTH-innerGap*(columns-1))/columns;
      set(size,!!opts.bold,opts.color||body);
      const rows=items.map(([label,v])=>wrap(label+(label?": ":"")+(text(v)||"-"),w));
      const total=Math.max(...rows.map(r=>r.length));
      // Keep normal rows together and paginate particularly long notes/URLs instead of clipping.
      if(total*line+gap<=BOTTOM-M-42)ensure(total*line+gap);
      set(size,!!opts.bold,opts.color||body);
      for(let start=0;start<total;){
        if(y+line>BOTTOM){pageStart();set(size,!!opts.bold,opts.color||body);}
        const count=Math.max(1,Math.min(total-start,Math.floor((BOTTOM-y)/line)));
        rows.forEach((r,i)=>r.slice(start,start+count).forEach((v,j)=>doc.text(v,M+i*(w+innerGap),y+size+j*line)));
        y+=count*line;start+=count;
      }
      y+=gap;
    }
    function section(title){ensure(48);y+=8;set(14,true,ink);doc.text(title,M,y+14);y+=23;}
    function estimateBox(){
      const title=options.showroom?"Showroom Next Steps":isFloor?"Ready for a Floor Coating Estimate?":"Ready for a Free Cabinet Estimate?";
      const detail="Contact "+c.name+(c.phone?" at "+c.phone:"")+" to review this design and discuss your project.";
      const inner=WIDTH-32;
      set(13.5,true,accent);const headline=wrap(title,inner);
      set(10.5,false,body);const detailLines=wrap(detail,inner);
      const entries=[];if(c.website)entries.push(["Company website: "+c.website,c.website]);
      if(c.estimate&&c.estimate!==c.website)entries.push(["Request an estimate: "+c.estimate,c.estimate]);
      const linkLines=entries.map(([label,url])=>({lines:wrap(label,inner),url}));
      const height=16+headline.length*17+8+detailLines.length*14+linkLines.reduce((sum,item)=>sum+item.lines.length*14+6,0)+12;
      // Very long links may need multiple pages; use the same safe row layout in that case.
      if(height>BOTTOM-M-44){
        section(title);row([["",detail]]);entries.forEach(([label])=>row([["",label]]));return;
      }
      ensure(height);
      doc.setFillColor(239,246,255);doc.roundedRect(M,y,WIDTH,height,12,12,"F");
      let at=y+16;set(13.5,true,accent);headline.forEach((v,i)=>doc.text(v,M+16,at+13.5+i*17));at+=headline.length*17+8;
      set(10.5,false,body);detailLines.forEach((v,i)=>doc.text(v,M+16,at+10.5+i*14));at+=detailLines.length*14;
      linkLines.forEach(item=>{at+=6;set(10.5,false,accent);item.lines.forEach((v,i)=>{const baseline=at+10.5+i*14;doc.text(v,M+16,baseline);if(typeof doc.link==="function")doc.link(M+16,baseline-10.5,Math.min(inner,doc.getTextWidth(v)),14,{url:item.url});});at+=item.lines.length*14;});
      y+=height;
    }
    pageStart();
    let left=M;
    if(options.logo){try{doc.setFillColor(255,255,255);doc.roundedRect(M,y,78,55,8,8,"F");blockImage(options.logo,M+4,y+4,70,47);left=M+92;}catch{}}
    set(22,true,ink);const title=wrap(isFloor?"Floor Coating Design Preview":"Kitchen Design Preview",W-M-left);title.forEach((v,i)=>doc.text(v,left,y+22+i*25));let header=title.length*25;
    set(11,false,muted);const subtitle=wrap([c.name,c.phone].filter(Boolean).join(" | "),W-M-left);subtitle.forEach((v,i)=>doc.text(v,left,y+header+12+i*14));header+=subtitle.length*14+8;
    y+=Math.max(58,header)+8;doc.setDrawColor(229,231,235);doc.line(M,y,W-M,y);y+=8;
    section(options.clientHeading||"Customer Information");
    (options.clientRows||[]).forEach(items=>row(items.map(([label,value])=>[label,/phone/i.test(label)?formatPhone(value):value])));
    section("Company Information");
    row([["Company",c.name],["Phone",c.phone]]);row([["Email",c.email]]);row([["Website",c.website]]);
    section("Selected Design Options");
    for(let i=0;i<options.design.length;i+=2)row(options.design.slice(i,i+2));
    // Keep before/after with their labels and disclaimer on one page.
    const photoHeight=156,imgW=(WIDTH-16)/2;set(9,false,muted);
    const disclaimer=wrap("AI-generated design preview. Actual colors, materials and finished results may vary.",WIDTH);
    ensure(28+photoHeight+disclaimer.length*12+20);
    y+=8;set(12,true,ink);doc.text("Before",M,y+12);doc.text("After",M+imgW+16,y+12);y+=20;
    doc.setFillColor(255,255,255);doc.roundedRect(M,y,imgW,photoHeight,8,8,"F");doc.roundedRect(M+imgW+16,y,imgW,photoHeight,8,8,"F");
    blockImage(options.before,M+3,y+3,imgW-6,photoHeight-6);blockImage(options.after,M+imgW+19,y+3,imgW-6,photoHeight-6);
    y+=photoHeight+8;set(9,false,muted);disclaimer.forEach((v,i)=>doc.text(v,M,y+9+i*12));y+=disclaimer.length*12+14;
    estimateBox();
  }
  root.KpmDesignPacket={formatPhone,companyContact,render};
})(typeof window!=="undefined"?window:globalThis);
