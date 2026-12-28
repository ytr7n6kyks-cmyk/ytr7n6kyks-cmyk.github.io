(() => {
 let theme='dark';try{theme=localStorage.getItem('foodvault-theme-v3')==='light'?'light':'dark';}catch{}
 window.foodVaultApplyTheme=(value)=>{const light=value!=='dark';document.body.classList.toggle('light',light);document.documentElement.dataset.theme=light?'light':'dark';document.querySelector('meta[name=theme-color]')?.setAttribute('content',light?'#eef3f7':'#091019');};
 window.foodVaultApplyTheme(theme);
 // No artificial launch delay.
 window.foodVaultStartupReady=Promise.resolve();
 const splash=document.querySelector('[data-startup]');if(!splash)return;
 const timer=setTimeout(()=>{if(!splash.isConnected)return;splash.querySelector('[data-startup-status]').textContent='Das Öffnen dauert länger als erwartet.';splash.querySelector('[data-startup-retry]').hidden=false;},15000);
 const observer=new MutationObserver(()=>{if(!splash.isConnected){clearTimeout(timer);observer.disconnect();}});observer.observe(document.getElementById('app'),{childList:true});
})();
