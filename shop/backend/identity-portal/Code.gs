// Deploy this separate sign-in-only project as USER_ACCESSING and ANYONE.
// It requests identity/email only, and cannot read Sheets, Drive, orders or stock.
function doGet(){
  const email=String(Session.getActiveUser().getEmail()||'').trim().toLowerCase();
  if(!['dyzaza077@gmail.com','tkparisa@gmail.com'].includes(email))return HtmlService.createHtmlOutput('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><h1>บัญชีนี้ไม่มีสิทธิ์เข้าหลังร้าน</h1><p>กรุณาเลือกบัญชี Google ที่ได้รับอนุญาต</p>');
  const idToken=ScriptApp.getIdentityToken();if(!idToken)throw Error('กรุณาอนุญาตการยืนยันบัญชี Google แล้วลองใหม่');
  const url='https://akanemui2314.github.io/Akane_Pos_Web/shop/admin.html#identity='+encodeURIComponent(idToken);
  return HtmlService.createHtmlOutput('<!doctype html><html lang="th"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><style>body{font:18px system-ui;text-align:center;background:#fff0f3;color:#4a3e41;padding:60px 20px}a{display:inline-block;padding:16px 28px;border-radius:14px;background:#ff7b94;color:#fff;text-decoration:none}</style><h1>หลังร้าน Akanezz2314</h1><p>ยืนยันบัญชีผู้ดูแลแล้ว</p><a target="_top" href="'+url+'">เปิด Dashboard ออร์เดอร์</a></html>').setTitle('เข้าสู่หลังร้าน Akanezz2314');
}
// Logs only the public OAuth audience, never the token or user details.
function showIdentityAudience(){
  const token=ScriptApp.getIdentityToken();if(!token)throw Error('Identity permission is not ready');
  const claims=JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(token.split('.')[1])).getDataAsString());console.log('IDENTITY_AUDIENCE='+claims.aud);
}
