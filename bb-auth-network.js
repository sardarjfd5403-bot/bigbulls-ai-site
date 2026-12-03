(()=>{"use strict";
const nativeFetch=window.fetch.bind(window);
const authRequest=input=>{try{const u=new URL(typeof input==="string"?input:input.url,location.href);return u.pathname.includes("/auth/v1/token")||u.pathname.includes("/auth/v1/user")||u.pathname.includes("/auth/v1/health")}catch(_){return false}};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
window.BBAuthNetworkFetch=async function(input,init){
 if(!authRequest(input))return nativeFetch(input,init);
 let lastError;
 for(let attempt=0;attempt<3;attempt++){
  try{
   const requestInput=input instanceof Request?input.clone():input;
   const response=await nativeFetch(requestInput,init);
   if(attempt<2&&[502,503,504].includes(response.status)){await wait(400*(attempt+1));continue}
   return response;
  }catch(error){
   lastError=error;
   if(attempt<2){await wait(400*(attempt+1));continue}
  }
 }
 console.error("BIGBULLS auth network request failed after retries",lastError);
 throw new TypeError("Secure login server could not be reached after 3 attempts. Check the client's internet connection, disable any VPN/ad-blocking DNS temporarily, and retry.");
};
})();