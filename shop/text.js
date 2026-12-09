/* Small text formatter. Output is escaped text with strong, em and br only. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ShopText=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MAX_LENGTH=20000,MAX_DEPTH=8,word=/[\p{L}\p{N}\p{M}]/u;
  const escaped=text=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])).replace(/\n/g,'<br>');
  function before(text,index){if(!index)return '';const low=text.charCodeAt(index-1);return text.slice(index-(low>=0xdc00&&low<=0xdfff?2:1),index);}
  function after(text,index){return index<text.length?String.fromCodePoint(text.codePointAt(index)):'';}
  function html(input){
    const text=String(input??'').replace(/\r\n?/g,'\n');if(text.length>MAX_LENGTH)return escaped(text);
    // Keep underscores in email addresses and @usernames as literal characters.
    const protectedUnderscores=new Uint8Array(text.length);
    for(const match of text.matchAll(/[\p{L}\p{N}\p{M}_.@+\-]+/gu))if(match[0].includes('@'))protectedUnderscores.fill(1,match.index,match.index+match[0].length);
    const tokens=[];let literal='';
    const flush=()=>{if(literal){tokens.push({value:literal});literal='';}};
    for(let i=0;i<text.length;){
      const ch=text[i];if(ch==='\\'&&/[\\*_]/.test(text[i+1]||'')){literal+=text[i+1];i+=2;continue;}
      if(ch!=='*'&&ch!=='_'){literal+=ch;i++;continue;}
      let end=i+1;while(text[end]===ch)end++;const count=end-i,value=text.slice(i,end);
      if(count>3){literal+=value;i=end;continue;}
      const left=before(text,i),right=after(text,end),underscore=ch==='_';
      flush();tokens.push({value,delimiter:value,open:!!right&&!/\s/.test(right)&&(!underscore||(!word.test(left)&&!protectedUnderscores[i])),close:!!left&&!/\s/.test(left)&&(!underscore||(!word.test(right)&&!protectedUnderscores[i]))});i=end;
    }
    flush();const stack=[];
    for(let i=0;i<tokens.length;i++){
      const token=tokens[i];if(!token.delimiter)continue;let found=-1;
      if(token.close)for(let n=stack.length-1;n>=0;n--)if(tokens[stack[n]].delimiter===token.delimiter){found=n;break;}
      if(found>=0){const opener=stack[found];tokens[opener].partner=i;token.partner=opener;stack.length=found;}
      else if(token.open&&stack.length<MAX_DEPTH)stack.push(i);
    }
    function render(start,end,depth){
      let output='';for(let i=start;i<end;i++){const token=tokens[i];if(token.partner>i&&token.partner<end&&depth<MAX_DEPTH){const content=render(i+1,token.partner,depth+1),length=token.delimiter.length;output+=length===3?'<strong><em>'+content+'</em></strong>':length===2?'<strong>'+content+'</strong>':'<em>'+content+'</em>';i=token.partner;}else output+=escaped(token.value);}return output;
    }
    return render(0,tokens.length,0);
  }
  return {html};
});
