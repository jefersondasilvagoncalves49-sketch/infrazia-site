(() => {
  const cfg = window.INFRAZIA_SUPABASE || {};
  if (!cfg.url || !cfg.publishableKey) return;
  let visitorId = "";
  try {
    visitorId = sessionStorage.getItem("infrazia_analytics_session") || "";
    if (!/^[a-f0-9-]{16,64}$/i.test(visitorId)) {
      visitorId = crypto.randomUUID();
      sessionStorage.setItem("infrazia_analytics_session",visitorId);
    }
  } catch { return; }

  const device = /tablet|ipad/i.test(navigator.userAgent) ? "tablet" :
    /mobile|android|iphone/i.test(navigator.userAgent) ? "mobile" : "desktop";
  const params = new URLSearchParams(location.search);
  const common = {
    visitor_id:visitorId,
    page_path:location.pathname,
    referrer:document.referrer || null,
    utm_source:params.get("utm_source") || null,
    device_type:device
  };
  const send = payload => {
    const body = JSON.stringify({...common,...payload});
    if (navigator.sendBeacon) {
      const blob = new Blob([body],{type:"application/json"});
      navigator.sendBeacon("/api/track",blob);
    } else {
      fetch("/api/track",{method:"POST",headers:{"Content-Type":"application/json"},body,keepalive:true}).catch(()=>{});
    }
  };
  send({event_name:"page_view"});
  window.setInterval(() => {
    if (document.visibilityState === "visible") send({event_name:"session_ping"});
  },60000);
  document.addEventListener("visibilitychange",() => {
    if (document.visibilityState === "visible") send({event_name:"session_ping"});
  });

  window.INFRAZIA_ANALYTICS = {
    productView(product) {
      send({event_name:"product_view",product_id:product.id,product_name:product.name});
    },
    buyClick(product) {
      send({event_name:"buy_click",product_id:product.id,product_name:product.name});
    }
  };
})();
