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
      // FIX751: a distinct checkout host must not replace the review worker.
      const checkoutBase=Object.prototype.hasOwnProperty.call(c,'checkoutOrigin')?origin(c.checkoutOrigin):base;
      const status=async(endpoint)=>{try{const s=await get(endpoint+'/api/service-status');return s.service==='DiskRecoveryPRO.LicenseService'&&s.schema===1?s:null;}catch(_){return null;}};
      const reviewPromise=c.reviews===true?status(base):Promise.resolve(null);
      const paymentPromise=c.checkout===true&&checkoutBase?(checkoutBase===base&&c.reviews===true?reviewPromise:status(checkoutBase)):Promise.resolve(null);
      const [s,payment]=await Promise.all([reviewPromise,paymentPromise]);
      const review=c.reviews===true&&s!==null&&s.reviewsReady===true;
      const checkoutAvailable=s=>s!==null&&s.checkoutReady===true;
      const checkout=c.checkout===true&&checkoutAvailable(payment);
      // Order lookup on a configured payment origin remains available during temporary readiness failures.
      return {reviewsState:review?'ready':c.reviews===true?'not-ready':'not-enabled',reviewsApiUrl:review?base:'',checkoutApi:checkout?checkoutBase:'',orderApi:c.checkout===true&&checkoutBase&&payment!==null?checkoutBase:'',checkoutReady:checkout};
    }catch(_){return disabled;}
  }
  window.DRPRefreshServiceConfig=refresh;
  window.DRPServiceConfig=refresh();
})();
