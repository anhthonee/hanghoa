// Service worker: notifications for installed app and scheduled CRM reminders.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{
 let p={};try{p=e.data?.json()||{}}catch{}
 e.waitUntil(self.registration.showNotification('Nhắc lịch chăm khách',{body:'Bạn có lịch chăm khách sắp tới. Mở sổ khách hàng để xem.',tag:'crm-due',icon:'./apple-touch-icon.png',data:{crm:true}}));
});
self.addEventListener('notificationclick',e=>{
 e.notification.close();
 const crm=e.notification.data?.crm;
 e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async l=>{
  const url=new URL(crm?'./#/crm':'./',self.registration.scope).href;
  const c=l.find(x=>x.url.startsWith(self.registration.scope));
  if(c){if(crm&&!c.url.endsWith('#/crm')){try{await c.navigate(url)}catch{}}return c.focus();}
  return self.clients.openWindow(url);
 }));
});
