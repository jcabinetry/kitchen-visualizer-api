(function(){
  function load(src,done){
    var s=document.createElement("script");
    s.src=src;
    s.defer=true;
    if(done)s.onload=done;
    document.head.appendChild(s);
  }
  load("/admin-enhancements.js?kpmBase=1",function(){
    load("/admin-showroom-access.js");
  });
})();