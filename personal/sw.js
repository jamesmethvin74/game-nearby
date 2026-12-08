self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
 let p={title:"LocalBleachersAR",body:"Game day in Conway. Open the app for details.",tag:"game-day"};
 try{if(event.data)p=event.data.json();}catch{}
 event.waitUntil(self.registration.showNotification(String(p.title||"LocalBleachersAR"),{body:String(p.body||""),tag:String(p.tag||"game-day"),icon:"/assets/app-icon-192-v35.png",data:{url:"/personal/"}}));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 event.waitUntil((async()=>{const url=new URL("/personal/",self.location.origin).href;const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});const existing=windows.find(c=>c.url.startsWith(url));if(existing){await existing.focus();return;}await self.clients.openWindow(url);})());
});