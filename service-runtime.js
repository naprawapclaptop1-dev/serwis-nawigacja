/* Public endpoint discovery. Only the owner-managed public config on main is read;
   no secrets, no local-storage override, no payment if readiness is unavailable. */
(() => {
  'use strict';
  const configUrl='https://raw.githubusercontent.com/naprawapclaptop1-dev/serwis-nawigacja/main/diskrecoverypro-services/endpoint.json';
  const disabled={reviewsState:'unavailable',reviewsApiUrl:'',checkoutApi:'',orderApi:'',checkoutReady:false};
  const origin=value=>{try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.pathname==='/'&&!u.search&&!u.hash&&!/^(localhost|127\.|\[)/i.test(u.hostname)?u.origin:'';}catch(_){return '';}};
  async function get(url){const c=new AbortController();const timer=setTimeout(()=>c.abort(),8000);try{const r=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:c.signal,headers:{Accept:'application/json'}});if(!r.ok)throw Error('HTTP '+r.status);const body=await r.text();if(body.length>65536)throw Error('Limit JSON');return JSON.parse(body);}finally{clearTimeout(timer);}}
  async function refresh(){
    try{
      const c=await get(configUrl+'?t='+Date.now());if(c.schema!==1||c.product!=='DiskRecoveryPRO')return disabled;
      const base=origin(c.origin);if(!base)return disabled;
      const s=await get(base+'/api/service-status');if(s.service!=='DiskRecoveryPRO.LicenseService'||s.schema!==1)return disabled;
      const review=c.reviews===true&&s.reviewsReady===true;
      const checkout=c.checkout===true&&s.checkoutReady===true;
      return {reviewsState:review?'ready':c.reviews===true?'not-ready':'not-enabled',reviewsApiUrl:review?base:'',checkoutApi:checkout?base:'',orderApi:c.checkout===true?base:'',checkoutReady:checkout};
    }catch(_){return disabled;}
  }
  window.DRPRefreshServiceConfig=refresh;
  window.DRPServiceConfig=refresh();
})();
