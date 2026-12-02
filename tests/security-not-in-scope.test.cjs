// Retained audit check. User explicitly excluded login changes.
const {test}=require('node:test');const assert=require('node:assert/strict');const {createApp}=require('./harness.cjs');
test('AUTH-08 client-only login gate remains outside functional fix scope',t=>{const a=createApp();t.after(()=>a.close());a.w.sessionStorage.clear();a.w.sessionStorage.setItem('isLoggedIn','true');a.w.startCloudData();assert.equal(a.store.listeners.size,0)});
